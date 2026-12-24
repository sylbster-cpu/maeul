// 걷기: 어디에 서서 어디를 누르든 이어진 길이 있으면 닿는다(2026-12-24 사용자 보고 "광장 쪽으로 클릭하면 움직이지 않네요")
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMON_AREAS, COMMON_SOLIDS, inCommons, nearCommonSolid } from '../src/commons.js';
import { createStore } from '../src/state.js';
import { DESTINATIONS } from '../src/village-life-rules.js';

globalThis.window ??= { matchMedia: () => ({ matches: false }), location: { search: '?villager=0' }, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null, setItem() {} } };
const { createCharacter } = await import('../src/character.js');
const walker = (view = {}) => createCharacter({ view: { scene: { add() {} }, ...view }, store: createStore(), assets: { models: {} }, start: { x: 12, z: 14 }, place: 'yard' });
const walk = (c, from, to, dt = 0.05) => { c.setPlace('yard', from[0], from[1], 0); c.goTo(to[0], to[1]); if (c.routeBlocked) return { blocked: true }; const end = c.destination; let t = 0; while (c.walking && t < 60) { c.update(dt); t += dt; } return { left: end ? Math.hypot(end.x - c.pos.x, end.z - c.pos.z) : 0, t, at: [c.pos.x, c.pos.z] }; };
const random = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;

test('팻말과 바위의 모서리를 스치는 직선에 걸리면 길을 다시 찾아 돌아간다', () => {
  // 모두 2026-12-24 이전의 걷기가 도중에 멈추던 걸음이다: [선 자리, 누른 자리, 화면 하나의 시간]
  const c = walker(); for (const [from, to, dt] of [
    [[30.691, -14.712], [23.5, -17.5], 0.05], [[56.88495705192009, -33.56411466320176], [45.884365679098835, -31.70749446111607], 0.016],
    [[5.991225352522337, -43.219013082620656], [4.514800154354089, -52.25157112003199], 0.05], [[28.00403812086084, 30.19698312540753], [28.308634625594397, 26.970137617248085], 0.033]]) {
    const r = walk(c, from, to, dt); assert.ok(r.left < 0.15, JSON.stringify([from, to, dt, r]));
  }
});
test('돌아가는 동안에도 마을 안내가 같은 길로 읽고, 칸마다 멈추지 않는다', () => {
  let puffs = 0; const c = walker({ fx: { puff() { puffs++; } } });
  for (const [from, to] of [[[1.2022732799883342, -17.160819363389546], DESTINATIONS.find((d) => d.id === 'pond')], [[11.635990326123308, -15.977647211392245], DESTINATIONS.find((d) => d.id === 'dock')], [[16.31, 0.79], { x: 16.19, z: -50.55 }]]) {
    puffs = 0; c.setPlace('yard', from[0], from[1], 0); c.goTo(to.x, to.z); const left = c.trackWalk(), end = c.destination; let t = 0, stops = 0, lost = false;
    while (c.walking && t < 40) { const x = c.pos.x, z = c.pos.z; c.update(0.05); t += 0.05; if (left() < 0) lost = true; if (c.walking && c.pos.x === x && c.pos.z === z) stops++; }
    assert.equal(lost, false, JSON.stringify(from)); assert.ok(Math.hypot(end.x - c.pos.x, end.z - c.pos.z) < 0.15); assert.ok(stops <= 6, `멈춤 ${stops}`); assert.ok(puffs <= 6, `먼지 ${puffs}`); if (to.z === -50.55) assert.ok(t < 13, `${t}초`);
  }
});
test('팻말과 바위 곁에서 떠나 아무 데나 가도 멈추지 않는다', () => {
  const c = walker(), r = random(20261224), bad = []; let n = 0;
  const inside = () => { const a = COMMON_AREAS[Math.floor(r() * COMMON_AREAS.length)]; return [a.x0 + r() * (a.x1 - a.x0), a.z0 + r() * (a.z1 - a.z0)]; };
  while (n < 40) { const [sx, sz, sr] = COMMON_SOLIDS[Math.floor(r() * COMMON_SOLIDS.length)], a = r() * 6.283, d = sr + 0.4 + r() * 3, from = [sx + Math.cos(a) * d, sz + Math.sin(a) * d]; if (!inCommons(...from) || nearCommonSolid(...from, 0.36)) continue;
    const to = inside(), got = walk(c, from, to); if (got.blocked) continue; n++; if (got.left > 0.15 && Math.hypot(from[0] - to[0], from[1] - to[1]) > 1.5) bad.push([from, to, got.at]); }
  assert.deepEqual(bad, []);
});
test('갈 수 없는 곳으로 떠밀리면 제자리걸음을 오래 하지 않고 멈춘다', () => {
  // 걷는 동안 앞이 막혔을 때(가구를 놓았을 때처럼). 길은 이미 찾아 두었다
  const wall = [], store = createStore(), c = createCharacter({ view: { scene: { add() {} } }, store, assets: { models: {} }, start: { x: 12, z: 14 }, place: 'yard', solids: () => wall });
  c.setPlace('yard', 12.5, -21.5, 0); c.goTo(12.5, -8.5); assert.ok(c.walking); wall.push([-20, -17, 70, -16]); store.replace(store.state); // 막힌 것이 바뀌면 다시 읽는다
  let t = 0, near = 0; while (c.walking && t < 20) { c.update(0.05); t += 0.05; if (!near && c.pos.z > -17.6) near = t; }
  assert.ok(near > 0 && c.pos.z < -17, String(c.pos.z)); assert.ok(t - near < 1.5, String(t - near));
});
