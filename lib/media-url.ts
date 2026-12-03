const SUPABASE_STORAGE = /supabase\.co\/storage\//i;
const OLD_PROJECT_HOST = "tpoowbghgomkatofzsph.supabase.co";
const PRO_PROJECT_HOST = "cunabaenuelrsoyvbbqn.supabase.co";
const IMAGE_EXT = /\.(avif|gif|jpe?g|png|webp)(\?|#|$)/i;

export function isSupabaseStorageUrl(value: string | null | undefined) {
  return Boolean(value && SUPABASE_STORAGE.test(value));
}

/** Point legacy form-submissions Storage URLs at the Pro project host. */
export function rewriteStorageHost(value: string): string {
  return value.replaceAll(OLD_PROJECT_HOST, PRO_PROJECT_HOST);
}

/**
 * URL safe to put in a browser media tag.
 * Rewrites old project Storage hosts to Pro when present.
 */
export function playbackUrl(value: string | null | undefined): string | null {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  return rewriteStorageHost(value);
}

export function isImageUrl(value: string | null | undefined) {
  if (!value) return false;
  try {
    const path = new URL(value).pathname;
    return IMAGE_EXT.test(path);
  } catch {
    return IMAGE_EXT.test(value);
  }
}

/** Extract a YouTube video id from common URL shapes. */
export function youtubeVideoId(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id || null;
    }
    if (host === "youtube.com" || host.endsWith(".youtube.com")) {
      if (url.pathname.startsWith("/shorts/")) {
        return url.pathname.split("/")[2] || null;
      }
      if (url.pathname.startsWith("/embed/")) {
        return url.pathname.split("/")[2] || null;
      }
      return url.searchParams.get("v");
    }
  } catch {
    return null;
  }
  return null;
}

export function youtubePosterUrl(value: string | null | undefined): string | null {
  const id = youtubeVideoId(value);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

export function youtubeEmbedUrl(value: string | null | undefined): string | null {
  const id = youtubeVideoId(value);
  return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` : null;
}
