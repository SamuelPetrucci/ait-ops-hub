import { after, NextResponse } from "next/server";
import { nyLocalInputToDueAt } from "@/lib/buffer-publish";
import { platformReady, publishOne, type SocialPost } from "@/lib/social/publish";
import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionValid } from "@/lib/session";
import { createAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!sessionValid((await cookies()).get(SESSION_COOKIE)?.value)) {
    return Response.json({ error: "Sign in first" }, { status: 401 });
  }
  // Same-origin only, so another site cannot queue posts with your cookie.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return Response.json({ error: "Cross-site request refused" }, { status: 403 });
  }

  const form = await request.formData();
  const contentId = String(form.get("content_id") || "");
  const when = String(form.get("scheduled_at") || "");
  const caption = String(form.get("caption") || "").trim();
  const title = String(form.get("title") || "").trim();
  const platforms = form.getAll("platforms").map(String).filter((p) => p === "youtube" || p === "instagram");
  const back = (query: string) => NextResponse.redirect(new URL(`/publishing?${query}`, request.url), 303);

  if (!contentId || !when || !caption || platforms.length === 0) {
    return back("error=Pick+content%2C+a+time%2C+a+caption+and+at+least+one+platform");
  }

  const supabase = createAdmin();
  let scheduledAt: string;
  try {
    scheduledAt = nyLocalInputToDueAt(when);
  } catch (e) {
    return back(`error=${encodeURIComponent(e instanceof Error ? e.message : "Check the date and time")}`);
  }
  const { data, error } = await supabase
    .from("social_posts")
    .insert(platforms.map((platform) => ({ content_id: contentId, platform, title, caption, scheduled_at: scheduledAt })))
    .select("*");
  if (error) return back(`error=${encodeURIComponent(error.message)}`);

  // YouTube holds scheduled uploads itself, so send those right away.
  after(async () => {
    for (const post of (data ?? []) as SocialPost[]) {
      if (post.platform === "youtube" && platformReady.youtube()) await publishOne(post);
    }
  });
  return back("queued=1");
}
