// 장터에서 산 것과 주민이 준 것의 모양, 그리고 광장의 좌판(2026-12-24, 15단계). 모델 파일 없이 코드로 그린다. 앞면은 +Z 를 본다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다. 크기 1 일 때 parts.js 의 bounds 안에 든다(test/market.test.mjs)
// 조각마다 따로 그리면 광장의 그리기 수가 한도를 넘으므로(test/render-budget.mjs) 다 만든 뒤 bake 가 빛깔을 꼭짓점에 담아 한 덩어리로 합친다
import * as THREE from './three.js';

// 아래의 작은 도구와 bake 는 농원의 그림(care-model.js, care-view.js)도 함께 쓴다
export const solid = (geo, color, opts = {}) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  m.castShadow = true;
  return m;
};
export const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };
export const box = (w, h, d, color, opts) => solid(new THREE.BoxGeometry(w, h, d), color, opts);
export const cyl = (a, b, h, n, color, opts) => solid(new THREE.CylinderGeometry(a, b, h, n), color, opts);
export const ball = (r, color, opts, w = 10, h = 8) => solid(new THREE.SphereGeometry(r, w, h), color, opts);

// 묶음 안의 조각을 합친다. 윤이 나는 것과 스스로 빛나는 것만 따로 남는다. 양면 조각은 뒤집은 면을 하나 더 넣는다
const color = new THREE.Color(), normalMatrix = new THREE.Matrix3(), v = new THREE.Vector3();
export function bake(group) {
  const kinds = new Map(); group.updateMatrixWorld(true); const inverse = group.matrixWorld.clone().invert();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, glow = m.emissiveIntensity > 0 && m.emissive.getHex() !== 0, key = glow ? `glow:${m.emissive.getHex()}:${m.emissiveIntensity}` : m.roughness < 0.5 ? 'gloss' : 'plain';
    if (!kinds.has(key)) kinds.set(key, { position: [], normal: [], color: [], glow: glow ? m : null, gloss: key === 'gloss' });
    const out = kinds.get(key), geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); if (m.flatShading) geo.computeVertexNormals();
    const matrix = inverse.clone().multiply(o.matrixWorld), P = geo.attributes.position, N = geo.attributes.normal, C = m.vertexColors ? geo.attributes.color : null, flip = matrix.determinant() < 0; normalMatrix.getNormalMatrix(matrix); color.copy(m.color);
    const add = (back) => { for (let i = 0; i < P.count; i += 3) for (const k of back !== flip ? [0, 2, 1] : [0, 1, 2]) {
      v.fromBufferAttribute(P, i + k).applyMatrix4(matrix); out.position.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i + k).applyMatrix3(normalMatrix).normalize(); const s = back ? -1 : 1; out.normal.push(v.x * s, v.y * s, v.z * s); if (C) out.color.push(C.getX(i + k) * color.r, C.getY(i + k) * color.g, C.getZ(i + k) * color.b); else out.color.push(color.r, color.g, color.b); // 한 번 합친 것을 다시 합쳐도 빛깔이 남는다
    } };
    add(false); if (m.side === THREE.DoubleSide) add(true);
    geo.dispose(); o.geometry.dispose();
  });
  group.traverse((o) => o.material?.dispose()); group.clear();
  for (const { position, normal, color: tones, glow, gloss } of kinds.values()) {
    const geo = new THREE.BufferGeometry(); for (const [name, list] of [['position', position], ['normal', normal], ['color', tones]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: gloss ? 0.4 : 0.85, ...(glow ? { emissive: glow.emissive.clone(), emissiveIntensity: glow.emissiveIntensity } : {}) })); mesh.castShadow = true; group.add(mesh);
  }
  return group;
}

// 바람개비: 장대 끝의 네 날개. 날개마다 빛깔이 다르다
function pinwheel() {
  const g = new THREE.Group();
  g.add(at(cyl(0.16, 0.2, 0.06, 12, 0x8e6338), 0, 0.03, 0), at(cyl(0.022, 0.028, 0.95, 7, 0xd9b483), 0, 0.5, 0));
  const wheel = new THREE.Group(); wheel.position.set(0, 0.93, 0.05); wheel.rotation.z = 0.3; g.add(wheel);
  [0xe0604f, 0xf2c14b, 0x4f93b8, 0x6aa85a].forEach((color, i) => {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0.3, 0.02); shape.quadraticCurveTo(0.26, 0.2, 0.08, 0.24); shape.closePath();
    const wing = solid(new THREE.ShapeGeometry(shape), color, { side: THREE.DoubleSide, roughness: 0.6 });
    wing.rotation.set(0.12, -0.18, 0); const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; arm.add(wing); wheel.add(arm);
  });
  wheel.add(at(ball(0.035, 0xfff3d6), 0, 0, 0.03));
  return g;
}
// 돌탑: 납작한 돌 다섯을 쌓고 꼭대기에 작은 돌
function stoneTower() {
  const g = new THREE.Group(); let y = 0;
  [[0.3, 0.15], [0.25, 0.13], [0.21, 0.13], [0.16, 0.11], [0.11, 0.1], [0.06, 0.08]].forEach(([r, h], i) => {
    const stone = solid(new THREE.DodecahedronGeometry(1, 0), [0x9a9d95, 0x83877f, 0xa9a99c, 0x8d928a][i % 4], { roughness: 0.95, flatShading: true });
    stone.scale.set(r, h * 0.62, r * 0.88); stone.rotation.y = i * 1.3; g.add(at(stone, Math.sin(i * 2.4) * 0.02, y + h / 2, Math.cos(i * 1.7) * 0.02)); y += h * 0.92;
  });
  for (const [x, z] of [[-0.27, 0.16], [0.26, 0.18], [0.2, -0.22]]) { const s = solid(new THREE.DodecahedronGeometry(0.05, 0), 0x8d928a, { flatShading: true }); g.add(at(s, x, 0.03, z)); }
  return g;
}
// 솟대: 장대 셋 위에 앉은 나무 오리
function sotdae() {
  const g = new THREE.Group();
  g.add(at(solid(new THREE.SphereGeometry(0.28, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x8c7a58), 0, -0.02, 0));
  for (const [x, z, h, turn] of [[-0.12, 0, 1.15, 0.3], [0.13, -0.05, 0.92, -0.5], [0.03, 0.12, 0.72, 2.4]]) {
    g.add(at(cyl(0.018, 0.026, h, 6, 0x9a7449), x, h / 2, z));
    const bird = new THREE.Group(); bird.position.set(x, h + 0.03, z); bird.rotation.y = turn; g.add(bird);
    const body = ball(1, 0xc79a63); body.scale.set(0.12, 0.05, 0.05); bird.add(body);
    const neck = cyl(0.018, 0.024, 0.1, 6, 0xc79a63); neck.rotation.z = -0.35; bird.add(at(neck, 0.1, 0.06, 0));
    const head = ball(0.034, 0xb98550); bird.add(at(head, 0.125, 0.115, 0));
    const beak = solid(new THREE.ConeGeometry(0.014, 0.06, 5), 0x6d4d2c); beak.rotation.z = -Math.PI / 2; bird.add(at(beak, 0.175, 0.112, 0));
  }
  return g;
}
// 장독대: 낮은 돌단 위의 항아리 셋
function jarStand() {
  const g = new THREE.Group();
  g.add(at(box(0.84, 0.1, 0.62, 0xa7a598, { roughness: 0.95 }), 0, 0.05, 0), at(box(0.78, 0.02, 0.56, 0xbdbaab, { roughness: 0.95 }), 0, 0.11, 0));
  for (const [x, z, s, color] of [[-0.2, -0.04, 1, 0x6b3f2a], [0.19, -0.08, 0.82, 0x7a4a30], [0.04, 0.16, 0.56, 0x84553a]]) {
    const pts = [[0.1, 0], [0.17, 0.12], [0.19, 0.24], [0.16, 0.35], [0.12, 0.4], [0.135, 0.42]].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    g.add(at(solid(new THREE.LatheGeometry(pts, 16), color, { roughness: 0.35 }), x, 0.12, z));
    const lid = cyl(0.1 * s, 0.15 * s, 0.035 * s, 14, 0x5a3322, { roughness: 0.4 }); g.add(at(lid, x, 0.12 + 0.435 * s, z), at(ball(0.026 * s, 0x5a3322, { roughness: 0.4 }), x, 0.12 + 0.465 * s, z));
  }
  return g;
}
// 청사초롱: 장대에 걸린 붉고 푸른 비단 초롱
function lantern() {
  const g = new THREE.Group();
  g.add(at(cyl(0.15, 0.19, 0.07, 12, 0x7a5234), 0, 0.035, 0), at(cyl(0.022, 0.028, 1.12, 7, 0x6d4d2c), 0, 0.6, 0));
  const arm = cyl(0.016, 0.016, 0.3, 6, 0x6d4d2c); arm.rotation.z = Math.PI / 2; g.add(at(arm, 0.12, 1.12, 0));
  const lamp = new THREE.Group(); lamp.position.set(0.24, 0.8, 0); g.add(lamp);
  const silk = (color, y, h) => at(cyl(0.12, 0.12, h, 12, color, { emissive: color, emissiveIntensity: 0.55, roughness: 0.6 }), 0, y, 0);
  lamp.add(silk(0xd8423a, 0.08, 0.16), silk(0x2f5fa8, -0.08, 0.16));
  for (const y of [0.17, 0, -0.17]) lamp.add(at(cyl(0.128, 0.128, 0.018, 12, 0x4a3323), 0, y, 0));
  lamp.add(at(cyl(0.006, 0.006, 0.15, 4, 0x4a3323), 0, 0.25, 0), at(cyl(0.012, 0.03, 0.14, 6, 0xf0c04a), 0, -0.26, 0));
  return g;
}
// 평상(두 칸): 낮은 마루에 방석 하나와 부채
function lowBench() {
  const g = new THREE.Group();
  for (const x of [-0.78, 0.78]) for (const z of [-0.32, 0.32]) g.add(at(box(0.1, 0.26, 0.1, 0x7d5733), x, 0.13, z));
  g.add(at(box(1.84, 0.06, 0.84, 0x8e6338), 0, 0.27, 0));
  for (let i = 0; i < 7; i++) g.add(at(box(1.8, 0.03, 0.105, i % 2 ? 0xc99f6b : 0xbf9360), 0, 0.31, -0.35 + i * 0.117));
  g.add(at(box(0.42, 0.06, 0.42, 0xb8574b, { roughness: 0.95 }), -0.48, 0.355, 0), at(box(0.34, 0.012, 0.34, 0xe7c98a, { roughness: 0.95 }), -0.48, 0.39, 0));
  const fan = solid(new THREE.CircleGeometry(0.15, 12, 0, Math.PI), 0xf4ead2, { side: THREE.DoubleSide }); fan.rotation.set(-Math.PI / 2, 0, 0.5); g.add(at(fan, 0.42, 0.332, 0.06));
  const grip = cyl(0.012, 0.012, 0.14, 5, 0x6d4d2c); grip.rotation.set(Math.PI / 2, 0, 0.5); g.add(at(grip, 0.45, 0.335, 0.12));
  return g;
}
// 단이의 허수아비: 밀짚모자와 헝겊 옷
function scarecrow() {
  const g = new THREE.Group();
  g.add(at(cyl(0.024, 0.03, 1.0, 6, 0x9a7449), 0, 0.5, 0));
  const arms = cyl(0.02, 0.02, 0.72, 6, 0x9a7449); arms.rotation.z = Math.PI / 2; g.add(at(arms, 0, 0.72, 0));
  g.add(at(cyl(0.13, 0.2, 0.4, 9, 0xd9764f), 0, 0.6, 0), at(box(0.09, 0.09, 0.02, 0xf2c14b), 0.07, 0.56, 0.165));
  for (const s of [-1, 1]) { const sleeve = cyl(0.06, 0.085, 0.24, 8, 0xd9764f); sleeve.rotation.z = s * Math.PI / 2; g.add(at(sleeve, s * 0.21, 0.72, 0)); const straw = cyl(0.05, 0.02, 0.1, 6, 0xe3c56b); straw.rotation.z = s * Math.PI / 2; g.add(at(straw, s * 0.37, 0.72, 0)); }
  g.add(at(ball(0.13, 0xecd2a0), 0, 0.95, 0));
  for (const x of [-0.045, 0.045]) g.add(at(ball(0.014, 0x3a2b20, {}, 6, 5), x, 0.97, 0.12));
  const mouth = solid(new THREE.TorusGeometry(0.035, 0.006, 4, 8, Math.PI), 0x7a4a30); mouth.rotation.z = Math.PI; g.add(at(mouth, 0, 0.925, 0.118));
  g.add(at(cyl(0.24, 0.25, 0.02, 14, 0xe0bb5e), 0, 1.04, 0), at(cyl(0.09, 0.13, 0.12, 12, 0xe0bb5e), 0, 1.1, 0), at(cyl(0.131, 0.134, 0.03, 12, 0xb8574b), 0, 1.06, 0));
  return g;
}
// 해솔의 조개등: 벌어진 조개 안의 둥근 불빛
function shellLamp() {
  const g = new THREE.Group();
  g.add(at(cyl(0.2, 0.25, 0.07, 14, 0x9c8a6c), 0, 0.035, 0));
  const half = (color, tilt, y) => {
    const shell = new THREE.Group(); shell.position.set(0, y, -0.15); shell.rotation.x = tilt;
    for (let i = -3; i <= 3; i++) { const rib = ball(1, i % 2 ? color : 0xfbe9dc, { roughness: 0.45 }, 8, 6); rib.scale.set(0.05, 0.03, 0.19 - Math.abs(i) * 0.014); const turn = new THREE.Group(); turn.rotation.y = i * 0.27; turn.add(at(rib, 0, 0, 0.17)); shell.add(turn); }
    return shell;
  };
  g.add(half(0xf0b7a4, 0, 0.1), half(0xf0b7a4, -1.0, 0.13));
  g.add(at(ball(0.085, 0xfff1c4, { emissive: 0xffdf90, emissiveIntensity: 0.95 }), 0, 0.18, 0.02));
  return g;
}
// 보름의 망원경: 세 발 받침 위에서 하늘을 본다
function telescope() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, leg = cyl(0.018, 0.022, 0.72, 6, 0x7d5733); leg.position.set(Math.sin(a) * 0.13, 0.34, Math.cos(a) * 0.13); leg.rotation.set(-Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36); g.add(leg); }
  g.add(at(cyl(0.05, 0.05, 0.08, 10, 0xc9a24a, { roughness: 0.4, metalness: 0.3 }), 0, 0.68, 0));
  const tube = new THREE.Group(); tube.position.set(0, 0.76, 0); tube.rotation.x = 0.95; g.add(tube);
  tube.add(at(cyl(0.075, 0.075, 0.44, 14, 0x5b4a86, { roughness: 0.45 }), 0, 0.08, 0), at(cyl(0.055, 0.055, 0.24, 12, 0x7a68aa, { roughness: 0.45 }), 0, -0.24, 0), at(cyl(0.035, 0.03, 0.08, 10, 0x3a2f58), 0, -0.39, 0));
  for (const y of [0.29, -0.13]) tube.add(at(cyl(0.082, 0.082, 0.03, 14, 0xc9a24a, { roughness: 0.4, metalness: 0.3 }), 0, y, 0));
  tube.add(at(cyl(0.066, 0.066, 0.01, 14, 0xbfe3f2, { roughness: 0.1 }), 0, 0.306, 0));
  return g;
}

const BUILD = { pinwheel, stone_tower: stoneTower, sotdae, jar_stand: jarStand, lantern, low_bench: lowBench, scarecrow, shell_lamp: shellLamp, telescope };
export const GOOD_MODELS = Object.freeze(Object.keys(BUILD));
export function buildGood(item) {
  const g = Object.prototype.hasOwnProperty.call(BUILD, item) ? bake(BUILD[item]()) : new THREE.Group();
  g.name = `Good:${item}`;
  return g;
}

// 광장의 좌판(village-life-view.js 가 돌바닥 위에 놓는다). 줄무늬 차양, 낮은 상, 바구니, 잎전 함.
// setStall(물건들): 그날 나온 물건 셋을 상 위에 작게 올린다
export function buildStall(signTexture) {
  const g = new THREE.Group(), goods = new THREE.Group(), top = new THREE.Group();
  for (const x of [-1.02, 1.02]) for (const z of [-0.46, 0.5]) g.add(at(cyl(0.05, 0.06, z < 0 ? 2.15 : 1.85, 7, 0x6d4d2c), x, (z < 0 ? 2.15 : 1.85) / 2 + 0.1, z));
  // 차양: 크림과 붉은 헝겊 여섯 폭이 앞으로 기운다
  const awning = new THREE.Group(); awning.position.set(0, 2.1, 0.08); awning.rotation.x = 0.27; g.add(awning);
  for (let i = 0; i < 6; i++) { const color = i % 2 ? 0xf4e3bd : 0xeaae3c, x = -0.95 + i * 0.38; awning.add(at(box(0.38, 0.04, 1.4, color), x, 0, 0)); const flap = cyl(0.19, 0.19, 0.04, 10, color); flap.rotation.x = Math.PI / 2; flap.scale.set(1, 1, 0.7); awning.add(at(flap, x, -0.03, 0.7)); }
  // 상과 그 위의 물건
  g.add(at(box(2.0, 0.08, 0.86, 0xb98a54), 0, 0.72, 0.06), at(box(1.94, 0.5, 0.05, 0x8e6338), 0, 0.44, 0.4));
  for (const x of [-0.9, 0.9]) g.add(at(box(0.09, 0.6, 0.7, 0x7d5733), x, 0.4, 0.04));
  // 곁의 바구니와 잎전 함
  const basket = solid(new THREE.CylinderGeometry(0.24, 0.18, 0.24, 12, 1, true), 0xc79a63, { side: THREE.DoubleSide }); g.add(at(basket, 1.2, 0.28, 0.42));
  for (const [x, z, c] of [[1.12, 0.36, 0xf3ece0], [1.29, 0.42, 0xd9574a], [1.18, 0.53, 0xe7b64c]]) g.add(at(ball(0.09, c), x, 0.4, z));
  g.add(at(box(0.3, 0.2, 0.22, 0x5a3b24), -0.78, 0.86, 0.24), at(box(0.14, 0.012, 0.03, 0xf0c04a), -0.78, 0.966, 0.24));
  bake(g); goods.position.set(0, 0.76, 0.06); g.add(goods);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.4), new THREE.MeshStandardMaterial({ map: signTexture, roughness: 0.9 })); g.add(at(sign, 0, 0.45, 0.43));
  let shown = '';
  return { group: g, setStall(items) {
    const key = items.join(); if (key === shown) return; shown = key;
    goods.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); goods.clear();
    items.forEach((id, i) => { const m = buildGood(id); m.scale.setScalar(id === 'low_bench' ? 0.26 : 0.46); m.rotation.y = -0.2 + i * 0.2; top.add(at(m, -0.32 + i * 0.5, 0, 0)); }); bake(top); goods.add(...top.children);
  }, get stall() { return shown; } };
}
