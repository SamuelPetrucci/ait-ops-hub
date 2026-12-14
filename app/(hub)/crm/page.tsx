import { CrmChrome } from "@/components/crm-chrome";
import { ProspectDirectory } from "@/components/prospect-directory";
import { CrmMap } from "@/components/crm-map";
import {
  parseCrmFilters,
  parseScope,
  parseView,
  SCOPE_LABELS,
} from "@/lib/crm";
export const metadata = { title: "CRM" };

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const scope = parseScope(params.scope);
  const view = parseView(params.view);
  const filters = parseCrmFilters(params);

  const title = view === "map" ? "Sales map" : SCOPE_LABELS[scope];
  const description =
    view === "map"
      ? "Filter by every pipeline status — Researched through Delivered, plus Lost."
      : scope === "clients"
        ? "Audit paid, won, and delivered companies."
        : scope === "all"
          ? "Full pipeline statuses available to filter: Researched → Delivered, Lost, DNC."
          : "Filter by Researched, Qualified, Draft, Sent, Replied, Meeting, Proposal, Won, and more.";

  return (
    <CrmChrome scope={scope} view={view} filters={filters} title={title} description={description}>
      {view === "map" ? <CrmMap scope={scope} searchParams={params} /> : <ProspectDirectory scope={scope} searchParams={params} />}
    </CrmChrome>
  );
}
