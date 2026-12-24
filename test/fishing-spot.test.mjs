import test from 'node:test';
import assert from 'node:assert/strict';
import { castSpot, SPOT_NEAR, SPOT_FAR, SPOT_EDGE } from '../src/fishing-spot.js';
import { waterAt } from '../src/fishing.js';
import { POND, shoreZ } from '../src/parts.js';
import { DOCK, DOCK_DECKS } from '../src/dock.js';
import { frogCount, FROG_MAX } from '../src/village-life-rules.js';

const SHORE = 1.4; // fishing-play.js 와 같다
test('연못가 어디에 서서 어디를 눌러도 찌는 낚싯대 끝보다 바깥의 물 위에 떨어진다', () => {
  for (let a = 0; a < 360; a += 7) for (const out of [0.3, 0.6, 1, SHORE - 0.02]) {
    const t = a * Math.PI / 180, from = { x: POND.x + Math.cos(t) * (POND.rx + out), z: POND.z + Math.sin(t) * (POND.rz + out) };
    for (let b = 0; b < 360; b += 45) for (const r of [0, 0.5, 0.95]) {
      const aim = { x: POND.x + Math.cos(b * Math.PI / 180) * POND.rx * r, z: POND.z + Math.sin(b * Math.PI / 180) * POND.rz * r };
      const p = castSpot(from, aim, 'pond'); assert.ok(p, `${a} ${out} ${b} ${r}`);
      const d = Math.hypot(p.x - from.x, p.z - from.z); assert.ok(d >= SPOT_NEAR - 1e-6 && d <= SPOT_FAR + 1e-6, String(d));
      assert.equal(waterAt(p.x, p.z, -SPOT_EDGE + 1e-6), 'pond');
    }
  }
});
test('바닷가도 같다', () => {
  for (let x = -6; x <= 30; x += 1.5) for (const back of [0.2, 0.7, SHORE - 0.02]) for (const [dx, dz] of [[0, 0.3], [2, 0.4], [-3, 1], [0, 6], [0, 0]]) {
    const from = { x, z: shoreZ(x) - back }, p = castSpot(from, { x: x + dx, z: shoreZ(x + dx) + dz }, 'sea'); assert.ok(p, `${x} ${back} ${dx}`);
    const d = Math.hypot(p.x - from.x, p.z - from.z); assert.ok(d >= SPOT_NEAR - 1e-6 && d <= SPOT_FAR + 1e-6); assert.equal(waterAt(p.x, p.z, -SPOT_EDGE + 1e-6), 'sea');
  }
});
test('나루와 배 위에는 던지지 않는다', () => {
  assert.ok(DOCK_DECKS.some(([x0, z0, x1, z1]) => DOCK.boat.x > x0 && DOCK.boat.x < x1 && DOCK.boat.z > z0 && DOCK.boat.z < z1)); assert.ok(DOCK_DECKS.some(([x0, , x1]) => DOCK.pier.x > x0 && DOCK.pier.x < x1));
  for (let x = 15; x <= 30; x += 0.5) for (const back of [0.1, 0.7, SHORE - 0.02]) for (const [dx, dz] of [[0, 0.5], [1, 2], [-1, 2], [0, 5]]) {
    const p = castSpot({ x, z: shoreZ(x) - back }, { x: x + dx, z: shoreZ(x + dx) + dz }, 'sea'); assert.ok(p, `${x} ${back}`); assert.ok(!DOCK_DECKS.some(([x0, z0, x1, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1), `${x} ${back} ${dx}`);
  }
});
test('누른 자리가 알맞으면 그대로 던진다', () => {
  const from = { x: POND.x - POND.rx - 0.5, z: POND.z }, aim = { x: from.x + 3.2, z: POND.z + 0.3 }, p = castSpot(from, aim, 'pond');
  assert.ok(Math.hypot(p.x - aim.x, p.z - aim.z) < 1e-6);
});
test('가까이 누르면 같은 쪽으로 더 멀리 던진다', () => {
  const from = { x: POND.x - POND.rx - 0.5, z: POND.z }, p = castSpot(from, { x: from.x + 1.2, z: POND.z }, 'pond');
  assert.ok(Math.abs(p.z - POND.z) < 1e-6 && Math.abs(p.x - from.x - SPOT_NEAR) < 1e-6);
});
test('겨울 연못에는 개구리가 나오지 않는다', () => {
  for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const weather of ['clear', 'rain']) { assert.equal(frogCount(phase, weather, 'winter'), 0); assert.equal(frogCount(phase, weather, 'spring'), frogCount(phase, weather)); }
  assert.equal(frogCount('day', 'rain', 'summer'), FROG_MAX);
});
