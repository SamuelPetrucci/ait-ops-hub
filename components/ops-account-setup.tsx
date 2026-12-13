"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { acceptOpsInvite } from "@/app/login/setup/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function OpsAccountSetup() {
  const invite = useRef("");
  const router = useRouter();
  const [hasLink, setHasLink] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    function loadInvite() {
      const token = new URLSearchParams(window.location.hash.slice(1)).get("invite");
      if (!token || !/^[\w-]{24,256}$/.test(token)) return;
      invite.current = token;
      window.history.replaceState(window.history.state, "", window.location.pathname);
      queueMicrotask(() => { setHasLink(true); setError(""); });
    }
    loadInvite();
    window.addEventListener("hashchange", loadInvite);
    return () => window.removeEventListener("hashchange", loadInvite);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const fields = new FormData(event.currentTarget);
    if (fields.get("password") !== fields.get("confirm")) { setError("The passwords don’t match."); return; }
    fields.delete("confirm");
    fields.set("invite", invite.current || String(fields.get("invite") || "").trim());
    startTransition(async () => {
      try {
        const result = await acceptOpsInvite(fields);
        if ("error" in result) setError(result.error ?? "Account setup didn’t finish.");
        else if (result.signedIn) router.replace("/security");
        else setReady(true);
      } catch { setError("Couldn’t reach account setup. Try again."); }
    });
  }

  if (ready) return <p role="status">Password saved. <Link href="/login" className="underline">Sign in to Ops Hub</Link>.</p>;
  return <form key={hasLink ? "link" : "code"} onSubmit={submit} className="grid gap-3" aria-label="Accept Ops Hub invitation">
    {!hasLink ? <label className="grid gap-1 text-sm">Private setup code
      <Input name="invite" type="password" autoComplete="off" minLength={24} maxLength={256} required className="h-11 text-base" />
    </label> : <p role="status" className="text-sm text-muted-foreground">Private setup link loaded.</p>}
    <label className="grid gap-1 text-sm">Choose a password
      <Input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required className="h-11 text-base" />
    </label>
    <label className="grid gap-1 text-sm">Confirm password
      <Input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required className="h-11 text-base" />
    </label>
    <p className="text-xs text-muted-foreground">Use at least 12 characters. A password manager can create one for you.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" className="min-h-11" disabled={pending}>{pending ? "Setting up…" : "Create my account"}</Button>
  </form>;
}
