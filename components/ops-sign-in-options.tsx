"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Fingerprint, Smartphone } from "lucide-react";
import { sendOpsPhoneCode, verifyOpsPhoneCode } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function OpsSignInOptions({ next, sms, passkeys }: { next: string; sms: boolean; passkeys: boolean }) {
  const [mode, setMode] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const clearPhone = () => { setSent(false); setCode(""); setError(""); };
  function submitPhone(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        if (sent) {
          const result = await verifyOpsPhoneCode(phone, code);
          if ("error" in result) setError(result.error ?? "Could not verify the code.");
          else window.location.assign(next);
        } else {
          const result = await sendOpsPhoneCode(phone);
          if ("error" in result) setError(result.error ?? "Could not request a code.");
          else setSent(true);
        }
      } catch { setError("Sign-in is temporarily unavailable. Try again or use email and password."); }
    });
  }
  function signInWithPasskey() {
    setError("");
    startTransition(async () => {
      try {
        if (!window.isSecureContext || !window.PublicKeyCredential) {
          setError("This browser does not support passkeys here. Use email and password instead.");
          return;
        }
        const supabase = createBrowserSupabase();
        const { data, error } = await supabase.auth.signInWithPasskey();
        if (error || !data?.session) setError("Passkey sign-in didn’t finish. Try again or use your email and password.");
        else window.location.assign(next); // The server verifies the owner before serving any private data.
      } catch { setError("Passkey sign-in is unavailable right now."); }
    });
  }

  return <div className="mt-4 space-y-2 border-t border-ink/10 pt-3">
    <div className="grid gap-2">
      <Button type="button" variant="outline" className="min-h-11" disabled={!passkeys || pending} onClick={signInWithPasskey}>
        <Fingerprint aria-hidden="true" /> Sign in with a passkey
      </Button>
      <Button type="button" variant="outline" className="min-h-11" disabled={!sms || pending} aria-expanded={mode}
        onClick={() => { setMode(!mode); clearPhone(); }}><Smartphone aria-hidden="true" /> Sign in with a text code</Button>
    </div>
    {(!sms || !passkeys) && <p className="text-xs text-ink-soft">
      {!sms && !passkeys ? "Text codes and passkeys are not enabled for this deployment."
        : !sms ? "Text codes are not enabled for this deployment." : "Passkeys are not enabled for this deployment."}
    </p>}
    {mode && sms && <form onSubmit={submitPhone} className="space-y-2 rounded-lg border p-3" aria-label="Phone sign-in">
      {!sent ? <label className="grid gap-1 text-sm">Phone number with country code
        <Input type="tel" autoComplete="tel" placeholder="+1 860 555 0123" value={phone} required maxLength={30}
          onChange={(e) => setPhone(e.target.value.replace(/[ ()-]/g, ""))} disabled={pending} className="h-11 text-base" />
      </label> : <><p className="text-xs text-muted-foreground">If this number is enabled, a one-time code has been requested.</p>
        <label className="grid gap-1 text-sm">Six-digit code
          <Input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required disabled={pending} className="h-11 text-base" />
        </label></>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={pending}>{pending ? "Working…" : sent ? "Verify code" : "Text me a code"}</Button>
        {sent && <Button type="button" variant="ghost" disabled={pending} onClick={clearPhone}>Change number</Button>}
      </div>
    </form>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
