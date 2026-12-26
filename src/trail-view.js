// 숲 공터에서 서쪽으로 길게 이어지는 숲길과 그 끝의 공동 쉼터 집 (2026-12-01 사용자 결정: "표지판 없애고 나무가 우거진
// 숲을 길게 내어서 길 끝에 공동 쉼터 집이 있으면 좋겠어요"). 자리와 모양은 parts.js TRAIL·SHELTER_HOUSE 와
// forest.js 의 숲길 규칙을 따른다. 걷기와 카메라는 이 파일이 아니라 character.js 와 main.js 가 맡는다.
import { fuse } from './model-kit.js';
import * as THREE from './three.js';
import { surfaceMap, roofFaces, roofSlab, canopyGeometry, worldUV } from './art-style.js';
import { TRAIL, SHELTER_HOUSE } from './parts.js';
import { trailPoint, trailTrees, trailNearest, TRAIL_LENGTH, TRAIL_CHASE_S, seededRandom, FOREST_SEED, TRAIL_GATHER_SPOTS } from './forest.js';
import { flatBlossom } from './forest-view.js';
import { addWind } from './wind-shader.js';
import { PRESETS } from './particles.js';
import { seasonColor, seasonTint, seasonGround } from './season.js';

// 중심선을 따라 폭 2×half 인 띠. s0 부터 s1 까지 step 마다 자른다(끝을 넘으면 곧게 늘인다)
function ribbon(s0, s1, half, step = 0.5) {
  const pos = [], idx = [];
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i <= n; i++) {
    const p = trailPoint(s0 + (s1 - s0) * (i / n));
    const nx = -p.tz, nz = p.tx; // 길의 왼쪽
    pos.push(p.x + nx * half, 0, p.z + nz * half, p.x - nx * half, 0, p.z - nz * half);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // 감는 방향과 상관없이 위를 보게 한다
  const normals = geo.attributes.normal;
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return geo;
}

// 숲길 끝의 공동 쉼터 집. 문은 동쪽 벽(숲길 쪽)에 있다. 집 어디를 눌러도 쉼터로 가는 뜻으로 받는다(special 'shelter')
function buildShelterHouse() {
  const h = SHELTER_HOUSE;
  const g = new THREE.Group();
  g.position.set(h.x, 0, h.z);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
  const wallMat=mat(0xd3ab74,{map:surfaceMap('wood',h.w,2.5)}),trimMat=mat(0x8a5f3a,{map:surfaceMap('wood')}),roofMat=mat(0x9b5038),stoneMat=mat(0xa8a293,{map:surfaceMap('stone')});
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const WALL = 2.5, RISE = 1.9, EAVE = 0.45;
  add(new THREE.BoxGeometry(h.w, WALL, h.d), wallMat, 0, WALL / 2, 0);
  // 통나무 느낌의 가로 띠
  for (const y of [0.55, 1.25, 1.95]) add(new THREE.BoxGeometry(h.w + 0.04, 0.07, h.d + 0.04), trimMat, 0, y, 0);
  // 박공(동서 두 면의 세모 벽)과 지붕 두 쪽. 용마루는 동서로 뻗는다
  const gable = new THREE.Shape();
  gable.moveTo(-h.d / 2, 0); gable.lineTo(0, RISE); gable.lineTo(h.d / 2, 0); gable.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth: h.w, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-h.w / 2, WALL, 0);
  add(gableGeo, wallMat, 0, 0, 0);
  const span = h.d / 2 + EAVE, slope = Math.hypot(span, RISE * (span / (h.d / 2))), tilt = Math.atan2(RISE, h.d / 2);
  for (const side of [-1, 1]) {
    const slab = add(new THREE.BoxGeometry(h.w + 0.9, 0.2, slope), roofMat, 0, WALL + RISE - (span / 2) * Math.tan(tilt) + 0.1, side * span / 2);
    slab.material=roofFaces(roofMat,h.w+.9,slope);slab.geometry=roofSlab(slab.geometry);
    slab.rotation.x = side * tilt;
  }
  add(new THREE.BoxGeometry(0.55, 1.3, 0.55), stoneMat, -0.9, WALL + RISE * 0.75, -1.1); // 굴뚝
  // 동쪽 면: 문, 문틀, 따뜻한 빛의 창 둘, 디딤돌, 등불
  const front = h.w / 2;
  add(new THREE.BoxGeometry(0.08, 1.95, 1.25), trimMat, front + 0.02, 0.975, 0);
  add(new THREE.BoxGeometry(0.1, 1.8, 1.0), mat(0x6a4126), front + 0.05, 0.9, 0);
  add(new THREE.SphereGeometry(0.05, 8, 6), mat(0xe8c25a, { metalness: 0.6, roughness: 0.4 }), front + 0.12, 0.95, 0.36);
  const glow = mat(0xffe2a0, { emissive: 0xffc66a, emissiveIntensity: 0.85 });
  for (const z of [-1.6, 1.6]) {
    add(new THREE.BoxGeometry(0.08, 0.82, 0.92), trimMat, front + 0.02, 1.45, z);
    add(new THREE.BoxGeometry(.1,.66,.76),glow,front+.04,1.45,z);
    add(new THREE.BoxGeometry(.13,.68,.055),trimMat,front+.09,1.45,z);
    add(new THREE.BoxGeometry(.13,.055,.78),trimMat,front+.09,1.45,z);
    add(new THREE.BoxGeometry(.20,.09,1.06),trimMat,front+.12,1.0,z);
  }
  // 박공 가운데의 둥근 창
  add(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16).rotateZ(Math.PI / 2), glow, front + 0.03, WALL + 0.62, 0);
  add(new THREE.BoxGeometry(0.75, 0.12, 1.5), stoneMat, front + 0.42, 0.05, 0);
  add(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6), trimMat, front + 0.75, 0.75, 1.05);
  add(new THREE.SphereGeometry(0.15, 10, 8), glow, front + 0.75, 1.58, 1.05);
  fuse(g); g.traverse((o) => { o.userData.special = 'shelter'; });
  return g;
}

// 계절의 빛깔(2026-12-23, src/season.js). 재질 하나에 색이 곱해지는 묶음은 재질의 빛깔을 배수로 바꾼다(1보다 클 수 있다)
const setTint = (material, tint) => material.color.setRGB(tint[0], tint[1], tint[2]);

export function createTrailView(parent, { calm = false, fx = null } = {}) {
  // 바람: 나무는 땅에서 1칸 위부터, 높을수록 흔들린다(줄기와 잎이 같은 높이에서 같이 움직여 떨어져 보이지 않는다).
  // 덤불은 낮게 조금. 움직임 줄이기를 켜면 넣지 않는다(정돈 둘째 묶음, src/wind-shader.js)
  const windy = (m, opts) => (calm ? m : addWind(m, opts));
  const group = new THREE.Group();
  parent.add(group);

  // 숲 바닥(나무 사이의 그늘진 땅)과 흙길. 색 하나로 칠해 굽은 곳에서 띠가 겹쳐도 티가 나지 않게 한다
  const FLOOR = 0x5c8250;
  const floor = new THREE.Mesh(worldUV(ribbon(TRAIL_CHASE_S - 1.5, TRAIL_LENGTH + 11, 9),8), new THREE.MeshStandardMaterial({ color: FLOOR,map:surfaceMap('grass'),roughness: 1 }));
  floor.position.y = -0.05; floor.receiveShadow = true; group.add(floor);
  const path = new THREE.Mesh(worldUV(ribbon(0, TRAIL_LENGTH + 0.4, TRAIL.half, 0.4)), new THREE.MeshStandardMaterial({ color: 0xc5ab7e,map:surfaceMap('sand'), roughness: 1 }));
  path.position.y = 0.006; path.receiveShadow = true; group.add(path);

  // 같은 모양을 많이 그리는 것(나무·덤불·꽃)은 숲길을 따라 몇 토막으로 나눠 한 번에 그린다(InstancedMesh).
  // 한 덩어리로 그리면 화면 밖의 먼 숲까지 늘 그려 느려졌다(이 컨테이너에서 마당 초당 14→9장). 토막마다 둘레 구를 셈해
  // 카메라와 그림자 범위 밖의 토막은 건너뛴다.
  // 길 양쪽을 따로 묶고 9칸씩 자른다. 18칸씩 양쪽을 함께 묶었더니 둘레 구가 반지름 13~16칸이나 되어, 마당 집 앞에서
  // 화면에 한 그루도 없는 숲길 나무 토막 7개(삼각형 8,200개)를 늘 그렸다(GPT 검토 PR #58 8d4ad2a 뒤 main 과 견주다 찾음)
  const CHUNK = 9; // 숲길을 따라 이만큼씩 자른다
  const base = new THREE.Object3D(), part = new THREE.Object3D(), m = new THREE.Matrix4(), color = new THREE.Color();
  // 계절에 따라 다시 칠할 묶음: { mesh, list, tone(it) → 여름의 빛깔, kind }
  const painted = [];
  function chunked(items, parts) {
    const groups = new Map();
    for (const it of items) {
      const n = trailNearest(it.x, it.z);
      const side = (it.x - n.x) * -n.tz + (it.z - n.z) * n.tx < 0 ? 'a' : 'b'; // 길의 어느 쪽인가
      const k = `${Math.floor(Math.max(0, n.s) / CHUNK)}${side}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    let count = 0;
    for (const list of groups.values()) {
      for (const { geometry, material, place, shadow, tone, kind } of parts) {
        const mesh = new THREE.InstancedMesh(geometry, material, list.length);
        if (tone) painted.push({ mesh, list, tone, kind });
        list.forEach((it, i) => place(it, i, mesh));
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.castShadow = !!shadow;
        group.add(mesh);
        count++;
      }
    }
    return count;
  }

  // 빽빽한 나무 (forest.js trailTrees). 마당의 나무와 같은 모양이고, 숲 깊이 들어갈수록 조금 크다
  const spots = trailTrees();
  const leafGeo = canopyGeometry(1.5,{dense:true}), topGeo = canopyGeometry(1.5,{single:true});
  // 잎은 위가 밝고 아래가 어두우므로 세로축으로만 돌린다. 옆으로 굴리면 위아래가 뒤집힌 나무가 생긴다
  // 줄기의 무늬는 결이 세로로 서게 돌린다(무늬의 결은 가로다)
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.6, 9, 1, true), bark = trunkGeo.attributes.uv;
  for (let i = 0; i < bark.count; i++) bark.setXY(i, bark.getY(i) * 0.7, bark.getX(i));
  const leafMat = windy(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, map: surfaceMap('leaf') }), { from: 1, amount: 0.03, key: 'trail-tree' });
  const greens = [0x3f8f58, 0x4f9d5d, 0x2f7a4a, 0x62ad62, 0x356f45];
  // 숲길 어귀(걷는 범위 바로 바깥)의 나무는 작고, 안으로 12칸쯤 들어가며 제 크기가 된다(숲 가장자리의 어린 나무).
  // 어귀의 큰 나무는 한 번에 그려 비치게 할 수 없는데, 서쪽에서 내려다보면 숲의 발견 자리를 가렸다(test/forest.mjs, 카메라 270도)
  const treeBase = (t) => {
    const s = trailNearest(t.x, t.z).s;
    const deep = Math.min(1, s / TRAIL_LENGTH);
    const edge = Math.min(1, Math.max(0.5, 0.5 + 0.5 * (s - TRAIL_CHASE_S + 1) / 12));
    base.position.set(t.x, 0, t.z); base.rotation.set(0, t.turn, 0); base.scale.setScalar(t.size * (1 + 0.25 * deep) * edge); base.updateMatrix();
    return base.matrix;
  };
  const treeMeshes = chunked(spots, [
    { geometry: trunkGeo, material: windy(new THREE.MeshStandardMaterial({ color: 0x8c5b3b, roughness: 1, map: surfaceMap('wood') }), { from: 1, amount: 0.03, key: 'trail-tree' }), shadow: true,
      place: (t, i, mesh) => { part.position.set(0, 1.25, 0); part.rotation.set(0, 0, 0); part.scale.set(1, 1.55, 1); part.updateMatrix(); mesh.setMatrixAt(i, m.multiplyMatrices(treeBase(t), part.matrix)); } },
    { geometry: leafGeo, material: leafMat, shadow: true,
      place: (t, i, mesh) => { part.position.set(0, 3.1, 0); part.rotation.set(0, t.turn * 2.1, 0); part.scale.setScalar(1.12); part.updateMatrix(); mesh.setMatrixAt(i, m.multiplyMatrices(treeBase(t), part.matrix)); mesh.setColorAt(i, color.setHex(greens[t.tone])); }, kind: 'leaf', tone: (t) => greens[t.tone] },
    { geometry: topGeo, material: leafMat, shadow: true,
      place: (t, i, mesh) => { part.position.set(0.3, 4.55, -0.2); part.rotation.set(0, t.turn, 0); part.scale.setScalar(0.62); part.updateMatrix(); mesh.setMatrixAt(i, m.multiplyMatrices(treeBase(t), part.matrix)); mesh.setColorAt(i, color.setHex(greens[(t.tone + 2) % greens.length])); }, kind: 'leaf', tone: (t) => greens[(t.tone + 2) % greens.length] },
  ]);

  // 길가의 덤불과 고사리. 걷는 띠 가장자리 바깥에 낮게 깔린다
  const rand = seededRandom(FOREST_SEED + 31);
  const bushes = [];
  for (let s = TRAIL_CHASE_S - 1; s < TRAIL_LENGTH - 1; s += 0.7 + rand() * 0.9) {
    const p = trailPoint(s), side = rand() < 0.5 ? -1 : 1, off = TRAIL.walk + 0.25 + rand() * 0.9;
    bushes.push({ x: p.x - p.tz * side * off, z: p.z + p.tx * side * off, size: 0.5 + rand() * 0.5, turn: rand() * 6.28, tone: Math.floor(rand() * 3) });
  }
  const bushMat = windy(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, map: surfaceMap('leaf') }), { from: 0, amount: 0.12, key: 'trail-bush' });
  chunked(bushes, [{ geometry: canopyGeometry(0.55, { single: true }), material: bushMat,
    place: (b, i, mesh) => {
      base.position.set(b.x, 0.22 * b.size, b.z); base.rotation.set(0, b.turn, 0); base.scale.set(b.size, b.size * 0.7, b.size); base.updateMatrix();
      mesh.setMatrixAt(i, base.matrix); mesh.setColorAt(i, color.setHex([0x4c8a48, 0x5e9a4a, 0x3d7a44][b.tone]));
    } }]);

  // 길가에 핀 작은 꽃(따뜻한 빛깔). 걷는 띠 가장자리 안팎에 흩어진다.
  // 땅에 납작하게 핀 다섯 잎 모양이다. 동그란 알로 두었더니 길가 주울 거리(솔방울·버섯·깃털)와 크기·빛깔이 닮아
  // 주울 거리를 장식으로 알고 지나쳤다(2026-12-02 사용자 관찰). 버섯 갓과 닮은 주황은 빼고 연보라를 넣었고,
  // 주울 거리 자리 0.8칸 안에는 피우지 않는다(무작위 순서는 그대로 두어 나머지 꽃 자리는 바뀌지 않는다)
  const flowers = [];
  for (let s = TRAIL_CHASE_S; s < TRAIL_LENGTH - 0.5; s += 0.35 + rand() * 0.6) {
    const p = trailPoint(s), side = rand() < 0.5 ? -1 : 1, off = TRAIL.half + 0.35 + rand() * 1.4;
    const f = { x: p.x - p.tz * side * off, z: p.z + p.tx * side * off, size: 0.6 + rand() * 0.6, tone: Math.floor(rand() * 4) };
    if (!TRAIL_GATHER_SPOTS.some((g) => Math.hypot(g.x - f.x, g.z - f.z) < 0.8)) flowers.push(f);
  }
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  chunked(flowers, [{ geometry: flatBlossom(0.1), material: flowerMat,
    place: (f, i, mesh) => {
      base.position.set(f.x, 0.02, f.z); base.rotation.set(0, f.size * 9.1, 0); base.scale.setScalar(f.size); base.updateMatrix();
      mesh.setMatrixAt(i, base.matrix); mesh.setColorAt(i, color.setHex([0xfff3d6, 0xf7d36a, 0xf3b6c4, 0xd8c6ef][f.tone]));
    } }]);

  const shelterHouse = buildShelterHouse();
  group.add(shelterHouse);

  // 등불과 창이 아주 조금 일렁인다(움직임 줄이기를 켜면 가만히 있다)
  const glowMats = new Set();
  shelterHouse.traverse((o) => { if (o.material?.emissiveIntensity) glowMats.add(o.material); });
  let clock = 0;
  // 굴뚝 연기(정돈 둘째 묶음): 캐릭터가 쉼터 집에서 28칸 안에 있을 때만, 0.7초마다 한 덩이(GPT 의견: 다가갈 때만 조금).
  // 굴뚝 꼭대기는 buildShelterHouse 의 굴뚝(가운데에서 서쪽 0.9, 북쪽 1.1, 높이 약 4.6)
  const chimney = { x: SHELTER_HOUSE.x - 0.9, y: 4.65, z: SHELTER_HOUSE.z - 1.1 };
  let smokeWait = 0, smoke = 0;
  // 계절의 빛깔로 다시 칠한다(바뀔 때 한 번). 잎은 그루마다 따로 칠해 단풍과 꽃나무가 섞이고, 덤불과 꽃은 재질의 빛깔을 바꾼다
  let season = 'summer';
  function setSeason(next) {
    season = next;
    floor.material.color.setRGB(...seasonGround(FLOOR, season));
    for (const { mesh, list, tone, kind } of painted) {
      // 한 그루의 두 덩이(아래, 위)가 같은 빛깔 무리에 들게 그루의 색 번호로 고른다
      list.forEach((it, i) => mesh.setColorAt(i, color.setHex(seasonColor(kind, tone(it), season, it.tone))));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    setTint(bushMat, seasonTint('bush', 0x4c8a48, season));
    setTint(flowerMat, seasonTint('flower', 0xf3b6c4, season));
  }
  return {
    shelterHouse,
    setSeason,
    get season() { return season; },
    // 자동 시험이 읽는다: 숲길 바닥과 첫 나무 잎의 지금 빛깔
    get tones() { const c = new THREE.Color(); painted[0]?.mesh.getColorAt(0, c); return { floor: floor.material.color.getHex(), leaf: c.getHex() }; },
    treeCount: spots.length,
    treeMeshes, // 나무를 그리는 묶음 수(토막 × 세 부분, 자동 시험이 읽는다)
    get smoke() { return smoke; }, // 피운 연기 덩이 수(자동 시험이 읽는다)
    // who: 캐릭터 자리(마당에 있을 때만 준다)
    update(dt, who = null) {
      if (calm) return;
      clock += dt;
      for (const mat of glowMats) mat.emissiveIntensity = 0.8 + 0.08 * Math.sin(clock * 2.3) + 0.04 * Math.sin(clock * 7.1);
      if (fx && who && Math.hypot(who.x - SHELTER_HOUSE.x, who.z - SHELTER_HOUSE.z) < 28) {
        smokeWait -= dt;
        if (smokeWait <= 0) {
          smokeWait = 0.7;
          if (fx.emit(PRESETS.smoke(chimney.x + (Math.random() - 0.5) * 0.15, chimney.y, chimney.z + (Math.random() - 0.5) * 0.15), group, { decor: true })) smoke++;
        }
      }
    },
  };
}
