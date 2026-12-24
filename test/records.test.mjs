// 기록을 읽고 쓰는 공통 부분(src/records.js). 농사, 채집, 낚시, 농원, 섬이 함께 쓴다
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecordStore, createRecordSaver, recordCommand, withLock } from '../src/records.js';
import { createFarmStore, createFarmSaver } from '../src/farming.js';
import { createGatherStore, createGatherSaver } from '../src/gathering.js';
import { createFishingStore, createFishingSaver } from '../src/fishing.js';
import { createCareStore, createCareSaver } from '../src/care.js';
import { createIsleStore, createIsleSaver } from '../src/isle.js';

const KEY = 'maeul:tally', rules = {
  validate: (s, c) => (c.type === 'set' || (c.type === 'add' && c.n > 0) ? { ok: true } : { ok: false, reason: '맞지 않습니다', again: true }),
  apply: (s, c) => (c.type === 'set' ? { n: c.n } : { n: s.n + c.n }), inverseOf: (s) => ({ type: 'set', n: s.n }),
};
const shape = { format: 'tally', version: 2, empty: () => ({ n: 0 }), serialize: (s) => JSON.stringify({ format: 'tally', version: 2, n: s.n }),
  parse: (t) => { try { const d = JSON.parse(t); return d.version > 2 ? { ok: false, newer: true } : Number.isInteger(d.n) ? { ok: true, state: { n: d.n }, dropped: d.odd ? 1 : 0, repaired: d.odd === 'fix' } : { ok: false }; } catch { return { ok: false }; } } };
function shelf(first) {
  const map = new Map(first === undefined ? [] : [[KEY, first]]), box = { map, writes: 0, deny: null, getItem(k) { if (box.deny === 'read') throw new Error('막힘'); return map.has(k) ? map.get(k) : null; }, setItem(k, v) { if (box.deny === 'write') throw new Error('가득 참'); box.writes++; map.set(k, String(v)); } };
  return box;
}
const open = (box, locks = { request: async (k, f) => f() }) => { const saver = createRecordSaver(box, KEY, shape), store = createRecordStore(shape.empty(), rules); return { key: KEY, saver, store, locks }; };
const quiet = async (work) => { const was = console.error, seen = []; console.error = (e) => seen.push(e); try { await work(); } finally { console.error = was; } return seen; };
const n = (box) => JSON.parse(box.map.get(KEY)).n;

test('화면이 던져도 기록은 한 번 저장되고, 나머지에게도 알리고, 오류는 드러난다', async () => {
  const box = shelf(), book = open(box); let told = 0; book.store.subscribe((c) => { if (c.type !== 'replace') throw new Error('그리다 멈춤'); }); book.store.subscribe(() => told++);
  const seen = await quiet(async () => { const r = await recordCommand(book, { type: 'add', n: 3 }); assert.equal(r.ok, true); assert.equal(r.saved, true); assert.deepEqual(r.inverse, { type: 'set', n: 0 }); });
  assert.equal(n(box), 3); assert.equal(box.writes, 1); assert.equal(told, 2); assert.equal(seen.length, 1);
});
test('다른 탭이 적은 것을 먼저 읽고 더한다', async () => {
  const box = shelf(), a = open(box), b = open(box); await recordCommand(a, { type: 'add', n: 1 }); await recordCommand(b, { type: 'add', n: 2 }); await recordCommand(a, { type: 'add', n: 4 }); assert.equal(n(box), 7);
  const r = await recordCommand(a, () => (a.store.state.n === 7 ? null : { type: 'add', n: 9 })); assert.equal(r.ok, true); assert.equal(n(box), 7);
});
test('잠금: 얻지 못하면 그냥 하고, 이미 시작한 일은 다시 하지 않는다', async () => {
  const box = shelf(); await recordCommand(open(box, { request: () => Promise.reject(new Error('막힘')) }), { type: 'add', n: 1 }); assert.equal(n(box), 1);
  await recordCommand(open(box, { request: () => { throw new Error('막힘'); } }), { type: 'add', n: 1 }); assert.equal(n(box), 2);
  const late = await recordCommand(open(box, { request: async (k, f) => { await f(); throw new Error('끝나고 던짐'); } }), { type: 'add', n: 1 }); assert.equal(late.saved, true); assert.equal(n(box), 3);
  const names = []; await recordCommand(open(box, { request: async (k, f) => { names.push(k); return f(); } }), { type: 'add', n: 1 }); assert.deepEqual(names, [KEY]);
  await assert.rejects(withLock('k', () => { throw new Error('실패'); }, { locks: { request: async (k, f) => f() } }), /실패/);
  let ran = 0; assert.equal(await withLock('k', () => { ran++; throw new Error('실패'); }, { locks: { request: async (k, f) => f() }, failed: 'no' }), 'no'); assert.equal(ran, 1);
  assert.equal(await withLock('k', () => 5, { locks: null }), 5);
});
test('읽지 못하면 덮어쓰지 않고, 쓰지 못하거나 더 새 판이면 명령 전으로 되돌린다', async () => {
  const box = shelf(shape.serialize({ n: 5 })), book = open(box);
  box.deny = 'read'; assert.equal((await recordCommand(book, { type: 'add', n: 1 })).why, 'read'); box.deny = 'write'; assert.equal((await recordCommand(book, { type: 'add', n: 1 })).why, 'full'); assert.equal(book.store.state.n, 5); box.deny = null; assert.equal(n(box), 5);
  const bad = await recordCommand(book, { type: 'add', n: 0 }); assert.equal(bad.why, 'rule'); assert.equal(bad.again, true); assert.equal(bad.reason, '맞지 않습니다');
  const later = JSON.stringify({ format: 'tally', version: 3, n: 50 }); box.map.set(KEY, later); assert.equal((await recordCommand(book, { type: 'add', n: 1 })).why, 'newer'); assert.equal(box.map.get(KEY), later); assert.equal(book.saver.newerStored(), true); assert.equal(box.map.has(`${KEY}:broken`), false);
});
test('읽지 못했거나 몇 항목을 뺀 기록은 원문을 옆에 남긴다', () => {
  const box = shelf('{깨짐'), saver = createRecordSaver(box, KEY, { ...shape, aside: (r) => (r.repaired ? 'fixed' : null) }); assert.equal(saver.load().ok, false); assert.equal(box.map.get(`${KEY}:broken`), '{깨짐');
  const odd = JSON.stringify({ format: 'tally', version: 2, n: 1, odd: 'fix' }), less = odd.replace('fix', 'x'); box.map.set(KEY, odd); assert.equal(saver.load().state.n, 1); assert.equal(box.map.get(`${KEY}:fixed`), odd); assert.equal(box.map.has(`${KEY}:dropped`), false);
  box.map.set(KEY, less); saver.load(); saver.load(); assert.equal(box.map.get(`${KEY}:dropped`), less); assert.equal(box.map.has(`${KEY}:dropped2`), false); // 같은 원문은 한 벌
  saver.save({ n: 1 }); box.map.set(KEY, '{또 깨짐'); saver.load(); assert.equal(saver.save({ n: 0 }), true); assert.equal(box.map.get(`${KEY}:broken`), '{깨짐'); assert.equal(box.map.get(`${KEY}:broken2`), '{또 깨짐');
  assert.equal(createRecordSaver(null, KEY, shape).load(), null); assert.equal(createRecordSaver(null, KEY, shape).save({ n: 1 }), false); assert.equal(createRecordSaver(null, KEY, shape).newerStored(), false);
});
test('원문을 옆에 남기지 못했으면 그 위에 쓰지 않고, 남길 수 있게 되면 이어 간다', async () => {
  const box = shelf('{깨짐'), book = open(box); box.deny = 'write'; assert.equal((await recordCommand(book, { type: 'add', n: 1 })).why, 'full'); box.deny = null;
  const only = box.setItem; box.setItem = (k, v) => { if (k !== KEY) throw new Error('가득 참'); only(k, v); }; assert.equal((await recordCommand(book, { type: 'add', n: 1 })).ok, false); assert.equal(box.map.get(KEY), '{깨짐');
  box.setItem = only; assert.equal((await recordCommand(book, { type: 'add', n: 1 })).ok, true); assert.equal(n(box), 1); assert.equal(box.map.get(`${KEY}:broken`), '{깨짐');
});
test('서로 다른 원문은 다섯 벌까지 남기고, 다 차면 앞의 것을 지우지 않고 이어 간다', () => {
  const box = shelf(), saver = createRecordSaver(box, KEY, shape), kept = () => ['', 2, 3, 4, 5, 6].map((i) => box.map.get(`${KEY}:broken${i}`));
  for (let i = 1; i <= 6; i++) { box.map.set(KEY, `{깨짐 ${i}`); saver.load(); assert.equal(saver.save({ n: i }), true); }
  assert.deepEqual(kept(), ['{깨짐 1', '{깨짐 2', '{깨짐 3', '{깨짐 4', '{깨짐 5', undefined]); assert.equal(n(box), 6);
});
test('저장소가 없으면 이번 접속 동안만 남는다', async () => { const book = open(null); const r = await recordCommand(book, { type: 'add', n: 2 }); assert.equal(r.ok, true); assert.equal(r.saved, false); assert.equal(book.store.state.n, 2); });
test('다섯 생활의 기록이 같은 방식으로 비어 시작하고, 저장한 것을 그대로 읽고, 더 새 판을 지킨다', () => {
  for (const [Store, Saver] of [[createFarmStore, createFarmSaver], [createGatherStore, createGatherSaver], [createFishingStore, createFishingSaver], [createCareStore, createCareSaver], [createIsleStore, createIsleSaver]]) {
    const box = shelf(), saver = Saver(box, KEY), store = Store(saver.load().state); assert.equal(saver.save(store.state), true); const text = box.map.get(KEY); assert.deepEqual(saver.load().state, store.state);
    const later = JSON.stringify({ ...JSON.parse(text), version: 99 }); box.map.set(KEY, later); assert.equal(saver.load().newer, true); assert.equal(saver.save(store.state), false); assert.equal(box.map.get(KEY), later); assert.equal(saver.newerStored(), true);
  }
});
