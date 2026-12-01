"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { isSupabaseStorageUrl } from "@/lib/media-url";

/**
 * Persist a public video URL on a content row.
 * Accepts Vercel Blob or Supabase Storage https URLs so Grok / n8n can keep
 * writing video_url the same way; the hub upload UI prefers Blob.
 */
export async function attachRenderedVideo(contentId: string, videoUrl: string) {
  const id = contentId.trim();
  const next = videoUrl.trim();
  if (!id) throw new Error("Missing content id");
  if (!next.startsWith("https://")) throw new Error("Need a public https URL");

  const { supabase } = await requireOwner();
  const current = await supabase.from("content_queue").select("video_url").eq("id", id).maybeSingle();
  if (current.error) throw new Error(current.error.message);
  if (!current.data) throw new Error("Content row not found");

  const previous = current.data.video_url as string | null;
  const patch: Record<string, string> = { video_url: next };
  if (previous && previous !== next && isSupabaseStorageUrl(previous) && !isSupabaseStorageUrl(next)) {
    patch.legacy_video_url = previous;
  }

  let { error } = await supabase.from("content_queue").update(patch).eq("id", id);
  if (error && /legacy_video_url/.test(error.message)) {
    ({ error } = await supabase.from("content_queue").update({ video_url: next }).eq("id", id));
  }
  if (error) throw new Error(error.message);

  revalidatePath("/");
  revalidatePath("/approvals");
  revalidatePath("/content");
  revalidatePath(`/content/${id}`);
}
