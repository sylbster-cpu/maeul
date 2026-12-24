// 초원의 밭과 씨앗 주머니를 그린다 (11단계 "공동생활 알파", 2026-12-16 사용자 결정: 초원 한쪽의 고정된 밭).
// 자리와 규칙은 farming.js 에 있고 여기서는 그림만 그린다. 밭 칸은 누를 수 있다(userData.special = 'life:plot:칸번호').
// 흙과 고랑은 낮아서 그 위로 걸어 다닌다(길 찾기는 밭을 막힌 곳으로 보지 않는다).
import * as THREE from './three.js';
import { FARM, PLOTS, PLOT_SIZE, SLOT_SEEDS } from './farming.js';
import { seasonMark } from './season.js';
import { fuse } from './model-kit.js';

const TIE = { turnip: 0xb99ad6, strawberry: 0xd8504c, sunflower: 0xf1c232 }; // 씨앗 주머니의 끈 색

export function createFarmView(parent, calm = false) {
  const root = new THREE.Group(); root.name = 'Farm'; parent.add(root);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
  const soil = mat(0xbb8960), tilled = mat(0x734630), ridge = mat(0x985f3f), wood = mat(0xa8764b);
  const leaf = mat(0x90bd45), leafDark = mat(0x47854d), stem = mat(0x6e9a52);
  const bulb = mat(0xf3ece0), bulbTop = mat(0xb48cc9), berry = mat(0xff3941), petal = mat(0xf5c531), seedHead = mat(0x6b4a2b), sack = mat(0xd9c39a);
  const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, 8, 5), rod = new THREE.CylinderGeometry(1, 1, 1, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  function part(g, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, shadow = true) {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    mesh.castShadow = shadow; mesh.receiveShadow = true; g.add(mesh); return mesh;
  }

  // 고정된 조각들을 정점 색으로 합쳐 칸이나 작물 하나를 한 번에 그린다.
  const painted = mat(0xffffff, { vertexColors: true });
  const cache = new Map();
  function model(key, draw) {
    if (!cache.has(key)) {
      const group = new THREE.Group();
      draw(group);
      group.updateMatrixWorld(true);
      const pos = [], normal = [], color = [], indices = [];
      group.traverse((m) => {
        if (!m.isMesh) return;
        const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
        const offset = pos.length / 3;
        pos.push(...geo.attributes.position.array);
        normal.push(...geo.attributes.normal.array);
        const count = geo.index?.count ?? geo.attributes.position.count;
        for (let i = 0; i < count; i++) indices.push(offset + (geo.index ? geo.index.getX(i) : i));
        for (let i = 0; i < geo.attributes.position.count; i++) color.push(...m.material.color.toArray());
        geo.dispose();
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(indices);
      for (const [name, data] of Object.entries({ position: pos, normal, color })) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
      }
      cache.set(key, geometry);
    }
    return cache.get(key);
  }
  const straw = mat(0xf2c78c), white = mat(0xfff7d5);
  const clod = new THREE.IcosahedronGeometry(1), pebble = new THREE.OctahedronGeometry(1);
  const bed = model('bed', (g) => {
    part(g, box, tilled, 0, 0.06, 0, PLOT_SIZE, 0.07, PLOT_SIZE);
    for (const dz of [-0.36, 0, 0.36]) {
      part(g, clod, ridge, 0, 0.091, dz, 0.61, 0.055, 0.19);
      for (let k = 0; k < 4; k++) part(g, pebble, k % 2 ? soil : tilled, k * 0.27 - 0.42, 0.127, dz + Math.sin(k + dz * 5) * 0.08, 0.044, 0.025, 0.035);
    }
  });
  // 밭 터: 밝은 흙 바닥과 네 귀퉁이의 낮은 말뚝
  const ground = new THREE.Group(); ground.position.set(FARM.x, 0, FARM.z); root.add(ground);
  part(ground, model('border', (g) => {
    part(g, box, soil, 0, 0.025, 0, FARM.w, 0.05, FARM.d);
    for (const sx of [-1, 1]) {
      const x = sx * (FARM.w / 2 - 0.1);
      for (const sz of [-1, 1]) {
        const z = sz * (FARM.d / 2 - 0.1);
        part(g, rod, wood, x, 0.21, z, 0.093, 0.42, 0.093);
        part(g, rod, straw, x, 0.415, z, 0.094, 0.025, 0.094);
        part(g, rod, straw, x, 0.31, z, 0.1, 0.045, 0.1);
      }
      part(g, box, wood, x, 0.17, 0, 0.07, 0.13, FARM.d - 0.2);
      part(g, box, straw, x, 0.24, 0, 0.072, 0.014, FARM.d - 0.2);
    }
  }), painted, 0, 0, 0, 1, 1, 1, false);

  // 누른 칸과 다 자란 칸을 알리는 고리
  const ringGeo = new THREE.RingGeometry(0.5, 0.58, 24); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });

  const plots = PLOTS.map((p, i) => {
    const g = new THREE.Group(); g.name = 'FarmPlot'; g.userData.special = `life:plot:${i}`; g.position.set(p.x, 0, p.z); root.add(g);
    part(g, bed, painted, 0, 0, 0, 1, 1, 1, false);
    part(g, box, hitMat, 0, 0.3, 0, PLOT_SIZE + 0.1, 0.6, PLOT_SIZE + 0.1, false);
    const chosen = part(g, ringGeo, ringMat(0xfff2c4), 0, 0.16, 0, 1.15, 1, 1.15, false); chosen.visible = false;
    const ripe = part(g, ringGeo, ringMat(0xffce32), 0, 0.155, 0, 0.95, 1, 0.95, false); ripe.visible = false;
    const plant = new THREE.Group(); plant.position.y = 0.1; plant.scale.setScalar(1.45); g.add(plant); // 멀리서도 알아보게 조금 크게 그린다
    return { g, plant, chosen, ripe, key: '' };
  });

  // 작물 그림. stage: 0 갓 심음, 1 싹, 2 자람, 3 다 자람
  function buildPlant(g, crop, stage) {
    if (stage === 0) {
      part(g, ball, tilled, 0, 0.04, 0, 0.26, 0.08, 0.23);
      for (const x of [-0.07, 0.07]) part(g, ball, straw, x, 0.115, x / 2, 0.045, 0.026, 0.032);
    }
    if (stage < 2) {
      part(g, box, wood, -0.3, 0.17, -0.26, 0.035, 0.32, 0.035);
      part(g, box, mat(TIE[crop]), -0.3, 0.31, -0.26, 0.19, 0.13, 0.036).rotation.y = 0.7;
      if (!stage) return;
    }
    if (stage === 1) {
      part(g, rod, stem, 0, 0.07, 0, 0.018, 0.14, 0.018);
      for (const s of [-1, 1]) part(g, ball, leaf, s * 0.07, 0.15, 0, 0.085, 0.022, 0.05).rotation.z = s * 0.5;
      return;
    }
    const full = stage === 3;
    if (crop === 'turnip') {
      if (full) { part(g, ball, bulb, 0, 0.07, 0, 0.19, 0.16, 0.19); part(g, ball, bulbTop, 0, 0.13, 0, 0.165, 0.1, 0.165); }
      const n = full ? 6 : 4, h = full ? 0.42 : 0.26;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, m = part(g, ball, k % 2 ? leaf : leafDark, Math.sin(a) * 0.13, (full ? 0.2 : 0.06) + h / 2, Math.cos(a) * 0.1, 0.095, h / 2, 0.035);
        m.rotation.set(0.72, a, 0, 'YXZ');
      }
    } else if (crop === 'strawberry') {
      const r = full ? 0.3 : 0.2;
      part(g, ball, leafDark, 0, r * 0.55, 0, r, r * 0.6, r);
      for (let k = 0; k < 5; k++) { const a = k * 1.26 + 0.3; part(g, ball, leaf, Math.sin(a) * r * 0.6, r * 0.85, Math.cos(a) * r * 0.6, r * 0.42, r * 0.2, r * 0.42); }
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.7;
        const x = Math.sin(a) * r * 0.88, z = Math.cos(a) * r * 0.88;
        if (full) {
          const y = k % 2 ? 0.24 : 0.17;
          part(g, ball, berry, x, y, z, 0.094, 0.112, 0.094);
          part(g, clod, leaf, x, y + 0.095, z, 0.08, 0.03, 0.08);
          part(g, clod, white, x + 0.054, y + 0.04, z + 0.066, 0.016, 0.017, 0.016);
        } else {
          for (let j = 0; j < 5; j++) part(g, clod, white, x + Math.cos(j * 1.257) * 0.045, 0.218, z + Math.sin(j * 1.257) * 0.045, 0.04, 0.021, 0.04);
          part(g, clod, petal, x, 0.237, z, 0.032, 0.02, 0.032);
        }
      }
    } else {
      const h = full ? 1.2 : 0.6;
      part(g, rod, stem, 0, h / 2, 0, 0.028, h, 0.028);
      for (let k = 0; k < (full ? 4 : 2); k++) { const s = k % 2 ? 1 : -1; part(g, ball, leaf, s * 0.14, h * (0.3 + k * 0.14), 0, 0.14, 0.025, 0.075).rotation.z = s * 0.45; }
      if (!full) { part(g, ball, leafDark, 0, h + 0.03, 0, 0.065, 0.075, 0.065); return; }
      // 꽃은 남쪽(카메라 쪽)으로 조금 숙여 얼굴이 보이게 한다
      const head = new THREE.Group(); head.position.set(0, h, 0.04); head.rotation.set(0.88, 0.7, 0, 'YXZ'); g.add(head);
      part(head, rod, seedHead, 0, 0, 0, 0.13, 0.05, 0.13);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; part(head, ball, k % 2 ? petal : mat(0xff9925), Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2, 0.05, 0.015, 0.1).rotation.y = a; }
    }
  }
  function clear(g) { for (const child of [...g.children]) g.remove(child); }

  // 씨앗 주머니: 한 시간대에 놓이는 수만큼 만들어 두고 자리만 옮긴다
  const seeds = [], SEED_RING = 0xfff2c4;
  for (let i = 0; i < SLOT_SEEDS; i++) {
    const g = new THREE.Group(); g.name = 'FarmSeed'; g.visible = false; g.scale.setScalar(1.7); root.add(g); // 풀밭에서 눈에 띄게 크게 그린다
    part(g, ball, sack, 0, 0.13, 0, 0.15, 0.13, 0.15);
    part(g, rod, sack, 0, 0.27, 0, 0.05, 0.08, 0.05); fuse(g);
    const tie = part(g, rod, mat(0xffffff), 0, 0.235, 0, 0.066, 0.03, 0.066);
    const glint = part(g, ringGeo, ringMat(SEED_RING), 0, 0.02, 0, 0.62, 1, 0.62, false);
    seeds.push({ g, tie, glint, on: false, phase: i * 1.7 });
  }

  const plantGeo = (crop, stage) => model(crop + stage, (g) => buildPlant(g, crop, stage));
  const lift = new THREE.Group(); root.add(lift);
  let elapsed = 1;
  return {
    // 계절(src/season.js): 씨앗 주머니의 밝은 고리는 눈 덮인 땅과 누런 가을 풀밭에서 옅어져 빛깔을 바꾼다
    setSeason(season) { for (const s of seeds) s.glint.material.color.setHex(seasonMark('seed', SEED_RING, season)); },
    // 저장이 성공했을 때만 방금 거둔 작물이 잠시 솟았다가 사라진다.
    celebrate(index, crop) {
      if (calm) return;
      clear(lift);
      part(lift, plantGeo(crop, 3), painted, 0, 0, 0, 1, 1, 1, false);
      lift.position.copy(plots[index].g.position);
      elapsed = 0;
    },
    targets: plots.map((p) => p.g),
    // 칸마다 자란 정도. list[i] = null | { crop, stage, ripe } (farming.js plotGrowth 의 답)
    setPlots(list) {
      plots.forEach((p, i) => {
        const now = list[i] || null, key = now ? `${now.crop}:${now.stage}` : '';
        p.ripe.visible = !!now?.ripe;
        if (key === p.key) return;
        p.key = key; clear(p.plant);
        if (now) part(p.plant, plantGeo(now.crop, now.stage), painted, 0, 0, 0);
      });
    },
    // 지금 놓인 씨앗들. list = [{ x, z, crop }]
    setSeeds(list) {
      seeds.forEach((s, i) => {
        const now = list[i];
        s.on = !!now;
        if (!now) { s.g.visible = false; return; }
        s.g.position.set(now.x, 0, now.z); s.tie.material.color.setHex(TIE[now.crop] || 0xffffff);
      });
    },
    select(index) { plots.forEach((p, i) => { p.chosen.visible = i === index; }); },
    // show: 초원 가까이에 있을 때만 그린다
    update(t, show) {
      root.visible = !!show;
      if (elapsed < 1) {
        elapsed = Math.min(1, elapsed + Math.max(0, t - (lift.userData.last ?? t)) / 0.52);
        lift.position.y = 0.1 + 1.1 * elapsed * (2 - elapsed);
        lift.scale.setScalar(1.45 * (1 - elapsed ** 3));
        if (elapsed === 1) clear(lift);
      }
      lift.userData.last = t;
      if (!show) return;
      for (const s of seeds) {
        s.g.visible = s.on;
        if (!s.on) continue;
        s.g.position.y = calm ? 0 : Math.max(0, Math.sin(t * 2.2 + s.phase)) * 0.07;
        s.glint.material.opacity = calm ? 0.8 : 0.55 + 0.35 * Math.sin(t * 3 + s.phase);
      }
      for (const p of plots) if (p.ripe.visible) p.ripe.material.opacity = calm ? 0.85 : 0.6 + 0.3 * Math.sin(t * 2.6 + p.g.position.x);
    },
    // 자동 시험이 읽는다
    get state() { return { plots: plots.map((p) => p.key), seeds: seeds.filter((s) => s.on).map((s) => ({ x: s.g.position.x, z: s.g.position.z })), chosen: plots.findIndex((p) => p.chosen.visible) }; },
  };
}
