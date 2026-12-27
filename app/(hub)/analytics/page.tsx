import { requireOwner } from "@/lib/auth";
import { formatWhen } from "@/lib/format";

export const metadata = { title: "Analytics" };

type Metric = { post_id: string; captured_at: string; views: number; likes: number; comments: number };

export default async function AnalyticsPage() {
  const { supabase } = await requireOwner();
  const [posts, metrics] = await Promise.all([
    supabase.from("social_posts").select("id, platform, title, caption, published_at").eq("status", "published"),
    supabase.from("social_metrics").select("post_id, captured_at, views, likes, comments").order("captured_at", { ascending: false }).limit(1000),
  ]);
  const snapshots = (metrics.data ?? []) as Metric[];
  const latest = new Map<string, Metric>();
  for (const row of snapshots) if (!latest.has(row.post_id)) latest.set(row.post_id, row);
  const rows = (posts.data ?? [])
    .map((post) => ({ ...post, metric: latest.get(post.id) }))
    .sort((a, b) => (b.metric?.views ?? 0) - (a.metric?.views ?? 0));
  const total = (key: "views" | "likes" | "comments") => [...latest.values()].reduce((sum, m) => sum + m[key], 0);
  const views = total("views");
  const engagement = views ? (((total("likes") + total("comments")) / views) * 100).toFixed(1) : "0.0";
  const max = Math.max(1, ...rows.map((r) => r.metric?.views ?? 0));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Numbers from the YouTube and Instagram APIs
          {snapshots[0] ? `, last updated ${formatWhen(snapshots[0].captured_at)}` : ". No data collected yet"}.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Views", views.toLocaleString("en-US")], ["Likes", total("likes").toLocaleString("en-US")], ["Comments", total("comments").toLocaleString("en-US")], ["Engagement", `${engagement}%`]].map(
          ([label, value]) => (
            <div key={label} className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
              <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">{label}</p>
              <p className="mt-2 text-3xl font-medium tabular-nums">{value}</p>
            </div>
          ),
        )}
      </section>

      <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="mb-3 text-lg font-medium">Posts by views</h2>
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-medium">{row.title || row.caption}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  <span className="capitalize">{row.platform}</span> · {(row.metric?.views ?? 0).toLocaleString("en-US")} views · {row.metric?.likes ?? 0} likes · {row.metric?.comments ?? 0} comments
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-ink/5">
                <div className="h-full rounded-full bg-signal" style={{ width: `${((row.metric?.views ?? 0) / max) * 100}%` }} />
              </div>
            </li>
          ))}
          {!rows.length ? <li className="text-sm text-muted-foreground">No published posts yet.</li> : null}
        </ul>
      </section>
    </div>
  );
}
