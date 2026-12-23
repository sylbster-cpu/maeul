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
  // 세계에 붙어 있다: 가운데가 옮겨 가거나(주민이 걷는다) 카메라가 돌아도, 상자 안에 남은 줄은 제자리에 있고 상자를 벗어난 줄만 반대쪽으로 넘어온다
  const world = (r) => { const q = r.object.geometry.attributes.position.array, n = r.object.geometry.drawRange.count / 2; return Array.from({ length: n }, (_, i) => [q[i * 6], q[i * 6 + 2]]); };
  const moved = (a, b) => a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]));
  const still = createRain(new THREE.Group(), { random: seeded() }), home = { x: 46, z: -28 };
  still.update(0, home, true, f);
  const start = world(still);
  still.update(0, { x: home.x + 0.5, z: home.z }, true, f);
  let d = moved(start, world(still));
  assert.ok(d.filter((m) => m < 1e-9).length >= d.length * 0.9, '걸어도 거의 모든 줄이 제자리다');
  assert.ok(d.every((m) => m < 1e-9 || m > 5), '옮겨 간 줄은 상자를 벗어나 넘어온 줄뿐이다');
  const turnFrom = world(still);
  still.update(0, { x: home.x + 0.5, z: home.z }, true, frame(Math.PI / 4 + 0.05));
  d = moved(turnFrom, world(still));
  assert.ok(d.filter((m) => m < 1e-9).length >= d.length * 0.85, `카메라가 조금 돌아도 거의 모든 줄이 제자리다(${d.filter((m) => m < 1e-9).length}/${d.length})`);
  assert.ok(d.every((m) => m < 1e-9 || m > 5), '카메라가 돌 때 옮겨 간 줄도 넘어온 줄뿐이다(옆으로 미끄러지지 않는다)');
  // 굽은 숲길처럼 방향이 계속 바뀌며 걸어도 모든 줄이 상자 안에 남는다
  let turn = Math.PI / 4;
  for (let i = 0; i < 120; i++) { turn += 0.02; const at = { x: home.x + i * 0.05, z: home.z - i * 0.03 }, fr = frame(turn); still.update(0.016, at, true, fr); if (i % 30 === 29) for (const s of spots(still, at, fr)) assert.ok(Math.abs(s.u) <= fr.half + 1 && s.v >= -fr.back - 1 && s.v <= fr.front + 1, `굽은 길 ${i}: ${s.u}, ${s.v}`); }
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
