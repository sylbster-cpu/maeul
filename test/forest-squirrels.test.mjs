// 숲의 다람쥐(src/forest-squirrels.js)의 단위 시험 (2026-12-23, 14단계). 브라우저 없이 three.js 와 가짜 장면으로 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { createForestSquirrels, TRUNK_SEEN } from '../src/forest-squirrels.js';
import { SQUIRREL_SPOTS, SQUIRREL_REST, SQUIRREL_RUN, FROG_STAGGER } from '../src/village-life-rules.js';

const seeded = () => { let s = 777; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const HOME = { x: 12, z: 8 }; // 집 앞 마당: 숲에서 멀다
// day 0: 자리의 차례가 0·1·2 그대로다(맑은 낮에는 첫째와 둘째 자리에 나온다)
function world({ when = '?hour=13&weather=clear', pos = HOME, place = 'yard', calm = false, day = 0 } = {}) {
  const w = { search: when, day, character: { place, pos: { ...pos } }, view: { outside: new THREE.Group() } };
  w.squirrels = createForestSquirrels({ view: w.view, character: w.character, calm, random: seeded(), search: () => w.search + '&season=summer', day: () => w.day });
  w.run = (seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) w.squirrels.update(dt); };
  w.states = () => w.squirrels.state.squirrels.map((s) => s.state);
  w.sitting = () => w.states().filter((s) => s === 'sit').length;
  return w;
}

test('다람쥐: 때에 맞는 수만큼 나와 있고, 주민이 곁에서 시작한 자리는 비워 둔다', () => {
  const day = world();
  assert.equal(day.view.outside.children.length, 3);
  assert.deepEqual(day.states(), ['sit', 'sit', 'away']);
  assert.ok(day.squirrels.meshes.every((m) => !m.castShadow));
  assert.deepEqual(day.squirrels.meshes.map((m) => m.visible), [true, true, false]);
  assert.equal(world({ when: '?hour=13&weather=rain' }).sitting(), 0);
  assert.equal(world({ when: '?hour=22&weather=clear' }).sitting(), 0);
  assert.equal(world({ when: '?hour=6&weather=clear' }).sitting(), 1);
  assert.equal(world({ when: '?hour=18&weather=clear' }).sitting(), 1);
  // 날마다 다른 자리에 나온다
  assert.deepEqual(world({ day: 1 }).states(), ['away', 'sit', 'sit']);
  assert.deepEqual(world({ day: 2 }).states(), ['sit', 'away', 'sit']);
  assert.deepEqual(world({ day: 1, when: '?hour=6&weather=clear' }).states(), ['away', 'sit', 'away']);
  // 첫째 자리 곁(숲 안)에서 시작하면 그 다람쥐는 처음에 나무 위다
  const near = world({ pos: { x: SQUIRREL_SPOTS[0].x + 2.5, z: SQUIRREL_SPOTS[0].z + 2.5 } });
  assert.equal(near.states()[0], 'away');
  near.run(SQUIRREL_REST + 2); assert.equal(near.states()[0], 'away', '곁에 있는 동안에는 내려오지 않는다');
  // 집 안에서 시작하면 그대로 앉아 있다
  const inside = world({ place: 'main', pos: { x: SQUIRREL_SPOTS[0].x, z: SQUIRREL_SPOTS[0].z } });
  inside.run(5); assert.equal(inside.sitting(), 2);
});
test('다람쥐: 가까이 가면 나무로 달려가 줄기를 타고 올라가고, 멀어지면 쉬었다가 내려온다', () => {
  const w = world(), spot = SQUIRREL_SPOTS[0], m = w.squirrels.meshes[0];
  assert.ok(Math.abs(m.position.x - spot.x) < 1e-9 && Math.abs(m.position.z - spot.z) < 1e-9 && m.position.y < 0.05);
  // 줄기 반대쪽에서 다가간다
  w.character.pos = { x: spot.x + (spot.x - spot.tree[0]) * 1.5, z: spot.z + (spot.z - spot.tree[1]) * 1.5 };
  const track = [];
  for (let t = 0; t < SQUIRREL_RUN + 0.1; t += 0.02) { w.squirrels.update(0.02); if (w.states()[0] === 'jump') track.push({ x: m.position.x, y: m.position.y, z: m.position.z, tilt: m.rotation.x, size: m.scale.x }); }
  assert.ok(track.length > 20);
  assert.equal(w.squirrels.state.runs, 1);
  const toTrunk = (p) => Math.hypot(p.x - spot.tree[0], p.z - spot.tree[1]);
  // 줄기 쪽으로만 가까워지고, 줄기 속으로 들어가지 않는다
  assert.ok(track.every((p, i) => !i || toTrunk(p) <= toTrunk(track[i - 1]) + 1e-9));
  const last = track[track.length - 1];
  // 눈에 보이는 줄기의 겉(축에서 0.21~0.45칸)을 탄다. 걷기를 막는 반지름(0.5칸) 밖의 허공을 오르지 않는다
  assert.ok(Math.abs(toTrunk(last) - TRUNK_SEEN) < 1e-6 && TRUNK_SEEN > 0.2 && TRUNK_SEEN < 0.35, `축에서 ${toTrunk(last)}`);
  // 몸은 줄기 쪽을 본다(모형은 +Z 가 머리)
  const head = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-0.15, m.rotation.y, 0, 'YXZ')), toTree = new THREE.Vector3(spot.tree[0] - spot.x, 0, spot.tree[1] - spot.z).normalize();
  assert.ok(new THREE.Vector3(head.x, 0, head.z).normalize().dot(toTree) > 0.999, '달릴 때 줄기를 본다');
  assert.ok(new THREE.Vector3(0, 0, 1).applyEuler(m.rotation).y > 0.999, '오를 때 머리가 위다');
  // 달릴 때는 땅 가까이에서 폴짝거리고, 뒤 절반에 줄기를 타고 높이 올라가며 몸을 세운다
  const half = track.slice(0, Math.floor(track.length / 2) - 2), climb = track.slice(Math.floor(track.length / 2) + 2);
  assert.ok(half.every((p) => p.y <= 0.15) && half.some((p) => p.y > 0.05));
  assert.ok(climb.every((p, i) => !i || p.y >= climb[i - 1].y) && last.y > 1 && last.y < 1.36, `끝 높이 ${last.y}(줄기 꼭대기 아래)`);
  assert.ok(climb.every((p) => Math.abs(p.tilt + Math.PI / 2) < 1e-9));
  assert.ok(last.size < track[0].size, '잎 속으로 들어가며 작아진다');
  assert.equal(m.visible, false); assert.deepEqual(w.states(), ['away', 'sit', 'away']);
  // 멀어져도 쉬는 시간이 지나야 내려온다
  w.character.pos = { ...HOME };
  w.run(SQUIRREL_REST - 1.5); assert.equal(w.states()[0], 'away');
  w.run(2); assert.equal(w.states()[0], 'sit'); assert.equal(m.visible, true); assert.ok(m.position.y < 0.05);
  // 줄기 쪽에서 다가와도(나무가 주민과 다람쥐 사이에 있다) 같은 나무로 올라간다
  w.character.pos = { x: spot.tree[0] - (spot.x - spot.tree[0]) * 0.6, z: spot.tree[1] - (spot.z - spot.tree[1]) * 0.6 };
  w.run(SQUIRREL_RUN + 0.1); assert.equal(w.states()[0], 'away'); assert.equal(w.squirrels.state.runs, 2);
});
test('다람쥐: 때가 바뀌면 한 마리씩 어긋나게 드나들고, 움직임 줄이기에서는 달리는 모습이 없다', () => {
  const w = world();
  w.search = '?hour=13&weather=rain';
  const gone = [];
  for (let t = 0; t < 8; t += 0.05) { w.squirrels.update(0.05); w.states().forEach((s, i) => { if (s !== 'sit' && gone[i] === undefined) gone[i] = t; }); }
  assert.equal(w.sitting(), 0);
  assert.ok(gone[1] - gone[0] > FROG_STAGGER - 0.11, JSON.stringify(gone));
  w.search = '?hour=13&weather=clear';
  w.run(SQUIRREL_REST + 6); assert.equal(w.sitting(), 2);
  const c = world({ calm: true });
  c.character.pos = { x: SQUIRREL_SPOTS[1].x + 0.8, z: SQUIRREL_SPOTS[1].z + 0.8 }; c.squirrels.update(0.02);
  for (let t = 0; t < SQUIRREL_RUN; t += 0.02) { assert.equal(c.squirrels.meshes[1].visible, false); c.squirrels.update(0.02); }
  c.character.pos = { ...HOME }; c.run(SQUIRREL_REST + 1);
  assert.equal(c.states()[1], 'sit'); assert.ok(Math.abs(c.squirrels.meshes[1].scale.x - 2) < 1e-9, '움직임 줄이기: 나올 때 커지는 모습 없이 바로 제 크기다');
  assert.equal(c.states()[1], 'sit');
  const k = world(); for (const dt of [NaN, -1, Infinity, 0]) k.squirrels.update(dt);
  assert.ok(k.squirrels.meshes.every((m) => [m.position.x, m.position.y, m.position.z, m.scale.x, m.rotation.x, m.rotation.y].every(Number.isFinite)));
});
