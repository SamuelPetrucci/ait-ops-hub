"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyTalkingPoint({ text, label = "Copy opener" }: { text: string; label?: string }) {
  const [status, setStatus] = useState("");
  return <div className="flex flex-wrap items-center gap-2">
    <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setStatus("Copied"); }
      catch { setStatus("Select the text to copy it."); }
    }}><Copy aria-hidden="true" /> {label}</Button>
    <span className="text-xs text-muted-foreground" role="status">{status}</span>
  </div>;
}


export function RefreshSalesDesk() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) router.refresh(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [router]);
  return <Button type="button" variant="outline" className="min-h-10" disabled={refreshing}
    onClick={() => startTransition(() => router.refresh())}>
    <RefreshCw aria-hidden="true" />{refreshing ? "Refreshing…" : "Refresh activity"}
  </Button>;
}
