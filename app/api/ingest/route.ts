import { createHash, timingSafeEqual } from "node:crypto";
import { createAdmin } from "@/lib/supabase/admin";
import { salesEvent, salesWritesEnabled } from "@/lib/sales-ingest";

export const runtime = "nodejs";
const byteLimit = 256_000;
const reply = (data: object, status: number) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store" },
});

async function readJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing body");
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > byteLimit) {
        await reader.cancel().catch(() => undefined);
        throw new RangeError("Body too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
}

export async function POST(request: Request) {
  const token = process.env.OPS_INGEST_TOKEN?.trim();
  if (!token || !salesWritesEnabled()) return reply({ error: "Ingest unavailable" }, 503);
  const auth = request.headers.get("authorization") || "";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(auth), digest(`Bearer ${token}`))) {
    return reply({ error: "Unauthorized" }, 401);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply({ error: "Expected application/json" }, 415);
  }
  let raw: unknown;
  try {
    raw = await readJson(request);
  } catch (error) {
    return error instanceof RangeError ? reply({ error: "Body too large" }, 413) : reply({ error: "Invalid JSON" }, 400);
  }
  const event = salesEvent.safeParse(raw);
  if (!event.success) return reply({ error: "Invalid interaction", fields: event.error.issues.map((issue) => issue.path.join(".")) }, 422);
  try {
    const { data, error } = await createAdmin().rpc("ops_ingest_interaction", { payload: event.data });
    if (error?.code === "P0003") return reply({ error: "Company name and domain match multiple records; resolve before retrying." }, 409);
    if (error || !data) return reply({ error: "Interaction could not be saved; retry with the same event_id." }, 503);
    return reply(data, data.duplicate ? 200 : 201);
  } catch {
    return reply({ error: "Interaction could not be saved; retry with the same event_id." }, 503);
  }
}
