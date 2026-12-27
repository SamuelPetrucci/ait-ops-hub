import "server-only";
import { resolveVideoUrl } from "@/lib/content";
import { createAdmin } from "@/lib/supabase/admin";
import { createReel, instagramConfigured, instagramStats, publishReel, reelStatus } from "./instagram";
import { uploadToYoutube, youtubeConfigured, youtubeStats } from "./youtube";

export type SocialPost = {
  id: string;
  content_id: string;
  platform: "youtube" | "instagram";
  title: string | null;
  caption: string;
  scheduled_at: string;
  status: string;
  container_id: string | null;
  external_id: string | null;
  error: string | null;
};

export const platformReady = { youtube: youtubeConfigured, instagram: instagramConfigured };

/**
 * YouTube posts are uploaded as soon as they are queued (YouTube holds them).
 * Instagram has no scheduling in its API, so Reels are posted here once due.
 */
export async function publishDue() {
  const supabase = createAdmin();
  const { data, error } = await supabase
    .from("social_posts")
    .select("*")
    .in("status", ["scheduled", "publishing"])
    .order("scheduled_at", { ascending: true })
    .limit(20);
  if (error) throw new Error(error.message);

  const results: { id: string; status: string }[] = [];
  for (const post of (data ?? []) as SocialPost[]) {
    if (!platformReady[post.platform]()) continue;
    const due = new Date(post.scheduled_at).getTime() <= Date.now();
    if (post.platform === "instagram" && !due) continue;
    results.push({ id: post.id, status: await publishOne(post) });
  }
  return results;
}

export async function publishOne(post: SocialPost): Promise<string> {
  const supabase = createAdmin();
  const set = async (values: Record<string, unknown>) => {
    const { error } = await supabase.from("social_posts").update(values).eq("id", post.id);
    if (error) throw new Error(error.message);
  };

  // Claim the row so two runs cannot post the same thing.
  if (post.status === "scheduled") {
    const { data } = await supabase
      .from("social_posts")
      .update({ status: "publishing", error: null })
      .eq("id", post.id)
      .eq("status", "scheduled")
      .select("id");
    if (!data?.length) return "claimed";
  } else if (!post.container_id) {
    return "publishing";
  }

  try {
    let containerId = post.container_id;
    if (!containerId) {
      const { data: row } = await supabase
        .from("content_queue")
        .select("video_url, storage_path")
        .eq("id", post.content_id)
        .maybeSingle();
      const videoUrl = row ? await resolveVideoUrl(row) : null;
      if (!videoUrl) throw new Error("This content has no public video URL");

      if (post.platform === "youtube") {
        const id = await uploadToYoutube({
          videoUrl,
          title: post.title || post.caption,
          description: post.caption,
          publishAt: new Date(post.scheduled_at),
        });
        await set({ status: "published", external_id: id, published_at: post.scheduled_at });
        return "published";
      }
      containerId = await createReel(videoUrl, post.caption);
      await set({ container_id: containerId });
    }

    // Instagram processes the video first; if it is not ready, the next run finishes it.
    const state = await reelStatus(containerId);
    if (state === "IN_PROGRESS") return "publishing";
    if (state !== "FINISHED") throw new Error(`Instagram could not process the video (${state})`);
    const mediaId = await publishReel(containerId);
    await set({ status: "published", external_id: mediaId, published_at: new Date().toISOString() });
    return "published";
  } catch (error) {
    await set({ status: "failed", error: error instanceof Error ? error.message : "Unknown error" });
    return "failed";
  }
}

export async function collectMetrics() {
  const supabase = createAdmin();
  const { data, error } = await supabase
    .from("social_posts")
    .select("id, platform, external_id")
    .eq("status", "published")
    .not("external_id", "is", null)
    .order("published_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);

  const posts = (data ?? []) as Pick<SocialPost, "id" | "platform" | "external_id">[];
  const rows: { post_id: string; views: number; likes: number; comments: number }[] = [];
  const problems: string[] = [];

  const youtube = posts.filter((p) => p.platform === "youtube");
  if (youtube.length && youtubeConfigured()) {
    try {
      const stats = await youtubeStats(youtube.map((p) => p.external_id!));
      for (const post of youtube) {
        const found = stats.get(post.external_id!);
        if (found) rows.push({ post_id: post.id, ...found });
      }
    } catch (e) {
      problems.push(e instanceof Error ? e.message : "YouTube stats failed");
    }
  }
  if (instagramConfigured()) {
    for (const post of posts.filter((p) => p.platform === "instagram")) {
      try {
        rows.push({ post_id: post.id, ...(await instagramStats(post.external_id!)) });
      } catch (e) {
        problems.push(e instanceof Error ? e.message : "Instagram stats failed");
      }
    }
  }
  if (rows.length) {
    const { error: insertError } = await supabase.from("social_metrics").insert(rows);
    if (insertError) throw new Error(insertError.message);
  }
  return { saved: rows.length, problems };
}
