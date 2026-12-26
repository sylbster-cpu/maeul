// 마을 주민의 규칙(src/neighbors.js), 말(src/neighbor-talk.js), 이야기한 기록(src/neighbors-book.js),
// 건넨 것의 셈(src/gifts.js)과 농사·채집 기록에 적히는 건네기의 단위 시험(15단계, 2026-12-23)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEIGHBOR_IDS, addGift, giftCount, giftSpend, giftsFit, giftedOn, trimGifts } from '../src/gifts.js';
import { NEIGHBORS, BONDS, GIFT_ORDER, NEIGHBOR_KEY, NEIGHBOR_VERSION, giftKind, giftInfo, giftsOf, loves, bondPoints, bondOf, neighborPlace, emptyNeighbors, readNeighbors, talkedOn,
  validateNeighbor, applyNeighbor, inverseNeighbor, serializeNeighbors, neighborPages } from '../src/neighbors.js';
import { LINES, STORIES, storiesAt, dayLines, talkLine, giftLine, againLine, newsLine, inviteLine, josa } from '../src/neighbor-talk.js';
import { createNeighborBook, withNeighborLock } from '../src/neighbors-book.js';
import * as farm from '../src/farming.js';
import * as gather from '../src/gathering.js';
import { createState, createStore } from '../src/state.js';
import { createHistory } from '../src/history.js';
import { PARTS } from '../src/parts.js';
import { FISH_ORDER, inWater } from '../src/fishing.js';
import { DESTINATIONS, FACILITIES } from '../src/village-life-rules.js';
import { inCommons, nearCommonSolid, BENCH_SEATS } from '../src/commons.js';
import { OUTDOOR, TREES, TREE_RADIUS, YARD } from '../src/parts.js';
import { COATS } from '../src/village-life-rules.js';

const DAY = '2026-12-24', NEXT = '2026-12-25';
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, map: m }; };
const farmWith = (crops, extra = {}) => { const s = farm.createFarmStore(); const base = farm.inverseOf(s.state);
  const r = s.dispatch({ ...base, crops: Object.fromEntries(Object.entries(crops).map(([k, count]) => [k, { count, first: DAY }])), ...extra }); assert.ok(r.ok, r.reason); return s; };
const gatherWith = (log) => { const s = gather.createGatherStore(); for (const [kind, count] of Object.entries(log)) assert.ok(s.dispatch({ type: 'setGatherEntry', kind, entry: { best: gather.GATHER[kind].min, first: DAY, count } }).ok); return s; };

test('주민: 자료가 빠짐없고, 좋아하는 것은 서로 겹치지 않으며 어느 생활로도 얻을 수 있다', () => {
  assert.deepEqual(Object.keys(NEIGHBORS), [...NEIGHBOR_IDS]);
  assert.equal(new Set(GIFT_ORDER).size, GIFT_ORDER.length, '작물, 물고기, 주운 것의 이름이 겹치지 않는다(한 표에 함께 적는다)');
  const all = NEIGHBOR_IDS.flatMap((who) => NEIGHBORS[who].likes);
  assert.equal(new Set(all).size, all.length);
  for (const who of NEIGHBOR_IDS) {
    // 농사, 낚시, 채집, 농원 가운데 하나만 하는 사람도 저마다 좋아하는 것을 건넬 수 있다
    // 하나는 조개섬이나 그늘숲에서 얻는다
    const kinds = NEIGHBORS[who].likes.map(giftKind); assert.deepEqual(kinds.slice(0, 4).sort(), ['care', 'crop', 'fish', 'found'], who); assert.equal(kinds.length, 5); assert.ok(['isle', 'wood'].includes(kinds[4]), who);
    assert.ok(!Object.values(COATS).some((c) => c.color === NEIGHBORS[who].coat));
  }
  assert.equal(giftKind('toString'), null); assert.equal(giftInfo('없음'), null); assert.equal(loves('constructor', 'turnip'), false);
});

test('주민이 서는 자리: 걸을 수 있고, 마당 칸과 나무, 물, 막힌 것, 할 일을 하는 자리에서 떨어져 있다', () => {
  const stands = [...DESTINATIONS, ...Object.values(FACILITIES).map((f) => f.stand), ...BENCH_SEATS.flatMap((s) => s.stands), ...farm.PLOTS.map((p) => p.stand), ...farm.SEED_SPOTS];
  for (const who of NEIGHBOR_IDS) for (const phase of ['dawn', 'day', 'dusk', 'night']) {
    const list = NEIGHBORS[who].spots[phase]; assert.equal(list.length, 2);
    assert.equal(neighborPlace(who, phase), list[0].place);
    for (const s of list) {
      const at = `${who} ${phase} ${s.x},${s.z}`;
      assert.ok(inCommons(s.x, s.z) || (s.x >= OUTDOOR.x0 && s.x <= OUTDOOR.x1 && s.z >= OUTDOOR.z0 && s.z <= OUTDOOR.z1), at);
      assert.ok(!(s.x > -0.5 && s.x < YARD.w + 0.5 && s.z > -0.5 && s.z < YARD.h + 0.5), `${at} 마당 칸에는 가구가 놓인다`);
      assert.ok(!inWater(s.x, s.z, 0.6) && !nearCommonSolid(s.x, s.z, 0.5), at);
      assert.ok(TREES.every(([x, z]) => Math.hypot(x - s.x, z - s.z) > TREE_RADIUS + 0.5), at);
      assert.equal(s.x % 1, 0.5, `${at} 칸 가운데`); assert.equal(Math.abs(s.z % 1), 0.5, at);
      for (const d of stands) assert.ok(Math.hypot(d.x - s.x, d.z - s.z) > 0.95, `${at} 가 ${d.x},${d.z} 와 겹친다`);
    }
    // 같은 때에 다른 주민과 겹치지 않는다
    for (const other of NEIGHBOR_IDS) if (other !== who) for (const a of list) for (const b of NEIGHBORS[other].spots[phase]) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2, `${phase} ${who} ${other}`);
  }
});

test('건넨 것의 셈: 더하고, 세고, 맞지 않는 것은 받지 않는다', () => {
  let g = {};
  g = addGift(g, 'dani', 'turnip', DAY); const kept = JSON.stringify(g); g = addGift(g, 'dani', 'turnip', NEXT); g = addGift(g, 'haesol', 'turnip', NEXT); g = addGift(g, 'haesol', 'goby', NEXT);
  assert.equal(kept, JSON.stringify({ dani: { items: { turnip: 1 }, last: DAY } }), '받은 것을 고치지 않는다');
  assert.deepEqual(giftSpend(g), { turnip: 3, goby: 1 }); assert.equal(giftCount(g, 'turnip'), 3); assert.equal(giftCount(undefined, 'turnip'), 0); assert.equal(giftCount(g, 'toString'), 0);
  assert.ok(giftedOn(g, 'dani', NEXT) && !giftedOn(g, 'dani', DAY) && !giftedOn(undefined, 'dani', DAY));
  const known = (id) => ['turnip', 'goby'].includes(id);
  assert.ok(giftsFit(g, known) && giftsFit({}, known));
  for (const bad of [null, [], { nobody: g.dani }, { dani: { items: {}, last: DAY } }, { dani: { items: { turnip: 0 }, last: DAY } }, { dani: { items: { turnip: 1.5 }, last: DAY } },
    { dani: { items: { rock: 1 }, last: DAY } }, { dani: { items: { turnip: 1 }, last: '2026-02-30' } }, { dani: { items: { turnip: 1 } } }]) assert.equal(giftsFit(bad, known), false, JSON.stringify(bad));
  assert.deepEqual(trimGifts({ dani: { items: { turnip: 3, rock: 1 }, last: DAY }, haesol: { items: { turnip: 2 }, last: DAY }, nobody: {} }, known, () => 4),
    { gifts: { dani: { items: { turnip: 3 }, last: DAY }, haesol: { items: { turnip: 1 }, last: DAY } }, dropped: 3 });
  assert.deepEqual(trimGifts(undefined, known), { gifts: {}, dropped: 0 }); assert.deepEqual(trimGifts([], known), { gifts: {}, dropped: 1 });
});

test('농사 기록의 건네기: 가진 수가 꼭 하나 줄고, 하루 하나이며, 되돌리면 그대로 돌아온다', () => {
  const s = farmWith({ turnip: 5 }, { made: { turnip_basket: 1 }, seeded: { turnip: 1 } });
  assert.equal(farm.cropLeft(s.state, 'turnip'), 1);
  const before = JSON.stringify(s.state), r = s.dispatch({ type: 'give', who: 'dani', id: 'turnip', day: DAY });
  assert.ok(r.ok); assert.equal(farm.cropLeft(s.state, 'turnip'), 0); assert.equal(farm.cropCount(s.state, 'turnip'), 5, '거둔 수는 줄지 않는다');
  const again = s.dispatch({ type: 'give', who: 'dani', id: 'turnip', day: DAY }); assert.equal(again.ok, false);
  assert.equal(farm.giveCheck(s.state, 'dani', 'turnip', DAY).again, true);
  assert.equal(s.dispatch({ type: 'give', who: 'haesol', id: 'turnip', day: DAY }).ok, false, '남은 것이 없으면 다른 주민에게도 건네지 못한다');
  assert.equal(s.dispatch({ type: 'saveSeed', crop: 'turnip' }).ok, false, '건넨 것을 씨앗으로 돌리지 못한다');
  assert.ok(s.dispatch(r.inverse).ok); assert.equal(JSON.stringify(s.state), before);
  for (const bad of [{ who: 'nobody', id: 'turnip', day: DAY }, { who: 'dani', id: 'pinecone', day: DAY }, { who: 'dani', id: 'toString', day: DAY }, { who: 'dani', id: 'turnip', day: '어제' }]) assert.equal(s.can({ type: 'give', ...bad }).ok, false);
});

test('물고기 건네기: 낚은 수를 건네받아 만들기와 함께 센다', () => {
  const s = farmWith({ turnip: 3 }), stew = farm.MAKE_ORDER.find((m) => farm.MAKES[m].fish?.mackerel), caught = { mackerel: 2 };
  assert.equal(s.can({ type: 'give', who: 'haesol', id: 'mackerel', day: DAY }).ok, false, '낚은 수를 모르면 건네지 못한다');
  assert.equal(s.can({ type: 'give', who: 'haesol', id: 'mackerel', day: DAY, caught: { mackerel: -1 } }).ok, false);
  assert.ok(s.dispatch({ type: 'give', who: 'haesol', id: 'mackerel', day: DAY, caught }).ok); assert.equal(farm.fishLeft(s.state, caught, 'mackerel'), 1);
  assert.ok(s.dispatch({ type: 'make', item: stew, caught }).ok); assert.equal(farm.fishLeft(s.state, caught, 'mackerel'), 0);
  assert.equal(s.can({ type: 'give', who: 'dani', id: 'mackerel', day: DAY, caught }).ok, false);
  assert.equal(s.can({ type: 'make', item: stew, caught }).ok, false);
});

test('채집 기록의 건네기: 만든 수와 집에 놓은 수를 빼고 세며, 되돌릴 수 있다', () => {
  const s = gatherWith({ pinecone: 6 });
  assert.ok(s.dispatch({ type: 'craft', item: Object.keys(gather.CRAFT).find((i) => gather.CRAFT[i].cost.pinecone === 4) }).ok);
  assert.equal(gather.ownedFound(s.state).pinecone, 2);
  assert.equal(s.can({ type: 'give', who: 'haesol', id: 'pinecone', day: DAY, placed: { pinecone: 2 } }).ok, false, '집에 놓은 것은 건네지 못한다');
  const before = JSON.stringify(s.state), r = s.dispatch({ type: 'give', who: 'haesol', id: 'pinecone', day: DAY, placed: { pinecone: 1 } });
  assert.ok(r.ok); assert.equal(gather.ownedFound(s.state).pinecone, 1); assert.equal(gather.foundCounts({ spaces: {} }, s.state).pinecone.available, 1);
  assert.equal(s.can({ type: 'give', who: 'haesol', id: 'pinecone', day: DAY }).ok, false); assert.ok(s.can({ type: 'give', who: 'dani', id: 'pinecone', day: DAY }).ok);
  // 건넨 뒤에는 그보다 적게 주운 기록으로 고치거나 가진 것보다 많이 만든 것으로 고칠 수 없다
  assert.equal(s.can({ type: 'setGatherEntry', kind: 'pinecone', entry: { best: 5, first: DAY, count: 4 } }).ok, false);
  assert.equal(s.can({ type: 'setGifts', gifts: { dani: { items: { pinecone: 3 }, last: DAY } } }).ok, false);
  assert.ok(s.dispatch(r.inverse).ok); assert.equal(JSON.stringify(s.state), before);
});

test('저장: 옛 판(농사 7판, 채집 4판)을 그대로 읽고, 건넨 것은 다시 읽어도 같다', () => {
  const old = JSON.stringify({ format: 'farm-log', version: 7, seeds: { turnip: 1 }, plots: farm.PLOTS.map(() => null), crops: { turnip: { count: 4, first: DAY } }, day: null, picked: [], made: { turnip_basket: 1 }, shareDay: null, shares: [], seeded: {} });
  const f = farm.parseFarm(old); assert.ok(f.ok && f.dropped === 0); assert.deepEqual(f.state.gifts, {}); assert.equal(farm.cropLeft(f.state, 'turnip'), 1);
  const s = farm.createFarmStore(f.state); assert.ok(s.dispatch({ type: 'give', who: 'dani', id: 'turnip', day: DAY }).ok);
  const back = farm.parseFarm(farm.serializeFarm(s.state)); assert.equal(back.dropped, 0); assert.deepEqual(back.state, s.state);
  const oldGather = JSON.stringify({ format: 'gather-log', version: 4, log: { feather: { best: gather.GATHER.feather.min, first: DAY, count: 2 } }, day: null, picked: [], spent: {}, made: {} });
  const g = gather.parseGather(oldGather); assert.ok(g.ok && g.dropped === 0); assert.deepEqual(g.state.gifts, {});
  const t = gather.createGatherStore(g.state); assert.ok(t.dispatch({ type: 'give', who: 'boreum', id: 'feather', day: DAY }).ok);
  const again = gather.parseGather(gather.serializeGather(t.state)); assert.equal(again.dropped, 0); assert.deepEqual(again.state, t.state);
});

test('저장: 가진 것보다 많이 건넨 기록은 감당되는 만큼만 남기고 알린다. 물고기는 그대로 둔다', () => {
  const s = farmWith({ turnip: 4 }, { made: { turnip_basket: 1 } });
  const raw = { ...JSON.parse(farm.serializeFarm(s.state)), gifts: { dani: { items: { turnip: 3, mackerel: 2 }, last: DAY }, who: 1 } };
  const r = farm.parseFarm(JSON.stringify(raw)); assert.ok(r.ok); assert.equal(r.dropped, 2);
  assert.deepEqual(r.state.gifts, { dani: { items: { turnip: 1, mackerel: 2 }, last: DAY } }); assert.equal(farm.cropLeft(r.state, 'turnip'), 0);
  const g = gatherWith({ feather: 1 }), rawG = { ...JSON.parse(gather.serializeGather(g.state)), gifts: { dani: { items: { feather: 5 }, last: DAY } } };
  const p = gather.parseGather(JSON.stringify(rawG)); assert.ok(p.ok && p.dropped === 1); assert.deepEqual(p.state.gifts, { dani: { items: { feather: 1 }, last: DAY } });
});

test('가까워진 정도: 이야기한 날과 건넨 것에서 셈한다. 이야기만으로도 오랜 친구가 된다', () => {
  let state = emptyNeighbors();
  assert.equal(bondOf(bondPoints(state, 'dani')), 0);
  for (let i = 1; i <= 24; i++) state = applyNeighbor(state, { type: 'talk', who: 'dani', day: new Date(Date.UTC(2026, 11, i)).toISOString().slice(0, 10) });
  assert.equal(state.met.dani.days, 24); assert.equal(BONDS[bondOf(bondPoints(state, 'dani'))].id, 'old');
  assert.equal(bondPoints(emptyNeighbors(), 'dani', { strawberry: 1, turnip: 1 }), 3, '좋아하는 것은 둘, 다른 것은 하나');
  assert.deepEqual(giftsOf('dani', { dani: { items: { turnip: 1 }, last: DAY } }, undefined, { dani: { items: { mushroom: 2 }, last: DAY }, haesol: { items: { feather: 1 }, last: DAY } }), { turnip: 1, mushroom: 2 });
  assert.deepEqual(BONDS.map((b) => b.from), [...BONDS.map((b) => b.from)].sort((a, b) => a - b));
  for (const b of BONDS) { assert.equal(BONDS[bondOf(b.from)], b); if (b.from) assert.notEqual(BONDS[bondOf(b.from - 1)], b); }
});

test('이야기한 기록: 하루 한 번, 반대 명령, 읽고 쓰기, 맞지 않는 기록', () => {
  let state = emptyNeighbors(); const talk = { type: 'talk', who: 'dani', day: DAY };
  assert.deepEqual(inverseNeighbor(state, talk), { type: 'setMet', who: 'dani', entry: null });
  const one = applyNeighbor(state, talk); assert.deepEqual(state, emptyNeighbors()); assert.ok(talkedOn(one, 'dani', DAY));
  assert.equal(applyNeighbor(one, talk), null); assert.deepEqual(applyNeighbor(one, inverseNeighbor(state, talk)), state);
  const two = applyNeighbor(one, { ...talk, day: NEXT }); assert.deepEqual(two.met.dani, { first: DAY, last: NEXT, days: 2 });
  assert.deepEqual(applyNeighbor(two, inverseNeighbor(one, { ...talk, day: NEXT })), one);
  assert.deepEqual(readNeighbors(serializeNeighbors(two)), { ok: true, state: two }); assert.ok(readNeighbors(null).ok);
  assert.equal(readNeighbors(JSON.stringify({ version: NEIGHBOR_VERSION + 1, met: {} })).newer, true);
  for (const bad of ['{', '[]', '{"version":1}', JSON.stringify({ version: 1, met: { x: one.met.dani } }), JSON.stringify({ version: 1, met: { dani: { first: DAY, last: DAY, days: 0 } } })]) assert.deepEqual(readNeighbors(bad), { ok: false, newer: false }, bad);
  for (const bad of [null, { type: 'talk', who: 'toString', day: DAY }, { type: 'talk', who: 'dani', day: 'x' }, { type: 'setMet', who: 'dani', entry: {} }, { type: 'x', who: 'dani' }]) assert.equal(validateNeighbor(state, bad), false);
});

test('기록 저장기: 다른 탭의 것을 먼저 읽고, 읽지 못한 것 위에는 쓰지 않으며, 쓰지 못하면 이번 접속 동안 기억했다가 다음에 함께 적는다', async () => {
  const storage = memory(), a = createNeighborBook({ storage, locks: null }), b = createNeighborBook({ storage, locks: null });
  assert.deepEqual(await a.talk('dani', DAY), { fresh: true, saved: true });
  assert.deepEqual(await b.talk('dani', DAY), { fresh: false, saved: true }, '다른 탭에서 이미 이야기했다');
  await b.talk('haesol', DAY); assert.deepEqual(Object.keys(readNeighbors(storage.getItem(NEIGHBOR_KEY)).state.met), ['dani', 'haesol']);
  for (const raw of ['{깨짐', JSON.stringify({ version: 99, met: {} })]) {
    const s = memory({ [NEIGHBOR_KEY]: raw }), book = createNeighborBook({ storage: s, locks: null }); assert.ok(book.problem);
    assert.deepEqual(await book.talk('dani', DAY), { fresh: true, saved: false }); assert.equal(s.getItem(NEIGHBOR_KEY), raw); assert.equal(book.state.met.dani.days, 1, '이번 접속 동안은 기억한다');
  }
  const full = memory(); full.setItem = () => { throw new Error('가득 참'); }; const c = createNeighborBook({ storage: full, locks: null });
  assert.deepEqual(await c.talk('dani', DAY), { fresh: true, saved: false }); assert.equal(c.state.met.dani.days, 1);
  c.load(); assert.equal(c.state.met.dani.days, 1, '다시 읽어도 잊지 않는다'); assert.deepEqual(await c.talk('dani', DAY), { fresh: false, saved: false }); assert.equal(full.getItem(NEIGHBOR_KEY), null);
  delete full.setItem; full.setItem = (k, v) => full.map.set(k, v); assert.deepEqual(await c.talk('dani', DAY), { fresh: false, saved: true }, '쓸 수 있게 되면 같은 날 다시 말해도 적는다');
  assert.deepEqual(await c.talk('haesol', DAY), { fresh: true, saved: true });
  assert.deepEqual(Object.keys(readNeighbors(full.getItem(NEIGHBOR_KEY)).state.met), ['dani', 'haesol']);
  const none = createNeighborBook({ locks: null }); assert.deepEqual(await none.talk('dani', DAY), { fresh: true, saved: false });
});

test('잠금: 얻지 못하면 한 번만 하고, 하던 일이 실패하면 다시 하지 않는다', async () => {
  let n = 0; const work = () => { n++; return n; };
  assert.equal(await withNeighborLock(work, { request: () => Promise.reject(new Error('막힘')) }), 1);
  await assert.rejects(withNeighborLock(() => { n++; throw new Error('실패'); }, { request: (key, fn) => Promise.resolve().then(fn) })); assert.equal(n, 2);
});

test('말: 때마다 글이 있고, 같은 날에는 같은 차례이며, 되풀이해도 비지 않는다', () => {
  for (const who of NEIGHBOR_IDS) {
    for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const season of ['spring', 'summer', 'autumn', 'winter']) for (const weather of ['clear', 'rain']) {
      const now = { phase, season, weather }, lines = dayLines(who, DAY, now, { insects: true, crops: true, fish: true }, '소식');
      assert.ok(lines.length >= 6 && lines.every((l) => typeof l === 'string' && l && !/[{}]/.test(l)) && new Set(lines).size === lines.length, `${who} ${phase}`);
      assert.deepEqual(lines, dayLines(who, DAY, now, { insects: true, crops: true, fish: true }, '소식'));
      if (weather === 'rain') assert.equal(lines[0], season === 'winter' ? LINES[who].snow : LINES[who].rain);
    }
    assert.equal(talkLine(who, { day: DAY, met: false }), LINES[who].hello); assert.notEqual(talkLine(who, { day: DAY, met: false, nth: 1 }), LINES[who].hello);
    assert.equal(talkLine(who, { day: DAY, nth: 0 }), talkLine(who, { day: DAY, nth: dayLines(who, DAY).length }));
    for (const id of GIFT_ORDER) assert.ok(giftLine(who, id).includes(giftInfo(id).label) && !/[{}]/.test(giftLine(who, id)));
    assert.equal(STORIES[who].length, BONDS.length - 2); assert.deepEqual([0, 1, 2, 3, 4].map((b) => storiesAt(who, b).length), [0, 0, 1, 2, 3]); assert.ok(againLine(who));
  }
  assert.equal(josa('해솔', '과', '와'), '해솔과'); assert.equal(josa('단이', '과', '와'), '단이와');
  assert.equal(newsLine('haesol', {}), ''); assert.match(newsLine('haesol', { fish: '고등어' }), /고등어가/); assert.match(newsLine('dani', { ripe: 2 }), /2칸/); assert.match(newsLine('boreum', { insect: '잠자리' }), /잠자리를/);
});

test('수첩의 이웃 칸: 만난 주민만 적고, 좋아하는 것은 건네 본 뒤에만 적는다', () => {
  assert.deepEqual(neighborPages(emptyNeighbors(), undefined, {}), { rows: [], unmet: true });
  const state = applyNeighbor(emptyNeighbors(), { type: 'talk', who: 'boreum', day: DAY });
  const page = neighborPages(state, { boreum: { items: { sunflower: 1, turnip: 1 }, last: DAY } }, { boreum: { items: { pinecone: 1 }, last: NEXT } });
  assert.equal(page.rows.length, 1); assert.ok(page.unmet);
  assert.deepEqual({ ...page.rows[0], about: '' }, { who: 'boreum', label: '보름', about: '', bond: 2, bondLabel: '가까운 이웃', first: DAY, days: 1, given: 3, liked: ['해바라기'] });
  // 이야기한 기록을 잃었어도 건넨 것이 있으면 적는다
  assert.equal(neighborPages(emptyNeighbors(), { dani: { items: { turnip: 1 }, last: DAY } }, {}).rows[0].first, null);
});

test('규칙 파일은 three.js 와 DOM 을 부르지 않는다', () => {
  for (const name of ['gifts', 'neighbors', 'neighbor-talk', 'neighbors-book']) { const text = readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8'); assert.ok(!/three|document\.|window\./.test(text.replace(/\/\/.*$/gm, '')), name); }
  assert.ok(FISH_ORDER.length);
});

test('이미 건넨 것이 있는 기록에서 어느 명령을 해도 건넨 것이 남고, 되돌리면 정확히 같다', () => {
  const s = farmWith({ turnip: 9 }, { seeds: { turnip: 2 }, gifts: { dani: { items: { turnip: 2, mackerel: 1 }, last: DAY } } }), at = Date.parse('2026-12-24T03:00:00Z');
  const caught = { mackerel: 9 };
  const steps = [{ type: 'give', who: 'haesol', id: 'turnip', day: NEXT }, { type: 'give', who: 'dani', id: 'mackerel', day: NEXT, caught }, { type: 'make', item: 'turnip_basket' }, { type: 'saveSeed', crop: 'turnip' }, { type: 'plant', plot: 0, crop: 'turnip', at }];
  let ran = 0;
  for (const cmd of steps) {
    const check = s.can(cmd); assert.ok(check.ok, `${cmd.type}: ${check.reason}`);
    const before = JSON.parse(JSON.stringify(s.state)), r = s.dispatch(cmd); assert.ok(r.ok);
    if (cmd.type !== 'give') assert.deepEqual(s.state.gifts, before.gifts, `${cmd.type} 이 건넨 것을 건드리지 않는다`);
    const after = JSON.parse(JSON.stringify(s.state)); assert.ok(s.dispatch(r.inverse).ok); assert.deepEqual(JSON.parse(JSON.stringify(s.state)), before, `${cmd.type} 되돌리기`);
    assert.ok(s.dispatch(cmd).ok); assert.deepEqual(JSON.parse(JSON.stringify(s.state)), after); ran++;
  }
  assert.equal(ran, steps.length);
  // 가진 것보다 많이 건넨 상태로 통째로 바꿀 수 없다. 씨앗으로 돌린 것도 뺀다
  const whole = farm.inverseOf(farmWith({ turnip: 3 }, { seeded: { turnip: 1 } }).state);
  assert.equal(farm.createFarmStore().can({ ...whole, gifts: { dani: { items: { turnip: 3 }, last: DAY } } }).ok, false);
  assert.equal(farm.createFarmStore().can({ ...whole, gifts: { dani: { items: { turnip: 2 }, last: DAY } } }).ok, true);

  const g = gatherWith({ pinecone: 9 }); assert.ok(g.dispatch({ type: 'give', who: 'dani', id: 'pinecone', day: DAY }).ok);
  const fire = Object.keys(gather.CRAFT).find((i) => gather.CRAFT[i].cost.pinecone === 4);
  for (const cmd of [{ type: 'give', who: 'haesol', id: 'pinecone', day: DAY }, { type: 'craft', item: fire }]) {
    const before = JSON.parse(JSON.stringify(g.state)), r = g.dispatch(cmd); assert.ok(r.ok, cmd.type);
    if (cmd.type === 'craft') assert.deepEqual(g.state.gifts, before.gifts);
    assert.ok(g.dispatch(r.inverse).ok); assert.deepEqual(JSON.parse(JSON.stringify(g.state)), before, cmd.type); assert.ok(g.dispatch(cmd).ok);
  }
});

test('꾸미기의 되돌리기: 치운 뒤 건넨 것은 다시 놓이지 않고, 건네지 않은 것은 예전처럼 되돌려진다', () => {
  for (const redo of [false, true]) {
    const home = createStore(createState(), 'p1'), g = gatherWith({ pinecone: 1 }), guard = gather.createFoundBackGuard(g);
    const history = createHistory(home, { guard: (c) => gather.checkFoundCommands(home.state, g.state, c), guardBack: (c) => guard(home.state, c) });
    const placed = () => gather.placedFound(home.state).pinecone;
    const part = Object.keys(PARTS).find((id) => PARTS[id].found === 'pinecone');
    assert.ok(history.run([{ type: 'placeObject', space: 'yard', id: 'pc', part, x: 2, y: 2, rot: 0, by: 'p1' }]).ok, '놓기');
    if (redo) assert.ok(history.undo().ok); else assert.ok(history.run([{ type: 'removeObject', space: 'yard', id: 'pc' }]).ok);
    assert.equal(placed(), 0);
    // 건네지 않았으면 되돌리고 다시 할 수 있다
    assert.ok((redo ? history.redo() : history.undo()).ok); assert.equal(placed(), 1);
    assert.ok((redo ? history.undo() : history.redo()).ok); assert.equal(placed(), 0);
    assert.ok(g.dispatch({ type: 'give', who: 'dani', id: 'pinecone', day: DAY, placed: { pinecone: 0 } }).ok);
    const r = redo ? history.redo() : history.undo(); assert.equal(r.ok, false); assert.match(r.reason, /솔방울 1개는 다시 놓지 않았습니다/); assert.equal(placed(), 0);
  }
  assert.equal(gather.foundShort({ owned: 0, available: 0, count: 1 }), '남은 것 없음'); assert.match(gather.foundHint('pinecone', { owned: 0, placed: 0, available: 0, count: 1 }), /모두 썼습니다/);
});

test('모두 치운 뒤 하나를 건네고 되돌리면 건넨 것만 빠지고 나머지는 돌아온다. 다시 하기와 되돌리기도 이어진다', () => {
  const home = createStore(createState(), 'p1'), g = gatherWith({ pinecone: 2, feather: 1 }), guard = gather.createFoundBackGuard(g);
  const history = createHistory(home, { guard: (c) => gather.checkFoundCommands(home.state, g.state, c), guardBack: (c) => guard(home.state, c) });
  const part = (kind) => Object.keys(PARTS).find((id) => PARTS[id].found === kind), put = (id, name, x) => ({ type: 'placeObject', space: 'yard', id, part: name, x, y: 2, rot: 0, by: 'p1' });
  const ids = () => Object.keys(home.state.spaces.yard.objects).sort();
  const chair = Object.keys(PARTS).find((id) => /chair|stool/.test(id));
  for (const cmd of [put('a', part('pinecone'), 1), put('b', part('pinecone'), 3), put('c', part('feather'), 5), put('d', chair, 7)]) assert.ok(history.run([cmd]).ok, cmd.part);
  assert.ok(history.run(['a', 'b', 'c', 'd'].map((id) => ({ type: 'removeObject', space: 'yard', id }))).ok); assert.deepEqual(ids(), []);
  assert.ok(g.dispatch({ type: 'give', who: 'dani', id: 'pinecone', day: DAY, placed: {} }).ok);
  const r = history.undo(); assert.ok(r.ok); assert.match(r.note, /솔방울 1개/);
  assert.equal(ids().length, 3); assert.ok(ids().includes('c') && ids().includes('d')); assert.equal(gather.placedFound(home.state).pinecone, 1);
  assert.ok(history.redo().ok); assert.deepEqual(ids(), []); const again = history.undo(); assert.ok(again.ok); assert.equal(ids().length, 3); assert.equal(again.note, undefined);
});

test('쓴 적이 없으면 가진 것보다 많이 놓인 집의 되돌리기를 막지 않는다(줍기를 저장하지 못해 되돌아간 때도)', () => {
  const home = createStore(createState(), 'p1'), g = gatherWith({ pinecone: 1 }), guard = gather.createFoundBackGuard(g), part = Object.keys(PARTS).find((id) => PARTS[id].found === 'pinecone');
  for (const [id, x] of [['a', 1], ['b', 3], ['c', 5]]) assert.ok(home.dispatch({ type: 'placeObject', space: 'yard', id, part, x, y: 2, rot: 0, by: 'p1' }).ok);
  const history = createHistory(home, { guardBack: (c) => guard(home.state, c) }), before = g.state;
  assert.ok(g.dispatch({ type: 'setGatherEntry', kind: 'pinecone', entry: { best: gather.GATHER.pinecone.min, first: DAY, count: 2 } }).ok); g.replace(before);
  assert.ok(history.run([{ type: 'removeObject', space: 'yard', id: 'b' }]).ok); assert.deepEqual(history.undo(), { ok: true, spaces: ['yard'] }); assert.equal(gather.placedFound(home.state).pinecone, 3);
});

test('다시 놓을 수 없게 된 것은 남은 기록에서도 빠진다: 다른 가구의 다시 하기가 이어지고 헛누름이 없다', () => {
  const part = Object.keys(PARTS).find((id) => PARTS[id].found === 'pinecone'), chair = Object.keys(PARTS).find((id) => /chair|stool/.test(id));
  const put = (id, name, x) => ({ type: 'placeObject', space: 'yard', id, part: name, x, y: 2, rot: 0, by: 'p1' }), gone = (id) => ({ type: 'removeObject', space: 'yard', id });
  const start = () => {
    const home = createStore(createState(), 'p1'), g = gatherWith({ pinecone: 1 }), guard = gather.createFoundBackGuard(g);
    return { home, history: createHistory(home, { guardBack: (c) => guard(home.state, c) }), ids: () => Object.keys(home.state.spaces.yard.objects).sort(), give: () => assert.ok(g.dispatch({ type: 'give', who: 'dani', id: 'pinecone', day: DAY, placed: {} }).ok) };
  };
  const a = start(); for (const c of [[put('a', part, 1)], [put('d', chair, 7)], [gone('a'), gone('d')]]) assert.ok(a.history.run(c).ok);
  for (let i = 0; i < 3; i++) assert.ok(a.history.undo().ok); a.give();
  assert.equal(a.history.redo().ok, false); assert.ok(a.history.redo().ok); assert.deepEqual(a.ids(), ['d']); assert.ok(a.history.redo().ok); assert.deepEqual(a.ids(), []);
  const b = start(); for (const c of [[put('d', chair, 7)], [put('a', part, 1)], [{ type: 'moveObject', space: 'yard', id: 'a', x: 3, y: 2, rot: 0 }], [gone('a')]]) assert.ok(b.history.run(c).ok, JSON.stringify(c));
  b.give(); assert.match(b.history.undo().reason, /솔방울 1개/); assert.ok(b.history.undo().ok); assert.deepEqual(b.ids(), []);
});

test('가구가 많은 마당을 치우고 하나를 건넨 뒤에도 되돌리기가 집 전체를 거듭 셈하지 않는다', () => {
  const home = createStore(createState(), 'p1'), g = gatherWith({ pinecone: 1 }), guard = gather.createFoundBackGuard(g), part = Object.keys(PARTS).find((id) => PARTS[id].found === 'pinecone');
  assert.ok(g.dispatch({ type: 'give', who: 'dani', id: 'pinecone', day: DAY, placed: {} }).ok);
  let looked = 0; const house = new Proxy(home.state, { get: (t, k, r) => { if (k === 'spaces') looked++; return Reflect.get(t, k, r); } });
  const other = Object.keys(PARTS).find((id) => /chair|stool/.test(id)), cmds = [{ type: 'placeObject', space: 'yard', id: 'a', part, x: 1, y: 2, rot: 0, by: 'p1' }, ...Array.from({ length: 60 }, (_, i) => ({ type: 'placeObject', space: 'yard', id: `f${i}`, part: other, x: 1, y: 2, rot: 0, by: 'p1' }))];
  assert.deepEqual(guard(house, cmds).skip, ['a']); assert.ok(looked < 10, `집을 ${looked}번 봤다`);
});

test('권하는 말: 가 보지 않은 곳만 날마다 하나씩 권하고, 다 가 보았으면 말하지 않는다', () => {
  const all = { orchard: true, market: true, isle: true, stage: true, wood: true, deepwood: true };
  assert.notEqual(inviteLine('dani', '2026-12-24', all), inviteLine('dani', '2026-12-25', all));
  for (const day of ['2026-12-24', '2026-12-25']) assert.match(inviteLine('dani', day, { market: true }), /장터/);
  assert.match(inviteLine('haesol', '2026-12-24', { isle: true }), /조개섬/); assert.match(inviteLine('boreum', '2026-12-24', { wood: true }), /그늘/); assert.match(inviteLine('boreum', '2026-12-24', { deepwood: true }), /초원 북쪽 끝/);
  for (const who of ['dani', 'haesol', 'boreum']) { assert.equal(inviteLine(who, '2026-12-24', {}), ''); assert.equal(inviteLine(who, '2026-12-24'), ''); }
  assert.equal(inviteLine('nobody', '2026-12-24', all), '');
  // 권하는 말은 날씨 다음, 다른 말보다 먼저다. 처음 만난 주민도 인사 바로 다음에 한다
  const sunny = { phase: 'day', weather: 'clear', season: 'summer' }, line = inviteLine('haesol', '2026-12-24', { isle: true });
  assert.equal(dayLines('haesol', '2026-12-24', sunny, {}, '소식', line)[0], line); assert.equal(dayLines('haesol', '2026-12-24', { ...sunny, weather: 'rain' }, {}, '', line)[1], line);
  assert.equal(talkLine('haesol', { day: '2026-12-24', now: sunny, nth: 1, met: false, invite: line }), line);
});
