const SUPABASE_STORAGE = /supabase\.co\/storage\//i;
const OLD_PROJECT_HOST = "tpoowbghgomkatofzsph.supabase.co";
const PRO_PROJECT_HOST = "cunabaenuelrsoyvbbqn.supabase.co";
const PUBLIC_BUCKET = "social-videos";

export function isSupabaseStorageUrl(value: string | null | undefined) {
  return Boolean(value && SUPABASE_STORAGE.test(value));
}

/** Point legacy form-submissions Storage URLs at the Pro project host. */
export function rewriteStorageHost(value: string): string {
  return value.replaceAll(OLD_PROJECT_HOST, PRO_PROJECT_HOST);
}

export function publicSocialVideoUrl(objectPath: string | null | undefined): string | null {
  const path = objectPath?.replace(/^\/+/, "").trim();
  if (!path) return null;
  return `https://${PRO_PROJECT_HOST}/storage/v1/object/public/${PUBLIC_BUCKET}/${path}`;
}

/**
 * URL safe to put in a browser media tag.
 * Rewrites old project Storage hosts to Pro. Lists use click-to-play + preload="none".
 */
export function playbackUrl(value: string | null | undefined): string | null {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  return rewriteStorageHost(value);
}
