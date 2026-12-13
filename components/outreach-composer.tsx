"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { recordOutreachOptOut, sendReviewedOutreach } from "@/app/actions/ops-outreach";
import { addressSchema, defaultOutreach, outreachReviewSchema, reviewOutreach, type OutreachReview } from "@/lib/ops-outreach";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyTalkingPoint } from "@/components/copy-talking-point";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Lead = { id: string; company: string; outreach_angle: string | null };
const field = "min-h-11 text-base sm:text-sm";

export function OutreachComposer({ prospects, initialId, useResearchDraft, canSend, sender, postalAddress }: {
  prospects: Lead[]; initialId: string; useResearchDraft: boolean; canSend: boolean; sender: string; postalAddress: string;
}) {
  const initial = prospects.find((item) => item.id === initialId);
  const [chosen, setChosen] = useState(initial?.id ?? "");
  const [company, setCompany] = useState(initial?.company ?? "");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState(initial ? defaultOutreach(initial.company).subject : "");
  const [body, setBody] = useState(initial ? defaultOutreach(initial.company).body : "");
  const [permission, setPermission] = useState("");
  const [review, setReview] = useState<OutreachReview>();
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [optOut, setOptOut] = useState("");
  const [optOutResult, setOptOutResult] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!useResearchDraft) return;
    try {
      const text = sessionStorage.getItem("ops-research-outreach-draft");
      if (!text) return;
      const draft = JSON.parse(text);
      if (typeof draft.company !== "string" || typeof draft.body !== "string") return;
      sessionStorage.removeItem("ops-research-outreach-draft");
      queueMicrotask(() => {
        setCompany(draft.company.slice(0, 120));
        setSubject(defaultOutreach(draft.company.slice(0, 100)).subject);
        setBody(draft.body.slice(0, 4000));
      });
    } catch { /* Draft remains editable if browser storage is unavailable. */ }
  }, [useResearchDraft]);
  const draftText = body.trim() ? `Subject: ${subject.trim()}\n\n${body.trim()}` : "";
  function resetReview() { setReview(undefined); setApproved(false); setConfirmation(""); setError(""); }
  function choose(id: string) {
    resetReview();
    setChosen(id); setRecipient(""); setPermission("");
    const lead = prospects.find((item) => item.id === id);
    setCompany(lead?.company ?? "");
    const suggested = lead ? defaultOutreach(lead.company) : { subject: "", body: "" };
    setSubject(suggested.subject); setBody(suggested.body);
  }
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); resetReview();
    const result = outreachReviewSchema.safeParse({ company, recipient: recipient.trim(), subject, body, permission });
    if (!result.success) { setError("Add a company, valid recipient, subject, and message."); return; }
    setReview(reviewOutreach(result.data, sender || "Verified sending address not set", postalAddress || "[Business mailing address required]"));
  }
  function send() {
    if (!canSend || !review || !approved || pending) return;
    setError("");
    start(async () => {
      try {
        const result = await sendReviewedOutreach({ company, recipient: recipient.trim(), subject, body, permission }, review, true);
        if ("error" in result) setError(result.error ?? "Could not send.");
        else { setReview(undefined); setApproved(false); setConfirmation("Mail provider accepted the message. Inbox delivery isn’t confirmed."); }
      } catch { setError("Could not confirm the send result. Check the log before retrying."); }
    });
  }

  return <>
    {!canSend && <p role="note" className="rounded-lg border border-amber-400/60 bg-amber-50 p-3 text-sm text-amber-950">
      Draft and review are available. Sending is disabled in Preview and needs a verified sender, provider credentials, and a business mailing address before launch.
    </p>}
    <Card><CardHeader><CardTitle>Draft one email</CardTitle></CardHeader><CardContent className="space-y-3">
      <form onSubmit={prepare} className="grid gap-3" aria-label="Draft outreach">
        <label className="grid gap-1 text-sm">CRM lead (optional)
          <select className="min-h-11 rounded-md border border-input bg-background px-3 text-base sm:text-sm"
            value={chosen} disabled={pending} onChange={(event) => choose(event.target.value)}>
            <option value="">Draft from scratch</option>
            {prospects.map((item) => <option key={item.id} value={item.id}>{item.company}</option>)}
          </select></label>
        {prospects.find((item) => item.id === chosen)?.outreach_angle && <p className="break-words text-sm text-muted-foreground">
          CRM research note: {prospects.find((item) => item.id === chosen)?.outreach_angle}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Company
            <Input className={field} value={company} maxLength={120} disabled={pending} onChange={(e) => { setCompany(e.target.value); resetReview(); }} /></label>
          <label className="grid gap-1 text-sm">Recipient email
            <Input className={field} type="email" value={recipient} maxLength={254} disabled={pending} onChange={(e) => { setRecipient(e.target.value); resetReview(); }} /></label>
        </div>
        {!chosen && company.trim() && <Button type="button" variant="outline" className="min-h-10 justify-self-start" disabled={pending} onClick={() => {
          const suggested = defaultOutreach(company.trim()); setSubject(suggested.subject); setBody(suggested.body); resetReview();
        }}>Draft a message</Button>}
        <label className="grid gap-1 text-sm">Subject
          <Input className={field} value={subject} maxLength={160} disabled={pending} onChange={(e) => { setSubject(e.target.value); resetReview(); }} /></label>
        <label className="grid gap-1 text-sm">Message
          <Textarea className="min-h-32 text-base sm:text-sm" value={body} maxLength={4000} disabled={pending} onChange={(e) => { setBody(e.target.value); resetReview(); }} /></label>
        <label className="grid gap-1 text-sm">Permission to email this address
          <Input className={field} placeholder="Example: Asked me to email the preview after our Dec. 13 visit" value={permission}
            maxLength={400} disabled={pending} onChange={(e) => { setPermission(e.target.value); resetReview(); }} /></label>
        <p className="text-xs text-muted-foreground">A published or scraped address is not permission. The sender’s mail provider does not allow unsolicited outreach.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" className="min-h-11" disabled={pending}>Review email</Button>
          {draftText && <CopyTalkingPoint text={draftText} label="Copy draft" />}
        </div>
      </form>
      {review && <section aria-label="Exact email for approval" className="space-y-2 rounded-lg border p-3">
        <h2 className="font-semibold">Review the exact email</h2>
        <dl className="break-all text-sm"><div>From: AI Transformation LLC &lt;{review.sender}&gt;</div>
          <div>To: {review.recipient}</div><div>Subject: {review.subject}</div></dl>
        <p className="whitespace-pre-wrap break-words rounded-lg bg-muted/45 p-3 text-sm">{review.finalBody}</p>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={approved} disabled={!canSend || review.permission.length < 10 || pending} onChange={(e) => setApproved(e.target.checked)} />
          I have permission and approve this exact email to this recipient.
        </label>
        <Button className="min-h-11" disabled={!canSend || !approved || pending} onClick={send}>
          {pending ? "Submitting…" : "Approve & send one email"}</Button>
      </section>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {confirmation && <p role="status" className="text-sm">{confirmation}</p>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Opt-out list</CardTitle></CardHeader>
      <CardContent><form className="space-y-2" onSubmit={(event) => {
        event.preventDefault(); if (!canSend || pending) return;
        start(async () => {
          const result = await recordOutreachOptOut(optOut);
          if ("error" in result) setOptOutResult(result.error ?? "Opt-out not saved.");
          else { setOptOut(""); setOptOutResult("Opt-out saved. Future sends to this address are blocked."); }
        });
      }}>
        <p className="text-sm text-muted-foreground">Record opt-outs from replies here. This list is checked before every send through this desk.</p>
        <label className="grid gap-1 text-sm">Email to suppress
          <Input type="email" className={field} value={optOut} disabled={!canSend || pending} onChange={(e) => setOptOut(e.target.value)} /></label>
        <Button type="submit" variant="outline" className="min-h-10" disabled={!canSend || pending || !addressSchema.safeParse(optOut.trim()).success}>Record opt-out</Button>
        {optOutResult && <p role="status">{optOutResult}</p>}
      </form></CardContent>
    </Card>
  </>;
}
