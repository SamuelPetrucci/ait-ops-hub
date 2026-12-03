"use client";

import { useEffect, useState } from "react";
import {
  isImageUrl,
  playbackUrl,
  youtubePosterUrl,
} from "@/lib/media-url";

type Phase = "loading" | "ready" | "empty" | "failed";

/**
 * Reliable list/grid thumbnail.
 * Prefer an explicit poster; otherwise capture the first decoded video frame
 * (preload=metadata alone often leaves a black box).
 */
export function VideoThumb({
  src,
  poster,
  className,
  label = "No video",
}: {
  src?: string | null;
  poster?: string | null;
  className?: string;
  label?: string;
}) {
  const media = playbackUrl(src);
  const explicitPoster = playbackUrl(poster) || youtubePosterUrl(src);
  const [frame, setFrame] = useState<string | null>(explicitPoster);
  const [phase, setPhase] = useState<Phase>(() => {
    if (explicitPoster || (media && isImageUrl(media))) return "ready";
    if (media) return "loading";
    return "empty";
  });

  useEffect(() => {
    const nextPoster = playbackUrl(poster) || youtubePosterUrl(src);
    const nextMedia = playbackUrl(src);

    if (nextPoster) {
      setFrame(nextPoster);
      setPhase("ready");
      return;
    }

    if (nextMedia && isImageUrl(nextMedia)) {
      setFrame(nextMedia);
      setPhase("ready");
      return;
    }

    if (!nextMedia) {
      setFrame(null);
      setPhase("empty");
      return;
    }

    let cancelled = false;
    let video: HTMLVideoElement | null = null;
    setFrame(null);
    setPhase("loading");

    const run = (allowCors: boolean) => {
      if (cancelled) return;
      video?.removeAttribute("src");
      video?.load();
      video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      if (allowCors) video.crossOrigin = "anonymous";

      const fail = () => {
        if (cancelled) return;
        if (allowCors) {
          // Retry without CORS so the file can still decode; canvas may be tainted.
          run(false);
          return;
        }
        setPhase("failed");
      };

      const capture = () => {
        if (cancelled || !video) return;
        try {
          const width = video.videoWidth || 640;
          const height = video.videoHeight || 360;
          if (!width || !height) {
            fail();
            return;
          }
          const canvas = document.createElement("canvas");
          const max = 640;
          const scale = Math.min(1, max / Math.max(width, height));
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            fail();
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          setFrame(canvas.toDataURL("image/jpeg", 0.72));
          setPhase("ready");
        } catch {
          fail();
        }
      };

      const onLoaded = () => {
        if (cancelled || !video) return;
        const target =
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.min(0.25, video.duration * 0.05)
            : 0.1;
        const onSeeked = () => {
          video?.removeEventListener("seeked", onSeeked);
          capture();
        };
        video.addEventListener("seeked", onSeeked);
        try {
          video.currentTime = target;
        } catch {
          capture();
        }
      };

      video.addEventListener("loadeddata", onLoaded);
      video.addEventListener("error", fail);
      video.src = nextMedia;
      video.load();
    };

    run(true);

    return () => {
      cancelled = true;
      if (video) {
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [poster, src]);

  if (phase === "empty") {
    return (
      <div
        className={`flex items-center justify-center bg-muted/40 text-[11px] text-muted-foreground ${className || ""}`}
      >
        {label}
      </div>
    );
  }

  if (phase === "ready" && frame) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={frame} alt="" loading="lazy" decoding="async" className={`object-cover ${className || ""}`} />;
  }

  if (phase === "failed" && media && !isImageUrl(media)) {
    // Last resort: show the video element itself (may still be black on some browsers).
    return (
      <video
        src={`${media}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        className={`object-cover ${className || ""}`}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-black/80 text-[11px] text-white/55 ${className || ""}`}
      aria-busy={phase === "loading"}
    >
      {phase === "loading" ? "Loading thumb…" : "No preview"}
    </div>
  );
}
