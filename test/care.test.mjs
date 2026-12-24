// 농원(16단계)의 규칙과 기록: 세 가지 돌봄, 오래 쉬었을 때, 가진 수, 되돌리기, 저장
import test from 'node:test';
import assert from 'node:assert/strict';
import * as care from '../src/care.js';
import { PRICES, balance, priceOf } from '../src/market.js';
import { inCommons, areaAt, nearCommonSolid, COMMON_PATHS } from '../src/commons.js';
import { SEASONS } from '../src/season.js';
import { PARTS } from '../src/parts.js';
import { giftKind, giftInfo, bondPoints, giftsOf } from '../src/neighbors.js';

const H = care.HOUR, T0 = Date.parse('2026-12-24T03:00:00Z'), DAY = '2026-12-24', NEXT = '2026-12-25', R = 0.34;
const deep = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') deep(v); return Object.freeze(o); };
const run = (state, ...cmds) => cmds.reduce((s, cmd) => { const v = care.validate(s, cmd); assert.equal(v.ok, true, JSON.stringify([cmd, v])); return care.apply(deep(s), cmd); }, state);
const withGot = (got, more = {}) => ({ ...care.createCareState(), got: Object.fromEntries(Object.entries(got).map(([k, n]) => [k, { count: n, first: DAY }])), ...more });
const refuse = (state, cmd, why) => { const v = care.validate(state, cmd); assert.equal(v.ok, false, JSON.stringify(cmd)); if (why) assert.match(v.reason, why); };

test('농원 자료: 거두는 것은 값과 이름이 있고, 만드는 것은 집에만 놓는 부품과 이름이 같다', () => {
  for (const id of care.YIELD_ORDER) { assert.ok(PRICES[id] >= 1, id); assert.equal(giftKind(id), 'care'); assert.equal(giftInfo(id).label, care.YIELDS[id].label); }
  for (const id of care.CARE_MAKE_ORDER) { assert.equal(PARTS[id]?.care, id, id); assert.equal(PARTS[id].label, care.CARE_MAKES[id].label); assert.ok(PARTS[id].bounds && !PARTS[id].made && !PARTS[id].good); }
  assert.deepEqual(Object.values(PARTS).filter((p) => p.care).length, care.CARE_MAKE_ORDER.length);
  assert.ok(SEASONS.every((s) => care.HIVE_ORDER.includes(care.BEST_SPOT[s])));
});
test('농원 자리: 모두 농원 안이고, 설 자리는 막히지 않으며, 양은 막힌 것과 길에서 떨어져 서성인다', () => {
  const spots = [...care.TREE_SPOTS, ...Object.values(care.HIVE_SPOTS)];
  for (const p of spots) {
    assert.equal(areaAt(p.x, p.z), 'orchard'); assert.equal(areaAt(p.stand.x, p.stand.z), 'orchard'); assert.ok(nearCommonSolid(p.x, p.z, 0));
    assert.ok(!nearCommonSolid(p.stand.x, p.stand.z, R + 0.05), JSON.stringify(p)); assert.ok(Math.hypot(p.x - p.stand.x, p.z - p.stand.z) < 2.1);
  }
  const lanes = COMMON_PATHS.flat();
  for (const { spots: list } of care.SHEEP) for (const [i, a] of list.entries()) {
    const b = list[(i + 1) % list.length];
    for (let k = 0; k <= 10; k++) { const x = a.x + (b.x - a.x) * k / 10, z = a.z + (b.z - a.z) * k / 10; assert.ok(inCommons(x, z) && !nearCommonSolid(x, z, 0.7), `${x},${z}`); assert.ok(lanes.every(([lx, lz]) => Math.hypot(lx - x, lz - z) > 1.6)); }
  }
});
test('사과: 때를 고른다. 붉으면 둘, 더 두면 넷이고 아무리 오래 두어도 줄지 않는다', () => {
  let s = care.createCareState();
  assert.deepEqual(care.treeGrowth(s, 0, T0), { stage: 2, count: 2, left: Infinity }, '처음 온 날에도 딸 것이 있다');
  s = run(s, { type: 'pickApple', tree: 0, at: T0, day: DAY }); assert.equal(care.careLeft(s, 'apple'), 2);
  for (const [h, stage, n] of [[0, 0, 0], [2, 1, 0], [3.99, 1, 0], [4, 2, 2], [9.9, 2, 2], [10, 3, 4], [24 * 365, 3, 4]]) { const g = care.treeGrowth(s, 0, T0 + h * H); assert.deepEqual([g.stage, g.count], [stage, n], `${h}시간`); }
  refuse(s, { type: 'pickApple', tree: 0, at: T0 + 3 * H, day: DAY }, /아직/);
  assert.equal(care.treeGrowth(s, 0, T0 - 9 * H).stage, 0, '기기 시계를 되돌리면 막 딴 것으로 본다');
  assert.equal(care.treeGrowth(s, 1, T0).count, 2, '나무마다 따로 자란다');
  s = run(s, { type: 'pickApple', tree: 0, at: T0 + 10 * H, day: NEXT }); assert.deepEqual(s.got.apple, { count: 6, first: DAY });
  for (const bad of [{ tree: 3 }, { tree: -1 }, { tree: 0.5 }, { at: NaN }, { day: '2026-13-01' }]) refuse(s, { type: 'pickApple', tree: 1, at: T0, day: DAY, ...bad });
});
test('꿀: 자리를 고른다. 그 철에 벌이 많이 모이는 자리면 더 차고, 꿀이 찼을 때는 옮기지 못한다', () => {
  for (const season of SEASONS) {
    const bees = care.HIVE_ORDER.map((id) => care.beesAt(id, season)), best = care.HIVE_ORDER[bees.indexOf(Math.max(...bees))];
    assert.equal(bees.filter((n) => n === Math.max(...bees)).length, 1, '벌이 많은 자리가 하나라 눈으로 가려진다');
    for (const spot of care.HIVE_ORDER) { const s = run({ ...care.createCareState(), hive: { spot, at: T0 } }, { type: 'takeHoney', at: T0 + 6 * H, day: DAY, season }); assert.equal(care.careLeft(s, 'honey'), spot === best ? 3 : 2, `${season} ${spot}`); }
  }
  let s = care.createCareState();
  refuse(s, { type: 'moveHive', spot: 'apple', at: T0 }, /먼저 떠/);
  s = run(s, { type: 'takeHoney', at: T0, day: DAY, season: 'autumn' }, { type: 'moveHive', spot: 'flower', at: T0 + H });
  assert.deepEqual(s.hive, { spot: 'flower', at: T0 + H });
  refuse(s, { type: 'moveHive', spot: 'flower', at: T0 + 2 * H }); refuse(s, { type: 'moveHive', spot: 'toString', at: T0 + 2 * H });
  refuse(s, { type: 'takeHoney', at: T0 + 6.9 * H, day: DAY, season: 'spring' }, /아직/); refuse(s, { type: 'takeHoney', at: T0 + 9 * H, day: DAY, season: '여름' });
});
test('양: 손으로 빗는다. 하루 한 번 빗어 준 날만큼 털이 늘고, 빗지 않아도 하나는 깎는다', () => {
  let s = run(care.createCareState(), { type: 'brush', sheep: 0, day: DAY });
  refuse(s, { type: 'brush', sheep: 0, day: DAY }, /오늘은 이미/);
  assert.equal(care.sheepGrowth(s, 0, T0, DAY).count, 2); assert.equal(care.sheepGrowth(s, 1, T0, DAY).count, 1);
  s = run(s, { type: 'brush', sheep: 0, day: NEXT }, { type: 'brush', sheep: 0, day: '2026-12-26' }); assert.equal(care.sheepGrowth(s, 0, T0, '2026-12-26').count, 5, '사흘을 빗어도 다섯까지다');
  s = run(s, { type: 'shear', sheep: 0, at: T0, day: '2026-12-26' }, { type: 'shear', sheep: 1, at: T0, day: '2026-12-26' }); assert.equal(care.careLeft(s, 'wool'), 6);
  assert.ok(care.WOOL.by[2] / 2 > care.WOOL.by[1], '이틀 빗어 깎는 것이 날마다 깎는 것보다 많다');
  assert.deepEqual(s.sheep[0], { at: T0, brushed: 0, last: '2026-12-26' }); refuse(s, { type: 'brush', sheep: 0, day: '2026-12-26' });
  refuse(s, { type: 'shear', sheep: 0, at: T0 + 19 * H, day: '2026-12-27' }, /짧/); assert.equal(care.sheepGrowth(s, 0, T0 + 900 * H, '2027-02-01').ready, true);
});
test('가진 수: 만들고 건네고 판 것은 두 번 쓰지 못한다. 잎전은 다른 기록과 합쳐 센다', () => {
  let s = withGot({ apple: 6, honey: 2, wool: 4 });
  s = run(s, { type: 'make', item: 'apple_pie' }, { type: 'give', who: 'haesol', id: 'apple', day: DAY }, { type: 'sell', id: 'apple', n: 2, day: DAY });
  assert.deepEqual([care.careLeft(s, 'apple'), care.careLeft(s, 'honey'), s.earned], [1, 1, priceOf('apple', DAY) * 2]);
  refuse(s, { type: 'make', item: 'apple_basket' }, /사과 3개가 필요/); refuse(s, { type: 'make', item: 'honey_pot' }, /꿀 2병이 필요/);
  refuse(s, { type: 'sell', id: 'apple', n: 2, day: DAY }); refuse(s, { type: 'give', who: 'haesol', id: 'honey', day: DAY }, /이미/); refuse(s, { type: 'sell', id: 'turnip', n: 1, day: DAY });
  refuse({ ...s, earned: Number.MAX_SAFE_INTEGER }, { type: 'sell', id: 'wool', n: 1, day: DAY });
  assert.equal(balance({ earned: 5, spent: 3 }, { earned: 2 }, s), 4 + s.earned); assert.equal(balance({ earned: 5, spent: 3 }, null, undefined), 2);
  assert.equal(bondPoints(null, 'haesol', giftsOf('haesol', {}, {}, s.gifts)), 2, '좋아하는 것이라 둘만큼 가까워진다');
});
test('되돌리기: 어느 명령이든 그 전의 기록 그대로 돌아간다', () => {
  const s = withGot({ apple: 9, honey: 3, wool: 5 }, { hive: { spot: 'wood', at: T0 } });
  for (const cmd of [{ type: 'pickApple', tree: 2, at: T0, day: DAY }, { type: 'takeHoney', at: T0 + 7 * H, day: DAY, season: 'winter' }, { type: 'moveHive', spot: 'apple', at: T0 + H }, { type: 'brush', sheep: 1, day: DAY }, { type: 'shear', sheep: 1, at: T0, day: DAY },
    { type: 'make', item: 'wool_rug' }, { type: 'give', who: 'dani', id: 'honey', day: DAY }, { type: 'sell', id: 'wool', n: 3, day: DAY }]) {
    const store = care.createCareStore(s), r = store.dispatch(cmd); assert.ok(r.ok, cmd.type); assert.notDeepEqual(store.state, s, cmd.type);
    assert.ok(store.dispatch(r.inverse).ok); assert.deepEqual(store.state, s, cmd.type);
  }
  refuse(s, { type: '없음' }); refuse(s, null);
  refuse(s, { ...care.inverseOf(s), made: { apple_basket: 4 } }); refuse(s, { ...care.inverseOf(s), trees: [0] }); refuse(s, { ...care.inverseOf(s), sheep: [{ at: 0, brushed: 1, last: null }, s.sheep[1]] });
});
test('저장: 그대로 되읽고, 깨진 항목만 거르며, 더 새로운 판은 덮어쓰지 않는다', () => {
  const s = run(withGot({ apple: 6, honey: 2, wool: 4 }), { type: 'make', item: 'apple_pie' }, { type: 'give', who: 'dani', id: 'honey', day: DAY }, { type: 'sell', id: 'wool', n: 1, day: DAY }, { type: 'brush', sheep: 0, day: DAY });
  const back = care.parseCare(care.serializeCare(s)); assert.deepEqual([back.ok, back.dropped], [true, 0]); assert.deepEqual(back.state, s);
  const raw = JSON.parse(care.serializeCare(s));
  const mend = (more) => care.parseCare(JSON.stringify({ ...raw, ...more }));
  let r = mend({ trees: ['x', T0], hive: { spot: '집', at: 1 }, made: { apple_pie: 99, 없음: 1 } }); assert.ok(r.ok && r.dropped >= 4); assert.deepEqual(r.state.trees, [0, T0, 0]); assert.equal(r.state.made.apple_pie, 2, '거둔 수로 감당되는 만큼만'); assert.equal(care.careLeft(r.state, 'honey'), 0);
  r = mend({ got: { apple: { count: -1, first: DAY } } }); assert.ok(r.ok); assert.deepEqual([r.state.made, r.state.sold, r.state.gifts], [{}, {}, {}]);
  for (const text of ['', '{', 'null', '[]', '{"format":"farm-log","version":1}']) assert.equal(care.parseCare(text).ok, false, text);
  const map = new Map(), storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }, saver = care.createCareSaver(storage);
  assert.deepEqual(saver.load().state, care.createCareState()); assert.ok(saver.save(s)); assert.deepEqual(saver.load().state, s);
  map.set(care.CARE_KEY, '깨짐'); assert.equal(saver.load().ok, false); assert.equal(map.get(`${care.CARE_KEY}:broken`), '깨짐');
  const newer = JSON.stringify({ ...raw, version: care.CARE_VERSION + 1 }); map.set(care.CARE_KEY, newer); assert.equal(saver.load().newer, true); assert.equal(saver.save(s), false); assert.equal(map.get(care.CARE_KEY), newer);
});
test('손으로 빗기: 몸 위를 문지른 만큼 세고, 단추만 눌러도 끝난다', () => {
  let b = care.startBrush(); const at = (x, y = 0) => ({ x, y });
  assert.equal(care.brushMove(b, at(0), at(0)), b); assert.equal(care.brushMove(b, at(-1), at(1)), b, '건너뛴 것은 세지 않는다'); assert.equal(care.brushMove(b, at(1.2), at(1)), b, '몸 밖은 세지 않는다'); assert.equal(care.brushMove(b, null, at(1)), b); assert.equal(care.brushMove(b, at(NaN), at(0)), b);
  let n = 0; while (!b.done && n < 100) { b = care.brushMove(b, at(n % 2 ? 0.4 : -0.4), at(n % 2 ? -0.4 : 0.4)); n++; } assert.equal(n, 12); assert.equal(care.brushProgress(b), 1); assert.equal(care.brushTap(b), b);
  let t = care.startBrush(), k = 0; while (!t.done && k < 100) { t = care.brushTap(t); k++; } assert.equal(k, 6);
});
test('앞선 시계로 거둔 자리: 시계를 바로잡으면 지금으로 당겨 다시 자란다', () => {
  const now = Date.parse('2026-12-24T03:00:00Z'), late = now + 400 * 24 * care.HOUR, base = care.createCareState();
  assert.equal(care.settleClock(base, now), null); assert.equal(care.settleClock(base, NaN), null);
  assert.equal(care.settleClock({ ...base, trees: [now + 30000, 0, 0] }, now), null, '작은 흔들림은 그대로 둔다');
  const state = { ...base, trees: [late, now - care.HOUR, 0], hive: { spot: 'wood', at: late }, sheep: [{ at: late, brushed: 1, last: '2026-12-24' }, base.sheep[1]] }, cmd = care.settleClock(state, now);
  assert.ok(care.validate(state, cmd).ok); const next = care.apply(state, cmd);
  assert.deepEqual([next.trees, next.hive.at, next.sheep[0]], [[now, now - care.HOUR, 0], now, { at: now, brushed: 1, last: '2026-12-24' }]);
  assert.equal(care.treeGrowth(state, 0, now + 365 * 24 * care.HOUR).count, 0); assert.equal(care.treeGrowth(next, 0, now + 4 * care.HOUR).count, 2); assert.equal(care.settleClock(next, now), null);
  assert.deepEqual(care.apply(next, care.inverseOf(state)), state);
});
test('몇 항목만 걸러 낸 기록도 원문을 옆에 남긴다', () => {
  const map = new Map(), storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
  const text = JSON.stringify({ ...JSON.parse(care.serializeCare(care.createCareState())), got: { apple: { count: 3, first: '2026-12-24' }, pear: { count: 1, first: '2026-12-24' } } });
  map.set(care.CARE_KEY, text); const r = care.createCareSaver(storage).load();
  assert.deepEqual([r.ok, r.dropped, r.state.got.apple.count, map.get(care.CARE_KEY + ':dropped')], [true, 1, 3, text]);
});
