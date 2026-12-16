// 거둔 것으로 만든 것(순무 바구니, 딸기 바구니, 해바라기 화병)의 모양(2026-12-16). 모델 파일 없이 코드로 그린다. 앞면은 +Z 를 본다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다. 크기 1 일 때 한 칸(1×1) 안에 든다
import * as THREE from './three.js';

const solid = (geo, color, opts = {}) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  m.castShadow = true;
  return m;
};
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };

// 엮은 바구니: 위가 조금 벌어진 통에 테 두 줄과 손잡이
function basket(g, r, h) {
  g.add(at(solid(new THREE.CylinderGeometry(r, r * 0.78, h, 12, 1, true), 0xb98a54, { side: THREE.DoubleSide }), 0, h / 2, 0));
  g.add(at(solid(new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.03, 12), 0x9a6f40), 0, 0.015, 0));
  for (const y of [h * 0.45, h]) {
    const band = solid(new THREE.TorusGeometry(r * (y === h ? 1.02 : 0.9), 0.022, 5, 16), 0x8e6338);
    band.rotation.x = Math.PI / 2; g.add(at(band, 0, y, 0));
  }
  const handle = solid(new THREE.TorusGeometry(r * 0.92, 0.02, 5, 14, Math.PI), 0x8e6338);
  g.add(at(handle, 0, h, 0));
}

function turnipBasket() {
  const g = new THREE.Group();
  basket(g, 0.3, 0.26);
  for (const [x, z, s] of [[-0.11, 0.05, 1], [0.12, 0.04, 0.92], [0.0, -0.1, 1.05]]) {
    const body = solid(new THREE.SphereGeometry(0.11 * s, 10, 8), 0xf3ece0);
    g.add(at(body, x, 0.3, z));
    const top = solid(new THREE.SphereGeometry(0.1 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xb48cc9);
    g.add(at(top, x, 0.315, z));
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + x * 9;
      const leaf = solid(new THREE.SphereGeometry(1, 6, 5), k % 2 ? 0x5f9150 : 0x4b7a45);
      leaf.scale.set(0.035, 0.11, 0.018); leaf.rotation.set(Math.cos(a) * 0.5, a, Math.sin(a) * 0.5);
      g.add(at(leaf, x + Math.sin(a) * 0.03, 0.47 * s, z + Math.cos(a) * 0.03));
    }
  }
  return g;
}

function berryBasket() {
  const g = new THREE.Group();
  basket(g, 0.25, 0.2);
  // 수북이 담긴 딸기: 아래 둘레에 여섯, 위에 셋
  const berries = [];
  for (let k = 0; k < 6; k++) { const a = k * 1.047; berries.push([Math.cos(a) * 0.13, 0.22, Math.sin(a) * 0.13]); }
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; berries.push([Math.cos(a) * 0.06, 0.29, Math.sin(a) * 0.06]); }
  berries.forEach(([x, y, z], i) => {
    const b = solid(new THREE.SphereGeometry(0.062, 8, 7), i % 3 ? 0xd8413f : 0xc93434);
    b.scale.set(1, 1.15, 1); g.add(at(b, x, y, z));
    const cap = solid(new THREE.ConeGeometry(0.035, 0.03, 5), 0x4b7a45);
    g.add(at(cap, x, y + 0.07, z));
  });
  return g;
}

function sunflowerVase() {
  const g = new THREE.Group();
  // 배가 부른 도자기 병과 목
  const belly = solid(new THREE.SphereGeometry(0.17, 12, 10), 0xe9dcc3, { roughness: 0.55 });
  belly.scale.set(1, 1.15, 1); g.add(at(belly, 0, 0.19, 0));
  g.add(at(solid(new THREE.CylinderGeometry(0.075, 0.1, 0.16, 10), 0xe9dcc3, { roughness: 0.55 }), 0, 0.42, 0));
  const band = solid(new THREE.TorusGeometry(0.168, 0.018, 5, 16), 0x7fa3b8, { roughness: 0.55 });
  band.rotation.x = Math.PI / 2; g.add(at(band, 0, 0.2, 0));
  // 해바라기 한 송이
  g.add(at(solid(new THREE.CylinderGeometry(0.018, 0.02, 0.5, 6), 0x6e9a52), 0, 0.72, 0));
  for (const s of [-1, 1]) {
    const leaf = solid(new THREE.SphereGeometry(1, 6, 5), 0x5f9150);
    leaf.scale.set(0.1, 0.02, 0.055); leaf.rotation.z = s * 0.5; g.add(at(leaf, s * 0.1, 0.66 + (s > 0 ? 0.08 : 0), 0));
  }
  const head = new THREE.Group(); head.position.set(0, 0.98, 0.03); head.rotation.x = 1.1; g.add(head);
  head.add(solid(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 12), 0x6b4a2b));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, petal = solid(new THREE.SphereGeometry(1, 6, 5), 0xf5c531);
    petal.scale.set(0.038, 0.012, 0.075); petal.rotation.y = a; head.add(at(petal, Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15));
  }
  return g;
}

const BUILD = { turnip_basket: turnipBasket, berry_basket: berryBasket, sunflower_vase: sunflowerVase };
// item: farming.js MAKES 의 이름. 모르는 것이면 빈 묶음을 돌려준다
export function buildMade(item) {
  const g = BUILD[item] ? BUILD[item]() : new THREE.Group();
  g.name = `Made:${item}`;
  return g;
}
export const MADE_MODELS = Object.freeze(Object.keys(BUILD));
