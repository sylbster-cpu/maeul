// 길 찾기는 갈 칸을 찾으면 훑기를 멈춘다(2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요"). 그래도 끝까지 훑었을 때와 같은 곳에 같은 길이로 간다
import test from 'node:test';
import assert from 'node:assert/strict';
import { groundOpen, edgeBlocked, warmWalkMap } from '../src/walk-map.js';
import { createStore, houseRect } from '../src/state.js';

globalThis.window ??= { matchMedia: () => ({ matches: false }), location: { search: '?villager=0' }, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null, setItem() {} } };
const { createCharacter } = await import('../src/character.js');
const store = createStore(), c = createCharacter({ view: { scene: { add() {} } }, store, assets: { models: {} }, start: { x: 12, z: 14 }, place: 'yard' });
const house = houseRect(store.state.house.level), open = (x, y) => groundOpen(x, y) && !(x >= house.x0 && x < house.x0 + house.w && y >= house.z0 && y < house.z0 + house.d);
// 견줄 답: 닿는 칸을 끝까지 훑고, 누른 곳에서 가장 가까운 칸을 고른다
function whole([sx, sy], [x, z]) {
  const steps = new Map([[`${sx},${sy}`, 0]]), queue = [[sx, sy]]; let best = [sx, sy], near = Infinity;
  for (const [cx, cy] of queue) {
    const d = Math.hypot(cx + 0.5 - x, cy + 0.5 - z); if (d < near) { near = d; best = [cx, cy]; }
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const k = `${cx + dx},${cy + dy}`; if (steps.has(k) || !open(cx + dx, cy + dy) || edgeBlocked(cx, cy, dx, dy)) continue; steps.set(k, steps.get(`${cx},${cy}`) + 1); queue.push([cx + dx, cy + dy]); }
  }
  const tx = Math.floor(x), tz = Math.floor(z);
  return { cell: best, steps: steps.get(best.join()), cut: open(tx, tz) && !steps.has(`${tx},${tz}`), all: steps.size };
}
const random = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;

test('열린 땅, 막힌 곳, 먼 바깥 어디를 눌러도 끝까지 훑은 것과 같은 칸에 같은 걸음 수로 간다', () => {
  const r = random(26), kinds = { open: 0, solid: 0, far: 0 };
  for (let n = 0; n < 300;) {
    const from = [Math.floor(r() * 70 - 12), Math.floor(r() * 98 - 60)]; if (!open(...from)) continue; n++;
    const to = n % 5 ? [r() * 70 - 12, r() * 98 - 60] : [r() * 40 + 60, r() * 160 - 90]; // 다섯에 하나는 마을 바깥의 먼 곳
    const want = whole(from, to); c.setPlace('yard', from[0] + 0.5, from[1] + 0.5, 0); c.goTo(...to);
    const left = c.trackWalk()(), end = c.destination ?? { x: from[0] + 0.5, z: from[1] + 0.5 }, note = JSON.stringify([from, to, want, end, left]);
    assert.deepEqual([Math.floor(end.x), Math.floor(end.z)], want.cell, note); assert.equal(c.routeBlocked, want.cut, note);
    assert.ok(Math.abs(left - want.steps) <= 1.5, note); // 마지막 걸음은 누른 자리까지 간다
    kinds[n % 5 ? open(Math.floor(to[0]), Math.floor(to[1])) ? 'open' : 'solid' : 'far']++;
  }
  assert.ok(Object.values(kinds).every((k) => k > 30), JSON.stringify(kinds));
});
test('땅의 셈은 나눠서 하고, 끝난 다음에는 더 하지 않는다', () => {
  let t = 0, calls = 0; const clock = () => (t += 0.25); // 칸 하나에 0.25밀리초가 드는 것으로 본다
  while (!warmWalkMap(1, clock)) { calls++; assert.ok(calls < 1e5); }
  assert.ok(calls > 100, `나눈 수 ${calls}`);
  const before = t; assert.equal(warmWalkMap(1, clock), true); assert.equal(t, before);
});
