// 주운 것으로 만든 쉼터 가구의 모양(2026-12-06). 모델 파일 없이 코드로 그린다. 앞면은 +Z 를 본다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다.
// 돌려주는 묶음의 userData.tick(초) 를 화면마다 부르면 불꽃이 흔들리고 버섯 갓이 숨 쉬듯 밝아진다(움직임 줄이기에서는 부르지 않는다)
import * as THREE from './three.js';

const solid = (geo, color, opts = {}) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  m.castShadow = true;
  return m;
};
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };
// 바닥에 깔리는 빛 번짐. 풀빛을 탁하게 덮지 않고 밝히도록 더하는 섞기를 쓴다. 그림자와 겹쳐도 깜빡이지 않게 깊이를 쓰지 않는다
const glowDisc = (radius, color, opacity) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.022; m.renderOrder = 1;
  m.raycast = () => {}; // 옆 칸까지 번진 빛이 그 칸의 누름을 가로채지 않게 한다
  return m;
};

function campfire() {
  const g = new THREE.Group();
  // 둘러놓은 돌 여섯
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3, r = 0.3;
    const stone = solid(new THREE.DodecahedronGeometry(0.085 + (i % 3) * 0.012, 0), i % 2 ? 0x8d9189 : 0x7b8079, { roughness: 0.95 });
    g.add(at(stone, Math.cos(a) * r, 0.055, Math.sin(a) * r));
    stone.rotation.set(i, i * 0.7, 0);
  }
  // 기대 세운 장작 셋과 솔방울 불쏘시개
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const log = solid(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 6), 0x7a5234);
    log.position.set(Math.cos(a) * 0.09, 0.17, Math.sin(a) * 0.09);
    log.rotation.set(Math.sin(a) * -0.55, 0, Math.cos(a) * 0.55);
    g.add(log);
  }
  g.add(at(solid(new THREE.ConeGeometry(0.07, 0.13, 7), 0x9b653b), 0.19, 0.065, 0.02));
  // 불꽃: 겉과 속
  const flame = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 7),
    new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a12, emissiveIntensity: 1.5, roughness: 0.6 }));
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 6),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc94a, emissiveIntensity: 1.8, roughness: 0.6 }));
  outer.position.y = 0.21; inner.position.set(0.05, 0.13, 0.07); // 속 불꽃은 앞쪽으로 조금 비어져 나온다
  flame.add(outer, inner); flame.position.y = 0.16;
  g.add(flame);
  const glow = glowDisc(0.5, 0xffa24a, 0.2);
  g.add(glow);
  g.userData.tick = (t) => {
    const k = 1 + 0.09 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 14.7 + 1.3);
    flame.scale.set(1 + 0.05 * Math.sin(t * 11.3), k, 1 + 0.05 * Math.cos(t * 10.1));
    flame.rotation.z = 0.05 * Math.sin(t * 6.3);
    glow.material.opacity = 0.17 + 0.05 * Math.sin(t * 9.1);
  };
  g.userData.pulse = () => flame.scale.y; // 지금 흔들리는 정도(자동 시험이 읽는다)
  return g;
}

function mushroomLamp() {
  const g = new THREE.Group();
  const capMat = { color: 0xd9744a, emissive: 0xff8a4a, emissiveIntensity: 0.3, roughness: 0.7 };
  // 갓 아래를 막는 면. 없으면 속이 빈 반구라 그림자가 고리 모양으로 진다
  const under = (r) => { const d = solid(new THREE.CircleGeometry(r, 12), 0xf3e6cc); d.rotation.x = Math.PI / 2; return d; };
  // 큰 버섯
  g.add(at(solid(new THREE.CylinderGeometry(0.075, 0.105, 0.5, 8), 0xf3e6cc), 0, 0.25, 0));
  const cap = solid(new THREE.SphereGeometry(0.27, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), capMat.color, capMat);
  cap.scale.y = 0.82; g.add(at(cap, 0, 0.47, 0)); g.add(at(under(0.27), 0, 0.47, 0));
  // 갓의 흰 점 셋
  for (const [x, y, z] of [[0.14, 0.62, 0.1], [-0.12, 0.64, 0.08], [0.02, 0.6, -0.19]]) {
    g.add(at(solid(new THREE.SphereGeometry(0.035, 6, 5), 0xfff6e0, { emissive: 0xfff0c8, emissiveIntensity: 0.4 }), x, y, z));
  }
  // 곁의 작은 버섯
  g.add(at(solid(new THREE.CylinderGeometry(0.04, 0.055, 0.22, 7), 0xf3e6cc), 0.2, 0.11, 0.14));
  const small = solid(new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat.color, capMat);
  small.scale.y = 0.82; g.add(at(small, 0.2, 0.2, 0.14)); g.add(at(under(0.12), 0.2, 0.2, 0.14));
  const glow = glowDisc(0.42, 0xffc27a, 0.14);
  g.add(glow);
  g.userData.tick = (t) => {
    const k = 0.5 + 0.5 * Math.sin(t * 1.6);
    cap.material.emissiveIntensity = 0.22 + 0.22 * k;
    small.material.emissiveIntensity = 0.22 + 0.22 * k;
    glow.material.opacity = 0.1 + 0.08 * k;
  };
  g.userData.pulse = () => cap.material.emissiveIntensity;
  return g;
}

const BUILDERS = { campfire, mushroom_lamp: mushroomLamp };
export const hasCraftModel = (kind) => Object.prototype.hasOwnProperty.call(BUILDERS, kind);
export function buildCrafted(kind) { return BUILDERS[kind](); }
