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
    const flat = geo.index ? geo.toNonIndexed() : geo.clone(), p = flat.attributes.position, n = flat.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(color.r, color.g, color.b); }
    flat.dispose(); geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  return out;
}
// 닻(해솔의 모자). 모자의 앞면에 붙는 납작한 조각들
function anchor(color, y, z, rx) {
  const geo = (g, x, dy, rz = 0) => { const m = new THREE.Matrix4().makeRotationX(rx).setPosition(0, y - HEAD_Y, z).multiply(new THREE.Matrix4().makeRotationZ(rz).setPosition(x, dy, 0)); return { geo: g.applyMatrix4(m), color: new THREE.Color(color) }; };
  return [
    geo(new THREE.BoxGeometry(0.018, 0.115, 0.012), 0, -0.005), geo(new THREE.BoxGeometry(0.066, 0.016, 0.012), 0, 0.030), geo(new THREE.TorusGeometry(0.018, 0.007, 4, 10), 0, 0.070),
    geo(new THREE.TorusGeometry(0.055, 0.010, 4, 10, Math.PI), 0, -0.010, Math.PI), ...[-1, 1].map((s) => geo(new THREE.ConeGeometry(0.018, 0.034, 4), s * 0.057, -0.004)),
  ];
}
// 별 머리핀(보름)
function star(color, x, y, z, ry, rx) {
  const shape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 0.036 : 0.074; shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
  return { geo: g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0.12, 'YXZ')).setPosition(x, y - HEAD_Y, z)), color: new THREE.Color(color) };
}
// 쓰는 것: [붙는 관절, 조각들]. 한 사람이 여럿을 쓸 수 있다
export const HATS = {
  // 넓은 챙의 밀짚모자, 초록 띠와 잎 둘. 뒤로 젖혀 써서 내려다보는 카메라에서도 눈이 보인다
  straw: () => [['head', [
    mesh(new THREE.CylinderGeometry(0.34, 0.62, 0.10, 26, 2, true), 0xddb565, 1.745, HEAD_Y, { z: -0.03, rx: -0.17 }),
    mesh(new THREE.TorusGeometry(0.62, 0.013, 5, 26), 0xcfa253, 1.696, HEAD_Y, { z: -0.022, rx: Math.PI / 2 - 0.17 }),
    mesh(new THREE.SphereGeometry(0.38, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), 0xe5c077, 1.76, HEAD_Y, { z: -0.035, sy: 0.74, rx: -0.17 }),
    mesh(new THREE.CylinderGeometry(0.376, 0.390, 0.070, 24, 1, true), 0x6f8f45, 1.812, HEAD_Y, { z: -0.040, rx: -0.17 }),
    ...[[0.9, 0.35, 0x7fae52], [0.35, -0.25, 0x96c062]].map(([rz, ry, color]) => mesh(new THREE.SphereGeometry(0.05, 7, 5).scale(0.62, 1.7, 0.30).translate(0, 0.075, 0).rotateZ(-rz).rotateY(ry), color, 1.815, HEAD_Y, { x: 0.30, z: 0.235 })),
  ]]],
  // 챙이 앞으로 나온 모자와 닻
  cap: () => [['head', [
    mesh(new THREE.SphereGeometry(0.432, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2), 0xeadfc4, 1.60, HEAD_Y, { z: -0.03, sy: 0.84, rx: -0.12 }),
    mesh(new THREE.CylinderGeometry(0.440, 0.441, 0.035, 24, 1, true), 0xd8c9a6, 1.605, HEAD_Y, { z: -0.03, rx: -0.12 }),
    mesh(new THREE.SphereGeometry(0.33, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xcdb98f, 1.64, HEAD_Y, { z: 0.30, sx: 1.1, sy: 0.17, sz: 0.80, rx: -0.07 }),
    mesh(new THREE.SphereGeometry(0.03, 8, 5), 0xd8c9a6, 1.955, HEAD_Y, { z: -0.07, sy: 0.6 }),
    ...anchor(0x3d6b86, 1.785, 0.346, -0.62),
  ]]],
  // 두툼하게 두른 목도리와 늘어진 끝의 술, 별 머리핀
  scarf: () => [['chest', [
    mesh(new THREE.TorusGeometry(0.205, 0.078, 8, 20), 0xe9b93f, 1.105, CHEST_Y, { rx: Math.PI / 2 + 0.05, sz: 0.95 }),
    mesh(new THREE.TorusGeometry(0.190, 0.072, 8, 20), 0xf2c851, 1.165, CHEST_Y, { rx: Math.PI / 2 - 0.10, sz: 0.85 }),
    mesh(new THREE.CapsuleGeometry(0.075, 0.25, 2, 8).scale(1, 1, 0.42), 0xeec04a, 0.965, CHEST_Y, { x: 0.125, z: 0.222, rx: -0.06 }),
    ...[-0.054, -0.018, 0.018, 0.054].map((dx) => mesh(new THREE.CylinderGeometry(0.011, 0.015, 0.075, 5), 0xd9a332, 0.775, CHEST_Y, { x: 0.125 + dx, z: 0.230, rx: -0.06 })),
  ]], ['head', [star(0xf7cf4a, 0.245, 1.715, 0.395, 0.62, -0.28)]]],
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
    for (const [bone, parts] of HATS[n.hat]()) {
      const worn = new THREE.Mesh(joined(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); worn.castShadow = true;
      art.bones[art.ids[bone]].add(worn);
    }
  }
  character.setPace(0.45); // 산책하는 걸음
  return character;
}
