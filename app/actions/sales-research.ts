"use server";

import { requireOwner } from "@/lib/auth";
import { discoverAreaBusinesses } from "@/lib/discovery/overpass";
import { parseResearchQuery, rankResearchCandidates, type ResearchCandidate } from "@/lib/sales-research";

export async function researchSalesArea(query: string): Promise<
  { area: string; radiusMiles: number; candidates: ResearchCandidate[] } | { error: string }
> {
  await requireOwner();
  let input;
  try {
    if (typeof query !== "string") throw new Error("Enter a town and state.");
    input = parseResearchQuery(query);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Enter a town and state." };
  }
  try {
    const result = await discoverAreaBusinesses({
      locationQuery: input.location,
      radiusMiles: input.radiusMiles,
      categoryIds: ["contractor"],
    });
    return { area: result.center.label, radiusMiles: result.radiusMiles, candidates: rankResearchCandidates(result.businesses) };
  } catch {
    return { error: "Could not search the map. Check the town and state, or try again shortly." };
  }
}
