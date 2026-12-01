/**
 * Copy AIT-Ops tables from form-submissions → Pro (cunabaenuelrsoyvbbqn).
 * Keeps existing broker ATS tables on the destination. Never prints passwords.
 *
 * Dry-run (default):
 *   node scripts/migrate-db-to-pro.mjs
 * Apply:
 *   node scripts/migrate-db-to-pro.mjs --apply
 *
 * Requires in .env / .env.local:
 *   FORM_SUBMISSIONS_DATABASE_URL
 *   PRO_DATABASE_URL
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const reportDir = path.join(root, "scripts", "reports");
const dumpDir = path.join(reportDir, "db-migrate");
const apply = process.argv.includes("--apply");
const dataOnly = process.argv.includes("--data-only");

const OPS_TABLES = [
  "prospects",
  "content_queue",
  "content_performance",
  "approvals",
  "tasks",
  "outreach_messages",
  "contacts",
  "deals",
  "payments",
  "activities",
  "agents",
  "agent_directives",
  "saved_views",
  "buffer_snapshots",
  "hub_integration_checks",
  "content_references",
  "sales_routes",
  "sms_faqs",
  "sms_conversations",
  "sms_messages",
];

const OPS_ENUMS = [
  "agent_status",
  "approval_status",
  "content_status",
  "deal_status",
  "outreach_status",
  "owner_approval",
  "prospect_stage",
  "task_status",
];

const LOCAL_BIN = "C:\\Program Files\\PostgreSQL\\17\\bin";

function loadEnvFiles() {
  for (const name of [".env", ".env.local"]) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq < 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}

function requireUrl(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Add the direct/Session URI to .env.local (do not paste it in chat).`);
    process.exit(1);
  }
  if (!/^postgres(ql)?:\/\//i.test(value)) {
    console.error(`${name} must be a postgresql:// URI.`);
    process.exit(1);
  }
  return value;
}

function redact(url) {
  try {
    const u = new URL(url);
    if (u.password) u.password = "***";
    return u.toString();
  } catch {
    return "[invalid-url]";
  }
}

function toolPath(name) {
  const local = path.join(LOCAL_BIN, `${name}.exe`);
  if (fs.existsSync(local)) return local;
  return name;
}

function libpqEnv(url) {
  const u = new URL(url);
  const env = { ...process.env };
  // Drop any leftover libpq overrides from the parent shell.
  for (const key of [
    "PGHOST",
    "PGHOSTADDR",
    "PGPORT",
    "PGUSER",
    "PGPASSWORD",
    "PGDATABASE",
    "PGSSLMODE",
    "PGSERVICE",
    "PGOPTIONS",
  ]) {
    delete env[key];
  }
  env.PGHOST = u.hostname;
  env.PGPORT = u.port || "5432";
  env.PGUSER = decodeURIComponent(u.username);
  env.PGPASSWORD = decodeURIComponent(u.password);
  env.PGDATABASE = (u.pathname || "/postgres").replace(/^\//, "") || "postgres";
  env.PGSSLMODE = u.searchParams.get("sslmode") || "require";
  // Prefer IPv4; this machine has no working IPv6 route to Supabase.
  env.PGTARGETSESSIONATTRS = "read-write";
  return env;
}

function run(label, bin, args, databaseUrl) {
  console.log(JSON.stringify({ step: label, bin: path.basename(bin) }));
  const result = spawnSync(bin, args, {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: libpqEnv(databaseUrl),
  });
  if (result.status !== 0) {
    console.error(
      JSON.stringify({
        step: label,
        ok: false,
        error: (result.stderr || result.stdout || "").slice(0, 3000),
      }),
    );
    process.exit(result.status || 1);
  }
  console.log(JSON.stringify({ step: label, ok: true }));
  return result.stdout || "";
}

loadEnvFiles();
const source = requireUrl("FORM_SUBMISSIONS_DATABASE_URL");
const dest = requireUrl("PRO_DATABASE_URL");

fs.mkdirSync(dumpDir, { recursive: true });
const enumsFile = path.join(dumpDir, "ops-enums.sql");
const schemaFile = path.join(dumpDir, "ops-schema.sql");
const dataFile = path.join(dumpDir, "ops-data.sql");
const reportFile = path.join(reportDir, "db-migrate.json");

const tableArgs = OPS_TABLES.flatMap((table) => ["-t", `public.${table}`]);
const pgDump = toolPath("pg_dump");
const psql = toolPath("psql");

console.log(
  JSON.stringify({
    dryRun: !apply && !dataOnly,
    dataOnly,
    source: redact(source),
    dest: redact(dest),
    tables: OPS_TABLES.length,
    enums: OPS_ENUMS.length,
    pgDump,
  }),
);

if (dataOnly) {
  if (!fs.existsSync(dataFile)) {
    console.error("Missing ops-data.sql. Run a normal dry-run/apply dump first.");
    process.exit(1);
  }
  run("apply-data", psql, ["-v", "ON_ERROR_STOP=1", "-f", dataFile], dest);
  console.log(JSON.stringify({ ok: true, appliedData: true }));
  process.exit(0);
}

{
  const enumList = OPS_ENUMS.map((name) => `'${name}'`).join(", ");
  const enumQuery = `
SELECT format(
  'DO $enum$ BEGIN CREATE TYPE public.%I AS ENUM (%s); EXCEPTION WHEN duplicate_object THEN NULL; END $enum$;',
  t.typname,
  string_agg(quote_literal(e.enumlabel), ', ' ORDER BY e.enumsortorder)
)
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
  AND t.typname IN (${enumList})
GROUP BY t.typname
ORDER BY t.typname;
`;
  console.log(JSON.stringify({ step: "dump-enums", bin: path.basename(psql) }));
  const enumResult = spawnSync(psql, ["-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", enumQuery], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    env: libpqEnv(source),
  });
  if (enumResult.status !== 0) {
    console.error(
      JSON.stringify({
        step: "dump-enums",
        ok: false,
        error: (enumResult.stderr || enumResult.stdout || "").slice(0, 3000),
      }),
    );
    process.exit(enumResult.status || 1);
  }
  const enumSql = (enumResult.stdout || "").trim();
  if (!enumSql) {
    console.error(JSON.stringify({ step: "dump-enums", ok: false, error: "no enum definitions returned" }));
    process.exit(1);
  }
  fs.writeFileSync(enumsFile, enumSql + "\n");
  console.log(JSON.stringify({ step: "dump-enums", ok: true, bytes: Buffer.byteLength(enumSql) }));
}

run(
  "dump-schema",
  pgDump,
  ["--schema-only", "--no-owner", "--no-privileges", "--schema=public", ...tableArgs, "-f", schemaFile],
  source,
);

run(
  "dump-data",
  pgDump,
  [
    "--data-only",
    "--no-owner",
    "--no-privileges",
    "--disable-triggers",
    "--schema=public",
    ...tableArgs,
    "-f",
    dataFile,
  ],
  source,
);

// pg_dump 17 emits \\restrict / \\unrestrict lines that older tooling and some hosts reject.
for (const file of [enumsFile, schemaFile, dataFile]) {
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  const cleaned = text
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^\\restrict\b/.test(line) &&
        !/^\\unrestrict\b/.test(line) &&
        !/DISABLE TRIGGER ALL/.test(line) &&
        !/ENABLE TRIGGER ALL/.test(line),
    )
    .join("\n");
  if (cleaned !== text) fs.writeFileSync(file, cleaned);
}

const report = {
  generatedAt: new Date().toISOString(),
  dryRun: !apply,
  sourceHost: redact(source),
  destHost: redact(dest),
  tables: OPS_TABLES,
  schemaBytes: fs.existsSync(schemaFile) ? fs.statSync(schemaFile).size : 0,
  dataBytes: fs.existsSync(dataFile) ? fs.statSync(dataFile).size : 0,
  applied: false,
};

if (!apply) {
  // Peek at which CREATE statements / COPY tables made it into the dump.
  const schemaText = fs.readFileSync(schemaFile, "utf8");
  const dataText = fs.readFileSync(dataFile, "utf8");
  const created = [...schemaText.matchAll(/CREATE TABLE public\.(\w+)/g)].map((m) => m[1]);
  const copied = [...dataText.matchAll(/COPY public\.(\w+)/g)].map((m) => m[1]);
  report.createdTables = created;
  report.copiedTables = copied;
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      ok: true,
      dryRun: true,
      schemaBytes: report.schemaBytes,
      dataBytes: report.dataBytes,
      createdTables: created,
      copiedTables: copied,
      next: "Reply 'apply' to load these into the Pro project (broker tables stay).",
    }),
  );
  process.exit(0);
}

// Clear any partial ops tables from a previous failed apply (broker ATS tables are not in this list).
const dropSql = OPS_TABLES.map((table) => `DROP TABLE IF EXISTS public.${table} CASCADE;`).join("\n");
const dropFile = path.join(dumpDir, "ops-drop.sql");
fs.writeFileSync(dropFile, dropSql + "\n");
run("drop-partial-ops-tables", psql, ["-v", "ON_ERROR_STOP=1", "-f", dropFile], dest);
run("apply-enums", psql, ["-v", "ON_ERROR_STOP=1", "-f", enumsFile], dest);
run("apply-schema", psql, ["-v", "ON_ERROR_STOP=1", "-f", schemaFile], dest);
run("apply-data", psql, ["-v", "ON_ERROR_STOP=1", "-f", dataFile], dest);

report.dryRun = false;
report.applied = true;
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ok: true, applied: true, reportFile }));
