import "server-only";
import { salesLink } from "./sales-interactions";

const labels: Record<string, string> = {
  READY: "Preview ready", BUILDING: "Building", INITIALIZING: "Starting",
  QUEUED: "Queued", ERROR: "Build failed", CANCELED: "Canceled", BLOCKED: "Blocked",
};
const inMotion = new Set(["BUILDING", "INITIALIZING", "QUEUED"]);
export const salesDeskWindowStart = (now = Date.now()) => new Date(now - 7 * 86400000).toISOString();

type Demo = { id: string; company: string; demo_url: string | null; demo_built_at: string | null; demo_vercel_project: string | null };

export async function websiteBuilds(rows: Demo[]) {
  const token = process.env.OPS_VERCEL_READ_TOKEN?.trim();
  const teamId = process.env.OPS_VERCEL_TEAM_ID?.trim();
  return Promise.all(rows.flatMap((row) => {
    const url = salesLink(row.demo_url);
    if (!url) return [];
    return [(async () => {
      const site = { id: row.id, name: row.company, url, builtAt: row.demo_built_at, state: null as string | null };
      if (!token || !teamId) return site;
      const host = new URL(url).hostname;
      const projectId = row.demo_vercel_project || (host.endsWith(".vercel.app") ? host.slice(0, -11) : "");
      if (!projectId || !/^[a-zA-Z0-9_-]+$/.test(projectId)) return site;
      try {
        const params = new URLSearchParams({ projectId, teamId, limit: "1" });
        const response = await fetch(`https://api.vercel.com/v7/deployments?${params}`, {
          headers: { Authorization: `Bearer ${token}` }, next: { revalidate: 60 }, signal: AbortSignal.timeout(3000),
        });
        if (!response.ok) return site;
        const latest = (await response.json()).deployments?.[0];
        const state = latest?.readyState ?? latest?.state;
        return typeof state === "string" && Object.hasOwn(labels, state) ? { ...site, state } : site;
      } catch {
        return site;
      }
    })()];
  }));
}

export function buildLabel(state: string | null) {
  return state && Object.hasOwn(labels, state) ? labels[state] : "Preview recorded";
}
export function buildInProgress(state: string | null) {
  return !!state && inMotion.has(state);
}
