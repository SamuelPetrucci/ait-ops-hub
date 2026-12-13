"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mic, Search } from "lucide-react";
import { researchSalesArea } from "@/app/actions/sales-research";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Speech = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech };

export function SalesResearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof researchSalesArea>> | null>(null);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [pending, startTransition] = useTransition();
  const microphone = useRef<Speech | null>(null);

  useEffect(() => () => {
    const speech = microphone.current;
    if (speech) {
      speech.onresult = speech.onerror = speech.onend = null;
      speech.abort();
    }
  }, []);

  function dictate() {
    setError("");
    const browser = window as SpeechWindow;
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Dictation is not supported in this browser. Type below or use your keyboard’s microphone.");
      return;
    }
    const speech = new Recognition();
    speech.lang = "en-US";
    speech.interimResults = false;
    speech.onresult = (event) => setQuery(event.results[0]?.[0]?.transcript?.slice(0, 180) || "");
    speech.onerror = () => setError("Couldn’t get microphone input. You can still type your search.");
    speech.onend = () => { setListening(false); microphone.current = null; };
    microphone.current = speech;
    try {
      speech.start();
      setListening(true);
    } catch {
      microphone.current = null;
      setError("Couldn’t start dictation. You can still type your search.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Find local builders</CardTitle>
        <CardDescription>Speak or type a town and radius, then review map matches and sample pitches. The microphone fills in your search; this isn’t a live AI call.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          if (pending || listening || !query.trim()) return;
          setError("");
          setResult(null);
          startTransition(async () => {
            try {
              setResult(await researchSalesArea(query));
            } catch {
              setError("Could not run the search. Check that you’re signed in and try again.");
            }
          });
        }}>
          <Label htmlFor="sales-research-query">Search near</Label>
          <Input id="sales-research-query" maxLength={180} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Groton, CT within 15 miles" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || listening || !query.trim()}><Search />{pending ? "Searching…" : "Find candidates"}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => listening ? microphone.current?.abort() : dictate()}>
              <Mic />{listening ? "Stop listening" : "Dictate search"}
            </Button>
          </div>
        </form>
        {(error || result && "error" in result) && <p role="alert" className="text-sm text-destructive">{error || (result && "error" in result && result.error)}</p>}
        {result && "candidates" in result && (
          <div className="space-y-3">
            <p role="status" className="text-sm text-muted-foreground">
              {result.candidates.length ? `${result.candidates.length} top map matches` : "No matching map listings"} within {result.radiusMiles} mi of {result.area}. Ranked by map tags, name and listed contact details, not verified research. Check your CRM and do-not-contact list before reaching out.
            </p>
            {result.candidates.map((candidate) => (
              <details key={candidate.id} className="rounded-lg border p-3 text-sm">
                <summary className="cursor-pointer py-1 font-medium">{candidate.company}{candidate.town ? ` · ${candidate.town}` : ""}</summary>
                <div className="mt-3 space-y-3">
                  <ul className="list-disc space-y-1 pl-5">{candidate.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                  <p className="break-words text-muted-foreground">{[candidate.email, candidate.phone].filter(Boolean).join(" · ") || "No contact details listed"}</p>
                  <div className="flex flex-wrap gap-3">
                    <a href={candidate.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap listing</a>
                    {candidate.website && <a href={candidate.website} target="_blank" rel="noopener noreferrer" className="underline">Listed website</a>}
                  </div>
                  <div>
                    <p className="font-medium">Sample outreach for review</p>
                    <p className="whitespace-pre-line break-words text-muted-foreground">{candidate.draft}</p>
                    <Button type="button" variant="outline" className="mt-2 min-h-10" onClick={() => {
                      try {
                        sessionStorage.setItem("ops-research-outreach-draft", JSON.stringify({ company: candidate.company, body: candidate.draft.split("\n\nSamuel Petrucci")[0] }));
                        router.push("/outreach-desk?from=research");
                      } catch { setError("Couldn’t transfer the draft. You can copy the text from this card."); }
                    }}>Edit email in Outreach Desk</Button>
                  </div>
                  <div>
                    <p className="font-medium">Preview brief</p>
                    <p className="text-muted-foreground">{candidate.previewBrief}</p>
                  </div>
                </div>
              </details>
            ))}
            <p className="text-xs text-muted-foreground">Nothing is added to the CRM, built, or sent from this search.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
