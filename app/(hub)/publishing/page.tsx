import { Button } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { platformReady } from "@/lib/social/publish";

export const metadata = { title: "Publishing" };

const field = "w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm";

export default async function PublishingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; queued?: string }>;
}) {
  const { error, queued } = await searchParams;
  const { supabase } = await requireOwner();
  const [content, posts] = await Promise.all([
    supabase.from("content_queue").select("id, content_id, title").eq("status", "approved").order("updated_at", { ascending: false }),
    supabase
      .from("social_posts")
      .select("id, platform, title, caption, scheduled_at, status, error")
      .order("scheduled_at", { ascending: false })
      .limit(30),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Publishing</h1>
        <p className="mt-1 text-sm text-ink-soft">Schedule approved clips straight to YouTube and Instagram. Times are Eastern.</p>
      </header>

      <div className="flex flex-wrap gap-2 text-xs">
        {(["youtube", "instagram"] as const).map((platform) => (
          <span key={platform} className="rounded-full bg-card px-3 py-1.5 ring-1 ring-foreground/10">
            <span className="capitalize">{platform}</span>: {platformReady[platform]() ? "connected" : "not connected yet"}
          </span>
        ))}
      </div>

      {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {queued ? <p role="status" className="rounded-lg bg-signal/10 px-3 py-2 text-sm">Added to the queue.</p> : null}
      {posts.error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Run the 20261227000000_publishing_and_voice.sql migration in Supabase to turn this on.
        </p>
      ) : null}

      <form method="post" action="/api/schedule" className="grid gap-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <label className="text-sm">
          Approved content
          <select name="content_id" required className={field}>
            {(content.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.content_id ? `${row.content_id} · ` : ""}
                {row.title || "Untitled"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          YouTube title
          <input name="title" maxLength={100} className={field} />
        </label>
        <label className="text-sm">
          Caption
          <textarea name="caption" required rows={3} className={field} />
        </label>
        <label className="text-sm">
          Date and time
          <input type="datetime-local" name="scheduled_at" required className={field} />
        </label>
        <fieldset className="flex gap-4 text-sm">
          <legend className="mb-1">Platforms</legend>
          <label className="flex items-center gap-2"><input type="checkbox" name="platforms" value="youtube" defaultChecked /> YouTube</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="platforms" value="instagram" defaultChecked /> Instagram</label>
        </fieldset>
        <Button type="submit" className="w-fit" disabled={!content.data?.length}>Schedule post</Button>
        {!content.data?.length ? <p className="text-xs text-muted-foreground">Approve a clip first.</p> : null}
      </form>

      <section className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="mb-3 text-lg font-medium">Queue</h2>
        <ul className="flex flex-col divide-y divide-ink/10">
          {(posts.data ?? []).map((post) => (
            <li key={post.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate font-medium">{post.title || post.caption}</span>
                <span className="text-xs text-muted-foreground capitalize">{post.platform} · {formatWhen(post.scheduled_at)}</span>
                {post.error ? <span className="block text-xs text-destructive">{post.error}</span> : null}
              </span>
              <span className="rounded-full bg-ink/5 px-2.5 py-0.5 text-xs capitalize">{post.status}</span>
            </li>
          ))}
          {!posts.data?.length ? <li className="py-2 text-sm text-muted-foreground">Nothing scheduled.</li> : null}
        </ul>
      </section>
    </div>
  );
}
