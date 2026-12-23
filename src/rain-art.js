// 빗줄기 (2026-12-23, 14단계 날씨). 화면에 보이는 땅을 덮는 상자 안에서 떨어지는 짧은 선들을 한 번의 그리기로 그린다.
// 비가 오는지는 src/weather.js 가 정한다. 여기는 그리기만 한다. 움직임 줄이기를 켜면 그리지 않는다(화면 쪽에서 raining 을 거짓으로 준다).
// 상자는 화면의 방향에 맞춘다(frame). 처음에는 주민 둘레의 고정된 상자였는데, 카메라가 45도로 돌아 있어 화면의 모서리와
// 멀리 볼 때의 가장자리에는 비가 오지 않았다(독립 검토 2026-12-23).
import * as THREE from './three.js';
import { WIND } from './wind.js';

// 빗줄기가 생기는 높이(칸)
export const RAIN_TOP = 8;
// 빗줄기의 수: 상자의 넓이(칸²)에 비례하되 80~300줄, 가벼운 품질에서는 그 절반. 세로 화면은 190~210줄쯤, 가로 화면은 상한인 300줄이 된다
// (넓이와 상관없이 150줄이면 가로 화면에서 성기게 보였다. 가로 화면은 상한 때문에 세로보다 조금 성기다)
export const RAIN_MAX = 300;
export function rainCount(quality, area) {
  const full = Math.min(RAIN_MAX, Math.max(80, Math.round((Number.isFinite(area) ? area : 0) * 0.2)));
  return quality === 'light' ? Math.round(full / 2) : full;
}
const mod = (a, m) => ((a % m) + m) % m;

export function createRain(parent, { quality = 'standard', random = Math.random } = {}) {
  const max = RAIN_MAX;
  const position = new Float32Array(max * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.LineBasicMaterial({ color: 0xdbe7f2, transparent: true, opacity: 0.5, depthWrite: false });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false; // 점들이 화면을 따라 움직여 경계 상자를 다시 셈하지 않는다
  lines.visible = false;
  lines.name = 'rain';
  parent.add(lines);
  // 바람 쪽으로 조금 기운다
  const slant = { x: WIND.dir.x * 0.18, z: WIND.dir.z * 0.18 };
  // 줄의 자리는 세계의 좌표(x, z)로 간직한다. 그래서 주민이 걷거나 카메라가 돌아도 비가 따라 미끄러지지 않는다.
  // 화면마다 상자의 가운데에서 잰 화면 방향의 자리(u, v)로 바꿔, 상자를 벗어난 줄만 반대쪽으로 넘긴다(독립 재검토 2026-12-23:
  // 화면 방향의 자리로 간직하면 카메라가 돌 때, 특히 굽은 숲길에서 줄이 옆으로 미끄러졌다).
  // 처음 자리는 넓게 흩어 두면 첫 화면에서 상자 안에 고르게 들어온다
  const drops = Array.from({ length: max }, () => ({ x: random() * 1000, z: random() * 1000, y: random() * RAIN_TOP, speed: 11 + random() * 5, len: 0.45 + random() * 0.35 }));
  let level = quality, count = 0, on = false, last = null;
  geometry.setDrawRange(0, 0);
  return {
    // at: 상자의 가운데(화면이 바라보는 땅의 자리). raining: 비를 그리는가.
    // frame: { right, forward: 화면 오른쪽·위쪽이 세계에서 어느 방향인지(길이 1), half: 좌우 반폭, front: 위쪽 깊이, back: 아래쪽 깊이 }
    update(dt, at, raining, frame) {
      on = !!(raining && at && frame);
      lines.visible = on;
      if (!on) { last = null; return; }
      const step = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0;
      const r = frame.right, f = frame.forward, width = frame.half * 2, depth = frame.front + frame.back;
      const want = rainCount(level, width * depth);
      if (want !== count) { count = want; geometry.setDrawRange(0, count * 2); }
      for (let i = 0; i < count; i++) {
        const d = drops[i];
        d.y -= d.speed * step; d.x += slant.x * d.speed * step; d.z += slant.z * d.speed * step;
        // 가운데에서 잰 화면 방향의 자리. 바닥에 닿은 줄은 상자 안 아무 데서나 다시 시작한다
        let u = (d.x - at.x) * r.x + (d.z - at.z) * r.z, v = (d.x - at.x) * f.x + (d.z - at.z) * f.z;
        if (d.y < 0) { d.y = RAIN_TOP; u = (random() - 0.5) * width; v = -frame.back + random() * depth; }
        else if (u < -frame.half || u > frame.half || v < -frame.back || v > frame.front) { u = -frame.half + mod(u + frame.half, width); v = -frame.back + mod(v + frame.back, depth); }
        else u = NaN; // 상자 안에 있으면 세계의 자리를 그대로 둔다(되돌리는 셈의 오차도 쌓이지 않는다)
        if (u === u) { d.x = at.x + r.x * u + f.x * v; d.z = at.z + r.z * u + f.z * v; }
        const o = i * 6;
        position[o] = d.x; position[o + 1] = d.y; position[o + 2] = d.z;
        position[o + 3] = d.x - slant.x * d.len; position[o + 4] = d.y + d.len; position[o + 5] = d.z - slant.z * d.len;
      }
      geometry.attributes.position.needsUpdate = true;
      last = { at: { x: at.x, z: at.z }, right: { ...r }, forward: { ...f }, half: frame.half, front: frame.front, back: frame.back };
    },
    setQuality(next) { level = next; }, // 다음 화면부터 줄 수가 바뀐다
    get on() { return on; },
    get count() { return on ? count : 0; },
    get frame() { return last; }, // 지금 비가 오는 상자(자동 시험이 화면을 덮는지 본다)
    object: lines,
  };
}
