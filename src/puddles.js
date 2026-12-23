// 비 올 때 길에 고이는 물웅덩이 (14단계 날씨, 2026-12-23). 젖은 정도는 weather.js 의 wetNow, 자리는 forest.js 의 puddleSpots().
// 비가 오면 숲의 흙길과 쉼터로 가는 숲길에 웅덩이가 차오르고, 빗방울이 떨어진 자리에 둥근 물결이 번진다.
// 비가 그치면 물결은 멈추고 웅덩이는 40분쯤에 걸쳐 마른다. 웅덩이를 밟고 지나가면 발밑에 물결이 인다.
// 웅덩이 전체가 그리기 한 번, 물결 전체가 그리기 한 번이다(InstancedMesh). 그림자를 드리우지 않는다. 누를 수 없고 걷기를 막지 않는다.
// 소리를 내지 않는다. 기록하지 않고 저장하지 않는다. 움직임 줄이기를 켜면 물결이 없다
import * as THREE from './three.js';
import { wetNow, weatherNow } from './weather.js';
import { seasonNow, snowing } from './season.js';
import { puddleSpots } from './forest.js';

export const PUDDLE_FILL = 20, PUDDLE_DRY = 12; // 화면에서 차오르고 마르는 데 걸리는 시간(초). 실제로 마르는 40분은 wetNow 가 정한다
export const PUDDLE_OPACITY = 0.6;
export const PUDDLE_LONG = 1.25, PUDDLE_SHORT = 0.8; // 길쭉한 정도(반지름의 배율): 긴 쪽과 짧은 쪽
// 가장자리의 굴곡(각도마다 반지름의 배율, 0.82~1.18). 물결은 굴곡이 가장 깊은 곳보다 안쪽(INNER)에서만 번져 물 밖으로 나가지 않는다
export const puddleEdge = (a) => 1 + 0.11 * Math.sin(a * 3 + 0.6) + 0.07 * Math.sin(a * 5 + 2.1);
const INNER = 0.8, DROP_REACH = 0.42, STEP_REACH = 0.3;
const RIPPLE_LIFE = 0.9, SPLASH_LIFE = 0.55, SPLASH_GAP = 0.3;
const RIPPLES = 2; // 웅덩이마다 빗방울 물결 두 개와 발밑 물결 하나
const WATER = 0x7f9bb0, FOAM = 0xe9f2f7;
// 가장자리가 울퉁불퉁한 납작한 원(반지름 1). 모든 웅덩이가 이 모양을 돌리고 늘여서 쓴다
function puddleGeometry() {
  const geo = new THREE.CircleGeometry(1, 22), pos = geo.getAttribute('position');
  for (let i = 1; i < pos.count; i++) {
    const a = Math.atan2(pos.getY(i), pos.getX(i)), k = puddleEdge(a);
    pos.setXY(i, Math.cos(a) * k, Math.sin(a) * k);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  return geo;
}

export function createPuddles({ view, character, calm = false, random = Math.random, search = () => globalThis.location?.search || '', now = () => new Date() }) {
  const spots = puddleSpots(), n = spots.length;
  const flatMaterial = (color, opacity, roughness) => new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const water = new THREE.InstancedMesh(puddleGeometry(), flatMaterial(WATER, 0, 0.18), n);
  const ringGeo = new THREE.RingGeometry(0.78, 1, 20); ringGeo.rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringGeo, flatMaterial(0xffffff, 0.7, 0.4), n * (RIPPLES + 1));
  // 연못과 바다처럼 그림자를 받는다(나무 그늘 안의 웅덩이만 밝게 뜨지 않게). 드리우지는 않는다
  for (const m of [water, rings]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.visible = false; view.outside.add(m); }
  rings.renderOrder = 1; // 물결은 늘 물보다 나중에 그린다(둘 다 비치는 것이라 거리로 차례를 정하면 뒤바뀔 수 있다)
  // 웅덩이의 방향(길쭉한 쪽이 X 축)과 지금의 반지름 둘
  const turns = spots.map((s) => ({ cos: Math.cos(s.turn), sin: Math.sin(s.turn) }));
  const base = new THREE.Object3D(), tint = new THREE.Color(), waterTint = new THREE.Color(WATER), foamTint = new THREE.Color(FOAM);
  // 겨울에는 비 대신 눈이 온다(season.js): 웅덩이는 눈 녹은 물로 그대로 차지만 빗방울 물결은 없다
  const read = () => ({ wet: wetNow(search(), now()), raining: weatherNow(search(), now()) === 'rain' && !snowing(seasonNow(search(), now()), 'rain') });
  let want = read(), level = want.wet, whenWait = 0, splashes = 0, last = null;
  // 물결 하나: t 는 지난 시간(life 를 넘으면 쉬는 중), (x, z) 는 가운데, max 는 끝 반지름
  const ripples = spots.map(() => Array.from({ length: RIPPLES }, (_, k) => ({ t: RIPPLE_LIFE + (k + random()) * 0.5, x: 0, z: 0, max: 0.2 })));
  const splash = spots.map(() => ({ t: SPLASH_LIFE, x: 0, z: 0, max: 0.34, wait: 0 }));
  const size = () => 0.5 + 0.5 * level; // 차오르며 넓어진다
  // 웅덩이 안의 자리(길쭉한 쪽 lx, 짧은 쪽 lz)를 마당의 자리로
  const toWorld = (i, lx, lz) => [spots[i].x + lx * turns[i].cos + lz * turns[i].sin, spots[i].z - lx * turns[i].sin + lz * turns[i].cos];
  function drawWater() {
    water.visible = level > 0.01;
    water.material.opacity = PUDDLE_OPACITY * Math.min(1, level * 1.4);
    rings.material.opacity = 0.7 * Math.min(1, level * 1.4); // 덜 찬 웅덩이에서는 물결도 옅다
    if (!water.visible) return;
    spots.forEach((s, i) => {
      base.position.set(s.x, 0.016, s.z); base.rotation.set(0, s.turn, 0); base.scale.set(s.r * PUDDLE_LONG * size(), 1, s.r * PUDDLE_SHORT * size()); base.updateMatrix();
      water.setMatrixAt(i, base.matrix);
    });
    water.instanceMatrix.needsUpdate = true;
  }
  function drawRing(index, ring, life) {
    const k = ring.t / life, on = !calm && water.visible && k >= 0 && k < 1;
    base.position.set(ring.x, 0.022, ring.z); base.rotation.set(0, 0, 0); base.scale.setScalar(on ? ring.max * (0.25 + 0.75 * k) : 0); base.updateMatrix();
    rings.setMatrixAt(index, base.matrix);
    rings.setColorAt(index, tint.copy(foamTint).lerp(waterTint, on ? k : 1)); // 번지며 물빛에 가까워진다(끝에는 물과 거의 같은 빛이다)
    return on;
  }
  let active = 0;
  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    whenWait -= step;
    if (whenWait <= 0) { whenWait = 2; want = read(); }
    const target = Number.isFinite(want.wet) ? want.wet : 0;
    level = target > level ? Math.min(target, level + step / PUDDLE_FILL) : Math.max(target, level - step / PUDDLE_DRY);
    drawWater();
    // 웅덩이가 없으면 물결도 셈하지 않는다
    if (!water.visible) { rings.visible = false; active = 0; last = null; return; }
    const who = character.place === 'yard' ? character.pos : null;
    const moved = !!(who && last && Math.hypot(who.x - last.x, who.z - last.z) > 1e-4);
    last = who ? { x: who.x, z: who.z } : null;
    active = 0;
    spots.forEach((s, i) => {
      const reach = s.r * size(), long = reach * PUDDLE_LONG, short = reach * PUDDLE_SHORT;
      ripples[i].forEach((r, k) => {
        r.t += step;
        // 비가 오는 동안에만 빗방울이 떨어진다. 한 물결이 끝나면 조금 쉬었다가 웅덩이 안의 다른 자리에 떨어진다
        if (r.t > RIPPLE_LIFE + 0.25 && want.raining && level > 0.3 && !calm) {
          // 길쭉한 모양 안에 고르게 떨어지고, 가장자리까지 남은 만큼만 번진다
          const a = random() * Math.PI * 2, d = Math.sqrt(random()) * DROP_REACH;
          r.t = -random() * 0.6; [r.x, r.z] = toWorld(i, Math.cos(a) * d * long, Math.sin(a) * d * short); r.max = Math.min(reach * (0.3 + random() * 0.2), (INNER - d) * short);
        }
        if (drawRing(i * (RIPPLES + 1) + k, r, RIPPLE_LIFE)) active++;
      });
      const f = splash[i];
      f.t += step; f.wait -= step;
      // 웅덩이를 밟고 지나가면 발밑에 물결이 인다. 발이 물 안(길쭉한 모양의 굴곡 안쪽)에 있을 때만이고,
      // 물결은 발밑에서 웅덩이 가운데 쪽으로 조금 당겨 가장자리까지 남은 만큼만 번진다
      if (who && moved && !calm && level > 0.3 && f.wait <= 0) {
        const dx = who.x - s.x, dz = who.z - s.z, lx = dx * turns[i].cos - dz * turns[i].sin, lz = dx * turns[i].sin + dz * turns[i].cos;
        const n = Math.hypot(lx / long, lz / short);
        if (n < INNER) {
          const k = n > STEP_REACH ? STEP_REACH / n : 1;
          f.t = 0; f.wait = SPLASH_GAP; [f.x, f.z] = toWorld(i, lx * k, lz * k); f.max = (INNER - Math.min(n, STEP_REACH)) * short; splashes++;
        }
      }
      if (drawRing(i * (RIPPLES + 1) + RIPPLES, f, SPLASH_LIFE)) active++;
    });
    rings.visible = active > 0;
    rings.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  }
  update(0);
  return {
    update,
    // 자동 시험과 확인용
    get state() { return { level: +level.toFixed(3), target: want.wet, raining: want.raining, count: n, visible: water.visible, opacity: +water.material.opacity.toFixed(3), rings: active, ringsVisible: rings.visible, splashes, spots: spots.map((s) => ({ x: s.x, z: s.z, r: s.r, where: s.where })) }; },
    get meshes() { return { water, rings }; },
    setRandom(fn) { random = typeof fn === 'function' ? fn : Math.random; },
  };
}
