import { ProspectMapView } from "@/components/prospect-map-view";
import { getSavedRoutes } from "@/app/actions/routes";
import { requireOwner } from "@/lib/auth";
import { parseCrmFilters, PROSPECT_STAGES, stagesForScope, type ProspectScope } from "@/lib/crm";
import { computeRoutes, getUniqueCategories, getUniqueRouteIds, getUniqueTowns, type MappedProspect, type UnmappedProspect } from "@/lib/prospect-map";
import { salesOpener } from "@/lib/sales-interactions";

export async function CrmMap({
  scope,
  searchParams,
  sales,
}: {
  scope: ProspectScope;
  sales?: { status: string; segment: string };
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const filters = parseCrmFilters(searchParams);
  const { supabase } = await requireOwner();
  const allowed = sales && scope === "all" ? [...PROSPECT_STAGES] : stagesForScope(scope, filters.includeDnc === "1");

  const commonFields = "id, company, contact, website, city, region, industry, stage, lat, lng, miles_from_home, drive_minutes, route_id, visit_order, visit_opener, primary_opportunity, proposed_service, notes, lead_score";
  let query = supabase.from("prospects").select(sales ? commonFields + ",status,segment,demo_url,sales_opener" : commonFields)
    .in("stage", allowed).order("company").order("id");
  if (sales?.status) query = query.eq("status", sales.status);
  if (sales?.segment === "__unassigned") query = query.is("segment", null);
  else if (sales?.segment) query = query.eq("segment", sales.segment);
  const [first, savedRoutes] = await Promise.all([query.range(0, 999), getSavedRoutes()]);
  // PostgREST caps result size. Don't silently hide pins after the first thousand.
  type MapRecord = Omit<MappedProspect, "lat" | "lng"> & { lat: number | null; lng: number | null; sales_opener: string | null };
  if (first.error) {
    if (sales) return <p role="status" className="rounded-lg border p-4 text-sm">Live map records are unavailable. Check that the Sales Desk migration is installed on this database.</p>;
    throw new Error(first.error.message);
  }
  const records = (first.data ?? []) as unknown as MapRecord[];
  if (sales) {
    for (let start = records.length; start && start % 1000 === 0;) {
      const { data, error } = await query.range(start, start + 999);
      if (error) throw new Error("Could not load the remaining map records.");
      const next = (data ?? []) as unknown as MapRecord[];
      records.push(...next);
      if (next.length < 1000) break;
      start += next.length;
    }
  }

  const mapped: MappedProspect[] = [];
  const unmapped: UnmappedProspect[] = [];

  for (const row of records) {
    if (row.lat != null && row.lng != null) {
      mapped.push({
        id: row.id,
        company: row.company,
        contact: row.contact,
        website: row.website,
        city: row.city,
        region: row.region,
        industry: row.industry,
        stage: row.stage,
        lat: row.lat,
        lng: row.lng,
        miles_from_home: row.miles_from_home,
        drive_minutes: row.drive_minutes,
        route_id: row.route_id,
        visit_order: row.visit_order,
        visit_opener: sales && row.stage !== "do_not_contact" ? salesOpener({ sales_opener: row.sales_opener, segment: row.segment ?? null, demo_url: row.demo_url ?? null }) : sales ? null : row.visit_opener,
        status: row.status,
        segment: row.segment,
        demo_url: row.demo_url,
        primary_opportunity: row.primary_opportunity,
        proposed_service: row.proposed_service,
        notes: row.notes,
        lead_score: row.lead_score,
      });
    } else {
      unmapped.push({
        id: row.id,
        company: row.company,
        city: row.city,
        region: row.region,
        status: row.status,
        segment: row.segment,
        demo_url: row.demo_url,
      });
    }
  }

  return (
    <ProspectMapView
      mapped={mapped}
      unmapped={unmapped}
      routes={computeRoutes(mapped)}
      categories={getUniqueCategories(mapped)}
      routeIds={getUniqueRouteIds(mapped)}
      towns={getUniqueTowns(mapped)}
      savedRoutes={savedRoutes}
      scope={scope}
      initialFilters={filters}
      salesFilters={!!sales}
    />
  );
}
