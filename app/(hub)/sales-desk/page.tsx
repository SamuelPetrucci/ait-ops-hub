import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Bot, Hammer, Inbox, Send } from "lucide-react";
import type { ReactNode } from "react";
import { SalesResearch } from "@/components/sales-research";
import { CopyTalkingPoint, RefreshSalesDesk } from "@/components/copy-talking-point";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOwner } from "@/lib/auth";
import { builderReviewMode } from "@/lib/builder-prospect-env";
import seed from "@/lib/builder-prospect-seeds.json";
import { BUILDER_STATUSES, type BuilderTrack, type BuilderStatus } from "@/lib/builder-prospects";
import { stageLabel } from "@/lib/constants";
import { buildInProgress, buildLabel, salesDeskWindowStart, websiteBuilds } from "@/lib/sales-builds";

export const metadata = { title: "Sales Desk" };

const time = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
});
function when(value: string | null | undefined) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? time.format(date) + " ET" : "No time recorded";
}

function words(value: string | null | undefined) {
  return (value || "").replace(/[_-]/g, " ").replace(/\s+/g, " ").trim();
}
const isWebsiteTask = (title: string) => /\b(?:web ?site|landing page|visualizer|build animation|site redesign|site preview|site build|site mockup|web design)\b/i.test(title);
const label = (title: string) => title.length > 150 ? title.slice(0, 147) + "…" : title;
const isSent = (row: { status: string; sent_at: string | null }) => row.status === "sent" && !!row.sent_at;
const builderOpener: Record<BuilderTrack, string> = {
  weak_site: "I put together a website preview that makes it easier for homeowners to ask for a quote. Want to see it?",
  visualizer: "I’m not pitching a site replacement. I’d like to show you how a build animation and visualizer could help clients picture the finished project.",
  in_between: "I made a short preview to show how a clearer mobile site and project visuals could help homeowners take the next step. Want a quick look?",
};

export default async function SalesDeskPage() {
  const { supabase } = await requireOwner();
  const since = salesDeskWindowStart();
  const demo = builderReviewMode();
  const [latest, qualified, tasks, roster, jarvisActivity, outreachQueue, outreachSent, inbox, builders, buildFeed] = await Promise.all([
    supabase.from("prospects").select("id,company,city,stage,created_at", { count: "exact" })
      .gte("created_at", since).order("created_at", { ascending: false }).limit(6),
    supabase.from("prospects").select("id,company,city,industry,outreach_angle,visit_opener,proposed_service,lead_score", { count: "exact" })
      .eq("stage", "qualified").order("lead_score", { ascending: false, nullsFirst: false }).limit(8),
    supabase.from("tasks").select("id,title,status,assigned_agent,due_date,prospect_id")
      .in("status", ["not_started", "in_progress", "blocked"]).order("created_at", { ascending: false }).limit(100),
    supabase.from("agents").select("id,name,status,last_active_at,role").ilike("name", "%jarvis%").limit(10),
    supabase.from("activities").select("id,actor,action,entity_type,created_at")
      .ilike("actor", "%jarvis%").order("created_at", { ascending: false }).limit(5),
    supabase.from("outreach_messages").select("id,prospect_id,subject,status,channel,created_at,sent_at")
      .in("status", ["pending_approval", "approved"]).order("created_at", { ascending: false }).limit(6),
    supabase.from("outreach_messages").select("id,prospect_id,subject,status,channel,sent_at")
      .eq("status", "sent").not("sent_at", "is", null).order("sent_at", { ascending: false }).limit(6),
    supabase.from("sms_messages").select("id", { count: "exact", head: true }).eq("direction", "inbound").gte("created_at", since),
    demo ? Promise.resolve({ data: seed, error: null })
      : supabase.from("builder_prospects").select("id,business_name,town,pitch_track,hook,status").order("business_name").limit(12),
    websiteBuilds(),
  ]);
  const websiteTasks = (tasks.data ?? []).filter((row) => isWebsiteTask(row.title)).slice(0, 8);
  const sent = (outreachSent.data ?? []).filter(isSent);
  const queued = outreachQueue.data ?? [];
  const builderRows = (builders.data ?? []).filter((row) => row.status !== "do_not_contact");
  const activeTasks = (tasks.data ?? []).filter((row) => /\bjarvis\b/i.test(row.assigned_agent ?? "")).slice(0, 5);
  const jarvis = roster.data?.find((row) => /^jarvis$/i.test(row.name)) ?? roster.data?.[0];
  const companies = new Map<string, string>();
  const companyIds = [...new Set([...sent, ...queued].map((row) => row.prospect_id).filter(Boolean))];
  if (companyIds.length) {
    const names = await supabase.from("prospects").select("id,company").in("id", companyIds);
    for (const row of names.data ?? []) companies.set(row.id, row.company);
  }

  return <div className="space-y-5">
    <header className="panel relative overflow-hidden rounded-3xl px-4 py-6 ring-1 ring-ink/10 sm:px-7">
      <div className="mesh" aria-hidden /><div className="relative space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-signal">AI Transformation · CRM</p>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Sales Desk</h1>
        <p className="max-w-xl text-sm text-muted-foreground">See what Jarvis has logged, what’s being built, who’s ready for outreach, and what was actually sent.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button asChild className="min-h-10"><Link href="#talking-points">Talking points</Link></Button>
          <Button asChild variant="outline" className="min-h-10"><Link href="/builder-prospects">Builder Prospects</Link></Button>
          <Button asChild variant="outline" className="min-h-10"><Link href="/crm">All leads</Link></Button>
          <Button asChild variant="outline" className="min-h-10"><Link href="/outreach-desk">Draft an email</Link></Button>
          <RefreshSalesDesk />
        </div>
      </div>
    </header>
    <SalesResearch />
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Metric label="Leads added · 7 days" value={latest.error ? "—" : latest.count ?? 0} />
      <Metric label="Qualified leads" value={qualified.error ? "—" : qualified.count ?? 0} />
      <Metric label="Inbound texts · 7 days" value={inbox.error ? "—" : inbox.count ?? 0} />
      <Metric label={buildFeed.live ? "Previews building" : "Known preview sites"} value={buildFeed.live
        ? buildFeed.sites.filter((row) => buildInProgress(row.state)).length : buildFeed.sites.length} />
    </div>
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <Panel title="Jarvis" icon={<Bot className="size-4" />}>
        {roster.error || jarvisActivity.error ? <Empty>Some agent information could not be loaded.</Empty> : null}
        {jarvis ? <div><Badge variant="outline">{words(jarvis.status)} · roster status</Badge>
          <p className="mt-1 text-xs text-muted-foreground">Last recorded activity: {when(jarvis.last_active_at ?? jarvisActivity.data?.[0]?.created_at)}</p></div>
          : !jarvisActivity.data?.length && !activeTasks.length ? <Empty>No Jarvis activity is recorded in Ops Hub yet. This panel isn’t a live connection to an external bot.</Empty> : null}
        {!!activeTasks.length && <ul className="space-y-2">{activeTasks.map((row) =>
          <li key={row.id} className="rounded-lg border p-2"><p className="break-words">{label(row.title)}</p><Badge variant="outline">{words(row.status)}</Badge></li>)}</ul>}
        {!!jarvisActivity.data?.length && <ul className="space-y-1">{jarvisActivity.data.map((row) =>
          <li key={row.id} className="flex flex-wrap justify-between gap-1 border-t py-1 text-sm"><span className="capitalize">{words(row.action)} · {words(row.entity_type)}</span><span className="text-xs text-muted-foreground">{when(row.created_at)}</span></li>)}</ul>}
      </Panel>
      <Panel title="Leads coming in" icon={<Inbox className="size-4" />}>
        <p className="text-sm text-muted-foreground">Newest CRM entries from the last seven days. This list includes researched and imported records, not just inbound inquiries.</p>
        {latest.error ? <Empty>The latest lead records could not be loaded.</Empty>
          : !latest.data?.length ? <Empty>No leads added in the last seven days.</Empty>
          : latest.data.map((row) => <Link className="flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 py-2 hover:bg-muted" key={row.id} href={`/companies/${row.id}`}>
            <span className="min-w-0"><span className="block break-words font-medium">{row.company}</span><span className="text-xs text-muted-foreground">{row.city ? `${row.city} · ` : ""}{when(row.created_at)}</span></span>
            <Badge variant="outline">{stageLabel(row.stage)}</Badge>
          </Link>)}
        <Link className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline" href="/sms">Open inbound SMS</Link>
      </Panel>
    </div>
    <Panel title="Websites in progress & previews" icon={<Hammer className="size-4" />}>
      <h3 className="font-semibold">Open website work</h3>
      {tasks.error ? <Empty>Build tasks could not be loaded.</Empty>
        : !websiteTasks.length ? <Empty>No open website or visualizer work found in recent Ops Hub tasks.</Empty>
        : <ul className="grid gap-2 sm:grid-cols-2">{websiteTasks.map((row) =>
          <li key={row.id} className="min-w-0 rounded-lg border p-3">
            <p className="break-words font-medium">{row.prospect_id
              ? <Link href={`/companies/${row.prospect_id}`} className="text-primary hover:underline">{label(row.title)}</Link>
              : label(row.title)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{words(row.status)}{row.assigned_agent ? ` · ${row.assigned_agent}` : ""}{row.due_date ? ` · Due ${row.due_date}` : ""}</p>
          </li>)}</ul>}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
        <h3 className="font-semibold">Website previews</h3>
        <p className="text-xs text-muted-foreground">{buildFeed.live ? "Vercel status · refreshes about every minute"
          : `Vercel snapshot · checked ${when(buildFeed.checkedAt)}${buildFeed.unavailable ? " · live status partly unavailable" : " · live sync not configured"}`}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{buildFeed.sites.map((site) =>
        <article key={site.id} className="flex min-w-0 flex-col gap-2 rounded-lg border p-2.5">
          {seed.some((row) => row.id === site.slug) && <div className="relative aspect-video overflow-hidden rounded-md bg-muted">
            <Image src={`/builder-previews/${site.slug}.webp`} alt={`${site.name} website preview`} fill
              sizes="(max-width: 640px) 100vw, 25vw" className="object-cover object-top" />
          </div>}
          <div className="flex flex-wrap items-center justify-between gap-1"><h4 className="break-words font-medium">{site.name}</h4>
            <Badge variant="secondary">{buildLabel(site.state)}</Badge></div>
          <p className="text-xs text-muted-foreground">{when(site.builtAt)}</p>
          {site.url && <Button asChild size="sm" variant="outline" className="mt-auto min-h-10"><a
            href={site.url} target="_blank" rel="noopener noreferrer">Open preview <ArrowUpRight aria-hidden /></a></Button>}
        </article>)}</div>
    </Panel>
    <div id="talking-points" className="scroll-mt-32">
      <Panel title="Talking points for outreach">
        <p className="text-sm text-muted-foreground">Draft openers for a call, visit, or message. Nothing here sends outreach.</p>
        <h3 className="font-semibold">Qualified leads</h3>
        {qualified.error ? <Empty>The qualified-lead list could not be loaded.</Empty>
          : !qualified.data?.length ? <Empty>No leads are marked Qualified yet.</Empty>
          : <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{qualified.data.map((row) => {
            const note = label(row.visit_opener?.trim() || row.outreach_angle?.trim() || (
              row.proposed_service ? `Hi, I’m Samuel with AI Transformation. Would a quick look at ${row.proposed_service.trim()} be useful for your team?`
                : "Hi, I’m Samuel with AI Transformation. What would make it easier for a new customer to find you and ask for a quote?"
            ));
            return <article key={row.id} className="grid min-w-0 gap-2 rounded-lg border p-3">
              <Link className="w-fit break-words font-semibold text-primary hover:underline" href={`/companies/${row.id}`}>{row.company}</Link>
              <p className="break-words text-sm">{note}</p><CopyTalkingPoint text={note} />
              <Link className="w-fit py-2 text-sm text-primary underline" href={`/outreach-desk?prospect=${encodeURIComponent(row.id)}`}>Draft email</Link>
            </article>;
          })}</div>}
        <h3 className="pt-1 font-semibold">Builder preview pitches{demo ? " · preview seed list" : ""}</h3>
        {builders.error ? <Empty>Builder pitches are not available.</Empty>
          : !builderRows.length ? <Empty>No builder pitches are available.</Empty>
          : <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{builderRows.map((row) => {
            const opener = builderOpener[row.pitch_track as BuilderTrack];
            return <article key={row.id} className="grid min-w-0 gap-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">{row.business_name}</h4>
                <Badge variant="outline">{BUILDER_STATUSES[row.status as BuilderStatus]}</Badge></div>
              <p className="text-xs text-muted-foreground">Research hook: {row.hook}</p>
              <p className="text-sm">{opener}</p><CopyTalkingPoint text={opener} />
            </article>;
          })}</div>}
      </Panel>
    </div>
    <Panel title="Outreach" icon={<Send className="size-4" />}>
      <div className="grid gap-4 sm:grid-cols-2">
        <OutreachList title="Awaiting review or approved" rows={queued} companies={companies} unavailable={!!outreachQueue.error} />
        <OutreachList title="Logged as sent" rows={sent} companies={companies} unavailable={!!outreachSent.error} />
      </div>
      <p className="text-xs text-muted-foreground">Sent means a sent time was recorded in Ops Hub. It does not confirm inbox delivery.</p>
    </Panel>
  </div>;
}

function Panel({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return <Card className="min-w-0"><CardHeader><CardTitle className="flex items-center gap-2 font-display text-lg">{icon}{title}</CardTitle></CardHeader>
    <CardContent className="space-y-2">{children}</CardContent></Card>;
}
function Empty({ children }: { children: ReactNode }) { return <p className="rounded-lg bg-muted/45 p-3 text-sm text-muted-foreground">{children}</p>; }
function Metric({ label, value }: { label: string; value: string | number }) {
  return <Card size="sm"><CardContent><strong className="block text-2xl font-semibold tabular-nums">{value}</strong><span className="text-xs text-muted-foreground sm:text-sm">{label}</span></CardContent></Card>;
}
function OutreachList({ title, rows, companies, unavailable }: {
  title: string; rows: { id: string; prospect_id: string | null; subject: string | null; channel: string; status: string; sent_at: string | null }[];
  companies: Map<string,string>; unavailable: boolean;
}) {
  return <section className="min-w-0 space-y-2"><h3 className="font-semibold">{title}</h3>
    {unavailable ? <Empty>Outreach data is unavailable.</Empty> : !rows.length ? <Empty>No matching items recorded.</Empty>
      : <ul className="space-y-2">{rows.map((row) => <li key={row.id} className="space-y-1 rounded-lg border p-2.5">
        <p className="break-words font-medium">{row.subject || words(row.channel) || "Outreach message"}</p>
        <div className="flex flex-wrap items-center gap-2">
          {row.prospect_id && <Link className="text-sm text-primary underline" href={`/companies/${row.prospect_id}`}>{companies.get(row.prospect_id) || "Open prospect"}</Link>}
          <Badge variant="outline" className="capitalize">{words(row.status)}</Badge>
          {isSent(row) && <span className="text-xs text-muted-foreground">{when(row.sent_at)}</span>}
        </div></li>)}</ul>}
  </section>;
}
