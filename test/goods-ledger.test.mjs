// 조개섬과 그늘숲에서 얻은 것을 팔고 건네기, 장터의 큰 물건(2026-12-25): 셈, 되돌리기, 옛 판 읽기
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../src/isle.js';
import * as W from '../src/wood.js';
import * as H from '../src/hunt.js';
import * as F from '../src/farming.js';
import { BIG, BIG_IDS, FAR_PRICES, HOME_PRICE_IDS, PRICES, PRICE_IDS, SHOP, balance, buyCheck, costOf, isShop, priceOf, stallOn, wantedOn } from '../src/market.js';
import { GIFT_ORDER, giftInfo, giftKind, giftsOf, bondPoints } from '../src/neighbors.js';
import { footprints } from '../src/footprints.js';
import { knownTradeKind } from '../src/trade.js';
import { trimLedger } from '../src/goods-ledger.js';

const DAY = '2026-12-25', NEXT = '2026-12-26';
const deep = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') deep(v); return Object.freeze(o); };
const isle = (more = {}) => ({ ...I.createIsleState(), found: { shell: { count: 9, first: DAY }, star: { count: 1, first: DAY }, crystal: { count: 4, first: DAY } }, ...more });
const wood = (more = {}) => ({ ...W.createWoodState(), found: { shard: 8, thread: 5, horn: 1 }, ...more });
// [이름, 규칙, 기록, 가진 수, 저장, 읽기, 팔 것, 하나뿐인 것]
const BOTH = [['섬', I, isle, I.isleLeft, I.serializeIsle, I.parseIsle, 'shell', 'star'], ['그늘숲', W, wood, W.woodLeft, W.serializeWood, W.parseWood, 'shard', 'horn']];

test('값은 섬과 두 숲에서 얻는 모든 것에 있고, 오늘 찾는 것과 친구 거래에는 들지 않는다', () => {
  assert.deepEqual(Object.keys(FAR_PRICES).sort(), [...I.FIND_ORDER, ...W.FIND_ORDER, ...H.FIND_ORDER].sort()); assert.deepEqual([...PRICE_IDS].sort(), [...GIFT_ORDER].sort());
  for (let d = 0; d < 200; d++) { const day = new Date(Date.UTC(2026, 11, 25) + d * 864e5).toISOString().slice(0, 10); assert.ok(wantedOn(day).every((id) => HOME_PRICE_IDS.includes(id))); }
  for (const id of Object.keys(FAR_PRICES)) { assert.equal(knownTradeKind(id), false, id); assert.equal(priceOf(id, DAY), PRICES[id]); assert.ok(['isle', 'wood', 'hunt'].includes(giftKind(id))); assert.ok(giftInfo(id).label && giftInfo(id).unit); }
  assert.ok(HOME_PRICE_IDS.every(knownTradeKind));
});
for (const [name, R, make, left, write, read, many, one] of BOTH) {
  test(`${name} 기록: 팔면 가진 수가 줄고 잎전이 는다. 되돌리면 그대로다`, () => {
    const start = deep(make()), had = left(start, many), cmd = { type: 'sell', id: many, n: 3, day: DAY }; assert.ok(R.validate(start, cmd).ok);
    const after = R.apply(start, cmd); assert.equal(left(after, many), had - 3); assert.equal(after.earned, PRICES[many] * 3); assert.equal(R.foundCount(after, many), had, '찾은 수는 그대로다');
    const back = R.inverseOf(start); assert.ok(R.validate(after, back).ok); assert.deepEqual(R.apply(after, back), start);
    for (const bad of [{ n: had + 1 }, { n: 0 }, { n: 1.5 }, { n: '1' }, { id: 'turnip' }, { id: 'toString' }, { id: null }, { day: '2026-02-30' }, { day: undefined }]) assert.equal(R.validate(start, { ...cmd, ...bad }).ok, false, JSON.stringify(bad));
    assert.equal(R.validate({ ...make(), earned: Number.MAX_SAFE_INTEGER }, cmd).ok, false);
  });
  test(`${name} 기록: 건네기는 주민마다 하루 하나이고, 판 것과 만든 것에 같은 수를 두 번 쓰지 못한다`, () => {
    const start = deep(make()), give = (who, id, day = DAY) => ({ type: 'give', who, id, day });
    const after = R.apply(start, give('dani', one)); assert.equal(left(after, one), 0); assert.equal(R.validate(after, give('dani', many)).again, true); assert.ok(R.validate(after, give('dani', many, NEXT)).ok); assert.ok(R.validate(after, give('haesol', many)).ok);
    assert.equal(R.validate(after, give('haesol', one)).ok, false); assert.equal(R.validate(after, { type: 'sell', id: one, n: 1, day: DAY }).ok, false); assert.equal(R.validate(start, give('nobody', many)).ok, false);
    assert.deepEqual(R.apply(after, R.inverseOf(start)), start);
    assert.deepEqual(giftsOf('dani', after.gifts), { [one]: 1 });
  });
  test(`${name} 기록: 1판은 판 것과 건넨 것만 빈 채 그대로 읽히고, 새 판은 읽지 않는다`, () => {
    const s = make(), raw = JSON.parse(write(s)); raw.version = 1; for (const k of ['gifts', 'sold', 'earned']) delete raw[k];
    const r = read(JSON.stringify(raw)); assert.deepEqual([r.ok, r.dropped, r.state], [true, 0, s]); assert.equal(read(JSON.stringify({ ...raw, version: 3 })).newer, true); assert.equal(read(JSON.stringify({ ...raw, version: 0 })).ok, false);
  });
  test(`${name} 기록: 저장하고 되읽으면 같고, 깨진 것은 가진 만큼만 남긴다`, () => {
    let s = make(); for (const cmd of [{ type: 'sell', id: many, n: 2, day: DAY }, { type: 'give', who: 'boreum', id: many, day: DAY }]) s = R.apply(s, cmd);
    const r = read(write(s)); assert.deepEqual([r.ok, r.dropped, r.state], [true, 0, s]);
    const had = left(make(), many), bad = read(JSON.stringify({ ...JSON.parse(write(s)), sold: { [many]: 99, turnip: 1, [one]: 1.5 }, earned: -4 })); assert.ok(bad.ok && bad.dropped >= 4); assert.deepEqual(bad.state.sold, { [many]: had - 1 }); assert.equal(bad.state.earned, 0); assert.equal(left(bad.state, many), 0);
  });
}
test('섬: 팔거나 건넨 것으로는 만들거나 돌단에 올리지 못한다', () => {
  const s = I.apply(I.apply(isle(), { type: 'sell', id: 'crystal', n: 2, day: DAY }), { type: 'sell', id: 'star', n: 1, day: DAY });
  assert.equal(I.validate(s, { type: 'leave', id: 'star', day: DAY }).ok, false); assert.equal(I.isleMakeCheck({ ...s, found: { ...s.found, moss: { count: 3, first: DAY } } }, 'crystal_lamp').ok, false);
  const placed = I.apply(isle(), { type: 'leave', id: 'star', day: DAY }); assert.equal(I.validate(placed, { type: 'sell', id: 'star', n: 1, day: DAY }).ok, false);
});
test('그늘숲: 판 조각으로는 도구를 고치지 못한다', () => { const s = W.apply(wood(), { type: 'sell', id: 'shard', n: 6, day: DAY }); assert.equal(W.gearCheck(s, 'lamp').ok, false); assert.ok(W.gearCheck(wood(), 'lamp').ok); });
test('셈 고치기: 빈 옛 기록에서는 뺀 것이 없다', () => { assert.deepEqual(trimLedger({}, () => true, () => 9), { gifts: {}, sold: {}, earned: 0, dropped: 0 }); assert.equal(trimLedger({ gifts: [], sold: 3, earned: null }, () => true, () => 9).dropped, 3); });
test('가까워진 정도: 좋아하는 것은 섬이나 숲의 것도 더 가까워진다', () => { assert.equal(bondPoints(null, 'haesol', { pearl: 1, shell: 1 }), 3); assert.equal(bondPoints(null, 'boreum', { thread: 1 }), 2); assert.equal(bondPoints(null, 'dani', { moss: 1 }), 2); });

test('큰 물건: 어느 날이나 살 수 있고, 값이 날마다의 물건보다 비싸며, 다섯 기록의 잎전을 합쳐 쓴다', () => {
  assert.ok(Math.min(...Object.values(BIG)) > Math.max(...Object.values(SHOP))); assert.ok(BIG_IDS.every(isShop));
  const farm = deep({ ...F.createFarmState(), earned: 100 });
  for (const item of BIG_IDS) for (const day of [DAY, NEXT, '2027-03-04']) {
    const purse = BIG[item] - 100; assert.ok(!stallOn(day).includes(item)); assert.equal(buyCheck(farm, item, day, purse - 1).short, 1); const cmd = { type: 'buy', item, day, purse }; assert.ok(F.validate(farm, cmd).ok, item);
    const after = F.apply(farm, cmd); assert.equal(after.spent, costOf(item)); assert.equal(after.goods[item], 1); assert.deepEqual(F.apply(after, F.inverseOf(farm, cmd)), farm); assert.equal(F.validate(after, cmd).ok, false);
  }
  const s = I.apply(isle(), { type: 'sell', id: 'star', n: 1, day: DAY }), w = W.apply(wood(), { type: 'sell', id: 'horn', n: 1, day: DAY }); assert.equal(balance(farm, null, undefined, s, w), 100 + PRICES.star + PRICES.horn);
});
test('농사 기록: 10판은 그대로 읽히고, 산 큰 물건은 저장된다', () => {
  const s = { ...F.createFarmState(), earned: 900, spent: 720, goods: { pinwheel: 1, vine_pavilion: 1 } }, r = F.parseFarm(F.serializeFarm(s)); assert.deepEqual([r.ok, r.dropped, r.state], [true, 0, s]);
  const old = { ...s, spent: 20, goods: { pinwheel: 1 } }, v10 = F.parseFarm(JSON.stringify({ ...JSON.parse(F.serializeFarm(old)), version: 10 })); assert.deepEqual([v10.ok, v10.dropped, v10.state], [true, 0, old]);
});
test('발자취: 판 수에 섬과 숲의 것이 들고, 가진 잎전이 보인다', () => {
  const row = (r) => footprints(r).rows.find((x) => x.id === 'market');
  const s = I.apply(isle(), { type: 'sell', id: 'shell', n: 2, day: DAY }), w = W.apply(wood(), { type: 'sell', id: 'thread', n: 1, day: DAY });
  assert.equal(row({ isle: s, wood: w }).text, `3개 팖 · 잎전 ${PRICES.shell * 2 + PRICES.thread}개 있음`);
  assert.deepEqual([row({ farm: { ...F.createFarmState(), earned: 15 } }).text, row({ farm: { ...F.createFarmState(), earned: 15 } }).kinds], ['잎전 15개 있음', 1]); assert.equal(row({ farm: F.createFarmState() }).kinds, 0);
  // 쓴 잎전은 농사 기록에만 있다. 읽지 못한 기록이 있으면 틀린 수를 보이지 않는다
  for (const name of ['농사', '채집', '농원', '섬', '그늘숲']) assert.equal(footprints({ isle: s }, [name]).rows.find((x) => x.id === 'market').text, '2개 팖', name);
  assert.match(footprints({ isle: s }, ['음악']).rows.find((x) => x.id === 'market').text, /잎전/);
});
