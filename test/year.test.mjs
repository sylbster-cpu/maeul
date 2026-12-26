// 한 해 돌아보기의 규칙(21단계): 첫날, 해의 셈, 계절마다의 장면, 곡, 주민의 말, 기록과 되돌리기, 저장
import test from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, LANTERNS_MAX, LANTERNS_MIN, YEAR_KEY, apply, chapters, createYearBook, createYearState, farewell, favorite, firstDay, inverseOf, lanternCount, parseYear, seenOn, seenYears, serializeYear, traces, tunesFor, validate, yearLabel, yearsDone } from '../src/year.js';
import { VILLAGE_TUNES } from '../src/festival.js';
import { NEIGHBORS } from '../src/neighbors.js';
import { STONE_LAMP, COMMON_SOLIDS, nearCommonSolid, areaAt } from '../src/commons.js';
import { SEASONS, seasonAt } from '../src/season.js';

const memory = (entries = []) => { const m = new Map(entries); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const seen = (first, count = 1) => ({ count, first }), at = (day) => Date.parse(`${day}T03:00:00Z`), notes = [[0, 1], [500, 2]];
const LIFE = {
  fish: { log: { crucian: seen('2026-11-24'), medaka: seen('2026-11-25'), mackerel: seen('2026-12-08'), dragon: seen('2020-01-01') } },
  gather: { log: { pinecone: seen('2026-12-15'), feather: seen('2026-12-16') } },
  music: { songs: { a: { title: '둘째', notes, createdAt: at('2026-12-03') }, b: { title: '첫 노래', notes, createdAt: at('2026-12-01') } } },
};

test('첫날은 가장 이른 흔적이고, 모르는 것과 깨진 날은 세지 않는다', () => {
  assert.equal(firstDay(LIFE), '2026-11-24'); assert.equal(firstDay({}), null); assert.equal(firstDay(null, null), null);
  assert.equal(firstDay({}, { met: { winter: '2026-12-24' } }), '2026-12-24');
  assert.equal(firstDay({ fish: { log: { crucian: seen('어제'), medaka: null } } }), null);
  assert.equal(firstDay({ music: { songs: { a: { title: '옛 곡', notes, createdAt: 5 } } } }), null);
  assert.deepEqual(traces(LIFE).map((t) => t.id), ['crucian', 'medaka', 'mackerel', 'pinecone', 'feather']);
});
test('첫날이 든 주의 월요일부터 네 주가 한 해다', () => {
  // 2026-11-24 는 화요일. 월요일은 11-23 이고 네 주 뒤는 12-21 이다
  assert.equal(yearsDone('2026-11-24', '2026-12-20'), 0); assert.equal(yearsDone('2026-11-24', '2026-12-21'), 1); assert.equal(yearsDone('2026-11-23', '2026-12-21'), 1); assert.equal(yearsDone('2026-11-29', '2026-12-21'), 1);
  assert.equal(yearsDone('2026-11-24', '2027-01-18'), 2); assert.equal(yearsDone('2026-11-24', '2026-11-20'), 0); assert.equal(yearsDone(null, '2026-12-21'), 0);
  assert.deepEqual([1, 2, 10, 11].map(yearLabel), ['첫해', '둘째 해', '열째 해', '11번째 해']);
});
test('네 장면은 그해의 네 계절이고 저마다 그 주에 처음 만난 것만 담는다', () => {
  const list = chapters(LIFE, '2026-11-24', 1);
  assert.deepEqual([...list.map((c) => c.season)].sort(), [...SEASONS].sort()); for (const c of list) assert.equal(c.season, seasonAt(new Date(at(c.from))));
  assert.deepEqual(list.map((c) => c.from), ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']); assert.equal(list[3].to, '2026-12-20');
  assert.deepEqual(list.map((c) => c.seen.map((t) => t.id)), [['crucian', 'medaka'], [], ['mackerel'], ['pinecone', 'feather']]);
  assert.deepEqual(list[1].songs.map((s) => s.title), ['첫 노래', '둘째']); assert.deepEqual(list.map((c) => c.area), ['pond', 'stage', 'sea', 'forest']);
  const second = chapters(LIFE, '2026-11-24', 2); assert.ok(second.every((c) => c.area === 'home' && !c.seen.length && !c.fest)); assert.equal(second[0].from, '2026-12-21');
});
test('같은 곳만 다닌 해에는 그곳이 이어지고, 다른 곳이 있으면 앞에서 보인 곳을 피한다', () => {
  const r = { fish: { log: { crucian: seen('2026-11-23'), medaka: seen('2026-12-01'), carp: seen('2026-12-02'), mackerel: seen('2026-12-03'), catfish: seen('2026-12-08') } } };
  assert.deepEqual(chapters(r, '2026-11-23', 1).map((c) => c.area), ['pond', 'sea', 'pond', 'home']); for (const c of chapters(r, '2026-11-23', 1)) assert.ok(AREAS.includes(c.area));
});
test('곡은 그 주의 잔치, 그 주에 지은 곡, 그해의 다른 곡, 마을의 노래 차례로 고른다', () => {
  assert.deepEqual(tunesFor(chapters(LIFE, '2026-11-24', 1), VILLAGE_TUNES).map((t) => t.title), ['첫 노래', '첫 노래', '첫 노래', '둘째', '둘째']);
  const none = chapters({}, '2026-11-24', 1); assert.deepEqual(tunesFor(none, VILLAGE_TUNES).map((t) => t.title), [...none.map((c) => VILLAGE_TUNES[c.season].title), VILLAGE_TUNES[none[0].season].title]);
  const fest = { held: { 2970: { day: '2026-12-08', season: 'spring', songs: [{ title: '잔치 노래', notes }], lamps: 5 } } };
  const list = chapters({ ...LIFE, fest }, '2026-11-24', 1); assert.equal(list[2].fest.lamps, 5); assert.equal(tunesFor(list, VILLAGE_TUNES)[2].title, '잔치 노래'); assert.equal(list[2].area, 'sea', '연주대는 앞 장면에서 보였다');
});
test('가장 자주 한 생활을 아는 주민이 마지막에 그 이야기를 한다', () => {
  assert.equal(favorite(chapters(LIFE, '2026-11-24', 1)), 'music'); assert.equal(favorite(chapters({ fish: LIFE.fish }, '2026-11-24', 1)), 'fish'); assert.equal(favorite(chapters({}, '2026-11-24', 1)), null);
  const words = farewell(chapters({ fish: LIFE.fish }, '2026-11-24', 1)); assert.equal(words.at(-1).who, 'haesol'); assert.match(words.at(-1).text, /물가/);
  for (const kind of ['fish', 'gather', 'insect', 'farm', 'care', 'isle', 'wood', 'hunt']) { const list = [{ seen: [{ kind }], songs: [], fest: null }], w = farewell(list); assert.deepEqual([...w.map((x) => x.who)].sort(), Object.keys(NEIGHBORS).sort()); assert.ok(w.every((x) => x.text.split('\n').every((l) => l.length <= 18)), kind); }
  assert.equal(new Set(farewell(chapters({}, '2026-11-24', 1)).map((w) => w.who)).size, 3);
  assert.equal(lanternCount(chapters({}, '2026-11-24', 1)), LANTERNS_MIN); assert.equal(lanternCount([{ seen: Array(90).fill({}), songs: [], fest: null }]), LANTERNS_MAX);
});
test('돌아본 해를 적고 되돌린다. 다시 보아도 처음 본 날과 첫날은 그대로다', () => {
  const s = createYearState(), cmd = { type: 'see', no: 1, day: '2026-12-24', first: '2026-11-24' }; assert.ok(validate(s, cmd).ok);
  const next = apply(s, cmd); assert.deepEqual([next.first, next.seen], ['2026-11-24', { 1: '2026-12-24' }]); assert.deepEqual(s.seen, {}); assert.equal(validate(next, { ...cmd, day: '2026-12-25' }).ok, false);
  assert.equal(apply(next, { type: 'see', no: 2, day: '2027-01-20', first: '2026-12-08' }).first, '2026-11-24', '한 번 적은 첫날은 바뀌지 않는다');
  assert.deepEqual(apply(next, inverseOf(s, cmd)), s); const wipe = { type: 'setSeen', no: 1, day: null, first: null }; assert.ok(validate(next, wipe).ok); assert.deepEqual(apply(apply(next, wipe), inverseOf(next, wipe)), next);
  for (const bad of [null, {}, { ...cmd, no: 0 }, { ...cmd, no: 1.5 }, { ...cmd, day: '언제' }, { ...cmd, day: null }, { ...cmd, first: undefined }, { ...cmd, first: '언제' }, { ...cmd, type: 'setSeen', day: 3 }, { type: 'setSeen', no: 1, day: null }]) assert.equal(validate(s, bad).ok, false);
});
test('저장하고 되읽는다. 맞지 않는 해만 빼고, 더 새 판은 덮지 않는다', async () => {
  const F = '2026-11-24', s = { version: 1, first: F, seen: { 1: '2026-12-24', 2: '2027-01-20' } }; assert.deepEqual(parseYear(serializeYear(s)).state, s); assert.deepEqual(seenYears(s), [1, 2]);
  const r = parseYear(JSON.stringify({ format: 'year-log', version: 1, first: 7, seen: { 1: '2026-12-24', '01': '2026-12-24', x: '2026-12-24', 3: 7 } })); assert.deepEqual([r.ok, r.dropped, r.state.first, r.state.seen], [true, 4, null, { 1: '2026-12-24' }]);
  for (const bad of ['', 'null', '[]', '{"format":"year-log","version":1}', '{"format":"fishing-log","version":1,"seen":{}}']) assert.equal(parseYear(bad).ok, false);
  const box = memory(), book = createYearBook(box, null); assert.ok((await book.see(1, '2026-12-24', F)).ok); assert.ok((await book.see(1, '2026-12-30', F)).ok); assert.deepEqual(JSON.parse(box.m.get(YEAR_KEY)), { format: 'year-log', version: 1, first: F, seen: { 1: '2026-12-24' } });
  const other = createYearBook(box, null); assert.ok((await other.see(2, '2027-01-20', F)).ok); assert.ok((await book.see(3, '2027-02-20', '2026-12-08')).ok); assert.deepEqual([seenYears(book.state), book.state.first], [[1, 2, 3], F], '다른 탭이 적은 해를 지우지 않는다');
  const newer = JSON.stringify({ format: 'year-log', version: 2, seen: {} }), ahead = memory([[YEAR_KEY, newer]]), late = createYearBook(ahead, null), said = await late.see(1, '2026-12-24', F); assert.equal(said.ok, false); assert.match(said.reason, /새로 고쳐/); assert.equal(ahead.m.get(YEAR_KEY), newer); assert.deepEqual(late.state.seen, {});
  const alone = createYearBook(null, null), here = await alone.see(1, '2026-12-24', F); assert.deepEqual([here.ok, here.saved], [true, false]);
});
test('돌등은 광장 안의 막힌 것이고 서는 자리는 비어 있다', () => {
  assert.ok(COMMON_SOLIDS.some(([x, z]) => x === STONE_LAMP.x && z === STONE_LAMP.z)); assert.equal(areaAt(STONE_LAMP.x, STONE_LAMP.z), 'plaza'); assert.equal(nearCommonSolid(STONE_LAMP.stand.x, STONE_LAMP.stand.z, 0.4), false);
  for (const n of Object.values(NEIGHBORS)) for (const spots of Object.values(n.spots)) for (const p of spots) assert.ok(Math.hypot(p.x - STONE_LAMP.x, p.z - STONE_LAMP.z) > 1.5);
});
test('읽지 못한 기록이 있어 첫날을 모르면 적지 않고, 다음에 알게 된 날을 적는다. 망가진 첫날은 원문을 남긴다', () => {
  const s = createYearState(), cmd = { type: 'see', no: 1, day: '2026-12-24', first: null }; assert.ok(validate(s, cmd).ok);
  const next = apply(s, cmd); assert.equal(next.first, null); assert.equal(seenOn(next, 1), '2026-12-24'); assert.deepEqual(apply(next, inverseOf(s, cmd)), s);
  assert.equal(apply(next, { type: 'see', no: 2, day: '2027-01-20', first: '2026-10-20' }).first, '2026-10-20');
  const bad = parseYear(JSON.stringify({ format: 'year-log', version: 1, first: '언제', seen: { 1: '2026-12-24' } })); assert.equal(bad.dropped, 1); assert.equal(bad.state.first, null); assert.equal(seenOn(bad.state, 1), '2026-12-24');
  assert.equal(parseYear(serializeYear(next)).dropped, 0);
});
