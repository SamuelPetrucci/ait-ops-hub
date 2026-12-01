/**
 * Read-only bandwidth audit. Prints counts, byte sizes, and URL kinds.
 * Never prints credentials.
 */
import { readFileSync } from "fs";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

function load(path) {
  try {
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m || process.env[m[1]]) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      process.env[m[1]] = v;
    }
  } catch {
    /* optional file */
  }
}

load("c:/Users/medaq/Projects/ait-ops-hub/.env");
load("c:/Users/medaq/Projects/ait-ops-hub/.env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("missing supabase url or service key");
  process.exit(1);
}

const host = new URL(url).host;
console.log(JSON.stringify({ projectHost: host }));

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

function kind(value) {
  const v = value || "";
  if (!v) return "empty";
  if (/supabase\.co\/storage/i.test(v)) return "supabase_storage";
  if (/blob\.vercel-storage\.com/i.test(v)) return "vercel_blob";
  if (/^https?:\/\//i.test(v)) return "other_http";
  if (v.startsWith("storage:")) return "storage_prefix";
  if (v.startsWith("local:")) return "local";
  return "other";
}

function hostOf(value) {
  try {
    return new URL(value).host;
  } catch {
    return "n/a";
  }
}

const { data: sample, error: sampleError } = await sb.from("content_queue").select("*").limit(1);
if (sampleError) {
  console.error("content_queue sample", sampleError.message);
  process.exit(1);
}
console.log(JSON.stringify({ contentQueueColumns: Object.keys(sample?.[0] || {}) }));

const rows = [];
const pageSize = 1000;
for (let from = 0; ; from += pageSize) {
  const { data, error } = await sb
    .from("content_queue")
    .select("id, content_id, status, video_url, storage_path, source_urls, platform_links, review_notes, notion_page_url, scheduled_at, posted_at")
    .range(from, from + pageSize - 1);
  if (error) {
    console.error("content_queue page", error.message);
    process.exit(1);
  }
  rows.push(...(data || []));
  if (!data || data.length < pageSize) break;
}

const videoKinds = {};
const pathKinds = {};
const hosts = {};
let scheduledWithSupabaseVideo = 0;
let postedWithSupabaseVideo = 0;
const supabasePaths = new Set();

function rememberPath(value) {
  if (!value || !/supabase\.co\/storage/i.test(value)) return;
  try {
    const u = new URL(value);
    const parts = u.pathname.split("/").filter(Boolean);
    // /storage/v1/object/public/<bucket>/<path...>
    const publicIdx = parts.indexOf("public");
    const signIdx = parts.indexOf("sign");
    const idx = publicIdx >= 0 ? publicIdx : signIdx;
    if (idx >= 0 && parts[idx + 1]) {
      supabasePaths.add(`${parts[idx + 1]}/${parts.slice(idx + 2).join("/")}`);
    }
  } catch {
    /* ignore */
  }
}

for (const row of rows) {
  const vk = kind(row.video_url);
  videoKinds[vk] = (videoKinds[vk] || 0) + 1;
  const pk = row.storage_path ? kind(row.storage_path) : "null";
  pathKinds[pk] = (pathKinds[pk] || 0) + 1;
  if (row.video_url && /^https?:\/\//i.test(row.video_url)) {
    const h = hostOf(row.video_url);
    hosts[h] = (hosts[h] || 0) + 1;
  }
  const scheduled = row.status === "approved" && row.scheduled_at && !row.posted_at;
  if (/supabase\.co\/storage/i.test(row.video_url || "")) {
    rememberPath(row.video_url);
    if (scheduled) scheduledWithSupabaseVideo += 1;
    if (row.status === "posted" || row.posted_at) postedWithSupabaseVideo += 1;
  }
}

console.log(
  JSON.stringify(
    {
      contentQueueRows: rows.length,
      videoUrlKinds: videoKinds,
      storagePathKinds: pathKinds,
      videoHosts: hosts,
      scheduledApprovedStillOnSupabase: scheduledWithSupabaseVideo,
      postedRowsStillOnSupabase: postedWithSupabaseVideo,
      distinctStoragePathsInVideoUrl: supabasePaths.size,
    },
    null,
    2,
  ),
);

const { data: buckets, error: bucketError } = await sb.storage.listBuckets();
if (bucketError) {
  console.error("listBuckets", bucketError.message);
} else {
  console.log(
    JSON.stringify({
      buckets: (buckets || []).map((b) => ({
        id: b.id,
        name: b.name,
        public: b.public,
      })),
    }),
  );
}

async function listAll(bucket) {
  const objects = [];
  const folders = [""];
  while (folders.length) {
    const prefix = folders.pop();
    let offset = 0;
    for (;;) {
      const { data, error } = await sb.storage.from(bucket).list(prefix, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) return { error: error.message, objects };
      const batch = data || [];
      for (const item of batch) {
        const path = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id == null && !item.metadata) {
          folders.push(path);
          continue;
        }
        objects.push({
          path,
          bytes: Number(item.metadata?.size || 0),
          type: item.metadata?.mimetype || "",
        });
      }
      if (batch.length < 100) break;
      offset += 100;
    }
  }
  return { objects };
}

const byExt = {};
const bucketSummaries = [];
for (const bucket of buckets || []) {
  const listed = await listAll(bucket.name);
  if (listed.error) {
    bucketSummaries.push({ bucket: bucket.name, error: listed.error });
    continue;
  }
  let bytes = 0;
  const ext = {};
  for (const obj of listed.objects) {
    bytes += obj.bytes;
    const dot = obj.path.lastIndexOf(".");
    const key = dot >= 0 ? obj.path.slice(dot + 1).toLowerCase() : "(none)";
    ext[key] = ext[key] || { count: 0, bytes: 0 };
    ext[key].count += 1;
    ext[key].bytes += obj.bytes;
    byExt[key] = byExt[key] || { count: 0, bytes: 0 };
    byExt[key].count += 1;
    byExt[key].bytes += obj.bytes;
  }
  bucketSummaries.push({
    bucket: bucket.name,
    objects: listed.objects.length,
    bytes,
    ext,
  });
}

console.log(JSON.stringify({ bucketSummaries, byExt }, null, 2));

const mediaExt = new Set(["mp4", "mov", "webm", "m4v", "jpg", "jpeg", "png", "webp", "gif", "avif"]);
let mediaBytes = 0;
let mediaCount = 0;
for (const summary of bucketSummaries) {
  if (!summary.ext) continue;
  for (const [ext, stat] of Object.entries(summary.ext)) {
    if (mediaExt.has(ext)) {
      mediaBytes += stat.bytes;
      mediaCount += stat.count;
    }
  }
}
console.log(JSON.stringify({ mediaCount, mediaBytes }));
