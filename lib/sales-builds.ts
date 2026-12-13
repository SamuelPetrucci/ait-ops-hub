import "server-only";
import previewSnapshot from "@/lib/sales-preview-snapshot.json";

const labels: Record<string, string> = {
  READY: "Preview ready", BUILDING: "Building", INITIALIZING: "Starting",
  QUEUED: "Queued", ERROR: "Build failed", CANCELED: "Canceled", BLOCKED: "Blocked",
};
const inMotion = new Set(["BUILDING", "INITIALIZING", "QUEUED"]);

export function salesDeskWindowStart(now = Date.now()) {
  return new Date(now - 7 * 86400000).toISOString();
}

export async function websiteBuilds() {
  const token = process.env.OPS_VERCEL_READ_TOKEN?.trim();
  const teamId = process.env.OPS_VERCEL_TEAM_ID?.trim();
  if (!token || !teamId) return { ...previewSnapshot, live: false, unavailable: false };
  const sites = await Promise.all(previewSnapshot.sites.map(async (site) => {
    try {
      const params = new URLSearchParams({ projectId: site.id, teamId, limit: "1" });
      const res = await fetch(`https://api.vercel.com/v7/deployments?${params}`, {
        headers: { Authorization: `Bearer ${token}` }, next: { revalidate: 60 }, signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) return { ...site, stale: true };
      const data = await res.json();
      const latest = data.deployments?.[0];
      const state = latest?.readyState ?? latest?.state;
      if (!latest || typeof latest.created !== "number" || !(state in labels)) return { ...site, stale: true };
      return { ...site, state, builtAt: new Date(latest.created).toISOString(), stale: false };
    } catch {
      return { ...site, stale: true };
    }
  }));
  return { sites, checkedAt: previewSnapshot.checkedAt, live: sites.every((site) => !site.stale), unavailable: sites.some((site) => site.stale) };
}

export function buildLabel(state: string) {
  return Object.hasOwn(labels, state) ? labels[state] : "Unknown";
}
export function buildInProgress(state: string) {
  return inMotion.has(state);
}
