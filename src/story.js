// Renders a 3D story reel (story/engine.js) to mp4: voice -> frames in headless Chrome -> ffmpeg.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg" };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

function chromePath() {
  for (const c of [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"]) if (c && fs.existsSync(c)) return c;
  throw new Error("Chrome not found (set CHROME_PATH)");
}

export async function renderStoryReel(story, outDir, { log = console.log } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const work = path.join(outDir, `${story.id}_work`); fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(path.join(work, "frames"), { recursive: true });
  const storyFile = path.join(work, "story.json"); fs.writeFileSync(storyFile, JSON.stringify(story));
  // 1) voice + timing
  const out = execFileSync(process.env.PYTHON || "python3", [path.join(ROOT, "tools", "story_voice.py"), storyFile, work], { stdio: ["ignore", "pipe", "inherit"] }).toString().trim().split("\n").pop();
  log("story voice:", out);
  // 2) frames
  const { chromium } = await import("playwright-core");
  const srv = await serve(); const port = srv.address().port;
  const rel = (p) => "/" + path.relative(ROOT, p).split(path.sep).join("/");
  const browser = await chromium.launch({ executablePath: chromePath(), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
  let n = 0, fps = 15;
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    page.on("pageerror", (e) => log("page error:", e.message));
    await page.goto(`http://127.0.0.1:${port}/story/index.html?s=${encodeURIComponent(rel(storyFile))}&t=${encodeURIComponent(rel(path.join(work, "timing.json")))}`);
    await page.waitForFunction("window.__ready === true", null, { timeout: 120000 });
    const total = await page.evaluate("window.__total"); fps = await page.evaluate("window.__fps || 15");
    n = Math.floor(total * fps); const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      await page.evaluate(`window.__frame(${i / fps})`);
      await page.screenshot({ path: path.join(work, "frames", `f${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 90 });
      if (i % 100 === 0) log(`frame ${i}/${n} (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  } finally { await browser.close(); srv.close(); }
  // 3) encode
  const mp4 = path.join(outDir, `${story.id}.mp4`), cover = path.join(outDir, `${story.id}_cover.jpg`);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-framerate", String(fps), "-i", path.join(work, "frames", "f%04d.jpg"), "-i", path.join(work, "audio.wav"),
    "-vf", "fps=30", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-ac", "2",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", mp4], { stdio: "pipe" });
  fs.copyFileSync(path.join(work, "frames", `f${String(Math.min(n - 1, Math.round(1.6 * fps))).padStart(4, "0")}.jpg`), cover);
  fs.rmSync(work, { recursive: true, force: true });
  log(`story reel rendered: ${n} frames`);
  return { mp4, cover };
}

// Single 3D frame for an Instagram story (no voice). item = {id, scene:{type,...,cap}}
export async function renderStoryStill(item, outDir, { clip, name } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const work = path.join(outDir, `${item.id}_work`); fs.mkdirSync(work, { recursive: true });
  const sf = path.join(work, "story.json"), tf = path.join(work, "timing.json");
  fs.writeFileSync(sf, JSON.stringify({ id: item.id, keyword: item.keyword, sign: item.sign, scenes: [item.scene] }));
  fs.writeFileSync(tf, JSON.stringify({ durs: [4], spans: [[0, 0.6]], env: [0], fps: 15, total: 4 }));
  const { chromium } = await import("playwright-core");
  const srv = await serve(); const rel = (p) => "/" + path.relative(ROOT, p).split(path.sep).join("/");
  const browser = await chromium.launch({ executablePath: chromePath(), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
  const file = path.join(outDir, name || `${item.id}.jpg`);
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.goto(`http://127.0.0.1:${srv.address().port}/story/index.html?s=${encodeURIComponent(rel(sf))}&t=${encodeURIComponent(rel(tf))}`);
    await page.waitForFunction("window.__ready === true", null, { timeout: 120000 });
    await page.evaluate("window.__frame(" + (item.at ?? 3.2) + ")");
    await page.screenshot({ path: file, type: "jpeg", quality: 92, ...(clip ? { clip } : {}) });
  } finally { await browser.close(); srv.close(); fs.rmSync(work, { recursive: true, force: true }); }
  return file;
}

// CLI: node src/story.js <id>   (renders bank.stories[id] to out/preview)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bank = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "bank.json"), "utf8"));
  const st = (bank.igStories || []).find((x) => x.id === process.argv[2]);
  if (st) renderStoryStill(st, path.join(ROOT, "out", "preview")).then((r) => console.log(r)).catch((e) => { console.error(e); process.exit(1); });
  const s = st ? null : (bank.stories || []).find((x) => x.id === process.argv[2]) || (bank.stories || [])[0];
  if (s) renderStoryReel(s, path.join(ROOT, "out", "preview")).then((r) => console.log(r)).catch((e) => { console.error(e); process.exit(1); });
}
