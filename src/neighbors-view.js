// 주민의 모습 (2026-12-23, 15단계). 몸은 내 주민과 같은 그림(character.js)이고, 여기서는 옷과 머리 빛깔, 쓰는 것(밀짚모자, 모자, 목도리)과
// 누르는 자리를 더한다. 어디에 서고 무엇을 하는지는 neighbors-play.js 가 정한다
import * as THREE from './three.js';
import { createCharacter } from './character.js';
import { NEIGHBORS } from './neighbors.js';

const HEAD_Y = 1.17, CHEST_Y = 0.79; // villager-art.js 의 머리·가슴 관절 높이. 관절의 자식으로 붙이므로 그만큼 뺀다
// 조각 하나: 모양, 빛깔, 관절에서 본 자리
function mesh(geo, color, y, base, { x = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0 } = {}) {
  const m = new THREE.Object3D(); m.position.set(x, y - base, z); m.scale.set(sx, sy, sz); m.rotation.x = rx; m.updateMatrix();
  return { geo: geo.applyMatrix4(m.matrix), color: new THREE.Color(color) };
}
// 조각들을 한 번에 그리는 모양 하나로 합친다(주민 셋이 모이면 조각마다 그리는 수가 쌓인다)
function joined(parts) {
  const pos = [], nor = [], col = [];
  for (const { geo, color } of parts) {
    const flat = geo.toNonIndexed(), p = flat.attributes.position, n = flat.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(color.r, color.g, color.b); }
    flat.dispose(); geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  return out;
}
const HATS = {
  straw: () => ['head', [
    mesh(new THREE.CylinderGeometry(0.31, 0.6, 0.09, 24, 1, true), 0xe6c06a, 1.76, HEAD_Y, { z: -0.02, rx: -0.08 }),
    mesh(new THREE.SphereGeometry(0.36, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xecca7c, 1.76, HEAD_Y, { z: -0.03, sy: 0.82, rx: -0.08 }),
    mesh(new THREE.CylinderGeometry(0.364, 0.376, 0.075, 24, 1, true), 0xb8523a, 1.8, HEAD_Y, { z: -0.03, rx: -0.08 }),
  ]],
  cap: () => ['head', [
    mesh(new THREE.SphereGeometry(0.425, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xf3ead2, 1.6, HEAD_Y, { z: -0.03, sy: 0.82, rx: -0.12 }),
    mesh(new THREE.CylinderGeometry(0.43, 0.44, 0.08, 24, 1, true), 0x2b5570, 1.62, HEAD_Y, { z: -0.03, rx: -0.12 }),
    mesh(new THREE.SphereGeometry(0.3, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x2b5570, 1.62, HEAD_Y, { z: 0.36, sx: 1.05, sy: 0.18, sz: 0.85, rx: 0.12 }),
    // 뒤로 묶은 매듭과 두 끝
    mesh(new THREE.SphereGeometry(0.05, 8, 6), 0x2b5570, 1.60, HEAD_Y, { z: -0.475, sy: 0.9, sz: 0.8 }),
    ...[-1, 1].flatMap((s) => [
      mesh(new THREE.SphereGeometry(0.075, 8, 6).rotateZ(s * 0.35), 0x2b5570, 1.625, HEAD_Y, { x: s * 0.085, z: -0.485, sy: 0.62, sz: 0.5 }),
      mesh(new THREE.ConeGeometry(0.055, 0.17, 6).rotateZ(s * 0.75), 0x2b5570, 1.545, HEAD_Y, { x: s * 0.065, z: -0.49, sz: 0.45 }),
    ]),
  ]],
  scarf: () => ['chest', [
    mesh(new THREE.TorusGeometry(0.215, 0.085, 10, 22), 0xf0c24f, 1.13, CHEST_Y, { rx: Math.PI / 2, sz: 0.9 }),
    mesh(new THREE.BoxGeometry(0.13, 0.32, 0.05), 0xf0c24f, 0.98, CHEST_Y, { x: 0.13, z: 0.262, rx: -0.10 }),
    mesh(new THREE.BoxGeometry(0.135, 0.05, 0.055), 0xd98f3a, 0.85, CHEST_Y, { x: 0.13, z: 0.275, rx: -0.10 }),
  ]],
};

const SHADE = {
  geo: joined([mesh(new THREE.CylinderGeometry(0.2, 0.25, 1, 8), 0, 0.52, 0), mesh(new THREE.SphereGeometry(0.36, 10, 7), 0, 1.42, 0)]),
  mat: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
};

// 누르는 자리. 몸보다 조금 넉넉한 보이지 않는 기둥이다. 주민을 세우기 전에도 있어 목록(view.addLifeTargets)에 미리 넣는다
export function createNeighborTargets(parent, ids) {
  const geo = new THREE.CylinderGeometry(0.5, 0.5, 2.1, 10), hidden = new THREE.MeshBasicMaterial({ visible: false });
  return Object.fromEntries(ids.map((who) => {
    const g = new THREE.Group(); g.name = 'NeighborTarget'; g.userData.special = `life:neighbor:${who}`; g.visible = false;
    const hit = new THREE.Mesh(geo, hidden); hit.position.y = 1.05; g.add(hit); parent.add(g);
    return [who, g];
  }));
}

export function createNeighborFigure({ view, store, assets, who, at }) {
  const n = NEIGHBORS[who];
  // 그림자를 다시 그릴 때는 몸 전체의 움직임만 본다(손과 머리까지 보면 화면 밖의 손짓에도 그림자를 다시 그린다)
  let whole = null;
  const character = createCharacter({ view: { scene: view.outside, trackShadow: (obj) => { if (!whole) { whole = obj; view.trackShadow?.(obj); } }, fx: view.fx }, store, assets, start: { x: at.x, z: at.z }, place: 'yard', rodHands: false, look: n.look, coat: n.coat });
  const art = character.figure.userData.villager; // 예전 외형(?villager=0)에는 없다. 그때는 쓰는 것 없이 옷 빛깔로만 가린다
  if (art) {
    art.setHair(n.hair);
    // 몸(삼각형 7,500개)을 그림자에서 한 번 더 그리지 않고, 몸통과 머리를 닮은 간단한 모양이 대신 그림자를 드리운다
    character.figure.traverse((o) => { if (o.name === 'VillagerMesh') o.castShadow = false; });
    const shade = new THREE.Mesh(SHADE.geo, SHADE.mat); shade.castShadow = true; character.figure.add(shade);
    const [bone, parts] = HATS[n.hat]();
    const worn = new THREE.Mesh(joined(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); worn.castShadow = true;
    art.bones[art.ids[bone]].add(worn);
  }
  character.setPace(0.45); // 산책하는 걸음
  return character;
}
