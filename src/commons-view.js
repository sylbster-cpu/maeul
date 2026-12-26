// 광장과 초원의 모습 (10단계 "마을 넓히기" 첫 묶음: 지도). 자리와 걷는 범위는 commons.js 를 따른다.
// 걷기와 카메라는 이 파일이 아니라 character.js 와 view.js 가 맡는다. 여기 있는 것은 누르는 대상이 아니다.
import * as THREE from './three.js';
import { surfaceMap, canopyGeometry, blossomGeometry, worldUV } from './art-style.js';
import { roundedRockGeometry,treeTrunkGeometry,compactVisibleDecoration,lawnGeometry,softRibbon } from './nature-art.js';
import { lowDetail } from './render-detail.js';
import { FARM } from './farming.js';
import { SIGN_FONT, whenFont } from './sign-font.js';
import { PLAZA, MEADOW, LINKS, FOUNTAIN, BENCHES, FLOWERBEDS, HABITATS, ROCKS, GROVE_TREES, COMMON_PATHS, COMMON_PATH_HALF, SIGNPOSTS } from './commons.js';
import { DEEPWOOD } from './deepwood.js';
import { seededRandom } from './forest.js';
import { addWind } from './wind-shader.js';
import { addVeil, paintSeason } from './season-veil.js';
import { seasonColor, seasonTint, seasonGround } from './season.js';
import { plazaSnowGeometry } from './plaza-snow.js';

const SEED = 20261209;
// 가장자리가 옅어지는 땅과 길의 재질. 땅(-2), 길(-1), 다른 비치는 것(0)의 차례로 그린다
const SOFT = { vertexColors: true, transparent: true, depthWrite: false };

// 꺾이는 점들을 부드럽게 이은 폭 2×half 의 띠
function ribbon(points, half, step = 0.5) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5);
  const n = Math.max(2, Math.ceil(curve.getLength() / step));
  return softRibbon(THREE, Array.from({ length: n + 1 }, (_, i) => { const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n); return { x: p.x, z: p.z, tx: t.x, tz: t.z }; }), half);
}

// 팻말의 글씨. 화살표는 글꼴에 기대지 않고 세모로 그린다. 모든 팻말의 앞뒤를 그림 한 장에 이어 그려 한 번에 그리게 한다(광장의 그리기 수. test/render-budget.mjs)
const SIGN_W = 256, SIGN_H = 104;
function signTexture(list) {
  const c = document.createElement('canvas'); c.width = SIGN_W * 2; c.height = SIGN_H * list.length;
  const g = c.getContext('2d');
  const paint = () => list.forEach(([text, arrow, back], i) => { for (const [k, way] of [arrow, back].entries()) { g.save(); g.translate(k * SIGN_W, i * SIGN_H); drawSign(g, text, way); g.restore(); } });
  paint(); const tex = new THREE.CanvasTexture(c);
  whenFont(() => { paint(); tex.needsUpdate = true; });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function drawSign(g, text, arrow) {
  g.fillStyle = '#e9d7b0'; g.fillRect(0, 0, 256, 104);
  g.strokeStyle = '#6b4a34'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 96);
  g.fillStyle = '#4a3122';
  const tri = (ax, ay, bx, by, cx, cy) => { g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath(); g.fill(); };
  if (arrow === 'left') tri(20, 52, 62, 24, 62, 80);
  else if (arrow === 'right') tri(236, 52, 194, 24, 194, 80);
  else tri(42, 22, 16, 74, 68, 74);
  g.font = `60px ${SIGN_FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, arrow === 'right' ? 100 : 156, 56);
}
// 움직이지 않고 재질이 같은 것들을 한 덩어리로 잇는다. 자리와 방향은 꼭짓점에 옮기고, 원래 기하는 버린다. 높이는 lift 만큼 덜 옮긴다(바람이 꼭짓점의 높이를 보는 재질)
function fuse(meshes, lift = 0) {
  const first = meshes[0], out = { position: [], normal: [], uv: [] }, v = new THREE.Vector3(), n = new THREE.Matrix3();
  for (const m of meshes) {
    m.updateWorldMatrix(true, false); n.getNormalMatrix(m.matrixWorld); const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, { position: P, normal: N, uv: U } = geo.attributes;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); out.position.push(v.x, v.y - lift, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n).normalize(); out.normal.push(v.x, v.y, v.z); out.uv.push(U.getX(i), U.getY(i)); }
    if (geo !== m.geometry) geo.dispose();
  }
  for (const geo of new Set(meshes.map((m) => m.geometry))) geo.dispose(); for (const m of meshes) m.removeFromParent();
  const geo = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(out[name], size));
  const mesh = new THREE.Mesh(geo, first.material); mesh.position.y = lift; mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; return mesh;
}

export function createCommonsView(parent, { calm = false } = {}) {
  const group = new THREE.Group();
  parent.add(group);
  const rand = seededRandom(SEED);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
  const windy = (m, opts) => (calm ? m : addWind(m, opts));
  const add = (geo, m, x, y, z, { cast = true, receive = true, to = group } = {}) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = receive; to.add(o); return o;
  };
  const flatOn = (geo, m, x, y, z) => { const o = add(geo, m, x, y, z, { cast: false }); o.rotation.x = -Math.PI / 2; return o; };
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  // 같은 모양을 한 번에 그린다. items: [{ x, y, z, sx, sy, sz, ry, color }]
  function scatter(geo, material, items, { cast = false } = {}) {
    // 멀리 있는 초원 장식까지 늘 그리지 않도록 14칸 단위의 묶음으로 나눈다.
    const chunks=new Map();
    for(const it of items){const key=Math.floor(it.x/12)+':'+Math.floor(it.z/12);if(!chunks.has(key))chunks.set(key,[]);chunks.get(key).push(it);}
    const batch=new THREE.Group();group.add(batch);
    for(const chunk of chunks.values()){
    const mesh = new THREE.InstancedMesh(geo, material, chunk.length);
    chunk.forEach((it, i) => {
      dummy.position.set(it.x, it.y ?? 0, it.z);
      dummy.rotation.set(0, it.ry ?? 0, 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? it.sx ?? 1, it.sz ?? it.sx ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.setHex(it.color ?? 0xffffff));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    if(mesh.boundingSphere)mesh.boundingSphere.radius+=0.6; // 바람에 흔들리는 잎 여유
    mesh.frustumCulled=true;batch.add(mesh);
    }
    return cast?batch:compactVisibleDecoration(THREE,batch,.6);
  }
  const inLink = (x, z, pad = 0.9) => LINKS.some((l) => x > l.x0 - pad && x < l.x1 + pad && z > l.z0 - pad && z < l.z1 + pad);

  // ---- 흙길 ----
  const pathMat = mat(0xc5ab7e,{map:surfaceMap('sand'),...SOFT});
  for (const line of COMMON_PATHS) { const m = new THREE.Mesh(worldUV(ribbon(line, COMMON_PATH_HALF)), pathMat); m.position.y = -0.033; m.renderOrder = -1; m.receiveShadow = true; group.add(m); }

  // ---- 광장: 돌바닥, 낮은 울타리 나무, 분수, 벤치, 화단 ----
  const pw = PLAZA.x1 - PLAZA.x0, pd = PLAZA.z1 - PLAZA.z0, pcx = (PLAZA.x0 + PLAZA.x1) / 2, pcz = (PLAZA.z0 + PLAZA.z1) / 2;
  flatOn(new THREE.PlaneGeometry(pw + 0.6, pd + 0.6), mat(0xd9cfb4,{map:surfaceMap('stone',pw+.6,pd+.6)}), pcx, -0.045, pcz);
  flatOn(new THREE.RingGeometry(FOUNTAIN.r + 0.2, FOUNTAIN.r + 3.4, 40), mat(0xe7dec8), FOUNTAIN.x, -0.04, FOUNTAIN.z);
  flatOn(new THREE.RingGeometry(FOUNTAIN.r + 3.4, FOUNTAIN.r + 3.7, 40), mat(0xc3b79b), FOUNTAIN.x, -0.038, FOUNTAIN.z);
  let plazaSnow = null; // 겨울에만 만든다
  // 울타리 나무는 걷는 범위 바로 밖에 두른다. 길이 드나드는 곳은 비운다
  const HEDGE = 0x4f9d5d, MEADOW_GROUND = 0xa6d279;
  const hedgeMat = windy(mat(HEDGE, { flatShading: true }), { from: 0.2, amount: 0.03, key: 'plaza-hedge' });
  const hedges = [];
  const hedge = (x0, z0, x1, z1) => {
    const w = Math.abs(x1 - x0) || 0.6, d = Math.abs(z1 - z0) || 0.6;
    hedges.push(add(new THREE.BoxGeometry(w, 0.75, d), hedgeMat, (x0 + x1) / 2, 0.37, (z0 + z1) / 2));
  };
  const O = 0.62; // 걷는 범위에서 울타리 가운데까지
  hedge(PLAZA.x0 - O - 0.3, PLAZA.z0 - O, LINKS[3].x0 - 0.5, PLAZA.z0 - O); // 북(농원으로 가는 길의 서쪽)
  hedge(LINKS[3].x1 + 0.5, PLAZA.z0 - O, PLAZA.x1 + O + 0.3, PLAZA.z0 - O); // 북(길의 동쪽)
  hedge(PLAZA.x0 - O, PLAZA.z0 - O, PLAZA.x0 - O, PLAZA.z1 + O); // 서
  hedge(PLAZA.x0 - O - 0.3, PLAZA.z1 + O, LINKS[0].x0 - 0.5, PLAZA.z1 + O); // 남(길의 서쪽)
  hedge(LINKS[0].x1 + 0.5, PLAZA.z1 + O, PLAZA.x1 + O + 0.3, PLAZA.z1 + O); // 남(길의 동쪽)
  hedge(PLAZA.x1 + O, PLAZA.z0 - O, PLAZA.x1 + O, LINKS[1].z0 - 0.5); // 동(길의 북쪽)
  hedge(PLAZA.x1 + O, LINKS[1].z1 + 0.5, PLAZA.x1 + O, PLAZA.z1 + O); // 동(길의 남쪽)
  group.add(fuse(hedges, 0.37));

  const stone = mat(0xb9b4a6), stoneLight = mat(0xdcd2bc);
  const waterMat = mat(0x78bccb, { map:surfaceMap('water',4,4),roughness: 0.3, transparent: true, opacity: 0.9 });
  add(new THREE.CylinderGeometry(FOUNTAIN.r, FOUNTAIN.r + 0.12, 0.5, 20), stone, FOUNTAIN.x, 0.25, FOUNTAIN.z);
  add(new THREE.TorusGeometry(FOUNTAIN.r-.09,.095,8,48).rotateX(-Math.PI/2),stoneLight,FOUNTAIN.x,.52,FOUNTAIN.z);
  const pool = add(new THREE.CylinderGeometry(FOUNTAIN.r - 0.22, FOUNTAIN.r - 0.22, 0.06, 20), waterMat, FOUNTAIN.x, 0.5, FOUNTAIN.z, { cast: false });
  add(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 10), stoneLight, FOUNTAIN.x, 1.0, FOUNTAIN.z);
  add(new THREE.CylinderGeometry(0.62, 0.3, 0.22, 14), stone, FOUNTAIN.x, 1.66, FOUNTAIN.z);
  const bowl = add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 14), waterMat, FOUNTAIN.x, 1.77, FOUNTAIN.z, { cast: false });
  // 떨어지는 물줄기: 가는 기둥 여섯 줄. 움직임을 줄이면 가만히 둔다
  const streams = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = add(new THREE.CylinderGeometry(0.035, 0.05, 1.2, 5), waterMat, FOUNTAIN.x + Math.sin(a) * 0.62, 1.14, FOUNTAIN.z + Math.cos(a) * 0.62, { cast: false, receive: false });
    streams.push({ mesh: s, phase: i * 1.05 });
  }

  const wood = mat(0xab7850,{map:surfaceMap('wood')}), woodDark = mat(0x6b4a34);
  for (const [x, z, face] of BENCHES) {
    const bench = new THREE.Group();
    bench.position.set(x, 0, z); bench.rotation.y = face;
    add(new THREE.BoxGeometry(1.5, 0.1, 0.5), wood, 0, 0.45, 0, { to: bench });
    add(new THREE.BoxGeometry(1.5, 0.46, 0.09), wood, 0, 0.78, -0.24, { to: bench });
    for (const sx of [-0.62, 0.62]) add(new THREE.BoxGeometry(0.1, 0.45, 0.46), woodDark, sx, 0.22, 0, { to: bench });
    group.add(bench);
  }

  const soil = mat(0x7a5a3c);
  const blossoms = [], stems = [];
  const PETALS = [0xfff4f0, 0xffd166, 0xf7a1c4, 0xc9a0e8, 0xff8c6b, 0xffffff];
  const flower = (x, z, h = 0.3, size = 1) => {
    stems.push({ x, y: h / 2, z, sx: 1, sy: h, sz: 1, color: 0x5a9a4c });
    blossoms.push({ x, y: h + 0.05, z, sx: size, color: PETALS[Math.floor(rand() * PETALS.length)], ry: rand() * 6 });
  };
  for (const [x, z, r] of FLOWERBEDS) {
    add(new THREE.CylinderGeometry(r, r + 0.06, 0.36, 14), stoneLight, x, 0.18, z);
    add(new THREE.CylinderGeometry(r - 0.16, r - 0.16, 0.05, 14), soil, x, 0.37, z, { cast: false });
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (r - 0.3);
      stems.push({ x: x + Math.sin(a) * d, y: 0.37 + 0.14, z: z + Math.cos(a) * d, sx: 1, sy: 0.28, sz: 1, color: 0x5a9a4c });
      blossoms.push({ x: x + Math.sin(a) * d, y: 0.37 + 0.32, z: z + Math.cos(a) * d, sx: 1.15, color: PETALS[Math.floor(rand() * PETALS.length)], ry: rand() * 6 });
    }
  }

  // ---- 초원: 밝은 풀밭, 둘레의 덤불, 네 서식처 ----
  const mw = MEADOW.x1 - MEADOW.x0, md = MEADOW.z1 - MEADOW.z0, mcx = (MEADOW.x0 + MEADOW.x1) / 2, mcz = (MEADOW.z0 + MEADOW.z1) / 2;
  const meadowMat = mat(MEADOW_GROUND,{map:surfaceMap('grass',mw+1.4,md+1.4),...SOFT});
  flatOn(lawnGeometry(THREE, mw + 1.4, md + 1.4), meadowMat, mcx, -0.048, mcz).renderOrder = -2;
  // 둘레의 덤불(걷는 범위 바로 밖). 길이 드나드는 곳은 비운다
  const bushes = [];
  const BUSH = [0x4c8a48, 0x5e9a4a, 0x3d7a44];
  const ring = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.5);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * (i / n) + (rand() - 0.5) * 0.5, z = z0 + (z1 - z0) * (i / n) + (rand() - 0.5) * 0.5;
      if (inLink(x, z, 1.3)) continue;
      const s = 0.9 + rand() * 0.7;
      const bush = { x, y: 0.32 * s, z, sx: s, sy: s * 0.8, sz: s, ry: rand() * 6, color: BUSH[Math.floor(rand() * 3)] };
      if (Math.hypot(x - DEEPWOOD.x, z - DEEPWOOD.z) > 1.75) bushes.push(bush); // 깊은 숲 어귀의 문 안은 비운다(나머지 덤불의 자리는 그대로다)
    }
  };
  const M = 1.05;
  ring(MEADOW.x0 - M, MEADOW.z0 - M, MEADOW.x1 + M, MEADOW.z0 - M);
  ring(MEADOW.x1 + M, MEADOW.z0 - M, MEADOW.x1 + M, MEADOW.z1 + M);
  ring(MEADOW.x1 + M, MEADOW.z1 + M, MEADOW.x0 - M, MEADOW.z1 + M);
  ring(MEADOW.x0 - M, MEADOW.z1 + M, MEADOW.x0 - M, MEADOW.z0 - M);

  // 터 안의 아무 자리. 흙길과 지나가지 못하는 것에서 조금 떨어뜨린다
  const spot = (h, edge = 1) => { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * h.r * edge; return [h.x + Math.sin(a) * d, h.z + Math.cos(a) * d]; };
  const inMeadow = (x, z, pad = 0.5) => x > MEADOW.x0 + pad && x < MEADOW.x1 - pad && z > MEADOW.z0 + pad && z < MEADOW.z1 - pad;
  // 꽃밭
  for (let i = 0; i < 150; i++) { const [x, z] = spot(HABITATS.flowers); if (inMeadow(x, z)) flower(x, z, 0.24 + rand() * 0.2, 0.9 + rand() * 0.5); }
  // 초원 여기저기의 들꽃 몇 송이
  // 밭 위에 놓인 것은 뺀다(farming.js 의 FARM). 놓았다 빼므로 나머지 꽃의 자리와 색은 밭이 생기기 전과 같다
  for (let i = 0; i < 60; i++) {
    const x = MEADOW.x0 + 1 + rand() * (mw - 2), z = MEADOW.z0 + 1 + rand() * (md - 2); flower(x, z, 0.2 + rand() * 0.12, 0.75);
    if (Math.abs(x - FARM.x) < FARM.w / 2 + 0.2 && Math.abs(z - FARM.z) < FARM.d / 2 + 0.2) { stems.pop(); blossoms.pop(); }
  }
  // 키 큰 풀
  const blades = [];
  const GRASS = [0x6fae55, 0x82bd5f, 0x5c9c4a, 0x93c768];
  for (let i = 0; i < 420; i++) {
    const [x, z] = spot(HABITATS.grass);
    if (!inMeadow(x, z)) continue;
    const s = 0.75 + rand() * 0.6;
    blades.push({ x, y: 0.45 * s, z, sx: 1, sy: s, sz: 1, ry: rand() * 6, color: GRASS[Math.floor(rand() * GRASS.length)] });
  }
  // 바위
  const rockMat = mat(0x9a968c, { flatShading: true });
  const rockGeo = roundedRockGeometry(THREE);
  ROCKS.forEach(([x, z, r], i) => {
    const rock = add(rockGeo, rockMat, x, r * 0.5, z);
    rock.scale.set(r * 1.05, r * 0.8, r * 0.95); rock.rotation.set(i * 0.7, i * 1.9, 0);
  });
  for (let i = 0; i < 14; i++) { // 둘레의 잔돌(지나갈 수 있다)
    const [x, z] = spot(HABITATS.rocks);
    if (!inMeadow(x, z) || ROCKS.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr + 0.3)) continue;
    const s = 0.12 + rand() * 0.14;
    const pebble = add(rockGeo, rockMat, x, s * 0.4, z, { cast: false }); pebble.scale.set(s, s * 0.6, s); pebble.rotation.y = rand() * 6;
  }
  // 작은 나무 군락. 잎은 그루마다 따로 칠해, 캐릭터를 가리면 그 그루만 비치게 한다(view.js 의 마당 나무와 같은 뜻)
  const trunkMat=mat(0x98724f,{vertexColors:true,map:surfaceMap('wood')}),trunkGeo=treeTrunkGeometry(THREE,.22,.16,1),crownGeo=canopyGeometry(.85),farCrownGeo=canopyGeometry(.85,{low:true});
  const LEAF = [0x62ad62, 0x4f9d5d, 0x7bbd5e];
  const grove = GROVE_TREES.map(([x, z], i) => {
    const s = 0.9 + ((i * 37) % 10) / 30;
    add(trunkGeo, trunkMat, x, 0.5 * s, z).scale.setScalar(s);
    const crown = add(crownGeo, mat(LEAF[i % 3], { transparent:true,vertexColors:true,map:surfaceMap('leaf') }), x, 1.55 * s, z);
    crown.scale.setScalar(s); crown.rotation.set(Math.sin(i)*.12,i*2.1,Math.cos(i)*.09);
    return { x, z, crown, base: LEAF[i % 3], see: 1, size: s, low:false };
  });

  const stemMat = windy(mat(0xffffff), { from: 0, amount: 0.1, key: 'meadow-stem' });
  const blossomMat = addVeil(windy(mat(0xffffff, { roughness: 0.85, vertexColors:true, side:THREE.DoubleSide }), { from: 0, amount: 0.1, key: 'meadow-blossom' }));
  const bladeMat = windy(mat(0xffffff, { flatShading: true }), { from: 0, amount: 0.14, key: 'meadow-grass' });
  const bushMat = addVeil(windy(mat(0xffffff, { vertexColors: true, map: surfaceMap('leaf') }), { from: 0, amount: 0.06, key: 'meadow-bush' }));
  const stemMesh = scatter(new THREE.CylinderGeometry(0.018, 0.022, 1, 4), stemMat, stems);
  const blossomMesh = scatter(blossomGeometry(.12), blossomMat, blossoms);
  const bladeMesh = scatter(new THREE.ConeGeometry(0.075, 0.9, 4), bladeMat, blades);
  const bushMesh = scatter(canopyGeometry(.62,{dense:true}), bushMat, bushes, { cast: true });
  // 계절의 빛깔(2026-12-23, src/season.js). 묶음(줄기, 꽃, 풀, 덤불)은 화면 범위가 바뀔 때마다 안쪽 색 배열에서 색을 다시 옮기므로
  // 하나씩 다시 칠하지 않고 재질의 빛깔을 배수로 바꾼다(1보다 클 수 있다). 나무는 그루마다 재질이 따로라 바로 칠한다
  const setTint = (material, tint) => material.color.setRGB(tint[0], tint[1], tint[2]);
  let season = 'summer';
  function setSeason(next) {
    season = next;
    if (season === 'winter' && !plazaSnow) {
      const white = mat(0xffffff, { map: surfaceMap('grass'), ...SOFT }); white.color.setRGB(...seasonGround(MEADOW_GROUND, 'winter')); // 초원의 눈과 같은 빛깔
      plazaSnow = add(worldUV(plazaSnowGeometry(THREE), 8), white, 0, -0.036, 0, { cast: false }); plazaSnow.renderOrder = -1.5; plazaSnow.name = 'plaza-snow';
    }
    if (plazaSnow) plazaSnow.visible = season === 'winter';
    hedgeMat.color.setHex(seasonColor('bush', HEDGE, season));
    meadowMat.color.setRGB(...seasonGround(MEADOW_GROUND, season));
    setTint(stemMat, seasonTint('grass', 0x5a9a4c, season));
    paintSeason(blossomMat, 'flower', 0xf7a1c4, season);
    setTint(bladeMat, seasonTint('grass', 0x6fae55, season));
    paintSeason(bushMat, 'bush', 0x4c8a48, season);
    grove.forEach((t, i) => t.crown.material.color.setHex(seasonColor('leaf', t.base, season, i)));
  }

  // ---- 길잡이 팻말 ----
  const backWay = (arrow) => (arrow === 'left' ? 'right' : arrow === 'right' ? 'left' : 'up'), rows = SIGNPOSTS.length;
  const faceMat = new THREE.MeshStandardMaterial({ map: signTexture(SIGNPOSTS.map(([, , , arrow, text]) => [text, arrow, backWay(arrow)])), roughness: 1 }), faces = [];
  // 이어 그린 그림에서 이 팻말의 앞(0)이나 뒤(1)만 보이는 면
  const faceOf = (i, k) => { const geo = new THREE.PlaneGeometry(2.02, 0.8), uv = geo.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) + k) / 2, 1 - (i + 1 - uv.getY(j)) / rows); return geo; };
  const signs = SIGNPOSTS.map(([x, z, face, arrow, text], i) => {
    const sign = new THREE.Group();
    sign.position.set(x, 0, z); sign.rotation.y = face;
    add(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6), woodDark, 0, 0.95, 0, { to: sign });
    add(new THREE.BoxGeometry(2.1, 0.86, 0.08), wood, 0, 1.62, 0.07, { to: sign });
    faces.push(add(faceOf(i, 0), faceMat, 0, 1.62, 0.115, { to: sign, cast: false }));
    const back = add(faceOf(i, 1), faceMat, 0, 1.62, 0.025, { to: sign, cast: false }); back.rotation.y = Math.PI; faces.push(back);
    group.add(sign);
    return { x, z, text, arrow };
  });
  // 벤치와 팻말의 나무, 분수와 화단의 돌, 팻말의 글씨를 재질마다 한 덩어리로
  const same = (m) => { const list = []; group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material === m) list.push(o); }); return list; };
  for (const m of [wood, woodDark, stone, stoneLight, soil, faceMat]) group.add(fuse(same(m)));
  for (const g of group.children.filter((o) => o.isGroup && !o.children.length)) group.remove(g); // 비게 된 벤치와 팻말의 묶음

  let clock = 0;
  return {
    group,
    // 자동 시험이 읽는다
    counts: { flowers: blossoms.length, blades: blades.length, bushes: bushes.length, rocks: ROCKS.length, grove: grove.length, signs: signs.length, benches: BENCHES.length },
    meshes: { stemMesh, blossomMesh, bladeMesh, bushMesh },
    setSeason,
    get season() { return season; },
    // 자동 시험이 읽는다: 초원의 땅과 첫 나무 잎의 지금 빛깔
    get tones() { return { ground: meadowMat.color.getHex(), leaf: grove[0].crown.material.color.getHex() }; },
    get groveSee() { return grove.map((t) => t.see); },
    // who: 캐릭터 자리(마당에 있을 때만). cam: 카메라가 있는 쪽 { x, z }(땅 위의 방향)과 가리는 거리의 배수 reach
    update(dt, who = null, cam = null,quality='standard',forceShadow=()=>{}) {
      clock += dt;
      if (!calm) {
        pool.position.y = 0.5 + Math.sin(clock * 1.7) * 0.008;
        bowl.position.y = 1.77 + Math.sin(clock * 2.3) * 0.006;
        for (const s of streams) s.mesh.scale.set(1 + 0.25 * Math.sin(clock * 9 + s.phase), 1, 1 + 0.25 * Math.cos(clock * 7 + s.phase));
      }
      // 군락의 나무가 캐릭터를 가리면 잎을 비친다
      for (const t of grove) {
        if(who){const low=lowDetail(Math.hypot(who.x-t.x,who.z-t.z),t.low,quality);
          if(low!==t.low){t.low=low;t.crown.geometry=low?farCrownGeo:crownGeo;forceShadow();}}
        let hidden = false;
        if (who && cam) {
          const dx = t.x - who.x, dz = t.z - who.z;
          const along = dx * cam.x + dz * cam.z, side = Math.abs(dx * cam.z - dz * cam.x);
          hidden = along > -0.4 && along < 2.6 * (cam.reach ?? 1) * t.size && side < 1.0 * t.size;
        }
        t.see += ((hidden ? 0.35 : 1) - t.see) * (calm ? 1 : Math.min(1, dt * 8));
        t.crown.material.opacity = t.see;
        t.crown.material.depthWrite = t.see > 0.99;
      }
    },
  };
}
