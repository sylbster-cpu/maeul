// 철마다 찾아오는 새(src/flock.js, src/flock-view.js)의 단위 시험 (2026-12-26). 브라우저 없이 three.js 와 가짜 장면으로 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { FLOCKS, FLOCK_MAX, FLY_TIME, ALARM_GAP, flockCount, flockSite, flockOf } from '../src/flock.js';
import { createFlock } from '../src/flock-view.js';
import { BUG_SPOTS, squirrelCount, rabbitCount, snailCount, frogSpots } from '../src/village-life-rules.js';
import { SEED_SPOTS, PLOTS } from '../src/farming.js';
import { GATHER_SPOTS, FOREST_SITES } from '../src/forest.js';
import { nearCommonSolid } from '../src/commons.js';
import { POND, TREES } from '../src/parts.js';
import { NEIGHBORS } from '../src/neighbors.js';
import { FEST_SPOTS } from '../src/festival.js';
import { dayLines, LINES } from '../src/neighbor-talk.js';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'], FAR = { x: 12, z: 8 }, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const seeded = () => { let s = 99; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
function world({ season = 'winter', hour = 13, weather = 'clear', pos = FAR, place = 'yard', calm = false, day = 0 } = {}) {
  const w = { day, at: { season, hour, weather }, character: { place, pos: { ...pos } }, view: { outside: new THREE.Group() } };
  w.flock = createFlock({ view: w.view, character: w.character, calm, random: seeded(), day: () => w.day, search: () => `?season=${w.at.season}&hour=${w.at.hour}&weather=${w.at.weather}` });
  w.run = (seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) w.flock.update(dt); };
  w.states = () => w.flock.state.birds.map((b) => b.state); w.sitting = () => w.states().filter((s) => s === 'sit').length;
  return w;
}
test('철새: 철마다 다른 새가 오고 밤에는 없다', () => {
  assert.deepEqual(SEASONS.map((s) => flockOf(s).label), ['제비', '백로', '기러기', '박새']);
  for (const s of SEASONS) { assert.ok(flockCount(s, 'day') >= 1); assert.equal(flockCount(s, 'night'), 0); assert.equal(flockCount(s, 'toString'), 0); for (const p of ['dawn', 'day', 'dusk']) assert.ok(flockCount(s, p, 'rain') <= flockCount(s, p)); }
  assert.equal(flockCount('spring', 'day', 'rain'), 0); assert.equal(flockCount('summer', 'day', 'rain'), 1); assert.equal(flockCount('winter', 'day', 'rain'), 2);
  assert.equal(flockCount(null, 'day'), 0); assert.equal(flockOf('toString'), null);
  assert.deepEqual([0, 1, 2, -1, NaN].map((d) => flockSite('spring', d)), [0, 1, 0, 1, 0]);
});
test('철새: 내려앉는 자리가 다른 것과 겹치지 않는다', () => {
  const taken = [...Object.values(BUG_SPOTS).flat(), ...SEED_SPOTS, ...PLOTS, ...GATHER_SPOTS, ...FOREST_SITES].map((p) => ({ x: p.x ?? p[0], z: p.z ?? p[1] }));
  // 주민이 오가는 줄(때마다의 두 자리, 잔치 때 걸어오는 길)도 비킨다. 주민은 새를 놀라게 하지 않으므로 겹치면 새를 뚫고 지나간다
  const walks = [...Object.values(NEIGHBORS).flatMap((n) => Object.values(n.spots).map((l) => [l[0], l.at(-1)])), ...Object.values(FEST_SPOTS).map((f) => [f.from, f])];
  const off = (p, [a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)) : 0; return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
  for (const s of SEASONS) for (const site of FLOCKS[s].sites) {
    if (site[0].z < -16 && site[0].z > -24 && site[0].x < 20) assert.ok(site.every((p) => off(p, [{ x: 12, z: -13 }, { x: 12, z: -23.5 }]) > FLOCKS[s].ways.flee), `${s} 분수로 가는 길을 지나가기만 해서는 날아가지 않는다`);
    assert.ok(site.every((p) => walks.every((w) => off(p, w) > 1)), `${s} 주민의 길`);
    assert.ok(site.length >= Math.max(...Object.values(FLOCKS[s].count)) && site.length <= FLOCK_MAX);
    for (const [i, p] of site.entries()) {
      assert.ok(taken.every((q) => gap(p, q) > 1.2), `${s} ${p.x} ${p.z}`); assert.ok(!nearCommonSolid(p.x, p.z, 0.4)); assert.ok(TREES.every((t) => Math.hypot((t.x ?? t[0]) - p.x, (t.z ?? t[1]) - p.z) > 1));
      assert.ok(frogSpots(POND).every((q) => gap(p, q) > 0.55), '개구리 자리'); assert.ok(site.every((q, k) => k === i || gap(p, q) > 0.6));
    }
  }
});
test('철새: 다가가면 잇달아 함께 날아오르고, 멀어지면 쉬었다가 다시 내려앉는다', () => {
  const w = world(), first = FLOCKS.winter.sites[0][0]; assert.equal(w.sitting(), 3); assert.equal(w.flock.state.id, 'tit');
  w.character.pos = { x: first.x + 1, z: first.z + 1 }; w.flock.update(0.02);
  assert.equal(w.states().filter((s) => s === 'jump').length, 1, '앞의 새부터');
  w.run(ALARM_GAP * 2 + 0.05, 0.02); assert.deepEqual(w.states(), ['jump', 'jump', 'jump']);
  // 주민의 반대쪽으로, 위로 날아간다
  w.run(0.8, 0.02); for (const [i, r] of w.flock.roots.entries()) { assert.ok(r.position.y > 1.5, `${r.position.y}`); assert.ok(Math.hypot(r.position.x - w.character.pos.x, r.position.z - w.character.pos.z) > gap(w.flock.state.birds[i], w.character.pos)); }
  w.run(FLY_TIME); assert.deepEqual(w.states(), ['away', 'away', 'away']); assert.ok(w.flock.roots.every((r) => !r.visible));
  w.run(30); assert.equal(w.sitting(), 0, '곁에 있는 동안에는 내려앉지 않는다');
  w.character.pos = { ...FAR }; w.run(1); assert.equal(w.sitting(), 3); assert.equal(w.flock.state.flights, 3);
  w.run(8); assert.ok(w.flock.roots.every((r) => r.visible && r.position.y < 0.2));
});
test('철새: 앉아 있을 때는 한 마리가 그리기 한 번이고 그림자가 없다', () => {
  for (const season of SEASONS) {
    const w = world({ season }); w.run(3); const seen = w.flock.roots.filter((r) => r.visible).flatMap((r) => r.children.filter((m) => m.visible));
    assert.equal(seen.length, w.flock.state.count); assert.ok(seen.every((m) => !m.castShadow && m.geometry.attributes.position.count / 3 < 3500));
  }
});
test('철새: 때나 철, 날이 바뀌면 먼저 날아가고 새 자리에 온다', () => {
  const w = world({ season: 'summer' }); assert.equal(w.sitting(), 1);
  w.at.hour = 22; w.run(5); assert.equal(w.sitting(), 0); w.at.hour = 13; w.run(20); assert.equal(w.sitting(), 1);
  w.at.season = 'autumn'; w.run(5); assert.equal(w.flock.state.id, 'goose'); w.run(16); assert.equal(w.sitting(), 3);
  w.day = 1; w.run(24); assert.equal(w.flock.state.site, 1); assert.equal(w.flock.state.birds[0].x, FLOCKS.autumn.sites[1][0].x); assert.equal(w.sitting(), 3);
});
test('철새: 곁에서 열면 비어 있고, 집 안에서는 그대로 앉아 있고, 움직임 줄이기에서는 나는 모습이 없다', () => {
  const at = FLOCKS.winter.sites[0][0], near = world({ pos: { x: at.x + 1, z: at.z } }); assert.equal(near.sitting(), 0);
  const inside = world({ place: 'main', pos: at }); inside.run(5); assert.equal(inside.sitting(), 3);
  const still = world({ calm: true }); still.character.pos = { ...at }; let flew = false; for (let i = 0; i < 100; i++) { still.flock.update(0.02); flew ||= still.flock.roots.some((r) => r.visible && r.position.y > 0.05); } assert.equal(flew, false);
});
test('겨울: 다람쥐와 달팽이는 없고, 눈이 와도 토끼는 나온다', () => {
  for (const p of ['dawn', 'day', 'dusk']) { assert.equal(squirrelCount(p, 'clear', 'winter'), 0); assert.equal(snailCount(p, 'rain', 'winter'), 0); assert.equal(rabbitCount(p, 'rain', 'winter'), rabbitCount(p)); assert.equal(rabbitCount(p, 'rain', 'spring'), 0); assert.equal(snailCount(p, 'rain', 'autumn'), 2); }
});
test('철새: 내려앉거나 날아오르는 동안 화면 사이에서 튀지 않는다', () => {
  for (const season of SEASONS) {
    const w = world({ season }), at = FLOCKS[season].sites[0][0], dt = 1 / 60; let top = 0;
    for (let turn = 0; turn < 12; turn++) {
      // 짝수 번에는 내려앉는 도중에 다시 놀라게 한다
      const rush = turn % 2 === 0; let prev = null, landing = 0; w.character.pos = { x: at.x + 0.5, z: at.z }; w.run(3 + turn * 0.37, dt); w.character.pos = { ...FAR };
      for (let i = 0; i < 1300; i++) {
        w.flock.update(dt); const now = w.flock.roots.map((r) => ({ v: r.visible, p: r.position.clone() }));
        if (prev) now.forEach((n, k) => { if (n.v && prev[k].v) top = Math.max(top, n.p.distanceTo(prev[k].p)); }); prev = now;
        if (rush && w.states().includes('sit') && ++landing === 25) w.character.pos = { x: at.x + 0.5, z: at.z };
        if (rush && landing > 25 && w.states().every((s) => s === 'away')) break;
      }
    }
    assert.ok(top > 0.02 && top < 0.3, `${season} 한 화면에 ${top.toFixed(2)}칸`);
  }
});
test('보름은 새가 와 있을 때만 새 이야기를 한다', () => {
  const told = (now) => dayLines('boreum', '2026-12-28', now).some((t) => Object.values(LINES.boreum.birds).includes(t));
  assert.ok(told({ season: 'spring', phase: 'day', weather: 'clear' })); assert.ok(told({ season: 'winter', phase: 'day', weather: 'rain' }));
  assert.ok(!told({ season: 'spring', phase: 'day', weather: 'rain' })); assert.ok(!told({ season: 'summer', phase: 'night', weather: 'clear' })); assert.ok(!told({}));
});
