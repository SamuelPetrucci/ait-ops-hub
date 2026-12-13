import type { DiscoveredBusiness } from "@/lib/discovery/overpass";

export const MAX_RESEARCH_RADIUS = 35;
export const MAX_RESEARCH_RESULTS = 12;

export function parseResearchQuery(value: string) {
  const text = value.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  if (!text || text.length > 180) throw new Error("Enter a town and state in 180 characters or less.");
  const distance = text.match(/\b(\d{1,3})\s*(?:miles?|mi)\b/i);
  const location = text
    .replace(/\s+(?:within\s+)?\d{1,3}\s*(?:miles?|mi)(?:\s+(?:away|radius))?$/i, "")
    .replace(/^(?:(?:find|show me|look for|source)\s+)?(?:\d+\s+)?(?:local\s+)?(?:home builders?|builders?|remodelers?|contractors?|construction companies)\s+(?:in|near|around|within)\s+/i, "")
    .replace(/^(?:within\s+)?\d{1,3}\s*(?:miles?|mi)\s+(?:of|from)\s+/i, "")
    .trim();
  const radiusMiles = Math.min(MAX_RESEARCH_RADIUS, Math.max(1, Number(distance?.[1] ?? 15)));
  if (!location || !/[a-z]/i.test(location)) throw new Error("Enter a town and state, like Groton, CT.");
  return { location, radiusMiles };
}

export function safeResearchWebsite(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

const builderPattern = /\b(?:home ?build(?:er|ers|ing)?|construction|remodel(?:er|ers|ing)?|renovations?|general contractors?|design\s*(?:&|and)\s*build|carpent(?:ry|er|ers))\b/i;

export function rankResearchCandidates(rows: DiscoveredBusiness[]) {
  return rows.flatMap((row) => {
    if (!["node", "way", "relation"].includes(row.osmType) || !Number.isSafeInteger(row.osmId) || row.osmId <= 0) return [];
    const constructionListing = row.osmTags.office === "construction_company";
    const carpenterListing = row.osmTags.craft === "carpenter";
    if (!constructionListing && !carpenterListing && !builderPattern.test(row.company)) return [];
    const website = safeResearchWebsite(row.website);
    const contactListed = !!(row.email || row.phone);
    const score = (constructionListing ? 4 : carpenterListing ? 2 : 0) + (builderPattern.test(row.company) ? 3 : 0) + (contactListed ? 1 : 0) + (website ? 1 : 0);
    const reasons = [
      constructionListing ? "Tagged as a construction company" : carpenterListing ? "Tagged as carpentry" : "Business name suggests building or remodeling",
      website ? "Website URL listed; site not audited" : "No website URL in this listing; business may still have a site",
      contactListed ? "Contact listed; not verified" : "No contact listed",
    ];
    const town = [row.city, row.region].filter(Boolean).join(", ");
    const draft = `Hi ${row.company} team, I’m Samuel with AI Transformation LLC in Groton. I build websites and project visualizers for local builders. If helping clients picture a finished job earlier is something you’re working on, would you be open to a quick demo?\n\nSamuel Petrucci\nAI Transformation LLC`;
    const previewBrief = `Concept for ${row.company}: verify their service area and actual project types first. Lead with one approved project image, a simple quote CTA, and a short build animation or visualizer demo. Use placeholders clearly labeled as examples until the business approves its own photos and claims.`;
    return [{ id: row.osmKey, company: row.company, town, website, email: row.email, phone: row.phone, sourceUrl: `https://www.openstreetmap.org/${row.osmType}/${row.osmId}`, reasons, score, draft, previewBrief }];
  }).sort((a, b) => b.score - a.score || a.company.localeCompare(b.company)).slice(0, MAX_RESEARCH_RESULTS);
}

export type ResearchCandidate = ReturnType<typeof rankResearchCandidates>[number];
