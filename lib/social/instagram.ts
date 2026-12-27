import "server-only";

// Needs a professional account and a long-lived token with instagram_business_content_publish
// (and instagram_business_manage_insights for statistics).
export function instagramConfigured() {
  return Boolean(process.env.INSTAGRAM_USER_ID && process.env.INSTAGRAM_ACCESS_TOKEN);
}

async function graph<T>(path: string, params: Record<string, string> = {}, method = "GET"): Promise<T> {
  const version = process.env.INSTAGRAM_API_VERSION ? `/${process.env.INSTAGRAM_API_VERSION}` : "";
  const query = method === "GET" ? `?${new URLSearchParams(params)}` : "";
  const res = await fetch(`https://graph.instagram.com${version}/${path}${query}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.INSTAGRAM_ACCESS_TOKEN}` },
    body: method === "GET" ? undefined : new URLSearchParams(params),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Instagram error (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export async function createReel(videoUrl: string, caption: string) {
  const { id } = await graph<{ id: string }>(
    `${process.env.INSTAGRAM_USER_ID}/media`,
    { media_type: "REELS", video_url: videoUrl, caption },
    "POST",
  );
  return id;
}

export async function reelStatus(containerId: string) {
  return (await graph<{ status_code: string }>(containerId, { fields: "status_code" })).status_code;
}

export async function publishReel(containerId: string) {
  const { id } = await graph<{ id: string }>(`${process.env.INSTAGRAM_USER_ID}/media_publish`, { creation_id: containerId }, "POST");
  return id;
}

export async function instagramStats(mediaId: string) {
  const data = await graph<{ data: { name: string; values: { value: number }[] }[] }>(`${mediaId}/insights`, {
    metric: "views,likes,comments",
  });
  const get = (name: string) => data.data.find((m) => m.name === name)?.values[0]?.value ?? 0;
  return { views: get("views"), likes: get("likes"), comments: get("comments") };
}
