/**
 * Copy videos and images from the Supabase "social-videos" bucket (or a local
 * folder) to the public Vercel Blob store, then point content_queue URLs at Blob.
 *
 *   node scripts/migrate-media-to-blob.mjs --dry-run
 *   node scripts/migrate-media-to-blob.mjs --apply --dir "D:\\renders"
 *
 * Does not delete anything from Supabase Storage.
 * Never prints BLOB_READ_WRITE_TOKEN.
 */
import { spawnSync } from "child_process";
import { mkdir, readdir, readFile, stat, writeFile } from "fs/promises";
import path from "path";
import { createRequire } from "module";
import { put } from "@vercel/blob";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

const MEDIA_EXT = new Set(["mp4", "mov", "webm", "m4v", "jpg", "jpeg", "png", "webp", "gif", "avif"]);
const URL_COLUMNS = ["video_url", "notion_page_url", "thumbnail_url"];
const JSON_COLUMNS = ["source_urls", "platform_links", "script_json"];

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

const dryRun = process.argv.includes("--dry-run") || !process.argv.includes("--apply");
const localDir = arg("--dir");
const bucketName = arg("--bucket") || "social-videos";

function loadEnv(file) {
  try {
    for (const line of readFileSyncSafe(file).split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!match || process.env[match[1]]) continue;
      let value = match[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[match[1]] = value;
    }
  } catch {
    /* optional */
  }
}

function readFileSyncSafe(file) {
  return require("fs").readFileSync(file, "utf8");
}

loadEnv("c:/Users/medaq/Projects/ait-ops-hub/.env");
loadEnv("c:/Users/medaq/Projects/ait-ops-hub/.env.local");

const reportDir = path.resolve("scripts/reports");
await mkdir(reportDir, { recursive: true });

const report = {
  dryRun,
  bucket: bucketName,
  source: localDir ? "local" : "supabase",
  localDir: localDir || null,
  files: [],
  updatedColumns: [],
  db: null,
  buffer: null,
  safeToDeleteLater: [],
  hold: [],
  errors: [],
};

function extOf(filePath) {
  return path.extname(filePath).slice(1).toLowerCase();
}

async function walk(dir, prefix = "") {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await walk(full, rel)));
      continue;
    }
    if (!MEDIA_EXT.has(extOf(entry.name))) continue;
    const info = await stat(full);
    found.push({ path: rel.replace(/\\/g, "/"), full, bytes: info.size });
  }
  return found;
}

async function listStorage(supabase) {
  const objects = [];
  const folders = [""];
  while (folders.length) {
    const prefix = folders.pop();
    let offset = 0;
    for (;;) {
      const { data, error } = await supabase.storage.from(bucketName).list(prefix, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) return { error: error.message, objects };
      const batch = data || [];
      for (const item of batch) {
        const itemPath = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id == null && !item.metadata) {
          folders.push(itemPath);
          continue;
        }
        const ext = extOf(item.name);
        if (!MEDIA_EXT.has(ext)) continue;
        objects.push({
          path: itemPath,
          bytes: Number(item.metadata?.size || 0),
          type: item.metadata?.mimetype || "",
        });
      }
      if (batch.length < 100) break;
      offset += batch.length;
    }
  }
  return { objects };
}

function publicStorageUrl(objectPath) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return "";
  return `${base}/storage/v1/object/public/${bucketName}/${objectPath.split("/").map(encodeURIComponent).join("/")}`;
}

async function downloadStorage(supabase, objectPath) {
  const { data, error } = await supabase.storage.from(bucketName).download(objectPath);
  if (error || !data) return { error: error?.message || "download failed" };
  const bytes = Buffer.from(await data.arrayBuffer());
  return { bytes };
}

function thumbPath(pathname) {
  return `${pathname}.thumb.jpg`;
}

function makeThumb(filePath, dest) {
  const result = spawnSync(
    "ffmpeg",
    ["-y", "-ss", "0.5", "-i", filePath, "-frames:v", "1", "-vf", "scale=480:-1", dest],
    { stdio: "ignore" },
  );
  return result.status === 0;
}

async function scheduledBufferUrls() {
  const key = process.env.BUFFER_API_KEY?.trim();
  const organizationId = process.env.BUFFER_ORGANIZATION_ID?.trim();
  if (!key || !organizationId) return { error: "BUFFER_API_KEY or BUFFER_ORGANIZATION_ID missing", urls: [] };
  const response = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `query Scheduled($organizationId: OrganizationId!, $first: Int!) {
        posts(first: $first, input: { organizationId: $organizationId, filter: { status: [scheduled, sending] }, sort: [{ field: dueAt, direction: asc }] }) {
          edges { node { id dueAt assets { ... on VideoAsset { source } ... on ImageAsset { source } } } }
        }
      }`,
      variables: { organizationId, first: 100 },
    }),
  });
  if (!response.ok) return { error: `Buffer API ${response.status}`, urls: [] };
  const payload = await response.json();
  if (payload.errors?.length) return { error: payload.errors.map((entry) => entry.message).join("; "), urls: [] };
  const urls = [];
  for (const edge of payload.data?.posts?.edges || []) {
    for (const asset of edge.node?.assets || []) {
      if (asset?.source) urls.push(asset.source);
    }
  }
  return { urls, posts: (payload.data?.posts?.edges || []).length };
}

function mentions(haystack, objectPath, storageUrl) {
  const text = typeof haystack === "string" ? haystack : JSON.stringify(haystack ?? "");
  return text.includes(objectPath) || (storageUrl && text.includes(storageUrl));
}

async function loadQueue(supabase) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("content_queue")
      .select("id, content_id, status, video_url, storage_path, source_urls, platform_links, notion_page_url, scheduled_at, posted_at")
      .range(from, from + 999);
    if (error) return { error: error.message, rows };
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { rows };
}

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.log(JSON.stringify({ error: "BLOB_READ_WRITE_TOKEN is not set" }));
  process.exit(1);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

let files = [];
if (localDir) {
  files = await walk(path.resolve(localDir));
  report.source = "local";
} else if (supabase) {
  const listed = await listStorage(supabase);
  if (listed.error) {
    report.errors.push(`storage list: ${listed.error}`);
    report.db = "storage_blocked";
  } else {
    files = listed.objects.map((item) => ({ path: item.path, bytes: item.bytes, storage: true }));
  }
} else {
  report.errors.push("No Supabase credentials and no --dir");
}

let copiedBytes = 0;
let copiedCount = 0;
const copied = [];

for (const file of files) {
  const pathname = `${bucketName}/${file.path}`;
  const entry = { path: file.path, pathname, bytes: file.bytes || 0, uploaded: false, blobUrl: null, thumbUrl: null };
  if (dryRun) {
    report.files.push(entry);
    copiedBytes += entry.bytes;
    copiedCount += 1;
    copied.push(entry);
    continue;
  }
  try {
    let body;
    let tempFile = file.full || "";
    if (file.full) {
      body = await readFile(file.full);
      entry.bytes = body.length;
    } else {
      const downloaded = await downloadStorage(supabase, file.path);
      if (downloaded.error) {
        entry.error = downloaded.error;
        report.files.push(entry);
        report.errors.push(`${file.path}: ${downloaded.error}`);
        continue;
      }
      body = downloaded.bytes;
      entry.bytes = body.length;
      tempFile = path.join(reportDir, `.tmp-${path.basename(file.path)}`);
      await writeFile(tempFile, body);
    }
    const blob = await put(pathname, body, {
      access: "public",
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    entry.blobUrl = blob.url;
    entry.uploaded = true;
    const image = ["jpg", "jpeg", "png", "webp", "gif", "avif"].includes(extOf(file.path));
    if (image) {
      entry.thumbUrl = blob.url;
    } else if (tempFile && makeThumb(tempFile, `${tempFile}.thumb.jpg`)) {
      const thumbBody = await readFile(`${tempFile}.thumb.jpg`);
      const thumb = await put(thumbPath(pathname), thumbBody, {
        access: "public",
        token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "image/jpeg",
      });
      entry.thumbUrl = thumb.url;
    }
    copiedBytes += entry.bytes;
    copiedCount += 1;
    copied.push(entry);
  } catch (error) {
    entry.error = error instanceof Error ? error.message : "upload failed";
    report.errors.push(`${file.path}: ${entry.error}`);
  }
  report.files.push(entry);
}

const queue = supabase ? await loadQueue(supabase) : { error: "no supabase client", rows: [] };
if (queue.error) {
  report.db = queue.error;
  report.errors.push(`content_queue: ${queue.error}`);
}

const pending = [];
const columnSet = new Set();

if (!queue.error && !dryRun) {
  for (const file of copied) {
    if (!file.blobUrl) continue;
    const storageUrl = publicStorageUrl(file.path);
    const matches = (queue.rows || []).filter(
      (row) =>
        mentions(row.video_url, file.path, storageUrl) ||
        mentions(row.storage_path, file.path, storageUrl) ||
        mentions(row.notion_page_url, file.path, storageUrl) ||
        mentions(row.source_urls, file.path, storageUrl) ||
        mentions(row.platform_links, file.path, storageUrl),
    );
    for (const row of matches) {
      const patch = {};
      if (row.video_url && mentions(row.video_url, file.path, storageUrl)) {
        patch.video_url = file.blobUrl;
        if (isHttp(row.video_url) && row.video_url !== file.blobUrl) patch.legacy_video_url = row.video_url;
        columnSet.add("video_url");
        columnSet.add("legacy_video_url");
      }
      if (file.thumbUrl) {
        patch.thumbnail_url = file.thumbUrl;
        columnSet.add("thumbnail_url");
      }
      for (const column of URL_COLUMNS) {
        if (column === "video_url" || column === "thumbnail_url") continue;
        if (row[column] && mentions(row[column], file.path, storageUrl)) {
          patch[column] = file.blobUrl;
          columnSet.add(column);
        }
      }
      for (const column of JSON_COLUMNS) {
        if (!mentions(row[column], file.path, storageUrl)) continue;
        const replaced = replaceUrl(row[column], storageUrl, file.blobUrl, file.path);
        if (replaced !== undefined) {
          patch[column] = replaced;
          columnSet.add(column);
        }
      }
      if (!Object.keys(patch).length) continue;
      let { error } = await supabase.from("content_queue").update(patch).eq("id", row.id);
      if (error && /legacy_video_url|thumbnail_url/.test(error.message)) {
        const { legacy_video_url, thumbnail_url, ...rest } = patch;
        pending.push({ id: row.id, content_id: row.content_id, legacy_video_url, thumbnail_url, blobUrl: file.blobUrl });
        ({ error } = await supabase.from("content_queue").update(rest).eq("id", row.id));
      }
      if (error) report.errors.push(`update ${row.content_id || row.id}: ${error.message}`);
    }
  }
} else if (dryRun) {
  columnSet.add("video_url");
  columnSet.add("legacy_video_url");
  columnSet.add("thumbnail_url");
}

function isHttp(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

function replaceUrl(value, storageUrl, blobUrl, objectPath) {
  if (typeof value === "string") {
    if (!value.includes(objectPath) && !(storageUrl && value.includes(storageUrl))) return undefined;
    return storageUrl ? value.split(storageUrl).join(blobUrl) : value;
  }
  if (value == null) return undefined;
  const text = JSON.stringify(value);
  if (!text.includes(objectPath) && !(storageUrl && text.includes(storageUrl))) return undefined;
  const next = storageUrl ? text.split(storageUrl).join(blobUrl) : text;
  try {
    return JSON.parse(next);
  } catch {
    return undefined;
  }
}

const buffer = await scheduledBufferUrls();
report.buffer = buffer.error
  ? { error: buffer.error }
  : {
      scheduledPosts: buffer.posts,
      assetUrls: buffer.urls.length,
      supabaseAssets: buffer.urls.filter((url) => /supabase\.co\/storage\//i.test(url)).length,
      blobAssets: buffer.urls.filter((url) => /blob\.vercel-storage\.com/i.test(url)).length,
    };
const bufferText = (buffer.urls || []).join("\n");

for (const file of copied) {
  const storageUrl = publicStorageUrl(file.path);
  const referenced = bufferText.includes(file.path) || (storageUrl && bufferText.includes(storageUrl));
  const record = { path: `${bucketName}/${file.path}`, bytes: file.bytes, blobUrl: file.blobUrl };
  if (!file.uploaded) {
    report.hold.push({ ...record, reason: dryRun ? "dry run did not copy the file" : "copy did not finish" });
  } else if (buffer.error) {
    report.hold.push({ ...record, reason: "Buffer scheduled posts could not be checked" });
  } else if (referenced) {
    report.hold.push({ ...record, reason: "a scheduled or sending Buffer post still references this Supabase path" });
  } else {
    report.safeToDeleteLater.push(record);
  }
}

if (!copied.length) {
  for (const url of buffer.urls || []) {
    if (!/supabase\.co\/storage\//i.test(url)) continue;
    let objectPath = url;
    try {
      objectPath = decodeURIComponent(new URL(url).pathname);
    } catch {
      objectPath = url.split("?")[0];
    }
    report.hold.push({
      path: objectPath,
      bytes: null,
      blobUrl: null,
      reason: "scheduled or sending Buffer post still references this Supabase Storage URL",
    });
  }
}

report.updatedColumns = [...columnSet];
report.copiedCount = copiedCount;
report.copiedBytes = copiedBytes;
if (pending.length) {
  await writeFile(path.join(reportDir, "pending-legacy-urls.json"), JSON.stringify(pending, null, 2));
}
await writeFile(path.join(reportDir, "media-migration.json"), JSON.stringify(report, null, 2));
await writeFile(
  path.join(reportDir, "storage-safe-to-delete.json"),
  JSON.stringify({ generatedAt: new Date().toISOString(), safeToDeleteLater: report.safeToDeleteLater, hold: report.hold }, null, 2),
);

console.log(
  JSON.stringify(
    {
      dryRun,
      source: report.source,
      files: report.files.length,
      copiedCount,
      copiedBytes,
      updatedColumns: report.updatedColumns,
      db: report.db,
      buffer: report.buffer,
      safeToDeleteLater: report.safeToDeleteLater.length,
      hold: report.hold.length,
      errors: report.errors.slice(0, 8),
    },
    null,
    2,
  ),
);
