import "server-only";

// Riley's assistant in Vapi. The private key stays on the server.
const ASSISTANT_ID = process.env.VAPI_ASSISTANT_ID || "924c5515-4ce9-47e4-8500-092bc094b665";

export type AgentCall = {
  id: string;
  createdAt: string;
  source: "Phone" | "Website" | "Test";
  caller: string | null;
  outcome: "Booked" | "Team notified" | "In progress" | "No booking";
  minutes: number | null;
  transcript: string;
};

type Message = { role?: string; message?: string; name?: string; result?: string };
type VapiCall = {
  id: string;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  status?: string;
  type?: string;
  customer?: { number?: string };
  artifact?: { messages?: Message[] };
};

function toCall(call: VapiCall): AgentCall {
  const messages = call.artifact?.messages ?? [];
  const succeeded = (tool: string, marker: RegExp) =>
    messages.some((m) => m.role === "tool_call_result" && m.name === tool && marker.test(m.result ?? ""));
  const seconds = call.startedAt && call.endedAt ? (Date.parse(call.endedAt) - Date.parse(call.startedAt)) / 1000 : 0;
  return {
    id: call.id,
    createdAt: call.createdAt,
    source: call.type === "inboundPhoneCall" ? "Phone" : call.type === "webCall" ? "Website" : "Test",
    caller: call.customer?.number ?? null,
    outcome: succeeded("google_calendar_tool", /"status":\s*"confirmed"/)
      ? "Booked"
      : succeeded("notify_team", /"sent":\s*true/)
        ? "Team notified"
        : call.status && call.status !== "ended"
          ? "In progress"
          : "No booking",
    minutes: seconds ? Math.ceil(seconds / 60) : null,
    transcript: messages
      .filter((m) => (m.role === "user" || m.role === "bot") && m.message)
      .map((m) => `${m.role === "bot" ? "Riley" : "Caller"}: ${m.message}`)
      .join("\n"),
  };
}

/** null when the key is not set; throws when Vapi cannot be reached. */
export async function listAgentCalls(): Promise<AgentCall[] | null> {
  const key = process.env.VAPI_API_KEY;
  if (!key) return null;
  const response = await fetch(`https://api.vapi.ai/call?assistantId=${ASSISTANT_ID}&limit=30`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Vapi returned ${response.status}`);
  return ((await response.json()) as VapiCall[]).map(toCall);
}
