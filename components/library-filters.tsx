"use client";

import { useRouter } from "next/navigation";

export function LibraryFilters({
  group,
  niche,
  media,
  q,
  watch,
  nicheOptions,
}: {
  group: string;
  niche: string;
  media: string;
  q: string;
  watch: string;
  nicheOptions: string[];
}) {
  const router = useRouter();

  function navigate(patch: Record<string, string>) {
    const next = {
      group,
      niche,
      media,
      q,
      v: watch,
      ...patch,
    };
    const params = new URLSearchParams();
    if (next.group) params.set("group", next.group);
    if (next.niche) params.set("niche", next.niche);
    if (next.media && next.media !== "all") params.set("media", next.media);
    if (next.q) params.set("q", next.q);
    if (next.v) params.set("v", next.v);
    const query = params.toString();
    router.push(query ? `/content/library?${query}` : "/content/library");
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <span className="sr-only">Search</span>
        <input
          type="search"
          defaultValue={q}
          placeholder="Search title or code"
          className="w-full rounded-full bg-white/60 px-3 py-1.5 text-xs text-ink ring-1 ring-ink/10 sm:w-56"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              navigate({ q: (event.target as HTMLInputElement).value.trim() });
            }
          }}
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <span className="hidden sm:inline">Niche</span>
        <select
          value={niche}
          onChange={(event) => navigate({ niche: event.target.value })}
          className="rounded-full bg-white/60 px-3 py-1.5 text-xs text-ink ring-1 ring-ink/10"
          aria-label="Filter by niche"
        >
          <option value="">All niches</option>
          {nicheOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <span className="hidden sm:inline">Media</span>
        <select
          value={media}
          onChange={(event) => navigate({ media: event.target.value })}
          className="rounded-full bg-white/60 px-3 py-1.5 text-xs text-ink ring-1 ring-ink/10"
          aria-label="Filter by media"
        >
          <option value="all">All items</option>
          <option value="video">Has video</option>
          <option value="missing">Missing video</option>
        </select>
      </label>
    </div>
  );
}
