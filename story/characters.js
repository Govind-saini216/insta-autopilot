// Stylized 3D characters (original designs) built from three.js primitives.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, sheen: 0.25, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25), ...o });
const skinMat = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.48, sheen: 0.5, sheenColor: new THREE.Color('#ffb4a0'), clearcoat: 0.08 });
const S = (r, m, ws = 32, hs = 24) => new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), m);
const C = (r, len, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 20), m);
const shadow = (o) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

function limb(r1, l1, r2, l2, m, handMat) {
  // shoulder pivot -> upper (down -y) -> elbow pivot -> lower -> hand
  const shoulder = new THREE.Group();
  const upper = C(r1, l1, m); upper.position.y = -l1 / 2 - r1 * 0.3; shoulder.add(upper);
  const elbow = new THREE.Group(); elbow.position.y = -l1 - r1 * 0.5; shoulder.add(elbow);
  const lower = C(r2, l2, m); lower.position.y = -l2 / 2 - r2 * 0.2; elbow.add(lower);
  const hand = S(r2 * 1.25, handMat); hand.scale.set(1, 1.1, 0.85); hand.position.y = -l2 - r2 * 0.9; elbow.add(hand);
  return { shoulder, elbow, hand };
}

export function makeHuman(o) {
  const g = new THREE.Group();
  const skin = skinMat(o.skin);
  const shirt = mat(o.shirt), pants = mat(o.pants), shoes = mat(o.shoes || '#3b2414', { roughness: 0.4 });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#0c0806', roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.5 });

  // legs + shoes
  for (const sx of [-1, 1]) {
    const leg = C(0.11, 0.52, pants); leg.position.set(sx * 0.14, 0.4, 0); g.add(leg);
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.12, 0.32, 4, 0.05), shoes); shoe.position.set(sx * 0.14, 0.06, 0.05); g.add(shoe);
  }
  // torso (kurta / top)
  const torso = C(0.34, o.long ? 0.62 : 0.46, shirt); torso.position.y = o.long ? 1.0 : 1.06; torso.scale.set(1, 1, 0.72); g.add(torso);
  if (o.vest) { const v = C(0.355, 0.4, mat(o.vest)); v.position.set(0, 1.12, 0.02); v.scale.set(0.82, 1, 0.74); g.add(v); }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.18, 20), skin); neck.position.y = 1.5; g.add(neck);

  // arms
  const arms = {};
  for (const [k, sx] of [['L', -1], ['R', 1]]) {
    const a = limb(0.095, 0.3, 0.085, 0.27, shirt, skin);
    a.shoulder.position.set(sx * 0.38, 1.4, 0); g.add(a.shoulder); arms[k] = a;
  }

  // head
  const head = new THREE.Group(); head.position.y = 1.86; g.add(head);
  const skull = S(0.4, skin, 48, 36); skull.scale.set(1, 1.04, 0.95); head.add(skull);
  for (const sx of [-1, 1]) { const ear = S(0.085, skin); ear.scale.set(0.6, 1, 0.8); ear.position.set(sx * 0.39, -0.02, 0); head.add(ear); }
  const nose = S(0.07, skin); nose.scale.set(1, 0.9, 1); nose.position.set(0, -0.07, 0.38); head.add(nose);
  const cheekM = new THREE.MeshStandardMaterial({ color: '#ff7f7f', transparent: true, opacity: 0.28 });
  for (const sx of [-1, 1]) { const ch = S(0.07, cheekM); ch.scale.set(1, 0.7, 0.3); ch.position.set(sx * 0.22, -0.1, 0.31); head.add(ch); }

  const eyes = [];
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 });
  const iris = new THREE.MeshStandardMaterial({ color: o.iris || '#4a2c17', roughness: 0.3 });
  const pupil = new THREE.MeshStandardMaterial({ color: '#0b0705', roughness: 0.1 });
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(sx * 0.14, 0.06, 0.3); head.add(e);
    const w = S(0.1, white); w.scale.set(0.95, 1.1, 0.75); e.add(w);
    const ir = S(0.058, iris); ir.position.z = 0.055; ir.scale.z = 0.5; e.add(ir);
    const pu = S(0.032, pupil); pu.position.z = 0.075; pu.scale.z = 0.5; e.add(pu);
    const hl = S(0.014, white); hl.position.set(0.02, 0.025, 0.09); e.add(hl);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.106, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), skin);
    lid.rotation.x = -0.25; lid.scale.set(0.97, 1.12, 0.8); e.add(lid);
    const brow = C(0.022, 0.11, dark); brow.rotation.z = Math.PI / 2; brow.position.set(sx * 0.14, 0.2, 0.33); head.add(brow);
    eyes.push({ e, lid, ir, pu, brow, sx });
  }
  // mouth
  const mouth = new THREE.Group(); mouth.position.set(0, -0.2, 0.34); head.add(mouth);
  const inner = S(0.07, new THREE.MeshStandardMaterial({ color: '#4a0f12', roughness: 0.6 })); inner.scale.set(1.15, 0.25, 0.4); mouth.add(inner);
  const tongue = S(0.04, new THREE.MeshStandardMaterial({ color: '#d9505e' })); tongue.position.set(0, -0.012, 0.01); tongue.scale.set(1.2, 0.4, 0.5); mouth.add(tongue);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 10, 32), skinMat('#b8644f')); lip.scale.set(1.1, 0.25, 0.6); mouth.add(lip);

  if (o.hair) o.hair(head, dark, skin);
  if (o.extra) o.extra(head, g);

  shadow(g);
  const st = { mouth: 0, blink: 0, look: 0, expr: 'neutral', t: 0 };
  function pose(p = {}) {
    Object.assign(st, p);
    const m = THREE.MathUtils.clamp(st.mouth, 0, 1);
    inner.scale.y = 0.18 + m * 0.75; lip.scale.y = 0.25 + m * 0.7; tongue.visible = m > 0.15;
    const smile = st.expr === 'happy' ? 1 : st.expr === 'worried' ? -1 : 0;
    mouth.rotation.z = 0; mouth.scale.x = 1 + smile * 0.25 + m * 0.1;
    mouth.position.y = -0.2 + smile * 0.012;
    const browY = { neutral: 0, worried: 0.015, happy: 0.02, shock: 0.04, angry: -0.02 }[st.expr] || 0;
    const browR = { neutral: 0, worried: 0.35, happy: -0.1, shock: 0, angry: -0.4 }[st.expr] || 0;
    for (const e of eyes) {
      e.lid.rotation.x = -0.95 + st.blink * 2.4 + (st.expr === 'worried' ? 0.35 : 0) + (st.expr === 'happy' ? 0.25 : 0);
      e.ir.position.x = e.pu.position.x = st.look * 0.025;
      e.brow.position.y = 0.2 + browY; e.brow.rotation.z = Math.PI / 2 + browR * e.sx;
    }
    const arm = (a, s) => {
      a.shoulder.rotation.z = (s.z || 0); a.shoulder.rotation.x = (s.x || 0); a.elbow.rotation.x = (s.ex || 0); a.elbow.rotation.z = (s.ez || 0);
    };
    if (p.armL) arm(arms.L, p.armL); if (p.armR) arm(arms.R, p.armR);
    head.rotation.z = st.tilt || 0; head.rotation.y = st.turn || 0; head.rotation.x = st.nod || 0;
  }
  pose({ armL: { z: -0.12 }, armR: { z: 0.12 } });
  return { group: g, head, arms, pose };
}

export function sharma() {
  return makeHuman({
    skin: '#d7925e', shirt: '#9e1f35', pants: '#efe6d6', vest: '#e2b33c', long: true, iris: '#3b2413',
    hair(head, dark) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.415, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.36), dark);
      cap.position.y = 0.03; cap.rotation.x = -0.38; head.add(cap);
      for (const sx of [-1, 1]) {
        const side = S(0.12, dark); side.scale.set(0.5, 1, 0.9); side.position.set(sx * 0.36, 0.08, -0.05); head.add(side);
        const mus = C(0.04, 0.14, dark); mus.rotation.z = Math.PI / 2 + sx * 0.35; mus.position.set(sx * 0.085, -0.135, 0.37); head.add(mus);
      }
      const tilak = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.09, 0.02, 2, 0.01), new THREE.MeshStandardMaterial({ color: '#e8492a', emissive: '#5a1000' }));
      tilak.position.set(0, 0.25, 0.375); head.add(tilak);
    },
  });
}

export function priya() {
  return makeHuman({
    skin: '#c98b5e', shirt: '#1d9e95', pants: '#2b4a8b', shoes: '#f4f4f4', iris: '#2d1a0e',
    hair(head, dark) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.425, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), dark);
      cap.rotation.x = -0.28; cap.position.set(0, 0.01, -0.02); head.add(cap);
      const back = S(0.4, dark); back.scale.set(1.02, 0.95, 0.7); back.position.set(0, -0.06, -0.12); head.add(back);
      const bang = S(0.3, dark); bang.scale.set(1.25, 0.42, 0.75); bang.position.set(0.05, 0.3, 0.14); bang.rotation.z = -0.25; head.add(bang);
      for (const sx of [-1, 1]) { const lock = C(0.1, 0.55, dark); lock.position.set(sx * 0.37, -0.2, -0.02); lock.rotation.z = sx * 0.08; head.add(lock); }
      const tail = C(0.11, 0.42, dark); tail.position.set(0, -0.38, -0.33); tail.rotation.x = 0.35; head.add(tail);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 20), new THREE.MeshStandardMaterial({ color: '#ffd21f' }));
      tie.position.set(0, -0.12, -0.38); tie.rotation.x = 1.2; head.add(tie);
      for (const sx of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 20), new THREE.MeshStandardMaterial({ color: '#ffd21f', metalness: 0.8, roughness: 0.2 })); ring.position.set(sx * 0.4, -0.12, 0.02); ring.rotation.y = Math.PI / 2; head.add(ring); }
    },
  });
}

export function phoneMesh(screenColor = '#7fd0ff') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.3, 0.02, 4, 0.02), new THREE.MeshStandardMaterial({ color: '#15171d', roughness: 0.3 }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.135, 0.27), new THREE.MeshStandardMaterial({ color: screenColor, emissive: screenColor, emissiveIntensity: 0.6 }));
  scr.position.z = 0.0105; g.add(body, scr); return g;
}

export function dev() {           // Govind-style developer: hoodie + glasses
  return makeHuman({
    skin: '#c88a5c', shirt: '#26334f', pants: '#3a3f4a', shoes: '#f2f2f2', iris: '#2d1a0e',
    hair(head, dark) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.45), dark);
      cap.rotation.x = -0.2; cap.position.y = 0.03; head.add(cap);
      const quiff = S(0.2, dark); quiff.scale.set(1.6, 0.55, 0.9); quiff.position.set(0.04, 0.36, 0.18); head.add(quiff);
      const frame = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.3 });
      for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 10, 32), frame); r.position.set(sx * 0.14, 0.06, 0.37); head.add(r); }
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 8), frame); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.07, 0.39); head.add(bridge);
    },
    extra(head, g) {
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 12, 32), new THREE.MeshPhysicalMaterial({ color: '#1e2a44', roughness: 0.7 }));
      hood.rotation.x = Math.PI / 2; hood.position.set(0, 1.5, -0.05); g.add(hood);
    },
  });
}

export function doctor() {        // clinic doctor: white coat
  return makeHuman({
    skin: '#cf9266', shirt: '#f4f6f8', pants: '#2f3b52', long: true, vest: '#4fa3c7', iris: '#2d1a0e',
    hair(head, dark) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.425, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), dark);
      cap.rotation.x = -0.28; head.add(cap);
      const bun = S(0.16, dark); bun.position.set(0, 0.22, -0.36); head.add(bun);
      for (const sx of [-1, 1]) { const lock = C(0.09, 0.3, dark); lock.position.set(sx * 0.36, -0.08, 0); head.add(lock); }
      const bindi = S(0.018, new THREE.MeshStandardMaterial({ color: '#c81d3a' })); bindi.position.set(0, 0.22, 0.38); head.add(bindi);
    },
  });
}
