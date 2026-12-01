/**
 * Upload one rendered video or image to Vercel Blob and store only the URL
 * on content_queue. Nothing is written to Supabase Storage.
 *
 *   node scripts/upload-render.mjs --file "C:\\renders\\clip.mp4" --id <content uuid>
 */
import { readFile } from "fs/promises";
import path from "path";
import { createRequire } from "module";
import { put } from "@vercel/blob";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

function loadEnv(file) {
  try {
    for (const line of require("fs").readFileSync(file, "utf8").split(/\r?\n/)) {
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

loadEnv("c:/Users/medaq/Projects/ait-ops-hub/.env");
loadEnv("c:/Users/medaq/Projects/ait-ops-hub/.env.local");

const file = arg("--file");
const id = arg("--id");
if (!file || !id) {
  console.log("Usage: node scripts/upload-render.mjs --file <path> --id <content_queue uuid>");
  process.exit(1);
}
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.log("BLOB_READ_WRITE_TOKEN is not set");
  process.exit(1);
}

const body = await readFile(file);
const safeName = path.basename(file).replace(/[^a-zA-Z0-9._-]+/g, "-");
const blob = await put(`social-videos/${id}/${safeName}`, body, {
  access: "public",
  token: process.env.BLOB_READ_WRITE_TOKEN,
  addRandomSuffix: false,
  allowOverwrite: true,
});

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const current = await supabase.from("content_queue").select("video_url").eq("id", id).maybeSingle();
if (current.error) {
  console.log(JSON.stringify({ uploaded: true, db: current.error.message }));
  process.exit(1);
}
const previous = current.data?.video_url || "";
const patch = { video_url: blob.url };
if (/supabase\.co\/storage\//i.test(previous)) patch.legacy_video_url = previous;
let updated = await supabase.from("content_queue").update(patch).eq("id", id);
if (updated.error && /legacy_video_url/.test(updated.error.message)) {
  updated = await supabase.from("content_queue").update({ video_url: blob.url }).eq("id", id);
}
if (updated.error) {
  console.log(JSON.stringify({ uploaded: true, db: updated.error.message }));
  process.exit(1);
}
console.log(JSON.stringify({ uploaded: true, bytes: body.length, db: "video_url" }));
