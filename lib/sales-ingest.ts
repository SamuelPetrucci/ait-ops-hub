import "server-only";
import { z } from "zod";
import { salesContactChannels, salesLink, SALES_STATUS_KEYS } from "./sales-interactions";

const short = z.string().trim().min(1).max(240);
const url = z.string().max(2048).refine((value) => salesLink(value) !== null, "Use an HTTP or HTTPS URL");
const slug = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_-]{0,39}$/);
const timestamp = z.iso.datetime({ offset: true });
const channel = z.enum([...salesContactChannels, "website", "note"]);
const contactChannel = (value: string) => (salesContactChannels as readonly string[]).includes(value);

export const salesEvent = z.strictObject({
  event_id: z.string().min(1).max(160).regex(/^[a-zA-Z0-9._:@/-]+$/),
  prospect: z.strictObject({
    company: short,
    website: url.optional(),
    city: short.optional(),
    region: short.optional(),
    email: z.email().max(254).optional(),
    contact_name: short.optional(),
    segment: slug.optional(),
    discovery_source: slug.optional(),
    instagram_handle: z.string().trim().regex(/^@?[\w.]{1,30}$/).optional(),
  }),
  occurred_at: timestamp,
  channel,
  direction: z.enum(["inbound", "outbound", "internal"]),
  subject: short.optional(),
  content: z.string().min(1).max(45000).refine((s) => !!s.trim() && !s.includes("\u0000")),
  actor: short,
  external_id: short.optional(),
  external_url: url.optional(),
  status: z.enum(SALES_STATUS_KEYS).optional(),
  next_follow_up_due: z.iso.date().optional(),
  demo_url: url.optional(),
  demo_built_at: timestamp.optional(),
}).superRefine((value, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (!contactChannel(value.channel) && value.direction !== "internal") issue("direction", "Website tasks and notes are internal");
  if (value.demo_built_at && !value.demo_url) issue("demo_built_at", "A demo URL is required");
  if (Date.parse(value.occurred_at) > Date.now() + 5 * 60_000) issue("occurred_at", "Event cannot be in the future");
});

/** Prevent preview/dev writes to inherited credentials unless the isolated host is explicitly pinned. */
export function salesWritesEnabled() {
  if (process.env.VERCEL_ENV === "production") return true;
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "").hostname;
    return !!host && host === process.env.OPS_SALES_TEST_DB_HOST?.trim();
  } catch {
    return false;
  }
}
