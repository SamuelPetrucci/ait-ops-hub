"use client";

import { useState } from "react";
import { upload } from "@vercel/blob/client";
import { useRouter } from "next/navigation";
import { attachRenderedVideo } from "@/app/actions/media";
import { Button } from "@/components/ui/button";

export function VideoUpload({ contentId }: { contentId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-2 rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/10"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = event.currentTarget.elements.namedItem("file");
        const file = input instanceof HTMLInputElement ? input.files?.[0] : null;
        if (!file) {
          setError("Choose a video or image");
          return;
        }
        setPending(true);
        setError(null);
        try {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+/, "") || "render.mp4";
          const blob = await upload(`social-videos/${contentId}/${safeName}`, file, {
            access: "public",
            handleUploadUrl: "/api/media/upload",
            clientPayload: JSON.stringify({ contentId }),
          });
          await attachRenderedVideo(contentId, blob.url);
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Upload failed");
        } finally {
          setPending(false);
        }
      }}
    >
      <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Upload render</p>
      <p className="text-xs text-muted-foreground">
        The file goes to Vercel Blob. Supabase only stores the URL.
      </p>
      <input name="file" type="file" accept="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp" className="text-sm" />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Uploading…" : "Upload to Blob"}
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </form>
  );
}
