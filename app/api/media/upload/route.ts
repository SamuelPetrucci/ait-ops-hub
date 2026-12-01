import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdmin } from "@/lib/supabase/admin";
import { isSupabaseStorageUrl } from "@/lib/media-url";
import { SESSION_COOKIE, sessionValid } from "@/lib/session";

export const runtime = "nodejs";

const ALLOWED = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const jar = await cookies();
        if (!sessionValid(jar.get(SESSION_COOKIE)?.value)) {
          throw new Error("Sign in required");
        }
        const payload = readPayload(clientPayload);
        if (!payload.contentId) throw new Error("contentId required");
        if (!pathname.startsWith(`social-videos/${payload.contentId}/`)) {
          throw new Error("Uploads stay under social-videos/<content id>/");
        }
        return {
          allowedContentTypes: ALLOWED,
          addRandomSuffix: false,
          allowOverwrite: true,
          maximumSizeInBytes: 1024 * 1024 * 1024,
          tokenPayload: JSON.stringify({ contentId: payload.contentId }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const payload = readPayload(tokenPayload);
        if (!payload.contentId) return;
        const admin = createAdmin();
        const current = await admin.from("content_queue").select("video_url").eq("id", payload.contentId).maybeSingle();
        const previous = current.data?.video_url as string | null | undefined;
        const patch: Record<string, string> = { video_url: blob.url };
        if (previous && previous !== blob.url && isSupabaseStorageUrl(previous)) {
          patch.legacy_video_url = previous;
        }
        const updated = await admin.from("content_queue").update(patch).eq("id", payload.contentId);
        if (updated.error && /legacy_video_url/.test(updated.error.message)) {
          await admin.from("content_queue").update({ video_url: blob.url }).eq("id", payload.contentId);
        }
      },
    });
    return NextResponse.json(jsonResponse);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 400 },
    );
  }
}

function readPayload(raw: string | null | undefined) {
  if (!raw) return { contentId: "" };
  try {
    const parsed = JSON.parse(raw) as { contentId?: string };
    return { contentId: typeof parsed.contentId === "string" ? parsed.contentId : "" };
  } catch {
    return { contentId: "" };
  }
}
