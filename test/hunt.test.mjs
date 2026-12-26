// 깊은 숲의 기록(src/hunt.js), 마을 어귀, 장터와 주민과 발자취에 이어지는 곳의 단위 시험 (2026-12-26)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import * as H from '../src/hunt.js';
import * as W from '../src/wood.js';
import { createNeighbors } from '../src/neighbors-play.js';
import { DAILY, POSES, PREY_ORDER, preyOfDay } from '../src/prey.js';
import { DEEPWOOD } from '../src/deepwood.js';
import { MEADOW, nearCommonSolid } from '../src/commons.js';
import { DESTINATIONS } from '../src/village-life-rules.js';
import { FAR_PRICES, HOME_PRICE_IDS, PRICES, balance } from '../src/market.js';
import { giftInfo, giftKind } from '../src/neighbors.js';
import { footprints } from '../src/footprints.js';
import { KEEP_PARTS } from '../src/keep.js';
import { knownHunt } from '../src/hunt-art.js';
import { knownTradeKind } from '../src/trade.js';
import { createFarmState } from '../src/farming.js';

const DAY = '2026-12-26', NEXT = '2026-12-27';
const deep = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') deep(v); return Object.freeze(o); };
const go = (s, cmd) => { const c = H.validate(deep(s), cmd); assert.equal(c.ok, true, c.reason); const next = H.apply(s, cmd), back = H.inverseOf(s); assert.equal(H.validate(next, back).ok, true); assert.deepEqual(H.apply(next, back), s, '반대 명령'); return next; };
const free = (day, who = null) => preyOfDay(day).list.map((p, no) => ({ ...p, no })).filter((p) => !p.safe && (!who || p.who === who));
const rich = () => ({ ...H.createHuntState(), found: { game: 9, fur: 4, antler: 1 } });

test('꾸러미를 주우면 잡은 수와 얻은 것이 적힌다. 하루 셋까지이고 날이 바뀌면 다시 잡는다', () => {
  let s = H.createHuntState(); const list = free(DAY); for (const p of list.slice(0, DAILY)) s = go(s, { type: 'catch', day: DAY, no: p.no });
  assert.ok(H.isFull(s, DAY)); assert.equal(H.validate(s, { type: 'catch', day: DAY, no: list[DAILY].no }).ok, false); assert.equal(H.isFull(s, NEXT), false);
  const want = {}; for (const p of list.slice(0, DAILY)) for (const [id, n] of Object.entries(H.lootOf(p.who))) want[id] = (want[id] || 0) + n; assert.deepEqual(s.found, want);
  s = go(s, { type: 'catch', day: NEXT, no: free(NEXT)[0].no }); assert.deepEqual([s.day, s.taken], [NEXT, [free(NEXT)[0].no]]); assert.equal(H.validate(s, { type: 'catch', day: DAY, no: list[0].no }).ok, false, '자정을 넘긴 옛 탭');
});
test('같은 짐승은 하루에 한 번, 새끼 곁의 사슴은 잡을 수 없다', () => {
  const s = go(H.createHuntState(), { type: 'catch', day: DAY, no: free(DAY)[0].no }); assert.equal(H.validate(s, { type: 'catch', day: DAY, no: free(DAY)[0].no }).ok, false);
  let d = DAY; while (!preyOfDay(d).list.some((p) => p.safe)) d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10); preyOfDay(d).list.forEach((p, no) => { if (p.safe) assert.equal(H.validate(H.createHuntState(), { type: 'catch', day: d, no }).ok, false); });
  for (const bad of [{ no: 99 }, { no: '0' }, { no: -1 }, { day: '2026-02-30' }, { day: null }]) assert.equal(H.validate(H.createHuntState(), { type: 'catch', day: DAY, no: 0, ...bad }).ok, false); for (const bad of [null, [], 'x', {}, { type: 'toString' }]) assert.equal(H.validate(H.createHuntState(), bad).ok, false);
});
test('지켜본 모습은 처음 본 날로 한 번 적힌다', () => {
  const s = go(H.createHuntState(), { type: 'see', day: DAY, id: 'deer', pose: 'fawn' }); assert.deepEqual(H.seenPoses(s, 'deer'), ['fawn']); assert.equal(H.validate(s, { type: 'see', day: NEXT, id: 'deer', pose: 'fawn' }).again, true);
  for (const bad of [{ id: 'hare' }, { pose: 'toString' }, { id: 'boar' }]) assert.equal(H.validate(s, { type: 'see', day: DAY, id: 'deer', pose: 'fawn', ...bad }).ok, false); assert.ok(H.metPrey(s, 'deer') && !H.metPrey(s, 'hare'));
});
test('팔고 건네면 가진 수가 준다. 가진 것보다 많이 팔지 못한다', () => {
  let s = go(rich(), { type: 'sell', id: 'game', n: 4, day: DAY }); assert.equal(H.huntLeft(s, 'game'), 5); assert.equal(s.earned, PRICES.game * 4); assert.equal(balance(createFarmState(), null, undefined, null, null, s), PRICES.game * 4);
  s = go(s, { type: 'give', who: 'boreum', id: 'antler', day: DAY }); assert.equal(H.huntLeft(s, 'antler'), 0); assert.equal(H.validate(s, { type: 'sell', id: 'antler', n: 1, day: DAY }).ok, false); assert.equal(H.validate(s, { type: 'give', who: 'boreum', id: 'fur', day: DAY }).ok, false, '주민마다 하루 하나'); assert.equal(H.validate(s, { type: 'sell', id: 'hide', n: 1, day: DAY }).ok, false);
});
test('저장하고 되읽으면 같고, 맞지 않는 것만 걸러 낸다', () => {
  let s = H.createHuntState(); for (const p of free(DAY).slice(0, 2)) s = go(s, { type: 'catch', day: DAY, no: p.no }); s = go(go(s, { type: 'see', day: DAY, id: 'hare', pose: 'wash' }), { type: 'sell', id: 'game', n: 1, day: DAY });
  const r = H.parseHunt(H.serializeHunt(s)); assert.deepEqual([r.ok, r.dropped, r.state], [true, 0, s]); const raw = JSON.parse(H.serializeHunt(s));
  const odd = H.parseHunt(JSON.stringify({ ...raw, taken: [1, 1], caught: { ...raw.caught, boar: { n: 1, first: DAY } }, seen: { hare: { wash: DAY, fly: DAY } }, found: { ...raw.found, gold: 3 }, sold: { game: 99 } })); assert.ok(odd.ok && odd.dropped >= 5); assert.deepEqual(odd.state.caught, s.caught); assert.deepEqual(odd.state.seen, s.seen); assert.ok(H.huntLeft(odd.state, 'game') >= 0);
  assert.equal(H.parseHunt(JSON.stringify({ ...raw, version: 2 })).newer, true); for (const bad of ['', 'null', '[]', '{}', JSON.stringify({ ...raw, version: 0 })]) assert.equal(H.parseHunt(bad).ok, false);
});
test('기록 책: 새 판이나 막힌 저장소에는 쓰지 않는다', async () => {
  const memory = (v) => { const m = new Map(v ? [[H.HUNT_KEY, v]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x), removeItem: (k) => m.delete(k), m }; };
  const a = memory(), book = H.createHuntBook(a); assert.equal(book.problem, ''); assert.ok((await book.record({ type: 'see', day: DAY, id: 'hare', pose: 'wash' })).ok); assert.deepEqual(H.createHuntBook(a).state.seen, { hare: { wash: DAY } });
  const newer = JSON.stringify({ format: 'hunt-log', version: 9 }), b = memory(newer), late = H.createHuntBook(b); assert.match(late.problem, /새로운 판/); assert.equal((await late.record({ type: 'see', day: DAY, id: 'hare', pose: 'wash' })).ok, false); assert.equal(b.m.get(H.HUNT_KEY), newer);
});
test('저장하지 못하면 적지 않고 기록도 그대로다', async () => {
  const full = { getItem: () => null, setItem() { throw new Error('가득 참'); }, removeItem() {} }, book = H.createHuntBook(full), r = await book.record({ type: 'catch', day: DAY, no: free(DAY)[0].no }); assert.equal(r.ok, false); assert.notEqual(r.why, 'rule'); assert.deepEqual(book.state, H.createHuntState());
});
test('주민에게 건넨 사냥 물건도 가까워진 정도와 하루 하나에 셈해진다', async () => {
  const m = new Map([[H.HUNT_KEY, H.serializeHunt(rich())], [W.WOOD_KEY, W.serializeWood({ ...W.createWoodState(), found: { shard: 9 } })]]), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  const wrap = (b) => ({ get state() { return b.state; }, give: b.record, refreshFromStorage: b.reload }), hunt = H.createHuntBook(storage), wood = W.createWoodBook(storage);
  const n = createNeighbors({ character: { place: 'yard', pos: { x: 0, z: 0 } }, view: { outside: new THREE.Group(), addLifeTargets() {} }, store: { state: {} }, ui: {}, life: {}, farm: null, gathering: null, fishing: null, thicket: wrap(wood), deepwood: wrap(hunt), storage, now: () => new Date(`${DAY}T03:00:00Z`) });
  assert.equal(n.bond('boreum'), 0); assert.ok((await n.handOver('boreum', 'game')).ok); assert.ok(n.bond('boreum') > 0); assert.equal((await n.handOver('boreum', 'shard')).ok, false, '같은 날 다른 기록의 물건도 막는다'); assert.deepEqual(wood.state.gifts, {});
  assert.ok((await n.handOver('dani', 'shard')).ok); assert.equal((await n.handOver('dani', 'fur')).ok, false);
});
test('마을의 어귀는 초원의 끝에 있고 서는 자리가 막히지 않으며 안내에 있다', () => {
  assert.ok(!nearCommonSolid(DEEPWOOD.stand.x, DEEPWOOD.stand.z, 0.4)); const d = DESTINATIONS.find((p) => p.id === 'deepwood'); assert.deepEqual([d.x, d.z], [DEEPWOOD.stand.x, DEEPWOOD.stand.z]); assert.ok(d.x > MEADOW.x0 && d.x < MEADOW.x1 && d.z > MEADOW.z0 && d.z < MEADOW.z1, '걷는 범위 안에 선다');
});
test('얻은 것은 장터와 주민에게 이어지고, 친구 거래와 오늘 찾는 것에는 들지 않는다', () => {
  for (const id of H.FIND_ORDER) { assert.ok(FAR_PRICES[id] > 0, id); assert.equal(giftKind(id), 'hunt'); assert.equal(giftInfo(id).label, H.FINDS[id].label); assert.ok(knownHunt(id)); assert.equal(knownTradeKind(id), false); assert.ok(!HOME_PRICE_IDS.includes(id)); }
  for (const id of PREY_ORDER) assert.ok(knownHunt(id) && Object.keys(POSES[id]).length >= 3);
});
test('발자취와 마을 보관에 들어 있다', () => {
  const s = { ...H.createHuntState(), caught: { hare: { n: 3, first: NEXT } }, seen: { hare: { wash: DAY }, deer: { drink: NEXT } } }, p = footprints({ hunt: s }), r = p.rows.find((x) => x.id === 'hunt'); assert.deepEqual([r.kinds, r.count, p.first], [2, 5, DAY]); assert.ok(KEEP_PARTS.some(({ key }) => key === H.HUNT_KEY));
});
