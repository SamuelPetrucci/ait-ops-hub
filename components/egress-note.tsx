export function EgressNote() {
  return (
    <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-950 ring-1 ring-emerald-500/30 dark:text-emerald-100">
      Hub reads the Pro Supabase project only. New Grok content belongs here: insert/update{" "}
      <code className="text-xs">content_queue</code> and put files in the Pro{" "}
      <code className="text-xs">social-videos</code> bucket (public URL on that same project). Old form-submissions
      Storage links are legacy and ignored for new work.
    </p>
  );
}
