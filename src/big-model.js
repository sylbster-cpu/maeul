// 장터의 큰 물건 여섯(2026-12-25). 앞면은 +Z 를 본다. 크기 1 일 때 parts.js 의 bounds 안에 든다(test/market.test.mjs)
import * as THREE from './three.js';
import { at, ball, box, cyl, solid } from './model-kit.js';

const TAU = Math.PI * 2, pick = (list, i) => list[i % list.length];
const rock = (r, tone) => solid(new THREE.DodecahedronGeometry(r, 0), tone, { roughness: 0.95, flatShading: true });
const flat = (shape, tone) => solid(new THREE.ShapeGeometry(shape), tone, { side: THREE.DoubleSide });
// 꽃 한 송이: 꽃잎 다섯과 노란 속
function bloom(tone, r) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const p = ball(1, tone, {}, 5, 3); p.scale.set(r * 0.62, r * 0.3, r * 0.62); g.add(at(p, Math.cos(i / 5 * TAU) * r * 0.6, 0, Math.sin(i / 5 * TAU) * r * 0.6)); }
  g.add(at(ball(r * 0.36, 0xf4c64a, {}, 5, 3), 0, r * 0.2, 0)); return g;
}
// 석등: 팔각 받침 위의 불 켜진 돌집
function stoneLantern() {
  const g = new THREE.Group(), stone = 0xa3a69d, dark = 0x868a82, rough = { roughness: 0.95, flatShading: true };
  g.add(at(cyl(0.3, 0.34, 0.1, 8, dark, rough), 0, 0.05, 0), at(cyl(0.2, 0.28, 0.1, 8, stone, rough), 0, 0.15, 0), at(cyl(0.1, 0.13, 0.42, 8, stone, rough), 0, 0.41, 0), at(cyl(0.27, 0.17, 0.12, 8, stone, rough), 0, 0.68, 0));
  g.add(at(box(0.26, 0.26, 0.26, 0xffd98a, { emissive: 0xffc25a, emissiveIntensity: 0.9 }), 0, 0.87, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(box(0.08, 0.28, 0.08, stone, rough), x * 0.12, 0.88, z * 0.12));
  for (const y of [0.76, 1.0]) g.add(at(box(0.33, 0.05, 0.33, dark, rough), 0, y, 0));
  const roof = solid(new THREE.ConeGeometry(0.4, 0.2, 8), dark, rough); roof.rotation.y = TAU / 16; g.add(at(roof, 0, 1.12, 0), at(cyl(0.05, 0.07, 0.06, 8, stone, rough), 0, 1.23, 0), at(ball(0.06, stone, rough, 8, 6), 0, 1.3, 0));
  for (const [x, z, r] of [[-0.3, 0.24, 0.05], [0.31, 0.2, 0.06]]) g.add(at(rock(r, 0x7fa05a), x, 0.04, z));
  return g;
}
// 병풍(두 칸): 네 폭에 산과 달과 매화
function foldingScreen() {
  const g = new THREE.Group(), W = 0.47, H = 1.3;
  for (let i = 0; i < 4; i++) {
    const fold = new THREE.Group(); fold.position.set(-0.69 + i * 0.46, 0, 0); fold.rotation.y = i % 2 ? -0.32 : 0.32; g.add(fold);
    fold.add(at(box(W, H, 0.035, 0x5a3322), 0, H / 2 + 0.03, 0), at(box(W - 0.06, H - 0.12, 0.012, 0xf6ecd0), 0, H / 2 + 0.05, 0.02), at(box(W - 0.06, 0.16, 0.014, 0x8f3f38), 0, 0.17, 0.022));
    const z = 0.029, hill = (y, h, tone, dz) => { const s = new THREE.Shape(), l = -(W - 0.08) / 2, r = -l; s.moveTo(l, 0); s.lineTo(l, h * (i % 2 ? 0.9 : 0.35)); s.quadraticCurveTo(0, h * 1.35, r, h * (i % 2 ? 0.35 : 0.9)); s.lineTo(r, 0); s.closePath(); fold.add(at(flat(s, tone), 0, y, z + dz)); };
    hill(0.26, 0.46, 0xa9bfb4, 0); hill(0.26, 0.26, 0x6f9180, 0.003);
    if (i === 2) { const moon = solid(new THREE.CircleGeometry(0.08, 18), 0xe9b84c, { side: THREE.DoubleSide }); fold.add(at(moon, 0.03, 1.08, z)); }
    if (i === 0) { const bough = box(0.3, 0.018, 0.008, 0x5b4030); bough.rotation.z = 0.7; fold.add(at(bough, -0.03, 0.98, z)); for (const [x, y] of [[-0.1, 0.92], [0.0, 1.02], [0.06, 1.1], [-0.02, 0.95], [0.1, 1.05]]) fold.add(at(ball(0.024, 0xd9645f, {}, 6, 5), x, y, z)); }
  }
  return g;
}
// 꽃수레(두 칸): 바퀴 달린 수레에 가득 실은 꽃
function flowerCart() {
  const g = new THREE.Group(), wood = 0xb98a54, dark = 0x7a5234;
  g.add(at(box(1.3, 0.07, 0.6, wood), -0.08, 0.46, 0));
  for (const z of [-0.28, 0.28]) g.add(at(box(1.3, 0.18, 0.04, pick([0xc99f6b, 0xd3ab76], z > 0 ? 1 : 0)), -0.08, 0.57, z));
  for (const x of [-0.71, 0.55]) g.add(at(box(0.04, 0.18, 0.56, 0xc99f6b), x, 0.57, 0));
  for (const z of [-0.36, 0.36]) {
    const wheel = new THREE.Group(); wheel.position.set(-0.3, 0.3, z); g.add(wheel); wheel.add(solid(new THREE.TorusGeometry(0.27, 0.03, 6, 18), dark));
    for (let i = 0; i < 4; i++) { const spoke = box(0.52, 0.03, 0.03, 0x94602f); spoke.rotation.z = i * Math.PI / 4; wheel.add(spoke); } wheel.add(ball(0.05, 0xe9b84c, {}, 8, 6));
    const grip = cyl(0.022, 0.022, 0.5, 6, dark); grip.rotation.z = Math.PI / 2 - 0.25; g.add(at(grip, 0.7, 0.53, z * 0.7), at(box(0.05, 0.44, 0.05, dark), 0.44, 0.22, z * 0.7));
  }
  const tones = [0xe0604f, 0xf4f0e4, 0xe79ab0, 0x8f7cc8, 0xf2c14b];
  for (let i = 0; i < 18; i++) {
    const x = -0.6 + (i % 6) * 0.21, z = -0.19 + Math.floor(i / 6) * 0.19, y = 0.72 + ((i * 7) % 5) * 0.035;
    const leaf = ball(0.1, pick([0x5f9150, 0x74a45c], i), { flatShading: true }, 5, 4); g.add(at(leaf, x, y - 0.07, z)); const b = bloom(pick(tones, i * 3 + Math.floor(i / 6)), 0.085); b.rotation.set(0.35, i, 0); g.add(at(b, x, y + 0.04, z));
  }
  return g;
}
// 그네(두 칸): 통나무 틀에 매단 널. 가로대는 앉은 사람의 머리(2.1)보다 높다
function swing() {
  const g = new THREE.Group(), wood = 0x9a7449, rope = 0xd9c08e, H = 2.34;
  for (const x of [-0.86, 0.86]) {
    for (const s of [-1, 1]) { const leg = cyl(0.045, 0.055, H + 0.04, 7, wood); leg.rotation.x = s * -0.155; g.add(at(leg, x, H / 2, s * 0.18)); }
    g.add(at(box(0.06, 0.06, 0.46, 0x7d5733), x, 0.62, 0), at(ball(0.075, 0x7d5733, {}, 8, 6), x, H, 0));
  }
  const beam = cyl(0.05, 0.05, 1.84, 8, 0x8e6338); beam.rotation.z = Math.PI / 2; g.add(at(beam, 0, H - 0.02, 0));
  for (const x of [-0.71, 0.71]) g.add(at(cyl(0.014, 0.014, H - 0.46, 5, rope), x, (H + 0.46) / 2, 0), at(cyl(0.05, 0.05, 0.05, 8, 0xb8574b), x, H - 0.05, 0));
  g.add(at(box(1.5, 0.05, 0.36, 0xc99f6b), 0, 0.46, 0), at(box(1.16, 0.035, 0.3, 0xe7c98a, { roughness: 0.95 }), 0, 0.5, 0));
  for (let i = 0; i < 9; i++) { const x = -0.72 + i * 0.18; g.add(at(ball(0.07, pick([0x5f9150, 0x74a45c], i), { flatShading: true }, 6, 5), x, H + 0.03, (i % 2 ? 1 : -1) * 0.02)); if (i % 2) { const b = bloom(pick([0xf4f0e4, 0xe79ab0], i >> 1), 0.05); b.rotation.x = 1.2; g.add(at(b, x, H + 0.02, 0.08)); } }
  return g;
}
// 뜰 연못(네 칸): 돌로 두른 물에 연꽃과 잉어
function gardenPond() {
  const g = new THREE.Group(), water = cyl(0.8, 0.8, 0.05, 28, 0x4f93a8, { roughness: 0.18 }); g.add(at(water, 0, 0.09, 0), at(cyl(0.86, 0.9, 0.07, 24, 0x6f7a68), 0, 0.035, 0));
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, s = rock(1, pick([0x9a9d95, 0x83877f, 0xa9a99c, 0x8d928a], i)); s.scale.set(0.15 + (i % 3) * 0.012, 0.09 + (i * 5 % 4) * 0.012, 0.12); s.rotation.y = -a + Math.PI / 2; g.add(at(s, Math.cos(a) * 0.82, 0.1, Math.sin(a) * 0.82)); }
  for (const [x, z, r] of [[-0.35, -0.2, 0.19], [-0.12, -0.42, 0.14], [0.42, 0.28, 0.17], [0.3, 0.5, 0.11]]) { const pad = solid(new THREE.CylinderGeometry(r, r, 0.014, 14, 1, false, 0.3, TAU - 0.6), 0x5f9150); g.add(at(pad, x, 0.124, z)); }
  for (const [x, z, r] of [[-0.35, -0.2, 0.13], [0.42, 0.28, 0.1]]) for (const [n, s, lift] of [[7, 1, 0.5], [5, 0.62, 0.95]]) for (let i = 0; i < n; i++) { const a = i / n * TAU, p = ball(1, s === 1 ? 0xf0a3b8 : 0xfbd9e0, {}, 6, 5); p.scale.set(r * 0.62 * s, r * 0.18, r * 0.34 * s); p.rotation.set(0, -a, lift, 'YXZ'); g.add(at(p, x + Math.cos(a) * r * 0.5 * s, 0.16 + (1 - s) * 0.05, z + Math.sin(a) * r * 0.5 * s)); }
  for (const [x, z, turn, tone] of [[0.1, 0.0, 0.5, 0xe8743c], [-0.2, 0.36, 2.6, 0xf4ead2]]) { const fish = new THREE.Group(), body = ball(1, tone, {}, 10, 6), tail = solid(new THREE.ConeGeometry(0.05, 0.1, 4), tone); body.scale.set(0.15, 0.018, 0.05); tail.scale.z = 0.25; tail.rotation.set(Math.PI / 2, 0, Math.PI / 2); fish.add(body, at(tail, -0.17, 0, 0)); fish.rotation.y = turn; g.add(at(fish, x, 0.118, z)); }
  for (const [x, z, h] of [[-0.72, 0.5, 0.5], [-0.8, 0.38, 0.4], [-0.62, 0.62, 0.36]]) { const reed = cyl(0.01, 0.014, h, 5, 0x6d8f4e); reed.rotation.z = x * -0.12; g.add(at(reed, x, 0.1 + h / 2, z), at(cyl(0.022, 0.022, 0.1, 6, 0x7a4a30), x, 0.1 + h * 0.92, z)); }
  return g;
}
// 덩굴 정자(아홉 칸): 성긴 지붕에 덩굴과 꽃이 늘어지고 앞에 긴 자리가 있다. 지붕 틈으로 앉은 사람이 보인다
function vinePavilion() {
  const g = new THREE.Group(), post = 0x9a7449, beam = 0x8e6338, H = 2.1;
  g.add(at(box(2.8, 0.06, 2.8, 0xb9b6a4, { roughness: 0.95 }), 0, 0.03, 0));
  for (let i = 0; i < 9; i++) g.add(at(box(0.27, 0.03, 2.6, i % 2 ? 0xc99f6b : 0xbf9360), -1.2 + i * 0.3, 0.075, 0));
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) g.add(at(box(0.14, H, 0.14, post), x, H / 2 + 0.06, z), at(box(0.24, 0.12, 0.24, 0x83877f, { roughness: 0.95 }), x, 0.12, z));
  for (const s of [-1.2, 1.2]) g.add(at(box(2.76, 0.12, 0.1, beam), 0, H + 0.1, s), at(box(0.1, 0.12, 2.76, beam), s, H + 0.1, 0));
  for (let i = 0; i < 6; i++) g.add(at(box(0.06, 0.08, 2.84, pick([0xa8794a, 0xb98a54], i)), -1.15 + i * 0.46, H + 0.2, 0));
  // 뒤와 옆의 낮은 난간, 앞의 긴 자리
  for (const s of [-1, 1]) { g.add(at(box(0.06, 0.06, 2.3, beam), s * 1.2, 0.72, 0)); for (let i = 0; i < 5; i++) g.add(at(box(0.05, 0.6, 0.05, post), s * 1.2, 0.4, -0.9 + i * 0.45)); }
  g.add(at(box(2.3, 0.06, 0.06, beam), 0, 0.72, -1.2)); for (let i = 0; i < 5; i++) g.add(at(box(0.05, 0.6, 0.05, post), -0.9 + i * 0.45, 0.4, -1.2));
  g.add(at(box(2.1, 0.07, 0.46, 0xc99f6b), 0, 0.5, 0.72)); for (const x of [-0.92, 0, 0.92]) g.add(at(box(0.08, 0.4, 0.38, beam), x, 0.28, 0.72)); for (const x of [-0.7, 0, 0.7]) g.add(at(box(0.5, 0.05, 0.4, pick([0xb8574b, 0xe7c98a], x === 0 ? 1 : 0), { roughness: 0.95 }), x, 0.555, 0.72));
  // 덩굴: 지붕 가장자리를 따라 돌고, 기둥 둘을 타고 내려온다. 가운데는 비운다
  const leaf = (x, y, z, r, i) => g.add(at(ball(r, pick([0x5f9150, 0x74a45c, 0x4f8148], i), { flatShading: true }, 6, 5), x, y, z));
  for (let i = 0; i < 28; i++) { const t = i / 28 * 4, side = Math.floor(t), k = (t - side) * 2.5 - 1.25, [x, z] = [[k, -1.25], [1.25, k], [-k, 1.25], [-1.25, -k]][side]; leaf(x, H + 0.22 + (i * 3 % 4) * 0.02, z, 0.14 + (i % 3) * 0.02, i); }
  for (let i = 0; i < 8; i++) { leaf(-1.2 + Math.sin(i * 1.9) * 0.09, H - i * 0.2, 1.2 + Math.cos(i * 1.9) * 0.09, 0.085, i); leaf(1.2 + Math.sin(i * 2.1) * 0.09, H - i * 0.2, -1.2 + Math.cos(i * 2.1) * 0.09, 0.085, i + 1); }
  for (let i = 0; i < 10; i++) { const side = i % 2 ? 1 : -1, x = i < 6 ? -1 + (i >> 1) * 1 : side * 1.27, z = i < 6 ? side * 1.27 : -0.5 + ((i - 6) >> 1) * 1; for (let k = 0; k < 4; k++) g.add(at(ball(0.075 - k * 0.014, k % 2 ? 0xa994dc : 0x8f7cc8, {}, 5, 4), x, H + 0.06 - k * 0.09, z)); }
  return g;
}
export const BIG_BUILD = Object.freeze({ stone_lantern: stoneLantern, folding_screen: foldingScreen, flower_cart: flowerCart, swing, garden_pond: gardenPond, vine_pavilion: vinePavilion });
