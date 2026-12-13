"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Building2, CheckCircle2, LayoutGrid, MapPin, Table2 } from "lucide-react";
import { loadBuilderActivity, saveBuilderProspect } from "@/app/actions/builder-prospects";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  activityText, BUILDER_OFFERS, BUILDER_STATUSES, BUILDER_TRACKS, safeBuilderPreview,
  type BuilderActivity, type BuilderEdit, type BuilderProspect, type BuilderStatus, type BuilderTrack,
} from "@/lib/builder-prospects";

const BuilderSalesMap = dynamic(() => import("./prospect-map-client").then((m) => m.BuilderSalesMap), {
  ssr: false, loading: () => <p className="rounded-xl bg-card p-8 text-muted-foreground">Loading sales map…</p>,
});
const selectClass = "min-h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm";
const demoKey = "ait-builder-outreach-preview-v1";
type DemoRecord = Pick<BuilderProspect, "status" | "next_action" | "revision"> & { activity: BuilderActivity[] };
type DemoState = Record<string, DemoRecord>;
type Save = (edit: BuilderEdit) => Promise<string | null>;

const prettyDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York",
});

function readDemo(): DemoState {
  try { return JSON.parse(sessionStorage.getItem(demoKey) ?? "{}") || {}; } catch { return {}; }
}

function Contact({ row }: { row: BuilderProspect }) {
  return <div className="flex flex-col gap-1 text-sm">
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      {row.status === "do_not_contact"
        ? <span className="break-all">{row.email}</span>
        : <a className="break-all text-primary underline-offset-2 hover:underline" href={`mailto:${row.email}`}>{row.email}</a>}
      <Badge variant={row.email_verified ? "secondary" : "outline"}>{row.email_verified ? "Verified" : "Unverified"}</Badge>
    </div>
    {row.email_source && <span className="text-xs text-muted-foreground">{row.email_source}</span>}
    {row.status === "do_not_contact"
      ? <span>{row.phone}</span>
      : <a className="w-fit text-primary underline-offset-2 hover:underline" href={`tel:+1${row.phone.replace(/\D/g, "")}`}>{row.phone}</a>}
  </div>;
}

function PreviewLink({ row }: { row: BuilderProspect }) {
  const href = safeBuilderPreview(row.preview_url);
  return href && <Button asChild variant="outline" className="min-h-10"><a
    href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${row.business_name} preview in a new tab`}>
    Open preview <ArrowUpRight aria-hidden="true" /></a></Button>;
}

function ServiceTags({ services }: { services: string[] }) {
  return <div className="flex flex-wrap gap-1.5">
    {services.map((service) => <Badge key={service} variant="secondary" className="h-auto min-h-5 whitespace-normal">{service}</Badge>)}
  </div>;
}

function EditOutreach({ row, onSave }: { row: BuilderProspect; onSave: Save }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState(row.status);
  const [nextAction, setNextAction] = useState(row.next_action);
  const [note, setNote] = useState("");
  const changed = status !== row.status || nextAction.trim() !== row.next_action || !!note.trim();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !changed) return;
    setError("");
    startTransition(async () => {
      try {
        const problem = await onSave({ id: row.id, revision: row.revision, status, nextAction: nextAction.trim(), note: note.trim() });
        if (problem) setError(problem);
        else setNote("");
      } catch { setError("Could not save. Your edits are still here."); }
    });
  }
  return <form onSubmit={submit} className="grid min-w-0 gap-2" aria-label={`Edit outreach for ${row.business_name}`}>
    <label className="grid gap-1 text-xs font-medium">Outreach status
      <select className={selectClass} value={status} disabled={pending} onChange={(e) => setStatus(e.target.value as BuilderStatus)}>
        {Object.entries(BUILDER_STATUSES).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-xs font-medium">Next action
      <Input value={nextAction} onChange={(e) => setNextAction(e.target.value)} maxLength={400} placeholder="e.g. Follow up Tuesday" disabled={pending} className="min-h-11 text-base sm:text-sm" />
    </label>
    <label className="grid gap-1 text-xs font-medium">Add an activity note
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2}
        placeholder="e.g. Spoke with the owner on site" disabled={pending} className="text-base sm:text-sm" />
    </label>
    <Button type="submit" className="min-h-11 justify-self-start" disabled={!changed || pending}>
      {pending ? "Saving…" : "Save outreach"}
    </Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </form>;
}

function Hero({ row }: { row: BuilderProspect }) {
  return <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
    <Image src={row.screenshot_path} alt={`${row.business_name} preview homepage`} fill
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover object-top" />
  </div>;
}

function ActivityLog({ row, demo, local }: { row: BuilderProspect; demo: boolean; local: BuilderActivity[] }) {
  const [result, setResult] = useState<{ activity: BuilderActivity[] } | { error: string }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (demo) return;
    let live = true;
    loadBuilderActivity(row.id).then((data) => { if (live) setResult(data); })
      .catch(() => { if (live) setResult({ error: "Could not load the activity log." }); });
    return () => { live = false; };
  }, [row.id, row.revision, demo, retry]);
  const list = demo ? local : result && "activity" in result ? result.activity : null;
  return <section aria-label="Activity log" className="space-y-2">
    <h3 className="text-base font-semibold">Recent activity</h3>
    {!demo && result && "error" in result ? <div className="space-y-2"><p role="alert">{result.error}</p>
      <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>Retry</Button></div>
      : list === null ? <p className="text-muted-foreground" role="status">Loading activity…</p>
      : !list.length ? <p className="text-muted-foreground">No outreach logged yet.</p>
      : <ol className="space-y-2">{list.map((event) => <li key={event.id} className="rounded-md border p-2.5">
        <time className="text-xs text-muted-foreground" dateTime={event.created_at}>{prettyDate.format(new Date(event.created_at))} ET</time>
        <p className="mt-1 whitespace-pre-wrap break-words">{activityText(event)}</p>
      </li>)}</ol>}
  </section>;
}

function DrawerBody({ row, onSave, demo, local }: { row: BuilderProspect; onSave: Save; demo: boolean; local: BuilderActivity[] }) {
  const [embed, setEmbed] = useState(false);
  const href = safeBuilderPreview(row.preview_url);
  return <>
    <SheetHeader className="space-y-1 pr-12">
      <SheetTitle className="font-display text-xl">{row.business_name}</SheetTitle>
      <SheetDescription>{row.address || row.town}{row.location_precision === "town" ? " · Approximate map pin" : ""}</SheetDescription>
    </SheetHeader>
    <div className="space-y-5 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="flex flex-wrap gap-1.5"><Badge>{BUILDER_TRACKS[row.pitch_track]}</Badge>
        <Badge variant="outline">{BUILDER_STATUSES[row.status]}</Badge>
        <Badge variant="outline">Software: {row.software_score === null ? "Not scored" : `${row.software_score}/10`}</Badge></div>
      <Contact row={row} />
      <div><h3 className="font-semibold">Outreach hook</h3><p className="text-muted-foreground">{row.hook}</p></div>
      <div><h3 className="font-semibold">Evidence notes</h3><p className="text-muted-foreground">{row.evidence_notes || "No evidence notes supplied."}</p></div>
      <ServiceTags services={row.services} />
      <div className="rounded-xl border p-3"><EditOutreach key={row.revision} row={row} onSave={onSave} /></div>
      <ActivityLog key={row.revision} row={row} demo={demo} local={local} />
      <section className="space-y-2" aria-label="Website preview">
        <div className="flex flex-wrap gap-2"><PreviewLink row={row} />
          {href && <Button variant="outline" className="min-h-10" aria-expanded={embed} onClick={() => setEmbed(!embed)}>
            {embed ? "Show screenshot" : "Load live preview"}</Button>}</div>
        {embed && href ? <>
          <iframe src={href} title={`${row.business_name} live website preview`} sandbox="allow-scripts"
            referrerPolicy="no-referrer" className="h-[min(65dvh,550px)] w-full rounded-lg border bg-white" />
          <p className="text-xs text-muted-foreground">If the site blocks embedding, use Open preview.</p>
        </> : <Hero row={row} />}
      </section>
    </div>
  </>;
}

export function BuilderProspectsBoard({ initialProspects, demo = false }: { initialProspects: BuilderProspect[]; demo?: boolean }) {
  const [track, setTrack] = useState<BuilderTrack | "">("");
  const [status, setStatus] = useState<BuilderStatus | "">("");
  const [view, setView] = useState<"gallery" | "table" | "map">("gallery");
  const [drawer, setDrawer] = useState<string | null>(null);
  const [inlineEdit, setInlineEdit] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [overrides, setOverrides] = useState<Record<string, BuilderProspect>>({});
  const [demoState, setDemoState] = useState<DemoState>({});
  useEffect(() => {
    if (!demo) return;
    let active = true;
    queueMicrotask(() => { if (active) setDemoState(readDemo()); });
    return () => { active = false; };
  }, [demo]);
  const rows = useMemo(() => initialProspects.map((row) => {
    if (demo) {
      const edit = demoState[row.id];
      return edit ? { ...row, status: edit.status, next_action: edit.next_action, revision: edit.revision } : row;
    }
    const edit = overrides[row.id];
    return edit && edit.revision >= row.revision ? edit : row;
  }), [initialProspects, demo, demoState, overrides]);
  const filtered = useMemo(() => rows.filter((row) => (!track || row.pitch_track === track) && (!status || row.status === status)), [rows, track, status]);
  const pins = useMemo(() => filtered.map((row) => ({
    id: row.id, name: row.business_name, town: row.town, lat: row.lat, lng: row.lng,
    status: BUILDER_STATUSES[row.status], approximate: row.location_precision === "town",
  })), [filtered]);
  const selected = rows.find((row) => row.id === drawer);

  async function save(edit: BuilderEdit) {
    if (demo) {
      const state = readDemo();
      const prior = state[edit.id] ?? rows.find((row) => row.id === edit.id);
      if (!prior || prior.revision !== edit.revision) return "This prospect was edited elsewhere. Refresh before saving.";
      const events: BuilderActivity[] = [];
      const common = { prospect_id: edit.id, created_at: new Date().toISOString() };
      if (edit.note) events.push({ ...common, id: crypto.randomUUID(), kind: "note", body: edit.note,
        old_status: null, new_status: null, old_next_action: null, new_next_action: null });
      if (prior.status !== edit.status || prior.next_action !== edit.nextAction) events.push({
        ...common, id: crypto.randomUUID(), kind: "outreach_update", body: null, old_status: prior.status,
        new_status: edit.status, old_next_action: prior.next_action, new_next_action: edit.nextAction,
      });
      const next = { ...state, [edit.id]: { status: edit.status, next_action: edit.nextAction, revision: edit.revision + 1,
        activity: [...events, ...(state[edit.id]?.activity ?? [])].slice(0, 50) } };
      try { sessionStorage.setItem(demoKey, JSON.stringify(next)); }
      catch { return "This browser tab could not save the preview edit."; }
      setDemoState(next);
    } else {
      const result = await saveBuilderProspect(edit);
      if ("error" in result) return result.error;
      setOverrides((state) => ({ ...state, [edit.id]: result.prospect }));
    }
    setNotice(demo ? "Outreach saved in this preview tab." : "Outreach saved.");
    return null;
  }

  const counts: { label: string; count: number; value: BuilderStatus | "" }[] = [
    { label: "Total prospects", count: rows.length, value: "" },
    ...Object.entries(BUILDER_STATUSES).map(([value, label]) => ({ label, count: rows.filter((row) => row.status === value).length, value: value as BuilderStatus })),
  ];
  return <div className="space-y-5">
    <header className="space-y-1">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><Building2 className="size-4" /> Builder outreach</p>
      <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Builder Prospects</h1>
      <p className="text-sm text-muted-foreground">A separate pipeline for website, build animation, and visualizer pitches.</p>
    </header>
    {demo && <p role="note" className="rounded-lg border border-amber-400/60 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      Preview data. Changes stay in this browser tab; nothing is written to the database.</p>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Outreach counts">
      {counts.map(({ label, count, value }) => <Button key={label} variant={status === value ? "secondary" : "outline"}
        aria-pressed={status === value} onClick={() => setStatus(value)}
        className="h-auto min-h-14 min-w-0 justify-between whitespace-normal text-left">
        <span className="text-xs sm:text-sm">{label}</span><strong className="text-lg tabular-nums">{count}</strong>
      </Button>)}
    </div>
    <Card><CardContent className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 flex-1 basis-44 gap-1 text-xs font-medium">Pitch track
        <select className={selectClass} value={track} onChange={(e) => setTrack(e.target.value as BuilderTrack | "")}>
          <option value="">All pitch tracks</option>{Object.entries(BUILDER_TRACKS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 flex-1 basis-40 gap-1 text-xs font-medium">Outreach status
        <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as BuilderStatus | "")}>
          <option value="">All statuses</option>{Object.entries(BUILDER_STATUSES).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <div role="group" aria-label="Prospect view" className="flex w-full flex-wrap gap-1 sm:w-auto">
        {([["gallery", "Gallery", LayoutGrid], ["table", "Table", Table2], ["map", "Sales map", MapPin]] as const).map(([value,label,Icon]) =>
          <Button key={value} className="min-h-11 flex-1 sm:flex-none" variant={view === value ? "default" : "outline"}
            aria-pressed={view === value} onClick={() => setView(value)}><Icon aria-hidden="true" />{label}</Button>)}
      </div>
    </CardContent></Card>
    <p role="status" className="text-sm text-muted-foreground">{filtered.length} of {rows.length} prospects{notice ? ` · ${notice}` : ""}</p>
    {!filtered.length ? <Card><CardContent>No prospects match these filters.</CardContent></Card>
      : view === "map" ? <section aria-label="Builder prospects sales map" className="space-y-3">
        <BuilderSalesMap pins={pins} onOpen={setDrawer} />
        <div className="flex flex-wrap gap-2">{filtered.map((row) =>
          <Button key={row.id} variant="outline" className="min-h-10" onClick={() => setDrawer(row.id)}>{row.business_name}</Button>)}</div>
      </section>
      : view === "table" ? <Card><CardContent>
        <Table aria-label="Builder prospects">
          <TableHeader><TableRow><TableHead>Business</TableHead><TableHead>Pitch and contact</TableHead><TableHead>Outreach</TableHead><TableHead>Next action</TableHead></TableRow></TableHeader>
          <TableBody>{filtered.map((row) => <TableRow key={row.id}>
            <TableCell className="min-w-44 align-top"><div className="space-y-1">
              <button type="button" className="block min-h-10 text-left font-semibold text-primary hover:underline" onClick={() => setDrawer(row.id)}>{row.business_name}</button>
              <span className="block text-muted-foreground">{row.town}</span><PreviewLink row={row} />
            </div></TableCell>
            <TableCell className="min-w-52 space-y-2 align-top"><Badge variant="outline">{BUILDER_TRACKS[row.pitch_track]}</Badge><Contact row={row} /></TableCell>
            <TableCell className="min-w-36 align-top"><Badge variant="secondary">{BUILDER_STATUSES[row.status]}</Badge></TableCell>
            <TableCell className="min-w-56 max-w-80 whitespace-normal align-top">
              {inlineEdit === row.id
                ? <EditOutreach key={row.revision} row={row} onSave={save} />
                : <><p className="break-words">{row.next_action || "Not set"}</p><Button variant="outline" className="mt-2 min-h-10"
                  aria-label={`Edit outreach for ${row.business_name}`} onClick={() => setInlineEdit(row.id)}>Edit outreach</Button></>}
            </TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </CardContent></Card>
      : <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((row) => <Card key={row.id} className="min-w-0">
          <CardContent className="space-y-3">
            <Hero row={row} />
            <div className="flex flex-wrap gap-1.5"><Badge variant="outline">{BUILDER_TRACKS[row.pitch_track]}</Badge><Badge>{BUILDER_STATUSES[row.status]}</Badge></div>
            <div><h2 className="font-display text-lg font-semibold">{row.business_name}</h2>
              <p className="text-muted-foreground">{row.town} · Software: {row.software_score === null ? "Not scored" : `${row.software_score}/10`}</p></div>
            <p>{row.hook}</p>
            <ServiceTags services={row.services} />
            <Contact row={row} />
            <p className="break-words text-muted-foreground"><span className="font-medium text-foreground">Next:</span> {row.next_action || "Not set"}</p>
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-10" onClick={() => setDrawer(row.id)} aria-label={`Details for ${row.business_name}`}>Details</Button>
              <PreviewLink row={row} />
              <Button className="min-h-10" variant="outline" aria-expanded={inlineEdit === row.id} onClick={() => setInlineEdit(inlineEdit === row.id ? null : row.id)}>
                {inlineEdit === row.id ? "Close editor" : "Log outreach"}</Button>
            </div>
            {inlineEdit === row.id && <EditOutreach key={row.revision} row={row} onSave={save} />}
          </CardContent>
        </Card>)}
      </div>}
    <Card>
      <CardHeader><CardTitle className="font-display text-lg">Services & pricing</CardTitle>
        <Link href="/pricing" className="w-fit text-sm underline underline-offset-4">Open the full pricing reference</Link>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BUILDER_OFFERS.map((offer) => <div key={offer.name} className="space-y-1 rounded-lg border p-3">
          <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{offer.name}</h3>
            <Badge variant={offer.decided ? "default" : "outline"}>{offer.decided && <CheckCircle2 className="size-3" />}
              {offer.decided ? "DECIDED" : "PROPOSED"}</Badge></div>
          <p>{offer.price}</p>{"detail" in offer && <p className="text-xs text-muted-foreground">{offer.detail}</p>}
        </div>)}
      </CardContent>
    </Card>
    <Sheet open={!!selected} onOpenChange={(open) => { if (!open) setDrawer(null); }}>
      {selected && <SheetContent className="!w-full !max-w-[560px] gap-0 overflow-y-auto">
        <DrawerBody key={selected.id} row={selected} demo={demo} local={demoState[selected.id]?.activity ?? []} onSave={save} />
      </SheetContent>}
    </Sheet>
  </div>;
}
