"use client";

import { useState } from "react";
import { playbackUrl } from "@/lib/media-url";

export function VideoPreview({
  src,
  poster,
  variant = "player",
  className,
}: {
  src?: string | null;
  poster?: string | null;
  variant?: "thumb" | "player";
  className?: string;
}) {
  const [play, setPlay] = useState(false);
  const media = playbackUrl(src);
  const thumb = playbackUrl(poster);

  if (variant === "thumb") {
    if (thumb) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" loading="lazy" decoding="async" className={`object-cover ${className || ""}`} />
      );
    }
    return (
      <div className={`flex items-center justify-center bg-muted/50 text-[10px] text-muted-foreground ${className || ""}`}>
        {media ? "Play on page" : "No video"}
      </div>
    );
  }

  if (play && media) {
    return (
      <video
        src={media}
        poster={thumb || undefined}
        controls
        playsInline
        preload="none"
        className={className || "aspect-video w-full bg-black"}
      />
    );
  }

  return (
    <button
      type="button"
      className="relative block w-full bg-black text-left"
      disabled={!media}
      onClick={() => {
        if (media) setPlay(true);
      }}
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" loading="lazy" decoding="async" className="aspect-video w-full object-cover" />
      ) : (
        <div className="flex aspect-video items-center justify-center px-6 text-sm text-white/70">
          {media
            ? "Play preview"
            : src
              ? "Video URL missing or invalid"
              : "Waiting for Grok upload — no video_url yet"}
        </div>
      )}
    </button>
  );
}
