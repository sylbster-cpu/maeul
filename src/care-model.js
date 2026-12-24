// 농원에서 거둔 것으로 만든 것(사과 바구니, 꿀단지, 꿀사과 파이, 양털 방석, 양털 깔개)의 모양(2026-12-24, 16단계). 모델 파일 없이 코드로 그린다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다. 크기 1 일 때 parts.js 의 bounds 안에 든다(test/care-model.test.mjs)
import * as THREE from './three.js';
import { solid, at, box, cyl, ball, bake } from './market-model.js';

const torus = (r, tube, color, arc = Math.PI * 2, n = 18) => solid(new THREE.TorusGeometry(r, tube, 6, n, arc), color);
const flat = (mesh) => { mesh.rotation.x = Math.PI / 2; return mesh; };
const puff = (r, color, sx, sy, sz) => { const m = ball(r, color); m.scale.set(sx, sy, sz); return m; };

export function apple(r = 0.09, color = 0xd8402f, sides = 10) {
  const g = new THREE.Group(), body = ball(r, color, {}, sides, sides - 2); body.scale.set(1, 0.92, 1); g.add(body);
  g.add(at(cyl(0.008, 0.01, r * 0.7, 5, 0x5b3a1d), 0, r * 1.05, 0)); const l = puff(r * 0.42, 0x6fa657, 1, 0.25, 0.55); l.rotation.z = 0.4; g.add(at(l, r * 0.4, r * 1.1, 0)); return g;
}
function appleBasket() {
  const g = new THREE.Group();
  g.add(at(solid(new THREE.CylinderGeometry(0.3, 0.23, 0.24, 14, 1, true), 0xb98a54, { side: THREE.DoubleSide }), 0, 0.12, 0), at(cyl(0.23, 0.23, 0.03, 14, 0x9a6f40), 0, 0.015, 0));
  for (const [y, r] of [[0.08, 0.255], [0.16, 0.28], [0.24, 0.3]]) g.add(at(flat(torus(r, 0.018, 0x8e6338)), 0, y, 0));
  for (let k = 0; k < 6; k++) { const a = k * 1.047; g.add(at(apple(0.095, k % 2 ? 0xd8402f : 0xc4302b), Math.cos(a) * 0.17, 0.25, Math.sin(a) * 0.17)); }
  g.add(at(apple(0.1), 0, 0.32, 0.02), at(torus(0.27, 0.018, 0x8e6338, Math.PI, 16), 0, 0.27, 0)); return g;
}
function honeyPot() {
  const g = new THREE.Group(), pot = solid(new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.23, 0.08], [0.245, 0.2], [0.2, 0.33], [0.16, 0.37], [0.185, 0.41]].map(([x, y]) => new THREE.Vector2(x, y)), 18), 0xb5713a, { side: THREE.DoubleSide, roughness: 0.4 });
  g.add(pot, at(cyl(0.165, 0.165, 0.02, 16, 0xf2ad2e, { roughness: 0.3 }), 0, 0.385, 0));
  // 단지 어깨로 흘러내린 꿀과 꿀 뜨는 막대
  for (const [a, h] of [[0.9, 0.1], [1.5, 0.16], [2.1, 0.08]]) g.add(at(puff(0.035, 0xf2ad2e, 1, h * 18, 0.6), Math.cos(a) * 0.2, 0.36 - h / 2, Math.sin(a) * 0.2));
  const stick = new THREE.Group(); stick.add(at(cyl(0.014, 0.014, 0.34, 6, 0xd9b483), 0, 0.17, 0)); for (let i = 0; i < 3; i++) stick.add(at(cyl(0.038, 0.038, 0.016, 10, 0xb98a52), 0, 0.02 + i * 0.026, 0)); stick.rotation.z = -0.42; g.add(at(stick, -0.02, 0.33, 0));
  g.add(at(box(0.18, 0.1, 0.012, 0xfff3d6), 0, 0.19, 0.24)); return g;
}
function applePie() {
  const g = new THREE.Group();
  g.add(at(cyl(0.31, 0.24, 0.05, 20, 0xf4efe2), 0, 0.025, 0), at(cyl(0.255, 0.21, 0.1, 20, 0xd99a4e), 0, 0.09, 0), at(cyl(0.225, 0.225, 0.02, 20, 0xc7452f), 0, 0.142, 0));
  for (const turn of [0, Math.PI / 2]) for (const o of [-0.12, 0, 0.12]) { const half = Math.sqrt(0.225 ** 2 - o * o), strip = box(half * 2, 0.018, 0.045, turn ? 0xe8b266 : 0xe0a557); strip.rotation.y = turn; g.add(at(strip, turn ? o : 0, turn ? 0.166 : 0.158, turn ? 0 : o)); }
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; g.add(at(puff(0.045, 0xe3a453, 1, 0.65, 1), Math.cos(a) * 0.235, 0.148, Math.sin(a) * 0.235)); }
  return g;
}
const curl = (g, r, color, y) => { for (const [R, tube] of [[r, 0.03], [r * 0.62, 0.028], [r * 0.28, 0.026]]) g.add(at(flat(torus(R, tube, color, Math.PI * 2, 20)), 0, y, 0)); };
function woolCushion() {
  const g = new THREE.Group(); const mid = puff(0.3, 0xf6ecd8, 1, 0.34, 1); g.add(at(mid, 0, 0.11, 0));
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.add(at(puff(0.075, k % 2 ? 0xfff8ea : 0xf0e3cb, 1, 0.8, 1), Math.cos(a) * 0.255, 0.09, Math.sin(a) * 0.255)); }
  curl(g, 0.17, 0xe2cfae, 0.19); return g;
}
// 두 칸 너비의 둥근 깔개. 가장자리는 뭉실한 털이고 가운데에 양 얼굴 무늬가 있다
function woolRug() {
  const g = new THREE.Group(); g.add(at(cyl(0.84, 0.86, 0.03, 32, 0xf6ecd8), 0, 0.016, 0), at(cyl(0.62, 0.62, 0.006, 32, 0xcfe0c0), 0, 0.034, 0));
  for (let k = 0; k < 26; k++) { const a = k * Math.PI / 13; g.add(at(puff(0.1, k % 2 ? 0xfffaf0 : 0xefe2ca, 1, 0.24, 1), Math.cos(a) * 0.84, 0.026, Math.sin(a) * 0.84)); }
  for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4.5; g.add(at(puff(0.14, 0xfffaf0, 1, 0.08, 1), Math.cos(a) * 0.24, 0.038, Math.sin(a) * 0.22 - 0.04)); }
  g.add(at(puff(0.2, 0x6b5644, 0.85, 0.07, 1), 0, 0.044, 0.06)); for (const s of [-1, 1]) { const ear = puff(0.1, 0x6b5644, 1, 0.1, 0.5); ear.rotation.y = s * 0.4; g.add(at(ear, s * 0.24, 0.043, -0.02), at(puff(0.026, 0xfffaf0, 1, 0.2, 1), s * 0.07, 0.056, 0.04)); }
  return g;
}
const BUILD = { apple_basket: appleBasket, honey_pot: honeyPot, apple_pie: applePie, wool_cushion: woolCushion, wool_rug: woolRug };
export const buildCareGood = (id) => bake(BUILD[id]());

// ---- 농원에 서 있는 것 ----
// 양. fluff: 털의 풍성함 0(막 깎음)~3. 앞(머리)은 +Z
export const SHEEP_TONES = Object.freeze([
  Object.freeze({ wool: '#fffaf0', curl: '#d3c3a8', face: '#5d4a3c', eye: '#fff8e4' }),
  Object.freeze({ wool: '#f1e0c0', curl: '#c9ae82', face: '#fbf1dd', eye: '#4a3626' }),
]);
export function buildSheep(i, fluff) {
  const g = new THREE.Group(), t = SHEEP_TONES[i], wool = new THREE.Color(t.wool).getHex(), shade = new THREE.Color(t.curl).lerp(new THREE.Color(t.wool), 0.6).getHex(), face = new THREE.Color(t.face).getHex(), eye = new THREE.Color(t.eye).getHex();
  const k = 0.8 + fluff * 0.11;
  for (const x of [-0.17, 0.17]) for (const z of [-0.24, 0.26]) g.add(at(cyl(0.055, 0.05, 0.36, 7, face), x, 0.18, z));
  g.add(at(puff(0.36, wool, 0.9 * k, 0.86 * k, 1.2 * k), 0, 0.58, 0));
  if (fluff > 0) for (let n = 0; n < 16; n++) { const y = 1 - (2 * n + 1) / 16, a = n * 2.4, q = Math.sqrt(1 - y * y); if (y < -0.75) continue; g.add(at(ball(0.13 + fluff * 0.018, n % 3 ? wool : shade, {}, 8, 5), Math.cos(a) * q * 0.3 * k, 0.58 + y * 0.28 * k, Math.sin(a) * q * 0.4 * k)); }
  const head = new THREE.Group(); head.position.set(0, 0.8, 0.5); head.rotation.x = 0.2; g.add(head);
  head.add(puff(0.16, face, 0.88, 1.05, 1.1), at(puff(0.13, wool, 1.1, 0.62, 0.9), 0, 0.14, -0.05));
  for (const s of [-1, 1]) { const ear = puff(0.09, face, 1, 0.42, 0.5); ear.rotation.z = s * -0.45; head.add(at(ear, s * 0.19, 0.04, -0.05), at(ball(0.024, eye), s * 0.085, 0.05, 0.142)); }
  g.add(at(ball(0.09, wool), 0, 0.66, -0.42 * k)); return bake(g);
}
// 벌통: 돌 받침 위에 나무 상자 둘과 지붕. 앞(드나드는 구멍)은 +Z
export function buildHive() {
  const g = new THREE.Group();
  g.add(at(box(0.86, 0.36, 0.7, 0xe9b44c), 0, 0.42, 0), at(box(0.8, 0.32, 0.64, 0xf4cf7a), 0, 0.77, 0), at(box(1, 0.09, 0.86, 0x8a5a36), 0, 0.98, 0), at(box(0.7, 0.07, 0.6, 0xa06b3a), 0, 1.05, 0));
  for (const y of [0.42, 0.77]) g.add(at(box(0.26, 0.06, 0.03, 0x8a5a36), 0, y + 0.06, y < 0.5 ? 0.36 : 0.33)); g.add(at(box(0.4, 0.06, 0.02, 0x3b2513), 0, 0.29, 0.352), at(box(0.5, 0.03, 0.14, 0xa06b3a), 0, 0.25, 0.4)); return bake(g);
}
