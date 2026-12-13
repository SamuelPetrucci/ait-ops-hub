import { requireOwner } from "@/lib/auth";
import { OutreachComposer } from "@/components/outreach-composer";
import { outreachConfig } from "@/lib/ops-outreach-env";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatWhen } from "@/lib/format";

export const metadata = { title: "Outreach Desk" };

export default async function OutreachDeskPage({ searchParams }: {
  searchParams: Promise<{ prospect?: string; from?: string }>;
}) {
  const { supabase } = await requireOwner();
  const config = outreachConfig();
  const params = await searchParams;
  const [prospects, log] = await Promise.all([
    supabase.from("prospects").select("id,company,outreach_angle")
      .in("stage", ["qualified", "draft", "approved", "replied", "meeting_booked"])
      .order("company").limit(100),
    config.enabled ? supabase.from("ops_reviewed_outreach")
      .select("id,recipient,subject,status,created_at,accepted_at").order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const rows = (prospects.data ?? []) as { id: string; company: string; outreach_angle: string | null }[];
  return <div className="mx-auto w-full max-w-4xl space-y-4">
    <header><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Sales Desk</p>
      <h1 className="font-display text-3xl font-semibold">Outreach Desk</h1>
      <p className="mt-1 text-sm text-muted-foreground">Prepare one email, review the exact envelope, and approve it yourself. No sequences or automatic sends.</p></header>
    {prospects.error && <p role="status" className="text-sm text-muted-foreground">The CRM prospect list couldn’t load. You can still draft from scratch.</p>}
    <OutreachComposer prospects={rows} initialId={typeof params.prospect === "string" ? params.prospect : ""}
      useResearchDraft={params.from === "research"} canSend={config.enabled} sender={config.enabled ? config.sender : ""}
      postalAddress={config.enabled ? config.postalAddress : ""} />
    {config.enabled && <Card><CardHeader><CardTitle>Recent delivery requests</CardTitle></CardHeader>
      <CardContent className="space-y-1">
        {log.error ? <p role="alert">Couldn’t load the send log.</p>
          : !log.data?.length ? <p className="text-muted-foreground">No sends recorded.</p>
          : log.data.map((row) => <article key={row.id} className="break-words border-b py-2 last:border-b-0">
            <p className="font-medium">{row.subject}</p>
            <p className="text-xs text-muted-foreground">{row.recipient} · {row.status === "accepted" ? "Provider accepted (not delivery confirmation)" : row.status} · {formatWhen(row.accepted_at || row.created_at)}</p>
          </article>)}
      </CardContent></Card>}
  </div>;
}
