import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth";
import { formatWhen } from "@/lib/format";

export const metadata = { title: "Voice receptionist" };

const FIELDS = [
  { name: "business_name", label: "Business name", rows: 1 },
  { name: "greeting", label: "Greeting callers hear", rows: 2 },
  { name: "hours", label: "Business hours", rows: 2 },
  { name: "forward_to", label: "Forward urgent calls to (phone)", rows: 1 },
  { name: "questions", label: "Questions to ask every caller, one per line", rows: 4 },
] as const;

async function save(formData: FormData) {
  "use server";
  const { supabase } = await requireOwner();
  const values = Object.fromEntries(FIELDS.map((f) => [f.name, String(formData.get(f.name) || "").trim().slice(0, 2000)]));
  const { error } = await supabase.from("voice_settings").upsert({ id: 1, ...values, updated_at: new Date().toISOString() });
  redirect(error ? `/receptionist?error=${encodeURIComponent(error.message)}` : "/receptionist?saved=1");
}

export default async function ReceptionistPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { error, saved } = await searchParams;
  const { supabase } = await requireOwner();
  const [settings, calls] = await Promise.all([
    supabase.from("voice_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("voice_calls").select("*").order("created_at", { ascending: false }).limit(30),
  ]);
  const current = (settings.data ?? {}) as Record<string, string>;
  const connected = Boolean(process.env.VOICE_WEBHOOK_SECRET) && Boolean(calls.data?.length);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Voice receptionist</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {connected ? "Calls from your voice provider appear here." : "Set it up here. It starts taking calls once a voice provider and phone number are connected."}
        </p>
      </header>
      {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {saved ? <p role="status" className="rounded-lg bg-signal/10 px-3 py-2 text-sm">Saved.</p> : null}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <form action={save} className="grid gap-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
          <h2 className="text-lg font-medium">Setup</h2>
          {FIELDS.map((f) => (
            <label key={f.name} className="text-sm">
              {f.label}
              <textarea name={f.name} rows={f.rows} defaultValue={current[f.name] || ""} className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm" />
            </label>
          ))}
          <Button type="submit" className="w-fit">Save setup</Button>
        </form>

        <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
          <h2 className="mb-3 text-lg font-medium">Recent calls</h2>
          <ul className="flex flex-col divide-y divide-ink/10">
            {(calls.data ?? []).map((call) => (
              <li key={call.id} className="py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{call.caller_name || call.caller_phone || "Unknown caller"}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(call.created_at)}</span>
                </div>
                <p className="mt-0.5 text-ink-soft">{call.summary}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {[call.outcome, call.caller_phone, call.duration_seconds ? `${Math.ceil(call.duration_seconds / 60)} min` : null].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
            {!calls.data?.length ? <li className="text-sm text-muted-foreground">No calls yet.</li> : null}
          </ul>
        </section>
      </div>
    </div>
  );
}
