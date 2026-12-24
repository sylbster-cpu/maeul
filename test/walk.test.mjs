// 걷기: 어디에 서서 어디를 누르든 이어진 길이 있으면 닿는다(2026-12-24 사용자 보고 "광장 쪽으로 클릭하면 움직이지 않네요")
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMON_AREAS } from '../src/commons.js';
import { createStore } from '../src/state.js';
import '../src/records.js'; // 체험판의 옛 src 사본에는 없는 파일이다. 그 사본으로는 이 시험을 돌리지 않는다(preview/v6/run-tests.mjs)

globalThis.window ??= { matchMedia: () => ({ matches: false }), location: { search: '?villager=0' }, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null, setItem() {} } };
const { createCharacter } = await import('../src/character.js');
const walker = () => createCharacter({ view: { scene: { add() {} } }, store: createStore(), assets: { models: {} }, start: { x: 12, z: 14 }, place: 'yard' });
const walk = (c, from, to, dt = 0.05) => { c.setPlace('yard', from[0], from[1], 0); c.goTo(to[0], to[1]); if (c.routeBlocked) return { blocked: true }; const end = c.destination; let t = 0; while (c.walking && t < 60) { c.update(dt); t += dt; } return { left: end ? Math.hypot(end.x - c.pos.x, end.z - c.pos.z) : 0, t, at: [c.pos.x, c.pos.z] }; };
const random = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;

test('팻말의 모서리를 스치는 직선에 걸리면 길을 다시 찾아 돌아간다', () => {
  const c = walker(); for (const [from, to] of [[[30.691, -14.712], [23.5, -17.5]], [[8.736, -57.797], [8.768, -53.13]]]) for (const dt of [0.016, 0.033, 0.05]) { const r = walk(c, from, to, dt); assert.ok(r.left < 0.15, JSON.stringify([from, to, dt, r])); }
});
test('광장과 초원, 농원, 잇는 길을 아무렇게나 오가도 멈추지 않는다', () => {
  const c = walker(), r = random(20261224), bad = []; let n = 0;
  const pick = () => { const a = COMMON_AREAS[Math.floor(r() * COMMON_AREAS.length)]; return [a.x0 + r() * (a.x1 - a.x0), a.z0 + r() * (a.z1 - a.z0)]; };
  for (let i = 0; i < 120; i++) { const from = pick(), to = pick(), got = walk(c, from, to); if (got.blocked) continue; n++; if (got.left > 0.15) bad.push([from, to, got.at]); }
  assert.ok(n > 90, String(n)); assert.deepEqual(bad, []);
});
test('갈 수 없는 곳으로 떠밀리면 제자리걸음을 오래 하지 않고 멈춘다', () => {
  // 걷는 동안 앞이 막혔을 때(가구를 놓았을 때처럼). 길은 이미 찾아 두었다
  const wall = [], store = createStore(), c = createCharacter({ view: { scene: { add() {} } }, store, assets: { models: {} }, start: { x: 12, z: 14 }, place: 'yard', solids: () => wall });
  c.setPlace('yard', 12.5, -21.5, 0); c.goTo(12.5, -8.5); assert.ok(c.walking); wall.push([-20, -17, 70, -16]); store.replace(store.state); // 막힌 것이 바뀌면 다시 읽는다
  let t = 0, near = 0; while (c.walking && t < 20) { c.update(0.05); t += 0.05; if (!near && c.pos.z > -17.6) near = t; }
  assert.ok(near > 0 && c.pos.z < -17, String(c.pos.z)); assert.ok(t - near < 1.5, String(t - near));
});
