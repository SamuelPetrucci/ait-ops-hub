import { hasSecret } from "@/lib/api-secret";
import { collectMetrics } from "@/lib/social/publish";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!hasSecret(request, process.env.CRON_SECRET)) return new Response("unauthorized", { status: 401 });
  return Response.json({ result: await collectMetrics() });
}
