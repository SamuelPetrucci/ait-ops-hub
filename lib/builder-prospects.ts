import { dollars, PRICING } from "./pricing-reference";

export const BUILDER_TRACKS = {
  weak_site: "Weak website",
  visualizer: "Good site - visualizer pitch",
  in_between: "In between",
} as const;

export const BUILDER_STATUSES = {
  not_sent: "Not sent",
  emailed: "Emailed",
  form_submitted: "Form submitted",
  called: "Called",
  visited: "Visited",
  replied: "Replied",
  meeting_booked: "Meeting booked",
  do_not_contact: "Do not contact",
} as const;

export type BuilderTrack = keyof typeof BUILDER_TRACKS;
export type BuilderStatus = keyof typeof BUILDER_STATUSES;

export type BuilderProspect = {
  id: string;
  business_name: string;
  town: string;
  address: string | null;
  lat: number;
  lng: number;
  location_precision: "address" | "town";
  preview_url: string;
  screenshot_path: string;
  pitch_track: BuilderTrack;
  services: string[];
  email: string;
  email_verified: boolean;
  email_source: string | null;
  phone: string;
  hook: string;
  evidence_notes: string | null;
  software_score: number | null;
  status: BuilderStatus;
  next_action: string;
  revision: number;
};

export type BuilderActivity = {
  id: string;
  prospect_id: string;
  kind: "outreach_update" | "note";
  body: string | null;
  old_status: BuilderStatus | null;
  new_status: BuilderStatus | null;
  old_next_action: string | null;
  new_next_action: string | null;
  created_at: string;
};

export type BuilderEdit = {
  id: string;
  revision: number;
  status: BuilderStatus;
  nextAction: string;
  note: string;
};

export const BUILDER_OFFERS = [
  { name: "Website launch or redesign", price: `${dollars(PRICING.launch)} one time · hosting from ${dollars(PRICING.hosting)}/mo`, decided: false },
  { name: "Website Care + Local Ads", price: `${dollars(PRICING.localAds)}/mo + ${dollars(PRICING.starterMedia)} starter Google budget`, decided: false },
  { name: "Build animation", price: "Pricing TBD", decided: false },
  { name: "Builder visualizer", price: `${dollars(PRICING.visualizerSetup)} setup + ${dollars(PRICING.visualizerMonthly)}/mo`, detail: "Show clients what their project will look like on their house.", decided: false },
  { name: "Google Business Profile", price: "Pricing TBD", decided: false },
  { name: "Custom software modules", price: "Pricing TBD", detail: "Timesheets, crew hub, and project management.", decided: false },
  { name: "Audit", price: `First hour free, then ${dollars(PRICING.auditHourly)}/hr`, detail: "Paid audit time is credited toward the project.", decided: true },
] as const;

const previewHosts = new Set([
  "ait-preview-jem-builders.vercel.app",
  "ait-preview-advanced-construction.vercel.app",
  "ait-preview-icor-building.vercel.app",
  "ait-preview-tidal-build.vercel.app",
]);

export function safeBuilderPreview(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      previewHosts.has(url.hostname) ? url.href : null;
  } catch { return null; }
}

export function activityText(event: BuilderActivity) {
  if (event.kind === "note") return event.body ?? "";
  const status = event.old_status !== event.new_status && event.new_status
    ? `Status: ${event.old_status ? BUILDER_STATUSES[event.old_status] + " → " : ""}${BUILDER_STATUSES[event.new_status]}`
    : "";
  const action = event.old_next_action !== event.new_next_action
    ? `Next action: ${event.new_next_action || "Cleared"}` : "";
  return [status, action].filter(Boolean).join(" · ");
}
