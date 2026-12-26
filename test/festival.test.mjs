// 계절 잔치의 규칙(19단계). 곡의 차례와 북, 여는 것과 다시 여는 것, 되돌리기, 저장
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAT_MIN, FEST_KEY, FEST_LABELS, HIT, LAMPS, LEAD, VILLAGE_TUNES, apply, beatAt, offBeat, lastDayOf, createFestBook, createFestState, festCount, festList, festOfDay, heldOn, inverseOf, lampsFor, lampsLit, FEST_SPOTS, festWord, parseFest, programOf, seasonOfFest, serializeFest, validate } from '../src/festival.js';
import { MAX_TIME, validNotes, validTitle } from '../src/music-state.js';
import { areaAt, nearCommonSolid } from '../src/commons.js';
import { SEASONS, seasonOfDay } from '../src/season.js';

const D = '2026-12-24', SAME = '2026-12-27', NEXT = '2026-12-28';
const tune = (id) => ({ title: VILLAGE_TUNES[id].title, notes: VILLAGE_TUNES[id].notes.map((n) => [...n]) }), quick = { title: '빠른 곡', notes: Array.from({ length: 64 }, (_, i) => [i * 100, i % 8]) }, one = { title: '한 음', notes: [[0, 3]] };
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };

test('마을에 전해 오는 곡 넷은 보관하는 곡과 같은 규칙을 지킨다', () => {
  assert.deepEqual(Object.keys(VILLAGE_TUNES), [...SEASONS]); assert.deepEqual(Object.keys(FEST_LABELS), [...SEASONS]);
  for (const id of SEASONS) { const t = tune(id); assert.ok(validTitle(t.title) && validNotes(t.notes), id); assert.ok(t.notes.at(-1)[0] < MAX_TIME && t.notes.length >= 20); }
  assert.equal(new Set(SEASONS.map((id) => VILLAGE_TUNES[id].title)).size, 4);
});
test('잔치는 한 계절에 하나이고 계절과 같은 날에 바뀐다', () => {
  for (let i = 0; i < 90; i++) { const t = Date.UTC(2026, 11, 1) + i * 86400000, day = new Date(t).toISOString().slice(0, 10), s = seasonOfDay(Math.round(t / 86400000)); assert.equal(seasonOfFest(festOfDay(day)), s.id); if (s.nth > 1) assert.equal(festOfDay(day), festOfDay(new Date(t - 86400000).toISOString().slice(0, 10))); }
});
test('곡을 이어 붙이고, 북을 칠 자리는 빠른 곡에서도 촘촘하지 않다', () => {
  const p = programOf([tune('spring'), quick, one]);
  assert.equal(p.notes.length, VILLAGE_TUNES.spring.notes.length + 65); assert.equal(p.songs.length, 3); assert.equal(p.songs[0].at, LEAD);
  for (let i = 1; i < p.notes.length; i++) assert.ok(p.notes[i].at >= p.notes[i - 1].at);
  for (let i = 1; i < p.beats.length; i++) assert.ok(p.beats[i].at - p.beats[i - 1].at >= BEAT_MIN);
  assert.ok(p.beats.every((b) => p.notes.some((n) => n.at === b.at))); assert.ok(p.length > p.notes.at(-1).at); assert.ok(BEAT_MIN > HIT * 2, '한 번 친 북이 두 자리에 걸치지 않는다');
});
test('북은 가장 가까운 자리를 맞히고, 켠 자리는 다시 맞히지 않는다', () => {
  const beats = [{ at: 1000 }, { at: 1600 }];
  assert.equal(beatAt(beats, 1000 + HIT), 0); assert.equal(beatAt(beats, 1000 + HIT + 1), -1); assert.equal(beatAt(beats, 1500), 1); assert.equal(beatAt(beats, 1010, new Set([0])), -1); assert.equal(beatAt([], 5), -1);
  assert.equal(lampsLit(0, 0), 0); assert.equal(lampsLit(0, 20), 0); assert.equal(lampsFor(0, 20), 3); assert.equal(lampsFor(20, 20), LAMPS); assert.equal(lampsFor(10, 20), 6);
});
test('한 계절에 하나만 적는다. 다시 열면 곡이 바뀌고 등불은 줄지 않으며, 반대 명령으로 돌아간다', () => {
  let s = createFestState(); const hold = { type: 'hold', day: D, songs: [tune('winter')], lamps: 5 };
  assert.ok(validate(s, hold).ok); const back = inverseOf(s, hold), first = apply(s, hold); assert.deepEqual(s, createFestState()); assert.deepEqual(apply(first, back), createFestState()); s = first;
  assert.equal(festCount(s), 1); assert.equal(heldOn(s, SAME).lamps, 5); assert.equal(heldOn(s, NEXT), null); assert.equal(heldOn(s, D).season, seasonOfFest(festOfDay(D)));
  const again = { type: 'hold', day: SAME, songs: [one, quick], lamps: 4 }, undo = inverseOf(s, again), t = apply(s, again);
  assert.equal(festCount(t), 1); assert.equal(heldOn(t, D).lamps, 5); assert.equal(heldOn(t, D).day, SAME); assert.deepEqual(heldOn(t, D).songs.map((x) => x.title), ['한 음', '빠른 곡']); assert.deepEqual(apply(t, undo), s);
  assert.equal(heldOn(apply(t, { ...again, lamps: 9 }), D).lamps, 9);
  assert.deepEqual(festList(apply(t, { ...hold, day: NEXT })).map((e) => e.day), [NEXT, SAME]);
});
test('주민이 서는 자리와 들어오는 자리는 광장 안의 빈 곳이고, 말은 돌아가며 한다', () => {
  const all = Object.values(FEST_SPOTS).flatMap((p) => [p, p.from]);
  for (const p of all) { assert.equal(areaAt(p.x, p.z), 'plaza'); assert.ok(!nearCommonSolid(p.x, p.z, 0.34), JSON.stringify(p)); }
  assert.equal(new Set([0, 1, 2].map((n) => festWord(n, 12).who)).size, 3); assert.notEqual(festWord(1, 12).text, festWord(1, 3).text); assert.ok(festWord(-1, 3).text);
});
test('맞지 않는 명령을 거절한다', () => {
  const s = createFestState();
  for (const cmd of [null, {}, { type: 'hold', day: '2026-13-01', songs: [one], lamps: 3 }, { type: 'hold', day: D, songs: [], lamps: 3 }, { type: 'hold', day: D, songs: [one, one, one, one], lamps: 3 }, { type: 'hold', day: D, songs: [one], lamps: 2 }, { type: 'hold', day: D, songs: [one], lamps: 13 }, { type: 'hold', day: D, songs: [{ ...one, createdAt: 3 }], lamps: 3 }, { type: 'hold', day: D, songs: [{ title: '', notes: [[0, 1]] }], lamps: 3 }, { type: 'setHeld', no: 3, entry: {} }, { type: 'setHeld', no: -1, entry: null }]) assert.equal(validate(s, cmd).ok, false, JSON.stringify(cmd));
});
test('곡은 베껴 적는다. 뒤에 곡이 바뀌어도 기록은 그대로다', () => {
  const song = tune('spring'), s = apply(createFestState(), { type: 'hold', day: D, songs: [song], lamps: 3 }); song.notes[0][1] = 7; song.title = '바뀜';
  assert.equal(heldOn(s, D).songs[0].title, VILLAGE_TUNES.spring.title); assert.equal(heldOn(s, D).songs[0].notes[0][1], VILLAGE_TUNES.spring.notes[0][1]);
});
test('저장하고 되읽는다. 깨진 잔치는 그것만 빼고 원문을 남기며, 새 판은 덮지 않는다', async () => {
  const store = memory(), book = createFestBook(store, null); assert.ok((await book.record({ type: 'hold', day: D, songs: [one, quick], lamps: 3 })).saved);
  assert.deepEqual(createFestBook(store, null).state, book.state); assert.equal(serializeFest(parseFest(store.getItem(FEST_KEY)).state), store.getItem(FEST_KEY));
  const other = createFestBook(store, null); await other.record({ type: 'hold', day: D, songs: [one], lamps: 8 }); await book.record({ type: 'hold', day: D, songs: [quick], lamps: 4 }); assert.equal(heldOn(book.state, D).lamps, 8, '다른 탭이 적은 것을 먼저 읽는다');
  const bent = JSON.parse(store.getItem(FEST_KEY)); bent.held['99'] = { day: D }; store.setItem(FEST_KEY, JSON.stringify(bent)); assert.equal(festCount(createFestBook(store, null).state), 1); assert.match(store.getItem(`${FEST_KEY}:dropped`), /"99"/);
  const newer = JSON.stringify({ format: 'festival-log', version: 2, held: {} }); store.setItem(FEST_KEY, newer); const late = createFestBook(store, null); assert.equal((await late.record({ type: 'hold', day: NEXT, songs: [one], lamps: 3 })).ok, false); assert.equal(store.getItem(FEST_KEY), newer);
  for (const bad of ['', '{', '[]', '{"format":"isle-log"}']) assert.equal(parseFest(bad).ok, false);
});
test('저장하지 못하면 적기 전 그대로다. 저장소가 없으면 이번 접속 동안만 남는다', async () => {
  const full = { getItem: () => null, setItem() { throw new Error('가득'); } }, book = createFestBook(full, null), cmd = { type: 'hold', day: D, songs: [one], lamps: 3 };
  assert.equal((await book.record(cmd)).ok, false); assert.equal(festCount(book.state), 0);
  const none = createFestBook(null, null), r = await none.record(cmd); assert.ok(r.ok && !r.saved); assert.equal(festCount(none.state), 1);
});
test('박자를 벗어난 북이 빨랐는지 늦었는지, 오늘이 잔치의 마지막 날인지 안다', () => {
  const beats = [{ at: 1000 }, { at: 3000 }]; assert.equal(offBeat(beats, 700), -1); assert.equal(offBeat(beats, 1300), 1); assert.equal(offBeat(beats, 2000), 0); assert.equal(offBeat(beats, 1300, new Set([0])), 0); assert.equal(offBeat([], 5), 0);
  assert.equal(lastDayOf('2026-12-27'), true); assert.equal(lastDayOf('2026-12-28'), false); assert.equal(lastDayOf('2027-01-03'), true);
});
