// Renders carousel slides (1080x1350 PNG) and reels (1080x1920 MP4) from bank items.
// Uses sharp (SVG -> PNG) and ffmpeg (frames -> mp4). No external services.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FONT_DIR = path.join(ROOT, "assets", "fonts");
// Make our bundled fonts visible to librsvg/fontconfig (works on GitHub runners too)
process.env.FONTCONFIG_FILE = path.join(FONT_DIR, "fonts.conf");
process.env.FONTCONFIG_PATH = FONT_DIR;

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
const B = cfg.brand;

// Emoji don't render well in SVG rasterizers: map common marks to text glyphs, drop the rest.
const EMOJI_MAP = { "❌": "✗", "✅": "✓", "🚩": "⚑", "📌": "★", "🔥": "★", "🎁": "★", "📩": "✉", "👇": "↓", "👆": "↑", "👉": "→", "💡": "★", "📱": "", "✋": "■", "😄": ":)", "🙂": ":)", "🤔": "?", "⚠️": "!", "🎯": "◎" };
export const clean = (s = "") =>
  String(s).replace(/\p{Extended_Pictographic}\uFE0F?/gu, (m) => EMOJI_MAP[m] ?? EMOJI_MAP[m.replace("\uFE0F", "")] ?? "");
const esc = (s = "") =>
  clean(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// --- text wrapping (approximate glyph widths; good enough for layout) ---
function measure(str, size, mono = false) {
  let w = 0;
  for (const ch of str) {
    if (mono) w += 0.602;
    else if (/[A-Z0-9@#%&WMm]/.test(ch)) w += 0.68;
    else if (/[ijl.,:;'!| ]/.test(ch)) w += 0.3;
    else if (/\p{Extended_Pictographic}/u.test(ch)) w += 1.1;
    else w += 0.54;
  }
  return w * size;
}
function wrap(text, size, maxW, mono = false) {
  const out = [];
  for (const para of String(text).split("\n")) {
    const words = para.split(" ");
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (measure(t, size, mono) <= maxW || !line) line = t;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

// --- tiny JS/TS highlighter -> tspans ---
const KW = /\b(const|let|var|function|return|import|from|export|default|if|else|new|type|interface|async|await|true|false|null|undefined|satisfies|of|in)\b/;
function highlightLine(line) {
  const tokens = [];
  let rest = line;
  const re = /(\/\/.*$)|('[^']*'|"[^"]*"|`[^`]*`)|(\b\d+(\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|(.)/g;
  let m;
  while ((m = re.exec(rest))) {
    const s = m[0];
    let fill = "#e5e7eb";
    if (m[1]) fill = "#6b7280";
    else if (m[2]) fill = "#86efac";
    else if (m[3]) fill = "#fca5a5";
    else if (m[5]) {
      if (KW.test(s)) fill = B.accent2;
      else if (/^[A-Z]/.test(s)) fill = "#fcd34d";
      else if (rest[m.index + s.length] === "(") fill = "#93c5fd";
      else fill = "#e5e7eb";
    } else if (m[7] && /[{}()[\]<>=;:,.]/.test(s)) fill = "#9ca3af";
    tokens.push(`<tspan fill="${fill}">${esc(s)}</tspan>`);
  }
  return tokens.join("");
}

function textBlock(lines, x, y, size, opts = {}) {
  const { weight = 400, fill = B.text, lh = 1.25, mono = false, anchor = "start", family } = opts;
  const fam = family || (mono ? "DejaVu Sans Mono" : "Inter");
  return lines
    .map((l, i) =>
      `<text x="${x}" y="${y + i * size * lh}" font-family="${fam}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" xml:space="preserve">${mono ? highlightLine(l) : esc(l)}</text>`
    )
    .join("\n");
}

function codeBox(code, x, y, w, size = 30) {
  const lines = code.split("\n");
  const lh = 1.45;
  const pad = 36;
  const longest = Math.max(...lines.map((l) => l.length), 1);
  size = Math.min(size, Math.floor((w - pad * 2) / (longest * 0.602))); // auto-fit long lines
  const h = lines.length * size * lh + pad * 2 - size * (lh - 1);
  const dots = ["#ef4444", "#f59e0b", "#22c55e"].map((c, i) => `<circle cx="${x + 28 + i * 26}" cy="${y + 26}" r="7" fill="${c}"/>`).join("");
  return {
    svg: `<rect x="${x}" y="${y}" width="${w}" height="${h + 34}" rx="22" fill="#0a0f1e" stroke="#1f2a4a" stroke-width="2"/>${dots}
      ${textBlock(lines, x + pad, y + 34 + pad + size * 0.8, size, { mono: true, lh })}`,
    h: h + 34,
  };
}

function background(W, H) {
  return `
  <defs>
    <radialGradient id="g1" cx="15%" cy="10%" r="70%"><stop offset="0" stop-color="${B.accent}" stop-opacity="0.35"/><stop offset="1" stop-color="${B.bg}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="90%" cy="95%" r="70%"><stop offset="0" stop-color="${B.accent2}" stop-opacity="0.35"/><stop offset="1" stop-color="${B.bg}" stop-opacity="0"/></radialGradient>
    <linearGradient id="acc" x1="0" x2="1"><stop offset="0" stop-color="${B.accent}"/><stop offset="1" stop-color="${B.accent2}"/></linearGradient>
    <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#ffffff" stroke-opacity="0.04" stroke-width="1"/></pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="${B.bg}"/>
  <rect width="${W}" height="${H}" fill="url(#grid)"/>
  <rect width="${W}" height="${H}" fill="url(#g1)"/>
  <rect width="${W}" height="${H}" fill="url(#g2)"/>`;
}

function footer(W, H, label) {
  return `
  <rect x="80" y="${H - 150}" width="${W - 160}" height="2" fill="url(#acc)" opacity="0.6"/>
  <text x="80" y="${H - 92}" font-family="Inter" font-size="30" font-weight="700" fill="${B.text}">${esc(B.handle)}</text>
  <text x="80" y="${H - 52}" font-family="Inter" font-size="22" fill="${B.muted}">${esc(B.tagline)}</text>
  <text x="${W - 80}" y="${H - 72}" font-family="Inter" font-size="26" font-weight="600" fill="${B.muted}" text-anchor="end">${esc(label)}</text>`;
}

// ---------- CAROUSEL SLIDE ----------
export function slideSVG(slide, idx, total) {
  const W = 1080, H = 1350, X = 80, CW = W - 160;
  let y = 150;
  let body = "";
  if (slide.kicker) {
    const kc = slide.kickerColor;
    body += `<rect x="${X}" y="${y - 44}" width="${measure(slide.kicker, 26) + (kc ? 72 : 48)}" height="60" rx="30" fill="${kc || "url(#acc)"}" opacity="${kc ? 0.2 : 0.18}"/>
      <text x="${X + 24}" y="${y - 4}" font-family="Inter" font-size="26" font-weight="700" fill="${kc || B.accent}" letter-spacing="3">${esc(slide.kicker)}</text>`;
    y += 70;
  }
  const isCover = idx === 0;
  const tSize = isCover ? 88 : 66;
  const tLines = wrap(slide.title || "", tSize, CW);
  body += textBlock(tLines, X, y + tSize * 0.85, tSize, { weight: 800, lh: 1.12 });
  y += tLines.length * tSize * 1.12 + 50;

  if (slide.code) {
    const cb = codeBox(slide.code, X, y, CW, slide.code.length > 160 ? 29 : 33);
    body += cb.svg;
    y += cb.h + 44;
  }
  if (slide.body) {
    const bSize = isCover ? 40 : 38;
    const bLines = wrap(slide.body, bSize, CW);
    body += textBlock(bLines, X, y + bSize * 0.85, bSize, { fill: isCover ? B.text : "#d1d5db", lh: 1.4, weight: isCover ? 600 : 400 });
    y += bLines.length * bSize * 1.4 + 30;
  }
  const contentH = y - 150;
  const freeH = (slide.cta ? H - 330 : H - 200) - 150;
  const offset = Math.max(0, Math.round((freeH - contentH) / 2) - 40);
  body = `<g transform="translate(0 ${offset})">${body}</g>`;
  if (slide.cta) {
    const cy = Math.max(y + offset + 40, H - 330);
    body += `<rect x="${X}" y="${cy}" width="${CW}" height="110" rx="26" fill="url(#acc)"/>
      <text x="${W / 2}" y="${cy + 70}" font-family="Inter" font-size="36" font-weight="800" fill="#ffffff" text-anchor="middle">${esc(B.cta)}</text>`;
  }
  if (isCover) {
    body += `<rect x="${W - 80 - 230}" y="${H - 300}" width="230" height="78" rx="39" fill="#ffffff" fill-opacity="0.08" stroke="#ffffff" stroke-opacity="0.15"/>
      <text x="${W - 80 - 115}" y="${H - 250}" font-family="Inter" font-size="30" font-weight="700" fill="${B.text}" text-anchor="middle">Swipe  →</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${background(W, H)}${body}${footer(W, H, `${idx + 1} / ${total}`)}</svg>`;
}

// ---------- REEL FRAME ----------
export function reelSVG(scene, progress /*0..1 in scene*/, sceneIdx, total, globalT) {
  const W = 1080, H = 1920, X = 90, CW = W - 180;
  // entrance animation: slide-up + fade over first 0.35s-equivalent
  const e = Math.min(1, progress * 3.2);
  const ease = 1 - Math.pow(1 - e, 3);
  const dy = (1 - ease) * 60;
  const op = ease;
  let y = 560;
  let body = "";
  if (scene.badge) {
    const bw = measure(scene.badge.text, 40) + 70;
    body += `<rect x="${X}" y="${y - 120}" width="${bw}" height="84" rx="42" fill="${scene.badge.color}" opacity="0.2"/>
      <text x="${X + 35}" y="${y - 64}" font-family="Inter" font-size="40" font-weight="800" fill="${scene.badge.color}" letter-spacing="3">${esc(scene.badge.text)}</text>`;
  }
  const tSize = (scene.title || "").length > 22 ? 78 : 92;
  const tLines = wrap(scene.title || "", tSize, CW);
  body += textBlock(tLines, X, y + tSize * 0.85, tSize, { weight: 800, lh: 1.1 });
  y += tLines.length * tSize * 1.1 + 50;
  if (scene.code) {
    const cb = codeBox(scene.code, X, y, CW, scene.code.length > 150 ? 30 : 34);
    body += cb.svg;
    y += cb.h + 50;
  }
  if (scene.sub) {
    const sLines = wrap(scene.sub, 44, CW);
    body += textBlock(sLines, X, y + 44 * 0.85, 44, { fill: "#d1d5db", lh: 1.4, weight: 500 });
    y += sLines.length * 44 * 1.4;
  }
  const contentH = y - 560;
  const freeH = (scene.cta ? 1380 : H - 420) - 560;
  const voff = Math.max(0, Math.round((freeH - contentH) / 2) - 60);
  body = `<g transform="translate(0 ${voff})">${body}</g>`;
  if (scene.cta) {
    const cy = Math.max(y + voff + 60, 1380);
    body += `<rect x="${X}" y="${cy}" width="${CW}" height="120" rx="30" fill="url(#acc)"/>
      <text x="${W / 2}" y="${cy + 77}" font-family="Inter" font-size="40" font-weight="800" fill="#ffffff" text-anchor="middle">${esc(B.cta)}</text>`;
  }
  // progress bar (top), like story segments
  const segW = (CW - (total - 1) * 12) / total;
  let bar = "";
  for (let i = 0; i < total; i++) {
    const fillW = i < sceneIdx ? segW : i === sceneIdx ? segW * progress : 0;
    bar += `<rect x="${X + i * (segW + 12)}" y="200" width="${segW}" height="8" rx="4" fill="#ffffff" fill-opacity="0.18"/>
            <rect x="${X + i * (segW + 12)}" y="200" width="${fillW}" height="8" rx="4" fill="url(#acc)"/>`;
  }
  const head = `<circle cx="${X + 34}" cy="300" r="34" fill="url(#acc)"/>
    <text x="${X + 34}" y="312" font-family="Inter" font-size="30" font-weight="800" fill="#ffffff" text-anchor="middle">${esc((B.name || "D")[0])}</text>
    <text x="${X + 90}" y="294" font-family="Inter" font-size="30" font-weight="700" fill="${B.text}">${esc(B.handle)}</text>
    <text x="${X + 90}" y="330" font-family="Inter" font-size="24" fill="${B.muted}">${esc(B.tagline)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${background(W, H)}${bar}${head}
    <g transform="translate(0 ${dy.toFixed(1)})" opacity="${op.toFixed(3)}">${body}</g>
    <text x="${W / 2}" y="${H - 300}" font-family="Inter" font-size="30" font-weight="600" fill="${B.muted}" text-anchor="middle">Follow for daily React / RN tips</text></svg>`;
}

// ---------- STORY (1080x1920) ----------
// Instagram draws its own bars/profile at the top and the reply box at the bottom,
// so content stays inside y ≈ 280–1640.
export function storySVG(story) {
  const W = 1080, H = 1920, X = 90, CW = W - 180;
  let y = 0, body = "";
  if (story.kicker) {
    body += `<rect x="${X}" y="${y}" width="${measure(story.kicker, 28) + 52}" height="64" rx="32" fill="url(#acc)" opacity="0.18"/>
      <text x="${X + 26}" y="${y + 43}" font-family="Inter" font-size="28" font-weight="700" fill="${B.accent}" letter-spacing="3">${esc(story.kicker)}</text>`;
    y += 110;
  }
  const tSize = (story.title || "").length > 26 ? 76 : 88;
  const tLines = wrap(story.title || "", tSize, CW);
  body += textBlock(tLines, X, y + tSize * 0.85, tSize, { weight: 800, lh: 1.1 });
  y += tLines.length * tSize * 1.1 + 50;
  if (story.code) {
    const cb = codeBox(story.code, X, y, CW, 34);
    body += cb.svg;
    y += cb.h + 50;
  }
  if (story.sub) {
    const sLines = wrap(story.sub, 44, CW);
    body += textBlock(sLines, X, y + 44 * 0.85, 44, { fill: "#d1d5db", lh: 1.4, weight: 500 });
    y += sLines.length * 44 * 1.4;
  }
  const top = 300, bottom = 1380; // content area above the CTA
  const off = Math.max(top, Math.round(top + (bottom - top - y) / 2));
  const cta = story.cta || B.cta;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${background(W, H)}
    <g transform="translate(0 ${off})">${body}</g>
    <rect x="${X}" y="1440" width="${CW}" height="120" rx="30" fill="url(#acc)"/>
    <text x="${W / 2}" y="1517" font-family="Inter" font-size="40" font-weight="800" fill="#ffffff" text-anchor="middle">${esc(cta)}</text>
    <text x="${W / 2}" y="1620" font-family="Inter" font-size="32" font-weight="700" fill="${B.text}" text-anchor="middle">${esc(B.handle)}</text></svg>`;
}

export async function renderStory(story, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const f = path.join(outDir, `${story.id}_story.jpg`);
  await sharp(Buffer.from(storySVG(story))).jpeg({ quality: 92 }).toFile(f);
  return f;
}

// Teaser story for today's carousel: its cover slide framed in 9:16 with a "new post" nudge.
export async function renderTeaserStory(post, coverFile, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const W = 1080, H = 1920, cw = 820, ch = Math.round(cw * 1350 / 1080), cx = (W - cw) / 2, cy = 400;
  const frame = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${background(W, H)}
    <text x="${W / 2}" y="330" font-family="Inter" font-size="64" font-weight="800" fill="${B.text}" text-anchor="middle">Naya post aa gaya ★</text>
    <rect x="${cx - 6}" y="${cy - 6}" width="${cw + 12}" height="${ch + 12}" rx="28" fill="url(#acc)"/>
    <text x="${W / 2}" y="${cy + ch + 90}" font-family="Inter" font-size="40" font-weight="700" fill="${B.accent}" text-anchor="middle">Profile par poora padho ↑</text>
    <text x="${W / 2}" y="${cy + ch + 150}" font-family="Inter" font-size="32" font-weight="600" fill="${B.muted}" text-anchor="middle">${esc(B.handle)}</text></svg>`;
  const mask = Buffer.from(`<svg width="${cw}" height="${ch}"><rect width="${cw}" height="${ch}" rx="24" fill="#fff"/></svg>`);
  const cover = await sharp(coverFile).resize(cw, ch).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  const f = path.join(outDir, `${post.id}_teaser_story.jpg`);
  await sharp(Buffer.from(frame)).composite([{ input: cover, left: Math.round(cx), top: cy }]).jpeg({ quality: 92 }).toFile(f);
  return f;
}

// v2 carousel slide: bright, bold, matches the 3D reels
export function slideV2SVG(slide, idx, total, item = {}) {
  const W = 1080, H = 1350, X = 90, CW = W - 180, acc = slide.color || item.color || "#e11d48";
  const last = !!slide.cta;
  const bg = last ? acc : "#fff4dc", ink = last ? "#ffffff" : "#1d1d1d", sub = last ? "#ffffffdd" : "#3b3b3b";
  let y = 200, body = "";
  const kicker = slide.kicker || (last ? "AB AAPKI BAARI" : String(idx).padStart(2, "0"));
  body += `<rect x="${X}" y="${y - 58}" width="${measure(kicker, 30) + 60}" height="70" rx="35" fill="${last ? "#ffffff" : acc}"/>
    <text x="${X + 30}" y="${y - 12}" font-family="Inter" font-size="30" font-weight="800" fill="${last ? acc : "#fff"}" letter-spacing="2">${esc(kicker)}</text>`;
  const head = body; body = ""; y = 0;
  for (const l of wrap(slide.title || "", 88, CW)) { y += 96; body += `<text x="${X}" y="${y}" font-family="Inter" font-size="88" font-weight="900" fill="${ink}">${esc(l)}</text>`; }
  y += 40;
  y += 30;
  if (slide.code) {
    const cl = String(slide.code).split("\n"), ch = 60 + cl.length * 48;
    body += `<rect x="${X}" y="${y}" width="${CW}" height="${ch}" rx="28" fill="#0d1117"/>` +
      cl.map((l, i) => `<text x="${X + 36}" y="${y + 62 + i * 48}" font-family="JetBrains Mono, DejaVu Sans Mono, monospace" font-size="32" fill="#e6edf3" xml:space="preserve">${esc(l)}</text>`).join("");
    y += ch + 50;
  }
  if (slide.body) for (const para of String(slide.body).split("\n")) {
    const bullet = /^[•\-]/.test(para); const txt = para.replace(/^[•\-]\s*/, "");
    y += 66;
    wrap(txt, 50, CW - (bullet ? 64 : 0)).forEach((l, k) => {
      if (k) y += 64;
      if (bullet && k === 0) body += `<circle cx="${X + 18}" cy="${y - 17}" r="13" fill="${last ? "#ffd21f" : acc}"/>`;
      body += `<text x="${X + (bullet ? 60 : 0)}" y="${y}" font-family="Inter" font-size="50" font-weight="600" fill="${sub}">${esc(l)}</text>`;
    });
    y += 22;
  }
  if (slide.tip) {
    y += 40;
    const tl = wrap(slide.tip, 38, CW - 80), th = 50 + tl.length * 52;
    body += `<rect x="${X}" y="${y}" width="${CW}" height="${th}" rx="26" fill="#ffd21f" stroke="#1d1d1d" stroke-width="4"/>` +
      tl.map((l, i) => `<text x="${X + 40}" y="${y + 66 + i * 52}" font-family="Inter" font-size="38" font-weight="800" fill="#1d1d1d">${esc(l)}</text>`).join("");
    y += th + 30;
  }
  if (last && item.keyword) {
    y += 80;
    body += `<g transform="translate(${W / 2} ${y + 95})"><rect x="-400" y="-95" width="800" height="190" rx="48" fill="#ffd21f" stroke="#1d1d1d" stroke-width="6"/>
      <text x="0" y="-18" text-anchor="middle" font-family="Inter" font-size="46" font-weight="800" fill="#1d1d1d">Comment karo</text>
      <text x="0" y="60" text-anchor="middle" font-family="Inter" font-size="76" font-weight="900" fill="${acc}">"${esc(item.keyword)}"</text></g>`;
    y += 190;
  }
  const off = 230 + Math.max(0, (H - 160 - 230 - y) / 2);
  body = head + `<g transform="translate(0 ${Math.round(off)})">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${bg}"/>
  <circle cx="${W + 60}" cy="-40" r="330" fill="${last ? "#ffffff" : acc}" opacity="${last ? 0.12 : 0.1}"/>
  <circle cx="-80" cy="${H + 40}" r="260" fill="${last ? "#ffffff" : "#ffd21f"}" opacity="${last ? 0.1 : 0.35}"/>
  ${body}
  <line x1="${X}" y1="${H - 120}" x2="${W - X}" y2="${H - 120}" stroke="${ink}" stroke-opacity=".15" stroke-width="2"/>
  <text x="${X}" y="${H - 66}" font-family="Inter" font-size="30" font-weight="800" fill="${ink}">@govindbuildsapps</text>
  <text x="${W - X}" y="${H - 66}" text-anchor="end" font-family="Inter" font-size="28" font-weight="700" fill="${ink}" opacity=".7">${last ? "Save + Share karo" : `${idx + 1} / ${total}  ·  Swipe →`}</text>
</svg>`;
}

export async function renderPost(item, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const files = [];
  if (item.style === "v2") {
    for (let i = 0; i < item.slides.length; i++) {
      const f = path.join(outDir, `${item.id}_${String(i + 1).padStart(2, "0")}.jpg`);
      if (i === 0 && item.cover && process.env.STORY_REELS !== "off") {
        try {
          const { renderStoryStill } = await import("./story.js");
          await renderStoryStill({ id: `${item.id}_cover3d`, sign: item.cover.sign, scene: { type: "ask", top: 330, gap: 40, reply: "Swipe karo →", cap: "", ...item.cover } },
            outDir, { clip: { x: 0, y: 226, width: 1080, height: 1350 }, name: path.basename(f) });
          files.push(f); continue;
        } catch (e) { console.error("3D cover failed, using flat cover:", e.message); }
      }
      await sharp(Buffer.from(slideV2SVG(item.slides[i], i, item.slides.length, item))).jpeg({ quality: 92 }).toFile(f);
      files.push(f);
    }
    return files;
  }
  for (let i = 0; i < item.slides.length; i++) {
    const svg = slideSVG(item.slides[i], i, item.slides.length);
    const f = path.join(outDir, `${item.id}_${String(i + 1).padStart(2, "0")}.jpg`);
    await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toFile(f);
    files.push(f);
  }
  return files;
}

// Audio: Hindi voice per scene + original beat (tools/voice.py). Scene lengths follow the voice.
function buildAudio(item, outDir) {
  if (process.env.REEL_AUDIO === "off") return null;
  try {
    const j = path.join(outDir, `${item.id}_reel.json`);
    fs.writeFileSync(j, JSON.stringify(item));
    const out = execFileSync(process.env.PYTHON || "python3", [path.join(ROOT, "tools", "voice.py"), j, outDir],
      { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 20 }).toString().trim().split("\n").pop();
    fs.rmSync(j, { force: true });
    return JSON.parse(out); // { durs, audio, voice }
  } catch (e) {
    console.error("audio build failed, using silent track:", e.message);
    return null;
  }
}

export async function renderReel(item, outDir, { fps = 24 } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const audio = buildAudio(item, outDir);
  console.log(audio ? `reel audio: voice=${audio.voice} length=${audio.durs.reduce((a, b) => a + b, 0).toFixed(1)}s` : "reel audio: silent");
  if (audio) item = { ...item, scenes: item.scenes.map((sc, i) => ({ ...sc, dur: audio.durs[i] ?? sc.dur })) };
  const frameDir = path.join(outDir, `${item.id}_frames`);
  fs.rmSync(frameDir, { recursive: true, force: true });
  fs.mkdirSync(frameDir);
  let n = 0, t = 0;
  for (let s = 0; s < item.scenes.length; s++) {
    const sc = item.scenes[s];
    const frames = Math.round((sc.dur || 3) * fps);
    // Render unique frames only while animating (first ~0.4s), then reuse a static frame.
    let staticBuf = null;
    for (let f = 0; f < frames; f++) {
      const p = f / frames;
      const out = path.join(frameDir, `f${String(n).padStart(5, "0")}.png`);
      if (p < 0.36 || !staticBuf) {
        const svg = reelSVG(sc, p, s, item.scenes.length, t);
        const buf = await sharp(Buffer.from(svg)).png({ compressionLevel: 3 }).toBuffer();
        fs.writeFileSync(out, buf);
        if (p >= 0.36 || f === frames - 1) staticBuf = buf;
      } else fs.writeFileSync(out, staticBuf);
      n++; t += 1 / fps;
    }
  }
  const mp4 = path.join(outDir, `${item.id}.mp4`);
  // Instagram Reels API requires an audio stream: voice+beat when available, else silence.
  const audioIn = audio ? ["-i", audio.audio] : ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"];
  execFileSync("ffmpeg", [
    "-y", "-framerate", String(fps), "-i", path.join(frameDir, "f%05d.png"), ...audioIn,
    "-shortest", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
    "-r", String(fps), "-movflags", "+faststart",
    ...(audio ? ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"] : []),
    "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", mp4,
  ], { stdio: "pipe" });
  if (audio) fs.rmSync(audio.audio, { force: true });
  fs.rmSync(frameDir, { recursive: true, force: true });
  return mp4;
}

// CLI: node src/render.js post p01 | reel r01 | all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bank = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "bank.json"), "utf8"));
  const [, , kind, id] = process.argv;
  const out = path.join(ROOT, "out", "preview");
  (async () => {
    if (kind === "post") console.log(await renderPost(bank.posts.find((p) => p.id === id), out));
    else if (kind === "reel") console.log(await renderReel(bank.reels.find((r) => r.id === id), out));
    else if (kind === "all") {
      for (const p of bank.posts) await renderPost(p, out);
      for (const r of bank.reels) await renderReel(r, out);
      console.log("done");
    } else console.log("usage: node src/render.js post p01 | reel r01 | all");
  })();
}
