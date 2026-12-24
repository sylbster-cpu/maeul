// 느티 장터의 규칙(2026-12-24, 15단계): 값, 좌판, 팔기, 사기, 답례, 옛 기록 읽기
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRICES, PRICE_IDS, HOME_PRICE_IDS, SHOP, SHOP_IDS, STALL, WANTED, WANTED_TIMES, KEEPSAKES, GOODS, THANKS, wantedOn, stallOn, priceOf, balance, buyCheck, thanksReady, goodsHold, trimSold, trimGoods, goodCount } from '../src/market.js';
import * as farm from '../src/farming.js';
import * as gather from '../src/gathering.js';
import { GIFT_ORDER, NEIGHBORS, BONDS } from '../src/neighbors.js';
import { NEIGHBOR_IDS } from '../src/gifts.js';
import { thanksLine, speechPages } from '../src/neighbor-talk.js';
import { PARTS, GOOD_PARTS, MADE_PARTS } from '../src/parts.js';
import { GOOD_MODELS, buildGood, buildStall } from '../src/market-model.js';
import { madeCounts, madeHint, checkMadeCommands } from '../src/farm-goods.js';
import { createState, createStore, seatSpots, seatApproach } from '../src/state.js';
import { serialize, parse } from '../src/save.js';
import { SHELTER_KINDS } from '../src/shelter-state.js';
import { FACILITIES, PLAZA_STOPS } from '../src/village-life-rules.js';
import { areaAt, nearCommonSolid } from '../src/commons.js';
import * as THREE from '../src/three.js';

const DAY = '2026-12-24', NEXT = '2026-12-25';
const days = (n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${DAY}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10));
const farmWith = (more = {}) => ({ ...farm.createFarmState(), crops: { turnip: { count: 10, first: '2026-12-01' }, strawberry: { count: 2, first: '2026-12-02' } }, ...more });
const gatherWith = (more = {}) => ({ ...gather.createGatherState(), log: { pinecone: { best: 5, first: '2026-12-01', count: 6 } }, ...more });
const deep = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') deep(v); return Object.freeze(o); };
const reread = (state) => farm.parseFarm(farm.serializeFarm(state));

test('자료: 값은 거두고 낚고 줍는 모든 것에 있고, 물건은 부품·그림과 이름이 같다', () => {
  assert.deepEqual([...PRICE_IDS].sort(), [...GIFT_ORDER].sort());
  assert.ok(Object.values(PRICES).every((n) => Number.isSafeInteger(n) && n >= 1) && Object.values(SHOP).every((n) => Number.isSafeInteger(n) && n >= 1));
  assert.deepEqual([...GOOD_PARTS], [...GOODS]); assert.deepEqual([...GOOD_MODELS], [...GOODS]);
  for (const id of GOODS) { assert.equal(PARTS[id].good, id); assert.ok(PARTS[id].label && PARTS[id].bounds && !PARTS[id].model && !PARTS[id].made); assert.ok(!MADE_PARTS.includes(id)); assert.ok(!SHELTER_KINDS.includes(id), `${id} 는 집에만 놓는다(서버 규칙이 모른다)`); }
  assert.deepEqual(Object.keys(KEEPSAKES), [...NEIGHBOR_IDS]);
  assert.ok(Object.values(KEEPSAKES).every((id) => !SHOP_IDS.includes(id)), '주민이 주는 것은 팔지 않는다');
});
test('그림: 부품에 적은 크기 안에 들고, 놓인 칸을 넘지 않는다', () => {
  for (const id of GOODS) {
    const model = buildGood(id), box = new THREE.Box3().setFromObject(model), { bounds: b, scale = 1, size } = PARTS[id], E = 0.005;
    for (const [axis, i] of [['x', 0], ['y', 1], ['z', 2]]) assert.ok(box.min[axis] >= b.min[i] - E && box.max[axis] <= b.max[i] + E, `${id} ${axis} ${box.min[axis]} ${box.max[axis]}`);
    for (const [axis, i] of [['x', 0], ['z', 2]]) assert.ok(Math.max(-box.min[axis], box.max[axis]) * scale <= size[i ? 1 : 0] / 2 + E, `${id} ${axis} 칸을 넘는다`);
    assert.ok(model.children.length <= 3, `${id} 는 세 번 안에 그린다`);
  }
  const stall = buildStall(null); stall.setStall(['lantern', 'sotdae', 'jar_stand']); let draws = 0; stall.group.traverse((o) => { if (o.isMesh) draws++; }); assert.ok(draws <= 7, `좌판 ${draws}`);
  // 평상에는 두 자리가 있고 앞에 설 수 있다
  const obj = { part: 'low_bench', x: 4, y: 4, rot: 0 }, spots = seatSpots(obj);
  assert.equal(spots.length, 2); for (const s of spots) assert.ok(seatApproach(obj, s));
});
test('오늘의 장터: 날짜만으로 정해지고, 물건은 이틀이면 모두 한 번 나온다', () => {
  const seen = new Set(), sets = new Set();
  for (const day of days(120)) {
    const w = wantedOn(day), s = stallOn(day);
    assert.deepEqual(wantedOn(day), w); assert.deepEqual(stallOn(day), s);
    assert.equal(new Set(w).size, WANTED); assert.ok(w.every((id) => HOME_PRICE_IDS.includes(id))); assert.equal(new Set(s).size, STALL); assert.ok(s.every((id) => SHOP_IDS.includes(id)));
    w.forEach((id) => seen.add(id)); sets.add([...s].sort().join());
    for (const id of PRICE_IDS) assert.equal(priceOf(id, day), PRICES[id] * (w.includes(id) ? WANTED_TIMES : 1));
  }
  assert.equal(seen.size, HOME_PRICE_IDS.length, '모든 종류가 언젠가는 두 배가 된다'); assert.ok(sets.size > 6, `늘 같은 셋이 아니다 ${sets.size}`);
  // 오늘과 내일의 셋은 늘 다르다("날마다 바뀝니다")
  const year = days(730); for (let i = 1; i < year.length; i++) assert.notDeepEqual([...stallOn(year[i])].sort(), [...stallOn(year[i - 1])].sort(), year[i]);
  // 어느 날부터 세어도 사흘 안에 모든 물건을 만난다
  const all = days(40); for (let i = 0; i + 2 < all.length; i++) assert.equal(new Set([0, 1, 2].flatMap((k) => stallOn(all[i + k]))).size, SHOP_IDS.length, all[i]);
  assert.equal(priceOf('rock', DAY), 0); assert.equal(priceOf('toString', DAY), 0);
});
test('팔기의 값 검사: 놓은 수가 이상하거나 잎전이 셀 수 있는 수를 넘으면 팔지 않는다', () => {
  for (const bad of [-5, 'x', 1.5, NaN]) assert.equal(gather.validate(gatherWith(), { type: 'sell', id: 'pinecone', n: 1, day: DAY, placed: { pinecone: bad } }).ok, false, String(bad));
  assert.equal(gather.validate(gatherWith(), { type: 'sell', id: 'pinecone', n: 1, day: DAY, placed: { pinecone: 5 } }).ok, true);
  assert.equal(gather.validate(gatherWith({ earned: Number.MAX_SAFE_INTEGER }), { type: 'sell', id: 'pinecone', n: 1, day: DAY }).ok, false);
  assert.equal(farm.validate(farmWith({ earned: Number.MAX_SAFE_INTEGER }), { type: 'sell', id: 'turnip', n: 1, day: DAY }).ok, false);
});
test('농사 기록의 팔기: 가진 수가 줄고 잎전이 늘며, 만들기·건네기·씨앗과 같은 수를 두 번 쓰지 못한다. 되돌리면 그대로다', () => {
  const start = deep(farmWith()), cmd = { type: 'sell', id: 'turnip', n: 4, day: DAY };
  assert.ok(farm.validate(start, cmd).ok);
  const after = farm.apply(start, cmd);
  assert.equal(farm.cropLeft(after, 'turnip'), 6); assert.equal(after.earned, priceOf('turnip', DAY) * 4); assert.equal(after.crops.turnip.count, 10, '거둔 수는 그대로다');
  const back = farm.inverseOf(start, cmd); assert.ok(farm.validate(after, back).ok); assert.deepEqual(farm.apply(after, back), start);
  assert.equal(farm.validate(after, { ...cmd, n: 7 }).ok, false); assert.ok(farm.validate(after, { ...cmd, n: 6 }).ok);
  // 6개가 남았다: 하나를 건네고 하나를 씨앗으로 돌리면 넷만 팔 수 있다
  let s = farm.apply(after, { type: 'give', who: 'dani', id: 'turnip', day: DAY }); assert.ok(farm.validate(s, { type: 'saveSeed', crop: 'turnip' }).ok, '씨앗 명령');
  s = farm.apply(s, { type: 'saveSeed', crop: 'turnip' });
  assert.equal(farm.cropLeft(s, 'turnip'), 4); assert.equal(farm.validate(s, { ...cmd, n: 5 }).ok, false);
  for (const bad of [{ id: 'rock' }, { id: 'pinecone' }, { n: 0 }, { n: 1.5 }, { n: -1 }, { n: NaN }, { day: '2026-02-30' }, { id: 'toString' }]) assert.equal(farm.validate(start, { ...cmd, ...bad }).ok, false, JSON.stringify(bad));
});
test('물고기 팔기: 낚은 수를 넘지 못하고, 낚은 수를 모르면 팔지 못한다', () => {
  const start = farm.createFarmState(), cmd = { type: 'sell', id: 'goby', n: 2, day: DAY, caught: { goby: 2 } };
  assert.ok(farm.validate(start, cmd).ok);
  const after = farm.apply(start, cmd);
  assert.equal(farm.fishLeft(after, { goby: 2 }, 'goby'), 0); assert.equal(farm.validate(after, { ...cmd, n: 1 }).ok, false);
  assert.equal(farm.validate(start, { type: 'sell', id: 'goby', n: 1, day: DAY }).ok, false);
  assert.equal(farm.validate(start, { ...cmd, caught: { goby: -1 } }).ok, false);
});
test('채집 기록의 팔기: 만들기·건네기·집에 놓은 것과 같은 수를 두 번 쓰지 못한다. 되돌리면 그대로다', () => {
  const start = deep(gatherWith()), cmd = { type: 'sell', id: 'pinecone', n: 3, day: DAY, placed: { pinecone: 2 } };
  const after = gather.apply(start, cmd);
  assert.ok(gather.validate(start, cmd).ok); assert.equal(gather.validate(start, { ...cmd, n: 5 }).ok, false, '집에 놓아 둔 둘은 팔지 못한다');
  assert.equal(gather.ownedFound(after).pinecone, 3); assert.equal(after.earned, priceOf('pinecone', DAY) * 3);
  const back = gather.inverseOf(start, cmd); assert.ok(gather.validate(after, back).ok); assert.deepEqual(gather.apply(after, back), start);
  // 판 뒤에는 줍기를 되돌려 판 수보다 적게 만들 수 없고, 건네기와 만들기도 남은 것만 쓴다
  assert.equal(gather.validate(after, { type: 'setGatherEntry', kind: 'pinecone', entry: { best: 5, first: '2026-12-01', count: 2 } }).ok, false);
  const gone = gather.apply(gather.apply(after, { type: 'sell', id: 'pinecone', n: 2, day: DAY }), { type: 'give', who: 'dani', id: 'pinecone', day: DAY });
  assert.equal(gather.ownedFound(gone).pinecone, 0);
  assert.equal(gather.validate(gone, { type: 'give', who: 'haesol', id: 'pinecone', day: DAY }).ok, false);
  assert.equal(gather.validate(gone, { type: 'sell', id: 'pinecone', n: 1, day: DAY }).ok, false);
  assert.equal(gather.validate(gone, { type: 'setCrafted', spent: { pinecone: 1 }, made: {} }).ok, false);
  assert.equal(gather.validate(gone, { type: 'setGifts', gifts: { dani: { items: { pinecone: 2 }, last: DAY } } }).ok, false);
  for (const bad of [{ sold: { pinecone: 9 }, earned: 0 }, { sold: { turnip: 1 }, earned: 0 }, { sold: {}, earned: -1 }, { sold: null, earned: 0 }]) assert.equal(gather.validate(start, { type: 'setSales', ...bad }).ok, false, JSON.stringify(bad));
});
test('판 솔방울을 되돌리기로 집에 다시 놓아 늘리지 못한다', () => {
  const store = gather.createGatherStore(gatherWith()), guard = gather.createFoundBackGuard(store), house = createStore(createState());
  store.dispatch({ type: 'sell', id: 'pinecone', n: 6, day: DAY });
  const r = guard(house.state, [{ type: 'placeObject', id: 'p', space: 'yard', part: 'found_pinecone', x: 1, y: 1, rot: 0 }]);
  assert.deepEqual(r.skip, ['p']); assert.match(r.note, /솔방울/);
});
test('사기: 오늘 나온 것만, 가진 잎전으로만 산다. 채집에서 번 것도 쓴다', () => {
  const item = stallOn(DAY)[0], price = SHOP[item], start = deep(farmWith({ earned: price - 5 }));
  assert.equal(farm.validate(start, { type: 'buy', item, day: DAY }).ok, false); assert.equal(buyCheck(start, item, DAY).short, 5);
  const cmd = { type: 'buy', item, day: DAY, purse: 5 }; assert.ok(farm.validate(start, cmd).ok);
  const after = farm.apply(start, cmd); assert.equal(goodCount(after, item), 1); assert.equal(balance(after, { earned: 5 }), 0);
  assert.equal(farm.validate(after, cmd).ok, false, '같은 잎전을 두 번 쓰지 못한다');
  const back = farm.inverseOf(start, cmd); assert.ok(farm.validate(after, back).ok); assert.deepEqual(farm.apply(after, back), start);
  const rich = farmWith({ earned: 9999 }), away = SHOP_IDS.find((id) => !stallOn(DAY).includes(id));
  assert.equal(farm.validate(rich, { type: 'buy', item: away, day: DAY }).ok, false); assert.ok(farm.validate(rich, { type: 'buy', item: away, day: NEXT }).ok || !stallOn(NEXT).includes(away));
  for (const bad of [{ item: 'scarecrow' }, { item: 'toString' }, { day: 'x' }, { purse: -1 }, { purse: 1.5 }, { purse: '9' }]) assert.equal(farm.validate(rich, { type: 'buy', item, day: DAY, ...bad }).ok, false, JSON.stringify(bad));
});
test('답례: 사이가 깊어진 만큼 차례로 한 번씩 받는다. 되돌리면 그대로다', () => {
  assert.ok(THANKS.every((t, i) => t.bond < BONDS.length && (i === 0 || t.bond > THANKS[i - 1].bond)));
  let s = farm.createFarmState();
  for (const bond of [0, 1]) assert.equal(farm.validate(s, { type: 'thank', who: 'dani', bond }).ok, false);
  // 이미 친구가 된 사람은 지난 답례부터 차례로 받는다
  const got = [];
  while (farm.validate(s, { type: 'thank', who: 'dani', bond: 3 }).ok) { const cmd = { type: 'thank', who: 'dani', bond: 3 }, before = deep(s); s = farm.apply(before, cmd); got.push([s.earned, goodCount(s, 'scarecrow')]); const back = farm.inverseOf(before, cmd); assert.ok(farm.validate(s, back).ok); assert.deepEqual(farm.apply(s, back), before); }
  assert.deepEqual(got, [[15, 0], [15, 1]]); assert.equal(thanksReady(s, 'dani', 3), null); assert.deepEqual(thanksReady(s, 'dani', 4), { step: 3, coins: 60, item: null });
  assert.deepEqual(thanksReady(s, 'haesol', 2), { step: 1, coins: 15, item: null }); assert.equal(thanksReady(s, 'nobody', 4), null);
  for (const bond of [undefined, 'x', 3.5]) assert.equal(farm.validate(s, { type: 'thank', who: 'haesol', bond }).ok, false);
  for (const who of NEIGHBOR_IDS) for (let step = 1; step <= THANKS.length; step++) { const text = thanksLine(who, step); assert.ok(text.length > 10, `${NEIGHBORS[who].label} ${step}`); assert.ok(speechPages(text).every((p) => p.length <= 60), text); }
  assert.equal(thanksLine('dani', 9), '');
});
test('집에 놓기: 가진 수만큼만 놓고, 집에는 다른 부품처럼 저장된다', () => {
  const store = createStore(createState()), state = farmWith({ goods: { pinwheel: 1, scarecrow: 1 }, thanks: { dani: 2 } }), put = (id, part, x) => ({ type: 'placeObject', id, space: 'yard', part, x, y: 1, rot: 0 });
  assert.equal(checkMadeCommands(store.state, state, [put('a', 'pinwheel', 1)]).ok, true);
  const two = checkMadeCommands(store.state, state, [put('a', 'pinwheel', 1), put('b', 'pinwheel', 2)]); assert.equal(two.ok, false); assert.match(two.reason, /가진 바람개비 1개/);
  assert.match(checkMadeCommands(store.state, state, [put('c', 'lantern', 3)]).reason, /느티 장터/); assert.doesNotMatch(checkMadeCommands(store.state, state, [put('c', 'telescope', 3)]).reason, /장터/, '주민이 주는 것은 어디서 나는지 알리지 않는다');
  store.dispatch(put('a', 'pinwheel', 1)); assert.deepEqual(madeCounts(store.state, state).pinwheel, { owned: 1, placed: 1, available: 0 });
  const again = parse(serialize(store.state)); assert.ok(again.ok && again.dropped === 0); assert.equal(again.state.spaces.yard.objects.a.part, 'pinwheel');
  assert.match(madeHint('pinwheel', { owned: 1, placed: 1, available: 0 }), /모두 놓았습니다/); assert.doesNotMatch(madeHint('pinwheel', { owned: 0, placed: 0, available: 0 }), /작업대/);
});
test('옛 기록 읽기: 농사 8판과 채집 5판은 장터 기록만 빈 채 그대로 읽힌다', () => {
  const old = farmWith({ gifts: { dani: { items: { turnip: 2 }, last: DAY } }, made: { turnip_basket: 1 } });
  const raw = JSON.parse(farm.serializeFarm(old)); raw.version = 8; for (const k of ['sold', 'earned', 'spent', 'goods', 'thanks']) delete raw[k];
  const r = farm.parseFarm(JSON.stringify(raw)); assert.ok(r.ok && r.dropped === 0, JSON.stringify(r).slice(0, 200)); assert.deepEqual(r.state, old);
  const g = gatherWith({ gifts: { dani: { items: { pinecone: 1 }, last: DAY } } }), rawG = JSON.parse(gather.serializeGather(g)); rawG.version = 5; delete rawG.sold; delete rawG.earned;
  const rg = gather.parseGather(JSON.stringify(rawG)); assert.ok(rg.ok && rg.dropped === 0); assert.deepEqual(rg.state, g);
  // 더 새 판은 읽지 않는다
  assert.equal(farm.parseFarm(JSON.stringify({ ...raw, version: farm.FARM_VERSION + 1 })).newer, true); assert.equal(gather.parseGather(JSON.stringify({ ...rawG, version: gather.GATHER_VERSION + 1 })).newer, true);
});
test('저장하고 되읽기: 장터 기록이 그대로 남고, 깨진 것은 맞는 만큼만 남긴다', () => {
  const s = farmWith({ sold: { turnip: 3, goby: 2 }, earned: 40, spent: 20, goods: { pinwheel: 1, shell_lamp: 1 }, thanks: { haesol: 2, dani: 1 } });
  const r = reread(s); assert.ok(r.ok && r.dropped === 0); assert.deepEqual(r.state, s);
  const raw = JSON.parse(farm.serializeFarm(s));
  const bad = farm.parseFarm(JSON.stringify({ ...raw, sold: { turnip: 99, rock: 1, goby: 1.5 }, earned: -3, spent: 'x', goods: { pinwheel: 2, scarecrow: 5, junk: 1 }, thanks: { haesol: 2, nobody: 1, dani: 9 } }));
  assert.ok(bad.ok && bad.dropped > 0); assert.deepEqual(bad.state.sold, { turnip: 10 }); assert.deepEqual([bad.state.earned, bad.state.spent], [0, 0]);
  assert.deepEqual(bad.state.goods, { pinwheel: 2, shell_lamp: 1 }); assert.deepEqual(bad.state.thanks, { haesol: 2 }); assert.equal(bad.state.crops.turnip.count, 10);
  const g = gatherWith({ sold: { pinecone: 2 }, earned: 4 }), rg = gather.parseGather(gather.serializeGather(g)); assert.ok(rg.ok && rg.dropped === 0); assert.deepEqual(rg.state, g);
  const gb = gather.parseGather(JSON.stringify({ ...JSON.parse(gather.serializeGather(g)), sold: { pinecone: 50, x: 1 }, earned: null })); assert.ok(gb.ok && gb.dropped > 0); assert.deepEqual(gb.state.sold, { pinecone: 6 }); assert.equal(gb.state.earned, 0); assert.equal(gb.state.log.pinecone.count, 6);
  assert.deepEqual(trimSold([], () => true), { sold: {}, dropped: 1 }); assert.deepEqual(trimGoods(undefined, undefined), { goods: {}, thanks: {}, dropped: 0 });
  assert.ok(goodsHold({ scarecrow: 1 }, { dani: 2 }) && !goodsHold({ scarecrow: 1 }, {}) && !goodsHold({}, { dani: 2 }) && !goodsHold({ scarecrow: 2 }, { dani: 3 }));
});
test('자리: 좌판은 광장 안에 있고, 앞에 설 수 있으며, 광장에서 고를 수 있다', () => {
  const p = FACILITIES.market; assert.equal(areaAt(p.x, p.z), 'plaza'); assert.equal(areaAt(p.stand.x, p.stand.z), 'plaza'); assert.ok(!nearCommonSolid(p.stand.x, p.stand.z, 0.34));
  for (const who of NEIGHBOR_IDS) for (const list of Object.values(NEIGHBORS[who].spots)) for (const s of list) assert.ok(Math.hypot(s.x - p.x, s.z - p.z) > p.r + 1, who);
  assert.deepEqual(PLAZA_STOPS.map((d) => d.id), ['stage', 'work', 'market']); assert.deepEqual([PLAZA_STOPS[2].x, PLAZA_STOPS[2].z], [p.stand.x, p.stand.z]);
});
