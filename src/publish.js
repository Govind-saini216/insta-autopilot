// Publishes carousels, reels and stories through the official Instagram API.
// Two login flavours:
//   unified   – graph.facebook.com + Facebook/System-user token (starts with "EAA", system-user never expires)
//   instagram – graph.instagram.com + Instagram-login token (starts with "IG", 60 days, auto-refreshed)
// Picked automatically from the token prefix; force with repo variable IG_LOGIN=unified|instagram.
// Docs: https://developers.facebook.com/docs/instagram-platform/content-publishing
// Unversioned base = your app's default API version. Override with e.g. IG_API_BASE=https://graph.facebook.com/v26.0
const LOGIN = (process.env.IG_LOGIN || ((process.env.IG_ACCESS_TOKEN || "").startsWith("IG") ? "instagram" : "unified")).toLowerCase();
const API = (process.env.IG_API_BASE || (LOGIN === "instagram" ? "https://graph.instagram.com" : "https://graph.facebook.com")).replace(/\/$/, "");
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

// Stories need a Business account; Creator accounts get an API error here (caught by run.js).
export async function publishStory({ imageUrl, videoUrl }) {
  if (!TOKEN || !IG_ID) throw new Error("IG_ACCESS_TOKEN / IG_USER_ID missing");
  const params = { media_type: "STORIES" };
  if (videoUrl) params.video_url = videoUrl; else params.image_url = imageUrl;
  const { id: container } = await ig("POST", `${IG_ID}/media`, params);
  await waitForContainer(container, { timeoutMs: videoUrl ? 10 * 60 * 1000 : 3 * 60 * 1000 });
  const { id } = await ig("POST", `${IG_ID}/media_publish`, { creation_id: container });
  return id;
}

// Lists the Facebook Pages this token can see and the Instagram account linked to each (for IG_USER_ID).
export async function linkedInstagramAccounts() {
  const r = await ig("GET", "me/accounts", { fields: "name,instagram_business_account{id,username}" });
  return (r.data || []).map((p) => ({ page: p.name, ig_id: p.instagram_business_account?.id, ig_username: p.instagram_business_account?.username }));
}

export async function accountSummary() {
  const a = await ig("GET", IG_ID, { fields: "username,followers_count,follows_count,media_count,biography,website" });
  const m = await ig("GET", `${IG_ID}/media`, { fields: "media_product_type,timestamp,like_count,comments_count,caption", limit: "25" });
  return { account: a, media: (m.data || []).map((x) => ({ type: x.media_product_type, at: x.timestamp, likes: x.like_count, comments: x.comments_count, caption: (x.caption || "").split("\n")[0].slice(0, 60) })) };
}

export async function publishLimit() {
  const r = await ig("GET", `${IG_ID}/content_publishing_limit`, { fields: "quota_usage,config" });
  return r.data?.[0];
}

// Long-lived Instagram tokens last 60 days; refreshing returns a NEW token.
export async function refreshToken() {
  if (LOGIN !== "instagram") throw new Error("system-user token never expires, no refresh needed");
  const url = `${API.replace(/\/v[\d.]+$/, "")}/refresh_access_token?grant_type=ig_refresh_token&access_token=${TOKEN}`;
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(`Token refresh failed: ${json.error?.message || res.status}`);
  return json; // { access_token, token_type, expires_in }
}

export async function whoAmI() {
  if (LOGIN !== "instagram") {
    const r = await ig("GET", IG_ID, { fields: "id,username" });
    return { user_id: r.id, username: r.username, account_type: "professional (unified login)" };
  }
  return ig("GET", "me", { fields: "user_id,username,account_type" });
}
