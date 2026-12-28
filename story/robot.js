// Original 3D robot mascot for Govind's portfolio, built only from three.js primitives.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const PINK = '#ff4d6d';
const lerp = (a, b, k) => a + (b - a) * k;

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(-3, 5, 6); scene.add(key);
  const rim = new THREE.PointLight(PINK, 90, 30); rim.position.set(4, 2.5, -2.5); scene.add(rim);
  const rim2 = new THREE.PointLight('#7c8bff', 45, 30); rim2.position.set(-4.5, -1, -2); scene.add(rim2);
  scene.add(new THREE.AmbientLight('#ffffff', 0.25));

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();
  return { renderer, scene, camera, resize };
}

export function createRobot(scene) {
  const root = new THREE.Group(); scene.add(root);
  const head = new THREE.Group(); root.add(head);

  const shell = new THREE.MeshPhysicalMaterial({ color: '#f3efe9', roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#08080d', metalness: 0.2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  const pinkMat = new THREE.MeshPhysicalMaterial({ color: PINK, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#1b1b24', roughness: 0.45, clearcoat: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ color: '#9ff8ff' });
  const glowPink = new THREE.MeshBasicMaterial({ color: '#ff6f8a' });

  head.add(new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.05, 1.95, 8, 0.55), shell));
  const visor = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.3, 0.36, 6, 0.17), glass);
  visor.position.set(0, -0.02, 0.86); head.add(visor);

  // headphones + band
  for (const s of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 48), pinkMat);
    cup.rotation.z = Math.PI / 2; cup.position.set(s * 1.34, -0.05, 0); head.add(cup);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 40), dark);
    pad.rotation.z = Math.PI / 2; pad.position.set(s * 1.53, -0.05, 0); head.add(pad);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.1, 16, 80, Math.PI), dark);
  band.position.set(0, -0.05, 0); head.add(band);

  // antenna
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.45, 16), dark);
  stem.position.set(0, 1.22, 0); head.add(stem);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), glowPink);
  bulb.position.set(0, 1.5, 0); head.add(bulb);

  // face
  const face = new THREE.Group(); face.position.set(0, 0, 1.06); head.add(face);
  const eyes = [], happy = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.2, 8, 20), glow);
    e.position.set(s * 0.43, 0.1, 0); face.add(e); eyes.push(e);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 10, 28, Math.PI), glow);
    h.position.set(s * 0.43, 0.04, 0); h.visible = false; face.add(h); happy.push(h);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 10, 28, Math.PI), glowPink);
  mouth.rotation.z = Math.PI; mouth.position.set(0, -0.28, 0); face.add(mouth);
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ color: PINK, transparent: true, opacity: 0.55 }));
    c.position.set(s * 0.74, -0.2, -0.01); face.add(c);
  }

  // hands (only appear when covering the eyes)
  const hands = [];
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), shell);
    h.scale.set(1, 1.1, 0.75); root.add(h); hands.push(h);
  }

  const state = { lx: 0, ly: 0, happy: 0, jump: 0, cover: 0, blink: 0 };

  function update(t, s) {   // t: seconds, s: target state
    Object.assign(state, s);
    const bob = Math.sin(t * 1.6) * 0.08;
    root.position.y = (root.userData.baseY || 0) + bob + Math.sin(Math.min(1, state.jump) * Math.PI) * (root.userData.jumpAmp ?? 0.7);
    head.rotation.y = state.lx * 0.5 + Math.sin(state.jump * Math.PI * 2) * 0.12;
    head.rotation.x = -state.ly * 0.32;
    head.rotation.z = Math.sin(t * 1.1) * 0.03 - state.lx * 0.05;
    face.position.x = state.lx * 0.14; face.position.y = state.ly * 0.08;

    const open = 1 - Math.max(state.blink, state.cover > 0.6 ? 1 : 0);
    const isHappy = state.happy > 0.5;
    eyes.forEach((e) => { e.visible = !isHappy; e.scale.y = Math.max(0.08, open); });
    happy.forEach((h) => { h.visible = isHappy; });
    mouth.scale.setScalar(isHappy ? 1.35 : 1);

    const c = state.cover, ease = c * c * (3 - 2 * c);
    hands.forEach((h, i) => {
      const sx = i ? 1 : -1;
      h.visible = c > 0.01;
      h.position.set(lerp(sx * 1.3, sx * 0.45, ease), lerp(-1.9, 0.06, ease) + bob * 0.5, lerp(0.6, 1.42, ease));
      h.rotation.z = sx * lerp(0.6, 0.15, ease);
    });
    head.position.y = 0;
  }
  return { root, head, update, state, pickables: [head] };
}
