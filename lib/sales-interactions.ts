export const SALES_STATUSES = {
  new: "New", contacted: "Contacted", interested: "Interested",
  not_interested: "Not interested", follow_up_needed: "Follow-up needed",
  closed_won: "Closed won", closed_lost: "Closed lost",
} as const;
export type SalesStatus = keyof typeof SALES_STATUSES;
export const SALES_STATUS_KEYS = Object.keys(SALES_STATUSES) as [SalesStatus, ...SalesStatus[]];

export const SALES_CHANNELS = {
  email: "Email", dm: "DM", call: "Call", demo: "Demo", website: "Website",
  status: "Status change", note: "Note", follow_up: "Follow-up", sms: "Text",
} as const;
export type SalesChannel = keyof typeof SALES_CHANNELS;
export const SALES_CHANNEL_KEYS = Object.keys(SALES_CHANNELS) as [SalesChannel, ...SalesChannel[]];
export const DIRECTIONS = { inbound: "Received", outbound: "Outbound", internal: "Internal" } as const;

export const salesContactChannels = ["email", "dm", "call", "demo", "sms"] as const;

export function salesStatusLabel(status?: string | null) {
  return status && Object.hasOwn(SALES_STATUSES, status) ? SALES_STATUSES[status as SalesStatus] : "—";
}

export function salesLink(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Only approved copy is read here; never fall back to old research or speed notes. */
export function salesOpener(prospect: { sales_opener: string | null; segment: string | null; demo_url: string | null }) {
  return prospect.sales_opener?.trim() || (prospect.segment === "builder"
    ? (prospect.demo_url
      ? "Hi, I’m Samuel with AI Transformation. I put together a preview for your team and thought you might like to see it. Can I send it over?"
      : "Hi, I’m Samuel with AI Transformation. I’ve been building a tool to help builders show clients what a home could look like before drafting starts. Would you be up for a quick look?")
    : "Hi, I’m Samuel with AI Transformation. I’d love to hear what you’re working on and see whether there’s a way I can help.");
}
