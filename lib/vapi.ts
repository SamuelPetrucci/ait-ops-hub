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
  details: { name?: string; business?: string; phone?: string; email?: string; need?: string };
};

type Message = {
  role?: string;
  message?: string;
  name?: string;
  result?: string;
  toolCalls?: { function?: { name?: string; arguments?: string } }[];
};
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

/** What Riley collected, read from what it sent to the booking or alert action. */
function capturedDetails(messages: Message[]): AgentCall["details"] {
  let details: AgentCall["details"] = {};
  for (const tool of messages.flatMap((m) => m.toolCalls ?? [])) {
    let args: Record<string, unknown>;
    try {
      args = JSON.parse(tool.function?.arguments || "{}");
    } catch {
      continue;
    }
    const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
    if (tool.function?.name === "notify_team" && text(args.name)) {
      details = { name: text(args.name), business: text(args.business), phone: text(args.phone), email: text(args.email), need: text(args.reason) };
    }
    if (tool.function?.name === "google_calendar_tool") {
      // Summary is "Discovery Call: name, business, callback number, need".
      const [name, business, phone, ...need] = (text(args.summary) ?? "").replace(/^Discovery Call:\s*/i, "").split(",").map((part) => part.trim());
      const email = Array.isArray(args.attendees) ? text(args.attendees[0]) : undefined;
      details = { name: name || undefined, business, phone, email, need: need.join(", ") || undefined };
    }
  }
  return details;
}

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
    details: capturedDetails(messages),
  };
}

/** null when the key is not set; throws when Vapi cannot be reached. */
export async function listAgentCalls(): Promise<AgentCall[] | null> {
  const key = process.env.VAPI_API_KEY;
  if (!key) return null;
  const response = await fetch(`https://api.vapi.ai/call?assistantId=${ASSISTANT_ID}&limit=100`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Vapi returned ${response.status}`);
  return ((await response.json()) as VapiCall[]).map(toCall);
}
