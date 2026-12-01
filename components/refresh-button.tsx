"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RefreshButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      className="inline-flex h-9 items-center rounded-full bg-white/60 px-3 text-sm text-ink-soft ring-1 ring-ink/10 hover:bg-white hover:text-ink"
      onClick={() => {
        setPending(true);
        router.refresh();
        window.setTimeout(() => setPending(false), 800);
      }}
    >
      {pending ? "Refreshing…" : "Refresh"}
    </button>
  );
}
