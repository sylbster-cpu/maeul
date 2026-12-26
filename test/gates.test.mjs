import test from 'node:test';
import assert from 'node:assert/strict';
import { gateSight, GATES, gateGlow, GLOW_FAR, GLOW_NEAR } from '../src/gates.js';
import { groundOpen } from '../src/walk-map.js';
import { COMMON_PATHS, SIGNPOSTS } from '../src/commons.js';
import { DEEPWOOD } from '../src/deepwood.js';

test('다른 곳으로 드나드는 다섯 곳마다 같은 등불이 양옆에 하나씩 선다', () => {
  assert.deepEqual(GATES.map((g) => g.id), ['thicket', 'deepwood', 'dock', 'trail', 'shelter']);
  for (const g of GATES) {
    assert.equal(g.lamps.length, 2); const [[ax, az], [bx, bz]] = g.lamps, wide = Math.hypot(ax - bx, az - bz);
    assert.ok(wide > 2.2 && wide < 5.4, `${g.id} 너비 ${wide}`);
    assert.ok(Math.hypot((ax + bx) / 2 - g.at[0], (az + bz) / 2 - g.at[1]) < 0.5, `${g.id} 가운데`);
    // 들어가는 쪽은 두 등불을 잇는 선과 곧게 만난다
    assert.ok(Math.abs(Math.sin(g.face) * (bx - ax) + Math.cos(g.face) * (bz - az)) < 0.4, `${g.id} 보는 쪽`);
    for (const [x, z] of SIGNPOSTS) for (const [lx, lz] of g.lamps) assert.ok(Math.hypot(x - lx, z - lz) > 1, `${g.id} 팻말과 겹침`);
  }
});
test('등불은 걸어 다니는 자리를 막지 않는다', () => {
  for (const g of GATES) for (const [x, z] of g.lamps) assert.equal(groundOpen(Math.floor(x), Math.floor(z)), false, `${g.id} ${x}, ${z}`);
});
test('다가갈수록 밝아지고 멀면 꺼진 듯 옅다', () => {
  const g = GATES[0], at = (d) => gateGlow(g, { x: g.at[0], z: g.at[1] + d });
  assert.equal(at(GLOW_FAR + 1), 0); assert.equal(at(GLOW_NEAR - 1), 1); assert.equal(gateGlow(g, null), 0);
  let was = 1; for (let d = GLOW_NEAR; d <= GLOW_FAR; d += 0.5) { const k = at(d); assert.ok(k <= was); was = k; }
});
test('깊은 숲 어귀까지 흙길이 닿는다', () => {
  assert.ok(COMMON_PATHS.some((line) => { const [x, z] = line.at(-1); return Math.hypot(x - DEEPWOOD.stand.x, z - DEEPWOOD.stand.z) < 1; }));
});
test('화면에 들어오는 거리: 가로로 넓거나 멀리 볼수록 늘고, 뒤따르는 카메라는 안개 끝까지다', () => {
  const cam = (w, h) => ({ activeCamera: { isOrthographicCamera: true, right: w, left: -w, top: h, bottom: -h, matrixWorld: { elements: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6] } } });
  assert.ok(gateSight(cam(22, 10)) > gateSight(cam(7, 14))); assert.ok(gateSight(cam(22, 10)) > Math.hypot(22, 10 / 0.6)); assert.ok(gateSight(cam(1, 1)) >= 16);
  assert.ok(gateSight({ ...cam(5, 5), chasing: true }) >= 38); assert.ok(Number.isFinite(gateSight({})));
});
