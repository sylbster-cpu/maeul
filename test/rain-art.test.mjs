// 빗줄기(src/rain-art.js)의 단위 시험 (2026-12-23, 14단계 날씨). 브라우저 없이 three.js 만 불러 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { createRain, rainCount, RAIN_TOP, RAIN_MAX } from '../src/rain-art.js';

const seeded = () => { let s = 12345; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const frame = (a, half = 9, front = 20, back = 30) => ({ right: { x: Math.cos(a), z: -Math.sin(a) }, forward: { x: -Math.sin(a), z: -Math.cos(a) }, half, front, back });
// 그려지는 줄의 아래 끝 자리들을 화면 방향의 자리(u, v)로 바꿔 돌려준다
const spots = (rain, at, f) => {
  const p = rain.object.geometry.attributes.position.array, n = rain.object.geometry.drawRange.count / 2, out = [];
  for (let i = 0; i < n; i++) {
    const x = p[i * 6] - at.x, y = p[i * 6 + 1], z = p[i * 6 + 2] - at.z;
    out.push({ u: x * f.right.x + z * f.right.z, v: x * f.forward.x + z * f.forward.z, y, top: p[i * 6 + 4] });
  }
  return out;
};

test('빗줄기: 비가 오지 않거나 자리가 없으면 그리지 않는다', () => {
  const group = new THREE.Group(), rain = createRain(group, { random: seeded() });
  assert.equal(group.children.length, 1); assert.equal(rain.object.visible, false); assert.equal(rain.count, 0); assert.equal(rain.frame, null);
  rain.update(0.016, { x: 0, z: 0 }, false, frame(0)); assert.equal(rain.object.visible, false);
  rain.update(0.016, null, true, frame(0)); assert.equal(rain.object.visible, false);
  rain.update(0.016, { x: 0, z: 0 }, true, null); assert.equal(rain.object.visible, false); assert.equal(rain.count, 0);
  rain.update(0.016, { x: 0, z: 0 }, true, frame(0)); assert.equal(rain.object.visible, true); assert.equal(rain.count, rainCount('standard', 18 * 50)); assert.equal(rain.count, 180);
  rain.update(0.016, { x: 0, z: 0 }, false, frame(0)); assert.equal(rain.object.visible, false); assert.equal(rain.frame, null);
});
test('빗줄기: 모든 줄이 상자 안에 고르게 있고, 카메라가 돌아 있어도 화면 방향의 상자를 채운다', () => {
  for (const a of [Math.PI / 4, 0, 3 * Math.PI / 4, -Math.PI / 4]) {
    const rain = createRain(new THREE.Group(), { random: seeded() }), at = { x: 31, z: -26 }, f = frame(a);
    for (let i = 0; i < 240; i++) rain.update(0.033, at, true, f);
    const list = spots(rain, at, f);
    assert.equal(list.length, 180);
    for (const s of list) {
      assert.ok(Number.isFinite(s.u) && Number.isFinite(s.v) && Number.isFinite(s.y));
      assert.ok(s.u >= -f.half - 1e-3 && s.u <= f.half + 1e-3, `u ${s.u}`);
      assert.ok(s.v >= -f.back - 1e-3 && s.v <= f.front + 1e-3, `v ${s.v}`);
      assert.ok(s.y >= 0 && s.y <= RAIN_TOP + 1e-6 && s.top > s.y, `y ${s.y}`);
    }
    // 상자를 가로 3, 세로 3으로 나눈 아홉 칸 모두에 줄이 있다(모서리가 비지 않는다)
    const cells = new Set(list.map((s) => Math.min(2, Math.floor((s.u + f.half) / (2 * f.half) * 3)) + ',' + Math.min(2, Math.floor((s.v + f.back) / (f.front + f.back) * 3))));
    assert.equal(cells.size, 9, `방향 ${a}`);
  }
});
test('빗줄기: 떨어지고, 주민이 걸어도 따라 미끄러지지 않으며, 품질과 잘못된 시간에도 멀쩡하다', () => {
  const rain = createRain(new THREE.Group(), { random: seeded() }), f = frame(Math.PI / 4);
  rain.update(0, { x: 0, z: 0 }, true, f);
  const p = rain.object.geometry.attributes.position.array, before = Array.from(p.slice(0, 6));
  // 한 화면 뒤: 아래로 떨어졌다(바닥에 닿아 다시 위에서 시작한 줄이 아니라면)
  rain.update(0.02, { x: 0, z: 0 }, true, f);
  assert.ok(p[1] < before[1] || p[1] > RAIN_TOP - 1, '떨어진다');
  // 가운데가 조금 옮겨 가도(주민이 걷는다) 상자 안의 줄은 세계의 제자리에서 떨어진다: 가로 자리가 가운데를 따라가지 않는다
  const still = createRain(new THREE.Group(), { random: seeded() });
  still.update(0, { x: 0, z: 0 }, true, f);
  const q = still.object.geometry.attributes.position.array, x0 = q[0], z0 = q[2];
  still.update(0, { x: 0.5, z: 0 }, true, f);
  assert.ok(Math.hypot(q[0] - x0, q[2] - z0) < 1e-3 || Math.hypot(q[0] - x0, q[2] - z0) > 5, '따라 미끄러지지 않는다(상자를 벗어나 넘어온 줄만 멀리 옮겨 간다)');
  rain.setQuality('light'); rain.update(0.016, { x: 0, z: 0 }, true, f);
  assert.equal(rain.count, 90); assert.equal(rain.object.geometry.drawRange.count, 180);
  rain.setQuality('standard'); rain.update(0.016, { x: 0, z: 0 }, true, f); assert.equal(rain.count, 180);
  for (const dt of [NaN, Infinity, -1, 99]) rain.update(dt, { x: 0, z: 0 }, true, f);
  assert.ok(Array.from(p.slice(0, 180 * 6)).every(Number.isFinite), '잘못된 시간을 받아도 자리가 깨지지 않는다');
  // 줄 수는 상자의 넓이를 따르되 80~300줄, 가벼운 품질은 그 절반이다. 넓은 상자를 받아도 버퍼를 넘지 않는다
  assert.equal(rainCount('standard', 100), 80); assert.equal(rainCount('standard', 855), 171); assert.equal(rainCount('standard', 5000), RAIN_MAX);
  assert.equal(rainCount('light', 5000), RAIN_MAX / 2); assert.equal(rainCount('standard', NaN), 80); assert.equal(rainCount('standard'), 80);
  rain.update(0.016, { x: 0, z: 0 }, true, frame(Math.PI / 4, 60, 60, 60));
  assert.equal(rain.count, RAIN_MAX); assert.equal(rain.object.geometry.drawRange.count, RAIN_MAX * 2);
  assert.ok(Array.from(p).every(Number.isFinite)); assert.equal(p.length, RAIN_MAX * 6);
});
