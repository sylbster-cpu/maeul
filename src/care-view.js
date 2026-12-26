// 농원의 그림(2026-12-24, 16단계): 땅과 울타리, 사과나무 셋, 벌통 놓는 자리 셋과 벌통, 벌, 양 둘. 자리와 규칙은 care.js 에 있다.
// 광장의 그리기 수가 한도에 가까우므로(test/render-budget.mjs) 움직이지 않는 것은 한 덩어리로 합치고, 멀면 감춘다.
// 누르는 자리: userData.special = 'life:tree:번호' | 'life:hive:자리' | 'life:sheep:번호'
import * as THREE from './three.js';
import { TREE_SPOTS, HIVE_SPOTS, HIVE_ORDER, SHEEP, ORCHARD_PROPS } from './care.js';
import { ORCHARD, LINKS } from './commons.js';
import { solid, at, box, cyl, ball, bake } from './market-model.js';
import { apple, buildSheep, buildHive } from './care-model.js';
import { surfaceMap, canopyGeometry, blossomGeometry } from './art-style.js';
import { lawnGeometry } from './nature-art.js';
import { seededRandom } from './forest.js';
import { seasonColor, seasonGround, seasonMark } from './season.js';
import { addVeil, paintSeason } from './season-veil.js';

const LEAF = 0x6fb35a, GROUND = 0xb4d681, FLOWER = 0xf7a1c4;
const NEAR = 15; // 농원에서 이만큼 안에 있을 때만 나무와 양을 그린다. 멀리 보게 넓혔으면 그만큼 더 멀리서도 그린다
const READY = 0xffce32, PICK = 0xfff2c4;
const reachOf = (viewSize) => Math.max(NEAR, 8 + viewSize * 1.2);
export const nearOrchard = (p, far = NEAR) => p.x > ORCHARD.x0 - far && p.x < ORCHARD.x1 + far && p.z > ORCHARD.z0 - far && p.z < ORCHARD.z1 + far;

export function createCareView(parent, calm = false) {
  const root = new THREE.Group(); root.name = 'Orchard'; parent.add(root);
  const near = new THREE.Group(); root.add(near);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
  const rand = seededRandom(20261224), w = ORCHARD.x1 - ORCHARD.x0, d = ORCHARD.z1 - ORCHARD.z0, cx = (ORCHARD.x0 + ORCHARD.x1) / 2, cz = (ORCHARD.z0 + ORCHARD.z1) / 2;
  const groundMat = mat(GROUND, { map: surfaceMap('grass', w + 1.4, d + 1.4), vertexColors: true, transparent: true, depthWrite: false });
  const ground = new THREE.Mesh(lawnGeometry(THREE, w + 1.4, d + 1.4), groundMat); ground.renderOrder = -2; ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -0.047, cz); ground.receiveShadow = true; root.add(ground);

  // ---- 움직이지 않는 것: 울타리, 나무 밑동, 벌통 받침, 양의 물통과 건초 ----
  const fixed = new THREE.Group();
  const O = 0.7, gate = LINKS[3], rail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.4)), along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (let i = 0; i <= n; i++) fixed.add(at(cyl(0.09, 0.11, 0.86, 6, 0x9a6b41), x0 + (x1 - x0) * i / n, 0.43, z0 + (z1 - z0) * i / n));
    for (const y of [0.36, 0.66]) fixed.add(at(box(along ? len : 0.07, 0.09, along ? 0.07 : len, 0xc08d58), (x0 + x1) / 2, y, (z0 + z1) / 2));
  };
  const X0 = ORCHARD.x0 - O, X1 = ORCHARD.x1 + O, Z0 = ORCHARD.z0 - O, Z1 = ORCHARD.z1 + O;
  rail(X0, Z0, X1, Z0); rail(X0, Z0, X0, Z1); rail(X1, Z0, X1, Z1); rail(X0, Z1, gate.x0 - 0.4, Z1); rail(gate.x1 + 0.4, Z1, X1, Z1);
  for (const t of TREE_SPOTS) { fixed.add(at(cyl(0.15, 0.24, 1.5, 8, 0x98724f), t.x, 0.75, t.z)); for (const s of [-1, 1]) { const b = cyl(0.06, 0.1, 0.8, 6, 0x98724f); b.rotation.z = s * 0.7; fixed.add(at(b, t.x + s * -0.28, 1.55, t.z)); } }
  for (const id of HIVE_ORDER) { const h = HIVE_SPOTS[id]; fixed.add(at(box(1.2, 0.16, 0.96, 0xa9a397), h.x, 0.06, h.z), at(box(0.96, 0.1, 0.76, 0xc9c1b0), h.x, 0.17, h.z)); }
  for (const p of ORCHARD_PROPS) {
    if (p.kind === 'hay') { const roll = cyl(0.55, 0.55, 0.9, 14, 0xe3c069); roll.rotation.z = Math.PI / 2; fixed.add(at(roll, p.x, 0.52, p.z)); for (const s of [-0.22, 0.22]) { const band = cyl(0.56, 0.56, 0.05, 14, 0xb98a45); band.rotation.z = Math.PI / 2; fixed.add(at(band, p.x + s, 0.52, p.z)); } }
    else fixed.add(at(box(0.7, 0.42, 1.2, 0x9a6b41), p.x, 0.24, p.z), at(box(0.54, 0.02, 1.04, 0x86c5d4), p.x, 0.445, p.z), at(box(0.82, 0.08, 0.1, 0x7a5230), p.x, 0.42, p.z - 0.56), at(box(0.82, 0.08, 0.1, 0x7a5230), p.x, 0.42, p.z + 0.56));
  }
  root.add(bake(fixed));

  // 벌통 자리 둘레의 꽃. 자리마다 빛깔이 다르다
  const petals = [], tint = { apple: [0xffffff, 0xffe3ec], flower: [0xffd166, 0xf7a1c4, 0xff8c6b], wood: [0xc9a0e8, 0xe6d4f5] };
  for (const id of HIVE_ORDER) for (let i = 0; i < 26; i++) { const a = rand() * 6.283, r = 1 + rand() * 1.3, x = HIVE_SPOTS[id].x + Math.cos(a) * r * 1.15, z = HIVE_SPOTS[id].z + Math.sin(a) * r * 0.8 - 0.35; if (z > HIVE_SPOTS[id].stand.z - 0.5) continue; petals.push([x, z, 0.8 + rand() * 0.6, tint[id][i % tint[id].length]]); }
  const flowerMat = addVeil(mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })), flowers = new THREE.InstancedMesh(blossomGeometry(0.13), flowerMat, petals.length), dummy = new THREE.Object3D(), tone = new THREE.Color();
  petals.forEach(([x, z, s, c], i) => { dummy.position.set(x, 0.16, z); dummy.scale.setScalar(s); dummy.rotation.set(0, i, 0); dummy.updateMatrix(); flowers.setMatrixAt(i, dummy.matrix); flowers.setColorAt(i, tone.setHex(c)); });
  flowers.receiveShadow = true; near.add(flowers);

  // ---- 누르는 자리와 고리 ----
  const hidden = new THREE.MeshBasicMaterial({ visible: false }), targets = {};
  const target = (key, geo, y, x, z) => { const g = new THREE.Group(); g.name = 'CareTarget'; g.userData.special = `life:${key}`; g.position.set(x, 0, z); const m = new THREE.Mesh(geo, hidden); m.position.y = y; g.add(m); near.add(g); targets[key] = g; return g; };
  const ringGeo = new THREE.RingGeometry(0.86, 0.96, 28); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
  const ready = new THREE.InstancedMesh(ringGeo, ringMat(READY), TREE_SPOTS.length + HIVE_ORDER.length + SHEEP.length); ready.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 0, cz), Math.hypot(w, d) / 2 + 1); ready.count = 0; near.add(ready); // 자리가 매 화면 바뀌므로 경계는 농원 전체로 정해 둔다
  const chosen = new THREE.Mesh(ringGeo, ringMat(PICK)); chosen.visible = false; near.add(chosen);

  // ---- 사과나무: 잎은 그루마다 따로 칠한다(주인공을 가리면 비친다) ----
  const crownGeo = canopyGeometry(1.4);
  const trees = TREE_SPOTS.map((t, i) => {
    const crown = new THREE.Mesh(crownGeo, mat(LEAF, { vertexColors: true, transparent: true, map: surfaceMap('leaf') })); crown.position.set(t.x, 2.45, t.z); crown.rotation.y = i * 2.1; crown.castShadow = crown.receiveShadow = true; near.add(crown);
    target(`tree:${i}`, new THREE.CylinderGeometry(1.3, 0.8, 3.7, 8), 1.85, t.x, t.z);
    const fruit = new THREE.Group(); fruit.position.copy(crown.position); fruit.rotation.copy(crown.rotation); near.add(fruit); return { ...t, crown, fruit, key: -1, see: 1 };
  });
  // 풋사과는 작고 푸르다. 단물이 들면 더 많이 달리고 짙게 붉다
  const FRUIT = { 1: [7, 0.1, 0xb9d45e], 2: [7, 0.15, 0xe04a37], 3: [14, 0.17, 0xc4262b] };
  // 사과가 매달릴 자리: 잎 덩어리의 겉. 어느 쪽에서 보아도 보이게 둘레를 돌아가며 놓는다
  const ray = new THREE.Raycaster(), shell = new THREE.Mesh(crownGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); shell.updateMatrixWorld();
  const APPLES = Array.from({ length: 14 }, (_, i) => {
    const a = i * 2.4, tilt = [-0.25, 0.3, 0.05][i % 3], dir = new THREE.Vector3(Math.cos(a), tilt, Math.sin(a)).normalize(); ray.set(dir.clone().multiplyScalar(6), dir.clone().negate());
    const hit = ray.intersectObject(shell)[0]; return hit ? hit.point : dir.multiplyScalar(1.2);
  });
  const fruitOf = Object.fromEntries(Object.entries(FRUIT).map(([stage, [n, r, color]]) => { const g = new THREE.Group(); for (const { x, y, z } of APPLES.slice(0, n)) g.add(at(apple(r, color, 7), x, y - r * 0.4, z)); const m = bake(g).children[0]; m.castShadow = false; return [stage, m]; }));

  // ---- 벌통과 벌 ----
  const hive = buildHive(); hive.position.y = 0.05; near.add(hive); for (const id of HIVE_ORDER) target(`hive:${id}`, new THREE.BoxGeometry(1.7, 1.5, 1.5), 0.75, HIVE_SPOTS[id].x, HIVE_SPOTS[id].z);
  const beeShape = new THREE.Group(); { const body = ball(0.075, 0xf2b233); body.scale.set(0.8, 0.8, 1.2); beeShape.add(body, at(cyl(0.064, 0.064, 0.035, 8, 0x3b2513), 0, 0, 0)); beeShape.children[1].rotation.x = Math.PI / 2; for (const s of [-1, 1]) { const wing = ball(0.06, 0xf4fbff); wing.scale.set(1.1, 0.16, 0.6); wing.rotation.z = s * 0.4; beeShape.add(at(wing, s * 0.075, 0.07, 0)); } }
  const beeMesh = bake(beeShape).children[0], bees = new THREE.InstancedMesh(beeMesh.geometry, beeMesh.material, 12); bees.count = 0; bees.boundingSphere = new THREE.Sphere(new THREE.Vector3((HIVE_SPOTS.apple.x + HIVE_SPOTS.wood.x) / 2, 1, HIVE_SPOTS.flower.z), 8.5); near.add(bees);
  let swarm = [];

  // ---- 양 ----
  // 그림자는 둥근 그늘로 대신한다. 진짜 그림자는 주인공이 멈춰 있으면 드문드문 다시 그려져 걷는 양의 것이 끊겨 보인다
  const shadeGeo = new THREE.CircleGeometry(0.62, 20); shadeGeo.rotateX(-Math.PI / 2); const shadeMat = new THREE.MeshBasicMaterial({ color: 0x1d2b12, transparent: true, opacity: 0.24, depthWrite: false }), shades = new THREE.InstancedMesh(shadeGeo, shadeMat, SHEEP.length); shades.boundingSphere = ready.boundingSphere; near.add(shades);
  const flock = SHEEP.map((s, i) => { const g = target(`sheep:${i}`, new THREE.CylinderGeometry(0.8, 0.8, 1.5, 8), 0.75, s.spots[0].x, s.spots[0].z); g.name = 'Sheep'; const body = new THREE.Group(); body.scale.setScalar(1.35); g.add(body); return { g, body, key: -1 }; });
  const drop = (g) => { for (const m of [...g.children]) { m.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); g.remove(m); } };

  let season = 'summer', picked = null, readyKeys = [];
  const placeOf = (key) => targets[key].position;
  return {
    root, targets: Object.values(targets),
    setSeason(next) {
      season = next; groundMat.color.setRGB(...seasonGround(GROUND, season)); paintSeason(flowerMat, 'flower', FLOWER, season);
      ready.material.color.setHex(seasonMark('ready', READY, season)); chosen.material.color.setHex(seasonMark('pick', PICK, season)); // 눈 위에서도 고리가 보이게
      trees.forEach((t, i) => t.crown.material.color.setHex(seasonColor('leaf', LEAF, season, i)));
    },
    // stages: 나무마다의 모습(care.js treeGrowth). hiveAt: 벌통이 있는 자리. beeCounts: { 자리: 벌의 수 }. fluffs: 양마다 털의 풍성함(0~3). readyNow: 거둘 것이 있는 자리의 이름들
    setState({ stages, hiveAt, beeCounts, fluffs, readyNow }) {
      trees.forEach((t, i) => { if (t.key === stages[i]) return; t.key = stages[i]; t.fruit.clear(); if (fruitOf[t.key]) t.fruit.add(fruitOf[t.key].clone()); });
      hive.position.x = HIVE_SPOTS[hiveAt].x; hive.position.z = HIVE_SPOTS[hiveAt].z;
      swarm = HIVE_ORDER.flatMap((id) => Array.from({ length: beeCounts[id] }, (_, n) => ({ x: HIVE_SPOTS[id].x, z: HIVE_SPOTS[id].z, n, k: HIVE_ORDER.indexOf(id) * 3 + n }))); bees.count = Math.min(12, swarm.length);
      flock.forEach((f, i) => { if (f.key === fluffs[i]) return; f.key = fluffs[i]; drop(f.body); const sheep = buildSheep(i, f.key); sheep.traverse((o) => { o.castShadow = false; }); f.body.add(sheep); });
      readyKeys = readyNow;
    },
    select(key) { picked = key; },
    // 양의 자리와 보는 쪽. walking 이면 걸음에 맞춰 까딱인다
    setSheep(i, x, z, face, walking, t) { const { g, body } = flock[i]; g.position.set(x, 0, z); dummy.position.set(x, 0.02, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); shades.setMatrixAt(i, dummy.matrix); shades.instanceMatrix.needsUpdate = true; body.rotation.y = face; body.position.y = walking && !calm ? Math.abs(Math.sin(t * 7)) * 0.045 : 0; },
    // who: 주인공의 자리(마당에 있을 때만). toCam: 땅 위에서 카메라가 있는 쪽 { x, z }
    // viewSize: 화면에 보이는 넓이(view.viewSize). 넓게 볼수록 멀리서도 그린다. 감춘 것은 눌리지 않게 누르는 자리도 함께 끈다
    update(t, dt, who, toCam, viewSize = 0) {
      const on = !!who && nearOrchard(who, reachOf(viewSize)); if (on !== near.visible || on !== targets['tree:0'].visible) { near.visible = on; for (const g of Object.values(targets)) g.visible = on; } root.visible = !!who; if (!near.visible) return;
      swarm.slice(0, 12).forEach((b, i) => {
        const q = calm ? b.k * 1.9 : t * (0.7 + (b.k % 3) * 0.17) + b.k * 1.9, r = 0.75 + (b.k % 4) * 0.16;
        dummy.position.set(b.x + Math.cos(q) * r, 1.15 + Math.sin(q * 1.7 + b.k) * 0.28 + (b.n % 2) * 0.2, b.z + 0.25 + Math.sin(q) * r * 0.7); dummy.rotation.set(0, -q, 0); dummy.scale.setScalar(1.25); dummy.updateMatrix(); bees.setMatrixAt(i, dummy.matrix);
      });
      bees.instanceMatrix.needsUpdate = true;
      ready.count = readyKeys.length; readyKeys.forEach((key, i) => { const p = placeOf(key); dummy.position.set(p.x, 0.03, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(key[0] === 's' ? 0.95 : 1); dummy.updateMatrix(); ready.setMatrixAt(i, dummy.matrix); });
      ready.instanceMatrix.needsUpdate = true; ready.material.opacity = calm ? 0.8 : 0.55 + 0.3 * Math.sin(t * 2.6);
      chosen.visible = !!picked; if (picked) { const p = placeOf(picked); chosen.position.set(p.x, 0.045, p.z); chosen.scale.setScalar(picked[0] === 's' ? 1.08 : 1.14); }
      for (const tree of trees) {
        const dx = tree.x - who.x, dz = tree.z - who.z, along = toCam ? dx * toCam.x + dz * toCam.z : -9, side = toCam ? Math.abs(dx * toCam.z - dz * toCam.x) : 9, hide = along > -0.4 && along < 3.8 && side < 1.5;
        tree.see += ((hide ? 0.35 : 1) - tree.see) * (calm ? 1 : Math.min(1, dt * 8)); tree.crown.material.opacity = tree.see; tree.crown.material.depthWrite = tree.see > 0.99;
      }
    },
    // 자동 시험이 읽는다
    get state() { return { near: near.visible, stages: trees.map((x) => x.key), hive: { x: hive.position.x, z: hive.position.z }, bees: bees.count, fluffs: flock.map((f) => f.key), ready: [...readyKeys], picked, season, see: trees.map((x) => x.see) }; },
  };
}
