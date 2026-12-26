// 화면. 상태(store)를 읽어 three.js 장면을 만든다. 규칙 판정은 하지 않는다.
// 장면은 두 곳이다: 마당('yard', 집의 겉모습이 서 있다)과 방('main', 문으로 들어간다).
import * as THREE from './three.js';
import { createShadowPace } from './shadow-pace.js';
import { surfaceMap, roofFaces, roofSlab, canopyGeometry, addGroundBlooms, windowPlanter } from './art-style.js';
import { lawnGeometry, treeTrunkGeometry, instanceStaticBoxes } from './nature-art.js';
import { createThumbs } from './thumbs.js';
import { treeDetail, visibleTreeRadius, shadowSize, triangles } from './render-detail.js';
import { glowPool,lampPoolOpacity } from './lighting-art.js';
import { createFx, wobble, squash } from './fx.js';
import { createBeachView } from './beach-view.js';
import { createForestView } from './forest-view.js';
import { createTrailView } from './trail-view.js';
import { createCommonsView } from './commons-view.js';
import { pixelRatio, browserQuality, guardSharp, qualityOf } from './village-life-rules.js';
import { createBirds } from './birds.js';
import { windAt } from './wind.js';
import { windUniforms } from './wind-shader.js';
import { daylight, kstHours, hourOverride, mixHex } from './daylight.js';
import { weatherNow, rainLight, rainSky } from './weather.js';
import { createRain, RAIN_TOP } from './rain-art.js';
import { createSnow } from './snow-art.js';
import { paintSeason } from './season-veil.js';
import { seasonNow, seasonColor, seasonFall, seasonGround, seasonMark, dimGround } from './season.js';
import { PRESETS } from './particles.js';
import { inForest } from './forest.js';
import { buildFound } from './found-model.js';
import { fuse } from './model-kit.js';
import { buildWreath } from './wreath-model.js';
import { buildMade } from './farm-model.js';
import { buildGood } from './market-model.js';
import { buildCareGood } from './care-model.js';
import { buildIsleGood } from './isle-model.js';
import { buildWoodGood } from './wood-model.js';
import { PARTS, WALL_HEIGHT, YARD, TREES, HOUSE_CENTER_X, MAT_X, WINDOW_X, LEVELS, FLOORS, WALLPAPERS, ROOFS, SIDINGS, DOORS } from './parts.js';
import { footprint, layerOf, layerIn, houseRect, cellKey } from './state.js';

const ELEVATION = THREE.MathUtils.degToRad(36);
// 낚시로 가까이 볼 때는 더 낮게 내려 본다. 원근은 넣지 않는다(직교 그대로).
// 2026-11-23 비교판으로 만들었고(36도와 견줌), 같은 날 사용자 결정으로 남겼다
const FISHING_ELEVATION = THREE.MathUtils.degToRad(24);
const CAMERA_DISTANCE = 90;
const WALL_T = 0.22; // 방 벽 두께

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ---- 코드로 그리는 무늬 ----
function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = size[0]; c.height = size[1];
  draw(c.getContext('2d'), c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
function floorTexture(def) {
  if (def.pattern === 'planks') {
    return canvasTexture([256, 256], (g) => {
      for (let row = 0; row < 4; row++) {
        const shift = row % 2 ? 128 : 0;
        for (let i = -1; i < 2; i++) {
          g.fillStyle = def.colors[(row * 3 + i + 4) % def.colors.length];
          g.fillRect(i * 256 + shift, row * 64, 256, 64);
          g.fillStyle = 'rgba(40, 22, 8, 0.3)';
          g.fillRect(i * 256 + shift, row * 64, 3, 64);
          g.strokeStyle='rgba(62,37,15,.06)';g.lineWidth=1;
          for(let k=1;k<5;k++){const y=row*64+k*11;g.beginPath();g.moveTo(i*256+shift+5,y);g.bezierCurveTo(i*256+shift+80,y+2,i*256+shift+170,y-2,i*256+shift+254,y);g.stroke();}
        }
        g.fillStyle = 'rgba(40, 22, 8, 0.35)';
        g.fillRect(0, row * 64, 256, 3);
      }
    });
  }
  if (def.pattern === 'checker') {
    return canvasTexture([128, 128], (g) => {
      g.fillStyle = def.colors[0]; g.fillRect(0, 0, 128, 128);
      g.fillStyle = def.colors[1]; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    });
  }
  return canvasTexture([128, 128], (g) => {
    g.fillStyle = def.colors[0]; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let i = 0; i < 128; i += 8) g.fillRect(i, 0, 3, 128);
    g.fillStyle = 'rgba(0, 0, 0, 0.05)';
    for (let i = 0; i < 128; i += 8) g.fillRect(0, i, 128, 3);
  });
}
function wallTexture(def) {
  return canvasTexture([128, 256], (g) => {
    g.fillStyle = def.top; g.fillRect(0, 0, 128, 256);
    if (def.stripe) { g.fillStyle = def.stripe; for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 14, 256); }
    g.fillStyle = def.bottom; g.fillRect(0, 176, 128, 80);
    g.fillStyle = 'rgba(0, 0, 0, 0.18)'; g.fillRect(0, 172, 128, 5);
  });
}

export function createView({ canvas, assets, store }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  guardSharp(canvas);
  let quality=browserQuality();
  renderer.setPixelRatio(pixelRatio(window.devicePixelRatio,quality));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 그림자 지도는 매 화면 다시 그리지 않는다(2026-12-02 사용자 결정 "그림자 비용 줄이기"). 이 컨테이너에서 그림자가
  // 그리기 비용의 절반쯤이었다(끄면 초당 화면 수가 약 2배). 그림자를 드리우는 것이 움직일 때만 매 화면 다시 그리고,
  // 가만히 있을 때는 0.25초마다 한 번만 그린다(숨쉬기·나무의 잔잔한 흔들림은 그림자에서 거의 보이지 않는다). src/shadow-pace.js 참고
  // 언제 다시 그릴지는 src/shadow-pace.js 가 정한다(쉼터와 함께 쓴다). 해의 방향이나 그림자 범위를 바꾸면 반드시 forceShadow 를 부른다
  const scene = new THREE.Scene();
  const shadow = createShadowPace(renderer, scene), { track: trackShadow, untrack: untrackShadow, force: forceShadow } = shadow;
  const yardCenter = new THREE.Vector3(YARD.w / 2, 0, YARD.h / 2);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  // 빛
  const skyLight = new THREE.HemisphereLight(0xffffff, 0x9fb58a, 1.2);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  const SUN_FROM = new THREE.Vector3(-14, 34, 22), SUN_AXES = [new THREE.Vector3(22, 0, 14).normalize()]; // 해가 오는 쪽, 그림자 그림의 가로와 세로
  SUN_AXES.push(new THREE.Vector3().crossVectors(SUN_FROM, SUN_AXES[0]).normalize());
  sun.position.copy(yardCenter).add(SUN_FROM);
  sun.target.position.copy(yardCenter);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(shadowSize(quality));
  // 그림자를 그리는 범위. 둘레의 나무 곁까지 걸어가도 캐릭터의 그림자가 보이게 넓혔다(2026-11-22)
  const reach = Math.max(YARD.w, YARD.h) * 1.15;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 120 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(skyLight, sun, sun.target);

  const outside = new THREE.Group(); // 마당
  const inside = new THREE.Group(); // 방
  const ghostGroup = new THREE.Group();
  scene.add(outside, inside, ghostGroup);
  const fx = createFx({ scene, calm }); // 먼지, 반짝임, 나뭇잎 (src/fx.js)

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
  function box(material, sx, sy, sz, x, y, z) {
    const m = new THREE.Mesh(boxGeo, material);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  // 다시 만들 때마다 새로 생기는 기하·재질·무늬에 표시해 두고, 버릴 때 GPU 메모리에서도 내린다.
  // 여럿이 함께 쓰는 것(boxGeo, 가구 모델, 미리 만든 재질)은 표시하지 않으므로 건드리지 않는다
  const temp = (resource) => { resource.userData.temp = true; return resource; };
  function emptyGroup(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse((o) => {
        if (o.userData.artDispose) o.dispose?.();
        if (o.geometry?.userData.temp) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) {
          if (!m.userData.temp) continue;
          if (m.map?.userData.temp) m.map.dispose();
          m.dispose();
        }
      });
    }
  }

  // ---- 마당의 고정 요소: 땅, 격자선, 나무 ----
  const grassMat = flat(0x8fc46f, { roughness: 1, map: surfaceMap('grass',400,400) });
  const lawnMat = flat(0xa9d684, { roughness: 1, vertexColors: true, transparent: true, depthWrite: false, map: surfaceMap('grass',YARD.w+1.2,YARD.h+1.2) });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(yardCenter.x, -0.07, yardCenter.z);
  grass.receiveShadow = true;
  const lawn = new THREE.Mesh(lawnGeometry(THREE, YARD.w + 1.2, YARD.h + 1.2), lawnMat); lawn.renderOrder = -2; // 다른 비치는 것(물웅덩이, 표시)보다 먼저 그린다
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(yardCenter.x, -0.05, yardCenter.z);
  lawn.receiveShadow = true;
  outside.add(grass, lawn);
  // 집터 밖의 낮은 들꽃. 배치·이동·채집 판정에는 참여하지 않는다.
  const groundBlooms=addGroundBlooms(outside,[[-4.5,4,1.6,18],[-5,12,1.8,22],[26.7,3.2,1.4,14],[30,9,1.5,16],[5,-3.4,1.4,17],[20,-4,1.6,19],[3,25.1,.65,10],[18,25.1,.65,12]]);

  const gridMat = new THREE.LineBasicMaterial({ color: 0x1d4035, transparent: true, opacity: 0.2 });
  const roomGridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 });
  function gridLines(w, h, material = gridMat) {
    const points = [];
    for (let x = 0; x <= w; x++) points.push(x, 0, 0, x, 0, h);
    for (let y = 0; y <= h; y++) points.push(0, 0, y, w, 0, y);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const lines = new THREE.LineSegments(geo, material);
    lines.position.y = 0.02;
    return lines;
  }
  const yardGrid = gridLines(YARD.w, YARD.h);
  yardGrid.position.y = -0.03;
  yardGrid.visible = false;
  outside.add(yardGrid);

  const trunkMat = flat(0x9a714f, { roughness:1,vertexColors:true,map:surfaceMap('wood') });
  const trunkGhost = Object.assign(trunkMat.clone(), { transparent: true, opacity: 0.2, depthWrite: false }), FISHING_SEE = 0.08;
  const LEAF_BASE = [0x6b9a59,0x88b66c,0x548b60]; // 여름의 잎 빛깔. 계절에 따라 그루마다 다시 칠한다(applySeason)
  const leafMats = LEAF_BASE.map(color=>flat(color,{roughness:1,vertexColors:true,map:surfaceMap('leaf')}));
  const trunkGeo = treeTrunkGeometry(THREE,.36,.25,1.6);
  const leafGeo=canopyGeometry(1.5),farLeafGeo=canopyGeometry(1.5,{low:true}),midLeafGeo=canopyGeometry(1.5,{medium:true});
  const leafLevels={high:leafGeo,medium:midLeafGeo,low:farLeafGeo};
  const leafOuter=Math.max(...Object.values(leafLevels).map(g=>g.boundingSphere.radius+g.boundingSphere.center.length()));
  // 나무 자리는 parts.js 의 TREES (걷기와 함께 쓴다). 남쪽 바닷가(2026-11-22)를 만들며 넷을 뭍으로 옮겼다
  const treeSpots = TREES;
  // 나무는 저마다 다른 박자로 아주 조금 흔들리고(생동감), 캐릭터가 스쳐 지나가면 크게 흔들렸다 잦아들며
  // 잎을 몇 장 떨군다(따라오기: 줄기보다 위쪽 잎이 늦게, 더 크게)
  const trees = [];
  treeSpots.forEach(([x, z], i) => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.8;
    // 잎은 나무마다 따로 칠한다. 캐릭터가 나무 뒤에 서면 그 나무의 잎만 비쳐 보이게 하려고
    const crown = new THREE.Mesh(leafGeo, Object.assign(leafMats[i % 3].clone(), { transparent: true }));
    crown.position.y = 2.6;
    crown.rotation.set(Math.sin(i*1.7)*.13, i*2.1,Math.cos(i*.9)*.10);
    const top = new THREE.Mesh(leafGeo, Object.assign(leafMats[(i + 1) % 3].clone(), { transparent: true }));
    top.position.set(0.3, 3.9, -0.2);
    top.scale.setScalar(0.62);
    top.rotation.set(Math.cos(i*1.3)*.13,i,Math.sin(i)*.12);
    crown.name = top.name = 'leaf'; // 자동 시험이 잎을 찾는 표식
    for (const m of [trunk, crown, top]) { m.castShadow = true; tree.add(m); }
    tree.position.set(x, 0, z);
    tree.scale.setScalar(0.85 + ((i * 37) % 10) / 22);
    outside.add(tree);
    const s=tree.scale.x;
    const bound=new THREE.Sphere(new THREE.Vector3(x,3.25*s,z),s*Math.max(leafOuter+.65,Math.hypot(.3,.65,.2)+.62*leafOuter)+.5);
    trees.push({ trunk, crown, top, index: i, detail:'high',detailQuality:null,bound, crownRot: crown.rotation.clone(), topRot: top.rotation.clone(), x, z, phase: i * 1.7, near: false, rustle: 9, color: leafMats[i % 3].color.getHex(), see: 1, size: s });
    trackShadow(crown); trackShadow(top); // 스쳐 크게 흔들릴 때 그림자도 따라간다(잔잔한 흔들림은 문턱을 넘지 않는다)
  });

  // 마당 남쪽의 바닷가: 모래사장, 바다, 파도 (src/beach-view.js)
  const beach = createBeachView({ parent: outside, calm });
  const forest = createForestView(outside, { fx, calm }); // 숲 (src/forest-view.js)
  const trail = createTrailView(outside, { calm, fx }); // 쉼터로 가는 숲길과 쉼터 집 (src/trail-view.js)
  const commons = createCommonsView(outside, { calm }); // 광장과 초원 (src/commons-view.js, 10단계)
  const birds = createBirds(outside, { calm }); // 가끔 날아가는 새 (src/birds.js, 정돈 둘째 묶음)
  const snow = createSnow(outside, { quality }); // 겨울의 눈 (src/snow-art.js. 한 번의 그리기)
  const rain = createRain(outside, { quality }); // 빗줄기 (src/rain-art.js, 14단계 날씨. 한 번의 그리기, 많아야 300줄)
  // 숲길에서 멀리 있는 것은 안개로 흐리게 한다. 평소(내려다보는 카메라)에는 닿지 않는 거리라 보이지 않는다.
  // 안개를 켰다 껐다 하면 모든 재질을 다시 만들어 잠깐 멈추므로, 늘 두고 거리만 바꾼다
  scene.fog = new THREE.Fog(0xe6f3dc, 1e4, 2e4);

  const houseGroup = new THREE.Group();
  const yardObjects = new THREE.Group();
  outside.add(houseGroup, yardObjects);
  const roomShell = new THREE.Group();
  const roomObjects = new THREE.Group(),roomLightArt=new THREE.Group();
  inside.add(roomShell,roomObjects,roomLightArt);

  // ---- 재질 ----
  const stoneMat = flat(0xb9b4a6,{map:surfaceMap('stone',2.5,2.5),roughness:1});
  const trimMat = flat(0xfbf7ee);
  const glassMat = flat(0x9fd3e8, { roughness: 0.35 });
  const pathMat = flat(0xe3d4b8, { roughness: 1, map: surfaceMap('stone',1.5,.74) });
  const woodTrimMat = flat(0x6b4a34,{map:surfaceMap('wood'),roughness:.96});
  const matMat = flat(0xc98a4b, { roughness: 1, map: surfaceMap('fabric',1.8,.8) });
  const knobMat = flat(0xe8c15a, { roughness: 0.4, metalness: 0.3 });
  const colorMats = new Map();
  const colorMat = (hex) => { if (!colorMats.has(hex)) colorMats.set(hex, flat(hex)); return colorMats.get(hex); };
  const floorTextures = new Map();
  const wallTextures = new Map();
  const ghostMats = {
    ok: new THREE.MeshBasicMaterial({ color: 0x4fd08a, transparent: true, opacity: 0.55, depthWrite: false }),
    bad: new THREE.MeshBasicMaterial({ color: 0xe5553f, transparent: true, opacity: 0.55, depthWrite: false }),
    select: new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.45, depthWrite: false }),
    erase: new THREE.MeshBasicMaterial({ color: 0xe5553f, transparent: true, opacity: 0.45, depthWrite: false }),
  };

  function makeWindow(width, height) {
    const g = new THREE.Group();
    g.add(box(trimMat, width, height, 0.14, 0, 0, 0));
    g.add(box(glassMat, width - 0.24, height - 0.24, 0.18, 0, 0, 0));
    g.add(box(trimMat, 0.08, height - 0.2, 0.2, 0, 0, 0));
    g.add(box(trimMat, width - 0.2, 0.08, 0.2, 0, 0, 0));
    g.add(box(trimMat,width+.13,.10,.27,0,-height/2-.018,.025));
    return g;
  }

  // ---- 집의 겉모습 (단계와 고른 색에 따라 코드로 만든다) ----
  let doorHinge = null;
  let doorAngle = 0, doorSpeed = 0; // 문은 집을 다시 만들어도 열린 정도를 잇는다
  let specials = [], lifeTargets = [];
  function buildHouse() {
    emptyGroup(houseGroup);
    const { level, roof, siding, door } = store.state.house;
    const { w, d, h } = LEVELS[level].house;
    const rect = houseRect(level);
    const sidingMat = temp(colorMat(SIDINGS[siding].color).clone());
    sidingMat.map=surfaceMap('wood',Math.max(w,d),h);sidingMat.roughness=.96;
    const roofMat = colorMat(ROOFS[roof].color);
    const doorMat = colorMat(DOORS[door].color);
    const base = 0.3;
    houseGroup.position.set(HOUSE_CENTER_X, 0, rect.z0 + d / 2);

    houseGroup.add(box(stoneMat, w + 0.3, base, d + 0.3, 0, base / 2, 0));
    houseGroup.add(box(sidingMat,w,h,d,0,base+h/2,0));
    // 벽의 색 선택은 그대로, 얇은 처마 받침과 기단 띠로 평평한 상자 느낌을 줄인다.
    houseGroup.add(box(woodTrimMat,w+.12,.075,d+.12,0,base+.055,0));
    houseGroup.add(box(trimMat,w+.18,.13,d+.18,0,base+h-.08,0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) houseGroup.add(box(trimMat, 0.22, h, 0.22, sx * (w / 2 - 0.05), base + h / 2, sz * (d / 2 - 0.05)));

    // 박공(옆면의 세모 벽)과 지붕
    const rise = d * 0.42;
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, rise); shape.closePath();
    const gableGeo = temp(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }));
    gableGeo.translate(0, 0, -w / 2);
    gableGeo.rotateY(Math.PI / 2);
    const gable = new THREE.Mesh(gableGeo, sidingMat);
    gable.position.y = base + h;
    gable.castShadow = true;
    houseGroup.add(gable);
    const over = 0.55, thick = 0.26;
    const angle = Math.atan2(rise, d / 2);
    const slope = (d / 2 + over) / Math.cos(angle);
    for (const side of [-1, 1]) {
      const slab = box(roofMat, w + over * 2, thick, slope, 0, base + h + rise - (slope / 2) * Math.sin(angle) + thick * 0.6, side * (slope / 2) * Math.cos(angle));
      slab.material = roofFaces(roofMat,w+over*2,slope); slab.geometry = temp(roofSlab(boxGeo));
      slab.rotation.x = side * angle;
      houseGroup.add(slab);
    }
    const ridge = new THREE.Mesh(temp(new THREE.CylinderGeometry(.19,.19,w+over*2+.12,12)),roofMat);
    ridge.rotation.z=Math.PI/2;ridge.position.set(0,base+h+rise+thick*.76,0);ridge.castShadow=true;houseGroup.add(ridge);
    // 박공의 목재 보와 처마 끝. 기존 집의 외곽·출입 위치는 그대로 둔다.
    for(const sx of [-1,1]){
      houseGroup.add(box(woodTrimMat,.10,.12,d-.12,sx*(w/2+.025),base+h+.075,0));
      houseGroup.add(box(woodTrimMat,.11,rise*.74,.12,sx*(w/2+.028),base+h+rise*.39,0));
    }
    if (level >= 2) {
      houseGroup.add(box(stoneMat, 0.8, 1.7, 0.8, w / 2 - 1.6, base + h + rise * 0.55 + 0.6, -d * 0.2));
      houseGroup.add(box(woodTrimMat, 0.95, 0.16, 0.95, w / 2 - 1.6, base + h + rise * 0.55 + 1.5, -d * 0.2));
    }

    // 문 (가까이 가면 열린다)
    const front = d / 2;
    const doorGroup = new THREE.Group();
    doorGroup.add(box(trimMat, 1.62, 2.36, 0.16, 0, base + 1.18, front + 0.02));
    if (doorHinge) untrackShadow(doorHinge); // 앞서 지은 집의 문
    doorHinge = new THREE.Group(); doorHinge.name = 'DoorHinge';
    trackShadow(doorHinge);
    doorHinge.position.set(-0.64, base, front + 0.08);
    doorHinge.add(box(doorMat, 1.28, 2.14, 0.12, 0.64, 1.07, 0));
    const insetDoor=colorMat(new THREE.Color(DOORS[door].color).multiplyScalar(.78).getHex());
    for(const x of [.29,.64,.99])doorHinge.add(box(insetDoor,.025,1.72,.015,x,1.10,.067));
    for(const y of [.23,1.92])doorHinge.add(box(doorMat,1.19,.11,.035,.64,y,.075));
    const knob = new THREE.Mesh(temp(new THREE.SphereGeometry(0.09, 10, 8)), knobMat);
    knob.position.set(1.08, 1.02, 0.1);
    doorHinge.add(knob); fuse(doorHinge, temp); // 문짝, 홈, 손잡이의 재질 셋
    doorGroup.add(doorHinge);
    doorGroup.add(box(stoneMat, 2, 0.16, 0.7, 0, 0.08, front + 0.45));
    houseGroup.add(doorGroup);
    // 문 위의 따뜻한 등. 실제 광원은 늘리지 않고 기존 낮/밤 창문 발광 재질을 함께 쓴다.
    const lantern=new THREE.Group();lantern.position.set(.96,base+1.95,front+.13);
    lantern.add(box(woodTrimMat,.23,.07,.25,0,.18,.08),box(glassMat,.15,.22,.16,0,.04,.08),box(woodTrimMat,.20,.055,.22,0,-.10,.08));houseGroup.add(lantern);

    // 창문: 앞면 양쪽, 옆면 하나씩
    const winW = level === 1 ? 1.2 : level === 2 ? 1.6 : 1.9;
    const winX = level === 1 ? 2 : level === 2 ? 2.75 : 3.4;
    for (const sx of [-1, 1]) {
      const win = makeWindow(winW, 1.25);
      win.position.set(sx * winX, base + h * 0.56, front);
      houseGroup.add(win);
      // 창 가장자리와 작은 상인방. 화분과 문 입구의 충돌·선택 범위는 그대로 둔다.
      houseGroup.add(box(woodTrimMat,winW+.24,.10,.22,sx*winX,base+h*.56+.71,front+.06));
      const flowers=windowPlanter(winW+.03);flowers.position.set(sx*winX,base+h*.56-.78,front+.15);houseGroup.add(flowers);
      const sideWin = makeWindow(Math.min(1.6, d - 2.2), 1.25);
      sideWin.rotation.y = Math.PI / 2;
      sideWin.position.set(sx * (w / 2), base + h * 0.56, 0);
      houseGroup.add(sideWin);
    }
    // 문 앞 디딤돌 길
    for (let i = 0; i < 4; i++) {
      const stone = box(pathMat, 1.5 - (i % 2) * 0.2, 0.06, 0.74, (i % 2 ? 0.12 : -0.1), -0.02, front + 1.25 + i);
      stone.castShadow = false;
      houseGroup.add(stone);
    }
    instanceStaticBoxes(THREE,houseGroup,boxGeo,doorHinge);
    houseGroup.traverse((o) => { o.userData.special = 'door'; }); // 집 어디를 눌러도 들어가는 뜻으로 받는다
  }

  // ---- 방 (바닥재, 벽지, 현관) ----
  let gridOn = false;
  function buildRoom() {
    emptyGroup(roomShell);
    const { state } = store;
    const [w, h] = LEVELS[state.house.level].room;
    const [sx, sz] = camSigns();

    const floorId = state.spaces.main.floor;
    if (!floorTextures.has(floorId)) floorTextures.set(floorId, floorTexture(FLOORS[floorId]));
    const floorTex = floorTextures.get(floorId);
    floorTex.repeat.set(w / 2, h / 2);
    const floor = new THREE.Mesh(temp(new THREE.PlaneGeometry(w, h)), temp(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 })));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(w / 2, 0, h / 2);
    floor.receiveShadow = true;
    roomShell.add(floor);
    const slab = box(woodTrimMat, w + WALL_T * 2, 0.4, h + WALL_T * 2, w / 2, -0.205, h / 2);
    slab.castShadow = false;
    roomShell.add(slab);

    const wallId = state.spaces.main.wall;
    if (!wallTextures.has(wallId)) wallTextures.set(wallId, wallTexture(WALLPAPERS[wallId]));
    const paper = (len) => {
      const tex = temp(wallTextures.get(wallId).clone());
      tex.needsUpdate = true;
      tex.repeat.set(len / 2, 1);
      return temp(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    };
    const doorX = MAT_X + 1; // 문의 가운데 (방 좌표)
    const sides = [
      { name: 'N', len: w, x: w / 2, z: -WALL_T / 2, turn: 0, front: sz < 0 },
      { name: 'S', len: w, x: w / 2, z: h + WALL_T / 2, turn: 0, front: sz > 0 },
      { name: 'W', len: h, x: -WALL_T / 2, z: h / 2, turn: Math.PI / 2, front: sx < 0 },
      { name: 'E', len: h, x: w + WALL_T / 2, z: h / 2, turn: Math.PI / 2, front: sx > 0 },
    ];
    for (const side of sides) {
      const g = new THREE.Group();
      g.position.set(side.x, 0, side.z);
      g.rotation.y = side.turn;
      const full = side.len + WALL_T * 2;
      if (side.front) {
        // 카메라 쪽 벽은 낮은 턱만 남긴다. 현관 쪽은 문 자리를 비운다
        if (side.name === 'S') {
          const left = doorX - 1 + WALL_T, right = w - (doorX + 1) + WALL_T;
          g.add(box(woodTrimMat, left, 0.24, WALL_T, -full / 2 + left / 2, 0.12, 0));
          g.add(box(woodTrimMat, right, 0.24, WALL_T, full / 2 - right / 2, 0.12, 0));
        } else g.add(box(woodTrimMat, full, 0.24, WALL_T, 0, 0.12, 0));
      } else {
        g.add(box(paper(full), full, WALL_HEIGHT, WALL_T, 0, WALL_HEIGHT / 2, 0));
        g.add(box(woodTrimMat, full, 0.2, WALL_T + 0.06, 0, 0.1, 0));
        g.add(box(trimMat,full,.09,WALL_T+.055,0,WALL_HEIGHT-.045,0));
        if (side.name === 'N') {
          const win = makeWindow(1.8, 1.3);
          win.position.set(WINDOW_X + 1 - w / 2, 2, WALL_T / 2);
          g.add(win);
        }
        if (side.name === 'S') {
          g.add(box(trimMat, 1.62, 2.36, WALL_T + 0.08, doorX - w / 2, 1.18, 0));
          g.add(box(colorMat(DOORS[state.house.door].color), 1.28, 2.14, WALL_T + 0.14, doorX - w / 2, 1.07, 0));
        }
      }
      roomShell.add(g);
    }
    const mat = box(matMat, 1.8, 0.05, 0.8, doorX, 0.025, h - 0.45);
    mat.castShadow = false;
    mat.userData.special = 'mat';
    roomShell.add(mat);
    const grid = gridLines(w, h, roomGridMat);
    temp(grid.geometry);
    grid.visible = gridOn;
    grid.userData.grid = true;
    roomShell.add(grid);
  }

  // ---- 가구 ----
  // 코드로 그리는 물건은 만드는 값이 크다(꽃수레는 조각 147개를 합친다). 한 번 만든 모양을 두고 기하와 재질을 나눠 쓴다.
  // 전에는 끌어서 놓는 동안 손가락이 움직일 때마다, 집을 고칠 때마다 다시 만들었다. 화환은 생김새(look)마다 하나씩 두고, 많아지면 오래된 것부터 버린다
  const shapes = new Map();
  // once: 목록 그림처럼 한 번만 쓰고 버릴 것. 모양을 남겨 두지 않는다
  function makeObject(partId, look, once = false) {
    const part = PARTS[partId];
    const group = new THREE.Group();
    if (part.wreath) {
      // 화환: 물건마다 다른 모양(look)으로 코드로 그린다(wreath-model.js). 목록 그림에는 처음 모양을 쓴다
      const key = `wreath:${JSON.stringify(look || null)}`; let node = shapes.get(key);
      if (node) { shapes.delete(key); shapes.set(key, node); } // 쓴 것을 맨 뒤로 옮겨 오래 안 쓴 것부터 버린다
      if (!node) {
        node = buildWreath(look || undefined);
        if (once) node.traverse((o) => { if (o.geometry) temp(o.geometry); if (o.material) temp(o.material); });
        else {
          const old = [...shapes.keys()].filter((k) => k.startsWith('wreath:')); // 버린 것을 아직 쓰고 있으면 three.js 가 다시 올린다
          if (old.length >= 24) { shapes.get(old[0]).traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); shapes.delete(old[0]); }
          shapes.set(key, node);
        }
      }
      group.add(node.clone(true));
      return group;
    }
    if (part.found || part.made || part.good || part.care || part.isle || part.wood) {
      let node = shapes.get(partId);
      if (!node) {
        node = codeShape(part);
        if (once) node.traverse((o) => { if (o.geometry) temp(o.geometry); if (o.material) temp(o.material); }); else shapes.set(partId, node);
      }
      group.add(node.clone());
      return group;
    }
    const mesh = assets.mesh(part.model);
    mesh.scale.setScalar(part.scale || 1);
    mesh.position.set(...(part.offset || [0, 0, 0]));
    if (layerOf(partId) === 'rug') { mesh.castShadow = false; mesh.position.y += 0.012; }
    group.add(mesh);
    return group;
  }
  // 숲에서 주운 것(found-model.js), 밭에서 거둔 것으로 만든 것(farm-model.js), 장터(market-model.js), 농원(care-model.js), 조개섬(isle-model.js), 그늘숲(wood-model.js)의 것
  function codeShape(part) {
    const node = part.found ? buildFound(part.found) : part.wood ? buildWoodGood(part.wood) : part.isle ? buildIsleGood(part.isle) : part.care ? buildCareGood(part.care) : part.good ? buildGood(part.good) : buildMade(part.made);
    node.scale.setScalar(part.found ? 2.1 : part.scale || 1); // 주운 것은 집 칸에 맞게 키운다
    if (part.found) node.rotation.y = part.found === 'feather' ? Math.PI / 5 : 0;
    return node;
  }
  // 카메라 쪽이라 낮은 턱으로만 그리는 벽들
  function frontWalls() {
    const [sx, sz] = camSigns();
    return new Set([sz > 0 ? 'S' : 'N', sx > 0 ? 'E' : 'W']);
  }
  function placeObjectNode(node, obj) {
    const layer = layerOf(obj.part);
    if (layer === 'wall') {
      // 벽 안쪽 면에 붙여 방 안을 보게 건다
      const part = PARTS[obj.part];
      const [w, h] = LEVELS[store.state.house.level].room;
      const along = obj.i + part.span / 2;
      if (obj.wall === 'N') { node.position.set(along, part.hang, 0); node.rotation.y = 0; }
      else if (obj.wall === 'S') { node.position.set(along, part.hang, h); node.rotation.y = Math.PI; }
      else if (obj.wall === 'W') { node.position.set(0, part.hang, along); node.rotation.y = Math.PI / 2; }
      else { node.position.set(w, part.hang, along); node.rotation.y = -Math.PI / 2; }
      return;
    }
    const { fw, fh } = footprint(obj);
    let y = 0;
    if (layer === 'top' || PARTS[obj.part].sits) {
      // 받치는 가구의 윗면 높이에 올린다
      const under = store.state.spaces[place].objects[store.derived.occ[place].furniture.get(cellKey(obj.x, obj.y))];
      const base = under && PARTS[under.part];
      y = base?.surface ? base.surface * (base.scale || 1) : 0;
    }
    node.position.set(obj.x + fw / 2, y, obj.y + fh / 2);
    node.rotation.y = obj.rot * Math.PI / 2;
  }

  // ---- 카메라 ----
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  let place = 'yard';
  const BASE_SIZE = coarse ? 10.5 : 12.5; // 손가락으로 누르기 쉽게 터치 기기는 조금 더 가까이
  const cam = {
    quadrant: 0, azimuth: Math.PI / 4, target: yardCenter.clone(), focus: yardCenter.clone(), bottomInset: 0, topInset: 0,
    low: 0, high: 0, // 지금 그리고 있는 가림. bottomInset 과 topInset 으로 서서히 간다
    sizes: { yard: BASE_SIZE, main: 8 },
  };
  const targetAzimuth = () => Math.PI / 4 + cam.quadrant * Math.PI / 2;
  // 카메라가 초점의 어느 쪽에 있는지 (부호). 방의 앞쪽 벽을 고르는 데 쓴다
  const camSigns = () => {
    const a = targetAzimuth();
    return [Math.sign(Math.round(Math.sin(a) * 10)), Math.sign(Math.round(Math.cos(a) * 10))];
  };
  // 낚시할 때는 찌 가까이 당겨 본다. close 는 0(평소)에서 1(가까이)까지 서서히 바뀐다.
  // 사용자가 고른 확대(cam.sizes)는 바꾸지 않고, 그보다 멀 때만 가까이 당긴다
  const CLOSE_SIZE = 4.6;
  let close = 0, closeGoal = 0;
  let elevation = ELEVATION; // 지금 카메라가 내려다보는 각도
  const closeAt = new THREE.Vector3();
  let shake = 0; // 찌가 잠길 때 화면이 살짝 흔들리는 정도
  let sized = { w: 0, h: 0 };
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    // 크기가 그대로면 화면을 새로 만들지 않는다. 같은 크기를 다시 정해도 그림판을 통째로 새로 만들어 멈칫한다(확대와 낚시에서 화면마다, 단추가 나타날 때마다 그랬다. 2026-12-26)
    if (Math.abs(sized.w - w) > 0.01 || Math.abs(sized.h - h) > 0.01) { renderer.setSize(w, h, false); sized = { w, h }; }
    const aspect = w / h;
    const k = place === 'yard' ? close * close * (3 - 2 * close) : 0;
    const base = cam.sizes[place] + (Math.min(cam.sizes[place], CLOSE_SIZE) - cam.sizes[place]) * k;
    const size = aspect < 1 ? base / Math.max(aspect, 0.45) * 0.62 : base;
    // 가려진 높이의 절반만큼 초점을 옮긴다. 아래쪽 쟁반은 늘 셈한다. 위쪽 버튼은 방 안에서와
    // 낚시로 가까이 볼 때 셈한다 (방은 화면에 다 들어와야 하는데, 좁은 화면에서는 뒤쪽 벽이 버튼에 가려졌다)
    const topK = place === 'main' ? 1 : k;
    const lift = ((cam.low - cam.high * topK) / h) * size;
    camera.left = -size * aspect; camera.right = size * aspect; camera.top = size - lift; camera.bottom = -size - lift;
    camera.updateProjectionMatrix();
  }
  // 캔버스가 놓인 자리. 화면마다 여러 번 묻는데(이름표) 물을 때마다 배치를 다시 셈하게 하므로 크기나 자리가 바뀔 때만 새로 잰다
  let spot = null; const moved = () => { spot = null; };
  new ResizeObserver(() => { moved(); resize(); }).observe(canvas);
  for (const type of ['resize', 'scroll', 'orientationchange']) window.addEventListener(type, moved, { capture: true, passive: true });

  // ---- 숲길에서 캐릭터 뒤를 따라가는 원근 카메라 (2026-12-01 사용자 결정) ----
  // 숲길에 들어서면 main.js 가 켜고, 자리(goal)를 매 화면 알려 준다. 켜져 있는 동안 화면·누르기·화면 좌표는 이 카메라로 한다
  const chaseCam = new THREE.PerspectiveCamera(58, 1, 0.1, 60); // 안개(38칸) 너머는 보이지 않으므로 60칸 밖은 그리지 않는다
  const chase = { on: false, dist: 4.8, pos: new THREE.Vector3(), look: new THREE.Vector3(), goalPos: new THREE.Vector3(), goalLook: new THREE.Vector3(), shadowAt: null };
  const roam = { x: yardCenter.x, z: yardCenter.z, wide: 1 }; // 내려다보는 카메라에서 그림자가 놓인 가운데(화면의 가운데를 따라간다)
  const active = () => (chase.on && place === 'yard' ? chaseCam : camera);
  const renderFrustum=new THREE.Frustum(),renderProjection=new THREE.Matrix4();
  const decorationGroups=[groundBlooms,...Object.values(commons.meshes)];
  function resizeChase() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    chaseCam.aspect = w / h;
    // 아래 막대에 가리는 만큼 화면을 올려 캐릭터가 가운데쯤 보이게 한다
    chaseCam.setViewOffset(w, h, 0, (cam.low - cam.high) * 0.5, w, h);
    chaseCam.updateProjectionMatrix();
  }
  new ResizeObserver(resizeChase).observe(canvas);
  // 해 그림자를 그리는 범위. 숲길에서는 캐릭터 둘레로 옮긴다(마당 둘레만 그리면 숲길에 그림자가 없다)
  function shadowAround(x, z, r) {
    sun.target.position.set(x, 0, z);
    // 그림자 그림의 한 칸 단위로만 옮긴다. 그러지 않으면 옮길 때마다 멈춰 있는 그림자의 가장자리가 떨린다
    const cell = 2 * r / sun.shadow.mapSize.x;
    for (const axis of SUN_AXES) { const at = sun.target.position.dot(axis); sun.target.position.addScaledVector(axis, Math.round(at / cell) * cell - at); }
    sun.position.copy(sun.target.position).add(SUN_FROM);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: Math.min(1, 1 + reach - r) }); // 넓히면 해 쪽 끝의 땅이 앞 면에 잘리므로 그만큼 당긴다
    sun.shadow.camera.updateProjectionMatrix();
    forceShadow();
  }
  // 가려진 높이가 바뀌면 화면을 카메라가 따라가는 빠르기로 옮긴다. 한 번에 옮기면 「따기」 단추가 나타나고 사라질 때마다 화면이 튄다
  // (2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요"). 처음 열 때와 곳을 옮길 때는 바로 옮긴다(now)
  let settling = 0; // 곳을 옮긴 뒤 이만큼(초)은 바로 옮긴다. 단추 줄은 옮긴 다음에야 사라져 높이가 한두 화면 늦게 온다
  const settleInset = () => { settling = 0.4; easeInset(0, true); };
  function easeInset(dt, now = false) {
    if (settling > 0) { settling -= dt; now = true; }
    const low = cam.bottomInset - cam.low, high = cam.topInset - cam.high; if (!low && !high) return;
    const k = now || Math.max(Math.abs(low), Math.abs(high)) < 0.3 ? 1 : Math.min(1, dt * 6);
    cam.low += low * k; cam.high += high * k; if (k === 1) { cam.low = cam.bottomInset; cam.high = cam.topInset; }
    resize(); resizeChase();
  }
  function updateCamera(dt) {
    easeInset(dt);
    if (close !== closeGoal) {
      const step = calm ? 1 : Math.min(1, dt * 2.6);
      close += Math.max(-step, Math.min(step, closeGoal - close));
      resize();
    }
    const goal = targetAzimuth();
    let diff = goal - cam.azimuth;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    cam.azimuth += diff * (calm ? 1 : Math.min(1, dt * 10));
    cam.target.lerp(cam.focus, Math.min(1, dt * 6));
    // 가까이 당기는 정도(close)를 따라 각도도 서서히 내려간다
    const k = place === 'yard' ? close * close * (3 - 2 * close) : 0;
    elevation = ELEVATION + (FISHING_ELEVATION - ELEVATION) * k;
    const dir = new THREE.Vector3(Math.sin(cam.azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(cam.azimuth) * Math.cos(elevation));
    camera.position.copy(cam.target).addScaledVector(dir, CAMERA_DISTANCE);
    camera.lookAt(cam.target);
    if (shake > 0) {
      shake = Math.max(0, shake - dt * 0.5);
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.z += (Math.random() - 0.5) * shake;
    }
    if (chase.on) {
      chase.pos.lerp(chase.goalPos, calm ? 1 : Math.min(1, dt * 4));
      chase.look.lerp(chase.goalLook, calm ? 1 : Math.min(1, dt * 6));
      chaseCam.position.copy(chase.pos);
      chaseCam.lookAt(chase.look);
    }
  }

  // ---- 가려지면 안 되는 점 (낚시 중의 찌) ----
  // 그 점에서 카메라 쪽으로 곧게 선을 그어 나뭇잎에 걸리면, 그 나무의 잎을 비친다.
  // 2026-11-23 사용자 확인(휴대폰 화면): 찌가 앞쪽 나무에 살짝 가렸다. 전에는 캐릭터가 가릴 때만 비쳤다
  let watch = [], clearedFrom = 0, clearing = false; // clearing: 낚시하는 동안. 앞을 가린 나무를 비치는 데 그치지 않고 거의 비운다
  const watchRay = new THREE.Raycaster();
  const toCamera = new THREE.Vector3();
  const watchPoint = new THREE.Vector3();
  function covers(tr) {
    if (!watch.length) return false;
    camera.getWorldDirection(toCamera).negate();
    for (const p of watch) {
      if (Math.hypot(p.x - tr.x, p.z - tr.z) > 16) continue; // 멀리 있는 나무는 볼 것도 없다
      watchRay.set(watchPoint.set(p.x, p.y, p.z), toCamera);
      if (watchRay.intersectObjects([tr.crown, tr.top], false).length) return true;
    }
    return false;
  }
  function trunkCovers(tr) {
    camera.getWorldDirection(toCamera).negate();
    return watch.some((p) => {
      if (Math.hypot(p.x - tr.x, p.z - tr.z) > 8) return false;
      watchRay.set(watchPoint.set(p.x, p.y, p.z), toCamera);
      return watchRay.intersectObject(tr.trunk, false).length > 0;
    });
  }

  // ---- 상태에서 장면 다시 만들기 ----
  const nodes = new Map(); // 지금 보이는 곳의 가구
  let pickables = [];
  let hiddenObject = null;
  let dirty = false;

  // 저녁과 밤에는 스탠드가 스스로 빛나 보인다(그림의 밝은 갓이 밝고 어두운 대는 어둡다). 재료는 다시 그릴 때 버린다
  const shades = [];
  function lightShade(node) {
    node.traverse((o) => {
      if (!o.isMesh || !o.material?.color) return;
      const m = temp(o.material.clone()); m.userData.unlit = o.material.color.clone(); o.material = m; shades.push(m);
    });
  }
  function paintShades() { const g = light.glow; for (const m of shades) { const c = m.userData.unlit; m.color.setRGB(c.r * (1 + 1.5 * g), c.g * (1 + 0.95 * g), c.b * (1 + 0.25 * g)); } }
  function rebuild() {
    shades.length = 0;
    dirty = false;
    forceShadow();
    const group = place === 'yard' ? yardObjects : roomObjects;
    emptyGroup(yardObjects); emptyGroup(roomObjects);emptyGroup(roomLightArt);
    nodes.clear();
    pickables = [];
    specials = [];
    if (place === 'yard') { buildHouse(); specials = [houseGroup, trail.shelterHouse]; } // 내 집과 숲길 끝의 쉼터 집
    else { buildRoom(); specials = roomShell.children.filter((o) => o.userData.special); }
    const front = frontWalls();
    for (const obj of Object.values(store.state.spaces[place].objects)) {
      if (obj.id === hiddenObject || obj.on === hiddenObject) continue; // 들고 있는 가구와 그 위의 소품
      if (layerOf(obj.part) === 'wall' && front.has(obj.wall)) continue; // 낮춘 벽에 건 것은 그리지 않는다
      const node = makeObject(obj.part, obj.look);
      node.userData.ref = { type: 'object', id: obj.id };
      placeObjectNode(node,obj);
      group.add(node);
      if(place==='main'&&(obj.part==='lamp'||obj.part==='table_lamp'))lightShade(node);
      if(place==='main'&&(obj.part==='lamp'||obj.part==='table_lamp')&&roomLightArt.children.length<8){
        const [w,h]=LEVELS[store.state.house.level].room,x=node.position.x,z=node.position.z;
        const radius=Math.min(obj.part==='lamp'?.93:.39,x,w-x,z,h-z);
        if(radius>.08){const pool=glowPool(THREE,radius,0xffc77d,lampPoolOpacity(light.glow));pool.position.set(x,node.position.y+.018,z);temp(pool.geometry);temp(pool.material);roomLightArt.add(pool);}
      }
      nodes.set(obj.id, node);
      pickables.push(node);
    }
    // 새로 만든 것들의 자리를 바로 계산해 둔다. 다음 화면을 그리기 전에도 누른 곳을 판정할 수 있어야 한다
    paintShades();
    scene.updateMatrixWorld();
  }

  // ---- 미리보기와 강조 ----
  function showGhosts(items) {
    if (dirty) rebuild();
    emptyGroup(ghostGroup);
    for (const item of items) {
      const mat = ghostMats[item.tone || (item.valid ? 'ok' : 'bad')];
      if (item.type === 'object') {
        const node = makeObject(item.part, item.look);
        node.traverse((o) => {
          if (!o.isMesh) return;
          if (o.material?.userData.temp) o.material.dispose(); // 한 번만 쓰려고 만든 재질만 버린다(나눠 쓰는 것에는 표시가 없다)
          if (o.userData.pickOnly) { o.visible = false; return; } // 화환의 누름 판정 원판은 미리 보기에 그리지 않는다
          o.material = mat; o.castShadow = false; o.receiveShadow = false;
        });
        placeObjectNode(node, item);
        ghostGroup.add(node);
        // 차지하는 칸도 바닥에 표시한다
        const cells = ['furniture', 'rug'].includes(layerOf(item.part)) && !node.position.y ? footprint(item).cells : [];
        for (const [x, y] of cells) {
          const tile = new THREE.Mesh(boxGeo, mat);
          tile.scale.set(0.94, 0.04, 0.94);
          tile.position.set(x + 0.5, 0.04, y + 0.5);
          ghostGroup.add(tile);
        }
      } else if (item.type === 'highlight') {
        const node = nodes.get(item.ref.id);
        if (!node) continue;
        const bounds = new THREE.Box3().setFromObject(node);
        const size = bounds.getSize(new THREE.Vector3()).addScalar(0.1);
        size.y = Math.max(size.y, 0.14);
        const m = new THREE.Mesh(boxGeo, mat);
        m.scale.copy(size);
        bounds.getCenter(m.position);
        ghostGroup.add(m);
      }
    }
  }

  // ---- 놓기·치우기·돌리기의 연출 (docs/GAME_PRINCIPLES.md 1-4, 1-5, 1-7) ----
  // place: 살짝 위에서 떨어져 내려앉으며 납작해졌다 돌아오고 먼지가 인다. 푹신한 가구는 더 납작해진다.
  // rotate: 돌린 쪽으로 조금 지나쳤다 돌아온다. 벽걸이는 못에 건 것처럼 흔들리다 멎는다. 러그는 펼쳐진다.
  // bump: 앉을 때 방석이 눌린다. 모두 그리는 모습만 바꾸고 자리(상태)는 그대로다
  const SOFT = new Set(['bed', 'double_bed', 'couch', 'armchair']);
  const pops = new Map();
  function pop(ref, { kind = 'place', amount = 0 } = {}) { if (!calm) pops.set(ref.id, { t: 0, kind, amount, base: null }); }
  // 치운 가구: 지우기 전 모습을 복사해 살짝 부풀었다 오므라들며 사라지게 한다. 대략의 크기(칸 수)를 돌려준다
  const vanishing = [];
  const counts = { vanished: 0, nopes: 0 }; // 자동 시험이 읽는다
  function vanish(id) {
    const node = nodes.get(id);
    if (!node) return 1;
    const box = new THREE.Box3().setFromObject(node);
    const size = box.getSize(new THREE.Vector3());
    const area = Math.max(1, Math.round(size.x * size.z));
    if (calm) return area;
    const copy = node.clone(true);
    copy.userData = {};
    counts.vanished++;
    (place === 'yard' ? outside : inside).add(copy);
    vanishing.push({ node: copy, t: 0 });
    const mid = box.getCenter(new THREE.Vector3());
    fx.puff(mid.x, box.min.y, mid.z, { count: Math.min(12, 5 + area), spread: 0.3 + Math.sqrt(area) * 0.2, rx: size.x * 0.5, rz: size.z * 0.5, parent: place === 'yard' ? outside : inside });
    return area;
  }
  // 놓을 수 없는 자리: 미리보기가 고개를 젓듯 좌우로 흔들린다 (실패의 이유는 알림이 말한다)
  let nopeT = 9;
  // 집을 키우거나 겉모습을 바꿨을 때. 키우기는 드문 큰일이라 크게(늘어났다 내려앉기, 먼지 고리, 반짝임), 색 바꾸기는 작게
  let houseBump = null;
  function celebrate(kind) {
    if (calm) return;
    if (place === 'yard') {
      const big = kind === 'level';
      houseBump = { t: 0, amount: big ? 0.12 : 0.035 };
      const { w, d, h } = LEVELS[store.state.house.level].house;
      const hx = houseGroup.position.x, hz = houseGroup.position.z;
      if (big) {
        fx.puff(hx, 0, hz, { count: 28, spread: 1.4, size: 0.95, life: 0.8, rx: w * 0.5, rz: d * 0.5, parent: outside });
        fx.sparkle(hx, h + 1.2, hz, { count: 16, radius: w * 0.6, size: 0.8, parent: outside });
      } else fx.sparkle(hx, h + 0.8, hz, { count: 5, radius: w * 0.4, size: 0.6, parent: outside });
    } else {
      const [w, h] = LEVELS[store.state.house.level].room;
      fx.sparkle(w / 2, 0.6, h / 2, { count: kind === 'level' ? 14 : 6, radius: Math.min(w, h) * 0.45, parent: inside });
    }
  }
  let clock = 0;
  // 연출 하나를 한 화면만큼 움직인다. 끝났으면 true
  function finishPop(node, p, obj) {
    const t = p.t, b = p.base;
    if (p.kind === 'rotate') {
      // 돌린 만큼(90도) 뒤에서 출발해 조금 지나쳤다 돌아온다
      node.rotation.y = b.rotY + wobble(-Math.PI / 2, t, 0.12, 0.05);
      squash(node, 1 + wobble(-0.05, t, 0.1, 0.1));
      return t > 0.4;
    }
    if (p.kind === 'bump') {
      squash(node, 1 + wobble(-p.amount, t, 0.09, 0.1));
      return t > 0.45;
    }
    if (p.layer === 'wall') {
      // 못에 건 액자처럼 흔들리다 멎는다
      node.rotation.z = b.rotZ + wobble(0.1, t, 0.22, 0.35);
      return t > 1.2;
    }
    if (p.layer === 'rug') {
      // 접혀 있던 것이 펼쳐지듯 넓어졌다 자리를 잡는다
      const k = 1 + wobble(-0.14, t, 0.1, 0.1);
      node.scale.set(k, 1, k);
      return t > 0.45;
    }
    // 떨어져 내려앉기: 0.09초 동안 가속하며 떨어지고(떨어지는 동안 세로로 늘어남), 닿는 순간 납작해졌다 돌아온다
    const DROP = 0.09;
    const height = p.layer === 'top' ? 0.16 : 0.24;
    if (t < DROP) {
      const k = t / DROP;
      node.position.y = b.y + height * (1 - k * k);
      squash(node, 1 + 0.08 * k);
      return false;
    }
    if (!p.landed) {
      p.landed = true;
      if (p.layer === 'furniture') {
        // 가구 가장자리에서 먼지가 밖으로 퍼진다. 큰 가구일수록 많이, 넓게
        const box = new THREE.Box3().setFromObject(node);
        const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
        fx.puff(mid.x, b.y, mid.z, { count: Math.min(14, 6 + p.area * 2), spread: 0.3 + Math.sqrt(p.area) * 0.22, size: 0.4, rx: size.x * 0.5, rz: size.z * 0.5, parent: place === 'yard' ? outside : inside });
      }
    }
    node.position.y = b.y;
    // 푹신한 가구는 많이, 단단한 가구는 조금, 작은 소품은 그 사이로 납작해진다
    const amount = p.soft ? 0.16 : p.layer === 'top' ? 0.12 : 0.08;
    squash(node, 1 + wobble(-amount, t - DROP, 0.09, 0.09));
    return t - DROP > 0.45;
  }

  // 걷기 모드에서 누른 자리 표시
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.05;
  scene.add(marker);
  let markerLife = 0;

  // ---- 화면 좌표 → 세계 ----
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function setRay(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), active());
  }
  function groundPoint(clientX, clientY) {
    setRay(clientX, clientY);
    const hit = raycaster.ray.intersectPlane(ground, new THREE.Vector3());
    return hit ? { x: hit.x, z: hit.z } : null;
  }
  function pick(clientX, clientY) {
    if (dirty) rebuild();
    setRay(clientX, clientY);
    for (const hit of raycaster.intersectObjects(pickables, true)) {
      let o = hit.object;
      while (o && !o.userData.ref) o = o.parent;
      if (o) return o.userData.ref;
    }
    return null;
  }
  // 윗면이 있는 가구를 눌렀으면 그 윗면에서 가리키는 곳. 아니면 null. 바닥으로 셈하면 탁자 뒤의 칸이 된다.
  function topPoint(clientX, clientY) {
    const objects = store.state.spaces[place].objects, hit = objects[pick(clientX, clientY)?.id], base = hit && (hit.on ? objects[hit.on] : hit), part = base && PARTS[base.part];
    if (!part?.surface) return null;
    const { origin, direction } = raycaster.ray, t = (part.surface * (part.scale || 1) - origin.y) / direction.y, x = origin.x + direction.x * t, z = origin.z + direction.z * t, { fw, fh } = footprint(base);
    const into = (v, from, n) => Math.min(from + n - 0.01, Math.max(from + 0.01, v)); // 앞면이나 다리를 눌러도 그 가구의 가까운 칸이다
    return { x: into(x, base.x, fw), z: into(z, base.y, fh) };
  }
  // 방에서 포인터가 가리키는 벽과 벽 칸. 보이는(뒤쪽) 두 벽만 가리킬 수 있다
  function wallPoint(clientX, clientY, span) {
    if (place === 'yard') return null;
    setRay(clientX, clientY);
    const { origin, direction } = raycaster.ray;
    const [w, h] = LEVELS[store.state.house.level].room;
    const front = frontWalls();
    let best = null;
    for (const wall of ['N', 'S', 'W', 'E']) {
      if (front.has(wall)) continue;
      const alongX = wall === 'N' || wall === 'S';
      const plane = wall === 'N' || wall === 'W' ? 0 : alongX ? h : w;
      const t = alongX ? (plane - origin.z) / direction.z : (plane - origin.x) / direction.x;
      if (!(t > 0) || (best && t >= best.t)) continue;
      const y = origin.y + direction.y * t;
      const along = alongX ? origin.x + direction.x * t : origin.z + direction.z * t;
      const len = alongX ? w : h;
      if (y < 0.4 || y > WALL_HEIGHT || along < 0 || along > len) continue;
      best = { t, wall, i: Math.max(0, Math.min(len - span, Math.round(along - span / 2))) };
    }
    return best && { wall: best.wall, i: best.i };
  }
  // 걷는 중에 누른 것. 내 집이나 쉼터 집(마당), 현관 깔개(방)와 가구 가운데 카메라에 더 가까운 쪽을 돌려준다.
  // 드나드는 곳이면 { special: 'door' | 'shelter' | 'mat' }, 가구면 { ref, point } (point 는 가구에서 눌린 지점)
  function pickFront(clientX, clientY) {
    if (dirty) rebuild();
    setRay(clientX, clientY);
    const special = raycaster.intersectObjects(place==='yard'?[...specials,...lifeTargets.filter(o=>o.visible)]:specials, true)[0];
    let object = null;
    for (const hit of raycaster.intersectObjects(pickables, true)) {
      let o = hit.object;
      while (o && !o.userData.ref) o = o.parent;
      if (o) { object = { ref: o.userData.ref, point: { x: hit.point.x, z: hit.point.z }, distance: hit.distance }; break; }
    }
    if (special && (!object || special.distance <= object.distance)) {
      let o = special.object;
      while (o && !o.userData.special) o = o.parent;
      return { special: o?.userData.special || (place === 'yard' ? 'door' : 'mat') };
    }
    return object;
  }

  // ---- 살아 있는 세계 (2026-12-04 사용자 결정, 정돈 둘째 묶음) ----
  // 바람(그래픽 장치에서 흔드는 숲길 나무와 숲 풀의 시각), 숲과 숲길에 가끔 떨어지는 잎, 밤의 반딧불이, 가끔 날아가는 새,
  // 시간대 빛(5초마다 다시 셈). 모두 장식이라 입자는 장식 몫(fx decor)으로 뿜는다. 움직임 줄이기를 켜면 흔들림·잎·반딧불이·새가 없다
  const livingCount = { leaves: 0, fireflies: 0 };
  let lastWho = null;
  // 화면 위쪽과 오른쪽이 세계에서 어느 방향인지 (걷기 입력과 떨어지는 잎의 자리에 쓴다)
  function basis() {
    if (chase.on && place === 'yard') {
      const fx = chase.look.x - chase.pos.x, fz = chase.look.z - chase.pos.z, len = Math.hypot(fx, fz) || 1;
      return { forward: { x: fx / len, z: fz / len }, right: { x: -fz / len, z: fx / len } };
    }
    const a = targetAzimuth();
    return { forward: { x: -Math.sin(a), z: -Math.cos(a) }, right: { x: Math.cos(a), z: -Math.sin(a) }, tilt: elevation };
  }
  // 빗줄기가 덮을 상자: 화면에 보이는 땅(내려다보는 카메라는 보이는 범위를 땅에 비춘 것, 숲길의 따라가는 카메라는 주민 앞쪽)에 여유를 둔다.
  // 높이 RAIN_TOP 에서 떨어지는 줄은 화면에서 위쪽으로 올라가 보이므로 아래쪽 깊이를 그만큼 늘린다
  // 겨울에는 같은 상자에 빗줄기 대신 눈송이를 그린다(src/snow-art.js)
  const fall = (dt, at, on, frame) => { const snowy = on && season === 'winter'; rain.update(dt, at, on && !snowy, frame); snow.update(dt, at, snowy, frame); };
  function rainStep(dt, who) {
    const raining = weather === 'rain' && !calm && place === 'yard' && !!who;
    if (!raining) { fall(dt, null, false, null); return; }
    if (chase.on) { const b = basis(); fall(dt, who, true, { right: b.right, forward: b.forward, half: 12, front: 24, back: chase.dist + 2 }); return; }
    // 초점이 땅보다 높으면(낚시로 가까이 볼 때) 화면 가운데의 땅은 그만큼 앞쪽이다
    const a = cam.azimuth, s = Math.sin(elevation), ahead = Math.max(0, cam.target.y) / Math.tan(elevation);
    fall(dt, cam.target, true, {
      right: { x: Math.cos(a), z: -Math.sin(a) }, forward: { x: -Math.sin(a), z: -Math.cos(a) },
      half: camera.right + 2, front: camera.top / s + ahead + 2, back: -camera.bottom / s + RAIN_TOP / Math.tan(elevation) + 2,
    });
  }
  let leafWait = 3 + Math.random() * 3, flyWait = 0;
  function living(dt, who) {
    lightWait -= dt;
    if (lightWait <= 0) { lightWait = 5; applyDaylight(); }
    if (who) lastWho = who;
    // 비: 밖에 있을 때만 화면에 보이는 땅 위에 빗줄기를 그린다. 움직임 줄이기를 켜면 빗줄기 없이 빛만 흐려진다(applyDaylight)
    rainStep(dt, who);
    if (calm) return;
    windUniforms.uWindTime.value = clock;
    const outdoors = place === 'yard' && who;
    birds.update(dt, who, !!outdoors && weather !== 'rain'); // 비가 오면 새는 날지 않는다
    if (!outdoors) return;
    // 숲과 숲길에서 가끔 한 잎(여름은 4~7초에 한 잎, 봄은 꽃잎, 가을은 낙엽이 더 자주, 겨울에는 없다. src/season.js seasonFall).
    // 캐릭터가 바라보는 앞쪽 나무 높이에서 떨어진다
    const falling = seasonFall(season);
    if (falling && (chase.on || inForest(who))) {
      leafWait -= dt;
      if (leafWait <= 0) {
        leafWait = falling.wait + Math.random() * falling.spread;
        const b = basis(), ahead = 3 + Math.random() * 3, side = (Math.random() - 0.5) * 4;
        const x = who.x + b.forward.x * ahead + b.right.x * side, z = who.z + b.forward.z * ahead + b.right.z * side;
        if (fx.emit(PRESETS.windLeaf(x, 3.2 + Math.random() * 1.2, z, falling.tones[Math.floor(Math.random() * falling.tones.length)]), outside, { decor: true })) livingCount.leaves++;
      }
    }
    // 밤: 캐릭터 둘레 6칸 안에 반딧불이. 겨울에는 없다(초당 2마리쯤, 반딧불이 몫만큼)
    if (light.fireflies > 0.05 && weather !== 'rain' && season !== 'winter') {
      flyWait -= dt;
      if (flyWait <= 0) {
        flyWait = 0.5 / light.fireflies;
        const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 4.5;
        if (fx.emit(PRESETS.firefly(who.x + Math.cos(a) * r, 0.4 + Math.random() * 1.2, who.z + Math.sin(a) * r), outside, { decor: true })) livingCount.fireflies++;
      }
    }
  }

  // ---- 테마 ----
  // 테마(밝게/어둡게)의 빛을 바탕으로 기억하고, 그 위에 한국 시각의 시간대 빛을 덧입힌다(src/daylight.js, 정돈 둘째 묶음).
  // 해의 방향은 바꾸지 않는다(빛깔과 세기만). 그래서 그림자를 새로 그릴 일이 없다(GPT 재검토 PR #62: 해 방향을 바꾸면 forceShadow)
  const themeBase = { sun: new THREE.Color(), sunPower: 2.4, skyPower: 1.2, skyTop: '#bfe3ee', skyBottom: '#e6f3dc' };
  let mood = null; // 한 해를 돌아보는 동안의 풍경 { hour, weather, season }(year-play.js). null 이면 지금의 때를 따른다
  const hourOf = () => mood?.hour ?? hourOverride(window.location.search) ?? kstHours(new Date());
  let light = daylight(hourOf()), skyBottomNow = '#e6f3dc', lightWait = 0;
  // 날씨(src/weather.js). 시간대 빛과 함께 5초마다 다시 본다. 비가 오면 낮의 빛이 조금 흐려지고 하늘이 잿빛을 띤다(weather.js rainLight, rainSky).
  // 새벽·저녁·밤에는 더 어둡히지 않는다("밤에도 어두워 안 보이지 않게 밝기는 둔다")
  let weather = weatherNow(window.location.search);
  // 계절(src/season.js). 날짜가 넘어가 계절이 바뀌면 빛을 다시 셈할 때(5초마다) 풍경을 다시 칠한다
  let season = seasonNow(window.location.search);
  const seasonWatchers = [];
  const groundBase = { grass: 0x8fc46f, lawn: 0xa9d684 }; // 테마가 정한 땅의 빛깔(여름). applyTheme 이 읽어 둔다
  function applySeason() {
    const dim = dimGround(groundBase.grass); // 어두운 테마의 마당 땅은 계절의 빛깔을 낮춰 넣는다
    grassMat.color.setRGB(...seasonGround(groundBase.grass, season, dim));
    lawnMat.color.setRGB(...seasonGround(groundBase.lawn, season, dim));
    skyLight.groundColor.setHex(season === 'winter' ? 0xd3dbe2 : 0x9fb58a); // 눈 덮인 땅은 빛을 위로 되비춘다. 풀빛을 그대로 두면 겨울에 얼굴이 푸르죽죽하고 어둡다
    marker.material.color.setHex(seasonMark('tap', 0xffffff, season)); // 누른 자리의 흰 고리는 눈 위에서 보이지 않는다
    for (const t of trees) {
      // 한 그루의 두 덩이가 같은 빛깔 무리에 들게(꽃나무는 통째로 분홍) 그루의 번호로 고른다
      t.crown.material.color.setHex(seasonColor('leaf', LEAF_BASE[t.index % 3], season, t.index));
      t.top.material.color.setHex(seasonColor('leaf', LEAF_BASE[(t.index + 1) % 3], season, t.index));
      t.color = t.crown.material.color.getHex(); // 스칠 때 떨어지는 잎의 빛깔
    }
    const bloom = groundBlooms.userData.bloomMaterial;
    if (bloom) paintSeason(bloom, 'flower', 0xf0d5f2, season);
    forest.setSeason(season); trail.setSeason(season); commons.setSeason(season);
    for (const fn of seasonWatchers) fn(season);
  }
  const glowColor = new THREE.Color(0xffc66a), roomGlow = new THREE.Color(0xffd9a0), nightGlass = new THREE.Color(0x24365c);
  function applyTheme() {
    groundBase.grass = hexOf(cssVar('--scene-grass') || '#8fc46f');
    groundBase.lawn = hexOf(cssVar('--scene-lawn') || '#a9d684');
    applySeason();
    gridMat.color.set(cssVar('--scene-grid') || '#1d4035');
    themeBase.sun.set(cssVar('--scene-sun') || '#fff1d6');
    themeBase.sunPower = Number(cssVar('--scene-sun-power')) || 2.4;
    themeBase.skyPower = Number(cssVar('--scene-sky-power')) || 1.2;
    themeBase.skyTop = cssVar('--sky-top') || '#bfe3ee';
    themeBase.skyBottom = cssVar('--sky-bottom') || '#e6f3dc';
    applyDaylight();
  }
  const hexOf = (css) => new THREE.Color(css).getHex(THREE.SRGBColorSpace);
  const cssHex = (n) => '#' + n.toString(16).padStart(6, '0');
  function applyDaylight() {
    light = daylight(hourOf());
    weather = mood?.weather ?? weatherNow(window.location.search);
    const nowSeason = mood?.season ?? seasonNow(window.location.search);
    if (nowSeason !== season) { season = nowSeason; applySeason(); }
    const wet = rainLight(light, weather);
    sun.color.copy(themeBase.sun).multiply(new THREE.Color(light.sunTint));
    sun.intensity = themeBase.sunPower * light.sunK * wet.sunK;
    skyLight.color.set(wet.skyTint);
    skyLight.intensity = themeBase.skyPower * light.skyK;
    // 저녁과 밤의 방에는 불을 켠 빛을 더한다. 밖에서는 창이 밝은데 들어가면 캄캄했다(2026-12-27). 광원은 늘리지 않는다
    const lit = place === 'yard' ? 0 : light.glow;
    if (lit) { skyLight.color.lerp(roomGlow, 0.55 * lit); skyLight.intensity *= 1 + 0.7 * lit; sun.color.lerp(roomGlow, 0.7 * lit); sun.intensity *= 1 + 0.25 * lit; }
    // 화면 뒤 하늘(CSS 그라데이션). 테마의 하늘과 시간대의 하늘을 섞는다. 비가 오면 잿빛으로 물을 뺀다
    const top = cssHex(rainSky(mixHex(hexOf(themeBase.skyTop), light.skyTop, light.skyMix), weather));
    skyBottomNow = cssHex(rainSky(mixHex(hexOf(themeBase.skyBottom), light.skyBottom, light.skyMix), weather));
    document.documentElement.style.setProperty('--sky-top-now', top);
    document.documentElement.style.setProperty('--sky-bottom-now', skyBottomNow);
    scene.fog.color.set(skyBottomNow);
    // 저녁과 밤에는 내 집 창에 불이 켜진다
    glassMat.emissive.copy(glowColor);
    glassMat.emissiveIntensity=place==='yard'?0.9*light.glow:0; // 방 안에서 본 밤의 창은 어둡다
    glassMat.color.setHex(0x9fd3e8).lerp(nightGlass, 0.8 * lit);
    for(const pool of roomLightArt.children)pool.material.opacity=lampPoolOpacity(light.glow);
    paintShades(); // 방에 있는 동안 날이 밝거나 저물어도 스탠드가 따라간다
  }
  applyTheme();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---- 목록에 쓸 가구 그림 (src/thumbs.js) ----
  const thumbnails = (ids) => createThumbs({ ids, makeObject: (id) => makeObject(id, undefined, true) });

  function roomFocus() {
    const [w, h] = LEVELS[store.state.house.level].room;
    cam.sizes.main = Math.max(w, h) * 0.8 + 3.4; // 방 전체와 뒤쪽 벽이 한 화면에 들어오게
    cam.focus.set(w / 2, 1.1, h / 2);
  }

  store.subscribe((cmd) => {
    dirty = true;
    if (place !== 'yard' && (cmd.type === 'setLevel' || cmd.type === 'replace')) { roomFocus(); resize(); }
  });
  rebuild();
  resize();

  return {
    scene, camera, renderer, rebuild, showGhosts, pop, vanish, celebrate, groundPoint, wallPoint, topPoint, pick, pickFront, thumbnails,
    outside, // 마당 장면. 마을에 온 친구의 캐릭터를 여기에 넣는다(src/village-friends.js)
    fx, // 공통 연출 (src/fx.js). 캐릭터와 낚시도 쓴다
    forest, // 숲의 발견 연출과 숲 쪽 단서 (src/forest-view.js)
    commons, // 광장과 초원 (src/commons-view.js)
    trail, // 숲길 (src/trail-view.js. 자동 시험이 계절의 빛깔을 읽는다)
    get season() { return season; },
    // 풍경의 때와 날씨와 계절을 잠깐 바꾼다. 생물과 기록은 지금의 때를 그대로 따른다. null 이면 되돌린다
    setMood(next) { mood = next; applyDaylight(); },
    get mood() { return mood; },
    // 계절이 바뀔 때(와 지금 한 번) 부른다. 화면 밖에서 만든 것(연못가 fishing-view.js)이 빛깔을 맞춘다
    onSeason(fn) { seasonWatchers.push(fn); fn(season); },
    // 자동 시험이 읽는다: 마당의 땅과 나무 잎의 지금 빛깔, 눈이 오는지
    get seasonTones() { return { grass: grassMat.color.getHex(), lawn: lawnMat.color.getHex(), leaves: trees.map((t) => t.crown.material.color.getHex()), mark: marker.material.color.getHex() }; },
    get snow() { return { on: snow.on, count: snow.count, frame: snow.frame, size: snow.size }; },
    setLifeTargets(targets){lifeTargets=targets;},
    addLifeTargets(targets){lifeTargets=[...lifeTargets,...targets];}, // 밭 칸(farming-view.js)
    setQuality(next){
      quality=qualityOf(next);
      rain.setQuality(quality);snow.setQuality(quality);
      renderer.setPixelRatio(pixelRatio(window.devicePixelRatio,quality));
      const size=shadowSize(quality);
      if(sun.shadow.mapSize.x!==size){
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.shadow.mapPass?.dispose();sun.shadow.mapPass=null;
        sun.shadow.mapSize.setScalar(size);forceShadow();
      }
    },
    // FPS와 달리 그리기 명령과 삼각형 수는 기기 속도와 독립적으로 비교할 수 있다.
    get renderBudget(){
      const info=renderer.info.render;
      return {quality,shadowSize:sun.shadow.mapSize.x,pixelRatio:renderer.getPixelRatio(),
        calls:info.calls,triangles:info.triangles,treeTriangles:trees.reduce((n,t)=>n+triangles(t.crown.geometry)+triangles(t.top.geometry),0),
        visibleTreeTriangles:place==='yard'?trees.reduce((n,t)=>n+[t.crown,t.top].reduce((sum,m)=>sum+(renderFrustum.intersectsObject(m)?triangles(m.geometry):0),0),0):0,
        highTrees:trees.filter(t=>t.detail==='high').length,mediumTrees:trees.filter(t=>t.detail==='medium').length,lowTrees:trees.filter(t=>t.detail==='low').length,trees:trees.length};
    },
    get shadowCenter() { return { x: sun.target.position.x, z: sun.target.position.z }; }, // 그림자가 놓인 가운데(자동 시험이 읽는다)
    nope() { nopeT = 0; counts.nopes++; },
    // 앉을 때 방석이 눌린다
    bump(id, amount = 0.06) { pop({ id }, { kind: 'bump', amount }); },
    // 연출 상태 (자동 시험이 읽는다)
    get beach() { return beach.waves; }, // 바닷가 파도 (자동 시험이 읽는다)
    get trees() { return trees.map((t) => ({ x: t.x, z: t.z, see: t.see })); }, // 나무 잎이 비치는 정도 (자동 시험이 읽는다)
    // 살아 있는 세계의 상태 (자동 시험이 읽는다)
    get living() {
      return { ...livingCount, smoke: trail.smoke, decor: fx.decor, birds: birds.state, wind: windUniforms.uWindTime.value, weather, rain: rain.count, rainFrame: rain.frame, sunPower: sun.intensity,
        light: { name: light.name, glow: light.glow, fireflies: light.fireflies, sunK: light.sunK, skyBottom: skyBottomNow, sun: sun.color.getHexString(), window: glassMat.emissiveIntensity } };
    },
    launchBird: () => birds.launch(lastWho), // 확인용: 지금 새를 날린다
    get feel() {
      return { ...counts, ...shadow.counts, pops: [...pops.entries()].map(([id, p]) => ({ id, kind: p.kind, landed: !!p.landed })), vanishing: vanishing.length, nope: nopeT < 0.4, houseBump: !!houseBump, particles: fx.count, rustling: trees.filter((t) => t.rustle < 0.5).length, door: doorAngle };
    },
    outside, // 마당 장면. 연못(fishing-view.js)이 여기에 붙는다
    trackShadow, // 움직이며 그림자를 드리우는 것을 알린다(캐릭터, 낚싯대 등). 그것이 움직이는 화면에만 그림자를 다시 그린다
    clearGhosts: () => emptyGroup(ghostGroup),
    get ghostCount() { return ghostGroup.children.length; }, // 미리 보기로 떠 있는 것의 수(자동 시험이 읽는다)
    // 세계 좌표가 화면의 어디인지 (자동 확인 스크립트가 쓴다)
    screenRight(){const d=new THREE.Vector3().setFromMatrixColumn(active().matrixWorld,0);return {x:d.x,z:d.z};},
    screenPoint(x, z, y = 0) {
      const v = new THREE.Vector3(x, y, z).project(active());
      const rect = this.screen;
      return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
    },
    get screen() { return spot ||= canvas.getBoundingClientRect(); }, // 3D 화면이 놓인 자리와 크기
    get place() { return place; },
    get viewSize() { return cam.sizes[place]; },
    // 마당과 방 사이를 오간다
    setPlace(next) {
      place = next;
      forceShadow();
      outside.visible = place === 'yard';
      inside.visible = place !== 'yard';
      hiddenObject = null;
      close = closeGoal = 0;
      emptyGroup(ghostGroup);
      if (place !== 'yard') { roomFocus(); cam.target.copy(cam.focus); }
      applyDaylight();
      rebuild();
      settleInset(); resize();
    },
    setFocus(x, z) { if (place === 'yard') { if (closeGoal) cam.focus.copy(closeAt); else cam.focus.set(x, 0, z); } },
    // 낚시하는 곳을 가까이 본다. null 이면 평소대로
    // 땅이 아니라 1.5 높이를 겨눈다. 찌부터 캐릭터 머리 위의 느낌표까지가 화면 가운데에 오게 한다
    // 가려지면 안 되는 점들 ({x, y, z} 배열). 빈 배열이면 캐릭터만 본다
    setWatch(points, clear = false) { watch = points || []; clearing = clear; },
    setCloseUp(point) { closeGoal = point ? 1 : 0; if (point) closeAt.set(point.x, point.y??1.5, point.z); },
    get closeAmount() { return close; },
    // 화면을 살짝 흔든다 (움직임 줄이기를 켠 사람에게는 흔들지 않는다)
    shake(amount) { if (!calm) shake = Math.max(shake, amount); },
    snapFocus(x, z) { if (place === 'yard') { cam.focus.set(x, 0, z); cam.target.copy(cam.focus); settleInset(); } },
    rotateCamera(step) { cam.quadrant = (cam.quadrant + step + 4) % 4; rebuild(); },
    zoomBy(factor) {
      if (chase.on && place === 'yard') { chase.dist = THREE.MathUtils.clamp(chase.dist * factor, 2.8, 12); return; } // 숲길에서는 따라가는 거리
      cam.sizes[place] = THREE.MathUtils.clamp(cam.sizes[place] * factor, 4.5, 24); resize();
    },
    // 숲길의 뒤따르는 카메라를 켜고 끈다. 켜면 안개를 당기고 그림자를 캐릭터 둘레로 옮긴다
    setChase(on) {
      if (chase.on === on) return;
      chase.on = on;
      scene.fog.color.set(skyBottomNow);
      scene.fog.near = on ? 11 : 1e4;
      scene.fog.far = on ? 38 : 2e4;
      chase.shadowAt = null;
      if (!on) { shadowAround(yardCenter.x, yardCenter.z, reach); Object.assign(roam, { x: yardCenter.x, z: yardCenter.z, wide: 1 }); }
    },
    // 뒤따르는 카메라가 갈 자리와 바라볼 곳. snap 이면 서서히 가지 않고 바로 간다
    chaseTo(pos, look, snap = false) {
      chase.goalPos.set(pos.x, pos.y, pos.z);
      chase.goalLook.set(look.x, look.y, look.z);
      if (snap) { chase.pos.copy(chase.goalPos); chase.look.copy(chase.goalLook); chaseCam.position.copy(chase.pos); chaseCam.lookAt(chase.look); }
    },
    get chasing() { return chase.on && place === 'yard'; },
    get activeCamera() { return active(); }, // 지금 화면을 그리는 카메라 (자동 시험이 읽는다)
    get chaseDistance() { return chase.dist; },
    trailTrees: trail.treeCount,
    // 화면 위쪽과 오른쪽이 세계에서 어느 방향인지 (걷기 입력에 쓴다)
    basis,
    setGrid(on) {
      gridOn = on;
      yardGrid.visible = on;
      for (const o of roomShell.children) if (o.userData.grid) o.visible = on;
    },
    setHidden(id) { if (hiddenObject !== id) { hiddenObject = id; rebuild(); } },
    setBottomInset(px) { if (Math.abs(px - cam.bottomInset) > 1) { const first = !cam.bottomInset; cam.bottomInset = px; if (first) easeInset(0, true); } },
    setTopInset(px) { if (Math.abs(px - cam.topInset) > 1) { const first = !cam.topInset; cam.topInset = px; if (first) easeInset(0, true); } },
    showMarker(x, z) { marker.position.x = x; marker.position.z = z; markerLife = 1; },
    update(dt, who) {
      if (dirty) rebuild();
      updateCamera(dt);
      const renderCamera=active();renderCamera.updateMatrixWorld();
      renderFrustum.setFromProjectionMatrix(renderProjection.multiplyMatrices(renderCamera.projectionMatrix,renderCamera.matrixWorldInverse));
      // 마당에서 문 가까이 가면 문이 열린다. 용수철처럼 조금 지나쳤다 멎는다
      if (place === 'yard' && doorHinge) {
        const rect = houseRect(store.state.house.level);
        const near = Math.hypot(who.x - HOUSE_CENTER_X, who.z - (rect.z0 + rect.d)) < 2.2;
        const goal = near ? -1.5 : 0;
        if (calm) doorAngle += (goal - doorAngle) * Math.min(1, dt * 9);
        else {
          // 느린 기기에서도 같게 움직이도록 1/120초씩 나누어 계산한다
          for (let left = dt; left > 1e-6; left -= 1 / 120) {
            const h = Math.min(left, 1 / 120);
            doorSpeed += ((goal - doorAngle) * 130 - doorSpeed * 15) * h; doorAngle += doorSpeed * h;
          }
        }
        doorHinge.rotation.y = doorAngle;
      }
      if (place === 'yard') {
        // 카메라가 있는 쪽 (땅 위의 방향)
        const camX = Math.sin(cam.azimuth), camZ = Math.cos(cam.azimuth);
        // 카메라를 돌리면 비울 나무를 새로 고른다. 그대로 두면 뒤로 간 나무가 유령처럼 남는다
        if (Math.abs(cam.azimuth - clearedFrom) > 0.02) { clearedFrom = cam.azimuth; for (const tr of trees) tr.cleared = false; }
        for (const tr of trees) {
          // 가까운 나무·찌 주변은 기존 둥근 모델. 품질 변경 시 이전 품질의 거리 여유는 물려받지 않는다.
          const d=Math.hypot(who.x-tr.x,who.z-tr.z);
          const previous=tr.detailQuality===quality?tr.detail:'low';
          const px=quality==='light'?0:visibleTreeRadius(renderFrustum,renderCamera,tr.bound,canvas.clientHeight,previous);
          const detail=treeDetail(d,previous,quality,px,watch.some(p=>Math.hypot(p.x-tr.x,p.z-tr.z)<6));
          tr.detailQuality=quality;
          tr.detail=detail;if(tr.crown.geometry!==leafLevels[detail]){tr.crown.geometry=tr.top.geometry=leafLevels[detail];forceShadow();}
          // 가까이(4.4) 지나가면 흔들린다. 2026-11-22부터 나무 곁까지 걸어갈 수 있다
          const near = Math.hypot(who.x - tr.x, who.z - tr.z) < 4.4;
          // 캐릭터가 나무 뒤(카메라 반대쪽)에 서서 잎에 가리면 그 나무의 잎을 비쳐 보이게 한다.
          // 찌는 따로 본다(covers: 찌에서 카메라 쪽으로 그은 선이 잎에 걸리는지)
          const dx = tr.x - who.x, dz = tr.z - who.z;
          const along = dx * camX + dz * camZ, side = Math.abs(dx * camZ - dz * camX);
          // 카메라가 낮을수록 같은 나무가 더 먼 땅까지 가린다 (36도에서 4.6칸)
          const reach = 4.6 * Math.tan(ELEVATION) / Math.tan(elevation);
          let hidden = (along > -0.8 && along < reach * tr.size && side < 1.8 * tr.size) || covers(tr);
          if (chase.on) {
            // 숲길의 뒤따르는 카메라: 카메라와 캐릭터 사이(땅 위에서 본 선)에 선 나무를 비친다
            const vx = who.x - chase.pos.x, vz = who.z - chase.pos.z, len2 = vx * vx + vz * vz || 1;
            const k = Math.max(0, Math.min(1, ((tr.x - chase.pos.x) * vx + (tr.z - chase.pos.z) * vz) / len2));
            hidden = k > 0.02 && k < 0.98 && Math.hypot(tr.x - chase.pos.x - vx * k, tr.z - chase.pos.z - vz * k) < 1.9 * tr.size;
          }
          // 낚시하는 동안에는 앞을 가린 나무를 줄기까지 거의 비워 찌와 물고기 그림자가 또렷하게 보인다.
          // 한 번 비운 나무는 그 낚시가 끝날 때까지 그대로 둔다(끌어올리는 동안 나무가 나타났다 사라지지 않게)
          tr.cleared = clearing && (tr.cleared || hidden || trunkCovers(tr)); hidden ||= tr.cleared;
          tr.see += ((hidden ? (clearing ? FISHING_SEE : 0.35) : 1) - tr.see) * (calm ? 1 : Math.min(1, dt * 8));
          tr.crown.material.opacity = tr.top.material.opacity = tr.see;
          tr.trunk.material = tr.cleared ? trunkGhost : trunkMat;
          tr.crown.material.depthWrite = tr.top.material.depthWrite = tr.see > 0.99;
          if (near && !tr.near && !calm) { tr.rustle = 0; fx.leaf(tr.x, 3.2, tr.z, tr.color, { count: 3, parent: outside }); }
          tr.near = near;
          tr.rustle += dt;
          const idle = calm ? 0 : windAt(clock, tr.x, tr.z) * 0.03; // 마을 전체가 같은 바람(src/wind.js)
          const shake = calm ? 0 : wobble(0.12, tr.rustle, 0.16, 0.35);
          const lag = calm ? 0 : wobble(0.18, Math.max(0, tr.rustle - 0.06), 0.16, 0.4); // 위쪽 잎은 늦게, 크게
          tr.crown.rotation.set(tr.crownRot.x + idle + shake, tr.crownRot.y, tr.crownRot.z + shake * 0.6);
          tr.top.rotation.set(tr.topRot.x + idle * 1.4 + lag, tr.topRot.y, tr.topRot.z + lag * 0.6);
        }
      }
      clock += dt;
      for (const [id, p] of pops) {
        p.t += dt;
        const node = nodes.get(id);
        if (!node) { if (p.t > 1) pops.delete(id); continue; } // 다시 그리기 전이면 기다린다
        const obj = store.state.spaces[place].objects[id];
        // 연출 중에 되돌리면 새로 그린 물건이 다른 높이에 있다. 앞의 높이를 덮어쓰면 파이가 공중에 뜬 채 남았다(2026-12-27 독립 검토)
        if (p.node !== node) {
          p.node = node; p.base = { y: node.position.y, rotY: node.rotation.y, rotZ: node.rotation.z };
          p.layer = obj ? layerIn(obj) : 'furniture';
          p.soft = obj && SOFT.has(obj.part);
          p.area = obj && p.layer !== 'wall' ? footprint(obj).cells.length || 1 : 1; // 벽걸이에는 바닥 칸이 없다
        }
        if (finishPop(node, p, obj)) { node.position.y = p.base.y; node.rotation.y = p.base.rotY; node.rotation.z = p.base.rotZ; node.scale.setScalar(1); pops.delete(id); }
      }
      for (let i = vanishing.length - 1; i >= 0; i--) {
        const v = vanishing[i];
        v.t += dt;
        const k = v.t / 0.2;
        if (k >= 1) { v.node.removeFromParent(); vanishing.splice(i, 1); continue; }
        // 0.05초 동안 살짝 부풀었다가 빠르게 오므라든다
        const s = k < 0.25 ? 1 + 0.08 * (k / 0.25) : 1.08 * (1 - ((k - 0.25) / 0.75) ** 2);
        v.node.scale.setScalar(Math.max(0.001, s));
      }
      if (nopeT < 0.4) {
        nopeT += dt;
        const a = targetAzimuth(); // 화면 오른쪽 방향으로 흔든다
        const b = { right: { x: Math.cos(a), z: -Math.sin(a) } };
        const off = calm ? 0 : wobble(0.08, nopeT, 0.06, 0.1);
        ghostGroup.position.set(b.right.x * off, 0, b.right.z * off);
      } else ghostGroup.position.set(0, 0, 0);
      if (houseBump) {
        houseBump.t += dt;
        // 위로 늘어났다가 내려앉으며 잦아든다
        squash(houseGroup, 1 + wobble(houseBump.amount, houseBump.t, 0.14, 0.2));
        if (houseBump.t > 0.9) { houseBump = null; houseGroup.scale.set(1, 1, 1); }
      }
      fx.update(dt, active());
      beach.update(dt);
      forest.update(dt, who);
      trail.update(dt, place === 'yard' ? who : null);
      commons.update(dt, place === 'yard' ? who : null,
        chase.on ? null : { x: Math.sin(cam.azimuth), z: Math.cos(cam.azimuth), reach: Math.tan(ELEVATION) / Math.tan(elevation) },quality,forceShadow);
      living(dt, who);
      // 숲길에서는 그림자를 캐릭터 둘레로 옮긴다. 4칸 넘게 움직였을 때만 옮겨 그림자가 떨리지 않게 한다
      if (chase.on && who) {
        const cx = Math.round(who.x / 4) * 4, cz = Math.round(who.z / 4) * 4;
        if (!chase.shadowAt || chase.shadowAt.x !== cx || chase.shadowAt.z !== cz) { chase.shadowAt = { x: cx, z: cz }; shadowAround(cx, cz, 18); }
      }
      // 내려다보는 카메라에서는 그림자의 범위가 화면의 가운데를 따라간다(4칸 넘게 움직였을 때만 옮긴다. 낚시의 가까이 보기처럼 화면이 주인공에게서 떨어질 때가 있다). 전에는 마당 가운데에서 20칸 안이면 마당에 두었는데,
      // 숲과 숲 어귀에서 안쪽 나무에 그림자가 없고 그림자가 곧게 잘렸으며, 문턱을 넘을 때 한꺼번에 나타났다(2026-12-26)
      // 집 안에서도 방의 가운데로 옮긴다. 옮기지 않으면 먼 곳에서 단추로 들어왔을 때 방에 그림자가 없다(독립 검토)
      if (place !== 'yard') chase.shadowAt = null;
      if (!chase.on || place !== 'yard') {
        const cx = Math.round(cam.focus.x / 4) * 4, cz = Math.round(cam.focus.z / 4) * 4;
        const wide = place === 'yard' ? Math.max(1, Math.ceil((cam.sizes.yard / BASE_SIZE - 0.05) * 4) / 4) : 1; // 두 손가락으로 벌려 넓게 보면 범위도 넓힌다. 조금 벌린 것(5%)은 그대로 둔다
        if (roam.x !== cx || roam.z !== cz || roam.wide !== wide) { Object.assign(roam, { x: cx, z: cz, wide }); shadowAround(cx, cz, reach * wide); }
      }
      if (markerLife > 0) {
        markerLife = Math.max(0, markerLife - dt * 1.6);
        marker.material.opacity = markerLife * 0.9;
        marker.scale.setScalar(1.5 - markerLife * 0.5);
      }
      // 그림자를 이번 화면에 다시 그릴지 정한다. 움직임을 재려면 먼저 자리를 셈해 둔다(render 도 다시 셈하지만 값은 같다)
      scene.updateMatrixWorld();
      if (place === 'yard') beach.clip(renderFrustum);
      if(place==='yard')for(const g of decorationGroups)g.userData.updateVisibleDecoration?.(renderFrustum);
      shadow.frame(dt, pops.size > 0 || vanishing.length > 0 || !!houseBump || forest.busy);
      renderer.render(scene, active());
    },
  };
}
