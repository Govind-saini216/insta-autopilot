// 3D story-reel engine. Renders one frame per call: window.__frame(seconds).
// Data comes from ?s=<story.json>&t=<timing.json> (written by src/story.js + tools/story_voice.py).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sharma as mkSharma, priya as mkPriya, dev as mkDev, doctor as mkDoctor, phoneMesh } from './characters.js';
import { createRobot } from './robot.js';
import { CLAMP, ease, back, pop, phoneBig, searchUI, chatUI, card, bigText } from './overlay_helpers.js';

const W = 1080, H = 1920, RS = 2 / 3;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(Math.round(W * RS), Math.round(H * RS), false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);

const hemi = new THREE.HemisphereLight('#fff3e0', '#7a5a3a', 0.7); scene.add(hemi);
const key = new THREE.DirectionalLight('#fff1dc', 2.4); key.position.set(3, 6, 5); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -1, near: 1, far: 20 }); key.shadow.bias = -0.0008;
scene.add(key);
const fill = new THREE.DirectionalLight('#cfe3ff', 0.6); fill.position.set(-4, 3, 3); scene.add(fill);
const rims = [[0, 3.2, -1.2, 18], [-2.2, 3.6, -1.6, 10], [2.2, 3.6, -1.6, 10]].map(([x, y, z, i]) => { const l = new THREE.PointLight('#ff3b4e', 0, 12); l.position.set(x, y, z); l.userData.i = i; scene.add(l); return l; });
function mood(kind) {
  const red = kind === 'red';
  rims.forEach((l) => (l.intensity = red ? l.userData.i : 0));
  key.intensity = red ? 0.9 : 2.4; hemi.intensity = red ? 0.25 : 0.7; fill.intensity = red ? 0.2 : 0.6;
  scene.environmentIntensity = red ? 0.15 : 0.45;
}

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
const add = (p, m, x, y, z, rx = 0, ry = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
const box = (w, h, d, c, r = 0.04, o) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), M(c, o));
function textTex(txt, w, h, bg, fg, size) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = size; do { g.font = `800 ${s}px B`; s -= 6; } while (g.measureText(txt).width > w * 0.9 && s > 30);
  g.fillText(txt, w / 2, h / 2 + s * 0.08);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signBoard(g, text, color) {
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
  sign.position.set(0, 3.85, -2.25); g.add(sign);
  add(g, box(3.55, 1.0, 0.06, '#7a4a24', 0.03), 0, 3.85, -2.3);
  g.userData.setSign = (txt) => { sign.material.map = textTex(txt, 1024, 256, color, '#fff3d6', 170); sign.material.needsUpdate = true; };
  g.userData.setSign(text);
}

// ---------- sets ----------
const sets = {};
sets.shop = (() => {
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 14), M('#b98450')), 0, 0, 0, -Math.PI / 2);
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 8), M('#f3d2a2')), 0, 4, -2.3);
  const cols = ['#f6a400', '#e8492a', '#3fb96a', '#f472b6', '#60a5fa', '#facc15', '#a78bfa'];
  for (let r = 0; r < 3; r++) {
    const y = 1.35 + r * 0.78; add(g, box(5.6, 0.08, 0.55, '#7a4a24', 0.02), 0, y, -2.0);
    for (let i = 0; i < 9; i++) {
      const x = -2.4 + i * 0.6;
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 20), new THREE.MeshPhysicalMaterial({ color: cols[(i + r * 3) % 7], roughness: 0.25, clearcoat: 0.6 })), x, y + 0.25, -2.0);
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 20), M('#6b3e1c')), x, y + 0.5, -2.0);
    }
  }
  signBoard(g, 'शर्मा स्वीट्स', '#d21f3c');
  add(g, box(4.4, 1.05, 0.95, '#a8622f', 0.06), 0, 0.525, 0.45); add(g, box(4.6, 0.1, 1.05, '#5e3518', 0.03), 0, 1.1, 0.45);
  for (const x of [-1.45, 0, 1.45]) add(g, box(1.2, 0.7, 0.05, '#8f5126', 0.03), x, 0.55, 0.93);
  for (const [tx, ci] of [[-1.5, 0], [1.4, 1]]) {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28), M('#d9d9d9', { metalness: 0.7, roughness: 0.3 })), tx, 1.17, 0.55);
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; add(g, new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), M(['#ffd66b', '#ffb4c8', '#fff2d6', '#c96b2c'][(ci + k) % 4])), tx + Math.cos(a) * 0.24, 1.24, 0.55 + Math.sin(a) * 0.24); }
  }
  for (const x of [-1.8, 0, 1.8]) add(g, new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffd38a', emissive: '#ffb24a', emissiveIntensity: 1.6 })), x, 4.45, -0.6);
  g.userData.behind = true; return g;
})();
sets.clinic = (() => {
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 14), M('#cfd8dc')), 0, 0, 0, -Math.PI / 2);
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 8), M('#e3f1f7')), 0, 4, -2.3);
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 1.2), M('#7cc0d8')), 0, 0.6, -2.28);
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), new THREE.MeshStandardMaterial({ map: textTex('E  F P  T O Z', 512, 740, '#ffffff', '#222', 90) }));
  chart.position.set(-1.6, 2.9, -2.25); g.add(chart);
  add(g, box(1.0, 1.9, 0.5, '#f4f4f4', 0.05), 1.9, 0.95, -1.95);
  for (let i = 0; i < 6; i++) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), M(['#60a5fa', '#f472b6', '#facc15', '#3fb96a'][i % 4], { roughness: 0.3 })), 1.6 + (i % 3) * 0.28, 1.55 + Math.floor(i / 3) * 0.45, -1.75);
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 32), M('#ffffff')); clock.rotation.x = Math.PI / 2; clock.position.set(1.75, 2.95, -2.25); g.add(clock);
  signBoard(g, 'क्लिनिक', '#0e7490');
  add(g, box(4.2, 0.9, 1.0, '#ffffff', 0.06), 0, 0.45, 0.45); add(g, box(4.3, 0.08, 1.1, '#9fb7c2', 0.03), 0, 0.94, 0.45);
  g.userData.behind = true; return g;
})();
sets.desk = (() => {
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 14), M('#3b3f4a')), 0, 0, 0, -Math.PI / 2);
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 8), M('#2a2f3b')), 0, 4, -2.3);
  for (let i = 0; i < 5; i++) add(g, box(0.08, 3.2, 0.06, '#ff4d6d', 0.02, { emissive: '#ff4d6d', emissiveIntensity: 0.6 }), -2.6 + i * 1.3, 2.6, -2.25);
  add(g, box(4.4, 0.08, 1.2, '#7a5236', 0.03), 0, 1.05, 0.45);
  for (const x of [-2, 2]) add(g, box(0.1, 1.0, 1.0, '#5c3d27', 0.02), x, 0.5, 0.45);
  add(g, box(4.3, 0.95, 0.06, '#6a4630', 0.02), 0, 0.52, 1.0);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.68), new THREE.MeshStandardMaterial({ color: '#0d1117', emissive: '#1d2a44', emissiveIntensity: 0.8 }));
  const lid = box(1.2, 0.76, 0.04, '#9aa1ad', 0.03); lid.position.set(0.9, 1.5, 0.55); lid.rotation.x = -0.25; lid.rotation.y = -0.5; g.add(lid);
  scr.position.set(0, 0, 0.025); lid.add(scr);
  for (let i = 0; i < 6; i++) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.3 + (i * 37 % 5) * 0.1, 0.035), new THREE.MeshBasicMaterial({ color: ['#7ff3ff', '#ff8fa3', '#ffd21f', '#a5f3a1'][i % 4] })); ln.position.set(-0.35 + ((i * 37 % 5) * 0.05), 0.24 - i * 0.09, 0.03); lid.add(ln); }
  add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.2, 16), M('#ffd21f')), -1.3, 1.19, 0.55);
  g.userData.behind = true; return g;
})();
sets.home = (() => {
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 14), M('#d9b98e')), 0, 0, 0, -Math.PI / 2);
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(14, 8), M('#b9dcf0')), 0, 4, -2.3);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.6), new THREE.MeshStandardMaterial({ color: '#9fd8ff', emissive: '#9fd8ff', emissiveIntensity: 0.7 })); win.position.set(-1.4, 2.9, -2.28); g.add(win);
  add(g, box(3.4, 0.55, 1.0, '#2f9c86', 0.12), 0.6, 0.45, -1.6); add(g, box(3.4, 0.9, 0.3, '#2a8a77', 0.12), 0.6, 0.95, -2.05);
  add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 16), M('#d35b3a')), 2.0, 0.2, -0.2);
  for (let k = 0; k < 6; k++) add(g, new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), M('#3f9a4a')), 2.0 + Math.cos(k) * 0.15, 0.55 + (k % 3) * 0.18, -0.2 + Math.sin(k) * 0.12);
  return g;
})();
sets.studio = (() => {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#1b2547', roughness: 0.9, side: THREE.BackSide });
  const cyc = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 12, 48, 1, true, Math.PI * 0.5, Math.PI), mat); cyc.position.set(0, 5, 1); cyc.receiveShadow = true; g.add(cyc);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.MeshStandardMaterial({ color: '#1b2547', roughness: 0.85 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  g.userData.mats = [mat, floor.material]; return g;
})();
Object.values(sets).forEach((s) => { s.visible = false; scene.add(s); });

// ---------- actors ----------
const actors = { sharma: mkSharma(), priya: mkPriya(), dev: mkDev(), doctor: mkDoctor() };
Object.values(actors).forEach((a) => { scene.add(a.group); a.phone = phoneMesh('#36d27a'); a.arms.R.hand.add(a.phone); a.phone.position.set(0, -0.05, 0.12); a.phone.rotation.set(-0.4, 0, 0); });
const robo = createRobot(scene); robo.root.scale.setScalar(0.34); robo.root.userData.jumpAmp = 0.25;
const cloud = new THREE.Group();
for (const [x, y, r] of [[-0.35, 0, 0.32], [0.05, 0.12, 0.42], [0.42, 0, 0.3], [0, -0.1, 0.35]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), M('#8a94a6', { roughness: 0.9 })); s.position.set(x, y, 0); cloud.add(s); }
const drops = []; for (let i = 0; i < 7; i++) { const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.12, 4, 8), M('#4aa3ff', { emissive: '#1d5aa8' })); cloud.add(d); drops.push(d); }
scene.add(cloud);

function stage(name, color) { for (const [k, s] of Object.entries(sets)) s.visible = k === name; if (name === 'studio') sets.studio.userData.mats.forEach((m) => m.color.set(color || '#1b2547')); }
function hideAll() { Object.values(actors).forEach((a) => { a.group.visible = false; a.phone.visible = false; }); robo.root.visible = false; cloud.visible = false; }
function cam(px, py, pz, tx, ty, tz) { camera.position.set(px, py, pz); camera.fov = 30; camera.updateProjectionMatrix(); camera.lookAt(tx, ty, tz); }
const blinkAt = (t, seed) => { const p = (t + seed) % 3.7; return p < 0.12 ? Math.sin(p / 0.12 * Math.PI) : 0; };
function show(who, x, z, ry = 0) { const a = actors[who] || actors.sharma; a.group.visible = true; a.group.position.set(x, 0, z); a.group.rotation.y = ry; return a; }
const talkArms = (t, m) => ({ armL: { z: -0.15 }, armR: { z: 0.2 + (m > 0.2 ? Math.sin(t * 5) * 0.12 : 0), x: -0.35, ex: -0.6 } });
function roboAt(x, y, z, t, st) { robo.root.visible = true; robo.root.position.set(x, 0, z); robo.root.userData.baseY = y; robo.update(t, { lx: 0, ly: 0, blink: 0, happy: 0, jump: 0, cover: 0, ...st }); }
function setStage(sc) {
  const set = sc.set || 'shop'; stage(set, sc.bg);
  if (sets[set].userData.setSign) sets[set].userData.setSign(sc.sign || STORY.sign || (set === 'clinic' ? 'क्लिनिक' : 'शर्मा स्वीट्स'));
  return set;
}
const ICON = {
  pin: `<path d="M0 34 q-40 -46 0 -84 q40 38 0 84z" fill="#e8492a" stroke="#2a1a12" stroke-width="5"/><circle cy="-14" r="12" fill="#fff"/>`,
  web: `<rect x="-46" y="-40" width="92" height="76" rx="12" fill="#60a5fa" stroke="#2a1a12" stroke-width="5"/><rect x="-46" y="-40" width="92" height="18" fill="#2a1a12"/>`,
  chat: `<circle r="44" fill="#25d366" stroke="#2a1a12" stroke-width="5"/><path d="M-18 -2 q18 26 36 0" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`,
  code: `<rect x="-46" y="-40" width="92" height="80" rx="12" fill="#1f2937" stroke="#2a1a12" stroke-width="5"/><text x="0" y="14" text-anchor="middle" font-family="B" font-weight="800" font-size="40" fill="#7ff3ff">&lt;/&gt;</text>`,
  bolt: `<path d="M8 -46 L-28 8 H0 L-8 46 L28 -8 H0z" fill="#ffd21f" stroke="#2a1a12" stroke-width="5"/>`,
  lock: `<rect x="-34" y="-8" width="68" height="52" rx="10" fill="#a78bfa" stroke="#2a1a12" stroke-width="5"/><path d="M-20 -8 v-14 a20 20 0 0 1 40 0 v14" fill="none" stroke="#2a1a12" stroke-width="7"/>`,
  star: `<path d="M0 -44 L12 -12 L46 -12 L18 8 L28 42 L0 22 L-28 42 L-18 8 L-46 -12 L-12 -12z" fill="#ffd21f" stroke="#2a1a12" stroke-width="5"/>`,
  clock: `<circle r="42" fill="#fff" stroke="#2a1a12" stroke-width="5"/><path d="M0 -26 V0 L18 12" stroke="#2a1a12" stroke-width="7" fill="none" stroke-linecap="round"/>`,
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function codeCard(x, y, a, title, code, good) {
  const lines = String(code || '').split('\n').slice(0, 7); const h = 110 + lines.length * 56;
  const kw = /\b(const|let|function|return|import|from|export|await|async|if|else|new|useEffect|useState|useMemo|useQuery)\b/g;
  const body = lines.map((l, i) => `<text x="-400" y="${-h / 2 + 130 + i * 56}" font-family="monospace" font-weight="700" font-size="34" fill="#e6edf3" xml:space="preserve">${esc(l).replace(kw, '<tspan fill="#ff8fa3">$1</tspan>')}</text>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${a})"><rect x="-440" y="${-h / 2}" width="880" height="${h}" rx="30" fill="#0d1117" stroke="${good ? '#22c55e' : '#e11d48'}" stroke-width="8"/>
    <circle cx="-395" cy="${-h / 2 + 40}" r="10" fill="#ff5f57"/><circle cx="-362" cy="${-h / 2 + 40}" r="10" fill="#febc2e"/><circle cx="-329" cy="${-h / 2 + 40}" r="10" fill="#28c840"/>
    <text x="400" y="${-h / 2 + 52}" text-anchor="end" font-family="B" font-weight="800" font-size="40" fill="${good ? '#22c55e' : '#ff5c7a'}">${good ? '✓' : '✗'} ${esc(title || '')}</text>${body}</g>`;
}

// ---------- scene types ----------
const TYPES = {
  talk(sc, t, m) {
    const set = setStage(sc); mood(sc.mood === 'red' && t < 1.6 ? 'red' : 'warm');
    const behind = sets[set]?.userData.behind; const who = sc.who || 'sharma';
    if (who === 'robo') { roboAt(0, 1.6, 0, t, { blink: blinkAt(t, 0.3), happy: sc.expr === 'happy' ? 1 : 0 }); cam(0, 1.7, 6.6 - ease(t / 3) * 0.4, 0, 1.8, 0); }
    else {
      const a = show(who, 0, behind ? -0.55 : 0);
      a.pose({ mouth: m, blink: blinkAt(t, 0.4), expr: sc.expr || 'neutral', tilt: Math.sin(t * 1.4) * 0.04, ...talkArms(t, m) });
      behind ? cam(0, 1.85, 7.6 - ease(t / 3.5) * 0.8, 0, 1.45, -0.5) : cam(0, 1.7, 7.0 - ease(t / 3.5) * 0.6, 0, 1.6, 0);
    }
    let o = ''; if (sc.big) o += bigText(esc(sc.big), 540, 1340, pop(t, 0.9), sc.bigColor || '#e11d48', sc.big.length > 8 ? 120 : 150, -6);
    if (sc.mood === 'empty' || sc.flies) for (let i = 0; i < 3; i++) { const q = t * 3 + i * 2.1; o += `<g transform="translate(${540 + Math.cos(q) * 300 + i * 30} ${640 + Math.sin(q * 1.3) * 110})"><circle r="9" fill="#111"/><ellipse cx="-8" cy="-9" rx="9" ry="5" fill="#fff9"/><ellipse cx="8" cy="-9" rx="9" ry="5" fill="#fff9"/></g>`; }
    return o;
  },
  search(sc, t) {
    stage('home'); mood('warm'); const a = show(sc.who || 'priya', -0.35, 0.2, 0.25); a.phone.visible = true; a.phone.children[1].material.color.set('#8fd3ff');
    a.pose({ mouth: 0, blink: blinkAt(t, 1.1), expr: 'neutral', look: 0.6, nod: 0.18, turn: 0.15, armR: { z: 0.1, x: -1.15, ex: -1.3 }, armL: { z: -0.12 } });
    cam(0.7, 1.9, 7.0 - t * 0.15, 0.2, 1.65, 0);
    return phoneBig(searchUI(t, false, 0, sc.query), t, 790, 700, 0.42);
  },
  results(sc, t) {
    stage('home'); mood('warm'); const a = show(sc.who || 'priya', -0.35, 0.2, 0.25); a.pose({ blink: 0, armR: { z: 0.1, x: -1.15, ex: -1.3 } });
    cam(0.7, 1.9, 6.8, 0.2, 1.65, 0);
    return `<rect width="1080" height="1920" fill="#0d1424" opacity=".82"/>` + phoneBig(searchUI(t + 1.2, true, sc.missing ? 1.6 : 0, sc.query, sc.results, sc.missing), t, 540, 860, 1.08);
  },
  notify(sc, t, m) {
    const set = setStage(sc); mood('warm'); const behind = sets[set]?.userData.behind;
    const a = show(sc.who || 'sharma', 0, behind ? -0.55 : 0);
    a.pose({ mouth: m, blink: blinkAt(t, 2.2), expr: sc.expr || 'worried', look: -0.3, nod: 0.12, tilt: -0.06, armL: { z: -0.1 }, armR: { z: 0.1 } });
    behind ? cam(0, 1.95, 7.0, 0, 1.75, -0.5) : cam(0, 1.8, 6.8, 0, 1.75, 0);
    if (sc.cloud !== false) {
      cloud.visible = true; cloud.position.set(0, (behind ? 3.25 : 3.05) + Math.sin(t * 2) * 0.03, behind ? -0.55 : 0); cloud.scale.setScalar(back(t / 0.5) * 0.8);
      drops.forEach((d, i) => { const p = (t * 1.6 + i * 0.37) % 1; d.position.set(-0.45 + i * 0.15, -0.35 - p * 0.8, 0.05); d.visible = cloud.scale.x > 0.5; });
    }
    const col = sc.color || '#25d366';
    return `<g transform="translate(540 330) scale(${pop(t, 0.5)})"><rect x="-320" y="-90" width="640" height="180" rx="36" fill="${col}" stroke="#0b0b0b" stroke-width="6"/>
      <text x="0" y="-10" text-anchor="middle" font-family="B" font-weight="800" font-size="54" fill="#fff">${esc(sc.title || '')}</text>
      <text x="0" y="50" text-anchor="middle" font-family="B" font-weight="700" font-size="36" fill="#ffffffd0">${esc(sc.sub || '')}</text></g>`;
  },
  cards(sc, t, m, sp) {
    stage('studio', sc.bg || '#1b2547'); mood('warm');
    roboAt(0, 0.9, 0, t, { lx: -0.35 + Math.sin(t) * 0.1, blink: blinkAt(t, 0.7) });
    cam(0, 1.6, 7.2, 0, 1.75, 0);
    const cs = (sc.cards || []).slice(0, 3); const seg = (sp[1] - sp[0]) / (cs.length + 1);
    return bigText(esc(sc.title || 'FIX'), 540, 260, pop(t, 0.1), '#ffd21f', (sc.title || 'FIX').length > 6 ? 120 : 190, 0)
      + cs.map((c, i) => card(540, 470 + i * 220, pop(t, sp[0] + seg * (i + 0.9)), i + 1, esc(c.t), c.color || ['#e8492a', '#3b82f6', '#16a34a'][i], `<g transform="translate(330 0) scale(.8)">${ICON[c.icon] || ICON.star}</g>`)).join('');
  },
  chat(sc, t, m) {
    const set = setStage(sc); mood('warm'); const behind = sets[set]?.userData.behind;
    const a = show(sc.who || 'sharma', -0.7, behind ? -0.55 : 0, 0.2); a.phone.visible = true;
    a.pose({ mouth: m, blink: blinkAt(t, 1.7), expr: 'happy', look: 0.4, tilt: Math.sin(t * 3) * 0.05, armR: { z: 0.15, x: -1.2, ex: -1.25 }, armL: { z: -0.9 + Math.sin(t * 8) * 0.15, ex: -0.6 } });
    behind ? cam(-0.2, 1.9, 7.2, -0.45, 1.6, -0.5) : cam(-0.2, 1.8, 7.0, -0.45, 1.6, 0);
    let coins = ''; if (sc.coins !== false) for (let i = 0; i < 8; i++) { const p = (t * 0.9 + i * 0.13) % 1; coins += `<circle cx="${100 + i * 125}" cy="${180 + p * 900}" r="22" fill="#ffd21f" stroke="#7a5a00" stroke-width="5" opacity="${1 - p}"/>`; }
    return coins + phoneBig(chatUI(t, (sc.msgs || []).slice(0, 4), 0.3, 0.55, sc.header, sc.label), t, 800, 760, 0.55);
  },
  code(sc, t, m, sp) {
    stage('desk'); mood('warm'); const a = show(sc.who || 'dev', -0.55, -0.55, 0.25);
    a.pose({ mouth: m, blink: blinkAt(t, 0.9), expr: sc.expr || 'neutral', tilt: Math.sin(t * 1.2) * 0.03, ...talkArms(t, m) });
    cam(0, 1.9, 7.4, -0.2, 1.75, -0.4);
    let o = '';
    if (sc.bad && sc.good) {
      const mid = sp[0] + (sp[1] - sp[0]) * 0.45;
      o += codeCard(540, 420, pop(t, 0.2) * (t < mid ? 1 : 0.0001), sc.badTitle || 'Galat', sc.bad, false);
      o += codeCard(540, 420, pop(t, mid), sc.goodTitle || 'Sahi', sc.good, true);
    } else o += codeCard(540, 420, pop(t, 0.2), sc.title || '', sc.good || sc.bad || sc.code, !sc.bad);
    return o;
  },
  ask(sc, t, m) {   // Instagram story: question card + character, viewers reply by DM
    const set = setStage(sc); mood('warm'); const behind = sets[set]?.userData.behind;
    if ((sc.who || 'robo') === 'robo') { stage('studio', sc.bg || '#1b2547'); roboAt(0, 1.45, 0, t, { happy: 1, blink: blinkAt(t, 0.5) }); cam(0, 1.6, 7.0, 0, 1.55, 0); }
    else { const a = show(sc.who, 0, behind ? -0.55 : 0); a.pose({ mouth: 0, blink: 0, expr: sc.expr || 'happy', tilt: 0.05, armL: { z: -0.15 }, armR: { z: 0.5, x: -0.4, ex: -1.6 } }); behind ? cam(0, 1.6, 8.2, 0, 1.75, -0.5) : cam(0, 1.6, 8.0, 0, 1.75, 0); }
    const lines = String(sc.q || '').split('\n').slice(0, 3); const h = 150 + lines.length * 92, top = sc.top ?? 150;
    return `<g transform="translate(540 ${top + h / 2}) scale(${pop(t, 0.2)})"><rect x="-470" y="${-h / 2}" width="940" height="${h}" rx="44" fill="#fff" stroke="#2a1a12" stroke-width="8"/>
      <rect x="-200" y="${-h / 2 - 34}" width="400" height="68" rx="34" fill="${sc.color || '#e11d48'}" stroke="#2a1a12" stroke-width="5"/>
      <text x="0" y="${-h / 2 + 14}" text-anchor="middle" font-family="B" font-weight="800" font-size="40" fill="#fff">${esc(sc.label || 'SAWAAL')}</text>
      ${lines.map((l, i) => `<text x="0" y="${-h / 2 + 125 + i * 92}" text-anchor="middle" font-family="B" font-weight="800" font-size="${l.length > 20 ? 62 : 74}" fill="#1d1d1d">${esc(l)}</text>`).join('')}</g>
      <g transform="translate(540 ${top + (sc.gap ?? 100) + h}) scale(${pop(t, 0.6)})"><rect x="-300" y="-46" width="600" height="92" rx="46" fill="#ffd21f" stroke="#2a1a12" stroke-width="5"/><text x="0" y="16" text-anchor="middle" font-family="B" font-weight="800" font-size="46" fill="#2a1a12">${esc(sc.reply || 'Reply karo')}</text></g>`;
  },
  cta(sc, t, m) {
    stage('studio', sc.bg || '#f3b11c'); mood('warm');
    const a = show(sc.who || 'sharma', -0.65, 0, 0.25);
    a.pose({ mouth: 0, blink: blinkAt(t, 0.2), expr: 'happy', armR: { z: 0.5, x: -0.4, ex: -1.6 }, armL: { z: -0.15 } });
    roboAt(0.75, 1.85, 0.1, t, { lx: -0.2, happy: 1, jump: t < 2.4 ? (t % 1.2) / 1.2 : 0 });
    cam(0, 1.6, 7.8, 0, 1.75, 0);
    const ty = Math.sin(t * 6) * 6, kw = esc(sc.keyword || STORY.keyword || 'APP');
    return `<g transform="translate(540 ${300 + ty}) scale(${pop(t, 0.2)})"><rect x="-430" y="-120" width="860" height="240" rx="50" fill="#e11d48" stroke="#2a1a12" stroke-width="8"/>
      <text x="0" y="-20" text-anchor="middle" font-family="B" font-weight="800" font-size="62" fill="#fff">${esc(sc.line1 || 'Comment karo')}</text>
      <text x="0" y="78" text-anchor="middle" font-family="B" font-weight="800" font-size="${kw.length > 8 ? 80 : 104}" fill="#ffd21f" stroke="#2a1a12" stroke-width="6" paint-order="stroke">"${kw}"</text></g>
      <g transform="translate(540 560) scale(${pop(t, 0.7)})"><rect x="-320" y="-50" width="640" height="84" rx="42" fill="#fff" stroke="#2a1a12" stroke-width="5"/><text x="0" y="8" text-anchor="middle" font-family="B" font-weight="800" font-size="44" fill="#2a1a12">${esc(sc.sub || 'Free demo DM karunga')}</text></g>`;
  },
};

// ---------- driver ----------
let T = null, STORY = null;
function setCaption(i, t, span) {
  const el = document.getElementById('cap'); const raw = STORY.scenes[i].cap || '';
  if (el.dataset.i != i) { el.dataset.i = i; el.innerHTML = raw.split(/(\*[^*]+\*)/).filter(Boolean).flatMap((p) => { const hl = p.startsWith('*'); return p.replace(/\*/g, '').trim().split(/\s+/).map((w) => `<span class="${hl ? 'hl' : ''}">${esc(w)}</span>`); }).join(' '); }
  const words = [...el.children]; const total = words.reduce((a, w) => a + w.textContent.length + 1, 0) || 1; let acc = 0;
  const p = CLAMP((t - span[0] + 0.15) / Math.max(0.5, (span[1] - span[0]) * 0.85));
  words.forEach((w) => { acc += w.textContent.length + 1; w.classList.toggle('on', acc / total <= p + 0.02); });
}
window.__frame = (t) => {
  const D = T.durs; let i = 0, s0 = 0; while (i < D.length - 1 && t >= s0 + D[i]) { s0 += D[i]; i++; }
  const lt = t - s0, sc = STORY.scenes[i];
  const sp = [T.spans[i][0] - s0, T.spans[i][1] - s0];
  const speaking = lt >= sp[0] - 0.05 && lt <= sp[1] + 0.05;
  const m = speaking ? (T.env[Math.min(T.env.length - 1, Math.round(t * T.fps))] || 0) : 0;
  hideAll();
  const fn = TYPES[sc.type] || TYPES.talk;
  const speakerIsRobo = sc.speaker === 'robo' || (sc.type === 'cards' && sc.speaker !== 'none') || sc.type === 'cta';
  const ovl = fn(sc, lt, speakerIsRobo || sc.speaker === 'none' ? 0 : m, sp);
  let hook = '';   // scene-1 hook banner, on screen from the very first frame (watch-time)
  if (i === 0 && STORY.hook) {
    const hl = String(STORY.hook).split('\n').slice(0, 2), wob = Math.sin(lt * 7) * 1.5;
    hook = `<g transform="translate(540 ${sc.type === 'talk' ? 250 : 1250}) rotate(${wob - 2})">` + hl.map((l, k) => `<text x="0" y="${k * 124}" text-anchor="middle" font-family="B" font-weight="800" font-size="${l.length > 16 ? 96 : 122}" fill="#ffd21f" stroke="#111" stroke-width="16" paint-order="stroke">${esc(l)}</text>`).join('') + '</g>';
  }
  if (speakerIsRobo && robo.root.visible) robo.head.scale.y = 1 + m * 0.04;
  renderer.render(scene, camera);
  document.getElementById('ov').innerHTML = ovl + hook;
  setCaption(i, lt, sp);
  document.getElementById('flash').style.opacity = (i > 0 && lt < 0.08) ? 0.6 : (i > 0 && lt < 0.14 ? 0.25 : 0);
};
const q = new URLSearchParams(location.search);
Promise.all([fetch(q.get('t') || 'timing.json').then((r) => r.json()), fetch(q.get('s') || 'story.json').then((r) => r.json()),
  document.fonts.load('800 60px B', 'शर्मा'), document.fonts.load('800 60px B', 'Sharma'), document.fonts.load('700 40px B', 'Sharma')])
  .then(([tm, st]) => { T = tm; STORY = st; window.__total = tm.total; window.__fps = tm.fps; window.__frame(0.5); window.__ready = true; });
