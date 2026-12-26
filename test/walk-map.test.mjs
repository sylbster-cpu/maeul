// 길 찾기는 갈 칸을 찾으면 훑기를 멈춘다(2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요"). 그래도 끝까지 훑었을 때와 같은 곳에 같은 길이로 간다
import test from 'node:test';
import assert from 'node:assert/strict';
import { groundOpen, edgeBlocked, warmWalkMap } from '../src/walk-map.js';
import { createStore, houseRect } from '../src/state.js';
import { OUTDOOR, TREES, TREE_RADIUS } from '../src/parts.js';
import { onTrail, inShelterHouse, TRAIL_WEST } from '../src/forest.js';
import { inWater } from '../src/fishing.js';
import { inCommons, nearCommonSolid } from '../src/commons.js';

globalThis.window ??= { matchMedia: () => ({ matches: false }), location: { search: '?villager=0' }, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null, setItem() {} } };
const { createCharacter } = await import('../src/character.js');
const real = createStore(); let looks = 0; // 칸 하나를 살필 때마다 놓인 가구를 한 번 본다. 그 수로 얼마나 훑었는지 센다
const store = Object.create(real, { derived: { get() { looks++; return real.derived; } }, state: { get: () => real.state } });
const c = createCharacter({ view: { scene: { add() {} } }, store, assets: { models: {} }, start: { x: 12, z: 14 }, place: 'yard' });

// ---- 견줄 답: walk-map.js 를 쓰지 않고 땅의 규칙에서 바로 셈한다. 닿는 칸을 끝까지 훑고, 누른 곳에서 가장 가까운 칸을 고른다 ----
const R = 0.34, house = houseRect(real.state.house.level), memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const solid = (x, z) => inShelterHouse(x, z, R) || inWater(x, z, R) || TREES.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < TREE_RADIUS + R) || nearCommonSolid(x, z, R);
const open = (x, y) => once(`${x},${y}`, () => ((x >= TRAIL_WEST && y >= OUTDOOR.z0 && x < OUTDOOR.x1 && y < Math.ceil(OUTDOOR.z1)) || inCommons(x + 0.5, y + 0.5))
  && !(x < OUTDOOR.x0 && !onTrail(x + 0.5, y + 0.5, R)) && !solid(x + 0.5, y + 0.5) && !(x >= house.x0 && x < house.x0 + house.w && y >= house.z0 && y < house.z0 + house.d));
const joined = (x, y, dx, dy) => { const a = Math.min(x, x + dx), b = Math.min(y, y + dy); return once(`${a},${b}|${dx ? 1 : 0}`, () => { for (let i = 1; i < 12; i++) if (solid(a + 0.5 + (dx ? i / 12 : 0), b + 0.5 + (dy ? i / 12 : 0))) return false; return true; }); };
function whole([sx, sy], [x, z]) {
  const steps = new Map([[`${sx},${sy}`, 0]]), queue = [[sx, sy]]; let best = [sx, sy], near = Infinity;
  for (const [cx, cy] of queue) {
    const d = Math.hypot(cx + 0.5 - x, cy + 0.5 - z); if (d < near) { near = d; best = [cx, cy]; }
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const k = `${cx + dx},${cy + dy}`; if (steps.has(k) || !open(cx + dx, cy + dy) || !joined(cx, cy, dx, dy)) continue; steps.set(k, steps.get(`${cx},${cy}`) + 1); queue.push([cx + dx, cy + dy]); }
  }
  const tx = Math.floor(x), tz = Math.floor(z);
  return { cell: best, steps: steps.get(best.join()), cut: open(tx, tz) && !steps.has(`${tx},${tz}`) };
}
function same(from, to) {
  const want = whole(from, to); c.setPlace('yard', from[0] + 0.5, from[1] + 0.5, 0); c.goTo(...to);
  const left = c.trackWalk()(), end = c.destination ?? { x: from[0] + 0.5, z: from[1] + 0.5 }, note = JSON.stringify([from, to, want, end, left]);
  assert.deepEqual([Math.floor(end.x), Math.floor(end.z)], want.cell, note); assert.equal(c.routeBlocked, want.cut, note);
  assert.ok(Math.abs(left - want.steps) <= 1.5, note); // 마지막 걸음은 누른 자리까지 간다
}
const random = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const start = (r) => { for (;;) { const from = [Math.floor(r() * 108 - 50), Math.floor(r() * 98 - 60)]; if (open(...from)) return from; } };

test('열린 땅, 막힌 곳, 먼 바깥, 칸의 경계 어디를 눌러도 끝까지 훑은 것과 같은 칸에 같은 걸음 수로 간다', () => {
  const r = random(26), kinds = { open: 0, solid: 0 };
  for (let n = 0; n < 320; n++) {
    const from = start(r), to = n % 4 === 0 ? [r() * 220 - 120, r() * 200 - 110] : [r() * 108 - 50, r() * 98 - 60];
    if (n % 4 === 1) { to[0] = Math.round(to[0]); to[1] = Math.round(to[1]); } // 칸의 경계: 가장 가까운 칸이 여럿이다
    same(from, to); kinds[open(Math.floor(to[0]), Math.floor(to[1])) ? 'open' : 'solid']++;
  }
  assert.ok(Object.values(kinds).every((k) => k > 60), JSON.stringify(kinds));
});
test('걸을 수 있는 칸에서 열두 칸 넘게 떨어진 곳을 눌러도 가장 가까운 칸으로 간다', () => {
  // 고리의 모서리에서 찾은 칸을 가장 가깝다고 잘못 믿던 자리들(2026-12-26 독립 검토): 숲길의 북쪽과 남쪽, 바다
  const r = random(5); for (const [x, z] of [[-30, -17], [-50, 8], [12, 43.5], [2, 43.5], [30, 43.5]]) for (let n = 0; n < 24; n++) same(start(r), [x + r() * 8 - 4, z + r() * 5 - 2.5]);
});
test('가까운 곳을 누르면 마을 전체를 훑지 않는다', () => {
  const r = random(9), count = (from, to) => { c.setPlace('yard', from[0] + 0.5, from[1] + 0.5, 0); looks = 0; c.goTo(...to); return looks; };
  const all = count([12, 14], [300, 300]); assert.ok(all > 4000, `끝까지 ${all}`);
  for (let n = 0; n < 40; n++) { const from = start(r), to = [from[0] + 0.5 + r() * 6 - 3, from[1] + 0.5 + r() * 6 - 3]; if (whole(from, to).steps > 8) continue; const few = count(from, to); assert.ok(few < all / 4, JSON.stringify([from, to, few, all])); }
});
test('마을의 모든 칸과 이음이 땅의 규칙에서 바로 셈한 것과 같다', () => {
  let blocked = 0; const wide = (x, y) => open(x, y) || (x >= house.x0 && x < house.x0 + house.w && y >= house.z0 && y < house.z0 + house.d); // 집은 바뀌므로 walk-map 이 보지 않는다
  for (let x = -64; x < 74; x++) for (let y = -72; y < 52; y++) {
    if (!(x >= house.x0 && x < house.x0 + house.w && y >= house.z0 && y < house.z0 + house.d)) assert.equal(groundOpen(x, y), open(x, y), `${x},${y}`);
    if (wide(x, y)) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (wide(x + dx, y + dy)) { const hit = !joined(x, y, dx, dy); assert.equal(edgeBlocked(x, y, dx, dy), hit, `${x},${y} ${dx},${dy}`); blocked += hit; }
  }
  assert.ok(blocked > 0, '두 칸은 열렸는데 사이가 막힌 이음이 있어야 견준 것이다');
});
test('아주 먼 칸을 마을 안의 칸으로 잘못 읽지 않는다', () => { for (const [x, y] of [[12, 4076], [4108, 14], [-4084, 14], [12, -4082], [1e7, 1e7], [NaN, 3]]) assert.equal(groundOpen(x, y), false, `${x},${y}`); });
test('땅의 셈은 나눠서 하고, 끝난 다음에는 더 하지 않는다', () => {
  let t = 0, calls = 0; const clock = () => (t += 0.25); // 칸 하나에 0.25밀리초가 드는 것으로 본다
  while (!warmWalkMap(1, clock)) { calls++; assert.ok(calls < 1e5); }
  assert.ok(calls > 100, `나눈 수 ${calls}`);
  const before = t; assert.equal(warmWalkMap(1, clock), true); assert.equal(t, before);
});
