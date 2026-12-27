import { listAgentCalls, type AgentCall } from "@/lib/vapi";
import { formatWhen } from "@/lib/format";

export async function AgentCalls() {
  let calls: AgentCall[] | null = null;
  let failed = false;
  try {
    calls = await listAgentCalls();
  } catch {
    failed = true;
  }

  return (
    <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
      <h2 className="text-lg font-medium">Riley&apos;s calls</h2>
      {failed ? <p role="alert" className="mt-2 text-sm text-destructive">Could not load calls from Vapi. Check VAPI_API_KEY and try again.</p> : null}
      {!failed && calls === null ? (
        <p className="mt-2 text-sm text-muted-foreground">Add VAPI_API_KEY (your Vapi private key) to this project&apos;s environment variables to see calls here.</p>
      ) : null}
      {calls?.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No calls yet.</p> : null}
      {calls?.length ? (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            Last {calls.length}: {calls.filter((c) => c.source !== "Test").length} real, {calls.filter((c) => c.outcome === "Booked" && c.source !== "Test").length} booked.
          </p>
          <ul className="mt-2 flex flex-col divide-y divide-ink/10">
            {calls.map((call) => (
              <li key={call.id} className="py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{call.caller || (call.source === "Test" ? "Simulated caller" : "Unknown caller")}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(call.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {[call.source, call.outcome, call.minutes ? `${call.minutes} min` : null].filter(Boolean).join(" · ")}
                </p>
                {call.transcript ? (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs">Transcript</summary>
                    <p className="mt-1 whitespace-pre-line text-ink-soft">{call.transcript}</p>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
