// Publishes a carousel or a reel through the official Instagram API (Instagram Login flavour).
// Docs: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing
// Unversioned = your app's default API version (always current for a new app). Override with e.g. https://graph.instagram.com/v26.0
const API = (process.env.IG_API_BASE || "https://graph.instagram.com").replace(/\/$/, "");
const TOKEN = process.env.IG_ACCESS_TOKEN;
const IG_ID = process.env.IG_USER_ID;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ig(method, pathPart, params = {}) {
  const url = new URL(`${API}/${pathPart}`);
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const res = method === "GET"
    ? await fetch(`${url}?${body}`)
    : await fetch(url, { method, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error || {};
    throw new Error(`IG ${method} ${pathPart} failed: ${e.message || res.status} (code ${e.code}, sub ${e.error_subcode})`);
  }
  return json;
}

async function waitForContainer(id, { timeoutMs = 10 * 60 * 1000 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const { status_code, status } = await ig("GET", id, { fields: "status_code,status" });
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Container ${id} ${status_code}: ${status}`);
    await sleep(8000);
  }
  throw new Error(`Container ${id} not ready after ${timeoutMs / 1000}s`);
}

export async function publishCarousel({ imageUrls, caption }) {
  if (!TOKEN || !IG_ID) throw new Error("IG_ACCESS_TOKEN / IG_USER_ID missing");
  const children = [];
  for (const image_url of imageUrls) {
    const { id } = await ig("POST", `${IG_ID}/media`, { image_url, is_carousel_item: "true" });
    children.push(id);
  }
  // Children are usually ready quickly; still poll each briefly.
  for (const c of children) await waitForContainer(c, { timeoutMs: 3 * 60 * 1000 });
  const { id: container } = await ig("POST", `${IG_ID}/media`, {
    media_type: "CAROUSEL", children: children.join(","), caption,
  });
  await waitForContainer(container);
  const { id } = await ig("POST", `${IG_ID}/media_publish`, { creation_id: container });
  return id;
}

export async function publishReel({ videoUrl, caption, coverUrl }) {
  if (!TOKEN || !IG_ID) throw new Error("IG_ACCESS_TOKEN / IG_USER_ID missing");
  const params = { media_type: "REELS", video_url: videoUrl, caption, share_to_feed: "true" };
  if (coverUrl) params.cover_url = coverUrl;
  const { id: container } = await ig("POST", `${IG_ID}/media`, params);
  await waitForContainer(container); // video processing takes 30s–5min
  const { id } = await ig("POST", `${IG_ID}/media_publish`, { creation_id: container });
  return id;
}

export async function publishLimit() {
  const r = await ig("GET", `${IG_ID}/content_publishing_limit`, { fields: "quota_usage,config" });
  return r.data?.[0];
}

// Long-lived Instagram tokens last 60 days; refreshing returns a NEW token.
export async function refreshToken() {
  const url = `${API.replace(/\/v[\d.]+$/, "")}/refresh_access_token?grant_type=ig_refresh_token&access_token=${TOKEN}`;
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(`Token refresh failed: ${json.error?.message || res.status}`);
  return json; // { access_token, token_type, expires_in }
}

export async function whoAmI() {
  return ig("GET", "me", { fields: "user_id,username,account_type" });
}
