"use client";

import { useState } from "react";
import { VideoThumb } from "@/components/video-thumb";
import {
  isImageUrl,
  playbackUrl,
  youtubeEmbedUrl,
} from "@/lib/media-url";

/**
 * In-app viewer: click-to-play for file URLs, YouTube embed when needed,
 * and a static image for carousel / still assets stored in video_url.
 */
export function VideoPlayer({
  src,
  poster,
  className,
  autoPlay = false,
}: {
  src?: string | null;
  poster?: string | null;
  className?: string;
  autoPlay?: boolean;
}) {
  const media = playbackUrl(src);
  const embed = youtubeEmbedUrl(src);
  const [play, setPlay] = useState(autoPlay && Boolean(media || embed));

  if (embed) {
    if (!play) {
      return (
        <button
          type="button"
          className="relative block w-full bg-black text-left"
          onClick={() => setPlay(true)}
        >
          <VideoThumb src={src} poster={poster} className={className || "aspect-video w-full"} />
          <PlayOverlay />
        </button>
      );
    }
    return (
      <div className={`bg-black ${className || "aspect-video w-full"}`}>
        <iframe
          src={embed}
          title="YouTube video"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full"
        />
      </div>
    );
  }

  if (media && isImageUrl(media)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={media} alt="" className={`object-contain bg-black ${className || "aspect-video w-full"}`} />;
  }

  if (!media) {
    return (
      <div className={`flex items-center justify-center bg-black px-6 text-sm text-white/60 ${className || "aspect-video w-full"}`}>
        {src ? "Video URL missing or invalid" : "No video yet"}
      </div>
    );
  }

  if (play) {
    return (
      <video
        key={media}
        src={media}
        poster={playbackUrl(poster) || undefined}
        controls
        playsInline
        autoPlay
        preload="metadata"
        className={className || "aspect-video w-full bg-black"}
      />
    );
  }

  return (
    <button
      type="button"
      className="relative block w-full bg-black text-left"
      onClick={() => setPlay(true)}
    >
      <VideoThumb src={media} poster={poster} className={className || "aspect-video w-full"} />
      <PlayOverlay />
    </button>
  );
}

function PlayOverlay() {
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
      <span className="flex size-14 items-center justify-center rounded-full bg-black/70 text-white shadow-lg ring-1 ring-white/20">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M8 5.14v13.72L19 12 8 5.14z" />
        </svg>
      </span>
    </span>
  );
}
