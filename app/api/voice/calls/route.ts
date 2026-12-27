import { hasSecret } from "@/lib/api-secret";
import { createAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/** Your voice provider posts each finished call here. */
export async function POST(request: Request) {
  if (!hasSecret(request, process.env.VOICE_WEBHOOK_SECRET)) return new Response("unauthorized", { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.call_id !== "string") return Response.json({ error: "call_id is required" }, { status: 400 });

  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).slice(0, 4000) : null);
  const { error } = await createAdmin()
    .from("voice_calls")
    .upsert(
      {
        provider_call_id: body.call_id,
        caller_name: text("caller_name"),
        caller_phone: text("caller_phone"),
        summary: text("summary"),
        outcome: text("outcome"),
        duration_seconds: Number.isFinite(Number(body.duration_seconds)) ? Math.round(Number(body.duration_seconds)) : null,
      },
      { onConflict: "provider_call_id" },
    );
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
