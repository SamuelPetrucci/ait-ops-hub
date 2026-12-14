import Link from "next/link";
import { CrmMap } from "@/components/crm-map";
import { Button } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth";
import { parseScope } from "@/lib/crm";
import { SALES_STATUSES } from "@/lib/sales-interactions";

export const metadata = { title: "Sales Map" };

export default async function ProspectMapPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { supabase } = await requireOwner();
  const status = typeof params.status === "string" && Object.hasOwn(SALES_STATUSES, params.status) ? params.status : "";
  const segment = typeof params.segment === "string" && /^(?:__unassigned|[a-z][a-z0-9_-]{0,39})$/.test(params.segment) ? params.segment : "";
  const scope = params.scope ? parseScope(params.scope) : "all";
  const { data } = await supabase.rpc("ops_available_segments");
  const segments = [...new Set(["builder", ...(Array.isArray(data) ? data.filter((value): value is string => typeof value === "string") : []), ...(segment && segment !== "__unassigned" ? [segment] : [])])];
  const field = "min-h-11 w-full rounded-md border bg-background px-3 text-sm";
  return <main className="mx-auto max-w-7xl space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="font-display text-3xl font-semibold">Sales map</h1>
        <p className="text-sm text-muted-foreground">Same prospect records as the Sales Desk. A company needs coordinates to show up as a pin.</p></div>
      <Button asChild variant="outline"><Link href="/sales-desk">Back to Sales Desk</Link></Button>
    </header>
    <form action="/prospect-map" method="get" className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
      <label className="grid gap-1 text-sm">Segment<select name="segment" className={field} defaultValue={segment}>
        <option value="">All segments</option><option value="__unassigned">Unassigned</option>
        {segments.map((value) => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
      </select></label>
      <label className="grid gap-1 text-sm">Sales status<select name="status" className={field} defaultValue={status}>
        <option value="">All statuses</option>
        {Object.entries(SALES_STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <Button type="submit" className="min-h-11">Apply filters</Button>
      <Button asChild variant="outline" className="min-h-11"><Link href="/prospect-map">Reset</Link></Button>
    </form>
    <CrmMap key={`${segment}:${status}`} scope={scope} searchParams={{ ...params, includeDnc: "1" }} sales={{ status, segment }} />
  </main>;
}
