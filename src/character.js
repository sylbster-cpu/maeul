// 캐릭터. 걷기, 가구와 집에 대한 충돌, 누른 곳까지 길 찾기, 의자에 앉기. 마당과 방을 오간다.
import * as THREE from './three.js';
import { partOf, OUTDOOR, TREES, TREE_RADIUS, HOUSE_CENTER_X, MAT_X, LEVELS } from './parts.js';
import { onTrail, inShelterHouse, TRAIL_WEST } from './forest.js';
import { footprint, cellKey, layerOf, houseRect, seatSpots, chooseSeatApproach } from './state.js';
import { inWater } from './fishing.js';
import { inCommons, nearCommonSolid } from './commons.js';
import { wobble, squash } from './fx.js';
import { buildVillager } from './villager-art.js';
import { applyVillagerMotion, gaitPose } from './villager-motion.js';
import { readLook, LOOK_KEY, COATS, HAIRS, changeLook } from './village-life-rules.js';

const RADIUS = 0.34;
const SPEED = 5.2;
const SIT_TIME = 0.26; // 올라앉고 일어나는 데 걸리는 시간 (초)
const SIT_SINK = 0.2; // 앉으면 몸의 아랫부분이 앉는 면 아래로 이만큼 내려간다
// 주울 때 몸 숙이기(2026-12-04 정돈 셋째 묶음, 사용자 결정). 허리(HIP)를 축으로 몸통과 머리·눈이 함께 숙였다 일어난다
// (2026-11-23 사용자 결정 "도구 동작은 몸 전체가 함께"). 그리는 모습만 바꾼다: 걸음·줍기·저장은 기다리지 않는다(GPT 의견)
const BOW_TIME = 0.46; // 숙였다 다 일어나기까지(초)
const BOW_DOWN = 0.1; // 숙이는 데 걸리는 시간. 주운 것이 손에 오기(0.32초) 전에 다 숙인다
const BOW_HOLD = 0.2; // 이때까지 숙인 채로 있다
const BOW_ANGLE = 0.6; // 가장 깊이 숙인 각도(라디안, 약 34도)
const HIP = 0.34; // 숙이는 축의 높이
// 손인사(2026-12-04 8단계 함께 걷기와 손인사). 손을 머리 옆으로 들어 좌우로 흔들고 내린다. 몸도 조금 함께 흔들린다.
// 평소에는 팔이 없는 모습이라 손과 소매는 인사하는 동안만 보인다. 그리는 모습만 바꾼다
const WAVE_TIME = 1.5; // 들었다 다 내리기까지(초)
const WAVE_UP = 0.16; // 드는 데 걸리는 시간
const WAVE_HOLD = 1.2; // 이때까지 흔든다
const WAVE_RATE = Math.PI * 2 * 2.6; // 1초에 2.6번 오간다
const SHOULDER_X = 0.3, SHOULDER_Y = 1.0; // 팔이 시작하는 어깨
// 박수(2026-12-06 쉼터의 몸짓). 두 손을 가슴 앞으로 모아 네 번쯤 마주친다. 손과 소매는 치는 동안만 보인다. 그리는 모습만 바꾼다
const CLAP_TIME = 1.4; // 손을 올렸다 다 내리기까지(초)
const CLAP_UP = 0.14, CLAP_HOLD = 1.15; // 올리는 데 걸리는 시간, 이때까지 친다
const CLAP_RATE = Math.PI * 2 * 3.2; // 1초에 3.2번 마주친다
// 바닥에 앉기(2026-12-06 쉼터의 몸짓). 의자 없이 선 자리에 앉는다. 몸을 이만큼 낮추고 발을 앞으로 뻗는다
const GROUND_SEAT = -0.02;
const smooth = (k) => k * k * (3 - 2 * k);
const clapCurve = (t) => (t <= 0 || t >= CLAP_TIME ? 0 : t < CLAP_UP ? smooth(t / CLAP_UP) : t < CLAP_HOLD ? 1 : 1 - smooth((t - CLAP_HOLD) / (CLAP_TIME - CLAP_HOLD)));
const ARM_UP = new THREE.Vector3(0, 1, 0), armDir = new THREE.Vector3();
// 소매를 어깨에서 손까지 잇는다
function reach(sleeve, sx, sy, sz, hand) {
  armDir.set(hand.position.x - sx, hand.position.y - sy, hand.position.z - sz);
  const length = armDir.length() || 1e-6;
  sleeve.position.set((sx + hand.position.x) / 2, (sy + hand.position.y) / 2, (sz + hand.position.z) / 2);
  sleeve.quaternion.setFromUnitVectors(ARM_UP, armDir.divideScalar(length));
  sleeve.scale.y = length;
}
// 손을 든 정도(0~1)
const waveCurve = (t) => (t <= 0 || t >= WAVE_TIME ? 0 : t < WAVE_UP ? smooth(t / WAVE_UP) : t < WAVE_HOLD ? 1 : 1 - smooth((t - WAVE_HOLD) / (WAVE_TIME - WAVE_HOLD)));
// 숙인 정도(0~1). 빨리 숙이고, 잠깐 머물다, 천천히 일어난다
const bowCurve = (t) => (t <= 0 || t >= BOW_TIME ? 0 : t < BOW_DOWN ? smooth(t / BOW_DOWN) : t < BOW_HOLD ? 1 : 1 - smooth((t - BOW_HOLD) / (BOW_TIME - BOW_HOLD)));

// 새 주민 외형이 기본이다(2026-12-16 운영으로 옮김). ?villager=0 이면 기존 외형으로 돌아가고, 같은 탭에서는 페이지를 오가도 유지한다.
// 집 저장과는 별개다.
export function villagerPreview() {
  const choice = new URLSearchParams(window.location.search).get('villager');
  try {
    if (choice === '1') window.sessionStorage.setItem('maeul:villager', '1');
    if (choice === '0') window.sessionStorage.setItem('maeul:villager','0');
    return choice === '1' || (choice !== '0' && window.sessionStorage.getItem('maeul:villager') !== '0');
  } catch { return choice !== '0'; }
}

// coat: 옷 색. 쉼터에서 친구를 표식 색으로 가려 보이게 할 때만 넘긴다
export function buildFigure({ coat: coatColor = 0xf0a030, villager = false, rodHands = true } = {}) {
  const group = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf4cfa4, roughness: 0.9 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x5a3a26, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.5, 4, 12), coat);
  body.position.y = 0.62;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 18), skin);
  head.position.y = 1.45;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.41, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
  cap.position.y = 1.48;
  cap.rotation.x = -0.25;
  const eyeGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, dark); eyeL.position.set(-0.14, 1.45, 0.34);
  const eyeR = new THREE.Mesh(eyeGeo, dark); eyeR.position.set(0.14, 1.45, 0.34);
  const footGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const footL = new THREE.Mesh(footGeo, dark); footL.position.set(-0.16, 0.08, 0.05); footL.scale.set(1, 0.6, 1.35);
  const footR = new THREE.Mesh(footGeo, dark); footR.position.set(0.16, 0.08, 0.05); footR.scale.set(1, 0.6, 1.35);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skin);
  // 소매: 어깨에서 손까지 잇는 팔. 길이 1 로 만들어 두고 인사할 때 손까지 늘인다(손이 떠 보이지 않게, 2026-12-04 GPT 검토)
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 1, 8), coat);
  // 왼손과 왼 소매는 박수 칠 때만 보인다
  const hand2 = new THREE.Mesh(hand.geometry, skin), sleeve2 = new THREE.Mesh(sleeve.geometry, coat);
  hand.visible = sleeve.visible = hand2.visible = sleeve2.visible = false;
  for (const m of [body, head, cap, eyeL, eyeR, footL, footR, hand, sleeve, hand2, sleeve2]) { m.castShadow = true; group.add(m); }
  // 얼굴 장식(귀, 볼, 눈빛, 입, 앞머리)은 머리와 함께 숙인다. 발·몸통·손짓의 기준은 바꾸지 않는다.
  // 열한 조각을 꼭짓점 색으로 한 덩이에 묶어 한 번에 그린다(조각마다 따로 그리면 캐릭터마다 그리기 호출이 11번 는다. 2026-12-09 Claude).
  // 덩이의 자리는 원점이고 조각의 자리는 꼭짓점에 들어 있다. 숙이기는 허리를 축으로 자리와 기울기를 함께 바꾸므로 그대로 맞는다
  const round=new THREE.SphereGeometry(1,10,8);
  const facePos=[],faceNor=[],faceCol=[],faceIdx=[];
  const detail=(color,x,y,z,sx=1,sy=1,sz=1,rz=0)=>{
    const geo=round.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,rz)),new THREE.Vector3(sx,sy,sz)));
    const base=facePos.length/3,c=new THREE.Color(color);
    facePos.push(...geo.attributes.position.array);faceNor.push(...geo.attributes.normal.array);
    for(let i=0;i<geo.attributes.position.count;i++)faceCol.push(c.r,c.g,c.b);
    for(const i of geo.index.array)faceIdx.push(base+i);
    geo.dispose();
  };
  for(const side of [-1,1]){
    detail(skin.color,side*.35,1.42,0,.09,.115,.07);
    detail(0xe7a18c,side*.235,1.365,.287,.078,.033,.027);
    detail(0xfff8e8,side*.14-.012,1.467,.382,.014,.014,.009);
  }
  detail(dark.color,0,1.335,.362,.032,.014,.011);
  detail(hair.color,-.16,1.67,.285,.17,.10,.11,.23);
  detail(hair.color,.08,1.68,.303,.15,.09,.09,-.2);
  const faceGeo=new THREE.BufferGeometry();
  faceGeo.setAttribute('position',new THREE.Float32BufferAttribute(facePos,3));
  faceGeo.setAttribute('normal',new THREE.Float32BufferAttribute(faceNor,3));
  faceGeo.setAttribute('color',new THREE.Float32BufferAttribute(faceCol,3));
  faceGeo.setIndex(faceIdx);
  const face=new THREE.Mesh(faceGeo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}));
  group.add(face);
  const details=[face];
  // 옷의 단추는 몸통의 자식으로 두어 숨쉬기와 숙이기에 따라 움직인다.
  const buttonMat=new THREE.MeshStandardMaterial({color:0xffe8b8,roughness:.8});
  for(const y of [.08,-.10]){const b=new THREE.Mesh(round,buttonMat);b.scale.set(.037,.037,.025);b.position.set(0,y,.337);body.add(b);}
  group.userData = { footL, footR, body, upper: [head, cap, eyeL, eyeR,...details], hand, sleeve, hand2, sleeve2 };
  group.rotation.order = 'YXZ'; // 바라보는 쪽으로 돌린 뒤 앞뒤로 기울인다
  if (villager) {
    // 기존 조각은 몸짓 계산용으로 남기고 그리지 않는다. 새 모델 생성에 실패하면 그대로 보인다.
    try {
      const art = buildVillager(THREE, { coat: coatColor, rodHands });
      const legacy = new THREE.Group();
      legacy.name = 'LegacyFigureMotion';
      for (const child of [...group.children]) legacy.add(child);
      legacy.visible = false;
      group.add(legacy, art.root);
      group.userData.villager = art;
    } catch (error) {
      console.warn('새 주민 외형을 만들지 못해 기존 외형을 사용합니다.', error);
    }
  }
  return group;
}

// 바뀌지 않는 지형의 셈(아래 terrainSolid 들). 나와 친구, 마을 주민이 같은 땅을 걸으므로 함께 쓴다(주민마다 따로 셈하면 첫 걸음이 끊긴다. 2026-12-24)
const terrain = new Map(), terrainEdges = new Map(), terrainNear = new Map();

export function createCharacter({ view, store, assets, start, place: startPlace = 'yard', roomDimensions, solids = null, coat, rodHands = true }) {
  let ownLook=readLook(null);
  if(coat===undefined)try{ownLook=readLook(window.localStorage.getItem(LOOK_KEY));}catch{}
  const figure = buildFigure({ coat:coat===undefined?COATS[ownLook.coat].color:coat, villager: villagerPreview(), rodHands });
  if(coat===undefined)figure.userData.villager?.setHair(HAIRS[ownLook.hair].tint);
  view.scene.add(figure);
  view.trackShadow?.(figure); // 걷거나 돌아설 때만 그림자를 매 화면 다시 그린다(shadow-pace.js)
  const pos = { x: start.x, z: start.z };
  let place = startPlace;
  let facing = Math.PI; // 처음에는 북쪽(집 쪽)을 본다
  let path = [];
  let stuck = 0, careful = 0, detours = 0; // careful: 질러가다 모서리에 걸려 칸의 가운데를 하나씩 밟을 남은 수. detours: 이 걸음에서 길을 다시 찾은 수
  let routeBlocked = false; // 누른 바닥 칸까지 이어진 길이 없는지
  let pace = 1; // 걸음 빠르기 배율. 쉼터로 가는 숲길에서는 천천히 걷는다(main.js)
  let stride = 0;
  let walkPhase=0,walkBlend=0,motionTime=(figure.id%17)*.29;
  let boxes = [];
  // 앉기. 서 있는 자리(pos)는 의자 옆 칸에 그대로 두고, 그리는 자리만 의자 위로 옮긴다.
  // 그래서 저장되는 자리와 길 찾기의 출발점은 늘 걸을 수 있는 칸이다
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let goal = null; // 앉으러 걸어가는 자리
  let seat = null; // 앉은 자리 (올라앉는 중에도)
  let anchor = null; // 그리는 데 쓰는 자리. 일어나는 동안에도 남는다
  let sitK = 0; // 0 이면 서 있고 1 이면 다 앉았다
  // 몸짓 (그리는 모습만 바꾼다. 자리와 길 찾기는 그대로다)
  // 걸을 때는 가는 쪽으로 조금 기울고, 멈추면 몸이 앞으로 쏠렸다 돌아온다(따라오기). 서 있을 때는 숨을 쉰다(생동감).
  // 앉는 순간 몸과 방석이 납작해졌다 돌아온다(찌그러짐). 출발하고 멈출 때 마당에서는 흙먼지가 조금 인다
  const LEAN = 0.09;
  let lean = 0, stopT = 9, stopLean = 0, wasMoving = false, breathT = 0, seatT = 9, sitBefore = 0;
  let bowT = 9, bowK = 0; // 숙이기 시작한 뒤 흐른 시간, 지금 숙인 정도
  let waveT = 9, waveK = 0; // 손인사를 시작한 뒤 흐른 시간, 지금 손을 든 정도
  let clapT = 9, clapK = 0, claps = 0, clapOpen = 1; // 박수를 시작한 뒤 흐른 시간, 손을 올린 정도, 마주친 횟수(자동 시험이 읽는다), 손이 벌어진 정도
  // 숙일 때는 발이 아니라 몸통·머리가 움직이므로, 머리의 움직임으로 그림자를 다시 그릴 때를 알린다(shadow-pace.js).
  // 숨쉬기의 작은 오르내림은 문턱(0.015칸)을 넘지 않아 그림자를 더 그리게 하지 않는다
  view.trackShadow?.(figure.userData.upper[0]);
  const art = figure.userData.villager;
  if (art) for (const name of ['head','handL','handR','footL','footR']) view.trackShadow?.(art.bones[art.ids[name]]);

  const roomSize = () => roomDimensions ?? LEVELS[store.state.house.level].room;

  // 충돌 자료: 가구와 집은 상자
  function buildColliders() {
    boxes = [];
    if (place === 'yard') {
      const r = houseRect(store.state.house.level);
      boxes.push([r.x0, r.z0, r.x0 + r.w, r.z0 + r.d]);
    }
    for (const obj of Object.values(store.state.spaces[place].objects)) {
      if (layerOf(obj.part) !== 'furniture') continue;
      const part = partOf(obj.part);
      const model = part.model ? assets.models[part.model] : part.bounds; // 주운 것은 모델이 없어 bounds 를 쓴다
      const s = part.scale || 1, o = part.offset || [0, 0, 0];
      const { fw, fh } = footprint(obj);
      const cx = obj.x + fw / 2, cz = obj.y + fh / 2;
      const cos = Math.round(Math.cos(obj.rot * Math.PI / 2)), sin = Math.round(Math.sin(obj.rot * Math.PI / 2));
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const lx of [model.min[0] * s + o[0], model.max[0] * s + o[0]]) {
        for (const lz of [model.min[2] * s + o[2], model.max[2] * s + o[2]]) {
          const wx = cx + lx * cos + lz * sin, wz = cz - lx * sin + lz * cos;
          minX = Math.min(minX, wx); maxX = Math.max(maxX, wx); minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
        }
      }
      boxes.push([minX, minZ, maxX, maxZ]);
    }
    if (solids) boxes.push(...solids()); // 가구가 아닌 막힌 것(섬과 동굴의 바위, isle-view.js)
  }
  buildColliders();

  // 가구의 앉는 자리 하나
  function seatOf(id, index) {
    const obj = store.state.spaces[place].objects[id];
    const spot = obj && seatSpots(obj)[index];
    return spot ? { id, index, ...spot } : null;
  }
  function standNow() { goal = null; seat = null; anchor = null; sitK = 0; }
  store.subscribe(() => {
    buildColliders();
    // 앉은(앉으러 가던) 의자가 옮겨지거나 치워졌으면 일어난다. 바닥에 앉은 것은 가구에 매이지 않는다
    // 광장 벤치처럼 가구가 아닌 정해진 자리(free)도 가구에 매이지 않는다
    const cur = seat || goal;
    const held = cur && !cur.ground && !cur.free ? cur : null;
    const now = held && seatOf(held.id, held.index);
    if (held && (!now || now.x !== held.x || now.z !== held.z || now.face !== held.face)) {
      if (held === goal) path = [];
      standNow();
    }
  });

  // 나무줄기에 r 만큼 가까운지 (마당에서만)
  const nearTrunk = (x, z, r) => TREES.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < TREE_RADIUS + r);

  function blocked(x, z, r = RADIUS) {
    if (place === 'yard') {
      // 마당과 그 둘레(나무 곁까지), 남쪽 바닷가까지 걸을 수 있다(parts.js OUTDOOR).
      // 그 밖에서는 쉼터로 가는 숲길의 띠 안만 걷고, 숲길 끝의 쉼터 집은 지나가지 못한다(forest.js, 2026-12-01)
      // 북쪽과 동쪽의 광장·초원과 잇는 길도 걷는다(commons.js, 10단계). 상자를 넓힌 것이 아니라 그 땅들만 더했다
      if ((x < OUTDOOR.x0 || z < OUTDOOR.z0 || x > OUTDOOR.x1 || z > OUTDOOR.z1) && !onTrail(x, z, r) && !inCommons(x, z)) return true;
      if (nearCommonSolid(x, z, r)) return true; // 분수, 벤치, 화단, 바위, 작은 나무, 팻말
      if (inShelterHouse(x, z, r)) return true;
      if (inWater(x, z, r)) return true; // 연못과 바다에는 들어가지 않는다
      if (nearTrunk(x, z, r)) return true; // 나무줄기는 지나가지 못한다
    } else {
      const [w, h] = roomSize();
      // 현관 깔개 쪽으로는 벽 밖까지 한 걸음 나갈 수 있다 (나가는 자리)
      const atDoor = !roomDimensions && x > MAT_X + r && x < MAT_X + 2 - r;
      if (x < r || x > w - r || z < r || z > (atDoor ? h + 0.5 : h - r)) return true;
    }
    for (const [minX, minZ, maxX, maxZ] of boxes) {
      const px = Math.max(minX, Math.min(x, maxX)) - x, pz = Math.max(minZ, Math.min(z, maxZ)) - z;
      if (px * px + pz * pz < r * r * 0.8) return true;
    }
    return false;
  }

  function clearLine(ax, az, bx, bz) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(dist / 0.15);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (blocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  // 마당의 바뀌지 않는 지형(숲길 밖의 서쪽, 쉼터 집, 물, 나무줄기, 광장·초원에 놓인 것)이 차지한 칸인지. 칸마다 한 번만 셈해 적어 둔다.
  // 길찾기는 누를 때마다 닿는 칸을 모두 훑는데, 10단계에 광장과 초원을 더하며 칸이 늘어 한 번에 드는 시간이 두 배를 넘었다
  // (이 컨테이너에서 7ms → 17ms). 가구와 집 크기는 바뀌므로 적어 두지 않는다
  function terrainSolid(cx, cy) {
    const key = cellKey(cx, cy);
    let solid = terrain.get(key);
    if (solid === undefined) {
      const x = cx + 0.5, z = cy + 0.5;
      solid = (cx < OUTDOOR.x0 && !onTrail(x, z, RADIUS)) // 걷는 범위 밖(서쪽)은 숲길 띠만
        || inShelterHouse(x, z, RADIUS) || inWater(x, z, RADIUS) || nearTrunk(x, z, RADIUS) || nearCommonSolid(x, z, RADIUS);
      terrain.set(key, solid);
    }
    return solid;
  }
  // 이웃한 두 칸의 가운데를 잇는 직선이 고정 지형에 걸리는지. 두 칸 가운데가 모두 열려 있어도 그 사이가 둥근 것의 막힌 둘레에 걸릴 수 있다
  // (2026-12-16 사용자 보고: 광장 벤치 앞의 두 설 칸 사이. 길은 찾았는데 걷지 못해 제자리에서 걸었다). 이음마다 한 번만 셈해 적어 둔다
  const terrainAt = (x, z) => inShelterHouse(x, z, RADIUS) || inWater(x, z, RADIUS) || nearTrunk(x, z, RADIUS) || nearCommonSolid(x, z, RADIUS);
  function terrainClose(cx, cy) {
    const key = cellKey(cx, cy);
    let near = terrainNear.get(key);
    if (near === undefined) {
      const x = cx + 0.5, z = cy + 0.5, r = RADIUS + 0.5;
      near = inShelterHouse(x, z, r) || inWater(x, z, r) || nearTrunk(x, z, r) || nearCommonSolid(x, z, r);
      terrainNear.set(key, near);
    }
    return near;
  }
  function terrainEdgeBlocked(cx, cy, dx, dy) {
    const ax = dx < 0 ? cx - 1 : cx, ay = dy < 0 ? cy - 1 : cy; // 두 방향이 같은 열쇠를 쓰게 작은 쪽 칸에서 센다
    const key = cellKey(ax, ay) + (dx ? 'x' : 'z');
    let hit = terrainEdges.get(key);
    if (hit === undefined) {
      hit = false;
      // 두 칸 가운데 어느 쪽에서도 반 칸 안에 막힌 것이 없으면 그 사이도 열려 있다(대부분의 이음은 여기서 끝난다)
      const close = terrainClose(ax, ay) || terrainClose(ax + (dx ? 1 : 0), ay + (dy ? 1 : 0));
      for (let i = 1; close && i < 12 && !hit; i++) {
        const x = ax + 0.5 + (dx ? i / 12 : 0), z = ay + 0.5 + (dy ? i / 12 : 0);
        hit = terrainAt(x, z);
      }
      terrainEdges.set(key, hit);
    }
    return hit;
  }
  // 선 자리에서 (bx, bz) 까지의 직선이 고정 지형에 걸리는지(길 찾기의 첫 걸음에 쓴다. 선 자리는 칸 가운데가 아닐 수 있다)
  function terrainLineBlocked(ax, az, bx, bz) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.09);
    for (let i = 1; i <= steps; i++) if (terrainAt(ax + (bx - ax) * i / steps, az + (bz - az) * i / steps)) return true;
    return false;
  }
  // 가구나 집, 물, 나무줄기가 차지해 걸을 수 없는 칸인지. 물과 줄기는 칸 가운데에 설 수 없으면 걸을 수 없는 칸이다
  function solidCell(cx, cy) {
    if (store.derived.occ[place].furniture.has(cellKey(cx, cy))) return true;
    if (solids?.().some(([x0, z0, x1, z1]) => cx + 0.5 > x0 - RADIUS && cx + 0.5 < x1 + RADIUS && cy + 0.5 > z0 - RADIUS && cy + 0.5 < z1 + RADIUS)) return true;
    if (place !== 'yard') return false;
    if (terrainSolid(cx, cy)) return true;
    const house = houseRect(store.state.house.level);
    return cx >= house.x0 && cx < house.x0 + house.w && cy >= house.z0 && cy < house.z0 + house.d;
  }
  // 칸으로 센 걸을 수 있는 범위 [x0, z0, x1, z1) (방, 또는 마당과 그 둘레와 바닷가, 서쪽 숲길)
  function cellBounds() {
    if (place === 'yard') return [TRAIL_WEST, OUTDOOR.z0, OUTDOOR.x1, Math.ceil(OUTDOOR.z1)];
    const [w, h] = roomSize();
    return [0, 0, w, h];
  }
  // 걸을 수 있는 범위 안에서 가구나 집, 물이 차지하지 않은 칸인지.
  // 마당에서는 기존 바깥의 칸(위 상자)이거나, 칸 가운데가 광장·초원·잇는 길 안이어야 한다(commons.js)
  function openCell(cx, cy) {
    const [x0, z0, x1, z1] = cellBounds();
    const within = cx >= x0 && cy >= z0 && cx < x1 && cy < z1;
    if (!within && !(place === 'yard' && inCommons(cx + 0.5, cy + 0.5))) return false;
    return !solidCell(cx, cy);
  }
  // 지금 선 칸에서 걸어서 닿는 칸들을 가까운 순서로 훑는다. 칸마다 바로 앞 칸을 적어 돌려준다
  function flood(visit) {
    const z1 = cellBounds()[3];
    const sx = Math.floor(pos.x), sy = Math.min(Math.floor(pos.z), z1 - 1);
    const prev = new Map([[cellKey(sx, sy), null]]);
    const queue = [[sx, sy]];
    // 첫 걸음은 칸 가운데가 아니라 실제 선 자리에서 잰다(물가처럼 선 칸의 가운데는 막혀 있어도 선 자리는 열려 있을 수 있다).
    // 막힌 곳 안에서 시작하면(예전 저장 자리가 나무 자리가 된 경우 등) 첫 걸음은 따지지 않는다. 빠져나올 때까지는 충돌도 끈다(update)
    const trapped = place === 'yard' && terrainAt(pos.x, pos.z);
    for (let head = 0; head < queue.length; head++) {
      const [cx, cy] = queue[head];
      visit?.(cx, cy);
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = cx + dx, ny = cy + dy, nk = cellKey(nx, ny);
        if (prev.has(nk) || !openCell(nx, ny)) continue;
        if (place === 'yard' && (head === 0 ? !trapped && terrainLineBlocked(pos.x, pos.z, nx + 0.5, ny + 0.5) : terrainEdgeBlocked(cx, cy, dx, dy))) continue;
        prev.set(nk, [cx, cy]);
        queue.push([nx, ny]);
      }
    }
    return prev;
  }
  // 닿는 칸까지 거쳐 갈 칸들의 가운데. 지금 서 있는 칸은 뺀다
  function trace(prev, cell) {
    const points = [];
    for (let cur = cell; cur; cur = prev.get(cellKey(cur[0], cur[1]))) points.unshift([cur[0] + 0.5, cur[1] + 0.5]);
    points.shift();
    return points;
  }

  // 걷다가 걸렸을 때 가던 곳까지 길을 다시 찾아 걸린 곳을 지날 때까지 질러가지 않고 걷는다. 길 객체는 바꾸지 않는다(trackWalk 가 다른 길로 읽어 마을 안내가 사라진다)
  function detour() {
    const last = path.at(-1), cell = [Math.floor(last[0]), Math.floor(last[1])], prev = flood();
    stuck = 0; careful = 3; detours++;
    if (!prev.has(cellKey(cell[0], cell[1]))) return;
    path.splice(0, path.length, ...trace(prev, cell));
    if (!path.length || path.at(-1)[0] !== last[0] || path.at(-1)[1] !== last[1]) path.push(last);
  }

  // 누른 곳까지 칸 단위로 길을 찾는다. 막힌 칸을 눌렀으면 가장 가까운 빈 칸으로 간다. 앉아 있었으면 일어난다
  function goTo(x, z) {
    goal = null; seat = null;
    let best = null, bestDist = Infinity;
    const prev = flood((cx, cy) => {
      const d = Math.hypot(cx + 0.5 - x, cy + 0.5 - z);
      if (d < bestDist) { bestDist = d; best = [cx, cy]; }
    });
    // 기존 집에서 가구가 길을 막더라도 저장된 배치를 함부로 바꾸지 않는다.
    // 가장 가까이 걸을 수는 있지만, 목적지까지 이어지지 않는 사실은 조작 화면에 알린다.
    // 막혔다고 알리는 것은 누른 칸이 걸을 수 있는 빈 칸인데 닿지 못할 때뿐이다.
    // 가구나 벽, 바닥 바깥을 누른 것은 그 근처로 가려는 뜻이므로 예전처럼 가장 가까운 칸으로 조용히 간다
    const tx = Math.floor(x), tz = Math.floor(z);
    routeBlocked = openCell(tx, tz) && !prev.has(cellKey(tx, tz));
    const points = trace(prev, best);
    if (Math.floor(x) === best[0] && Math.floor(z) === best[1] && !blocked(x, z)) points.push([x, z]);
    path = points;
    stuck = 0; careful = detours = 0;
    return points.length > 0;
  }

  // 의자 옆의 빈 칸까지 걸어가 앉는다. 설 칸에 닿을 수 없으면 false.
  // 정해진 쪽으로 돌아가지 않고, 앉는 자리 바로 옆 칸 가운데 지금 자리에서 가장 가까운 칸으로 간다
  function sit(id, index = 0) {
    const target = seatOf(id, index);
    if (!target) return false;
    const prev = flood();
    const steps = (cx, cy) => (prev.has(cellKey(cx, cy)) && !solidCell(cx, cy) ? trace(prev, [cx, cy]).length : null);
    const cell = chooseSeatApproach(store.state.spaces[place].objects[id], target, steps);
    if (!cell) return false;
    const stand = { x: cell[0] + 0.5, z: cell[1] + 0.5 };
    path = trace(prev, cell);
    if (!path.length && Math.hypot(pos.x - stand.x, pos.z - stand.z) > 0.12) path = [[stand.x, stand.z]];
    goal = { ...target, stand };
    seat = null;
    stuck = 0; careful = detours = 0;
    return true;
  }

  // 가구가 아닌 정해진 자리(광장 벤치)에 걸어가 앉는다(2026-12-13). spot 은 { id, x, y, z, face, stands: [{ x, z }] }.
  // 설 칸(stands) 가운데 지금 자리에서 걸어서 가장 가까운 칸으로 가고, 닿으면 의자와 같은 몸짓으로 올라앉는다.
  // 설 칸에 닿을 수 없으면 false. 저장하지 않는다: 서 있는 자리(pos)는 설 칸에 그대로 둔다
  function sitAt(spot) {
    const prev = flood();
    let best = null, bestSteps = Infinity;
    for (const stand of spot.stands) {
      const cell = [Math.floor(stand.x), Math.floor(stand.z)];
      if (!prev.has(cellKey(cell[0], cell[1])) || solidCell(cell[0], cell[1]) || blocked(stand.x, stand.z)) continue;
      const steps = trace(prev, cell).length;
      if (steps < bestSteps) { bestSteps = steps; best = { stand, cell }; }
    }
    if (!best) return false;
    path = trace(prev, best.cell);
    if (!path.length && Math.hypot(pos.x - best.stand.x, pos.z - best.stand.z) > 0.12) path = [[best.stand.x, best.stand.z]];
    goal = { id: spot.id, index: 0, x: spot.x, y: spot.y, z: spot.z, face: spot.face, free: true, stand: best.stand };
    seat = null;
    stuck = 0; careful = detours = 0;
    return true;
  }

  function gesture(dt, moved) {
    const { body, upper, hand, sleeve, hand2, sleeve2 } = figure.userData;
    // 손인사: 손이 어깨에서 머리 옆으로 올라와 좌우로 흔들린다. 움직임 줄이기에서는 흔들지 않고 든 채로 있다가 내린다
    if (waveT < WAVE_TIME) waveT += dt;
    waveK = calm ? (waveT < WAVE_TIME ? 1 : 0) : waveCurve(waveT);
    const sway = calm ? 0 : Math.sin(waveT * WAVE_RATE) * waveK;
    hand.visible = sleeve.visible = waveK > 0;
    if (waveK > 0) {
      // 작은 화면에서도 보이도록 머리 옆으로 넉넉히 벌려 든다(머리에 가리지 않게)
      const hx = 0.44 + 0.36 * waveK + sway * 0.22, hy = 0.9 + 0.9 * waveK - Math.abs(sway) * 0.08;
      hand.position.set(hx, hy, 0.08);
      reach(sleeve, SHOULDER_X, SHOULDER_Y, 0.08, hand);
    }
    // 박수: 두 손이 가슴 앞으로 올라와 마주친다. 움직임 줄이기에서는 치지 않고 모은 채로 있다가 내린다
    if (clapT < CLAP_TIME) clapT += dt;
    clapK = calm ? (clapT < CLAP_TIME ? 1 : 0) : clapCurve(clapT);
    hand2.visible = sleeve2.visible = clapK > 0;
    if (clapK > 0) {
      const open = calm ? 0 : 0.5 + 0.5 * Math.cos(clapT * CLAP_RATE);
      if (clapK === 1 && open < 0.5 && clapOpen >= 0.5) claps++;
      clapOpen = open;
      const gap = 0.13 + 0.22 * open, hy = 0.74 + 0.3 * clapK, hz = 0.2 + 0.3 * clapK;
      hand.visible = sleeve.visible = true;
      hand.position.set(gap, hy, hz); hand2.position.set(-gap, hy, hz);
      reach(sleeve, SHOULDER_X, SHOULDER_Y, 0.08, hand);
      reach(sleeve2, -SHOULDER_X, SHOULDER_Y, 0.08, hand2);
    }
    if (calm) { figure.rotation.x = 0; return; }
    figure.rotation.z += waveK * 0.05 - sway * 0.06; // 몸도 손과 함께 조금 흔들린다
    if (waveT < 0.3) figure.position.y += Math.sin(waveT / 0.3 * Math.PI) * 0.1; // 손을 들며 살짝 뛴다
    if (clapK > 0) figure.position.y += 0.03 * clapK * (1 - clapOpen); // 마주칠 때마다 몸이 조금 들썩인다
    // 걷기: 출발은 바로 기울고(입력의 결과는 즉시), 멈추면 쏠렸다가 반 번 되돌아 멎는다
    if (moved && !wasMoving && place === 'yard') view.fx?.puff(pos.x - Math.sin(facing) * 0.25, 0, pos.z - Math.cos(facing) * 0.25, { count: 2, spread: 0.25, size: 0.22, life: 0.35 });
    if (!moved && wasMoving) {
      stopT = 0; stopLean = lean + 0.04;
      if (place === 'yard') view.fx?.puff(pos.x + Math.sin(facing) * 0.2, 0, pos.z + Math.cos(facing) * 0.2, { count: 3, spread: 0.3, size: 0.24, life: 0.4 });
    }
    wasMoving = moved;
    if (moved) { lean += (LEAN - lean) * Math.min(1, dt * 30); stopT = 9; }
    else { stopT += dt; lean = stopT < 0.6 ? wobble(stopLean, stopT, 0.14, 0.11) : 0; }
    figure.rotation.x = lean;
    // 숨: 2.8초에 한 번, 몸이 조금 부풀고 머리가 살짝 오르내린다. 걷는 동안은 쉰다
    breathT = moved ? 0 : breathT + dt;
    const breath = Math.sin((breathT / 2.8) * Math.PI * 2) * Math.min(1, breathT / 0.8);
    body.scale.set(1 - 0.012 * breath, 1 + 0.035 * breath, 1 - 0.012 * breath);
    // 줍기: 허리를 축으로 몸통과 머리·눈이 함께 앞으로 숙였다 일어난다. 걷는 중에도 걸음은 그대로다
    if (bowT < BOW_TIME) bowT += dt;
    bowK = bowCurve(bowT);
    const a = bowK * BOW_ANGLE, sin = Math.sin(a), cos = Math.cos(a);
    for (const m of [body, ...upper]) {
      const b = (m.userData.base ??= { y: m.position.y, z: m.position.z, rx: m.rotation.x });
      const up = b.y - HIP + (m === body ? 0 : 0.022 * breath);
      m.position.y = HIP + up * cos - b.z * sin;
      m.position.z = up * sin + b.z * cos;
      m.rotation.x = b.rx + a;
    }
    // 앉기: 다 앉는 순간 몸이 납작해졌다 돌아오고, 방석도 눌린다
    if (sitK === 1 && sitBefore < 1 && seat) { seatT = 0; if (seat.id && !seat.free) view.bump?.(seat.id, 0.07); }
    sitBefore = sitK;
    if (seatT < 0.5) { seatT += dt; squash(figure, 1 + wobble(-0.12, seatT, 0.09, 0.1)); if (seatT >= 0.5) figure.scale.set(1, 1, 1); }
  }

  function update(dt, inputDir) {
    const beforeX=pos.x,beforeZ=pos.z;
    motionTime+=dt;
    let dir = null;
    if (inputDir) { path = []; goal = null; seat = null; dir = inputDir; }
    else if (path.length) {
      // 보이는 가장 먼 지점으로 곧장 걷는다
      let far = 0;
      for (let i = careful ? 0 : Math.min(path.length - 1, 8); i > 0; i--) if (clearLine(pos.x, pos.z, path[i][0], path[i][1])) { far = i; break; }
      if (far > 0) path.splice(0, far);
      let dx = path[0][0] - pos.x, dz = path[0][1] - pos.z, dist = Math.hypot(dx, dz);
      // 칸의 가운데를 밟아 가는 중에는 닿은 화면에서 곧바로 다음 칸을 본다(칸마다 멈췄다 출발하는 몸짓이 나오지 않게)
      if (careful && dist < 0.01 && path.length > 1) { path.shift(); careful--; dx = path[0][0] - pos.x; dz = path[0][1] - pos.z; dist = Math.hypot(dx, dz); }
      if (dist < (careful ? 0.01 : 0.1)) {
        // 마지막 지점이면 그 자리에 정확히 선다. 전에는 0.1칸 안쪽 어디서든 멈춰, 알린 목적지와 선 자리가 조금 달랐다(2026-12-04 8단계 시험)
        if (path.length === 1 && dist > 0 && !blocked(path[0][0], path[0][1])) { pos.x = path[0][0]; pos.z = path[0][1]; }
        path.shift();
      }
      else dir = { x: dx / dist, z: dz / dist };
    }
    let moved = false;
    if (dir) {
      let step = SPEED * pace * dt;
      if (!inputDir && (careful || path.length === 1)) step = Math.min(step, Math.hypot(path[0][0] - pos.x, path[0][1] - pos.z));
      const nx = pos.x + dir.x * step, nz = pos.z + dir.z * step;
      const ox = pos.x, oz = pos.z;
      const free = blocked(pos.x, pos.z); // 물건 속에 갇혔으면 빠져나올 때까지 충돌을 끈다
      if (free || !blocked(nx, nz)) { pos.x = nx; pos.z = nz; moved = true; }
      // 한 축으로만 미끄러질 때는 그 축으로 실제로 움직일 때만 걸은 것으로 센다. 전에는 움직임이 0이어도 걸은 것으로 세어,
      // 곧장 막힌 곳을 향하면 막힌 줄 모르고 제자리에서 계속 걸었다(아래 stuck 이 늘지 않았다)
      else if (Math.abs(nx - pos.x) > 1e-4 && !blocked(nx, pos.z)) { pos.x = nx; moved = true; }
      else if (Math.abs(nz - pos.z) > 1e-4 && !blocked(pos.x, nz)) { pos.z = nz; moved = true; }
      const want = Math.atan2(dir.x, dir.z);
      const diff = Math.atan2(Math.sin(want - facing), Math.cos(want - facing));
      facing += diff * Math.min(1, dt * 14);
      // 벽을 따라 미끄러지는데 거의 나아가지 못하면 막힌 것으로 센다. 전에는 조금이라도 움직이면 걸은 것으로 세어 제자리걸음이 1초 넘게 이어졌다(2026-12-24).
      // 질러가던 직선이 팻말 같은 둥근 것의 모서리를 스쳐 걸린 것이면, 멈추기 전에 한 번 길을 다시 찾아 칸의 가운데를 하나씩 밟고 돌아간다
      if (path.length && Math.hypot(pos.x - ox, pos.z - oz) < step * 0.1) { stuck += dt; if (stuck > (detours < 3 ? 0.2 : 0.5)) { if (detours < 3) detour(); else path = []; } } else stuck = 0;
    }
    // 앉으러 간 칸에 닿았으면 올라앉는다. 앞의 의자에서 다 일어난 뒤에 시작한다
    if (goal && !path.length && sitK === 0) {
      if (Math.hypot(pos.x - goal.stand.x, pos.z - goal.stand.z) < 0.3) seat = anchor = goal;
      goal = null;
    }
    sitK = calm ? (seat ? 1 : 0) : Math.max(0, Math.min(1, sitK + (seat ? dt : -dt) / SIT_TIME));
    if (sitK === 0 && !seat) anchor = null;
    const k = sitK * sitK * (3 - 2 * sitK);
    const a = anchor;

    stride = moved ? stride + dt * 13 : 0;
    const { footL, footR } = figure.userData;
    const swing = Math.sin(stride);
    // 새 주민은 실제 걸은 거리로 발걸음의 주기를 정하고 멈춰도 진폭을 바로 0으로 자르지 않는다.
    if(art){
      const distance=Math.hypot(pos.x-beforeX,pos.z-beforeZ);
      walkPhase=(walkPhase+distance*4.2)%(Math.PI*2);
      walkBlend+=(Number(moved)-walkBlend)*(1-Math.exp(-dt*(moved?14:19)));
      if(walkBlend<.001)walkBlend=0;
    }
    const bob = art ? gaitPose(walkPhase,walkBlend*(1-k),1,calm).bob : moved ? Math.abs(swing) * 0.07 : 0;
    if (a) {
      // 선 자리에서 의자 위로 살짝 뛰어 옮겨 앉는다. 발은 앉는 면 높이에서 앞으로 뻗는다
      const hop = Math.sin(Math.PI * k) * (a.ground ? 0.06 : 0.16);
      figure.position.set(pos.x + (a.x - pos.x) * k, bob + (a.y - SIT_SINK) * k + hop, pos.z + (a.z - pos.z) * k);
      figure.rotation.y = facing + Math.atan2(Math.sin(a.face - facing), Math.cos(a.face - facing)) * k;
    } else {
      figure.position.set(pos.x, bob, pos.z);
      figure.rotation.y = facing;
    }
    footL.position.set(-0.16, 0.08 + (SIT_SINK + 0.02) * k, 0.05 + swing * 0.16 + 0.37 * k);
    footR.position.set(0.16, 0.08 + (SIT_SINK + 0.02) * k, 0.05 - swing * 0.16 + 0.37 * k);
    figure.rotation.z = art ? (calm?0:Math.sin(walkPhase)*walkBlend*(1-k)*.022) : moved ? swing * 0.04 : 0;
    gesture(dt, moved);
    if (art) applyVillagerMotion(THREE, art, {
      moving: moved, swing, phase:walkPhase, walkBlend, time:motionTime, calm, seat: k, ground: !!a?.ground, seatLift: SIT_SINK * k,
      bow: bowK, breath: (figure.userData.body.scale.y - 1) / .035,
      wave: waveK, waveSway: calm ? 0 : Math.sin(waveT * WAVE_RATE),
      clap: clapK, clapOpen, rod: figure.userData.rod,
    });
    return moved;
  }

  return {
    pos, figure, update, goTo, sit,
    get look(){return {...ownLook};},
    setLook(next){
      if(coat!==undefined)return false; // 친구 표식 색은 내 외형 선택의 영향을 받지 않는다.
      const changed=changeLook(ownLook,{type:'look',...next});if(!changed)return false;
      ownLook=changed.look;figure.userData.body.material.color.setHex(COATS[ownLook.coat].color);
      figure.userData.villager?.setCoat(COATS[ownLook.coat].color);figure.userData.villager?.setHair(HAIRS[ownLook.hair].tint);
      return true;
    },
    get place() { return place; },
    // 지금 걷는 길을 잡아 둔다(마을 안내, guide-walk.js). 돌려주는 함수는 남은 지점의 수를, 멈추거나 다른 길로 바꿔 길 객체가 바뀌었으면 -1 을 준다.
    // .distance() 는 지금 자리에서 남은 지점을 차례로 이은 길이(칸)이고, 길이 바뀌었으면 -1 이다
    trackWalk() {
      const route = path;
      const left = () => route === path ? route.length : -1;
      left.distance = () => {
        if (route !== path) return -1;
        let d = 0, x = pos.x, z = pos.z;
        for (const [px, pz] of route) { d += Math.hypot(px - x, pz - z); x = px; z = pz; }
        return d;
      };
      left.end = route.length ? { x: route.at(-1)[0], z: route.at(-1)[1] } : null; // 길의 끝
      return left;
    },
    get walking() { return path.length > 0; },
    get routeBlocked() { return routeBlocked; },
    // 앉은 자리 { id, index }. 올라앉기 시작한 때부터이고, 앉으러 걸어가는 동안은 아니다
    get seated() { return seat ? { id: seat.id, index: seat.index } : null; },
    get sitAmount() { return sitK; },
    // 걸음을 멈추고, 앉아 있었으면 일어난다
    stop() { path = []; goal = null; seat = null; },
    // 선 자리의 바닥에 앉는다(쉼터의 몸짓). 걷던 길은 버린다. 걷기 시작하거나 stop() 하면 일어난다
    sitDown() { path = []; goal = null; seat = anchor = { x: pos.x, y: GROUND_SEAT, z: pos.z, face: facing, id: null, index: 0, ground: true }; },
    get sitting() { return !!seat; },
    sitAt,
    // 다른 곳으로 옮긴다 (마당 ↔ 방)
    setPlace(next, x, z, face = facing) {
      place = next;
      pos.x = x; pos.z = z;
      walkPhase=0;walkBlend=0;
      facing = face;
      path = [];
      standNow();
      buildColliders();
      figure.position.set(x, 0, z);
      figure.rotation.y = facing;
    },
    teleport(x, z) { pos.x = x; pos.z = z; walkPhase=0;walkBlend=0;path = []; standNow(); },
    setPace(k) { pace = k; },
    get pace() { return pace; },
    // 주울 때 몸을 숙였다 일어난다(그리는 모습만). 움직임 줄이기에서는 숙이지 않는다
    bow() { if (!calm) bowT = 0; },
    get bowAmount() { return bowK; }, // 지금 숙인 정도 0~1 (자동 시험이 읽는다)
    // 손인사를 한다(그리는 모습만). 걷는 중에도 걸음은 그대로다
    wave() { waveT = 0; clapT = 9; },
    get waveAmount() { return waveK; }, // 지금 손을 든 정도 0~1 (자동 시험이 읽는다)
    // 박수를 친다(그리는 모습만). 걷는 중에도, 앉아서도 친다
    clap() { clapT = 0; waveT = 9; clapOpen = 1; },
    get clapAmount() { return clapK; }, // 지금 두 손을 올린 정도 0~1 (자동 시험이 읽는다)
    get claps() { return claps; }, // 지금까지 손이 마주친 횟수 (자동 시험이 읽는다)
    // 걸어갈 끝 자리. 서 있으면 null (쉼터에서 친구에게 목적지를 알릴 때 쓴다)
    get destination() { const last = path[path.length - 1]; return last ? { x: last[0], z: last[1] } : null; },
    // 서 있는 채로 한 곳을 바라본다 (낚시할 때 물 쪽)
    face(x, z) { if (Math.hypot(x - pos.x, z - pos.z) > 0.01) facing = Math.atan2(x - pos.x, z - pos.z); },
    // 문 앞에 서 있는지 (마당), 현관 밖으로 나갔는지 (방)
    atHouseDoor() {
      if (place !== 'yard') return false;
      const r = houseRect(store.state.house.level);
      return Math.abs(pos.x - HOUSE_CENTER_X) < 0.75 && pos.z > r.z0 + r.d && pos.z < r.z0 + r.d + 0.62;
    },
    atRoomExit() {
      return place !== 'yard' && pos.z > roomSize()[1] + 0.12;
    },
  };
}
