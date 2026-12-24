import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CROPS, CROP_ORDER, growMs, FARM, PLOTS, PLOT_SIZE, SEED_SPOTS, SLOT_SEEDS, seedsForDay, findSeed,
  FARM_VERSION, FARM_KEY, createFarmState, createFarmStore, pickedOn, seedCount, cropCount, plotGrowth, SEED_YIELD, seedCheck, seededCount,
  MAKES, MAKE_ORDER, SHARE_MAKES, SHELTER_MAKES, madeCount, makeSpend, cropLeft, makeCheck, makeCostText, fishSpend, fishLeft, caughtFrom, harvestHint, makeNeeds, makePlan, partText, partAmount,
  SHARE_LIMIT, shareKey, shareCrop, shareCheck, sharedOn,
  validate, apply, inverseOf, serializeFarm, parseFarm, createFarmSaver,
} from '../src/farming.js';
import { MEADOW, COMMON_PATHS, COMMON_PATH_HALF, nearCommonSolid, inCommons, HABITATS } from '../src/commons.js';
import { BUG_SPOTS, BUG_WANDER, BUG_BEHAVIOR, INSECTS } from '../src/village-life-rules.js';

const DAY = '2026-12-16', T0 = 1797400000000;
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, m }; };
const pathDistance = (x, z) => Math.min(...COMMON_PATHS.flatMap((line) => line.slice(1).map(([bx, bz], i) => {
  const [ax, az] = line[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
})));
// 곤충 자리마다 그 서식처의 곤충이 알아채는 가장 먼 거리(경계 범위 + 돌아다니는 폭)
const bugSpots = Object.entries(BUG_SPOTS).flatMap(([habitat, list]) => {
  const reach = Math.max(...INSECTS.filter((q) => q.habitat === habitat).map((q) => BUG_BEHAVIOR[q.kind].radius)) + BUG_WANDER.x;
  return list.map((s) => ({ ...s, reach }));
});
// 길찾기와 같은 판정(걷는 땅이고 막힌 것에서 0.34 떨어짐)으로 초원 한가운데에서 닿는 반 칸 격자를 구한다
const standable = (x, z) => inCommons(x, z) && !nearCommonSolid(x, z, 0.34);
const reached = (() => {
  const key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`, seen = new Set([key(46, -28)]), queue = [[46, -28]];
  while (queue.length) {
    const [x, z] = queue.pop();
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 26 || nx > 66 || nz < -42 || nz > -14 || seen.has(key(nx, nz)) || !standable(nx, nz)) continue;
      seen.add(key(nx, nz)); queue.push([nx, nz]);
    }
  }
  return (p, within) => [...seen].some((k) => { const [a, b] = k.split(',').map(Number); return Math.hypot(a / 2 - p.x, b / 2 - p.z) <= within; });
})();
// 씨앗을 n 개 가진 상태
function withSeeds(crop, n) {
  let state = createFarmState();
  const seeds = { [crop]: n };
  assert.ok(validate(state, { type: 'setFarm', seeds, plots: state.plots, crops: {}, day: null, picked: [], made: {} }).ok);
  state = apply(state, { type: 'setFarm', seeds, plots: state.plots, crops: {}, day: null, picked: [], made: {} });
  return state;
}

test('밭: 초원 안에 있고 막힌 것·흙길·곤충 자리와 겹치지 않는다', () => {
  assert.equal(PLOTS.length, 6);
  const half = PLOT_SIZE / 2;
  for (const p of PLOTS) {
    for (const [x, z] of [[p.x - half, p.z - half], [p.x + half, p.z + half], [p.stand.x, p.stand.z]]) {
      assert.ok(x > MEADOW.x0 + 1 && x < MEADOW.x1 - 1 && z > MEADOW.z0 + 1 && z < MEADOW.z1 - 1, `초원 안: ${x}, ${z}`);
      assert.ok(!nearCommonSolid(x, z, 0.4), `막힌 것과 떨어짐: ${x}, ${z}`);
      assert.ok(pathDistance(x, z) > COMMON_PATH_HALF + 0.5, `흙길과 떨어짐: ${x}, ${z}`);
    }
    // 밭에서 일하는 동안 곤충이 놀라 달아나지 않게, 곤충이 돌아다니는 범위 밖이다
    for (const b of bugSpots) assert.ok(Math.hypot(p.stand.x - b.x, p.stand.z - b.z) > b.reach, `곤충 자리와 떨어짐: ${p.stand.x}, ${p.stand.z} ↔ ${b.x}, ${b.z}`);
    assert.ok(Math.abs(p.x - FARM.x) < FARM.w / 2 && Math.abs(p.z - FARM.z) < FARM.d / 2);
  }
  // 칸끼리 겹치지 않는다
  for (const a of PLOTS) for (const b of PLOTS) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= PLOT_SIZE || Math.abs(a.z - b.z) >= PLOT_SIZE);
  // 서식처(둥근 터)와 겹치지 않는다
  for (const h of Object.values(HABITATS)) assert.ok(Math.hypot(FARM.x - h.x, FARM.z - h.z) > h.r + FARM.w / 2);
});

test('밭: 설 자리는 초원 한가운데에서 걸어서 닿는다', () => {
  for (const p of PLOTS) { assert.ok(standable(p.stand.x, p.stand.z)); assert.ok(reached(p.stand, 0.4), `닿음: ${p.stand.x}, ${p.stand.z}`); }
});

test('씨앗 자리: 초원 안, 막힌 것·흙길·밭·곤충 자리에서 떨어져 있고 걸어서 닿는다', () => {
  assert.equal(SEED_SPOTS.length, 10);
  for (const s of SEED_SPOTS) {
    assert.ok(s.x > MEADOW.x0 + 1 && s.x < MEADOW.x1 - 1 && s.z > MEADOW.z0 + 1 && s.z < MEADOW.z1 - 1, `초원 안: ${s.x}, ${s.z}`);
    assert.ok(!nearCommonSolid(s.x, s.z, 0.8), `막힌 것과 떨어짐: ${s.x}, ${s.z}`);
    assert.ok(pathDistance(s.x, s.z) > COMMON_PATH_HALF + 0.4, `흙길과 떨어짐: ${s.x}, ${s.z}`);
    assert.ok(Math.abs(s.x - FARM.x) > FARM.w / 2 + 0.3 || Math.abs(s.z - FARM.z) > FARM.d / 2 + 0.3, `밭 밖: ${s.x}, ${s.z}`);
    // 씨앗은 곤충이 돌아다니는 길 위에 놓이지 않는다(주우러 가다 곤충이 달아나는 것은 괜찮다)
    for (const b of bugSpots) assert.ok(Math.hypot(s.x - b.x, s.z - b.z) > BUG_WANDER.x + 1.6, `곤충 자리와 떨어짐: ${s.x}, ${s.z}`);
    assert.ok(reached(s, 0.8), `닿음: ${s.x}, ${s.z}`);
  }
  for (const a of SEED_SPOTS) for (const b of SEED_SPOTS) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2.5);
});

test('씨앗: 같은 날·시간대면 같은 넷이 놓이고, 시간대가 바뀌면 id 가 다르다', () => {
  const a = seedsForDay(DAY, 2), b = seedsForDay(DAY, 2), c = seedsForDay(DAY, 3);
  assert.equal(a, b);
  assert.equal(a.length, SLOT_SEEDS);
  assert.equal(new Set(a.map((s) => s.id)).size, SLOT_SEEDS);
  for (const s of a) { assert.match(s.id, /^2:m\d+$/); assert.ok(CROP_ORDER.includes(s.crop)); assert.deepEqual(findSeed(DAY, s.id), s); }
  assert.ok(c.every((s) => s.id.startsWith('3:')));
  assert.equal(findSeed(DAY, '2:m99'), null);
  assert.equal(findSeed(DAY, '9:m0'), null);
  assert.equal(findSeed('2026-13-40', a[0].id), null);
  assert.throws(() => seedsForDay('어제', 0));
  assert.throws(() => seedsForDay(DAY, 8));
});

test('씨앗: 한 달 동안 세 작물이 모두 나오고 흔한 것이 더 많이 나온다', () => {
  const seen = Object.fromEntries(CROP_ORDER.map((c) => [c, 0]));
  for (let d = 1; d <= 30; d++) for (let slot = 0; slot < 8; slot++) for (const s of seedsForDay(`2026-11-${String(d).padStart(2, '0')}`, slot)) seen[s.crop]++;
  assert.ok(seen.turnip > seen.strawberry && seen.strawberry > seen.sunflower && seen.sunflower > 60, JSON.stringify(seen));
});

test('씨앗 줍기: 씨앗이 하나 늘고 같은 자리를 두 번 줍지 못한다. 날이 바뀌면 주운 자리가 비워진다', () => {
  const store = createFarmStore();
  const [first, second] = seedsForDay(DAY, 0);
  assert.ok(store.dispatch({ type: 'pickSeed', day: DAY, id: first.id }).ok);
  assert.equal(seedCount(store.state, first.crop), 1);
  assert.deepEqual(pickedOn(store.state, DAY), [first.id]);
  assert.equal(store.dispatch({ type: 'pickSeed', day: DAY, id: first.id }).reason, '이미 주웠습니다');
  assert.equal(store.dispatch({ type: 'pickSeed', day: DAY, id: '0:m77' }).ok, false);
  assert.ok(store.dispatch({ type: 'pickSeed', day: DAY, id: second.id }).ok);
  const next = '2026-12-17', other = seedsForDay(next, 0)[0];
  assert.ok(store.dispatch({ type: 'pickSeed', day: next, id: other.id }).ok);
  assert.deepEqual(store.state.picked, [other.id]);
  assert.equal(store.state.day, next);
  assert.equal(CROP_ORDER.reduce((n, c) => n + seedCount(store.state, c), 0), 3);
});

test('심기: 씨앗이 하나 줄고 그 칸에 심긴다. 씨앗이 없거나 이미 심은 칸이면 안 된다', () => {
  let state = withSeeds('turnip', 2);
  assert.equal(validate(state, { type: 'plant', plot: 0, crop: 'strawberry', at: T0 }).reason, '딸기 씨앗이 없습니다');
  assert.equal(validate(state, { type: 'plant', plot: 6, crop: 'turnip', at: T0 }).ok, false);
  assert.equal(validate(state, { type: 'plant', plot: 0, crop: 'turnip', at: 0 }).ok, false);
  assert.equal(validate(state, { type: 'plant', plot: 0, crop: 'corn', at: T0 }).ok, false);
  const before = state;
  state = apply(state, { type: 'plant', plot: 0, crop: 'turnip', at: T0 });
  assert.deepEqual(state.plots[0], { crop: 'turnip', at: T0 });
  assert.equal(seedCount(state, 'turnip'), 1);
  assert.equal(before.plots[0], null, '받은 상태는 고치지 않는다');
  assert.equal(validate(state, { type: 'plant', plot: 0, crop: 'turnip', at: T0 }).reason, '이미 심은 칸입니다');
  state = apply(state, { type: 'plant', plot: 3, crop: 'turnip', at: T0 });
  assert.deepEqual(state.seeds, {}, '0 인 씨앗은 적지 않는다');
});

test('자람: 실제 시간이 흐르면 단계가 오르고 다 자라야 거둘 수 있다', () => {
  const plot = { crop: 'turnip', at: T0 }, total = growMs('turnip');
  assert.equal(total, CROPS.turnip.minutes * 60000);
  assert.equal(plotGrowth(null, T0), null);
  assert.deepEqual(plotGrowth(plot, T0), { crop: 'turnip', stage: 0, ripe: false, left: total });
  assert.equal(plotGrowth(plot, T0 + total * 0.4).stage, 1);
  assert.equal(plotGrowth(plot, T0 + total * 0.7).stage, 2);
  assert.equal(plotGrowth(plot, T0 + total - 1).ripe, false);
  assert.deepEqual(plotGrowth(plot, T0 + total), { crop: 'turnip', stage: 3, ripe: true, left: 0 });
  assert.equal(plotGrowth(plot, T0 - 5000).stage, 0, '시계를 되돌려도 음수가 되지 않는다');
  assert.ok(growMs('turnip') < growMs('strawberry') && growMs('strawberry') < growMs('sunflower'));
});

test('거두기: 다 자란 칸만 거둔다. 거둔 수가 늘고 칸이 빈다', () => {
  let state = apply(withSeeds('turnip', 2), { type: 'plant', plot: 1, crop: 'turnip', at: T0 });
  const ripeAt = T0 + growMs('turnip');
  assert.equal(validate(state, { type: 'harvest', plot: 1, at: ripeAt - 1, day: DAY }).reason, '아직 다 자라지 않았습니다');
  assert.equal(validate(state, { type: 'harvest', plot: 2, at: ripeAt, day: DAY }).reason, '심은 것이 없습니다');
  assert.equal(validate(state, { type: 'harvest', plot: 1, at: ripeAt, day: '어제' }).ok, false);
  state = apply(state, { type: 'harvest', plot: 1, at: ripeAt, day: DAY });
  assert.equal(state.plots[1], null);
  assert.deepEqual(state.crops.turnip, { count: 1, first: DAY });
  state = apply(state, { type: 'plant', plot: 1, crop: 'turnip', at: ripeAt });
  state = apply(state, { type: 'harvest', plot: 1, at: ripeAt + growMs('turnip'), day: '2026-12-17' });
  assert.deepEqual(state.crops.turnip, { count: 2, first: DAY }, '처음 거둔 날은 그대로다');
  assert.equal(cropCount(state, 'turnip'), 2);
  assert.equal(cropCount(state, 'sunflower'), 0);
});

test('되돌리기: 줍기·심기·거두기 모두 반대 명령으로 그 전의 기록이 된다', () => {
  const store = createFarmStore();
  const seed = seedsForDay(DAY, 1)[0];
  const steps = [{ type: 'pickSeed', day: DAY, id: seed.id }, { type: 'plant', plot: 4, crop: seed.crop, at: T0 }, { type: 'harvest', plot: 4, at: T0 + growMs(seed.crop), day: DAY }];
  const undo = [], shots = [];
  for (const cmd of steps) { shots.push(JSON.stringify(store.state)); const r = store.dispatch(cmd); assert.ok(r.ok, r.reason); undo.push(r.inverse); }
  assert.equal(cropCount(store.state, seed.crop), 1);
  while (undo.length) { assert.ok(store.dispatch(undo.pop()).ok); assert.equal(JSON.stringify(store.state), shots.pop()); }
  assert.deepEqual(inverseOf(createFarmState()).type, 'setFarm');
});

test('setFarm: 맞지 않는 기록은 받지 않는다', () => {
  const state = createFarmState(), base = { type: 'setFarm', seeds: {}, plots: state.plots, crops: {}, day: null, picked: [], made: {} };
  assert.ok(validate(state, base).ok);
  for (const bad of [
    { seeds: { turnip: 0 } }, { seeds: { corn: 1 } }, { seeds: { turnip: 1.5 } }, { seeds: [] },
    { plots: [] }, { plots: [...state.plots, null] }, { plots: state.plots.map((p, i) => (i ? p : { crop: 'turnip' })) },
    { plots: state.plots.map((p, i) => (i ? p : { crop: 'turnip', at: -1 })) }, { plots: state.plots.map((p, i) => (i ? p : { crop: 'turnip', at: T0, extra: 1 })) },
    { crops: { turnip: { count: 0, first: DAY } } }, { crops: { turnip: { count: 1, first: '어제' } } }, { crops: { corn: { count: 1, first: DAY } } },
    { day: DAY, picked: ['0:m99'] }, { day: null, picked: ['0:m0'] }, { day: DAY, picked: 'x' },
  ]) assert.equal(validate(state, { ...base, ...bad }).ok, false, JSON.stringify(bad));
  assert.equal(validate(state, { type: 'water' }).reason, '모르는 명령입니다');
  assert.equal(validate(state, null).ok, false);
});

test('저장: 적었다가 되읽으면 같은 기록이다', () => {
  const store = createFarmStore();
  const [a, b] = seedsForDay(DAY, 5);
  store.dispatch({ type: 'pickSeed', day: DAY, id: a.id }); store.dispatch({ type: 'pickSeed', day: DAY, id: b.id });
  store.dispatch({ type: 'plant', plot: 2, crop: a.crop, at: T0 });
  const back = parseFarm(serializeFarm(store.state));
  assert.ok(back.ok); assert.equal(back.dropped, 0);
  assert.deepEqual(back.state, store.state);
  assert.equal(back.state.version, FARM_VERSION);
});

test('저장: 맞지 않는 항목만 걸러 내고 나머지는 남긴다', () => {
  const good = seedsForDay(DAY, 0)[0].id;
  const text = JSON.stringify({ format: 'farm-log', version: 1, seeds: { turnip: 2, corn: 5, sunflower: -1 },
    plots: [{ crop: 'turnip', at: T0 }, { crop: 'corn', at: T0 }, null, 'x', null, null, { crop: 'turnip', at: T0 }],
    crops: { strawberry: { count: 3, first: DAY }, turnip: { count: 'many', first: DAY } }, day: DAY, picked: [good, '0:m99', good] });
  const r = parseFarm(text);
  assert.ok(r.ok);
  assert.deepEqual(r.state.seeds, { turnip: 2 });
  assert.deepEqual(r.state.plots, [{ crop: 'turnip', at: T0 }, null, null, null, null, null]);
  assert.deepEqual(r.state.crops, { strawberry: { count: 3, first: DAY } });
  assert.deepEqual(r.state.picked, [good]);
  assert.ok(r.dropped >= 6, String(r.dropped));
  const noDay = parseFarm(JSON.stringify({ format: 'farm-log', version: 1, seeds: { turnip: 1 }, plots: [], crops: {}, day: '어제', picked: ['0:m0'] }));
  assert.ok(noDay.ok); assert.equal(noDay.state.day, null); assert.deepEqual(noDay.state.picked, []); assert.equal(seedCount(noDay.state, 'turnip'), 1);
});

test('저장: 읽을 수 없는 글자, 다른 형식, 더 새로운 판', () => {
  assert.equal(parseFarm('{깨진').ok, false);
  assert.equal(parseFarm('null').ok, false);
  assert.equal(parseFarm(JSON.stringify({ format: 'gather-log', version: 1 })).ok, false);
  const newer = parseFarm(JSON.stringify({ format: 'farm-log', version: FARM_VERSION + 1, seeds: {}, plots: [], crops: {}, day: null, picked: [] }));
  assert.equal(newer.ok, false); assert.equal(newer.newer, true);
});

test('저장기: 처음에는 빈 기록, 깨진 기록은 옆에 남기고, 더 새로운 판은 덮지 않는다', () => {
  const storage = memory(), saver = createFarmSaver(storage);
  assert.equal(FARM_KEY, 'maeul:farming');
  assert.deepEqual(saver.load().state, createFarmState());
  const state = withSeeds('sunflower', 3);
  assert.ok(saver.save(state));
  assert.deepEqual(saver.load().state, state);
  storage.setItem(FARM_KEY, '{깨진');
  assert.equal(saver.load().ok, false);
  assert.equal(storage.getItem(`${FARM_KEY}:broken`), '{깨진');
  const newer = JSON.stringify({ format: 'farm-log', version: FARM_VERSION + 1 });
  storage.setItem(FARM_KEY, newer);
  assert.equal(saver.load().newer, true);
  assert.equal(saver.save(state), false);
  assert.equal(storage.getItem(FARM_KEY), newer);
  assert.ok(saver.newerStored());
  assert.equal(createFarmSaver(null).load(), null);
  assert.equal(createFarmSaver(null).save(state), false);
});

test('남은 시간 글: 분은 올려 세고, 한 시간부터는 시간과 분으로 적는다', async () => {
  const { leftText } = await import('../src/farming-ui.js');
  assert.equal(leftText(0), '곧');
  assert.equal(leftText(1), '1분');
  assert.equal(leftText(60000), '1분');
  assert.equal(leftText(60001), '2분');
  assert.equal(leftText(growMs('turnip')), '10분');
  assert.equal(leftText(growMs('strawberry')), '1시간');
  assert.equal(leftText(growMs('strawberry') + 1), '1시간 1분');
  assert.equal(leftText(growMs('sunflower')), '3시간');
});

test('규칙 쪽 농사 파일은 three.js 를 부르지 않는다', async () => {
  // farm-goods.js 는 test/farm-goods.test.mjs 가 본다
  const { readFileSync } = await import('node:fs');
  for (const name of ['farming.js', 'farming-ui.js', 'farming-play.js']) {
    const text = readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/three\.js'|from 'three'/.test(text), name);
  }
});

// 거둔 수가 n 인 상태
function withCrops(counts, made = {}) {
  const base = createFarmState();
  const crops = Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, { count: n, first: DAY }]));
  const cmd = { type: 'setFarm', seeds: {}, plots: base.plots, crops, day: null, picked: [], made };
  assert.ok(validate(base, cmd).ok);
  return apply(base, cmd);
}

test('만들기: 드는 작물은 지금 있는 작물이고, 모자라면 만들 수 없다', () => {
  assert.ok(MAKE_ORDER.length >= 3);
  for (const item of MAKE_ORDER) {
    const cost = Object.entries(MAKES[item].cost);
    const fish = Object.entries(MAKES[item].fish || {});
    // 드는 것이 하나는 있다. 작물 없이 낚은 물고기만 드는 것도 있다(2026-12-22)
    assert.ok(cost.length + fish.length >= 1 && cost.every(([crop, n]) => CROP_ORDER.includes(crop) && Number.isInteger(n) && n >= 1), item);
    assert.ok(MAKES[item].label && [...cost.map(([crop]) => CROPS[crop].label), ...fish.map(([id]) => id)].length >= 1);
    for (const [crop] of cost) assert.ok(makeCostText(item).includes(CROPS[crop].label), item);
  }
  const empty = createFarmState();
  assert.equal(validate(empty, { type: 'make', item: 'turnip_basket' }).ok, false);
  assert.equal(validate(empty, { type: 'make', item: 'cake' }).ok, false);
  assert.match(makeCheck(withCrops({ turnip: 2 }), 'turnip_basket').reason, /순무 3개가 필요합니다 \(가진 것 2개\)/);
});

test('만들기: 만든 수가 늘고 가진 작물이 준다. 거둔 수는 그대로다. 되돌리면 전과 같다', () => {
  const before = withCrops({ turnip: 7, sunflower: 1 });
  assert.ok(validate(before, { type: 'make', item: 'turnip_basket' }).ok);
  const back = inverseOf(before, { type: 'make', item: 'turnip_basket' });
  const once = apply(before, { type: 'make', item: 'turnip_basket' });
  assert.equal(madeCount(once, 'turnip_basket'), 1);
  assert.equal(cropCount(once, 'turnip'), 7);
  assert.equal(cropLeft(once, 'turnip'), 4);
  assert.deepEqual(before.made, {}); // 받은 상태는 고치지 않는다
  const twice = apply(once, { type: 'make', item: 'turnip_basket' });
  assert.equal(cropLeft(twice, 'turnip'), 1);
  assert.equal(validate(twice, { type: 'make', item: 'turnip_basket' }).ok, false);
  assert.deepEqual(makeSpend(twice.made), { turnip: 6 });
  assert.ok(validate(twice, { type: 'make', item: 'sunflower_vase' }).ok);
  assert.ok(validate(once, back).ok);
  assert.deepEqual(apply(once, back), before);
});

test('만들기 기록: 거둔 수보다 많이 쓴 기록은 받지 않는다', () => {
  const state = createFarmState();
  const cmd = (made, crops) => ({ type: 'setFarm', seeds: {}, plots: state.plots, crops, day: null, picked: [], made });
  const two = { turnip: { count: 5, first: DAY } };
  assert.ok(validate(state, cmd({ turnip_basket: 1 }, two)).ok);
  assert.equal(validate(state, cmd({ turnip_basket: 2 }, two)).ok, false);
  assert.equal(validate(state, cmd({ cake: 1 }, two)).ok, false);
  assert.equal(validate(state, cmd({ turnip_basket: 0 }, two)).ok, false);
  assert.equal(validate(state, cmd(undefined, two)).ok, false);
});

test('저장: 1판 기록은 만든 것이 빈 기록으로 읽힌다. 2판은 만든 수가 남는다', () => {
  const v1 = parseFarm(JSON.stringify({ format: 'farm-log', version: 1, seeds: { turnip: 2 }, plots: PLOTS.map(() => null), crops: { turnip: { count: 4, first: DAY } }, day: null, picked: [] }));
  assert.ok(v1.ok);
  assert.equal(v1.dropped, 0);
  assert.equal(v1.state.version, FARM_VERSION);
  assert.deepEqual(v1.state.made, {});
  assert.equal(cropCount(v1.state, 'turnip'), 4);
  assert.equal(seedCount(v1.state, 'turnip'), 2);
  const made = apply(v1.state, { type: 'make', item: 'turnip_basket' });
  const again = parseFarm(serializeFarm(made));
  assert.ok(again.ok);
  assert.equal(again.dropped, 0);
  assert.deepEqual(again.state, made);
});

test('저장: 맞지 않는 만든 수는 거둔 수로 감당되는 만큼만 남긴다', () => {
  const text = JSON.stringify({ format: 'farm-log', version: 2, seeds: {}, plots: PLOTS.map(() => null),
    crops: { turnip: { count: 4, first: DAY } }, day: null, picked: [], made: { turnip_basket: 3, cake: 2, sunflower_vase: 1 } });
  const r = parseFarm(text);
  assert.ok(r.ok);
  assert.deepEqual(r.state.made, { turnip_basket: 1 });
  assert.ok(r.dropped >= 3);
  const none = parseFarm(JSON.stringify({ format: 'farm-log', version: 2, seeds: {}, plots: PLOTS.map(() => null), crops: {}, day: null, picked: [], made: 'x' }));
  assert.ok(none.ok);
  assert.deepEqual(none.state.made, {});
  assert.equal(none.dropped, 1);
});

// ---- 낚시와 농사 잇기 (2026-12-17 사용자 결정): 낚은 물고기가 함께 드는 것 ----
test('조림: 순무 2개와 낚은 고등어 1마리가 든다. 고등어가 모자라면 어디서 낚는지 알린다', () => {
  assert.deepEqual([MAKES.mackerel_stew.cost, MAKES.mackerel_stew.fish, MAKES.mackerel_stew.noShare], [{ turnip: 2 }, { mackerel: 1 }, true]);
  assert.deepEqual([makeCheck(withCrops({ turnip: 1 }), 'mackerel_stew', { mackerel: 1 }).lack, makeCheck(withCrops({ turnip: 2 }), 'mackerel_stew').lack], ['crop', 'fish']);
  assert.equal(makeCostText('mackerel_stew'), '순무 2개, 고등어 1마리');
  assert.equal(makeCostText('turnip_basket'), '순무 3개');
  const state = withCrops({ turnip: 2 });
  assert.match(makeCheck(state, 'mackerel_stew').reason, /^고등어 1마리가 필요합니다 \(가진 것 0마리\) · 바다에서 낚습니다$/);
  assert.match(makeCheck(state, 'mackerel_stew', { crucian: 9 }).reason, /고등어 1마리가 필요합니다/);
  assert.ok(makeCheck(state, 'mackerel_stew', { mackerel: 1 }).ok);
  assert.match(makeCheck(withCrops({ turnip: 1 }), 'mackerel_stew', { mackerel: 3 }).reason, /순무 2개가 필요합니다 \(가진 것 1개\)/);
  assert.equal(validate(state, { type: 'make', item: 'mackerel_stew' }).ok, false, '낚은 수 없이는 만들지 못한다');
  assert.ok(validate(state, { type: 'make', item: 'mackerel_stew', caught: { mackerel: 1 } }).ok);
  for (const caught of [{ mackerel: -1 }, { mackerel: 1.5 }, { shark: 1 }, [1], 'x', 3]) {
    assert.equal(validate(state, { type: 'make', item: 'mackerel_stew', caught }).ok, false, JSON.stringify(caught));
  }
  assert.ok(validate(withCrops({ turnip: 3 }), { type: 'make', item: 'turnip_basket', caught: {} }).ok, '물고기가 들지 않는 것은 낚은 수와 상관없다');
});
test('조림: 만들면 순무와 고등어가 함께 준다. 낚은 수 자체는 이 기록에 없다. 되돌리면 전과 같다', () => {
  const before = withCrops({ turnip: 7 }), caught = { mackerel: 2, goby: 5 };
  const cmd = { type: 'make', item: 'mackerel_stew', caught };
  const back = inverseOf(before, cmd);
  const once = apply(before, cmd);
  assert.deepEqual(once.made, { mackerel_stew: 1 });
  assert.deepEqual([cropLeft(once, 'turnip'), cropCount(once, 'turnip'), fishLeft(once, caught, 'mackerel'), fishLeft(once, caught, 'goby')], [5, 7, 1, 5]);
  assert.deepEqual([fishSpend(once.made), makeSpend(once.made)], [{ mackerel: 1 }, { turnip: 2 }]);
  assert.equal(JSON.stringify(once).includes('caught'), false, '낚은 수를 농사 기록에 옮겨 적지 않는다');
  const twice = apply(once, cmd);
  assert.equal(fishLeft(twice, caught, 'mackerel'), 0);
  assert.match(validate(twice, cmd).reason, /고등어 1마리가 필요합니다 \(가진 것 0마리\)/);
  assert.ok(validate(twice, { ...cmd, caught: { mackerel: 3 } }).ok, '더 낚으면 다시 만든다');
  // 순무는 바구니와 조림이 함께 쓴다
  assert.deepEqual(makeSpend(apply(twice, { type: 'make', item: 'turnip_basket' }).made), { turnip: 7 });
  assert.equal(validate(twice, { type: 'make', item: 'turnip_basket' }).ok, true);
  assert.equal(validate(apply(twice, { type: 'make', item: 'turnip_basket' }), { ...cmd, caught: { mackerel: 9 } }).ok, false);
  assert.ok(validate(once, back).ok);
  assert.deepEqual(apply(once, back), before);
  // 낚시 기록이 줄어도(다른 기기, 지운 기록) 가진 수는 0 아래로 가지 않는다
  assert.equal(fishLeft(twice, {}, 'mackerel'), 0);
  assert.equal(fishLeft(twice, null, 'mackerel'), 0);
});
test('수확 안내: 고등어와 순무를 얻는 순서가 어느 쪽이든 마지막 재료를 얻으면 조림을 알린다', () => {
  const fish = { mackerel: 1 };
  // 고등어를 먼저 낚고 순무를 하나씩 거둔다
  assert.deepEqual(harvestHint(withCrops({ turnip: 1 }), 'turnip', fish), { ready: [], near: { item: 'mackerel_stew', left: 1 } });
  assert.deepEqual(harvestHint(withCrops({ turnip: 2 }), 'turnip', fish), { ready: ['mackerel_stew'] });
  // 둘 다 만들 수 있으면 둘 다 알린다(차례는 만들기 목록의 차례)
  assert.deepEqual(harvestHint(withCrops({ turnip: 3 }), 'turnip', fish), { ready: ['turnip_basket', 'mackerel_stew'] });
  // 고등어가 없으면 전과 같이 바구니만 본다
  assert.deepEqual(harvestHint(withCrops({ turnip: 1 }), 'turnip'), { ready: [], near: { item: 'turnip_basket', left: 2 } });
  assert.deepEqual(harvestHint(withCrops({ turnip: 2 }), 'turnip', {}), { ready: [], near: { item: 'turnip_basket', left: 1 } });
  assert.deepEqual(harvestHint(withCrops({ turnip: 3 }), 'turnip', { goby: 4 }), { ready: ['turnip_basket'] });
  // 물고기가 들지 않는 작물은 그대로다
  assert.deepEqual(harvestHint(withCrops({ strawberry: 1 }), 'strawberry', fish), { ready: [], near: { item: 'berry_basket', left: 1 } });
  assert.deepEqual(harvestHint(withCrops({ sunflower: 1 }), 'sunflower', fish), { ready: ['sunflower_vase'] });
});
test('수확 안내: 이미 조림에 쓴 순무와 고등어는 세지 않는다. 다시 채우면 다시 알린다', () => {
  // 조림을 한 번 만든 뒤(순무 2개와 고등어 1마리를 씀)
  const once = apply(withCrops({ turnip: 2 }), { type: 'make', item: 'mackerel_stew', caught: { mackerel: 1 } });
  assert.deepEqual(harvestHint(once, 'turnip', { mackerel: 1 }), { ready: [], near: { item: 'turnip_basket', left: 3 } }, '고등어를 다 썼으면 조림을 알리지 않는다');
  assert.deepEqual(harvestHint(once, 'turnip', { mackerel: 2 }), { ready: [], near: { item: 'mackerel_stew', left: 2 } }, '한 마리 더 낚아 두었으면 조림이 가깝다');
  // 순무 4개를 거둔 기록에서 조림을 한 번 만들면 순무 2개가 남는다
  const more = apply(withCrops({ turnip: 4 }), { type: 'make', item: 'mackerel_stew', caught: { mackerel: 1 } });
  assert.deepEqual(harvestHint(more, 'turnip', { mackerel: 2 }), { ready: ['mackerel_stew'] });
  assert.deepEqual(harvestHint(more, 'turnip', { mackerel: 1 }), { ready: [], near: { item: 'turnip_basket', left: 1 } });
  // 두 번 만든 뒤에도 같다
  const twice = apply(more, { type: 'make', item: 'mackerel_stew', caught: { mackerel: 2 } });
  assert.deepEqual(harvestHint(twice, 'turnip', { mackerel: 3 }), { ready: [], near: { item: 'mackerel_stew', left: 2 } });
  assert.deepEqual(harvestHint(apply(withCrops({ turnip: 6 }), { type: 'make', item: 'mackerel_stew', caught: { mackerel: 3 } }), 'turnip', { mackerel: 3 }), { ready: ['turnip_basket', 'mackerel_stew'] });
});
test('조림: 낚시 기록에서 낚은 수만 뽑는다. 모르는 물고기와 틀린 수는 뺀다', () => {
  assert.deepEqual(caughtFrom({ mackerel: { best: 30, first: DAY, count: 2 }, goby: { best: 9, first: DAY, count: 1 }, shark: { count: 4 }, carp: { count: 0 }, porgy: { count: 'x' } }), { mackerel: 2, goby: 1 });
  for (const bad of [null, undefined, [], 'x', 3]) assert.deepEqual(caughtFrom(bad), {});
});
test('저장: 3판 기록은 지금 판으로 그대로 읽힌다. 만든 조림은 순무가 감당되는 만큼 남는다', () => {
  const text = (version, made, turnip = 7) => JSON.stringify({ format: 'farm-log', version, seeds: { turnip: 1 }, plots: PLOTS.map(() => null),
    crops: { turnip: { count: turnip, first: DAY } }, day: null, picked: [], made, shareDay: null, shares: [] });
  const v3 = parseFarm(text(3, { turnip_basket: 1 }));
  assert.deepEqual([v3.ok, v3.dropped, v3.state.version, v3.state.made, v3.state.seeds], [true, 0, FARM_VERSION, { turnip_basket: 1 }, { turnip: 1 }]);
  const made = apply(v3.state, { type: 'make', item: 'mackerel_stew', caught: { mackerel: 1 } });
  const again = parseFarm(serializeFarm(made));
  assert.deepEqual([again.ok, again.dropped], [true, 0]);
  assert.deepEqual(again.state, made);
  assert.deepEqual(again.state.made, { turnip_basket: 1, mackerel_stew: 1 });
  assert.equal(JSON.parse(serializeFarm(made)).version, FARM_VERSION);
  // 순무가 모자라게 적힌 기록: 바구니를 먼저 세고 남는 순무만큼만 조림을 남긴다
  const short = parseFarm(text(4, { turnip_basket: 1, mackerel_stew: 3 }, 6));
  assert.deepEqual([short.ok, short.state.made], [true, { turnip_basket: 1, mackerel_stew: 1 }]);
  assert.ok(short.dropped >= 1);
});

// ---- 나눔 바구니 (2026-12-16 사용자 결정) ----
const ROOM = 'Room0000000000000001';
test('나눔: 받는 씨앗은 그것을 만드는 데 든 작물의 씨앗이고, 만들지 않는 것에서는 받지 못한다', () => {
  assert.deepEqual(SHARE_MAKES.map(shareCrop), ['turnip', 'strawberry', 'sunflower']);
  for (const item of SHARE_MAKES) assert.ok(CROPS[shareCrop(item)]);
  assert.equal(shareCrop('mackerel_stew'), null, '조림에서는 씨앗을 받지 않는다');
  assert.equal(validate(createFarmState(), { type: 'takeShare', day: DAY, key: shareKey(ROOM, 'wind', '2'), item: 'mackerel_stew' }).ok, false);
  assert.equal(shareCrop('stool'), null);
  assert.equal(shareCrop('toString'), null);
  const key = shareKey(ROOM, 'wind', '2');
  assert.equal(shareCheck(createFarmState(), DAY, key, 'stool').ok, false);
  assert.equal(shareCheck(createFarmState(), DAY, key, 'berry_basket').crop, 'strawberry');
});
test('나눔: 씨앗이 하나 늘고 받은 표시가 남는다. 같은 바구니에서는 그날 다시 받지 못한다. 되돌리면 전과 같다', () => {
  const store = createFarmStore();
  const before = JSON.stringify(store.state), key = shareKey(ROOM, 'wind', '2');
  const done = store.dispatch({ type: 'takeShare', day: DAY, key, item: 'turnip_basket' });
  assert.equal(done.ok, true);
  assert.equal(seedCount(store.state, 'turnip'), 1);
  assert.deepEqual(sharedOn(store.state, DAY), [key]);
  // 거둔 수, 만든 수, 밭, 주운 자리는 그대로다
  assert.deepEqual([store.state.crops, store.state.made, store.state.day, store.state.picked], [{}, {}, null, []]);
  const again = store.dispatch({ type: 'takeShare', day: DAY, key, item: 'turnip_basket' });
  assert.equal(again.ok, false);
  assert.match(again.reason, /내일 다시/);
  assert.equal(shareCheck(store.state, DAY, key, 'turnip_basket').again, true);
  // 다른 바구니(다른 칸, 다른 표식, 다른 쉼터)에서는 받는다
  assert.equal(store.can({ type: 'takeShare', day: DAY, key: shareKey(ROOM, 'wind', '3'), item: 'turnip_basket' }).ok, true);
  assert.equal(store.can({ type: 'takeShare', day: DAY, key: shareKey(ROOM, 'moon', '2'), item: 'sunflower_vase' }).ok, true);
  assert.equal(store.can({ type: 'takeShare', day: DAY, key: shareKey('Room0000000000000002', 'wind', '2'), item: 'turnip_basket' }).ok, true);
  assert.equal(store.dispatch(done.inverse).ok, true);
  assert.equal(JSON.stringify(store.state), before);
});
test('나눔: 날이 바뀌면 같은 바구니에서 다시 받고, 그날의 표시만 남는다', () => {
  const store = createFarmStore(), key = shareKey(ROOM, 'star', '0');
  assert.equal(store.dispatch({ type: 'takeShare', day: DAY, key, item: 'sunflower_vase' }).ok, true);
  assert.equal(store.dispatch({ type: 'takeShare', day: DAY, key: shareKey(ROOM, 'star', '1'), item: 'sunflower_vase' }).ok, true);
  assert.equal(store.dispatch({ type: 'takeShare', day: '2026-12-17', key, item: 'sunflower_vase' }).ok, true);
  assert.equal(seedCount(store.state, 'sunflower'), 3);
  assert.equal(store.state.shareDay, '2026-12-17');
  assert.deepEqual(store.state.shares, [key]);
  assert.deepEqual(sharedOn(store.state, DAY), []);
});
test('나눔: 하루에 정한 번수까지만 받는다', () => {
  const store = createFarmStore();
  const keys = ['tree', 'wind', 'star', 'moon'].flatMap((mark) => ['0', '1'].map((slot) => shareKey(ROOM, mark, slot)));
  assert.ok(keys.length > SHARE_LIMIT);
  for (const key of keys.slice(0, SHARE_LIMIT)) assert.equal(store.dispatch({ type: 'takeShare', day: DAY, key, item: 'berry_basket' }).ok, true);
  const over = store.dispatch({ type: 'takeShare', day: DAY, key: keys[SHARE_LIMIT], item: 'berry_basket' });
  assert.equal(over.ok, false);
  assert.match(over.reason, new RegExp(`${SHARE_LIMIT}번`));
  assert.equal(shareCheck(store.state, DAY, keys[SHARE_LIMIT], 'berry_basket').full, true);
  assert.equal(seedCount(store.state, 'strawberry'), SHARE_LIMIT);
  assert.equal(store.can({ type: 'takeShare', day: '2026-12-17', key: keys[SHARE_LIMIT], item: 'berry_basket' }).ok, true);
});
test('나눔: 맞지 않는 날짜, 바구니, 종류는 받지 않는다', () => {
  const state = createFarmState(), key = shareKey(ROOM, 'wind', '2');
  const bad = [
    { day: '어제', key, item: 'turnip_basket' }, { day: DAY, key: 'wind:2', item: 'turnip_basket' },
    { day: DAY, key: shareKey(ROOM, 'sun', '2'), item: 'turnip_basket' }, { day: DAY, key: shareKey(ROOM, 'wind', '6'), item: 'turnip_basket' },
    { day: DAY, key: shareKey('짧은방', 'wind', '2'), item: 'turnip_basket' }, { day: DAY, key: 7, item: 'turnip_basket' },
    { day: DAY, key, item: 'campfire' }, { day: DAY, key },
  ];
  for (const cmd of bad) assert.equal(validate(state, { type: 'takeShare', ...cmd }).ok, false, JSON.stringify(cmd));
  // setFarm 도 맞지 않는 표시는 받지 않는다
  const base = { type: 'setFarm', seeds: {}, plots: PLOTS.map(() => null), crops: {}, day: null, picked: [], made: {} };
  assert.equal(validate(state, base).ok, true); // 표시가 없으면 비운 것으로 본다
  assert.equal(validate(state, { ...base, shareDay: DAY, shares: [key] }).ok, true);
  assert.equal(validate(state, { ...base, shareDay: null, shares: [key] }).ok, false);
  assert.equal(validate(state, { ...base, shareDay: DAY, shares: [key, key] }).ok, false);
  assert.equal(validate(state, { ...base, shareDay: DAY, shares: ['x'] }).ok, false);
  assert.equal(validate(state, { ...base, shareDay: DAY, shares: Array.from({ length: SHARE_LIMIT + 1 }, (_, i) => shareKey(ROOM, ['tree', 'wind'][i % 2], String(i % 6))) }).ok, false);
});
test('저장: 2판 기록은 나눠 받은 표시가 빈 기록으로 읽히고 나머지는 그대로다. 3판은 표시가 남는다', () => {
  const v2 = parseFarm(JSON.stringify({ format: 'farm-log', version: 2, seeds: { turnip: 2 }, plots: PLOTS.map((_, i) => (i === 1 ? { crop: 'turnip', at: T0 } : null)),
    crops: { turnip: { count: 4, first: DAY } }, day: null, picked: [], made: { turnip_basket: 1 } }));
  assert.equal(v2.ok, true);
  assert.equal(v2.dropped, 0);
  assert.equal(v2.state.version, FARM_VERSION);
  assert.deepEqual([v2.state.shareDay, v2.state.shares], [null, []]);
  assert.deepEqual([v2.state.seeds, v2.state.made, v2.state.crops.turnip.count, v2.state.plots[1]], [{ turnip: 2 }, { turnip_basket: 1 }, 4, { crop: 'turnip', at: T0 }]);
  const store = createFarmStore(v2.state), key = shareKey(ROOM, 'moon', '5');
  assert.equal(store.dispatch({ type: 'takeShare', day: DAY, key, item: 'turnip_basket' }).ok, true);
  const back = parseFarm(serializeFarm(store.state));
  assert.equal(back.ok, true);
  assert.equal(back.dropped, 0);
  assert.deepEqual(back.state, store.state);
  assert.deepEqual(sharedOn(back.state, DAY), [key]);
});
test('저장: 맞지 않는 나눠 받은 표시는 그것만 걸러 낸다', () => {
  const key = shareKey(ROOM, 'tree', '0');
  const text = (extra) => JSON.stringify({ format: 'farm-log', version: 3, seeds: { turnip: 1 }, plots: PLOTS.map(() => null), crops: {}, day: null, picked: [], made: {}, ...extra });
  const mixed = parseFarm(text({ shareDay: DAY, shares: [key, 'x', key, 5] }));
  assert.equal(mixed.ok, true);
  assert.ok(mixed.dropped > 0);
  assert.deepEqual([mixed.state.shareDay, mixed.state.shares, mixed.state.seeds], [DAY, [key], { turnip: 1 }]);
  const noDay = parseFarm(text({ shareDay: '어제', shares: [key] }));
  assert.equal(noDay.ok, true);
  assert.deepEqual([noDay.state.shareDay, noDay.state.shares, noDay.state.seeds], [null, [], { turnip: 1 }]);
  const odd = parseFarm(text({ shareDay: DAY, shares: 'x' }));
  assert.equal(odd.ok, true);
  assert.deepEqual([odd.state.shareDay, odd.state.shares], [DAY, []]);
});

test('모든 작물은 30초 뒤 싹이 나며 원래 수확 시각은 그대로다', () => {
  for (const crop of CROP_ORDER) {
    const p = { crop, at: T0 };
    assert.equal(plotGrowth(p, T0 + 29999).stage, 0);
    assert.equal(plotGrowth(p, T0 + 30000).stage, 1);
    assert.equal(plotGrowth(p, T0 + growMs(crop) - 1).ripe, false);
    assert.equal(plotGrowth(p, T0 + growMs(crop)).ripe, true);
  }
});

// ---- 씨앗 받기 (2026-12-20, 13단계 "농사의 깊이"의 첫 조각) ----
test('씨앗 받기: 거둔 작물 하나로 그 작물의 씨앗 둘을 받는다. 거둔 수는 그대로이고 가진 것만 준다', () => {
  assert.equal(SEED_YIELD, 2);
  const before = withCrops({ turnip: 3, sunflower: 1 });
  assert.deepEqual(seedCheck(before, 'turnip'), { ok: true, seeds: 2 });
  const once = apply(before, { type: 'saveSeed', crop: 'turnip' });
  assert.deepEqual([seedCount(once, 'turnip'), seededCount(once, 'turnip'), cropLeft(once, 'turnip'), cropCount(once, 'turnip')], [2, 1, 2, 3]);
  assert.deepEqual([seedCount(before, 'turnip'), seededCount(before, 'turnip')], [0, 0], '받은 상태는 고치지 않는다');
  assert.deepEqual([seedCount(once, 'sunflower'), cropLeft(once, 'sunflower')], [0, 1], '다른 작물은 그대로다');
  // 받은 씨앗은 바로 심을 수 있다
  const planted = apply(once, { type: 'plant', plot: 0, crop: 'turnip', at: 1000 });
  assert.deepEqual([seedCount(planted, 'turnip'), planted.plots[0]], [1, { crop: 'turnip', at: 1000 }]);
  // 되돌리면 전과 같다
  const store = createFarmStore(before);
  const r = store.dispatch({ type: 'saveSeed', crop: 'turnip' });
  assert.ok(r.ok);
  assert.ok(store.dispatch(r.inverse).ok);
  assert.deepEqual(store.state, before);
});
test('씨앗 받기: 가진 것이 없거나 모르는 작물이면 받지 못한다. 만드는 데 쓴 것은 다시 쓰지 못한다', () => {
  assert.match(validate(createFarmState(), { type: 'saveSeed', crop: 'turnip' }).reason, /^씨앗을 받으려면 순무 1개가 필요합니다$/);
  assert.match(validate(createFarmState(), { type: 'saveSeed', crop: 'sunflower' }).reason, /해바라기 1송이가 필요합니다/);
  for (const crop of ['wheat', '', null, 3, 'constructor', '__proto__']) assert.equal(validate(withCrops({ turnip: 5 }), { type: 'saveSeed', crop }).ok, false, String(crop));
  // 순무 3개로 바구니를 만들면 씨앗으로 돌릴 순무가 없다
  const basket = apply(withCrops({ turnip: 3 }), { type: 'make', item: 'turnip_basket' });
  assert.equal(validate(basket, { type: 'saveSeed', crop: 'turnip' }).ok, false);
  // 씨앗으로 돌린 순무는 만드는 데 쓰지 못한다(순무 3개 가운데 하나를 돌리면 바구니가 안 된다)
  const back = apply(withCrops({ turnip: 3 }), { type: 'saveSeed', crop: 'turnip' });
  assert.equal(validate(back, { type: 'make', item: 'turnip_basket' }).ok, false);
  assert.ok(validate(back, { type: 'make', item: 'mackerel_stew', caught: { mackerel: 1 } }).ok, '남은 둘로 조림은 된다');
  assert.deepEqual(harvestHint(back, 'turnip', { mackerel: 1 }), { ready: ['mackerel_stew'] });
  // 가진 것을 모두 돌리면 더 돌리지 못한다
  let all = withCrops({ turnip: 2 });
  all = apply(apply(all, { type: 'saveSeed', crop: 'turnip' }), { type: 'saveSeed', crop: 'turnip' });
  assert.deepEqual([seedCount(all, 'turnip'), cropLeft(all, 'turnip'), validate(all, { type: 'saveSeed', crop: 'turnip' }).ok], [4, 0, false]);
});
test('저장: 4판 기록은 씨앗으로 돌린 수를 비운 기록으로 읽힌다. 돌린 수는 감당되는 만큼만 남는다', () => {
  const text = (version, extra = {}) => JSON.stringify({ format: 'farm-log', version, seeds: { turnip: 1 }, plots: PLOTS.map(() => null),
    crops: { turnip: { count: 6, first: DAY } }, day: null, picked: [], made: { turnip_basket: 1 }, shareDay: null, shares: [], ...extra });
  const v4 = parseFarm(text(4));
  assert.deepEqual([v4.ok, v4.dropped, v4.state.version, v4.state.seeded, v4.state.made, cropLeft(v4.state, 'turnip')], [true, 0, FARM_VERSION, {}, { turnip_basket: 1 }, 3]);
  // 돌린 뒤 저장하고 다시 읽으면 같다
  const back = apply(v4.state, { type: 'saveSeed', crop: 'turnip' });
  const again = parseFarm(serializeFarm(back));
  assert.deepEqual([again.ok, again.dropped], [true, 0]);
  assert.deepEqual(again.state, back);
  assert.deepEqual([again.state.seeded, again.state.seeds, JSON.parse(serializeFarm(back)).version], [{ turnip: 1 }, { turnip: 3 }, FARM_VERSION]);
  // 감당되지 않게 적힌 기록: 바구니(순무 3개)를 먼저 세고 남는 셋까지만 돌린 것으로 남긴다. 모르는 작물과 틀린 수는 뺀다
  const over = parseFarm(text(5, { seeded: { turnip: 9, wheat: 2, strawberry: 1, sunflower: -1 } }));
  assert.deepEqual([over.ok, over.state.seeded, cropLeft(over.state, 'turnip')], [true, { turnip: 3 }, 0]);
  assert.ok(over.dropped >= 3);
  for (const seeded of [[1], 'x', 3]) { const r = parseFarm(text(5, { seeded })); assert.deepEqual([r.ok, r.state.seeded], [true, {}]); assert.ok(r.dropped >= 1); }
  // 기록 바꾸기 명령: 돌린 수와 만드는 데 쓴 수를 더해 거둔 수를 넘으면 받지 않는다
  const base = { type: 'setFarm', seeds: {}, plots: PLOTS.map(() => null), crops: { turnip: { count: 4, first: DAY } }, day: null, picked: [], made: { turnip_basket: 1 } };
  assert.ok(validate(createFarmState(), base).ok, '돌린 수가 없는 명령은 비운 것으로 본다');
  assert.ok(validate(createFarmState(), { ...base, seeded: { turnip: 1 } }).ok);
  for (const seeded of [{ turnip: 2 }, { turnip: 0 }, { wheat: 1 }, { strawberry: 1 }, [1]]) assert.equal(validate(createFarmState(), { ...base, seeded }).ok, false, JSON.stringify(seeded));
  // 더 새로운 판은 읽지 않는다
  assert.equal(parseFarm(text(FARM_VERSION + 1)).newer, true);
});

// ---- 만들 것과 모자란 재료 (2026-12-22, 로드맵 13단계) ----
const harvested = (counts, extra = {}) => ({ ...createFarmState(), crops: Object.fromEntries(Object.entries(counts).map(([crop, count]) => [crop, { count, first: DAY }])), ...extra });

test('만들 것: 드는 재료마다 드는 수, 가진 수, 모자란 수를 모두 알린다. 처음 모자란 것 하나에서 멈추지 않는다', () => {
  const needs = makeNeeds(harvested({ turnip: 1 }), 'mackerel_stew', {});
  assert.equal(needs.ok, false);
  assert.deepEqual(needs.parts.map((p) => [p.kind, p.id, p.need, p.have, p.short]), [['crop', 'turnip', 2, 1, 1], ['fish', 'mackerel', 1, 0, 1]]);
  assert.equal(makeNeeds(harvested({ turnip: 2 }), 'mackerel_stew', { mackerel: 1 }).ok, true);
  assert.equal(makeNeeds(createFarmState(), '없는것'), null);
  assert.equal(makeNeeds(createFarmState(), 'toString'), null);
  // makeCheck 와 답이 같다: 만드는 것마다, 재료가 있고 없는 여러 기록에서
  for (const state of [createFarmState(), harvested({ turnip: 3 }), harvested({ turnip: 5, strawberry: 2, sunflower: 1 }), harvested({ turnip: 5 }, { made: { turnip_basket: 1 }, seeded: { turnip: 1 } })]) {
    for (const caught of [null, {}, { mackerel: 1 }, { mackerel: 3 }]) {
      for (const item of MAKE_ORDER) assert.equal(makeNeeds(state, item, caught).ok, makeCheck(state, item, caught).ok, `${item} ${JSON.stringify(caught)}`);
    }
  }
});

test('만들 것: 이미 만드는 데 쓴 작물과 물고기, 씨앗으로 돌린 작물은 가진 수에서 뺀다', () => {
  const state = harvested({ turnip: 7 }, { made: { turnip_basket: 1, mackerel_stew: 1 }, seeded: { turnip: 1 } });
  // 순무 7 − 바구니 3 − 조림 2 − 씨앗 1 = 1, 고등어 2 − 조림 1 = 1
  const stew = makeNeeds(state, 'mackerel_stew', { mackerel: 2 });
  assert.deepEqual(stew.parts.map((p) => [p.id, p.have, p.short]), [['turnip', 1, 1], ['mackerel', 1, 0]]);
  assert.deepEqual(makeNeeds(state, 'turnip_basket', { mackerel: 2 }).parts.map((p) => [p.have, p.short]), [[1, 2]]);
});

test('만들 것: 재료를 하나라도 얻어 본 것만 얻어 본 것으로 친다. 다 써서 가진 것이 없어도 얻어 본 것이다', () => {
  const plan = makePlan(harvested({ turnip: 3 }, { made: { turnip_basket: 1 } }), {});
  assert.deepEqual(plan.rows.map((row) => [row.item, row.seen]), [['turnip_basket', true], ['berry_basket', false], ['sunflower_vase', false], ['mackerel_stew', true], ['crucian_stew', true], ['porgy_grill', false], ['medaka_bowl', false]]);
  assert.deepEqual(makePlan(createFarmState(), { mackerel: 1 }).rows.filter((row) => row.seen).map((row) => row.item), ['mackerel_stew']);
  assert.deepEqual(makePlan(createFarmState(), null).rows.filter((row) => row.seen), []);
  // 씨앗만 주운 것은 얻어 본 재료가 아니다
  assert.equal(makePlan({ ...createFarmState(), seeds: { turnip: 2 } }).rows.some((row) => row.seen), false);
});

test('만들 것: 지금 만들 수 있는 것들이 같은 재료를 두고 겨루면 알린다. 넉넉하면 알리지 않고, 어느 것도 가리지 않는다', () => {
  const four = makePlan(harvested({ turnip: 4 }), { mackerel: 1 });
  assert.deepEqual(four.rows.filter((row) => row.ok).map((row) => row.item), ['turnip_basket', 'mackerel_stew']);
  assert.deepEqual(four.contested, [{ kind: 'crop', id: 'turnip', have: 4, need: 5, items: ['turnip_basket', 'mackerel_stew'] }]);
  assert.deepEqual(makePlan(harvested({ turnip: 5 }), { mackerel: 1 }).contested, []);
  // 하나만 만들 수 있을 때는 겨루는 것이 아니다(순무 2개: 조림만, 순무 3개에 고등어 없음: 바구니만)
  assert.deepEqual(makePlan(harvested({ turnip: 2 }), { mackerel: 1 }).contested, []);
  assert.deepEqual(makePlan(harvested({ turnip: 3 }), {}).contested, []);
  // 서로 다른 재료가 드는 것끼리는 겨루지 않는다
  assert.deepEqual(makePlan(harvested({ turnip: 3, strawberry: 2, sunflower: 1 }), {}).contested, []);
});

test('만들 것: 살펴보는 것만으로는 기록이 바뀌지 않는다', () => {
  const state = harvested({ turnip: 4 }, { made: { turnip_basket: 1 } }), before = JSON.stringify(state), caught = { mackerel: 1 };
  makePlan(state, caught); makeNeeds(state, 'mackerel_stew', caught);
  assert.equal(JSON.stringify(state), before);
  assert.deepEqual(caught, { mackerel: 1 });
});

test('만들 것: 재료를 글로 적는다', () => {
  assert.equal(partText({ kind: 'crop', id: 'turnip', need: 3 }), '순무 3개');
  assert.equal(partText({ kind: 'crop', id: 'sunflower', need: 1 }), '해바라기 1송이');
  assert.equal(partText({ kind: 'fish', id: 'mackerel', need: 1 }, 2), '고등어 2마리');
  assert.equal(partAmount({ kind: 'fish', id: 'mackerel', need: 1 }, 0), '0마리');
});

// ---- 붕어찜 (2026-12-22 사용자 결정 "붕어찜 추가", 13단계, 농사 기록 6판) ----
test('붕어찜: 순무 2개와 연못에서 낚은 붕어 1마리로 만든다. 씨앗은 나눠 주지 않는다', () => {
  assert.deepEqual(MAKE_ORDER.slice(0, 5), ['turnip_basket', 'berry_basket', 'sunflower_vase', 'mackerel_stew', 'crucian_stew']);
  assert.deepEqual(MAKES.crucian_stew, { label: '붕어찜', cost: { turnip: 2 }, fish: { crucian: 1 }, noShare: true });
  assert.equal(makeCostText('crucian_stew'), '순무 2개, 붕어 1마리');
  assert.equal(SHARE_MAKES.includes('crucian_stew'), false);
  assert.equal(SHELTER_MAKES.includes('crucian_stew'), true, '공동 쉼터에도 놓는다(2026-12-22)');
  assert.equal(shareCrop('crucian_stew'), null);
  const state = harvested({ turnip: 2 });
  assert.equal(makeCheck(state, 'crucian_stew', {}).reason, '붕어 1마리가 필요합니다 (가진 것 0마리) · 연못에서 낚습니다');
  assert.equal(makeCheck(state, 'crucian_stew', { mackerel: 3 }).ok, false, '다른 물고기로는 만들지 못한다');
  assert.equal(makeCheck(harvested({ turnip: 1 }), 'crucian_stew', { crucian: 1 }).ok, false);
  const cmd = { type: 'make', item: 'crucian_stew', caught: { crucian: 1 } };
  assert.ok(validate(state, cmd).ok);
  const made = apply(state, cmd);
  assert.deepEqual([made.made, cropLeft(made, 'turnip'), cropCount(made, 'turnip'), fishLeft(made, { crucian: 1 }, 'crucian')], [{ crucian_stew: 1 }, 0, 2, 0]);
  assert.equal(validate(made, cmd).ok, false, '쓴 붕어와 순무로는 다시 만들지 못한다');
  // 되돌리면 전과 같다
  assert.deepEqual(apply(made, inverseOf(state, cmd)), state);
  // 조림과 찜은 물고기를 따로 센다
  assert.deepEqual(fishSpend({ mackerel_stew: 2, crucian_stew: 1 }), { mackerel: 2, crucian: 1 });
});

test('붕어찜: 순무를 두고 바구니·조림과 겨루면 알리고, 거둘 때의 안내에도 든다', () => {
  const both = { mackerel: 1, crucian: 1 };
  // 순무 4개: 조림과 찜은 함께 되지만 바구니까지는 안 된다
  const four = makePlan(harvested({ turnip: 4 }), both);
  assert.deepEqual(four.rows.filter((row) => row.ok).map((row) => row.item), ['turnip_basket', 'mackerel_stew', 'crucian_stew']);
  assert.deepEqual(four.contested, [{ kind: 'crop', id: 'turnip', have: 4, need: 7, items: ['turnip_basket', 'mackerel_stew', 'crucian_stew'] }]);
  assert.deepEqual(makePlan(harvested({ turnip: 7 }), both).contested, []);
  // 붕어만 낚았으면 찜만 얻어 본 것이다
  assert.deepEqual(makePlan(createFarmState(), { crucian: 2 }).rows.filter((row) => row.seen).map((row) => row.item), ['crucian_stew']);
  assert.deepEqual(harvestHint(harvested({ turnip: 2 }), 'turnip', { crucian: 1 }), { ready: ['crucian_stew'] });
  assert.deepEqual(harvestHint(harvested({ turnip: 3 }), 'turnip', both), { ready: ['turnip_basket', 'mackerel_stew', 'crucian_stew'] });
});

test('저장: 5판 기록은 그대로 지금 판으로 읽힌다. 만든 붕어찜은 저장하고 다시 읽어도 남고, 더 새로운 판은 읽지 않는다', () => {
  const text = (version, extra = {}) => JSON.stringify({ format: 'farm-log', version, seeds: { turnip: 1 }, plots: PLOTS.map(() => null),
    crops: { turnip: { count: 7, first: DAY } }, day: null, picked: [], made: { turnip_basket: 1 }, shareDay: null, shares: [], seeded: { turnip: 1 }, ...extra });
  const v5 = parseFarm(text(5));
  assert.deepEqual([v5.ok, v5.dropped, v5.state.version, v5.state.made, v5.state.seeded, v5.state.seeds, cropLeft(v5.state, 'turnip')], [true, 0, FARM_VERSION, { turnip_basket: 1 }, { turnip: 1 }, { turnip: 1 }, 3]);
  const made = apply(v5.state, { type: 'make', item: 'crucian_stew', caught: { crucian: 1 } });
  const saved = serializeFarm(made);
  assert.equal(JSON.parse(saved).version, FARM_VERSION);
  const again = parseFarm(saved);
  assert.deepEqual([again.ok, again.dropped], [true, 0]);
  assert.deepEqual(again.state, made);
  assert.deepEqual(again.state.made, { turnip_basket: 1, crucian_stew: 1 });
  // 1판부터의 옛 기록도 끝까지 옮겨진다
  const v1 = parseFarm(JSON.stringify({ format: 'farm-log', version: 1, seeds: { turnip: 2 }, plots: PLOTS.map(() => null), crops: { turnip: { count: 2, first: DAY } }, day: null, picked: [] }));
  assert.deepEqual([v1.ok, v1.state.version, v1.state.seeds, cropCount(v1.state, 'turnip')], [true, FARM_VERSION, { turnip: 2 }, 2]);
  // 순무가 감당되지 않게 적힌 찜은 감당되는 만큼만 남긴다. 만든 것을 먼저 센다: 바구니 3개를 빼고 남는 순무 4개로 찜 둘. 그러면 씨앗으로 돌린 것은 남지 못한다
  const over = parseFarm(text(6, { made: { turnip_basket: 1, crucian_stew: 4 } }));
  assert.deepEqual([over.ok, over.state.made, over.state.seeded, cropLeft(over.state, 'turnip')], [true, { turnip_basket: 1, crucian_stew: 2 }, {}, 0]);
  assert.ok(over.dropped >= 2);
  assert.equal(parseFarm(text(FARM_VERSION + 1)).newer, true);
});

// ---- 낚은 물고기만으로 만드는 것 (2026-12-22 사용자 결정 "요리 추가", 13단계, 농사 기록 7판) ----
test('구이와 어항: 작물 없이 낚은 물고기만으로 만든다. 씨앗은 나눠 주지 않는다', () => {
  assert.ok(FARM_VERSION >= 7);
  assert.deepEqual([...MAKE_ORDER], ['turnip_basket', 'berry_basket', 'sunflower_vase', 'mackerel_stew', 'crucian_stew', 'porgy_grill', 'medaka_bowl']);
  assert.deepEqual(MAKES.porgy_grill, { label: '감성돔 구이', cost: {}, fish: { porgy: 1 }, noShare: true });
  assert.deepEqual(MAKES.medaka_bowl, { label: '송사리 어항', cost: {}, fish: { medaka: 3 }, noShare: true });
  assert.deepEqual([makeCostText('porgy_grill'), makeCostText('medaka_bowl')], ['감성돔 1마리', '송사리 3마리']);
  for (const item of ['porgy_grill', 'medaka_bowl']) assert.deepEqual([SHARE_MAKES.includes(item), shareCrop(item)], [false, null]);
  // 밭을 한 번도 가꾸지 않은 기록에서 만든다
  const empty = createFarmState();
  assert.equal(makeCheck(empty, 'porgy_grill', {}).reason, '감성돔 1마리가 필요합니다 (가진 것 0마리) · 바다에서 낚습니다');
  assert.equal(makeCheck(empty, 'medaka_bowl', { medaka: 2 }).reason, '송사리 3마리가 필요합니다 (가진 것 2마리) · 연못에서 낚습니다');
  assert.equal(validate(empty, { type: 'make', item: 'porgy_grill' }).ok, false, '낚은 수를 싣지 않으면 만들지 못한다');
  const grill = { type: 'make', item: 'porgy_grill', caught: { porgy: 1 } };
  const bowl = { type: 'make', item: 'medaka_bowl', caught: { medaka: 7 } };
  assert.ok(validate(empty, grill).ok && validate(empty, bowl).ok);
  const one = apply(empty, grill);
  assert.deepEqual([one.made, one.crops, one.seeds], [{ porgy_grill: 1 }, {}, {}]);
  assert.equal(validate(one, grill).ok, false, '쓴 감성돔으로는 다시 만들지 못한다');
  assert.deepEqual(apply(one, inverseOf(empty, grill)), empty);
  // 송사리 7마리로 어항 둘까지. 셋째는 모자란다
  const two = apply(apply(empty, bowl), bowl);
  assert.deepEqual([two.made, fishLeft(two, { medaka: 7 }, 'medaka'), validate(two, bowl).ok], [{ medaka_bowl: 2 }, 1, false]);
  assert.deepEqual(fishSpend({ medaka_bowl: 2, porgy_grill: 1, crucian_stew: 1 }), { medaka: 6, porgy: 1, crucian: 1 });
  assert.deepEqual(makeSpend({ medaka_bowl: 2, porgy_grill: 1 }), {}, '작물은 쓰지 않는다');
});

test('구이와 어항: 수첩의 만들 것은 낚아 본 것만 적고, 작물을 거둘 때의 안내에는 들지 않는다', () => {
  const plan = makePlan(createFarmState(), { medaka: 1 });
  assert.deepEqual(plan.rows.filter((row) => row.seen).map((row) => [row.item, row.ok]), [['medaka_bowl', false]]);
  assert.deepEqual(makeNeeds(createFarmState(), 'medaka_bowl', { medaka: 1 }).parts, [{ kind: 'fish', id: 'medaka', need: 3, have: 1, seen: true, short: 2 }]);
  assert.deepEqual(makePlan(createFarmState(), { medaka: 3, porgy: 1 }).rows.filter((row) => row.ok).map((row) => row.item), ['porgy_grill', 'medaka_bowl']);
  assert.deepEqual(makePlan(createFarmState(), { medaka: 3, porgy: 1 }).contested, [], '서로 다른 물고기라 겨루지 않는다');
  assert.deepEqual(harvestHint(harvested({ turnip: 3 }), 'turnip', { porgy: 1, medaka: 3 }), { ready: ['turnip_basket'] });
});

test('저장: 6판 기록은 그대로 7판으로 읽힌다. 작물 없이 만든 것은 저장하고 다시 읽어도 남는다', () => {
  const text = (version, made) => JSON.stringify({ format: 'farm-log', version, seeds: {}, plots: PLOTS.map(() => null),
    crops: { turnip: { count: 2, first: DAY } }, day: null, picked: [], made, shareDay: null, shares: [], seeded: {} });
  const v6 = parseFarm(text(6, { crucian_stew: 1 }));
  assert.deepEqual([v6.ok, v6.dropped, v6.state.version, v6.state.made], [true, 0, FARM_VERSION, { crucian_stew: 1 }]);
  const made = apply(apply(v6.state, { type: 'make', item: 'porgy_grill', caught: { porgy: 1 } }), { type: 'make', item: 'medaka_bowl', caught: { medaka: 3 } });
  const again = parseFarm(serializeFarm(made));
  assert.deepEqual([again.ok, again.dropped, JSON.parse(serializeFarm(made)).version], [true, 0, FARM_VERSION]);
  assert.deepEqual(again.state, made);
  assert.deepEqual(again.state.made, { crucian_stew: 1, porgy_grill: 1, medaka_bowl: 1 });
  // 거둔 것이 하나도 없는 기록에서도 물고기만으로 만든 것은 남는다
  const none = parseFarm(JSON.stringify({ format: 'farm-log', version: 7, seeds: {}, plots: PLOTS.map(() => null), crops: {}, day: null, picked: [], made: { medaka_bowl: 2 }, shareDay: null, shares: [], seeded: {} }));
  assert.deepEqual([none.ok, none.dropped, none.state.made], [true, 0, { medaka_bowl: 2 }]);
  assert.equal(parseFarm(text(FARM_VERSION + 1, {})).newer, true);
});
