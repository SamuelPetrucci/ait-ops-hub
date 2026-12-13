"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function OpsPasskeySettings() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  function enroll() {
    setFailed(false);
    setMessage("");
    startTransition(async () => {
      try {
        if (!window.isSecureContext || !window.PublicKeyCredential) throw new Error();
        const result = await createBrowserSupabase().auth.registerPasskey();
        if (result.error || !result.data) throw new Error();
        setMessage("Passkey added. It’s available the next time you sign in on this domain.");
      } catch {
        setFailed(true);
        setMessage("No passkey was added. Try on a supported device or check this deployment’s domain settings.");
      }
    });
  }
  return <><Button type="button" className="min-h-11" disabled={pending} onClick={enroll}>
    {pending ? "Waiting for your device…" : "Add a passkey"}</Button>
    {message && <p role={failed ? "alert" : "status"}>{message}</p>}</>;
}
