// 그늘숲의 모양(2026-12-24, 18단계). 모델 파일 없이 코드로 그린다. 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다.
// 그늘은 짐승을 닮았지만 짐승이 아니다: 발이 없이 아래가 안개처럼 풀리고 눈만 빛난다(동물 사냥과 헷갈리지 않게).
// 만든 것(그늘 등롱, 달빛 모빌, 별뿔 장식)은 크기 1 일 때 parts.js 의 bounds 안에 든다(test/wood-model.test.mjs)
import * as THREE from './three.js';
import { solid, at, box, cyl, ball, bake } from './market-model.js';
import { rock, starStone } from './isle-model.js';

const glow = (color, power = 0.75) => ({ emissive: color, emissiveIntensity: power });
export const SHADE_TONES = Object.freeze({ hare: 0x5a5488, boar: 0x4b4470, owl: 0x4a5a8a, fox: 0x6b4d80, stag: 0x3f4a80 });
const egg = (r, color, sx, sy, sz, n = 12) => { const m = ball(r, color, {}, n, Math.round(n * 0.75)); m.scale.set(sx, sy, sz); return m; };
const lean = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const cone = (r, h, color, n = 8) => solid(new THREE.ConeGeometry(r, h, n), color);
// 아래로 풀리는 안개 자락
const wisps = (g, tone, list) => { for (const [x, z, r, h] of list) g.add(at(lean(cone(r, h, tone, 7), Math.PI), x, h / 2 + 0.02, z)); };
// 저마다의 몸. 앞이 +Z, 바닥이 0. eyes: [x, y, z, 크기]
const BODIES = {
  hare(g, c, d) { g.add(at(egg(0.34, c, 1, 0.95, 1.15), 0, 0.48, -0.08), at(egg(0.25, c, 1, 0.95, 1), 0, 0.86, 0.24), at(ball(0.13, d), 0, 0.5, -0.5)); for (const s of [-1, 1]) g.add(at(lean(egg(0.09, c, 1, 3.4, 0.7), -0.25, 0, -s * 0.16), s * 0.12, 1.26, 0.14)); wisps(g, d, [[-0.16, 0.12, 0.13, 0.32], [0.16, 0.12, 0.13, 0.32], [0, -0.22, 0.18, 0.34]]); return [[0.11, 0.9, 0.44, 0.052]]; },
  boar(g, c, d) { g.add(at(egg(0.62, c, 0.9, 0.82, 1.3), 0, 0.72, -0.12), at(egg(0.4, c, 0.95, 0.92, 1), 0, 0.7, 0.62), at(lean(cyl(0.15, 0.2, 0.3, 10, d), Math.PI / 2), 0, 0.6, 1.02)); for (const s of [-1, 1]) g.add(at(lean(cone(0.12, 0.26, c), -0.3, 0, -s * 0.4), s * 0.24, 1.08, 0.5), at(lean(cone(0.05, 0.28, 0xe8e2ff), -0.5, 0, -s * 0.45), s * 0.22, 0.66, 1)); for (let i = 0; i < 6; i++) g.add(at(lean(cone(0.09, 0.3, d, 5), -0.5), 0, 1.24 - Math.abs(i - 2) * 0.05, 0.34 - i * 0.22)); wisps(g, d, [[-0.32, 0.4, 0.17, 0.42], [0.32, 0.4, 0.17, 0.42], [-0.32, -0.55, 0.17, 0.42], [0.32, -0.55, 0.17, 0.42]]); return [[0.17, 0.86, 0.94, 0.055]]; },
  owl(g, c, d) { g.add(at(egg(0.42, c, 1, 1.2, 0.9), 0, 1.05, 0), at(egg(0.4, c, 1.1, 0.85, 0.95), 0, 1.52, 0.06), at(lean(cone(0.07, 0.16, 0xe8c56a, 6), Math.PI / 2 + 0.5), 0, 1.46, 0.46)); for (const s of [-1, 1]) g.add(at(lean(cone(0.1, 0.28, c, 6), 0, 0, -s * 0.45), s * 0.27, 1.88, 0.06), at(lean(egg(0.3, d, 0.35, 1.5, 0.9), 0.1, 0, s * 0.35), s * 0.48, 1.02, -0.06), at(egg(0.17, 0x8f9ad0, 1, 1, 0.35), s * 0.17, 1.55, 0.36)); wisps(g, d, [[0, -0.05, 0.24, 0.6], [-0.18, 0.05, 0.12, 0.62], [0.18, 0.05, 0.12, 0.62]]); return [[0.17, 1.55, 0.43, 0.075]]; },
  fox(g, c, d) { g.add(at(egg(0.32, c, 0.85, 0.85, 1.6), 0, 0.58, -0.1), at(egg(0.26, c, 1.05, 0.9, 1), 0, 0.86, 0.5), at(lean(cone(0.13, 0.36, c), Math.PI / 2 + 0.12), 0, 0.8, 0.82), at(ball(0.04, 0xe8e2ff), 0, 0.78, 1), at(lean(egg(0.2, d, 1, 1, 2.5), 0.7), 0, 0.74, -0.86), at(egg(0.14, 0xd9cdf5, 1, 1, 1.2), 0, 1.08, -1.2)); for (const s of [-1, 1]) g.add(at(lean(cone(0.12, 0.34, c, 5), -0.1, 0, -s * 0.22), s * 0.17, 1.16, 0.44)); wisps(g, d, [[-0.16, 0.3, 0.1, 0.36], [0.16, 0.3, 0.1, 0.36], [-0.16, -0.46, 0.1, 0.36], [0.16, -0.46, 0.1, 0.36]]); return [[0.12, 0.9, 0.72, 0.05]]; },
  stag(g, c, d) {
    g.add(at(egg(0.56, c, 0.85, 0.9, 1.45), 0, 1.3, -0.25), at(lean(cyl(0.22, 0.34, 0.95, 10, c), 0.5), 0, 1.85, 0.5), at(egg(0.27, c, 0.9, 0.9, 1.3), 0, 2.28, 0.82), at(lean(cone(0.14, 0.3, d), Math.PI / 2 + 0.3), 0, 2.18, 1.18));
    const horn = glow(0x9fb4ff, 0.9), limb = (x0, y0, x1, y1, r) => { const dx = x1 - x0, dy = y1 - y0, m = cyl(r * 0.6, r, Math.hypot(dx, dy), 6, 0xdfe6ff, horn); m.rotation.z = -Math.atan2(dx, dy); return at(m, (x0 + x1) / 2, (y0 + y1) / 2, 0.68 - (y0 + y1 - 4.8) * 0.12); };
    for (const s of [-1, 1]) { g.add(at(lean(egg(0.09, c, 1, 2.2, 0.6), 0, 0, -s * 1.1), s * 0.32, 2.36, 0.66)); for (const [a, b, e, f, r] of [[0.12, 2.48, 0.42, 2.9, 0.055], [0.42, 2.9, 0.5, 3.45, 0.05], [0.42, 2.9, 0.86, 3.12, 0.04], [0.48, 3.2, 0.78, 3.55, 0.034], [0.27, 2.7, 0.14, 3.08, 0.034]]) g.add(limb(s * a, b, s * e, f, r)); }
    for (const [x, z] of [[-0.26, 0.3], [0.26, 0.3], [-0.26, -0.75], [0.26, -0.75]]) g.add(at(cyl(0.12, 0.03, 0.95, 7, d), x, 0.5, z)); return [[0.15, 2.34, 1.06, 0.06]];
  },
};
// 그늘 하나. body: 빛깔과 비치는 정도를 바꾸는 몸, eyes: 빛나는 눈
export function buildShade(id) {
  const raw = new THREE.Group(), tone = SHADE_TONES[id], dark = new THREE.Color(tone).multiplyScalar(0.7).getHex(), eyes = BODIES[id](raw, tone, dark); bake(raw);
  const root = new THREE.Group(), body = new THREE.Group(), mats = [];
  for (const m of [...raw.children]) { m.material.transparent = true; m.material.emissive ??= new THREE.Color(); if (!m.material.emissiveIntensity || m.material.emissive.getHex() === 0) { m.material.emissive.setHex(0x3a3570); m.material.emissiveIntensity = 0.35; } m.userData.glow = m.material.emissive.clone(); m.castShadow = true; mats.push(m); body.add(m); }
  // 둘레의 옅은 빛: 어두운 숲에서도 모양이 보인다. 몸을 조금 부풀려 뒷면만 그린다
  const rims = mats.map((m) => { const g = m.geometry.clone(), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * 0.05, P.getY(i) + N.getY(i) * 0.05, P.getZ(i) + N.getZ(i) * 0.05); g.deleteAttribute('color'); const rim = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xb9b2f2, side: THREE.BackSide, transparent: true, opacity: 0.85 })); body.add(rim); return rim; });
  const eye = new THREE.Group(); for (const [x, y, z, r] of eyes) for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0a8 })); m.scale.set(0.85, 1.25, 0.6); m.position.set(s * x, y, z); eye.add(m); } body.add(eye); root.add(body);
  return { root, body, mats, rims, eye, top: new THREE.Box3().setFromObject(root).max.y };
}

// ---- 숲 ----
export function nightTree(s, tone, random) {
  const g = new THREE.Group(), h = 2.6 + random() * 1.2, stem = cyl(0.16, 0.3, h, 7, 0x4a3a3c); g.add(at(lean(stem, (random() - 0.5) * 0.1, 0, (random() - 0.5) * 0.12), 0, h / 2, 0));
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + random(), r = 0.95 - i * 0.14 + random() * 0.15, m = solid(new THREE.IcosahedronGeometry(r, 1), new THREE.Color(tone).multiplyScalar(0.85 + random() * 0.3).getHex(), { flatShading: true }); m.scale.y = 0.72; g.add(at(m, Math.cos(a) * 0.45, h - 0.1 + i * 0.5, Math.sin(a) * 0.45)); } g.scale.setScalar(s); return g;
}
export function bush(r, tone, random) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = solid(new THREE.IcosahedronGeometry(r * (0.6 + random() * 0.35), 1), new THREE.Color(tone).multiplyScalar(0.8 + random() * 0.35).getHex(), { flatShading: true }); m.scale.y = 0.75; g.add(at(m, (i - 1) * r * 0.7, r * 0.35, (random() - 0.5) * r * 0.5)); } return g; }
export function glowcap(s, tone = 0x8fd8e8) { const g = new THREE.Group(), cap = solid(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), tone, glow(tone, 0.8)); cap.scale.y = 0.8; g.add(at(cyl(0.035, 0.05, 0.2, 7, 0xe8ead8), 0, 0.1, 0), at(cap, 0, 0.18, 0)); g.scale.setScalar(s); return g; }
// 숲 어귀의 그루터기: 여기서 도구를 고친다
export function stump() { const g = new THREE.Group(); g.add(at(cyl(0.62, 0.78, 0.55, 12, 0x7a5638), 0, 0.27, 0), at(cyl(0.56, 0.56, 0.03, 12, 0xd9b483), 0, 0.56, 0), at(cyl(0.3, 0.3, 0.035, 12, 0xc49a62), 0, 0.565, 0), at(lean(cyl(0.035, 0.035, 0.6, 6, 0x8a5a2e), 0, 0.5, 1.3), -0.1, 0.65, 0.1), at(box(0.24, 0.14, 0.14, 0x8d92a0), 0.2, 0.68, 0.04)); return g; }
// 두 나무가 굽어 만든 어귀. 앞이 +Z. 마을의 숲 어귀(thicket-view.js)와 빈터의 깊은 길이 함께 쓴다
export function buildGate(tone = 0x4d6b58, lit = true) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const t0 = i / 6, t1 = (i + 1) / 6, p = (t) => [s * (1.15 + 0.18 * Math.sin(t * 5)) * Math.cos(t * t * Math.PI / 2 * 0.98), 2.5 * Math.sin(t * Math.PI / 2)], [x0, y0] = p(t0), [x1, y1] = p(t1), m = cyl(0.2 - i * 0.022, 0.22 - i * 0.022, Math.hypot(x1 - x0, y1 - y0) + 0.08, 7, 0x6b5140); m.rotation.z = -Math.atan2(x1 - x0, y1 - y0); g.add(at(m, (x0 + x1) / 2, (y0 + y1) / 2, 0)); }
  for (const [x, y, r] of [[-1.35, 1.7, 0.5], [1.35, 1.75, 0.52], [-0.75, 2.5, 0.56], [0.7, 2.55, 0.54], [0, 2.85, 0.5]]) { const m = solid(new THREE.IcosahedronGeometry(r, 1), tone, { flatShading: true }); m.scale.set(1.15, 0.7, 0.8); g.add(at(m, x, y, -0.12)); }
  if (lit) for (const [x, z, k] of [[-0.95, 0.35, 1.2], [-1.2, 0.5, 0.8], [1.0, 0.32, 1.1], [1.28, 0.42, 0.7]]) g.add(at(glowcap(k), x, 0, z)); return g;
}
// 등불: 손에 드는 것. 손잡이가 0 에 있다
export function buildLantern(level = 0) {
  const g = new THREE.Group(), brass = [0xb98a52, 0xd9b45c, 0xf4d06a][level]; g.add(at(solid(new THREE.TorusGeometry(0.09, 0.014, 5, 14), brass), 0, -0.07, 0), at(cyl(0.05, 0.13, 0.08, 6, brass), 0, -0.18, 0), at(cyl(0.11, 0.11, 0.2, 6, 0xffe2a0, glow(0xffb84a, 1)), 0, -0.31, 0), at(cyl(0.13, 0.11, 0.05, 6, brass), 0, -0.43, 0)); g.scale.setScalar(1.35); const out = new THREE.Group(); out.add(g); return bake(out);
}

// ---- 만든 것 ----
function shadeLantern() {
  const g = new THREE.Group(); g.add(at(cyl(0.2, 0.24, 0.06, 12, 0x5a4a6a), 0, 0.03, 0), at(cyl(0.02, 0.026, 0.92, 7, 0x6b5140), -0.14, 0.5, 0), at(lean(cyl(0.016, 0.016, 0.3, 6, 0x6b5140), 0, 0, Math.PI / 2), 0, 0.95, 0));
  g.add(at(cyl(0.05, 0.13, 0.08, 8, 0x4b4470), 0.1, 0.84, 0), at(cyl(0.12, 0.12, 0.24, 8, 0xcfc4ff, glow(0x8f7ff0, 0.8)), 0.1, 0.68, 0), at(cyl(0.13, 0.09, 0.05, 8, 0x4b4470), 0.1, 0.54, 0));
  const hare = egg(0.05, 0x4b4470, 1, 0.9, 0.4); g.add(at(hare, 0.1, 0.66, 0.115)); for (const s of [-1, 1]) g.add(at(egg(0.014, 0x4b4470, 1, 3, 0.7), 0.1 + s * 0.02, 0.735, 0.118)); return g;
}
function moonMobile() {
  const g = new THREE.Group(); g.add(at(cyl(0.18, 0.22, 0.05, 12, 0x6b5a86), 0, 0.025, 0), at(cyl(0.017, 0.022, 0.96, 7, 0x8a78a8), 0, 0.5, 0)); g.add(at(lean(cyl(0.012, 0.012, 0.44, 6, 0xc9bfe8), 0, 0, Math.PI / 2), 0, 0.97, 0));
  const moon = new THREE.Shape(); moon.absarc(0, 0, 0.11, 0.6, Math.PI * 2 - 0.6, false); moon.absarc(0.07, 0, 0.075, Math.PI * 2 - 0.95, 0.95, true); const m = solid(new THREE.ExtrudeGeometry(moon, { depth: 0.03, bevelEnabled: false, curveSegments: 12 }), 0xfff0b8, glow(0xf2cf6a, 0.6)); g.add(at(m, -0.19, 0.6, -0.015));
  for (const [x, y, r] of [[0.2, 0.68, 0.055], [0.1, 0.45, 0.04]]) { const s = solid(new THREE.OctahedronGeometry(r), 0xe6ecff, { flatShading: true, ...glow(0xa9b8ff, 0.7) }); g.add(at(s, x, y, 0), at(cyl(0.003, 0.003, 0.97 - y, 4, 0xe6ecff), x, (0.97 + y) / 2, 0)); } g.add(at(cyl(0.003, 0.003, 0.26, 4, 0xe6ecff), -0.19, 0.84, 0)); return g;
}
function hornStand() {
  const g = new THREE.Group(), horn = glow(0x9fb4ff, 0.6), limb = (x0, y0, x1, y1, r) => { const m = cyl(r * 0.6, r, Math.hypot(x1 - x0, y1 - y0), 6, 0xdfe6ff, horn); m.rotation.z = -Math.atan2(x1 - x0, y1 - y0); return at(m, (x0 + x1) / 2, (y0 + y1) / 2, 0); };
  g.add(at(box(0.5, 0.08, 0.28, 0x6b5140), 0, 0.04, 0), at(rock(0.13, 0x8d8aa0, 1.2, 0.8, 0.9), 0, 0.1, 0)); for (const s of [-1, 1]) for (const [a, b, c, d, r] of [[0.02, 0.16, 0.16, 0.42, 0.032], [0.16, 0.42, 0.2, 0.8, 0.028], [0.16, 0.42, 0.36, 0.56, 0.022], [0.19, 0.64, 0.33, 0.84, 0.02]]) g.add(limb(s * a, b, s * c, d, r));
  g.add(at(starStone(0.07), 0, 0.3, 0.04)); return g;
}
const BUILD = { shade_lantern: shadeLantern, moon_mobile: moonMobile, horn_stand: hornStand };
// 바닥 아래로 조금 내려간 모양은 땅 위로 올린다
export function buildWoodGood(id) { const g = bake(BUILD[id]()), low = new THREE.Box3().setFromObject(g).min.y; if (low < 0) g.children.forEach((o) => { o.position.y -= low; }); return g; }
