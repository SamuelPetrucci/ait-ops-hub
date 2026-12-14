import Link from "next/link";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireOwner } from "@/lib/auth";
import { formatWhen, nyToday } from "@/lib/format";
import { salesWritesEnabled } from "@/lib/sales-ingest";
import { DIRECTIONS, SALES_CHANNELS, SALES_STATUS_KEYS, SALES_STATUSES, salesLink, salesStatusLabel } from "@/lib/sales-interactions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { logSalesNote, updateSalesProspect } from "./actions";

type Params = Record<string, string | string[] | undefined>;
type Prospect = { id: string; company: string; city: string | null; region: string | null; stage: string; status: string;
  segment: string | null; demo_url: string | null; next_follow_up_due: string | null; last_contact_at: string | null };
const fields = "id,company,city,region,stage,status,segment,demo_url,next_follow_up_due,last_contact_at";
const control = "min-h-11 w-full min-w-0 rounded-md border bg-background px-2 py-1.5 text-sm";
const activeStatuses = ["new", "contacted", "interested", "follow_up_needed"];
const perPage = 25;
const feedback: Record<string, string> = {
  saved: "Saved.", failed: "Couldn’t save the change. If the prospect is marked Do not contact, clear that first in the existing CRM.",
  invalid: "Check the fields and try again.", readonly: "Writes are disabled until this preview has an isolated test database.",
};
const one = (value: Params[string]) => typeof value === "string" ? value : "";
const dueGroups = [{ id: "overdue", label: "Overdue" }, { id: "today", label: "Today" }, { id: "upcoming", label: "Upcoming" }] as const;
const exampleChannels = { note: "Note", call: "Call", email: "Email", dm: "DM", sms: "Text", demo: "Demo delivered", website: "Website task" };

function asPage(value: Params[string]) {
  const n = Number(one(value));
  return Number.isSafeInteger(n) && n > 0 && n <= 400 ? n : 1;
}
function paramsLink(params: Record<string, string | number | undefined>, section: string) {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) result.set(key, String(value));
  return `/sales-desk?${result}#${section}`;
}
function ExternalDemo({ value }: { value?: string | null }) {
  const url = salesLink(value);
  return url ? <a className="text-primary underline underline-offset-4" href={url} target="_blank" rel="noopener noreferrer">Open demo</a> : null;
}

export async function InteractionDesk({ params }: { params: Params }) {
  const { supabase } = await requireOwner();
  const selected = z.uuid().safeParse(one(params.prospect)).data;
  const channel = Object.hasOwn(SALES_CHANNELS, one(params.channel)) ? one(params.channel) : "";
  const direction = Object.hasOwn(DIRECTIONS, one(params.direction)) ? one(params.direction) : "";
  const q = one(params.company).trim().slice(0, 100);
  const cleanSearch = q.replace(/[%_\\]/g, " ");
  const namePage = asPage(params.names);
  const page = asPage(params.log);
  const today = nyToday();
  const write = salesWritesEnabled();
  let timeline = supabase.from("interactions")
    .select("id,occurred_at,prospect_id,prospect_name,channel,direction,subject,content,actor,external_id,external_url", { count: "exact" })
    .order("occurred_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * perPage, page * perPage - 1);
  if (selected) timeline = timeline.eq("prospect_id", selected);
  if (channel) timeline = timeline.eq("channel", channel);
  if (direction) timeline = timeline.eq("direction", direction);
  let names = supabase.from("prospects").select("id,company,city,region,status", { count: "exact" })
    .order("company").order("id").range((namePage - 1) * perPage, namePage * perPage - 1);
  if (cleanSearch) names = names.ilike("company", `%${cleanSearch}%`);
  const [events, directory, detail, ...queues] = await Promise.all([
    timeline, names, selected ? supabase.from("prospects").select(fields).eq("id", selected).maybeSingle() : Promise.resolve(null),
    ...dueGroups.map(({ id }) => {
      const query = supabase.from("prospects").select(fields, { count: "exact" }).in("status", activeStatuses)
        .neq("stage", "do_not_contact").order("next_follow_up_due").order("company");
      const expanded = params.queue === id;
      const queuePage = expanded ? asPage(params.queue_page) : 1;
      const size = expanded ? 25 : 5;
      const filtered = id === "overdue" ? query.lt("next_follow_up_due", today) : id === "today" ? query.eq("next_follow_up_due", today) : query.gt("next_follow_up_due", today);
      return filtered.range((queuePage - 1) * size, queuePage * size - 1);
    }),
  ]);
  const current = detail?.data as Prospect | undefined;
  const linkParams = { prospect: selected, channel, direction, company: q, names: namePage > 1 ? namePage : undefined, log: page > 1 ? page : undefined };
  const resultCode = one(params.result);
  const feedbackText = Object.hasOwn(feedback, resultCode) ? feedback[resultCode] : null;
  const queueLink = (group: string, number?: number) => paramsLink({ ...linkParams, queue: group, queue_page: number }, "follow-up-queue");
  return <div className="space-y-4">
    {!write && <p className="rounded-lg border bg-muted p-3 text-sm">Read-only preview. An isolated test database is required to enable Sales Desk changes.</p>}
    {feedbackText && <p role={resultCode === "saved" ? "status" : "alert"} className="rounded-lg border bg-muted p-3 text-sm">{feedbackText}</p>}
    <Card id="follow-up-queue" className="scroll-mt-24">
      <CardHeader><CardTitle>Follow-up queue</CardTitle><p className="text-sm text-muted-foreground">Dates in Eastern time. Snooze moves the due date; mark done clears it.</p></CardHeader>
      <CardContent className="grid min-w-0 gap-3 lg:grid-cols-3">
        {dueGroups.map(({ id, label }, index) => {
          const queue = queues[index];
          const expanded = params.queue === id;
          const queuePage = expanded ? asPage(params.queue_page) : 1;
          return <section key={id} className="min-w-0 space-y-2 rounded-lg border p-3">
            <h3 className="flex items-center gap-2 font-semibold">{label}<Badge variant="outline">{queue.count ?? "—"}</Badge></h3>
            {queue.error ? <p className="text-sm text-muted-foreground">Queue unavailable.</p> : !queue.data?.length
              ? <p className="text-sm text-muted-foreground">No follow-ups here.</p> : queue.data.map((row) =>
                <div key={row.id} className="space-y-2 rounded-lg bg-muted/40 p-2">
                  <Link href={paramsLink({ prospect: row.id }, "history")} className="block break-words font-medium text-primary underline">{row.company}</Link>
                  <p className="text-xs text-muted-foreground">{formatWhen(row.next_follow_up_due)} · {salesStatusLabel(row.status)}</p>
                  <div className="flex flex-wrap gap-2"><form action={updateSalesProspect}>
                    <input type="hidden" name="prospect" value={row.id} /><input type="hidden" name="return_to" value="queue" />
                    <Button name="operation" value="done" size="sm" variant="outline" disabled={!write} className="min-h-11">Mark done</Button>
                  </form><form action={updateSalesProspect} className="flex gap-1">
                    <input type="hidden" name="prospect" value={row.id} /><input type="hidden" name="return_to" value="queue" />
                    <select name="value" aria-label={`Snooze ${row.company} for`} className={control}><option value="1">1 day</option><option value="3">3 days</option><option value="7">7 days</option></select>
                    <Button name="operation" value="snooze" size="sm" variant="outline" disabled={!write} className="min-h-11">Snooze</Button>
                  </form></div>
                </div>)}
            <div className="flex flex-wrap gap-3 text-sm text-primary">
              {expanded && queuePage > 1 && <Link href={queueLink(id, queuePage - 1)} className="underline">Previous</Link>}
              {expanded && (queue.count ?? 0) > queuePage * 25 && <Link href={queueLink(id, queuePage + 1)} className="underline">Next</Link>}
              {!expanded && (queue.count ?? 0) > 5 && <Link href={queueLink(id, 1)} className="underline">See all {label.toLowerCase()}</Link>}
            </div>
          </section>;
        })}
      </CardContent>
    </Card>
    <Card id="history" className="scroll-mt-24">
      <CardHeader><CardTitle>Interaction timeline</CardTitle><p className="text-sm text-muted-foreground">See what happened and who logged it. Recording an interaction never sends a message.</p></CardHeader>
      <CardContent className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-3">
          <form method="get" action="/sales-desk#history" className="flex items-end gap-2">
            <label className="grid min-w-0 flex-1 gap-1 text-sm">Find a company<input name="company" defaultValue={q} maxLength={100} className={control} placeholder="Company name" /></label>
            <Button variant="outline" className="min-h-11" type="submit">Find</Button>
          </form>
          <Link href={paramsLink({ company: q }, "history")} className="inline-flex min-h-10 items-center text-sm text-primary underline">All interactions</Link>
          <ul className="max-h-60 space-y-1 overflow-auto rounded-lg border p-1.5">
            {directory.error ? <li className="p-2 text-sm">Company list unavailable.</li> : !directory.data?.length ? <li className="p-2 text-sm">No companies found.</li> : directory.data.map((row) =>
              <li key={row.id}><Link aria-current={row.id === selected ? "true" : undefined} className={`flex min-h-11 items-center justify-between gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted ${row.id === selected ? "bg-muted font-semibold" : ""}`}
                href={paramsLink({ ...linkParams, prospect: row.id, log: undefined }, "history")}>
                <span className="min-w-0 break-words">{row.company}{row.city && <span className="block text-xs text-muted-foreground">{row.city}</span>}</span><span className="text-right text-xs">{salesStatusLabel(row.status)}</span>
              </Link></li>)}
          </ul>
          <div className="flex gap-4 text-sm text-primary">
            {namePage > 1 && <Link className="underline" href={paramsLink({ ...linkParams, names: namePage - 1 }, "history")}>Previous companies</Link>}
            {(directory.count ?? 0) > namePage * perPage && <Link className="underline" href={paramsLink({ ...linkParams, names: namePage + 1 }, "history")}>More companies</Link>}
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          {selected && !current && <p className="text-sm">That prospect couldn’t be loaded.</p>}
          {current && <section className="space-y-3 rounded-lg border p-3">
            <div className="space-y-1">
              <h3 className="break-words text-lg font-semibold">{current.company}</h3>
              <p className="text-sm text-muted-foreground">{[current.city, current.region, current.segment].filter(Boolean).join(" · ")}</p>
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs"><span>Last contact: {formatWhen(current.last_contact_at)}</span>
                <span>Next follow-up: {formatWhen(current.next_follow_up_due)}</span><ExternalDemo value={current.demo_url} /></p>
              {current.stage === "do_not_contact" && <p className="text-sm font-medium">Do not contact is set in the existing CRM.</p>}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <form action={updateSalesProspect} className="flex min-w-0 items-end gap-2">
                <input type="hidden" name="prospect" value={current.id} /><input type="hidden" name="operation" value="status" />
                <label className="grid min-w-0 flex-1 gap-1 text-sm">Status<select className={control} name="value" key={current.status} defaultValue={current.status}>
                  {SALES_STATUS_KEYS.map((value) => <option key={value} value={value}>{SALES_STATUSES[value]}</option>)}
                </select></label>
                <Button className="min-h-11" type="submit" variant="outline" disabled={!write || current.stage === "do_not_contact"}>Save</Button>
              </form>
              <form action={updateSalesProspect} className="flex min-w-0 items-end gap-2">
                <input type="hidden" name="prospect" value={current.id} /><input type="hidden" name="operation" value="schedule" />
                <label className="grid min-w-0 flex-1 gap-1 text-sm">Follow-up date<input required type="date" className={control} name="value" key={current.next_follow_up_due} defaultValue={current.next_follow_up_due ?? ""} /></label>
                <Button className="min-h-11" type="submit" variant="outline" disabled={!write || current.stage === "do_not_contact"}>Set</Button>
              </form>
            </div>
            <details className="rounded-md bg-muted/45 p-2">
              <summary className="cursor-pointer py-2 font-medium">Log an interaction</summary>
              <form action={logSalesNote} className="grid gap-2 pt-1">
                <input type="hidden" name="prospect" value={current.id} /><input type="hidden" name="event_id" value={`desk:${randomUUID()}`} />
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 text-sm">Type<select name="channel" className={control}>{Object.entries(exampleChannels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                  <label className="grid gap-1 text-sm">Direction<select name="direction" className={control}><option value="internal">Internal / draft</option><option value="outbound">Outbound / sent</option><option value="inbound">Inbound / received</option></select></label>
                </div>
                <label className="grid gap-1 text-sm">Message or note<textarea name="content" required maxLength={45000} rows={3} className={control} placeholder="What happened?" /></label>
                <Button disabled={!write} className="min-h-11 justify-self-start" type="submit">Record interaction</Button>
              </form>
            </details>
          </section>}
          <form method="get" action="/sales-desk#history" className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
            {selected && <input type="hidden" name="prospect" value={selected} />}{q && <input type="hidden" name="company" value={q} />}
            <label className="grid gap-1 text-sm">Channel<select name="channel" className={control} defaultValue={channel}><option value="">All channels</option>
              {Object.entries(SALES_CHANNELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Direction<select name="direction" className={control} defaultValue={direction}><option value="">All directions</option>
              {Object.entries(DIRECTIONS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
            <Button type="submit" variant="outline" className="min-h-11">Filter timeline</Button>
          </form>
          {events.error ? <p className="rounded-lg bg-muted p-3 text-sm">The interaction log is unavailable. Check that the Sales Desk migration is installed on this database.</p>
            : !events.data?.length ? <p className="rounded-lg bg-muted p-3 text-sm">No matching interactions.</p>
            : <ol className="space-y-2">{events.data.map((row) => {
              const external = salesLink(row.external_url);
              return <li key={row.id} className="min-w-0 space-y-1 rounded-lg border p-3">
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{formatWhen(row.occurred_at)} ET</span><span className="break-words">{row.actor}</span>
                  <Badge variant="outline">{SALES_CHANNELS[row.channel as keyof typeof SALES_CHANNELS]} · {DIRECTIONS[row.direction as keyof typeof DIRECTIONS]}</Badge>
                </div>
                <div className="flex flex-wrap gap-x-2 text-sm"><span className="break-words font-semibold">{row.subject || "Interaction recorded"}</span>
                  {!selected && row.prospect_id && <Link className="break-words text-primary underline" href={paramsLink({ prospect: row.prospect_id }, "history")}>{row.prospect_name}</Link>}
                  {!row.prospect_id && <span>{row.prospect_name}</span>}</div>
                {(row.content || external || row.external_id) && <details className="text-sm">
                  <summary className="w-fit cursor-pointer py-1 text-muted-foreground">Details</summary>
                  {row.content && <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{row.content}</p>}
                  {external && <a className="block py-1 text-primary underline" href={external} target="_blank" rel="noopener noreferrer">Open source</a>}
                  {row.external_id && <p className="break-all pt-1 text-xs text-muted-foreground">Reference: {row.external_id}</p>}
                </details>}
              </li>;
            })}</ol>}
          <div className="flex justify-between gap-2 text-sm text-primary">
            {page > 1 && <Link className="underline" href={paramsLink({ ...linkParams, log: page - 1 }, "history")}>Newer interactions</Link>}
            {(events.count ?? 0) > page * perPage && <Link className="underline" href={paramsLink({ ...linkParams, log: page + 1 }, "history")}>Older interactions</Link>}
          </div>
        </div>
      </CardContent>
    </Card>
  </div>;
}
