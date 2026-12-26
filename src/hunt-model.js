// 깊은 숲의 모양(2026-12-26, 사냥): 산토끼, 사슴(수사슴, 암사슴, 새끼), 활과 화살, 꾸러미, 숲의 덤불과 풀, 마른 잎, 발자국. 모델 파일 없이 코드로 그린다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다. 앞이 +Z, 바닥이 0
import * as THREE from './three.js';
import { solid, at, box, cyl, ball, bake } from './model-kit.js';

const egg = (r, color, sx, sy, sz, n = 12) => { const m = ball(r, color, {}, n, Math.round(n * 0.75)); m.scale.set(sx, sy, sz); return m; };
const lean = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const cone = (r, h, color, n = 8) => solid(new THREE.ConeGeometry(r, h, n), color);
const dot = (r, color) => solid(new THREE.SphereGeometry(r, 8, 6), color, { roughness: 0.3 });
// 두 점을 잇는 둥근 막대
const limb = (a, b, r0, r1, color) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = cyl(r1, r0, d.length(), 7, color); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };
// 관절 하나: 그 자리를 가운데로 돌아가는 덩어리
function joint(parent, x, y, z, parts) { const g = new THREE.Group(), raw = new THREE.Group(); raw.add(...parts); g.add(bake(raw)); g.position.set(x, y, z); parent.add(g); return g; }

const HARE = { fur: 0xa88562, dark: 0x7b5d43, pale: 0xf1e4cf, tip: 0x3d2c22, ear: 0xe3b29a };
function hare() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const c = HARE;
  joint(body, 0, 0, 0, [at(egg(0.25, c.fur, 0.92, 0.95, 1.3), 0, 0.3, -0.08), at(egg(0.2, c.pale, 0.86, 0.7, 1.2), 0, 0.22, 0), at(egg(0.1, c.pale, 1, 1, 0.9), 0, 0.33, -0.41), at(egg(0.15, c.dark, 0.62, 1, 1.2), 0.17, 0.24, -0.2), at(egg(0.15, c.dark, 0.62, 1, 1.2), -0.17, 0.24, -0.2)]);
  const neck = new THREE.Group(); neck.position.set(0, 0.42, 0.2); body.add(neck);
  joint(neck, 0, 0, 0, [at(egg(0.17, c.fur, 0.94, 0.95, 1.08), 0, 0.09, 0.08), at(egg(0.095, c.pale, 1.15, 0.8, 0.9), 0, 0.03, 0.2), at(egg(0.024, 0xc77f78, 1.2, 0.8, 0.8), 0, 0.075, 0.275), at(dot(0.032, 0x2a1d16), 0.125, 0.125, 0.15), at(dot(0.032, 0x2a1d16), -0.125, 0.125, 0.15)]);
  const ears = [-1, 1].map((s) => joint(neck, s * 0.065, 0.22, 0.02, [at(egg(0.062, c.fur, 0.85, 3, 0.5), 0, 0.17, 0), at(egg(0.04, c.ear, 0.8, 3.1, 0.4), 0, 0.17, 0.018), at(egg(0.036, c.tip, 1, 1.1, 0.7), 0, 0.335, 0)]));
  const legs = [[-0.11, 0.18, 0], [0.11, 0.18, 0], [-0.15, -0.2, 1], [0.15, -0.2, 1]].map(([x, z, back]) => joint(body, x, 0.17, z, back ? [at(egg(0.065, c.dark, 0.8, 0.6, 2), 0, -0.12, 0.05)] : [at(cyl(0.04, 0.036, 0.16, 7, c.fur), 0, -0.07, 0), at(egg(0.045, c.pale, 0.9, 0.6, 1.4), 0, -0.14, 0.03)]));
  root.scale.setScalar(1.3); return { root, body, neck, ears, legs, top: 1.35 };
}
const DEER = { fur: 0xc08a55, dark: 0x8a5f3c, pale: 0xf6ead3, nose: 0x3a2a22, horn: 0xa88a64 };
function antler(s) {
  const c = DEER.horn, up = (a, b, r) => limb([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], r, r * 0.6, c);
  return [up([0, 0, 0], [0.13, 0.2, -0.1], 0.03), up([0.13, 0.2, -0.1], [0.26, 0.42, -0.1], 0.027), up([0.26, 0.42, -0.1], [0.24, 0.66, -0.02], 0.022), up([0.09, 0.13, -0.06], [0.15, 0.25, 0.12], 0.02), up([0.2, 0.32, -0.1], [0.36, 0.44, 0.03], 0.019)];
}
function deer(who) {
  const root = new THREE.Group(), body = new THREE.Group(), c = DEER; root.add(body); const spots = [], young = who === 'fawn';
  for (const [x, y, z] of [[0.17, 1.03, 0.06], [0.2, 0.95, -0.12], [0.16, 1.05, -0.24], [0.21, 0.92, -0.38], [0.1, 1.11, -0.08], [0.09, 1.11, -0.4]]) for (const s of [-1, 1]) spots.push(at(egg(0.032, c.pale, 1, 1, 1, 7), s * x, y, z));
  joint(body, 0, 0, 0, [at(egg(0.27, c.fur, 0.86, 0.88, 1.65), 0, 0.88, -0.14), at(egg(0.21, c.pale, 0.84, 0.72, 1.6), 0, 0.77, -0.13), at(egg(0.2, c.fur, 0.86, 1.05, 0.95), 0, 0.92, 0.2), at(egg(0.12, c.pale, 0.9, 1.15, 0.65), 0, 0.92, -0.56), at(lean(egg(0.05, c.dark, 0.9, 1.9, 0.6), 0.5), 0, 0.98, -0.61), ...spots]);
  const neck = new THREE.Group(); neck.position.set(0, 1.0, 0.26); body.add(neck);
  joint(neck, 0, 0, 0, [limb([0, -0.08, -0.03], [0, 0.4, 0.2], 0.135, 0.085, c.fur), limb([0, -0.08, 0.06], [0, 0.3, 0.22], 0.08, 0.05, c.pale), at(egg(0.125, c.fur, 0.92, 0.95, 1.15), 0, 0.46, 0.27), at(lean(egg(0.078, c.fur, 0.9, 0.85, 1.5), 0.25), 0, 0.42, 0.41), at(egg(0.055, c.pale, 1.05, 0.7, 1.1), 0, 0.375, 0.45), at(egg(0.034, c.nose, 1.15, 0.8, 0.7), 0, 0.42, 0.525), at(dot(0.028, 0x241812), 0.1, 0.49, 0.33), at(dot(0.028, 0x241812), -0.1, 0.49, 0.33), ...(who === 'stag' ? [-1, 1].flatMap((s) => { const g = new THREE.Group(); g.add(...antler(s)); g.position.set(s * 0.055, 0.56, 0.24); return [g]; }) : [])]);
  const ears = [-1, 1].map((s) => joint(neck, s * 0.1, 0.52, 0.2, [at(lean(egg(0.05, c.fur, 0.95, 2.1, 0.5), 0, 0, -s * 1.05), s * 0.085, 0.045, 0), at(lean(egg(0.03, c.pale, 0.9, 2.2, 0.4), 0, 0, -s * 1.05), s * 0.085, 0.045, 0.014)]));
  const legs = [[-0.13, 0.2], [0.13, 0.2], [-0.13, -0.42], [0.13, -0.42]].map(([x, z]) => joint(body, x, 0.76, z, [limb([0, 0.05, 0], [0, -0.36, 0.015], 0.075, 0.042, c.fur), limb([0, -0.34, 0.015], [0, -0.7, 0], 0.036, 0.03, c.dark), at(cyl(0.036, 0.046, 0.07, 7, c.nose), 0, -0.725, 0.01)]));
  const s = young ? 0.72 : who === 'doe' ? 1.12 : 1.22; root.scale.setScalar(s); if (young) neck.scale.setScalar(1.16); return { root, body, neck, ears, legs, top: (who === 'stag' ? 2.25 : 1.75) * s };
}
export const buildPrey = (who) => (who === 'hare' ? hare() : deer(who));

// 몸짓. a: 규칙의 짐승 하나(prey.js), v: 화면이 들고 있는 { head, ear, swing } 의 부드러운 값
export function posePrey(m, a, v, dt, t, calm) {
  const hareLike = a.who === 'hare', moving = a.state === 'flee' || !!a.to, fast = a.state === 'flee', down = a.state === 'calm' && !a.to;
  // 고개: 풀을 뜯거나 물을 마실 때 숙인다. 고개를 들기 조금 전에 귀가 먼저 선다
  const left = a.long - a.t, head = down && (a.act === 'graze' || a.act === 'drink') ? 1 : down && a.act === 'wash' ? 0.45 : 0, alert = a.state === 'look' || a.act === 'listen' || a.act === 'stand', prick = alert || (down && left < 0.6) ? 1 : 0;
  const k = 1 - Math.exp(-dt * 9); v.head += (head - v.head) * k; v.ear += (prick - v.ear) * (1 - Math.exp(-dt * 16)); v.up = (v.up || 0) + ((hareLike && down && a.act === 'stand' ? 1 : 0) - (v.up || 0)) * k; v.go = (v.go || 0) + (Number(moving) - (v.go || 0)) * k;
  v.phase = (v.phase || a.no) + dt * (fast ? 13 : hareLike ? 9 : 6.5) * v.go; const s = Math.sin(v.phase), hop = calm ? 0 : Math.abs(s) * v.go, nibble = calm ? 0 : v.head * Math.sin(t * 9 + a.no) * 0.05, wash = down && a.act === 'wash' && !calm ? Math.sin(t * 7) * 0.12 : 0;
  m.body.position.y = hop * (hareLike ? (fast ? 0.3 : 0.12) : fast ? 0.34 : 0.03); m.body.rotation.x = (hareLike || fast ? -s * 0.16 * v.go * (calm ? 0 : 1) : 0) - v.up * 0.62;
  if (hareLike) { m.neck.rotation.x = v.head * 0.75 + nibble + wash + v.up * 0.6; m.neck.position.y = 0.42 - v.head * 0.09; } else { m.neck.rotation.x = v.head * 1.85 + nibble + (fast ? 0.25 : 0); }
  m.ears.forEach((e, i) => { const side = i ? 1 : -1, turn = down && !alert && !calm ? Math.sin(t * 1.7 + a.no + i * 2) * 0.12 : 0; if (hareLike) e.rotation.set(-0.95 + v.ear * 1.05 - (fast ? 0.35 : 0) + turn, 0, -side * (0.22 - v.ear * 0.1)); else e.rotation.set(-0.15 + turn, side * (0.5 - v.ear * 0.7), side * (-0.25 + v.ear * 0.6)); });
  m.legs.forEach((l, i) => { const back = i > 1, pair = hareLike || fast ? (back ? Math.PI * 0.8 : 0) : i === 0 || i === 3 ? 0 : Math.PI; l.rotation.x = Math.sin(v.phase + pair) * (fast ? 0.9 : 0.45) * v.go * (calm ? 0.5 : 1) + (back ? 1 : hareLike ? -1 : 0) * v.up * 0.5 + (hareLike && !back && wash ? -0.9 : 0); });
}

// ---- 도구와 꾸러미 ----
// 활: 손에 쥐는 곳이 0 이고 앞(+Z)으로 쏜다. draw(0~1): 시위를 당긴 만큼 휜다
export function buildBow() {
  const g = new THREE.Group(), wood = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.52, -0.16], [0, -0.42, -0.02], [0, -0.2, 0.05], [0, 0, 0.02], [0, 0.2, 0.05], [0, 0.42, -0.02], [0, 0.52, -0.16]].map((p) => new THREE.Vector3(...p))), 26, 0.026, 6), new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.7 })), grip = cyl(0.036, 0.036, 0.15, 8, 0x5c3a22);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.52, -0.16), new THREE.Vector3(0, 0, -0.16), new THREE.Vector3(0, -0.52, -0.16)]), new THREE.LineBasicMaterial({ color: 0xfff6dc })), shaft = buildArrow(); g.add(wood, at(grip, 0, 0, 0.02), line, shaft); wood.castShadow = false;
  g.userData.draw = (k) => { line.geometry.attributes.position.setZ(1, -0.16 - k * 0.42); line.geometry.attributes.position.needsUpdate = true; shaft.visible = k > 0.02; shaft.position.z = 0.34 - k * 0.42; wood.scale.set(1, 1 - k * 0.08, 1 + k * 0.5); }; g.userData.draw(0); return g;
}
export function buildArrow() { const g = new THREE.Group(); g.add(lean(at(cyl(0.012, 0.012, 0.9, 5, 0xd9b483), 0, 0, 0), Math.PI / 2), lean(at(cone(0.032, 0.09, 0x8d92a0, 6), 0, 0, 0.48), Math.PI / 2)); for (const a of [0, 2.09, 4.19]) { const f = box(0.006, 0.06, 0.15, 0xf4efe2); f.position.set(Math.sin(a) * 0.035, Math.cos(a) * 0.035, -0.38); f.rotation.z = -a; g.add(f); } const out = bake(g); out.children.forEach((m) => { m.castShadow = false; }); return out; }
// 낙엽 위에 남는 꾸러미
export function buildBundle(big = false) { const g = new THREE.Group(), s = big ? 1.35 : 1; for (let i = 0; i < 7; i++) { const a = i * 0.9; g.add(at(lean(egg(0.13, [0xd98a3c, 0xc9692f, 0xe3b04b][i % 3], 1, 0.16, 0.62, 7), 0, a), Math.sin(a) * 0.3, 0.03, Math.cos(a) * 0.3)); } g.add(at(egg(0.23, 0xcaa06a, 1.1, 0.86, 1), 0, 0.2, 0), at(cyl(0.05, 0.1, 0.12, 8, 0xcaa06a), 0, 0.42, 0), at(solid(new THREE.TorusGeometry(0.065, 0.022, 6, 12), 0x8a4b2a), 0, 0.385, 0)); g.children.at(-1).rotation.x = Math.PI / 2; g.scale.setScalar(s); const out = new THREE.Group(); out.add(g); return bake(out); }

// ---- 숲 ----
export function dayTree(s, tone, random) {
  const g = new THREE.Group(), h = 2.3 + random() * 1.1, bent = (random() - 0.5) * 0.12; g.add(at(lean(cyl(0.17, 0.31, h, 7, 0x7a5638), bent, 0, bent), 0, h / 2, 0)); for (let i = 0; i < 3; i++) { const a = random() * 6.28; g.add(at(lean(cone(0.1, 0.5, 0x6d4c33, 5), 0, -a, 1.15), Math.cos(a) * 0.27, 0.1, Math.sin(a) * 0.27)); }
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + random(), r = 0.98 - i * 0.15 + random() * 0.15, m = solid(new THREE.IcosahedronGeometry(r, 1), new THREE.Color(tone).multiplyScalar(0.86 + random() * 0.28).getHex(), { flatShading: true }); m.scale.y = 0.74; g.add(at(m, Math.cos(a) * 0.45, h + i * 0.48, Math.sin(a) * 0.45)); } g.scale.setScalar(s); return g;
}
// 몸을 숨기는 덤불과 풀. 가운데가 낮아 안에 선 사람의 머리가 보인다
export function cover(r, tone, random) {
  const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i * 1.05 + random() * 0.4, m = solid(new THREE.IcosahedronGeometry(r * (0.34 + random() * 0.1), 1), new THREE.Color(tone).multiplyScalar(0.78 + random() * 0.34).getHex(), { flatShading: true }); m.scale.y = 0.95; g.add(at(m, Math.sin(a) * r * 0.72, r * 0.26, Math.cos(a) * r * 0.72)); }
  for (let i = 0; i < 16; i++) { const a = random() * 6.28, d = r * (0.2 + random() * 0.75), h = 0.5 + random() * 0.35; g.add(at(lean(cone(0.035, h, new THREE.Color(tone).multiplyScalar(1.05 + random() * 0.25).getHex(), 4), (random() - 0.5) * 0.4, 0, (random() - 0.5) * 0.4), Math.sin(a) * d, h / 2, Math.cos(a) * d)); } return g;
}
