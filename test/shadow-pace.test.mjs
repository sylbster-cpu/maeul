// 그림자를 다시 그릴 때 (src/shadow-pace.js. 2026-12-26 마을과 쉼터가 함께 쓰게 떼어 냄)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverSeen, createShadowPace } from '../src/shadow-pace.js';

const thing = (parent) => { const e = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; return { parent, visible: true, matrixWorld: { elements: e }, e }; };
const setup = () => { const scene = { parent: null }, renderer = { shadowMap: {} }, pace = createShadowPace(renderer, scene); const draws = (dt = 0.01, busy) => { pace.frame(dt, busy); return renderer.shadowMap.needsUpdate; }; return { scene, renderer, pace, draws }; };

test('처음 두 화면은 그리고, 가만히 있으면 0.25초마다 한 번 그린다', () => {
  const { renderer, draws } = setup();
  assert.equal(renderer.shadowMap.autoUpdate, false);
  assert.deepEqual([draws(), draws(), draws()], [true, true, false]);
  let n = 0; for (let i = 0; i < 100; i++) if (draws(0.02)) n++; // 2초
  assert.ok(n >= 7 && n <= 8, `${n}번`);
});

test('알려 둔 것이 옮겨지거나 돌거나 사라지면 그 화면에 그린다', () => {
  const { scene, pace, draws } = setup(), a = thing(scene); pace.track(a); draws(); draws();
  assert.equal(draws(), false);
  a.e[12] += 0.01; assert.equal(draws(), false, '아주 작은 움직임');
  a.e[12] += 0.01; assert.equal(draws(), true, '옮겨짐'); assert.equal(draws(), false);
  a.e[2] += 0.05; assert.equal(draws(), true, '돌았음'); assert.equal(draws(), false);
  a.visible = false; assert.equal(draws(), true, '사라짐'); assert.equal(draws(), false);
});

test('그래픽이 끊겼다 돌아오면 두 화면을 다시 그린다', () => {
  const canvas = new EventTarget(), renderer = { shadowMap: {}, domElement: canvas }, pace = createShadowPace(renderer, { parent: null }), draw = () => { pace.frame(0.01); return renderer.shadowMap.needsUpdate; };
  draw(); draw(); assert.equal(draw(), false);
  canvas.dispatchEvent(new Event('webglcontextrestored')); assert.deepEqual([draw(), draw(), draw()], [true, true, false]);
});

test('알리면 한 번, 바쁜 동안에는 늘 그리고, 장면에서 빠진 것은 놓아 준다', () => {
  const { scene, pace, draws } = setup(), a = thing(scene); pace.track(a); draws(); draws();
  pace.force(); assert.deepEqual([draws(), draws()], [true, false]);
  assert.deepEqual([draws(0.01, true), draws(0.01, true), draws()], [true, true, false]);
  assert.equal(pace.counts.shadowTracked, 1); a.parent = null; pace.force(); draws(); assert.equal(pace.counts.shadowTracked, 0);
  assert.equal(pace.counts.shadowFrames, 8);
});

test('나눠 그릴 때는 움직인 것만 덧그리고, 누가 걷는 동안에는 멈춘 것까지 다시 그리는 사이를 벌린다', () => {
  const scene = { parent: null }, renderer = { shadowMap: {} }; let next = null, movers = null; const pace = createShadowPace(renderer, scene, (r, m) => { movers = m; return { next: (what) => { next = what; }, forget() {} }; });
  const draw = (dt = 0.01, busy) => { next = null; pace.frame(dt, busy); return next; };
  const who = thing(scene), hand = thing(who), leaf = thing(scene); pace.track(who); pace.track(hand); pace.track(leaf, { still: true });
  assert.deepEqual(movers(), [who], '품긴 것과 제자리의 것은 따로 그리지 않는다'); draw(); draw(); for (let i = 0; i < 60; i++) draw(0.01);
  const rest = []; for (let i = 0; i < 100; i++) rest.push(draw(0.02)); assert.ok(!rest.includes('all') && !rest.includes('movers'), '가만히 있으면 나누지 않는다'); const n = rest.filter(Boolean).length; assert.ok(n >= 7 && n <= 8, `${n}번`);
  leaf.e[2] += 0.05; assert.equal(draw(), 'plain', '가만히 있을 때는 잎을 전처럼 따라간다');
  let all = 0, some = 0; for (let i = 0; i < 100; i++) { who.e[12] += 0.1; const k = draw(0.03); if (k === 'all') all++; else if (k === 'movers') some++; } assert.ok(all >= 2 && all <= 4, `${all}번`); assert.equal(all + some, 100, '걷는 것은 화면마다 따라간다');
  pace.force(); who.e[12] += 0.1; assert.equal(draw(), 'all'); assert.equal(draw(0.01, true), 'all'); assert.equal(draw(), null); leaf.e[2] += 0.06; assert.equal(draw(), null, '잔잔한 흔들림'); leaf.e[2] += 0.1; assert.equal(draw(), 'all', '크게 흔들림');
  pace.untrack(who); pace.untrack(hand); assert.deepEqual(movers(), []);
});

test('그림자의 범위는 화면에 보이는 땅을 늘 담고, 걷는 쪽으로 앞서 옮긴다', () => {
  const r = 27.6, seen = (x, y) => [x - 24, x + 24, y - 10, y + 10], holds = (at, s) => at.mid.every((m, i) => s[i * 2] >= m - r && s[i * 2 + 1] <= m + r);
  let at = coverSeen(null, seen(0, 0), r), moves = 0; assert.deepEqual(at.mid, [0, 0]); assert.equal(coverSeen(at, seen(1, 5), r), null);
  for (let y = 0; y < 100; y += 0.1) { const s = seen(0, y), to = coverSeen(at, s, r); if (to) { at = to; moves++; } assert.ok(holds(at, s), `${y}`); } assert.ok(moves >= 3 && moves <= 6, `${moves}번`);
  const far = coverSeen(at, seen(-60, 20), r); assert.deepEqual(far.mid, [-60, 20], '건너뛰면 가운데에 둔다');
  const big = coverSeen(null, [-40, 40, -10, 10], r); assert.equal(coverSeen(big, [-39, 41, -10, 10], r), null, '다 담지 못해도 화면마다 옮기지 않는다'); assert.ok(coverSeen(big, [-37, 43, -10, 10], r));
});
