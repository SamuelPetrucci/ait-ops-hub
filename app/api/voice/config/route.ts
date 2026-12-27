import { hasSecret } from "@/lib/api-secret";
import { createAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Your voice provider reads the greeting, hours and questions from here. */
export async function GET(request: Request) {
  if (!hasSecret(request, process.env.VOICE_WEBHOOK_SECRET)) return new Response("unauthorized", { status: 401 });
  const { data, error } = await createAdmin().from("voice_settings").select("*").eq("id", 1).maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data ?? {});
}
