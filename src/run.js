// One scheduled run = render + publish 1 carousel post + 1 reel.
// 4 runs per week (Mon/Wed/Fri/Sun) => 4 posts + 4 reels per week.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderPost, renderReel } from "./render.js";
import { publishCarousel, publishReel, refreshToken, whoAmI } from "./publish.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const STATE = path.join(ROOT, "state.json");
const DRY = process.env.DRY_RUN === "true";
const ONLY = process.env.ONLY || "both"; // post | reel | both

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
  return [...cfg.hashtags.always, ...pool.slice(0, 8)].join(" ");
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

async function main() {
  const bank = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "bank.json"), "utf8"));
  const state = loadState();

  // Bank exhausted? Start again from the top (add fresh items to content/bank.json any time).
  if (state.postIdx >= bank.posts.length) { state.postIdx = 0; log("post bank cycled"); }
  if (state.reelIdx >= bank.reels.length) { state.reelIdx = 0; log("reel bank cycled"); }

  const post = bank.posts[state.postIdx];
  const reel = bank.reels[state.reelIdx];
  const day = new Date().toISOString().slice(0, 10);
  const relDir = path.posix.join("media", day);
  const outDir = path.join(ROOT, relDir);

  const postFiles = ONLY !== "reel" ? await renderPost(post, outDir) : [];
  const reelFile = ONLY !== "post" ? await renderReel(reel, outDir) : null;
  const coverFile = reelFile ? await (async () => {
    // cover = first frame-ish: render scene 0 fully faded in
    const { reelSVG } = await import("./render.js");
    const sharp = (await import("sharp")).default;
    const f = path.join(outDir, `${reel.id}_cover.jpg`);
    await sharp(Buffer.from(reelSVG(reel.scenes[0], 1, 0, reel.scenes.length, 0))).jpeg({ quality: 90 }).toFile(f);
    return f;
  })() : null;
  log("rendered", postFiles.length, "slides", reelFile ? "+ reel" : "");

  if (DRY) {
    log("DRY RUN — not publishing.\nPost caption:\n" + captionFor(post) + "\n\nReel caption:\n" + captionFor(reel));
    return;
  }

  const me = await whoAmI();
  log(`publishing as @${me.username} (${me.account_type})`);

  // 1) push media so Instagram can fetch it over public URLs
  const sha = gitCommitPush(`media ${day}: ${post.id} ${reel.id}`, [relDir]);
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
    result.reel = await publishReel({ videoUrl: url(reelFile), coverUrl: url(coverFile), caption: captionFor(reel) });
    log("reel published", result.reel);
    state.reelIdx++;
  }

  // 3) remember progress
  state.history.push({ ...result, postId: post.id, reelId: reel.id });
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
  gitCommitPush(`state ${day}`, ["state.json"]);

  // 4) keep the token alive (needs GH_PAT with repo scope to write the secret back)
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
