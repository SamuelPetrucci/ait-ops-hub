import { BuilderProspectsBoard } from "@/components/builder-prospects-board";
import { Card, CardContent } from "@/components/ui/card";
import { requireOwner } from "@/lib/auth";
import { builderReviewMode } from "@/lib/builder-prospect-env";
import seed from "@/lib/builder-prospect-seeds.json";
import type { BuilderProspect } from "@/lib/builder-prospects";

export const metadata = { title: "Builder Prospects" };

export default async function BuilderProspectsPage() {
  const { supabase } = await requireOwner();
  if (builderReviewMode()) return <BuilderProspectsBoard initialProspects={seed as BuilderProspect[]} demo />;
  const { data, error } = await supabase.from("builder_prospects")
    .select("id, business_name, town, address, lat, lng, location_precision, preview_url, screenshot_path, pitch_track, services, email, email_verified, email_source, phone, hook, evidence_notes, software_score, status, next_action, revision")
    .order("business_name");
  if (error) return (
    <Card><CardContent className="space-y-1">
      <h1 className="font-display text-xl font-semibold">Builder Prospects is unavailable</h1>
      <p className="text-muted-foreground">{["42P01", "PGRST205"].includes(error.code)
        ? "The separate Builder Prospects migration has not been applied."
        : "The prospect list could not be loaded. Refresh to try again."}</p>
    </CardContent></Card>
  );
  return <BuilderProspectsBoard initialProspects={(data ?? []) as BuilderProspect[]} />;
}
