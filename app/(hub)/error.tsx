"use client";

import { Button } from "@/components/ui/button";

export default function HubError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const restricted = /exceed_cached_egress_quota|restricted due to the following violations/i.test(error.message);
  return (
    <div className="flex max-w-lg flex-col gap-3">
      <h1 className="text-lg font-medium">
        {restricted ? "Supabase is over the free egress quota" : "The hub could not load this view"}
      </h1>
      <p className="text-sm text-muted-foreground">
        {restricted
          ? "Cached egress is above the free plan's 5 GB. Storage and the database API stay blocked until this organization's billing cycle resets. Videos are set up to load from Vercel Blob once the rows can be updated. Open the project Usage page for the cycle dates."
          : error.message}
      </p>
      {restricted ? (
        <a
          href="https://supabase.com/dashboard/project/tpoowbghgomkatofzsph"
          className="text-sm underline"
          target="_blank"
          rel="noreferrer"
        >
          Open form-submissions
        </a>
      ) : null}
      <Button type="button" variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
