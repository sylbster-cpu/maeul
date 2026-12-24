// 친구 거래(15단계의 셋째 묶음): 기록에 적는 법, 옛 기록 읽기, 장부의 차례, 접속이 어디서 끊겨도 물건의 수가 맞는지
import test from 'node:test';
import assert from 'node:assert/strict';
import * as log from '../src/trade-log.js';
import * as book from '../src/trade-book.js';
import { createTradeBag, TRADE_KINDS } from '../src/trade-bag.js';
import { readTrade, takenHere } from '../src/trade.js';
import { HOME_PRICE_IDS } from '../src/market.js';
import * as farm from '../src/farming.js';
import * as gather from '../src/gathering.js';
import * as care from '../src/care.js';
import { FISHING_KEY, createFishingSaver, createFishingState } from '../src/fishing.js';

const DAY = '2026-12-24', T = (n) => 'Trade' + String(n).padStart(15, '0'), ROOM = 'RoomRoomRoomRoom1234', A = 'aliceAa12345678', B = 'bobbyBb12345678';
const memory = () => { const map = new Map(); return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }; };
const farmOf = (crops, more = {}) => ({ ...farm.createFarmState(), crops: Object.fromEntries(Object.entries(crops).map(([id, count]) => [id, { count, first: DAY }])), ...more });
const run = (mod, state, ...cmds) => cmds.reduce((s, cmd) => { const v = mod.validate(s, cmd); assert.equal(v.ok, true, JSON.stringify([cmd, v])); return mod.apply(s, cmd); }, state);

test('종류는 마을에서 얻는 것의 장터 값과 같고, 기록마다 맡은 것이 하나씩 있다', () => { assert.deepEqual([...TRADE_KINDS].sort(), [...HOME_PRICE_IDS].sort()); });
test('농사 기록: 내보내면 줄고 돌려놓으면 되돌아오며, 같은 거래는 한 번만 적힌다. 받은 것은 쓰고 팔 수 있지만 거둔 수는 그대로다', () => {
  let s = farmOf({ turnip: 5 }); const out = { type: 'tradeOut', id: T(1), kind: 'turnip', n: 3 };
  const gone = run(farm, s, out); assert.equal(farm.cropLeft(gone, 'turnip'), 2); assert.equal(farm.cropCount(gone, 'turnip'), 5); assert.equal(farm.validate(gone, out).done, true);
  assert.equal(farm.validate(gone, { ...out, n: 2 }).ok, false); assert.equal(farm.validate(gone, { ...out, n: 2 }).done, undefined); assert.equal(farm.validate(gone, { type: 'tradeOut', id: T(2), kind: 'turnip', n: 3 }).ok, false);
  const back = run(farm, gone, { type: 'tradeBack', id: T(1), kind: 'turnip' }); assert.deepEqual(back, s); assert.equal(farm.validate(back, { type: 'tradeBack', id: T(1) }).done, true);
  assert.deepEqual(run(farm, gone, farm.inverseOf(s)), s);
  s = run(farm, gone, { type: 'tradeIn', id: T(1), kind: 'strawberry', n: 4 }); assert.equal(farm.cropLeft(s, 'strawberry'), 4); assert.equal(farm.cropCount(s, 'strawberry'), 0); assert.equal(farm.validate(s, { type: 'tradeIn', id: T(1), kind: 'strawberry', n: 4 }).done, true);
  s = run(farm, s, { type: 'sell', id: 'strawberry', n: 2, day: DAY }, { type: 'make', item: 'berry_basket' }); assert.equal(farm.cropLeft(s, 'strawberry'), 0);
  assert.deepEqual(farm.parseFarm(farm.serializeFarm(s)), { ok: true, state: s, dropped: 0 }); assert.equal(farm.validate(farm.createFarmState(), { ...farm.inverseOf(s) }).ok, true);
});
test('물고기는 낚은 수에서 빼고, 받은 것은 낚은 적이 없어도 가진 것이 된다', () => {
  let s = farm.createFarmState(); const out = { type: 'tradeOut', id: T(1), kind: 'carp', n: 2 };
  assert.equal(farm.validate(s, out).ok, false); s = run(farm, s, { ...out, caught: { carp: 2 } }); assert.equal(farm.fishLeft(s, { carp: 2 }, 'carp'), 0);
  s = run(farm, s, { type: 'tradeIn', id: T(2), kind: 'goby', n: 3 }); assert.equal(farm.fishLeft(s, {}, 'goby'), 3); s = run(farm, s, { type: 'sell', id: 'goby', n: 3, day: DAY, caught: {} }); assert.equal(farm.fishLeft(s, {}, 'goby'), 0);
  assert.equal(farm.parseFarm(farm.serializeFarm(s)).dropped, 0);
});
test('채집과 농원 기록도 같다. 집에 놓은 것은 내보내지 못한다', () => {
  const g0 = run(gather, gather.createGatherState(), { type: 'setGatherEntry', kind: 'pinecone', entry: { best: gather.GATHER.pinecone.min, first: DAY, count: 5 } }), out = { type: 'tradeOut', id: T(1), kind: 'pinecone', n: 3 };
  assert.equal(gather.validate(g0, { ...out, placed: { pinecone: 3 } }).ok, false);
  const g1 = run(gather, g0, { ...out, placed: { pinecone: 2 } }); assert.equal(gather.ownedFound(g1).pinecone, 2); assert.deepEqual(run(gather, g1, gather.inverseOf(g0, out)), g0); assert.deepEqual(run(gather, g1, { type: 'tradeBack', id: T(1), kind: 'pinecone' }), g0);
  const g2 = run(gather, g1, { type: 'tradeIn', id: T(1), kind: 'feather', n: 2 }, { type: 'sell', id: 'feather', n: 1, day: DAY }); assert.equal(gather.ownedFound(g2).feather, 1); assert.deepEqual(gather.parseGather(gather.serializeGather(g2)), { ok: true, state: g2, dropped: 0 });
  const c0 = { ...care.createCareState(), got: { apple: { count: 4, first: DAY } } }, c1 = run(care, c0, { type: 'tradeOut', id: T(1), kind: 'apple', n: 4 }, { type: 'tradeIn', id: T(1), kind: 'honey', n: 2 }, { type: 'make', item: 'honey_pot' });
  assert.equal(care.careLeft(c1, 'apple'), 0); assert.equal(care.careLeft(c1, 'honey'), 0); assert.equal(care.careMade(c1, 'honey_pot'), 1); assert.deepEqual(care.parseCare(care.serializeCare(c1)), { ok: true, state: c1, dropped: 0 }); assert.deepEqual(run(care, c1, care.inverseOf(c0)), c0);
  // 받은 것을 쓴 뒤에는 받은 것을 없던 일로 하지 못한다(기록이 음수가 되지 않는다)
  assert.equal(care.validate(c1, { ...care.inverseOf(c1), traded: {} }).ok, false); assert.equal(gather.validate(g2, { type: 'setTraded', traded: {} }).ok, false); assert.equal(farm.validate(farmOf({}), { ...farm.inverseOf(farmOf({ turnip: 1 })), traded: { [T(1)]: { turnip: -2 } } }).ok, false);
});
test('옛 판의 기록은 그대로 읽히고 주고받은 것이 비어 있다', () => {
  const f = JSON.parse(farm.serializeFarm(farmOf({ turnip: 5 }, { sold: { turnip: 1 }, earned: 2 }))); delete f.traded; f.version = 9; const rf = farm.parseFarm(JSON.stringify(f)); assert.equal(rf.ok, true); assert.equal(rf.dropped, 0); assert.deepEqual(rf.state, farmOf({ turnip: 5 }, { sold: { turnip: 1 }, earned: 2 }));
  const c = JSON.parse(care.serializeCare({ ...care.createCareState(), got: { apple: { count: 4, first: DAY } }, sold: { apple: 1 }, earned: 3 })); delete c.traded; c.version = 1; const rc = care.parseCare(JSON.stringify(c)); assert.equal(rc.ok, true); assert.equal(rc.dropped, 0); assert.equal(care.careLeft(rc.state, 'apple'), 3); assert.deepEqual(rc.state.traded, {});
  const g = JSON.parse(gather.serializeGather(run(gather, gather.createGatherState(), { type: 'setGatherEntry', kind: 'feather', entry: { best: gather.GATHER.feather.min, first: DAY, count: 2 } }))); delete g.traded; g.version = 6; const rg = gather.parseGather(JSON.stringify(g)); assert.equal(rg.ok, true); assert.equal(rg.dropped, 0); assert.equal(gather.ownedFound(rg.state).feather, 2);
});
test('깨진 주고받기 항목만 거르고, 거둔 것보다 많이 내보낸 기록은 뒤의 것부터 뺀다', () => {
  const known = (k) => ['turnip', 'apple'].includes(k);
  for (const bad of [{ x: { turnip: -1 } }, { [T(1)]: { turnip: 0 } }, { [T(1)]: { turnip: 1.5 } }, { [T(1)]: { turnip: -100 } }, { [T(1)]: { turnip: -1, apple: -1 } }, { [T(1)]: {} }, { [T(1)]: { rock: 1 } }, { [T(1)]: null }]) { assert.equal(log.tradedFits(bad, known), false, JSON.stringify(bad)); assert.deepEqual(log.trimTraded(bad, known), { traded: {}, dropped: 1 }); }
  assert.deepEqual(log.trimTraded({ [T(1)]: { turnip: -3 }, [T(2)]: { turnip: -3, apple: 1 } }, known, (k) => (k === 'turnip' ? 4 : 0)), { traded: { [T(1)]: { turnip: -3 }, [T(2)]: { apple: 1 } }, dropped: 1 });
  assert.deepEqual(log.trimTraded('x', known), { traded: {}, dropped: 1 }); assert.deepEqual(log.trimTraded(undefined, known), { traded: {}, dropped: 0 });
});
const line = (more = {}) => ({ room: ROOM, uid: A, side: 'post', mark: 'tree', give: { id: 'turnip', n: 2 }, want: { id: 'apple', n: 1 }, claim: '', posted: false, ...more });
test('장부: 명령과 되돌리는 명령, 되읽기, 더 새로운 판과 깨진 것', () => {
  const s0 = book.createTradeBook(), s1 = run(book, s0, { type: 'begin', id: T(1), line: line() }); assert.equal(book.validate(s1, { type: 'begin', id: T(1), line: line() }).ok, false); assert.deepEqual(run(book, s1, book.inverseOf(s0)), s0);
  const s2 = run(book, s1, { type: 'posted', id: T(1) }); assert.equal(s2.lines[T(1)].posted, true); assert.deepEqual(run(book, s2, { type: 'finish', id: T(1) }), s0); assert.deepEqual(book.parseTrades(book.serializeTrades(s2)), { ok: true, state: s2, dropped: 0 });
  for (const bad of [line({ side: 'take' }), line({ claim: T(9) }), line({ give: { id: 'Rock!', n: 1 } }), line({ want: { id: 'turnip', n: 1 } }), line({ mark: 'sun' }), line({ extra: 1 }), line({ side: 'take', claim: T(9), posted: true })]) assert.equal(book.lineFits(bad), false, JSON.stringify(bad));
  const st = memory(), saver = book.createTradeSaver(st), newer = JSON.stringify({ format: 'trade-book', version: 2, lines: {} }); st.setItem(book.TRADES_KEY, newer); assert.equal(saver.load().newer, true); assert.equal(saver.save(s1), false); assert.equal(st.getItem(book.TRADES_KEY), newer);
  // 깨진 장부는 옆에 남기고 빈 장부로 시작한다. 또 깨져도 앞의 것을 덮지 않는다
  st.setItem(book.TRADES_KEY, '{'); assert.equal(saver.load().broken, true); assert.equal(st.getItem(book.TRADES_KEY + ':broken'), '{'); assert.equal(saver.save(s1), true); assert.deepEqual(saver.load().state, s1);
  st.setItem(book.TRADES_KEY, '['); assert.equal(saver.load().ok, true); assert.deepEqual([st.getItem(book.TRADES_KEY + ':broken'), st.getItem(book.TRADES_KEY + ':broken2')], ['{', '[']);
  // 나중에 늘어날 종류의 줄은 지우지 않는다. 새로 시작하지는 못한다
  const later = line({ give: { id: 'new_fruit', n: 1 } }), kept = JSON.stringify({ format: 'trade-book', version: 1, lines: { [T(3)]: later } }); st.setItem(book.TRADES_KEY, kept); assert.deepEqual(saver.load().state.lines, { [T(3)]: later }); assert.equal(book.validate(s0, { type: 'begin', id: T(3), line: later }).ok, false);
});

// 가짜 서버: 문서 하나씩의 상태만 지킨다. trouble() 이 'lost' 면 적힌 뒤에 응답을 잃고, 'down' 이면 적히지 않고, 'late' 면 나중에(flush) 적힌다
function fakeServer() {
  const docs = new Map(), late = []; let n = 0;
  const service = (uid, trouble) => {
    const act = async (work) => { const t = trouble(); if (t === 'down') throw Object.assign(new Error('끊김'), { code: 'unavailable' }); if (t === 'late') { late.push(work); throw new Error('응답 없음'); } const r = work(); if (t === 'lost') throw new Error('응답 없음'); return structuredClone(r); };
    const offer = (o, state) => ({ version: 1, uid, mark: o.mark, give: o.give, want: o.want, to: o.to || '', state, by: '', byMark: '', claim: '' }), read = (id) => (docs.has(id) ? readTrade(id, docs.get(id)) : null);
    const make = (id, o, state, step) => () => { if (!docs.has(id)) docs.set(id, offer(o, state)); else if (step && docs.get(id).state === 'open') docs.set(id, { ...docs.get(id), ...step }); return read(id); };
    return { uid, newId: () => T(++n), newClaim: () => 'Claim' + String(++n).padStart(15, '0'), get: (room, id) => act(() => read(id)), look: (room, id) => act(() => read(id)),
      post: (room, id, o) => act(make(id, o, 'open')), cancel: (room, id, o) => act(make(id, o, 'cancelled', { state: 'cancelled' })),
      take: (room, id, mark, claim) => act(() => { const d = docs.get(id); if (d.state === 'open') docs.set(id, { ...d, state: 'taken', by: uid, byMark: mark, claim }); return read(id); }) };
  };
  return { docs, service, flush: () => { while (late.length) late.shift()(); } };
}
function device(server, uid, crops, trouble, crash = () => false) {
  const storage = memory(); createFishingSaver(storage).save?.(createFishingState()); storage.setItem(farm.FARM_KEY, farm.serializeFarm(farmOf(crops)));
  storage.setItem(care.CARE_KEY, care.serializeCare({ ...care.createCareState(), got: { apple: { count: 10, first: DAY } } }));
  const bag = createTradeBag({ storage }), stop = () => { if (crash()) throw new Error('탭이 닫힘'); };
  const ledger = { wrote: (id) => bag.wrote(id), move: async (cmd) => { stop(); const r = await bag.move(cmd); stop(); return r; } };
  return { storage, bag, flow: book.createTradeFlow({ saver: book.createTradeSaver(storage), ledger, service: server.service(uid, trouble) }) };
}
test('차례: 바꾸기, 건네기, 거두기, 남이 먼저 받음', async () => {
  const server = fakeServer(), ok = () => 'ok', a = device(server, A, { turnip: 10 }, ok), b = device(server, B, { strawberry: 10 }, ok), c = device(server, 'carolCc12345678', {}, ok);
  const p = await a.flow.post(ROOM, 'tree', { id: 'turnip', n: 4 }, { id: 'strawberry', n: 2 }); assert.equal(p.state, 'open'); assert.equal(a.bag.have().turnip, 6);
  const trade = readTrade(p.id, server.docs.get(p.id)); assert.equal((await c.flow.take(ROOM, 'star', trade)).state, 'no'); assert.deepEqual(c.flow.lines(), {}); // 줄 것이 없으면 시작하지 않는다
  assert.equal((await b.flow.take(ROOM, 'wind', trade)).state, 'got'); assert.deepEqual([b.bag.have().strawberry, b.bag.have().turnip], [8, 4]); assert.equal(a.bag.have().strawberry, undefined);
  assert.equal((await a.flow.resume())[0].state, 'got'); assert.deepEqual([a.bag.have().turnip, a.bag.have().strawberry], [6, 2]); assert.deepEqual([a.flow.lines(), b.flow.lines()], [{}, {}]);
  const g = await a.flow.post(ROOM, 'tree', { id: 'apple', n: 3 }, null), gift = readTrade(g.id, server.docs.get(g.id)); assert.equal((await c.flow.take(ROOM, 'star', gift)).state, 'got'); assert.equal(c.bag.have().apple, 13);
  assert.equal((await b.flow.take(ROOM, 'wind', gift)).state, 'back'); assert.equal(b.bag.have().apple, 10); assert.equal((await a.flow.resume())[0].state, 'given');
  // 낡은 목록으로 끝난 거래를 다시 받지 못한다(두 번 누르기). 내 것과 다른 친구에게 건넨 것은 시작하지 않는다
  const before = b.bag.have(); assert.equal((await b.flow.take(ROOM, 'wind', trade)).state, 'no'); assert.deepEqual(b.bag.have(), before); assert.deepEqual(b.flow.lines(), {});
  assert.equal((await a.flow.take(ROOM, 'tree', trade)).state, 'no'); const only = await a.flow.post(ROOM, 'tree', { id: 'apple', n: 1 }, null, B), its = readTrade(only.id, server.docs.get(only.id)); assert.equal((await c.flow.take(ROOM, 'star', its)).state, 'no'); assert.deepEqual([a.flow.lines()[only.id].side, c.flow.lines()], ['post', {}]); await a.flow.cancel(only.id, 'tree');
  const r = await a.flow.post(ROOM, 'tree', { id: 'turnip', n: 6 }, null); assert.equal(a.bag.have().turnip, undefined); assert.equal((await a.flow.cancel(r.id, 'tree')).state, 'back'); assert.equal(a.bag.have().turnip, 6); assert.equal((await a.flow.post(ROOM, 'tree', { id: 'turnip', n: 7 }, null)).state, 'no');
});
test('접속과 탭이 아무 데서나 끊겨도, 다시 이어지면 모두의 물건을 더한 수가 처음과 같다(2000번)', async () => {
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const ends = {};
  for (let k = 0; k < 2000; k++) {
    let calm = false; const trouble = () => { if (calm) return 'ok'; const r = rnd(); return r < 0.18 ? 'lost' : r < 0.32 ? 'down' : r < 0.46 ? 'late' : 'ok'; }, crash = () => !calm && rnd() < 0.08;
    const server = fakeServer(), a = device(server, A, { turnip: 9 }, trouble, crash), b = device(server, B, { strawberry: 9 }, trouble, crash), b2 = device(server, B, { strawberry: 9 }, trouble, crash), all = [a, b, b2];
    const total = () => { const sum = {}; for (const d of all) for (const [id, n] of Object.entries(d.bag.have())) sum[id] = (sum[id] || 0) + n; return sum; }, start = total();
    const want = rnd() < 0.5 ? { id: 'strawberry', n: 3 } : null, go = async (work) => { try { return await work(); } catch { return null; } };
    await go(() => a.flow.post(ROOM, 'tree', { id: 'turnip', n: 4 }, want));
    for (let step = 0; step < 5; step++) {
      const id = [...server.docs.keys()][0], d = all[Math.floor(rnd() * 3)], r = rnd();
      if (r < 0.25) server.flush(); else if (r < 0.5) await go(() => d.flow.resume()); else if (d === a) { if (r < 0.65 && Object.keys(a.flow.lines()).length) await go(() => a.flow.cancel(Object.keys(a.flow.lines())[0], 'tree')); } else if (id && server.docs.get(id).state === 'open') await go(() => d.flow.take(ROOM, 'wind', readTrade(id, server.docs.get(id))));
    }
    calm = true; if (rnd() < 0.5) server.flush(); for (const d of all) await d.flow.resume(); server.flush(); for (const d of all) await d.flow.resume(); for (const id of Object.keys(a.flow.lines())) await a.flow.cancel(id, 'tree');
    assert.deepEqual(all.map((d) => Object.keys(d.flow.lines()).length), [0, 0, 0], `남은 장부 ${k}`); assert.deepEqual(total(), start, `물건의 합 ${k}`);
    const state = [...server.docs.values()][0]?.state || '없음'; ends[state] = (ends[state] || 0) + 1;
  }
  assert.ok(ends.taken > 200 && ends.cancelled > 200, JSON.stringify(ends));
});

// 독립 검토(2026-12-24)가 찾은 경우를 섞는다: 낡은 목록으로 끝난 거래를 다시 받기, 장부 저장 실패, 쉼터를 나갔다 들어오기, 여러 거래가 함께, 낸 것과 받은 것이 다른 기록에 있음
test('낡은 목록, 저장 실패, 나갔다 들어오기, 두 기기를 섞어도 물건의 합이 그대로다(1200번)', async () => {
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = (a) => a[Math.floor(rnd() * a.length)], C = 'carolCc12345678';
  const denied = () => Object.assign(new Error('거절'), { code: 'permission-denied' }), go = async (work) => { try { return await work(); } catch { return null; } };
  let wrong = 0, left = 0, takes = 0;
  for (let k = 0; k < 1200; k++) {
    let calm = false, n = 0; const newId = (p) => p + String(++n).padStart(15, '0'), docs = new Map(), late = [], members = new Set([A, B, C]);
    const service = (uid) => {
      const see = (id) => { const d = docs.get(id); if (!members.has(uid) && !(d && (d.uid === uid || d.by === uid))) return { id, state: 'gone' }; return d ? readTrade(id, d) : null; };
      const act = async (work) => { const r = calm ? 1 : rnd(); if (r < 0.12) throw new Error('끊김'); if (r < 0.24) { late.push(work); throw new Error('응답 없음'); } const out = work(); if (r < 0.36) throw new Error('응답 없음'); return structuredClone(out); };
      const make = (id, l, state) => { if (docs.has(id)) return true; if (members.has(uid)) docs.set(id, { version: 1, uid, mark: l.mark, give: l.give, want: l.want, to: '', state, by: '', byMark: '', claim: '' }); return false; };
      return { uid, newId: () => newId('Trade'), newClaim: () => newId('Claim'), get: (_, id) => act(() => { const t = see(id); if (t?.state === 'gone') throw denied(); return t; }), look: (_, id) => act(() => see(id)),
        post: (_, id, l) => act(() => { make(id, l, 'open'); return see(id); }), cancel: (_, id, l) => act(() => { if (make(id, l, 'cancelled') && docs.get(id).state === 'open') docs.get(id).state = 'cancelled'; return see(id); }),
        take: (_, id, mark, claim) => act(() => { const d = docs.get(id); if (d.state === 'open' && members.has(uid)) { if (d.uid === uid) throw denied(); Object.assign(d, { state: 'taken', by: uid, byMark: mark, claim }); } return see(id); }) };
    };
    const one = (uid) => {
      const storage = memory(), bag = createTradeBag({ storage }), saver = book.createTradeSaver(storage), boom = () => { if (!calm && rnd() < 0.05) throw new Error('탭이 닫힘'); };
      storage.setItem(farm.FARM_KEY, farm.serializeFarm(farmOf({ turnip: 9, strawberry: 9 }))); storage.setItem(care.CARE_KEY, care.serializeCare({ ...care.createCareState(), got: { apple: { count: 9, first: DAY } } }));
      return { uid, bag, flow: book.createTradeFlow({ saver: { ...saver, save: (x) => (!calm && rnd() < 0.05 ? false : saver.save(x)) }, ledger: { wrote: (id) => bag.wrote(id), move: async (cmd) => { boom(); const r = await bag.move(cmd); boom(); return r; } }, service: service(uid) }) };
    };
    const all = [one(A), one(B), one(B), one(C)], total = () => { const sum = {}; for (const d of all) for (const [id, c] of Object.entries(d.bag.have())) sum[id] = (sum[id] || 0) + c; return sum; }, start = total(), seen = [];
    for (let i = 0; i < 14; i++) {
      const d = pick(all), r = rnd(); for (const [id, t] of docs) if (t.state === 'open' && !seen.some((x) => x.id === id)) seen.push(readTrade(id, t));
      if (r < 0.3) { const [g, w] = pick([['turnip', 'apple'], ['apple', 'strawberry'], ['strawberry', 'turnip'], ['apple', null]]); await go(() => d.flow.post(ROOM, 'tree', { id: g, n: 2 }, w ? { id: w, n: 3 } : null)); }
      else if (r < 0.65 && seen.length) { const got = await go(() => d.flow.take(ROOM, 'wind', pick(seen))); if (got?.state === 'got') takes++; }
      else if (r < 0.75) { const id = Object.keys(d.flow.lines())[0]; if (id) await go(() => d.flow.cancel(id, 'tree')); }
      else if (r < 0.85) await go(() => d.flow.resume()); else if (r < 0.92) while (late.length) late.shift()(); else if (rnd() < 0.5) members.delete(C); else if (!late.length) members.add(C);
    }
    calm = true; for (let j = 0; j < 3; j++) { for (const d of all) await d.flow.resume(); for (const work of late.splice(0)) try { work(); } catch { /* 늦게 도착한 쓰기도 거절될 수 있다 */ } }
    for (const d of all) for (const id of Object.keys(d.flow.lines())) await d.flow.cancel(id, 'tree'); for (const d of all) await d.flow.resume();
    if (all.some((d) => Object.keys(d.flow.lines()).length)) left++; if (JSON.stringify(Object.entries(total()).sort()) !== JSON.stringify(Object.entries(start).sort())) wrong++;
  }
  assert.deepEqual({ wrong, left }, { wrong: 0, left: 0 }); assert.ok(takes > 500, String(takes));
});
