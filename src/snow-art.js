// 눈 (2026-12-23, 14단계 계절). 겨울에 비가 올 토막이면 빗줄기 대신 눈송이를 그린다(src/season.js snowing).
// 빗줄기(src/rain-art.js)와 같은 상자 안에서 천천히 흔들리며 떨어지는 점들을 한 번의 그리기로 그린다. 여기는 그리기만 한다.
// 움직임 줄이기를 켜면 그리지 않는다(화면 쪽에서 snowing 을 거짓으로 준다).
import * as THREE from './three.js';
import { RAIN_TOP, rainCount, RAIN_MAX } from './rain-art.js';

const mod = (a, m) => ((a % m) + m) % m;
// 동그란 눈송이 무늬: 가운데는 희고 가장자리에 옅은 푸른 테를 둔다(눈 덮인 땅 위에서도 눈송이가 보이게)
function flakeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), fill = g.createRadialGradient(16, 16, 0, 16, 16, 15);
  fill.addColorStop(0, 'rgba(255,255,255,1)'); fill.addColorStop(0.5, 'rgba(255,255,255,.95)'); fill.addColorStop(0.74, 'rgba(132,154,188,.6)'); fill.addColorStop(1, 'rgba(132,154,188,0)');
  g.fillStyle = fill; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 눈송이의 처음 자리를 정하는 난수. Math.random 을 쓰지 않는다(눈이 오지 않는 때에도 만들어지므로, 난수를 고정해 견주는 화면에서 다른 것의 자리가 밀린다)
function seeded(seed = 20261223) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
export const SNOW_SIZE = 6; // 눈송이의 지름(CSS 픽셀). three.js 가 화면의 픽셀 비율을 곱하므로 여기서 다시 곱하지 않는다

export function createSnow(parent, { quality = 'standard', random = seeded() } = {}) {
  const max = RAIN_MAX;
  const position = new Float32Array(max * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  // 화면에서 늘 같은 크기의 점(멀리 내려다보는 화면과 숲길의 가까운 화면에서 같게 보인다)
  const material = new THREE.PointsMaterial({ color: 0xffffff, size: SNOW_SIZE, sizeAttenuation: false, map: flakeTexture(), transparent: true, opacity: 0.92, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // 점들이 화면을 따라 움직여 경계 상자를 다시 셈하지 않는다
  points.visible = false;
  points.name = 'snow';
  parent.add(points);
  // 눈송이의 자리는 세계의 좌표로 간직하고(빗줄기와 같다), 화면에는 좌우로 조금 흔들린 자리를 그린다
  const flakes = Array.from({ length: max }, () => ({ x: random() * 1000, z: random() * 1000, y: random() * RAIN_TOP, speed: 1.3 + random() * 1.1, sway: 0.25 + random() * 0.3, phase: random() * 6.28 }));
  let level = quality, count = 0, on = false, last = null, clock = 0;
  geometry.setDrawRange(0, 0);
  return {
    // at, frame 은 rain-art.js 의 update 와 같다. snowing: 눈을 그리는가
    update(dt, at, snowing, frame) {
      on = !!(snowing && at && frame);
      points.visible = on;
      if (!on) { last = null; return; }
      const step = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
      clock += step;
      const r = frame.right, f = frame.forward, width = frame.half * 2, depth = frame.front + frame.back;
      const want = rainCount(level, width * depth);
      if (want !== count) { count = want; geometry.setDrawRange(0, count); }
      for (let i = 0; i < count; i++) {
        const d = flakes[i];
        d.y -= d.speed * step;
        let u = (d.x - at.x) * r.x + (d.z - at.z) * r.z, v = (d.x - at.x) * f.x + (d.z - at.z) * f.z;
        if (d.y < 0) { d.y = RAIN_TOP; u = (random() - 0.5) * width; v = -frame.back + random() * depth; }
        else if (u < -frame.half || u > frame.half || v < -frame.back || v > frame.front) { u = -frame.half + mod(u + frame.half, width); v = -frame.back + mod(v + frame.back, depth); }
        else u = NaN; // 상자 안에 있으면 세계의 자리를 그대로 둔다
        if (u === u) { d.x = at.x + r.x * u + f.x * v; d.z = at.z + r.z * u + f.z * v; }
        const o = i * 3, s = Math.sin(clock * 1.1 + d.phase) * d.sway;
        position[o] = d.x + r.x * s; position[o + 1] = d.y; position[o + 2] = d.z + r.z * s;
      }
      geometry.attributes.position.needsUpdate = true;
      last = { at: { x: at.x, z: at.z }, right: { ...r }, forward: { ...f }, half: frame.half, front: frame.front, back: frame.back };
    },
    setQuality(next) { level = next; },
    get on() { return on; },
    get size() { return material.size; },
    get count() { return on ? count : 0; },
    get frame() { return last; },
    object: points,
  };
}
