import Link from "next/link";
import { ContentChrome } from "@/components/content-chrome";
import { LibraryFilters } from "@/components/library-filters";
import { VideoPlayer } from "@/components/video-player";
import { VideoThumb } from "@/components/video-thumb";
import { Badge } from "@/components/ui/badge";
import { requireOwner } from "@/lib/auth";
import { byContentRecency, resolveVideoUrl, scriptParts } from "@/lib/content";
import { formatWhen } from "@/lib/format";
import {
  CONTENT_GROUP_ORDER,
  CONTENT_STATUS_GROUPS,
  getContentGroupFromStatus,
  type ContentStatusGroup,
} from "@/lib/status-groups";

export const metadata = { title: "Library" };

const FILTER_GROUPS = CONTENT_GROUP_ORDER;

type LibraryRow = {
  id: string;
  content_id: string | null;
  title: string | null;
  status: string;
  platforms: string[] | null;
  scheduled_at: string | null;
  posted_at: string | null;
  script_json: unknown;
  caption: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  storage_path: string | null;
  content_pillar: string | null;
  updated_at: string | null;
  created_at: string | null;
  resolvedVideoUrl: string | null;
};

export default async function ContentLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; niche?: string; media?: string; q?: string; v?: string }>;
}) {
  const params = await searchParams;
  const group = (FILTER_GROUPS as string[]).includes(params.group || "")
    ? (params.group as ContentStatusGroup)
    : "";
  const niche = params.niche || "";
  const media = params.media === "video" || params.media === "missing" ? params.media : "all";
  const q = (params.q || "").trim().toLowerCase();
  const watchId = params.v || "";

  const { supabase } = await requireOwner();
  const queue = await supabase
    .from("content_queue")
    .select(
      "id, content_id, title, status, platforms, scheduled_at, posted_at, script_json, caption, video_url, thumbnail_url, storage_path, content_pillar, updated_at, created_at",
    )
    .order("updated_at", { ascending: false });

  if (queue.error) {
    // Older schemas may lack thumbnail_url — retry without it.
    if (/thumbnail_url/.test(queue.error.message)) {
      const fallback = await supabase
        .from("content_queue")
        .select(
          "id, content_id, title, status, platforms, scheduled_at, posted_at, script_json, caption, video_url, storage_path, content_pillar, updated_at, created_at",
        )
        .order("updated_at", { ascending: false });
      if (fallback.error) throw new Error(fallback.error.message);
      return renderLibrary({
        rows: await hydrateRows((fallback.data ?? []).map((row) => ({ ...row, thumbnail_url: null }))),
        group,
        niche,
        media,
        q,
        watchId,
      });
    }
    throw new Error(queue.error.message);
  }

  const rows = await hydrateRows((queue.data ?? []) as Omit<LibraryRow, "resolvedVideoUrl">[]);
  return renderLibrary({ rows, group, niche, media, q, watchId });
}

async function hydrateRows(raw: Omit<LibraryRow, "resolvedVideoUrl">[]): Promise<LibraryRow[]> {
  const sorted = [...raw].sort(byContentRecency);
  return Promise.all(
    sorted.map(async (row) => ({
      ...row,
      resolvedVideoUrl: await resolveVideoUrl({
        video_url: row.video_url,
        storage_path: row.storage_path,
      }),
    })),
  );
}

function renderLibrary({
  rows,
  group,
  niche,
  media,
  q,
  watchId,
}: {
  rows: LibraryRow[];
  group: "" | ContentStatusGroup;
  niche: string;
  media: "all" | "video" | "missing";
  q: string;
  watchId: string;
}) {
  const groupCounts = new Map<ContentStatusGroup, number>();
  const nicheCounts = new Map<string, number>();
  for (const row of rows) {
    const bucket = getContentGroupFromStatus(row.status);
    groupCounts.set(bucket, (groupCounts.get(bucket) || 0) + 1);
    if (row.content_pillar) {
      nicheCounts.set(row.content_pillar, (nicheCounts.get(row.content_pillar) || 0) + 1);
    }
  }
  const nicheOptions = [...nicheCounts.keys()].sort();

  const visible = rows.filter((row) => {
    if (group && getContentGroupFromStatus(row.status) !== group) return false;
    if (niche && row.content_pillar !== niche) return false;
    if (media === "video" && !row.resolvedVideoUrl) return false;
    if (media === "missing" && row.resolvedVideoUrl) return false;
    if (q) {
      const haystack = `${row.title || ""} ${row.content_id || ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const watching =
    visible.find((row) => row.id === watchId) ||
    rows.find((row) => row.id === watchId) ||
    null;
  const watchScript = watching ? scriptParts(watching.script_json, watching.caption) : null;

  return (
    <ContentChrome
      active="library"
      title="Video library"
      description={
        <>
          Browse every clip, filter by status or niche, and watch in-app
          {visible.length ? ` · ${visible.length} shown` : ""}.
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <FilterChip href={buildLibraryUrl({ niche, media, q })} active={!group} label="All" count={rows.length} />
        {FILTER_GROUPS.map((id) => (
          <FilterChip
            key={id}
            href={buildLibraryUrl({ group: id, niche, media, q })}
            active={group === id}
            label={CONTENT_STATUS_GROUPS[id].label}
            count={groupCounts.get(id) || 0}
          />
        ))}
      </div>

      <LibraryFilters
        group={group}
        niche={niche}
        media={media}
        q={q}
        watch={watchId}
        nicheOptions={nicheOptions}
      />

      {watching ? (
        <section className="overflow-hidden rounded-3xl bg-card ring-1 ring-ink/10">
          <div className="bg-black">
            <VideoPlayer
              src={watching.resolvedVideoUrl}
              poster={watching.thumbnail_url}
              autoPlay
              className="aspect-video w-full bg-black"
            />
          </div>
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                {watching.content_id ? (
                  <p className="text-xs text-muted-foreground">{watching.content_id}</p>
                ) : null}
                <h2 className="mt-0.5 text-xl font-medium tracking-tight">{watching.title || "Untitled"}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {[
                    watching.status.replace(/_/g, " "),
                    watching.content_pillar,
                    (watching.platforms || []).slice(0, 3).join(", "),
                    watching.posted_at
                      ? `Posted ${formatWhen(watching.posted_at)}`
                      : watching.scheduled_at
                        ? `Scheduled ${formatWhen(watching.scheduled_at)}`
                        : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                <Link href={`/content/${watching.id}`} className="text-primary hover:underline">
                  Open detail
                </Link>
                <Link
                  href={buildLibraryUrl({ group, niche, media, q })}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Close player
                </Link>
              </div>
            </div>
            {watchScript?.hook ? (
              <p className="text-sm leading-relaxed text-foreground/90">{watchScript.hook}</p>
            ) : null}
            {watchScript?.caption ? (
              <p className="line-clamp-4 text-sm text-muted-foreground">{watchScript.caption}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      {visible.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing matches these filters.</p>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((row) => {
            const active = watching?.id === row.id;
            const href = buildLibraryUrl({ group, niche, media, q, v: row.id });
            return (
              <Link
                key={row.id}
                href={href}
                className={`group overflow-hidden rounded-2xl bg-card ring-1 transition ${
                  active ? "ring-ink/40" : "ring-foreground/10 hover:ring-foreground/25"
                }`}
              >
                <div className="relative bg-black">
                  <VideoThumb
                    src={row.resolvedVideoUrl}
                    poster={row.thumbnail_url}
                    className="aspect-video w-full"
                  />
                  <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white/90">
                    {row.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-2 text-sm font-medium leading-snug group-hover:underline">
                      {row.title || "Untitled"}
                    </h3>
                    {row.content_pillar ? (
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        {row.content_pillar}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {[row.content_id, (row.platforms || []).slice(0, 2).join(", ")].filter(Boolean).join(" · ") ||
                      "No code"}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </ContentChrome>
  );
}

function buildLibraryUrl({
  group,
  niche,
  media,
  q,
  v,
}: {
  group?: string;
  niche?: string;
  media?: string;
  q?: string;
  v?: string;
}) {
  const params = new URLSearchParams();
  if (group) params.set("group", group);
  if (niche) params.set("niche", niche);
  if (media && media !== "all") params.set("media", media);
  if (q) params.set("q", q);
  if (v) params.set("v", v);
  const query = params.toString();
  return query ? `/content/library?${query}` : "/content/library";
}

function FilterChip({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={`shrink-0 rounded-full px-3 py-1.5 text-xs ring-1 ${
        active ? "bg-ink text-paper ring-ink" : "bg-white/50 text-ink-soft ring-ink/10 hover:text-ink"
      }`}
    >
      {label} <span className="tabular-nums">{count}</span>
    </Link>
  );
}
