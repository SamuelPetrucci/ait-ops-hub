import "server-only";

// Needs an OAuth refresh token with the youtube.upload and youtube.readonly scopes.
export function youtubeConfigured() {
  return Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET && process.env.YOUTUBE_REFRESH_TOKEN);
}

async function accessToken() {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.YOUTUBE_CLIENT_ID!,
      client_secret: process.env.YOUTUBE_CLIENT_SECRET!,
      refresh_token: process.env.YOUTUBE_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`YouTube sign-in failed (${res.status})`);
  return ((await res.json()) as { access_token: string }).access_token;
}

/** Upload now; YouTube itself makes the video public at publishAt. */
export async function uploadToYoutube(input: { videoUrl: string; title: string; description: string; publishAt: Date }) {
  const token = await accessToken();
  const video = await fetch(input.videoUrl, { cache: "no-store" });
  if (!video.ok) throw new Error(`Could not download the video (${video.status})`);
  const bytes = await video.arrayBuffer();
  const future = input.publishAt.getTime() > Date.now() + 60_000;

  const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Upload-Content-Type": video.headers.get("content-type") || "video/mp4",
      "X-Upload-Content-Length": String(bytes.byteLength),
    },
    body: JSON.stringify({
      snippet: { title: input.title.slice(0, 100), description: input.description },
      status: {
        privacyStatus: future ? "private" : "public",
        ...(future ? { publishAt: input.publishAt.toISOString() } : {}),
        selfDeclaredMadeForKids: false,
      },
    }),
  });
  const location = start.headers.get("location");
  if (!start.ok || !location) throw new Error(`YouTube rejected the upload (${start.status}): ${(await start.text()).slice(0, 200)}`);

  const done = await fetch(location, { method: "PUT", body: bytes });
  if (!done.ok) throw new Error(`YouTube upload failed (${done.status}): ${(await done.text()).slice(0, 200)}`);
  return ((await done.json()) as { id: string }).id;
}

export async function youtubeStats(ids: string[]) {
  const token = await accessToken();
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.map(encodeURIComponent).join(",")}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`YouTube stats failed (${res.status})`);
  const data = (await res.json()) as { items?: { id: string; statistics: Record<string, string> }[] };
  return new Map(
    (data.items ?? []).map((item) => [
      item.id,
      {
        views: Number(item.statistics.viewCount || 0),
        likes: Number(item.statistics.likeCount || 0),
        comments: Number(item.statistics.commentCount || 0),
      },
    ]),
  );
}
