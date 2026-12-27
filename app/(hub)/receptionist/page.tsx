import { Stat } from "@/components/stat";
import { requireOwner } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { listAgentCalls, type AgentCall } from "@/lib/vapi";

export const metadata = { title: "Voice receptionist" };

export default async function ReceptionistPage() {
  await requireOwner();
  let calls: AgentCall[] | null = null;
  let failed = false;
  try {
    calls = await listAgentCalls();
  } catch {
    failed = true;
  }

  const real = (calls ?? []).filter((c) => c.source !== "Test");
  const booked = real.filter((c) => c.outcome === "Booked").length;
  const notified = real.filter((c) => c.outcome === "Team notified").length;
  const timed = real.filter((c) => c.minutes);
  const average = timed.length ? timed.reduce((sum, c) => sum + (c.minutes ?? 0), 0) / timed.length : 0;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Voice receptionist</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Calls to Riley at (860) 339-8543 and from the website. Change what Riley says and does in{" "}
          <a href="https://dashboard.vapi.ai/assistants" target="_blank" rel="noopener noreferrer" className="underline">Vapi</a>.
        </p>
      </header>

      {failed ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">Could not load calls from Vapi. Check VAPI_API_KEY and try again.</p> : null}
      {!failed && calls === null ? (
        <p className="rounded-2xl bg-card p-5 text-sm ring-1 ring-foreground/10">
          To see calls here, add VAPI_API_KEY (your Vapi private key) to this project&apos;s environment variables, then redeploy.
        </p>
      ) : null}

      {calls ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Calls" value={String(real.length)} hint="Phone and website" />
            <Stat label="Booked" value={String(booked)} hint={real.length ? `${Math.round((booked / real.length) * 100)}% of calls` : undefined} />
            <Stat label="Sent to team" value={String(notified)} hint="Need a follow-up" />
            <Stat label="Average length" value={average ? `${average.toFixed(1)} min` : "—"} />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">From the last {calls.length} calls. Simulated tests are listed but not counted.</p>

          <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
            <h2 className="text-lg font-medium">Recent calls</h2>
            {!calls.length ? <p className="mt-2 text-sm text-muted-foreground">No calls yet.</p> : null}
            <ul className="mt-2 flex flex-col divide-y divide-ink/10">
              {calls.map((call) => (
                <li key={call.id} className="py-3 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{call.details.name || call.caller || (call.source === "Test" ? "Simulated caller" : "Unknown caller")}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(call.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[call.source, call.outcome, call.minutes ? `${call.minutes} min` : null].filter(Boolean).join(" · ")}
                  </p>
                  {[call.details.business, call.details.phone || (call.details.name ? call.caller : null), call.details.email, call.details.need].some(Boolean) ? (
                    <p className="mt-1 text-ink-soft">
                      {[call.details.business, call.details.phone || (call.details.name ? call.caller : null), call.details.email, call.details.need].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  {call.transcript ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs">Transcript</summary>
                      <p className="mt-1 whitespace-pre-line text-ink-soft">{call.transcript}</p>
                    </details>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
