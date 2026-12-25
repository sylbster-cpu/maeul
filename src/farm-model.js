// 거둔 것으로 만든 것(순무 바구니, 딸기 바구니, 해바라기 화병, 고등어 조림, 붕어찜, 감성돔 구이, 송사리 어항)의 모양(2026-12-16, 조림은 12-17, 찜·구이·어항은 12-22). 모델 파일 없이 코드로 그린다. 앞면은 +Z 를 본다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다. 크기 1 일 때 한 칸(1×1) 안에 든다
import * as THREE from './three.js';
import { tint } from './model-kit.js';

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

// 고등어 조림(2026-12-17): 작은 소반 위의 뚝배기. 붉은 국물에 고등어 두 토막과 순무 세 조각, 파
function mackerelStew() {
  const g = new THREE.Group();
  // 소반: 둥근 상판과 짧은 다리 넷
  g.add(at(solid(new THREE.CylinderGeometry(0.31, 0.29, 0.03, 16), 0x9a6f40), 0, 0.165, 0));
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
    g.add(at(solid(new THREE.CylinderGeometry(0.026, 0.02, 0.15, 6), 0x8e6338), x, 0.075, z));
  }
  // 뚝배기와 테, 양쪽 손잡이
  g.add(at(solid(new THREE.CylinderGeometry(0.2, 0.15, 0.11, 14), 0x3d332d, { roughness: 0.7 }), 0, 0.235, 0));
  const rim = solid(new THREE.TorusGeometry(0.2, 0.018, 5, 18), 0x2f2723, { roughness: 0.7 });
  rim.rotation.x = Math.PI / 2; g.add(at(rim, 0, 0.29, 0));
  for (const s of [-1, 1]) g.add(at(solid(new THREE.BoxGeometry(0.06, 0.025, 0.08), 0x2f2723, { roughness: 0.7 }), s * 0.235, 0.27, 0));
  // 국물
  g.add(at(solid(new THREE.CylinderGeometry(0.186, 0.186, 0.012, 14), 0xb5482e, { roughness: 0.4 }), 0, 0.288, 0));
  // 고등어 토막: 푸른 등과 흰 배
  for (const [x, z, turn] of [[-0.055, 0.05, 0.5], [0.06, -0.045, -0.7]]) {
    const piece = new THREE.Group(); piece.position.set(x, 0.303, z); piece.rotation.y = turn; g.add(piece);
    const back = solid(new THREE.SphereGeometry(1, 10, 7), 0x4f7f95, { roughness: 0.5 });
    back.scale.set(0.085, 0.03, 0.042); piece.add(back);
    const belly = solid(new THREE.SphereGeometry(1, 8, 6), 0xdfe4e6, { roughness: 0.5 });
    belly.scale.set(0.075, 0.022, 0.03); piece.add(at(belly, 0, -0.004, 0.02));
  }
  // 순무 조각: 흰 몸에 보랏빛 윗동
  for (const [x, z, r] of [[0.085, 0.075, 0.042], [-0.1, -0.06, 0.045], [-0.01, -0.115, 0.038]]) {
    g.add(at(solid(new THREE.SphereGeometry(r, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xf3ece0), x, 0.29, z));
    g.add(at(solid(new THREE.SphereGeometry(r * 0.55, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xb48cc9), x, 0.29 + r * 0.62, z));
  }
  // 파
  for (const [x, z, turn] of [[0.0, 0.12, 0.3], [0.12, 0.0, 1.2], [-0.12, 0.04, 2.0], [0.02, 0.0, 0.9]]) {
    const leek = solid(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 5), 0x6fae58);
    leek.rotation.set(Math.PI / 2, 0, turn); g.add(at(leek, x, 0.3, z));
  }
  return g;
}

// 붕어찜(2026-12-22): 소반 위의 넓은 놋 냄비. 순무를 깔고 붕어 한 마리를 통째로 올려 쑥갓과 붉은 고추를 얹었다.
// 뚝배기에 토막이 든 조림과 한눈에 달라 보이게 그릇의 빛깔과 물고기의 모양을 다르게 했다
function crucianStew() {
  const g = new THREE.Group();
  // 소반: 둥근 상판과 짧은 다리 넷
  g.add(at(solid(new THREE.CylinderGeometry(0.31, 0.29, 0.03, 16), 0x9a6f40), 0, 0.165, 0));
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
    g.add(at(solid(new THREE.CylinderGeometry(0.026, 0.02, 0.15, 6), 0x8e6338), x, 0.075, z));
  }
  // 놋 냄비: 낮고 넓은 몸, 밝은 테, 양쪽 고리 손잡이
  g.add(at(solid(new THREE.CylinderGeometry(0.255, 0.215, 0.075, 16), 0xc19a4a, { roughness: 0.45, metalness: 0.25 }), 0, 0.218, 0));
  const rim = solid(new THREE.TorusGeometry(0.255, 0.014, 5, 20), 0xdcb968, { roughness: 0.4, metalness: 0.25 });
  rim.rotation.x = Math.PI / 2; g.add(at(rim, 0, 0.256, 0));
  for (const s of [-1, 1]) {
    const ring = solid(new THREE.TorusGeometry(0.036, 0.011, 5, 10, Math.PI), 0xdcb968, { roughness: 0.4, metalness: 0.25 });
    ring.rotation.set(Math.PI / 2, 0, s * Math.PI / 2); g.add(at(ring, s * 0.262, 0.245, 0));
  }
  // 갈색 양념 국물
  g.add(at(solid(new THREE.CylinderGeometry(0.24, 0.24, 0.012, 16), 0x9a5a2c, { roughness: 0.4 }), 0, 0.254, 0));
  // 깔아 둔 순무: 둥글게 썬 흰 조각
  for (const [x, z] of [[-0.15, -0.1], [0.15, -0.09], [-0.13, 0.12], [0.14, 0.12], [0.0, -0.16]]) {
    g.add(at(solid(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 10), 0xf3ece0), x, 0.264, z));
  }
  // 붕어 한 마리: 누런 몸에 짙은 등, 옅은 배, 꼬리와 등지느러미. 머리가 왼쪽을 본다
  const fish = new THREE.Group(); fish.position.set(-0.015, 0.292, 0.005); fish.rotation.y = -0.22; g.add(fish);
  const body = solid(new THREE.SphereGeometry(1, 12, 8), 0xb8a467, { roughness: 0.5 });
  body.scale.set(0.15, 0.036, 0.074); fish.add(body);
  const back = solid(new THREE.SphereGeometry(1, 10, 6), 0x6d7149, { roughness: 0.5 });
  back.scale.set(0.125, 0.03, 0.034); fish.add(at(back, 0.005, 0.008, -0.045));
  const belly = solid(new THREE.SphereGeometry(1, 10, 6), 0xf4e5ae, { roughness: 0.5 });
  belly.scale.set(0.11, 0.028, 0.03); fish.add(at(belly, -0.005, 0.004, 0.047));
  const tail = solid(new THREE.ConeGeometry(0.062, 0.085, 4), 0x907849, { roughness: 0.6 });
  tail.scale.set(1, 1, 0.22); tail.rotation.set(Math.PI / 2, 0, Math.PI / 2); fish.add(at(tail, 0.178, 0.004, 0));
  const fin = solid(new THREE.SphereGeometry(1, 6, 4), 0x907849, { roughness: 0.6 });
  fin.scale.set(0.06, 0.008, 0.026); fish.add(at(fin, 0.01, 0.016, -0.078));
  fish.add(at(solid(new THREE.SphereGeometry(0.011, 6, 5), 0x2b2620), -0.108, 0.03, 0.012));
  // 칼집 세 줄
  for (const x of [-0.045, 0.005, 0.055]) {
    const cut = solid(new THREE.BoxGeometry(0.008, 0.004, 0.07), 0x7a6a3c);
    cut.rotation.y = 0.35; fish.add(at(cut, x, 0.036, 0.0));
  }
  // 쑥갓과 붉은 고추
  for (const [x, z, turn] of [[-0.02, 0.11, 0.4], [0.07, 0.1, -0.3], [-0.09, -0.11, 1.0]]) {
    const leaf = solid(new THREE.SphereGeometry(1, 6, 4), 0x5f9150);
    leaf.scale.set(0.05, 0.008, 0.022); leaf.rotation.y = turn; g.add(at(leaf, x, 0.272, z));
  }
  for (const [x, z, turn] of [[0.02, 0.02, 0.6], [-0.06, 0.0, -0.5]]) {
    const pepper = solid(new THREE.CylinderGeometry(0.009, 0.006, 0.05, 5), 0xc8372d);
    pepper.rotation.set(Math.PI / 2, 0, turn); g.add(at(pepper, x, 0.332, z));
  }
  return g;
}

// 감성돔 구이(2026-12-22): 소반 위 네모난 쪽빛 접시에 통째로 구운 감성돔. 석쇠 자국 셋, 레몬 한 조각과 깻잎
function porgyGrill() {
  const g = new THREE.Group();
  g.add(at(solid(new THREE.CylinderGeometry(0.31, 0.29, 0.03, 16), 0x9a6f40), 0, 0.165, 0));
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
    g.add(at(solid(new THREE.CylinderGeometry(0.026, 0.02, 0.15, 6), 0x8e6338), x, 0.075, z));
  }
  // 접시: 낮은 네모 그릇과 밝은 안쪽
  g.add(at(solid(new THREE.BoxGeometry(0.5, 0.03, 0.3), 0x3f6078, { roughness: 0.5 }), 0, 0.195, 0));
  g.add(at(solid(new THREE.BoxGeometry(0.45, 0.012, 0.25), 0x587d96, { roughness: 0.5 }), 0, 0.212, 0));
  // 깻잎 한 장을 깔고 그 위에 생선
  const leaf = solid(new THREE.SphereGeometry(1, 8, 5), 0x4f8a4c);
  leaf.scale.set(0.12, 0.006, 0.085); leaf.rotation.y = 0.5; g.add(at(leaf, 0.12, 0.221, 0.03));
  const fish = new THREE.Group(); fish.position.set(-0.02, 0.25, 0); g.add(fish);
  // 감성돔은 몸이 높다. 노릇하게 구운 은회색 몸과 짙은 등, 밝은 배
  const body = solid(new THREE.SphereGeometry(1, 12, 8), 0xb9a98a, { roughness: 0.55 });
  body.scale.set(0.155, 0.034, 0.092); fish.add(body);
  const back = solid(new THREE.SphereGeometry(1, 10, 6), 0x6a6458, { roughness: 0.55 });
  back.scale.set(0.125, 0.03, 0.04); fish.add(at(back, 0.005, 0.006, -0.058));
  const belly = solid(new THREE.SphereGeometry(1, 10, 6), 0xe6dcc2, { roughness: 0.55 });
  belly.scale.set(0.11, 0.027, 0.034); fish.add(at(belly, -0.005, 0.003, 0.058));
  const tail = solid(new THREE.ConeGeometry(0.07, 0.09, 4), 0x5d6470, { roughness: 0.6 });
  tail.scale.set(1, 1, 0.2); tail.rotation.set(Math.PI / 2, 0, Math.PI / 2); fish.add(at(tail, 0.185, 0.002, 0));
  const fin = solid(new THREE.SphereGeometry(1, 6, 4), 0x5d6470, { roughness: 0.6 });
  fin.scale.set(0.085, 0.007, 0.028); fish.add(at(fin, 0.0, 0.012, -0.097));
  fish.add(at(solid(new THREE.SphereGeometry(0.011, 6, 5), 0x2b2620), -0.112, 0.028, 0.014));
  // 석쇠 자국
  for (const x of [-0.05, 0.0, 0.05]) {
    const mark = solid(new THREE.BoxGeometry(0.012, 0.004, 0.11), 0x4a3a2a);
    mark.rotation.y = 0.45; fish.add(at(mark, x, 0.033, 0));
  }
  // 레몬 조각
  const lemon = solid(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 10, 1, false, 0, Math.PI), 0xf2d54a, { roughness: 0.5 });
  lemon.rotation.y = -0.4; g.add(at(lemon, -0.17, 0.226, 0.07));
  return g;
}

// 송사리 어항(2026-12-22): 나무 받침 위의 둥근 유리 어항. 물과 자갈, 물풀 두 포기, 송사리 세 마리
function medakaBowl() {
  const g = new THREE.Group();
  // 받침
  g.add(at(solid(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 14), 0x8e6338), 0, 0.025, 0));
  // 자갈: 어항 바닥의 낮은 둔덕과 돌 몇 개
  const bed = solid(new THREE.SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28), 0xcdbf9e, { roughness: 0.9, side: THREE.DoubleSide });
  g.add(at(bed, 0, 0.29, 0));
  for (const [x, z, r, c] of [[-0.07, 0.03, 0.028, 0xb7a98a], [0.06, -0.04, 0.024, 0x9aa3a0], [0.02, 0.08, 0.02, 0xd9cfb4]]) {
    g.add(at(solid(new THREE.SphereGeometry(r, 6, 5), c), x, 0.125, z));
  }
  // 물풀
  for (const [x, z, h, lean] of [[-0.09, -0.04, 0.2, 0.18], [0.1, 0.03, 0.15, -0.22]]) {
    for (const s of [-1, 0, 1]) {
      const blade = solid(new THREE.CylinderGeometry(0.004, 0.009, h - Math.abs(s) * 0.04, 4), 0x4f9a5c);
      blade.rotation.z = lean + s * 0.3; g.add(at(blade, x + s * 0.016, 0.11 + (h - Math.abs(s) * 0.04) / 2, z));
    }
  }
  // 송사리 세 마리: 은빛 몸에 짙은 등, 작은 꼬리. 서로 다른 높이와 방향
  for (const [x, y, z, turn] of [[-0.05, 0.3, 0.07, 0.4], [0.07, 0.24, -0.02, 2.6], [-0.01, 0.36, -0.07, -1.0]]) {
    const fish = new THREE.Group(); fish.position.set(x, y, z); fish.rotation.y = turn; g.add(fish);
    const body = solid(new THREE.SphereGeometry(1, 8, 6), 0x9abeb1, { roughness: 0.4 });
    body.scale.set(0.05, 0.016, 0.014); fish.add(body);
    const back = solid(new THREE.SphereGeometry(1, 6, 4), 0x526f68, { roughness: 0.4 });
    back.scale.set(0.04, 0.008, 0.01); fish.add(at(back, 0, 0.011, 0));
    const tail = solid(new THREE.ConeGeometry(0.018, 0.03, 4), 0xb4d0b2, { roughness: 0.5 });
    tail.scale.set(1, 1, 0.25); tail.rotation.z = Math.PI / 2; fish.add(at(tail, 0.06, 0, 0));
  }
  // 물: 어항보다 조금 작은 구의 아래쪽. 유리: 위가 열린 구와 두꺼운 테. 비치는 것은 그림자를 드리우지 않는다
  const water = solid(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.7), 0x7fc4d8, { roughness: 0.15, transparent: true, opacity: 0.32, depthWrite: false });
  water.castShadow = false; g.add(at(water, 0, 0.29, 0));
  const top = solid(new THREE.CircleGeometry(0.162, 16), 0x9fd6e6, { roughness: 0.1, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  top.castShadow = false; top.rotation.x = -Math.PI / 2; g.add(at(top, 0, 0.408, 0));
  const glass = solid(new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.8), 0xe8f6fa, { roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  glass.castShadow = false; g.add(at(glass, 0, 0.29, 0));
  const rim = solid(new THREE.TorusGeometry(0.127, 0.012, 6, 18), 0xd4ecf2, { roughness: 0.1, transparent: true, opacity: 0.75 });
  rim.castShadow = false; rim.rotation.x = Math.PI / 2; g.add(at(rim, 0, 0.464, 0));
  return g;
}

const BUILD = { turnip_basket: turnipBasket, berry_basket: berryBasket, sunflower_vase: sunflowerVase, mackerel_stew: mackerelStew, crucian_stew: crucianStew, porgy_grill: porgyGrill, medaka_bowl: medakaBowl };
// item: farming.js MAKES 의 이름. 모르는 것이면 빈 묶음을 돌려준다
export function buildMade(item) {
  const g = BUILD[item] ? tint(BUILD[item]()) : new THREE.Group(); // 조각이 스무 개 안팎이라 이어 그린다
  g.name = `Made:${item}`;
  return g;
}
export const MADE_MODELS = Object.freeze(Object.keys(BUILD));
