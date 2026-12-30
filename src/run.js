// One scheduled run = render + publish 1 carousel post + 1 reel.
// 4 runs per week (Mon/Wed/Fri/Sun) => 4 posts + 4 reels per week.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderPost, renderReel, renderStory, renderTeaserStory } from "./render.js";
import { renderStoryReel } from "./story.js";
import { publishCarousel, publishReel, publishStory, publishLimit, linkedInstagramAccounts, accountSummary, refreshToken, whoAmI } from "./publish.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const STATE = path.join(ROOT, "state.json");
const DRY = process.env.DRY_RUN === "true";
const ONLY = process.env.ONLY || "both"; // post | reel | both | story
const STORIES = cfg.stories?.enabled !== false;

const sh = (cmd) => execSync(cmd, { cwd: ROOT, stdio: "pipe" }).toString().trim();
const log = (...a) => console.log(new Date().toISOString(), ...a);

function loadState() {
  return fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : { postIdx: 0, reelIdx: 0, history: [] };
}
function hashtags(seed) {
  const pool = [...cfg.hashtags.pool];
  // deterministic shuffle per item so the same post always gets the same tags
  let s = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  for (let i = pool.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) >>> 0; const j = s % (i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  // Instagram allows at most 5 hashtags per post (2026)
  const always = cfg.hashtags.always.slice(0, 3);
  return [...always, ...pool.filter((t) => !always.includes(t)).slice(0, 5 - always.length)].join(" ");
}
const captionFor = (item) => `${item.caption.trim()}\n.\n.\n.\n${hashtags(item.id)}`;

function mediaBaseUrl(sha) {
  if (process.env.MEDIA_BASE_URL) return process.env.MEDIA_BASE_URL.replace(/\/$/, "");
  const repo = process.env.GITHUB_REPOSITORY; // owner/repo (set by GitHub Actions)
  if (!repo) throw new Error("Set MEDIA_BASE_URL or run inside GitHub Actions");
  // jsDelivr serves public GitHub files with correct content-types (image/jpeg, video/mp4) — free.
  return `https://cdn.jsdelivr.net/gh/${repo}@${sha}`;
}

function gitCommitPush(message, paths) {
  sh(`git config user.name "insta-autopilot"`);
  sh(`git config user.email "bot@users.noreply.github.com"`);
  sh(`git add ${paths.map((p) => `"${p}"`).join(" ")}`);
  try { sh(`git commit -m "${message}"`); } catch { log("nothing to commit"); }
  sh(`git push`);
  return sh(`git rev-parse HEAD`);
}

// ONLY=check: verify token + account, publish nothing
async function check() {
  if (!process.env.IG_ACCESS_TOKEN) throw new Error("IG_ACCESS_TOKEN secret missing");
  try {
    for (const a of await linkedInstagramAccounts()) log(`page "${a.page}" -> instagram @${a.ig_username || "none"} | IG_USER_ID should be: ${a.ig_id || "-"}`);
  } catch (e) { log("could not list pages:", e.message); }
  if (!process.env.IG_USER_ID) throw new Error("IG_USER_ID secret missing (use the id printed above)");
  const me = await whoAmI();
  log(`OK: connected as @${me.username} (id ${me.user_id}, ${me.account_type})`);
  try { log("publishing quota (24h):", JSON.stringify(await publishLimit())); } catch (e) { log("quota check skipped:", e.message); }
  try { console.log("ACCOUNT_SUMMARY " + JSON.stringify(await accountSummary())); } catch (e) { log("summary skipped:", e.message); }
}

async function main() {
  if (ONLY === "check") return check();
  const bank = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "bank.json"), "utf8"));
  const state = loadState();

  // Bank exhausted? Start again from the top (add fresh items to content/bank.json any time).
  if (state.postIdx >= bank.posts.length) { state.postIdx = 0; log("post bank cycled"); }
  if (state.reelIdx >= bank.reels.length) { state.reelIdx = 0; log("reel bank cycled"); }

  if (ONLY === "story") return storyOnly(bank, state);

  // Once per slot per day (IST), and never at night: protects against late GitHub cron runs
  // and against the same slot being started twice (GitHub cron + scheduled dispatch).
  if (!DRY && process.env.FORCE !== "true" && (ONLY === "post" || ONLY === "reel")) {
    const ist = (d) => new Date(new Date(d).getTime() + 330 * 60000);
    const today = ist(Date.now()).toISOString().slice(0, 10), hour = ist(Date.now()).getUTCHours();
    const done = (state.history || []).some((h) => (h.at ? ist(h.at).toISOString().slice(0, 10) : h.day) === today && h[ONLY]);
    if (done) { log(`skip: today's ${ONLY} is already published (${today} IST)`); return; }
    if (hour < 9 || hour >= 23) { log(`skip: ${hour}:xx IST is too late/early to post; this slot is dropped`); return; }
  }

  const post = bank.posts[state.postIdx];
  // Reel slot: next unused 3D story reel (bank.stories) first; old text reels only when stories run out.
  state.storyIdx ??= 0;
  const story = (bank.stories || [])[state.storyIdx] || null;
  const reel = story || bank.reels[state.reelIdx];
  const day = new Date().toISOString().slice(0, 10);
  const relDir = path.posix.join("media", day);
  const outDir = path.join(ROOT, relDir);

  const postFiles = ONLY !== "reel" ? await renderPost(post, outDir) : [];
  let reelFile = null, coverFile = null;
  if (ONLY !== "post" && story && process.env.STORY_REELS !== "off") {
    try { ({ mp4: reelFile, cover: coverFile } = await renderStoryReel(story, outDir, { log })); }
    catch (e) { log("⚠️ 3D story render failed, using text reel instead:", e.message); }
  }
  const textReel = reelFile ? null : bank.reels[state.reelIdx];
  if (!reelFile && ONLY !== "post") reelFile = await renderReel(textReel, outDir);
  const reelItem = textReel || story;
  if (reelFile && !coverFile) coverFile = await (async () => {
    const reel = textReel;
    // cover = first frame-ish: render scene 0 fully faded in
    const { reelSVG } = await import("./render.js");
    const sharp = (await import("sharp")).default;
    const f = path.join(outDir, `${reel.id}_cover.jpg`);
    await sharp(Buffer.from(reelSVG(reel.scenes[0], 1, 0, reel.scenes.length, 0))).jpeg({ quality: 90 }).toFile(f);
    return f;
  })();
  const teaserFile = STORIES && postFiles.length ? await renderTeaserStory(post, postFiles[0], outDir) : null;
  log("rendered", postFiles.length, "slides", reelFile ? "+ reel" : "", teaserFile ? "+ story" : "");

  if (DRY) {
    log("DRY RUN — not publishing.\nPost caption:\n" + captionFor(post) + "\n\nReel caption:\n" + captionFor(reelItem || reel));
    return;
  }

  const me = await whoAmI();
  log(`publishing as @${me.username} (${me.account_type})`);

  // 1) push media so Instagram can fetch it over public URLs
  const sha = gitCommitPush(`media ${day}: ${post.id} ${reelItem?.id || "-"}`, [relDir]);
  const base = mediaBaseUrl(sha);
  const url = (abs) => `${base}/${path.relative(ROOT, abs).split(path.sep).join("/")}`;

  // 2) publish
  const result = { day, post: null, reel: null };
  if (postFiles.length) {
    result.post = await publishCarousel({ imageUrls: postFiles.map(url), caption: captionFor(post) });
    log("carousel published", result.post);
    state.postIdx++;
  }
  if (reelFile) {
    result.reel = await publishReel({ videoUrl: url(reelFile), coverUrl: url(coverFile), caption: captionFor(reelItem) });
    log("reel published", result.reel);
    if (textReel) state.reelIdx++; else state.storyIdx++;
  }

  if (teaserFile) {
    try { result.story = await publishStory({ imageUrl: url(teaserFile) }); log("story published", result.story); }
    catch (e) { log("⚠️ story skipped:", e.message, "— stories need an Instagram BUSINESS account"); }
  }

  // 3) remember progress
  state.history.push({ ...result, at: new Date().toISOString(), postId: post.id, reelId: reelItem?.id });
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
  gitCommitPush(`state ${day}`, ["state.json"]);

  await keepTokenAlive();
}

// Tue/Thu/Sat: one "tip of the day" story made from a code slide of an already-published post.
async function storyOnly(bank, state) {
  // Daily Instagram story: its own content (bank.igStories), separate from posts and reels.
  const list = bank.igStories || [];
  if (!list.length) { log("no igStories in bank — nothing to do"); return; }
  state.igStoryIdx ??= 0;
  if (state.igStoryIdx >= list.length) { state.igStoryIdx = 0; log("igStories cycled"); }
  const item = list[state.igStoryIdx];
  const day = new Date().toISOString().slice(0, 10);
  const relDir = path.posix.join("media", day);
  const { renderStoryStill } = await import("./story.js");
  const file = await renderStoryStill(item, path.join(ROOT, relDir));
  log("rendered 3D story", item.id);
  if (DRY) { log("DRY RUN — story not published"); return; }
  const me = await whoAmI();
  log(`publishing story as @${me.username} (${me.account_type})`);
  const sha = gitCommitPush(`story ${day}: ${item.id}`, [relDir]);
  const imageUrl = `${mediaBaseUrl(sha)}/${path.relative(ROOT, file).split(path.sep).join("/")}`;
  try {
    const id = await publishStory({ imageUrl });
    log("story published", id);
    state.igStoryIdx++;
    state.history.push({ day, story: id, storyId: item.id });
    fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
    gitCommitPush(`state ${day} story`, ["state.json"]);
  } catch (e) {
    log("⚠️ story not published:", e.message);
    if (/not an Instagram Business|code\W+10\b/i.test(e.message)) log("👉 Instagram API stories need a BUSINESS account: Instagram app → Settings → Account type and tools → Switch to business account");
    else throw e;
  }
  await keepTokenAlive();
}

// keep the token alive (needs GH_PAT with repo scope to write the secret back)
async function keepTokenAlive() {
  if (process.env.GH_PAT && process.env.GITHUB_REPOSITORY) {
    try {
      const t = await refreshToken();
      execSync(`gh secret set IG_ACCESS_TOKEN --repo ${process.env.GITHUB_REPOSITORY}`, {
        input: t.access_token, env: { ...process.env, GH_TOKEN: process.env.GH_PAT }, stdio: ["pipe", "pipe", "pipe"],
      });
      log(`token refreshed, valid ${Math.round(t.expires_in / 86400)} days`);
    } catch (e) { log("token refresh skipped:", e.message); }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
