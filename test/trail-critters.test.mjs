// 숲길의 토끼와 달팽이(src/trail-critters.js, 규칙은 village-life-rules.js, 자리는 forest.js)의 단위 시험 (2026-12-23, 14단계).
// 브라우저 없이 three.js 와 가짜 장면으로 본다. 새 파일을 정적으로 불러오므로 체험판 실행기(preview/v6/run-tests.mjs)는 이 파일을 건너뛴다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { TRAIL, OUTDOOR, SHELTER_HOUSE } from '../src/parts.js';
import { trailRabbitSpots, trailSnailSpots, TRAIL_RABBIT_OFF, TRAIL_RABBIT_RUN, TRAIL_SNAIL_OFF, TRAIL_GATHER_SPOTS, TRAIL_CHASE_S, TRAIL_LENGTH, trailTrees, trailNearest, trailPoint, onTrail } from '../src/forest.js';
import { rabbitCount, snailCount, rabbitRank, critterRank, squirrelRank, frogCount, squirrelCount, rabbitStep, snailStep, newRabbit, newSnail,
  RABBIT_MAX, SNAIL_MAX, RABBIT_FLEE, RABBIT_BACK, RABBIT_REST, RABBIT_RUN, RABBIT_START, RABBIT_HOP, RABBIT_LEAP, SNAIL_FLEE, SNAIL_BACK, SNAIL_REST, SNAIL_HIDE, SNAIL_RISE, FROG_STAGGER } from '../src/village-life-rules.js';
import { createTrailCritters, RABBIT_SIZE, SNAIL_SIZE } from '../src/trail-critters.js';

const TRAIL_RABBIT_SPOTS = trailRabbitSpots(), TRAIL_SNAIL_SPOTS = trailSnailSpots();

test('숲길의 동물: 맑은 새벽·저녁에는 토끼 둘, 낮에는 하나, 비가 오면 토끼 대신 달팽이 둘, 맑은 밤에는 없다', () => {
  assert.deepEqual(['dawn', 'day', 'dusk', 'night'].map((p) => rabbitCount(p, 'clear')), [2, 1, 2, 0]);
  assert.deepEqual(['dawn', 'day', 'dusk', 'night'].map((p) => snailCount(p, 'clear')), [0, 0, 0, 0]);
  for (const p of ['dawn', 'day', 'dusk', 'night', undefined, 'toString']) { assert.equal(rabbitCount(p, 'rain'), 0); assert.equal(snailCount(p, 'rain'), 2); }
  assert.equal(rabbitCount('dusk'), 2); assert.equal(rabbitCount(undefined), 0); assert.equal(rabbitCount('toString', 'clear'), 0); assert.equal(snailCount('day'), 0);
  // 토끼와 달팽이는 같은 때에 함께 나오지 않는다(같은 길에서 때에 따라 다른 동물을 만난다)
  for (const p of ['dawn', 'day', 'dusk', 'night']) for (const w of ['clear', 'rain']) assert.ok(!(rabbitCount(p, w) && snailCount(p, w)), p + w);
  assert.equal(TRAIL_RABBIT_SPOTS.length, RABBIT_MAX); assert.equal(TRAIL_SNAIL_SPOTS.length, SNAIL_MAX);
  // 날마다 토끼 자리가 돌아간다. 다람쥐의 차례는 전과 같다
  for (const day of [0, 1, 2, 20810, -1, -7]) assert.deepEqual([0, 1, 2].map((i) => rabbitRank(i, day)).sort(), [0, 1, 2], String(day));
  assert.deepEqual([0, 1, 2].map((d) => [0, 1, 2].findIndex((i) => rabbitRank(i, d) === 0)).sort(), [0, 1, 2]);
  // 다람쥐의 차례는 일반화하기 전의 식과 같다
  for (const day of [0, 1, 5, -4, 2.6]) for (const i of [0, 1, 2]) assert.equal(squirrelRank(i, day), (((i - Math.floor(day)) % 3) + 3) % 3);
  assert.deepEqual([0, 1, 2].map((i) => squirrelRank(i, NaN)), [0, 1, 2]);
  assert.deepEqual([0, 1, 2, 3].map((i) => critterRank(i, 1, 4)), [3, 0, 1, 2]);
  // 다른 동물의 수는 그대로다
  assert.equal(frogCount('night', 'clear'), 2); assert.equal(squirrelCount('day', 'clear'), 2);
});
test('숲길의 동물 자리: 흙길 옆 풀 가장자리이고, 덤불 띠보다 안쪽이며, 토끼가 달아나는 길에 나무 줄기가 없다', () => {
  const trees = trailTrees(), tree = (x, z) => Math.min(...trees.map((t) => Math.hypot(t.x - x, t.z - z)));
  const BUSH_FROM = TRAIL.walk + 0.25; // 길가 덤불이 놓이기 시작하는 곳(trail-view.js)
  for (const [spots, off] of [[TRAIL_RABBIT_SPOTS, TRAIL_RABBIT_OFF], [TRAIL_SNAIL_SPOTS, TRAIL_SNAIL_OFF]]) for (const s of spots) {
    const n = trailNearest(s.x, s.z);
    assert.ok(Math.abs(n.d - off) < 0.02, `중심선에서 ${n.d}`);
    assert.ok(n.d > TRAIL.half + 0.3 && n.d < BUSH_FROM - 0.4, '흙길 밖, 덤불 띠 안쪽이다');
    assert.ok(onTrail(s.x, s.z), '걷는 띠 안이라 뒤따르는 카메라에서 가리지 않는다');
    assert.ok(Math.abs(n.s - s.s) < 0.3 && s.s > TRAIL_CHASE_S + 4 && s.s < TRAIL_LENGTH - 6, `뒤따르는 카메라 구간이다 ${s.s}`);
    assert.ok(s.x < OUTDOOR.x0 - 1, '마당 밖이다');
    assert.ok(Math.abs(Math.hypot(s.ox, s.oz) - 1) < 1e-3);
    // 바깥쪽 방향은 길에서 멀어지는 쪽이다
    assert.ok(trailNearest(s.x + s.ox, s.z + s.oz).d > n.d + 0.9);
    for (const g of TRAIL_GATHER_SPOTS) assert.ok(Math.hypot(g.x - s.x, g.z - s.z) > 1.5, '주울 거리와 떨어져 있다');
  }
  for (const s of TRAIL_RABBIT_SPOTS) {
    for (let i = 0; i <= 52; i++) { const r = TRAIL_RABBIT_RUN * i / 52; assert.ok(tree(s.x + s.ox * r, s.z + s.oz * r) >= 0.69, `달아나는 길의 ${r.toFixed(2)}칸에 나무가 있다`); }
    // 쉼터에서 돌아와 서는 자리에서도 토끼가 처음부터 나와 있다(귀갓길에 만난다)
    assert.ok(Math.hypot(s.x - SHELTER_HOUSE.out.x, s.z - SHELTER_HOUSE.out.z) > RABBIT_START + 1, '쉼터에서 돌아와 서는 자리');
    // 달아난 끝은 덤불 띠를 지나 나무 사이다
    assert.ok(trailNearest(s.x + s.ox * TRAIL_RABBIT_RUN, s.z + s.oz * TRAIL_RABBIT_RUN).d > TRAIL.walk + 1.5);
    for (const q of TRAIL_SNAIL_SPOTS) assert.ok(Math.hypot(q.x - s.x, q.z - s.z) > 3);
  }
  const far = (L, gap) => L.every((a, i) => L.every((b, j) => i >= j || Math.abs(a.s - b.s) >= gap));
  assert.ok(far(TRAIL_RABBIT_SPOTS, 8)); assert.ok(far(TRAIL_SNAIL_SPOTS, 14));
  // 길 한가운데를 걸어 지나가면 토끼는 달아나고(옆으로 1.2칸), 달팽이는 숨지 않는다(기어 도는 반지름 0.22칸을 빼도).
  // 주민이 갈 수 있는 가장 바깥(중심선에서 1.26칸)까지 달팽이 쪽으로 다가가면 숨는다
  assert.ok(TRAIL_RABBIT_OFF < RABBIT_FLEE - 0.5 && TRAIL_SNAIL_OFF - 0.22 > SNAIL_FLEE + 0.2);
  assert.ok(TRAIL_SNAIL_OFF + 0.22 - (TRAIL.walk - 0.34) < SNAIL_FLEE - 0.2, '풀 가장자리까지 가면 어느 때에도 숨는다');
  assert.ok(RABBIT_START > RABBIT_FLEE + 1 && RABBIT_START < RABBIT_BACK);
  assert.ok(RABBIT_FLEE < RABBIT_BACK && SNAIL_FLEE < SNAIL_BACK);
  assert.ok(SNAIL_BACK < TRAIL_SNAIL_OFF - 0.1, '길 한가운데로 물러나면 달팽이가 다시 나온다');
});
test('토끼와 달팽이의 걸음: 토끼는 다가가면 달아났다가 돌아오고, 달팽이는 밟힐 만큼 가까울 때만 숨는다', () => {
  const r = newRabbit(true);
  assert.equal(rabbitStep(r, 0.016, true, RABBIT_FLEE + 0.1), null); assert.equal(r.state, 'sit');
  rabbitStep(r, 0.016, true, RABBIT_FLEE - 0.1); assert.equal(r.state, 'jump');
  const events = []; for (let i = 0; i < 80; i++) { const e = rabbitStep(r, 0.016, true, 1); if (e) events.push(e); }
  assert.deepEqual(events, ['plop']); assert.equal(r.state, 'away');
  for (let i = 0; i < 1000; i++) rabbitStep(r, 0.05, true, RABBIT_BACK - 0.1); assert.equal(r.state, 'away');
  assert.equal(rabbitStep(r, 0.05, true, RABBIT_BACK + 0.1), 'rise');
  assert.equal(newRabbit(false).state, 'away');
  const s = newSnail(true);
  for (let i = 0; i < 200; i++) snailStep(s, 0.05, true, 1.13); assert.equal(s.state, 'sit', '길 한가운데를 지나가도 숨지 않는다');
  for (let i = 0; i < 200; i++) snailStep(s, 0.05, true, null); assert.equal(s.state, 'sit', '주민이 마당에 없어도 그대로다');
  snailStep(s, 0.05, true, SNAIL_FLEE - 0.1); assert.equal(s.state, 'jump');
  for (let t = 0; t < SNAIL_HIDE + 0.1; t += 0.05) snailStep(s, 0.05, true, 0.2); assert.equal(s.state, 'away');
  for (let t = 0; t < SNAIL_REST + 1; t += 0.05) snailStep(s, 0.05, true, SNAIL_BACK - 0.1); assert.equal(s.state, 'away');
  for (let t = 0; t < 0.2; t += 0.05) snailStep(s, 0.05, true, SNAIL_BACK + 0.1); assert.equal(s.state, 'sit');
  snailStep(s, 0.05, false, 30); assert.equal(s.state, 'jump', '비가 그치면 들어간다');
});

const seeded = () => { let s = 4242; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const HOME = { x: 12, z: 8 }; // 집 앞 마당: 숲길에서 멀다
// day 0: 토끼 자리의 차례가 0·1·2 그대로다
function world({ when = '?hour=13&weather=clear', pos = HOME, place = 'yard', calm = false, day = 0 } = {}) {
  const w = { search: when, day, character: { place, pos: { ...pos } }, view: { outside: new THREE.Group() } };
  w.critters = createTrailCritters({ view: w.view, character: w.character, calm, random: seeded(), search: () => w.search + '&season=summer', day: () => w.day });
  w.run = (seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) w.critters.update(dt); };
  w.rabbits = () => w.critters.state.rabbits.map((c) => c.state);
  w.snails = () => w.critters.state.snails.map((c) => c.state);
  return w;
}
const count = (list, what = 'sit') => list.filter((s) => s === what).length;

test('숲길의 동물: 때에 맞는 동물이 나와 있고, 토끼 자리는 날마다 다르다', () => {
  const day = world();
  assert.equal(day.view.outside.children.length, 5);
  assert.deepEqual(day.rabbits(), ['sit', 'away', 'away']); assert.deepEqual(day.snails(), ['away', 'away']);
  const { rabbits, snails } = day.critters.meshes;
  assert.ok([...rabbits, ...snails].every((m) => !m.castShadow));
  assert.deepEqual(rabbits.map((m) => m.visible), [true, false, false]); assert.ok(snails.every((m) => !m.visible));
  assert.equal(new Set([...rabbits, ...snails].map((m) => m.material)).size, 1, '재질 하나를 함께 쓴다');
  assert.deepEqual(world({ when: '?hour=18&weather=clear' }).rabbits(), ['sit', 'sit', 'away']);
  assert.deepEqual(world({ when: '?hour=6&weather=clear', day: 1 }).rabbits(), ['away', 'sit', 'sit']);
  assert.deepEqual(world({ day: 2 }).rabbits(), ['away', 'away', 'sit']);
  assert.equal(count(world({ when: '?hour=22&weather=clear' }).rabbits()), 0);
  const rain = world({ when: '?hour=18&weather=rain' });
  assert.equal(count(rain.rabbits()), 0); assert.deepEqual(rain.snails(), ['sit', 'sit']);
  assert.ok(rain.critters.meshes.snails.every((m) => m.visible && Math.abs(m.scale.x - SNAIL_SIZE) < 1e-9));
  // 쉼터에서 돌아와 서는 자리에서 시작해도 때에 맞는 토끼가 모두 나와 있다(셋째 자리가 8칸쯤이다)
  for (const d of [0, 1, 2]) { assert.equal(count(world({ pos: SHELTER_HOUSE.out, day: d }).rabbits()), 1, `낮 ${d}`); assert.equal(count(world({ pos: SHELTER_HOUSE.out, day: d, when: '?hour=18&weather=clear' }).rabbits()), 2, `저녁 ${d}`); }
  // 토끼 곁에서 시작하면 그 토끼는 처음에 숲 속이고, 곁에 있는 동안에는 나오지 않는다
  const near = world({ pos: { x: TRAIL_RABBIT_SPOTS[0].x + 2, z: TRAIL_RABBIT_SPOTS[0].z + 2 } });
  assert.equal(near.rabbits()[0], 'away'); near.run(RABBIT_REST + 2); assert.equal(near.rabbits()[0], 'away');
  // 집 안에 있으면 그대로 앉아 있다
  const inside = world({ place: 'main', pos: { x: TRAIL_RABBIT_SPOTS[0].x, z: TRAIL_RABBIT_SPOTS[0].z } });
  inside.run(5); assert.deepEqual(inside.rabbits(), ['sit', 'away', 'away']);
});
test('토끼: 길을 걸어 다가가면 바깥쪽으로 세 번 뛰어 나무 사이로 달아나고, 멀어지면 쉬었다가 다시 나온다', () => {
  const w = world(), spot = TRAIL_RABBIT_SPOTS[0], m = w.critters.meshes.rabbits[0];
  assert.ok(Math.abs(m.position.x - spot.x) < 1e-9 && Math.abs(m.position.z - spot.z) < 1e-9 && Math.abs(m.scale.x - RABBIT_SIZE) < 1e-9);
  // 앉아 있을 때는 대체로 길 쪽을 본다(모형은 +Z 가 머리)
  const head = () => new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(0, m.rotation.y, 0, 'YXZ'));
  assert.ok(head().dot(new THREE.Vector3(-spot.ox, 0, -spot.oz)) > 0.6, '길 쪽을 본다');
  // 길 한가운데를 따라 6칸 앞에서부터 다가간다: 3칸 앞까지는 앉아 있다
  for (const back of [6, 4.5, 3]) { const p = trailPoint(spot.s - back); w.character.pos = { x: p.x, z: p.z }; w.run(0.5); assert.equal(w.rabbits()[0], 'sit', `${back}칸 앞`); }
  const p = trailPoint(spot.s - 1.5); w.character.pos = { x: p.x, z: p.z };
  const track = [];
  for (let t = 0; t < RABBIT_RUN + 0.1; t += 0.02) { w.critters.update(0.02); if (w.rabbits()[0] === 'jump') track.push({ out: (m.position.x - spot.x) * spot.ox + (m.position.z - spot.z) * spot.oz, side: Math.abs((m.position.x - spot.x) * spot.oz - (m.position.z - spot.z) * spot.ox), y: m.position.y, size: m.scale.x, tilt: m.rotation.x, face: head().dot(new THREE.Vector3(spot.ox, 0, spot.oz)), visible: m.visible }); }
  assert.ok(track.length > 30); assert.equal(w.critters.state.runs, 1);
  assert.ok(track.every((q) => q.visible && q.side < 1e-6), '곧게 뛴다');
  // 첫 뜀의 앞머리에 바깥쪽으로 돌아서고(한 화면에 뚝 돌지 않는다), 그 뒤로는 바깥쪽을 본다
  assert.ok(track.every((q, i) => !i || q.face >= track[i - 1].face - 1e-9) && track[0].face < 0.9 && track.slice(8).every((q) => q.face > 0.999), `처음 ${track[0].face}`);
  assert.ok(track.every((q, i) => !i || q.out >= track[i - 1].out), '길에서 멀어지기만 한다');
  const last = track[track.length - 1];
  assert.ok(last.out > TRAIL_RABBIT_RUN - 0.1 && last.out <= TRAIL_RABBIT_RUN + 1e-9, `끝 ${last.out}`);
  // 세 번 뛴다. 가운데 뜀은 높아서, 그 꼭대기 둘레에서는 길가 덤불(높이 0.55칸까지)보다 높다
  const peaks = track.filter((q, i) => i && i < track.length - 1 && q.y > track[i - 1].y && q.y >= track[i + 1].y);
  assert.equal(peaks.length, 3);
  assert.ok(peaks[0].y > RABBIT_HOP - 0.03 && peaks[0].y <= RABBIT_HOP + 1e-9 && peaks[2].y <= RABBIT_HOP + 1e-9 && peaks[1].y > 0.6 && peaks[1].y <= RABBIT_LEAP + 1e-9, JSON.stringify(peaks.map((q) => q.y)));
  // 길가 덤불 띠는 0.65~1.55칸 뛴 곳이다. 그 띠를 다 넘지는 못한다(덤불이 뜀의 꼭대기에서 벗어나 있으면 덤불 속으로 뛰어든다)
  assert.ok(track.filter((q) => q.out > 1.2 && q.out < 1.4).every((q) => q.y > 0.55), '뜀의 꼭대기에서는 덤불보다 높다');
  // 뛰어오를 때 코를 들고(기울기가 음수) 내려앉을 때 숙인다
  // (땅에 닿는 순간의 앞뒤는 빼고, 공중에 있는 동안만 견준다)
  const air = track.filter((q, i) => i && i < track.length - 1 && Math.min(q.y, track[i - 1].y, track[i + 1].y) > 0.06).map((q) => ({ tilt: q.tilt, dy: track[track.indexOf(q) + 1].y - track[track.indexOf(q) - 1].y }));
  assert.ok(air.length > 20 && air.every((q) => Math.abs(q.tilt) < 0.08 || Math.sign(q.tilt) === -Math.sign(q.dy)), '기울기가 뜀과 맞는다');
  assert.ok(air.some((q) => q.tilt < -0.2) && air.some((q) => q.tilt > 0.2));
  assert.ok(last.size < RABBIT_SIZE * 0.5 && track[0].size === RABBIT_SIZE, '나무 사이에서 작아진다');
  assert.equal(m.visible, false); assert.deepEqual(w.rabbits(), ['away', 'away', 'away']);
  // 멀어져도 쉬는 시간이 지나야 다시 나온다. 다른 자리에 나오지 않는다
  w.character.pos = { ...HOME };
  w.run(RABBIT_REST - 1.5); assert.equal(w.rabbits()[0], 'away');
  w.run(2); assert.deepEqual(w.rabbits(), ['sit', 'away', 'away']); assert.ok(m.visible && Math.abs(m.position.x - spot.x) < 1e-9);
});
test('달팽이: 비가 오면 길가를 아주 천천히 기어 다니고, 밟힐 만큼 가까이 오면 숨었다가 다시 나온다', () => {
  const w = world({ when: '?hour=13&weather=rain' }), spot = TRAIL_SNAIL_SPOTS[0], m = w.critters.meshes.snails[0];
  const at = () => ({ x: m.position.x, z: m.position.z, turn: m.rotation.y });
  const a = at(); w.run(1, 0.05); const b = at();
  const moved = Math.hypot(b.x - a.x, b.z - a.z);
  assert.ok(moved > 0.005 && moved < 0.04, `1초에 ${moved}칸`);
  assert.ok(Math.hypot(b.x - spot.x, b.z - spot.z) < 0.25 && m.position.y < 0.02, '제자리 둘레를 돈다');
  // 머리(+Z)가 나아가는 쪽을 본다
  const head = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(0, a.turn, 0, 'YXZ')), go = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  assert.ok(head.dot(go) > 0.99, `머리와 나아가는 쪽 ${head.dot(go)}`);
  // 길 한가운데를 지나가도 숨지 않는다
  const p = trailPoint(spot.s); w.character.pos = { x: p.x, z: p.z }; w.run(2); assert.equal(w.snails()[0], 'sit');
  // 달팽이 쪽 풀 가장자리(주민이 갈 수 있는 가장 바깥, 중심선에서 1.26칸)로 다가가면 작아져 숨고, 길로 물러나면 조금 뒤에 다시 나온다
  w.character.pos = { x: p.x + spot.ox * (TRAIL.walk - 0.34), z: p.z + spot.oz * (TRAIL.walk - 0.34) };
  const sizes = []; for (let t = 0; t < SNAIL_HIDE + 0.2; t += 0.02) { w.critters.update(0.02); if (m.visible) sizes.push(m.scale.x); }
  assert.ok(sizes.length > 10 && sizes.every((v, i) => !i || v <= sizes[i - 1] + 1e-9) && sizes[sizes.length - 1] < SNAIL_SIZE * 0.2, '작아지며 사라진다');
  assert.equal(w.snails()[0], 'away'); assert.equal(m.visible, false); assert.equal(w.snails()[1], 'sit', '다른 달팽이는 그대로다');
  w.character.pos = { x: p.x, z: p.z };
  // 다시 나올 때는 0 에서 자란다. 나오는 도중에 다시 다가가면 그때의 크기에서 줄어든다(크기가 튀지 않는다)
  const grow = []; for (let t = 0; t < SNAIL_REST + 0.5; t += 0.02) { w.critters.update(0.02); if (m.visible) grow.push(m.scale.x); if (w.snails()[0] === 'sit' && m.scale.x > SNAIL_SIZE * 0.4) break; }
  assert.ok(grow.length > 5 && grow[0] < SNAIL_SIZE * 0.1 && grow.every((v, i) => !i || v >= grow[i - 1]), `자란다 ${grow[0]}`);
  const half = m.scale.x; assert.ok(half < SNAIL_SIZE * 0.6);
  w.character.pos = { x: p.x + spot.ox * (TRAIL.walk - 0.34), z: p.z + spot.oz * (TRAIL.walk - 0.34) };
  const shrink = []; for (let t = 0; t < SNAIL_HIDE + 0.1; t += 0.02) { w.critters.update(0.02); if (m.visible) shrink.push(m.scale.x); }
  assert.ok(shrink.length > 5 && shrink[0] <= half + SNAIL_SIZE * 0.03 && shrink.every((v, i) => !i || v <= shrink[i - 1] + 1e-9), `튀지 않는다 ${half} → ${shrink[0]}`);
  w.character.pos = { x: p.x, z: p.z }; w.run(SNAIL_REST + SNAIL_RISE + 0.5); assert.equal(w.snails()[0], 'sit'); assert.ok(Math.abs(m.scale.x - SNAIL_SIZE) < 1e-9);
});
test('숲길의 동물: 날씨가 바뀌면 토끼와 달팽이가 한 마리씩 어긋나게 바뀌고, 움직임 줄이기에서는 뛰는 모습과 기어가는 움직임이 없다', () => {
  const w = world({ when: '?hour=18&weather=clear' });
  w.search = '?hour=18&weather=rain';
  const gone = [];
  for (let t = 0; t < 10; t += 0.05) { w.critters.update(0.05); w.rabbits().forEach((s, i) => { if (s !== 'sit' && gone[i] === undefined) gone[i] = t; }); }
  assert.equal(count(w.rabbits()), 0); assert.deepEqual(w.snails(), ['sit', 'sit']);
  assert.ok(gone[1] - gone[0] > FROG_STAGGER - 0.11, JSON.stringify(gone));
  w.search = '?hour=18&weather=clear';
  w.run(RABBIT_REST + 6); assert.deepEqual(w.rabbits(), ['sit', 'sit', 'away']); assert.equal(count(w.snails()), 0);
  assert.ok(w.critters.meshes.snails.every((m) => !m.visible));
  const c = world({ calm: true, when: '?hour=18&weather=clear' }), spot = TRAIL_RABBIT_SPOTS[1], m = c.critters.meshes.rabbits[1];
  const tilt = []; for (let t = 0; t < 12; t += 0.1) { c.critters.update(0.1); tilt.push(m.rotation.x); }
  assert.ok(tilt.every((v) => v === 0), '움직임 줄이기: 일어서지 않는다');
  const p = trailPoint(spot.s - 1); c.character.pos = { x: p.x, z: p.z }; c.critters.update(0.02);
  assert.equal(c.rabbits()[1], 'jump');
  for (let t = 0; t < RABBIT_RUN; t += 0.02) { assert.equal(m.visible, false); c.critters.update(0.02); }
  const cr = world({ calm: true, when: '?hour=13&weather=rain' }), sm = cr.critters.meshes.snails[0], x0 = sm.position.x, z0 = sm.position.z;
  cr.run(5); assert.ok(sm.position.x === x0 && sm.position.z === z0, '움직임 줄이기: 달팽이가 기어가지 않는다');
  const k = world({ when: '?hour=18&weather=rain' }); for (const dt of [NaN, -1, Infinity, 0]) k.critters.update(dt);
  k.character.pos = { x: NaN, z: NaN }; k.run(1);
  const all = [...k.critters.meshes.rabbits, ...k.critters.meshes.snails];
  assert.ok(all.every((q) => [q.position.x, q.position.y, q.position.z, q.scale.x, q.rotation.x, q.rotation.y].every(Number.isFinite)));
});
