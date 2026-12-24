// 조개섬과 동굴의 모양(2026-12-24, 17단계). 모델 파일 없이 코드로 그린다. 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다.
// 만든 것(소라 풍경, 이끼 유리병, 화석 돌판, 수정 등, 진주 보석함)은 크기 1 일 때 parts.js 의 bounds 안에 든다(test/isle-model.test.mjs)
import * as THREE from './three.js';
import { solid, at, box, cyl, ball, bake } from './market-model.js';
import { roundedRockGeometry, seeded } from './nature-art.js';

export const TONES = Object.freeze({ crystal: 0x8fe0f0, fossil: 0xf0dcb4, moss: 0x9be86f, pearl: 0x7fb6f2, star: 0xffd76a });
const glow = (color, power = 0.75) => ({ emissive: color, emissiveIntensity: power });
const torus = (r, tube, color, arc = Math.PI * 2, n = 16, opts) => solid(new THREE.TorusGeometry(r, tube, 6, n, arc), color, opts);
export const rock = (r, color, sx = 1, sy = 0.75, sz = 1, turn = 0) => { const g = roundedRockGeometry(THREE, r); const m = solid(g, color); m.scale.set(sx, sy, sz); m.rotation.y = turn; return m; };
// 여섯모 수정 하나. 밑면이 0 에 있다
function prism(r, h, color, opts) {
  const g = new THREE.Group(), o = { flatShading: true, ...opts };
  g.add(at(cyl(r, r * 0.82, h * 0.72, 6, color, o), 0, h * 0.36, 0), at(cyl(0.004, r, h * 0.28, 6, color, o), 0, h * 0.86, 0)); return g;
}
export function crystals(scale = 1, lit = true) {
  const g = new THREE.Group(), o = lit ? glow(0x4fb8d8, 0.55) : {};
  for (const [x, z, r, h, tilt, turn, c] of [[0, 0, 0.13, 0.86, 0, 0, 0xb8eef6], [0.2, 0.07, 0.09, 0.56, -0.38, 0.5, 0x9fe4f2], [-0.18, 0.08, 0.1, 0.6, 0.36, 0.2, 0xc9d8ff], [0.03, 0.22, 0.08, 0.42, 0, 0.9, 0xa8e8f4], [-0.06, -0.19, 0.08, 0.5, 0.12, 0, 0xcfe2ff]]) {
    const p = prism(r, h, c, o); p.position.set(x, 0, z); p.rotation.set(z * 1.6, turn, tilt); g.add(p);
  }
  g.scale.setScalar(scale); return g;
}
// 소라 고둥 하나(옆으로 누운 모양). 길이가 약 2r
export function conch(r = 0.12, color = 0xf4c9a6) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const k = 1 - i * 0.19, m = ball(r * 0.62 * k, i % 2 ? color : 0xfbe4cc, {}, 10, 7); m.scale.set(0.8, 1, 1); g.add(at(m, r * (-0.45 + i * 0.36), r * 0.55 * k + (1 - k) * r * 0.2, 0)); }
  const lip = ball(r * 0.42, 0xe99a86, {}, 10, 7); lip.scale.set(1, 0.7, 0.45); g.add(at(lip, -r * 0.5, r * 0.45, r * 0.48)); return g;
}
// 암모나이트처럼 감긴 조개 화석. 앞면이 +Z 를 본다
export function spiral(r = 0.2, color = 0xe9d5ab) {
  const g = new THREE.Group(); let a = 0, R = r;
  for (let i = 0; i < 18; i++) { const m = ball(R * 0.3, i % 2 ? color : 0xcdb488, {}, 7, 5); m.scale.z = 0.55; g.add(at(m, Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74, 0)); a += 0.52; R *= 0.915; }
  return g;
}
// 빛이끼 한 무더기
export function mossClump(r = 0.3, lit = true, seed = 5) {
  const g = new THREE.Group(), n = seeded(seed), o = lit ? glow(0x64c83c, 0.6) : {};
  for (let i = 0; i < 9; i++) { const a = n() * 6.28, d = Math.sqrt(n()) * r, m = ball(r * (0.22 + n() * 0.2), [0x9be86f, 0x7ed35a, 0xc4f58e][i % 3], o, 8, 6); m.scale.y = 0.55; g.add(at(m, Math.cos(a) * d, r * 0.08, Math.sin(a) * d)); } return g;
}
// 벌린 조개와 진주
export function openShell(r = 0.2, pearl = true) {
  const g = new THREE.Group(); const half = (turn, y) => { const m = solid(new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xd9c3d8, { side: THREE.DoubleSide }); m.scale.set(1, 0.45, 0.9); m.rotation.x = turn; m.position.y = y; return m; };
  const low = half(Math.PI, r * 0.42), top = half(-0.95, r * 0.5); top.position.z = -r * 0.45; g.add(low, top);
  if (pearl) g.add(at(ball(r * 0.3, 0xfffaf2, { roughness: 0.25, ...glow(0xcfd8ff, 0.25) }, 12, 9), 0, r * 0.52, r * 0.08)); return g;
}
// 별돌: 여섯 갈래로 뻗은 노란 수정
export function starStone(r = 0.24, lit = true) {
  const g = new THREE.Group(), o = { flatShading: true, ...(lit ? glow(0xf2a81e, 0.7) : {}) };
  g.add(solid(new THREE.OctahedronGeometry(r * 0.62), 0xffe08a, o));
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const m = solid(new THREE.ConeGeometry(r * 0.26, r * 0.72, 4), 0xffd35c, o); m.position.set(x * r * 0.66, y * r * 0.66, z * r * 0.66); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z)); g.add(m); }
  return g;
}
// 찾은 것 하나. 바닥에 놓인 크기(반지름 약 0.2)
export function buildFind(id) {
  const g = new THREE.Group();
  if (id === 'crystal') g.add(crystals(0.5));
  else if (id === 'fossil') { const s = spiral(0.2); s.rotation.x = -0.5; g.add(at(s, 0, 0.2, 0)); }
  else if (id === 'moss') g.add(mossClump(0.2));
  else if (id === 'pearl') g.add(openShell(0.19));
  else if (id === 'shell') g.add(conch(0.17));
  else if (id === 'star') g.add(at(starStone(0.2), 0, 0.24, 0));
  return bake(g);
}

// ---- 만든 것 ----
function shellChime() {
  const g = new THREE.Group(); g.add(at(cyl(0.2, 0.23, 0.04, 14, 0x9a6b3f), 0, 0.02, 0), at(cyl(0.018, 0.022, 0.94, 7, 0x8a5a2e), -0.15, 0.5, 0));
  const arm = cyl(0.016, 0.016, 0.38, 6, 0x8a5a2e); arm.rotation.z = Math.PI / 2; g.add(at(arm, 0.02, 0.95, 0), at(torus(0.1, 0.012, 0xb98a52), 0.1, 0.84, 0)); g.children.at(-1).rotation.x = Math.PI / 2;
  for (const [x, z, h, c] of [[0.02, 0, 0.62, 0xf4c9a6], [0.18, 0.02, 0.5, 0xf7dcc0], [0.1, 0.09, 0.38, 0xeab89a], [0.1, -0.08, 0.56, 0xf4c9a6]]) { g.add(at(cyl(0.004, 0.004, 0.84 - h, 4, 0xfff4d9), x, (0.84 + h) / 2, z)); const s = conch(0.07, c); s.rotation.z = -1.4; g.add(at(s, x - 0.03, h, z)); }
  return g;
}
function mossJar() {
  const g = new THREE.Group(); g.add(at(cyl(0.2, 0.2, 0.05, 16, 0x9a6b3f), 0, 0.025, 0), at(ball(0.17, 0x6b4a2c, {}, 12, 8), 0, 0.13, 0)); g.children.at(-1).scale.y = 0.4;
  const m = mossClump(0.14, true, 9); g.add(at(m, 0, 0.18, 0));
  const glass = solid(new THREE.CylinderGeometry(0.19, 0.19, 0.4, 16, 1, true), 0xe4f6ee, { transparent: true, opacity: 0.28, roughness: 0.2, depthWrite: false }); glass.castShadow = false; glass.userData.glass = true;
  g.add(at(glass, 0, 0.25, 0), at(torus(0.19, 0.014, 0xf2fbf4), 0, 0.45, 0), at(cyl(0.13, 0.15, 0.09, 12, 0xc99a5b), 0, 0.5, 0)); g.children.at(-2).rotation.x = Math.PI / 2; return g;
}
function fossilSlab() {
  const g = new THREE.Group(), slab = rock(0.34, 0xa89f90, 1, 1.15, 0.26); g.add(at(slab, 0, 0.402, 0), at(rock(0.2, 0x8d8578, 1.4, 0.4, 0.9), 0, 0.09, 0.02));
  const a = spiral(0.2), b = spiral(0.09, 0xf4e4c2); g.add(at(a, -0.04, 0.48, 0.1), at(b, 0.17, 0.26, 0.09)); return g;
}
function crystalLamp() {
  const g = new THREE.Group(); g.add(at(cyl(0.16, 0.22, 0.09, 12, 0x6b4a2c), 0, 0.045, 0), at(torus(0.19, 0.016, 0xc9a15c), 0, 0.09, 0)); g.children.at(-1).rotation.x = Math.PI / 2;
  g.add(at(crystals(0.78), 0, 0.08, 0), at(mossClump(0.12, true, 3), 0.02, 0.09, 0.1)); return g;
}
function pearlBox() {
  const g = new THREE.Group(); g.add(at(box(0.44, 0.16, 0.3, 0x8a5a2e), 0, 0.08, 0), at(box(0.46, 0.03, 0.32, 0xc9a15c), 0, 0.16, 0), at(box(0.38, 0.02, 0.24, 0xb0524a), 0, 0.172, 0));
  const lid = box(0.44, 0.07, 0.3, 0x9a6b3f); lid.rotation.x = -1.15; g.add(at(lid, 0, 0.3, -0.18), at(conch(0.06), 0.02, 0.33, -0.1)); g.children.at(-1).rotation.x = -1.15;
  for (const x of [-0.08, 0.08]) g.add(at(ball(0.055, 0xfffaf2, { roughness: 0.25, ...glow(0xcfd8ff, 0.3) }, 12, 9), x, 0.21, 0.02)); return g;
}
const BUILD = { shell_chime: shellChime, moss_jar: mossJar, fossil_slab: fossilSlab, crystal_lamp: crystalLamp, pearl_box: pearlBox };
export function buildIsleGood(id) {
  const g = BUILD[id](), glass = []; g.traverse((o) => { if (o.userData.glass) glass.push(o); });
  for (const m of glass) m.removeFromParent(); bake(g); for (const m of glass) g.add(m); return g; // 비치는 유리는 합치지 않는다
}

// ---- 배와 나루 ----
// 돛배. 뱃머리가 +X 를 본다. 물에 닿는 높이가 0 이다
export function buildBoat() {
  const g = new THREE.Group(), hull = new THREE.CylinderGeometry(0.62, 0.36, 0.5, 4, 1), P = hull.attributes.position; hull.rotateY(Math.PI / 4);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x * 2.3 + (x > 0 ? 0.42 : 0) * (y > 0 ? 1.25 : 0.7), y + (x > 0 && y > 0 ? 0.14 : 0), z * (x > 0 ? 0.42 : 1.12)); } hull.computeVertexNormals();
  g.add(at(solid(hull, 0xa06b3a, { flatShading: true, side: THREE.DoubleSide }), 0, 0.12, 0), at(box(1.5, 0.04, 0.72, 0xc99a5b), -0.12, 0.3, 0));
  for (const z of [-0.47, 0.47]) g.add(at(box(1.35, 0.07, 0.07, 0x6b4527), -0.22, 0.41, z)); g.add(at(box(0.07, 0.07, 0.94, 0x6b4527), -0.9, 0.41, 0), at(box(0.24, 0.06, 0.86, 0xd9b483), -0.52, 0.42, 0));
  g.add(at(cyl(0.035, 0.05, 1.9, 8, 0x7a5230), 0.38, 1.2, 0));
  const sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([0.36, 2.08, 0, 0.36, 0.72, 0, -0.74, 0.8, 0.2, 0.44, 2.0, 0, 1.22, 0.62, 0.12, 0.44, 0.72, 0], 3)); sail.computeVertexNormals();
  g.add(solid(sail, 0xfff3d6, { side: THREE.DoubleSide }), at(box(0.26, 0.13, 0.015, 0xf4b740), 0.53, 2.14, 0)); return bake(g);
}
// 나루: 바다 쪽(+Z)으로 뻗은 널판. 뭍 쪽 끝이 0 이고 길이가 len
export function buildPier(len = 4) {
  const g = new THREE.Group(); for (let i = 0; i < len / 0.42; i++) g.add(at(box(1.5, 0.07, 0.36, i % 2 ? 0xb98a52 : 0xc99a5b), 0, 0.12, 0.2 + i * 0.42));
  for (const x of [-0.7, 0.7]) for (let z = 0.3; z < len; z += 1.5) g.add(at(cyl(0.08, 0.09, 0.95, 7, 0x7a5230), x, 0.05, z)); return bake(g);
}
// 바닷가 소나무
export function pine(s, x, z) {
  const g = new THREE.Group(), stem = cyl(0.1, 0.17, 1.7, 7, 0x8b6240); stem.rotation.z = 0.12; g.add(at(stem, 0, 0.8, 0));
  for (const [px, py, r] of [[-0.12, 1.7, 0.72], [0.35, 1.45, 0.5], [-0.5, 1.4, 0.46]]) { const m = ball(r, 0x5f8f56, {}, 9, 6); m.scale.y = 0.5; g.add(at(m, px, py, 0)); } g.position.set(x, 0, z); g.scale.setScalar(s); return g;
}
// 나루 곁의 돌단: 찾은 것을 하나씩 남겨 두는 자리. 남긴 것은 부르는 쪽이 자리(SHELF_SPOTS)에 올린다
export const SHELF_SPOTS = Object.freeze([[-1.05, 0.5, 0.05], [-0.35, 0.5, 0.05], [0.35, 0.5, 0.05], [1.05, 0.5, 0.05], [-0.62, 0.94, -0.45], [0.62, 0.94, -0.45]].map(Object.freeze));
export function buildShelf() {
  const g = new THREE.Group(); g.add(at(box(2.9, 0.44, 1.3, 0xa7a194), 0, 0.22, -0.1), at(box(3, 0.07, 1.4, 0xc0baac), 0, 0.46, -0.1), at(box(2, 0.42, 0.62, 0xb0aa9c), 0, 0.68, -0.45), at(box(2.1, 0.06, 0.7, 0xc8c2b4), 0, 0.9, -0.45));
  for (const [x, z, r] of [[-1.5, 0.35, 0.2], [1.52, 0.3, 0.24], [-1.35, -0.75, 0.22]]) g.add(at(rock(r, 0xa39d90), x, 0.08, z)); return bake(g);
}
