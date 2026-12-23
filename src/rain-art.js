// 빗줄기 (2026-12-23, 14단계 날씨). 화면에 보이는 땅을 덮는 상자 안에서 떨어지는 짧은 선들을 한 번의 그리기로 그린다.
// 비가 오는지는 src/weather.js 가 정한다. 여기는 그리기만 한다. 움직임 줄이기를 켜면 그리지 않는다(화면 쪽에서 raining 을 거짓으로 준다).
// 상자는 화면의 방향에 맞춘다(frame). 처음에는 주민 둘레의 고정된 상자였는데, 카메라가 45도로 돌아 있어 화면의 모서리와
// 멀리 볼 때의 가장자리에는 비가 오지 않았다(독립 검토 2026-12-23).
import * as THREE from './three.js';
import { WIND } from './wind.js';

// 빗줄기가 생기는 높이(칸)
export const RAIN_TOP = 8;
// 빗줄기의 수: 상자의 넓이(칸²)에 비례하되 80~300줄, 가벼운 품질에서는 그 절반. 세로 화면은 170줄쯤, 가로 화면은 300줄이 된다
// (넓이와 상관없이 150줄이면 가로 화면에서 성기게 보였다)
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
  // u, v 는 화면의 오른쪽·위쪽 방향으로 잰 땅 위의 자리다. 세계에 붙어 있어 주민이 걸어도 비가 따라 미끄러지지 않고,
  // 상자를 벗어난 줄은 반대쪽으로 넘어온다. 처음 자리는 넓게 흩어 두면 첫 화면에서 상자 안에 고르게 들어온다
  const drops = Array.from({ length: max }, () => ({ u: random() * 1000, v: random() * 1000, y: random() * RAIN_TOP, speed: 11 + random() * 5, len: 0.45 + random() * 0.35 }));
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
      const cu = at.x * r.x + at.z * r.z, cv = at.x * f.x + at.z * f.z, near = cv - frame.back;
      const su = slant.x * r.x + slant.z * r.z, sv = slant.x * f.x + slant.z * f.z;
      for (let i = 0; i < count; i++) {
        const d = drops[i];
        d.y -= d.speed * step;
        if (d.y < 0) { d.y = RAIN_TOP; d.u = cu + (random() - 0.5) * width; d.v = near + random() * depth; }
        d.u = cu - frame.half + mod(d.u + su * d.speed * step - (cu - frame.half), width);
        d.v = near + mod(d.v + sv * d.speed * step - near, depth);
        const x = r.x * d.u + f.x * d.v, z = r.z * d.u + f.z * d.v, o = i * 6;
        position[o] = x; position[o + 1] = d.y; position[o + 2] = z;
        position[o + 3] = x - slant.x * d.len; position[o + 4] = d.y + d.len; position[o + 5] = z - slant.z * d.len;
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
