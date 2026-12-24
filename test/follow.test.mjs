// 따라 치기의 규칙과 기록: 누를 자리, 맞힌 것을 가리기, 손에 맞추기, 가장 잘 친 기록
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from '../src/follow.js';
import { VILLAGE_TUNES } from '../src/festival.js';
import { MAX_NOTES } from '../src/music-state.js';

const box = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, m }; };
const SONG = [[0, 2], [200, 3], [400, 4], [900, 2], [900, 5], [1500, 1]];

test('보통은 음마다, 쉬움은 촘촘한 음을 앞의 자리에 붙인다. 음은 하나도 빠지지 않는다', () => {
  assert.deepEqual(F.chartOf(SONG, 'full').map((b) => [b.at - F.LEAD, b.n]), SONG);
  const easy = F.chartOf(SONG, 'easy'); assert.deepEqual(easy.map((b) => [b.at - F.LEAD, b.n, b.tail]), [[0, 2, [[200, 3], [400, 4]]], [900, 2, [[0, 5]]], [1500, 1, []]]);
  for (const t of Object.values(VILLAGE_TUNES)) { const c = F.chartOf(t.notes, 'easy'); assert.equal(c.reduce((n, b) => n + 1 + b.tail.length, 0), t.notes.length); c.forEach((b, i) => i && assert.ok(b.at - c[i - 1].at >= F.EASY_GAP)); }
});
test('보통은 그 음의 건반이어야 맞고, 쉬움은 어느 건반이든 맞는다. 같은 음을 두 번 세지 않는다', () => {
  const full = F.createRun(SONG, 'full'), at = F.LEAD;
  assert.equal(full.press(7, at), -1); assert.equal(full.press(2, at - F.HIT - 1), -1); assert.equal(full.press(2, at + 10), 0); assert.equal(full.press(2, at + 20), -1);
  assert.equal(full.press(5, at + 900), 4); assert.equal(full.press(2, at + 900), 3); assert.equal(full.lit.size, 3); // 함께 울리는 두 음은 저마다 누른다
  const easy = F.createRun(SONG, 'easy'); assert.equal(easy.press(7, at), 0); assert.equal(easy.press(0, at + 300), -1); assert.equal(easy.press(0, at + 1000), 1); assert.equal(easy.end, at + 1500 + F.TAIL);
});
test('늘 늦게 누르는 손에 맞춰 준다. 맞는 폭보다 늦어도 맞고, 한도를 넘지 않는다', () => {
  // 화면의 줄에 닿고 나서 late 만큼 뒤에 누르는 사람. 그림은 옮기지 않으므로 줄에 대한 때가 그대로 press 에 온다
  const notes = Array.from({ length: 40 }, (_, i) => [i * 700, 0]);
  for (const late of [180, -180]) { const run = F.createRun(notes, 'full'); for (const b of run.chart) assert.ok(run.press(0, b.at + late) >= 0); assert.ok(Math.abs(run.shift) > 80 && Math.abs(run.shift) <= F.SHIFT_MAX); assert.equal(Math.sign(run.shift), Math.sign(late)); assert.ok(run.press(0, run.end) < 0); }
  const run = F.createRun(notes, 'full'); let hit = 0; run.chart.forEach((b, i) => { if (run.press(0, b.at + Math.min(280, 100 + i * 12)) >= 0) hit++; }); assert.equal(hit, 40); // 조금씩 늦어지면 따라간다
  const even = F.createRun(notes, 'full'); for (const b of even.chart) even.press(0, b.at + 60); assert.ok(Math.abs(even.shift - 60) < 3); // 더 밀리지 않고 그 손에서 멎는다
});
test('곡은 음으로 알아본다. 제목이 달라도 같은 곡이다', () => {
  assert.equal(F.songKey(VILLAGE_TUNES.winter.notes.map((n) => [...n])), 'v:winter'); assert.match(F.songKey(SONG), /^s:[0-9a-f]{16}$/); assert.notEqual(F.songKey(SONG), F.songKey(SONG.slice(1).map(([t, n]) => [t - 200, n])));
});
test('많이 맞힌 쪽을 남기고, 쉬움과 보통을 따로 적고, 되돌리면 전과 같다', () => {
  let s = F.createFollowState(); const song = F.songKey(SONG);
  for (const cmd of [{ type: 'play', song, mode: 'easy', hit: 2, of: 3 }, { type: 'play', song, mode: 'full', hit: 5, of: 6 }, { type: 'play', song, mode: 'full', hit: 4, of: 6 }, { type: 'play', song: 'v:spring', mode: 'full', hit: 27, of: 27 }, { type: 'setBest', song, entry: null }]) {
    assert.equal(F.validate(s, cmd).ok, true); const back = F.inverseOf(s, cmd), next = F.apply(s, cmd); assert.deepEqual(F.apply(next, back), s); s = next;
    if (cmd.hit === 4) assert.deepEqual(F.bestOf(s, song, 'full'), [5, 6]);
  }
  assert.equal(F.bestOf(s, song, 'easy'), null); assert.deepEqual(F.bestOf(s, 'v:spring', 'full'), [27, 27]);
});
test('맞지 않는 명령을 거절하고, 곡이 다 차면 있는 곡만 고쳐 적는다', () => {
  const s = F.createFollowState(), good = { type: 'play', song: 'v:spring', mode: 'easy', hit: 1, of: 2 };
  for (const bad of [null, {}, { ...good, song: 'v:none' }, { ...good, song: 'v:constructor' }, { ...good, mode: 'hard' }, { ...good, hit: 0 }, { ...good, hit: 3 }, { ...good, of: MAX_NOTES + 1 }, { type: 'setBest', song: 'v:spring', entry: {} }, { type: 'setBest', song: 'v:spring' }]) assert.equal(F.validate(s, bad).ok, false, JSON.stringify(bad));
  const best = Object.fromEntries(Array.from({ length: F.FOLLOW_MAX }, (_, i) => [`s:${i.toString(16).padStart(16, '0')}`, { easy: [1, 2] }])), full = { version: 1, best };
  assert.equal(F.validate(full, good).ok, false); assert.equal(F.validate(full, { ...good, song: 's:0000000000000001', hit: 2 }).ok, true); assert.equal(F.validate(full, { type: 'setBest', song: 'v:spring', entry: null }).ok, true);
});
test('저장하고 되읽는다. 망가진 곡은 그것만 빼고 원문을 남기고, 더 새 판은 덮지 않는다', async () => {
  const store = box(), book = F.createFollowBook(store, null); assert.equal((await book.record({ type: 'play', song: 'v:autumn', mode: 'easy', hit: 9, of: 20 })).ok, true);
  assert.deepEqual(F.createFollowBook(store, null).state, book.state);
  const mixed = JSON.stringify({ format: 'follow-log', version: 1, best: { 'v:spring': { full: [3, 27] }, bad: { full: [1, 1] }, 'v:summer': { full: [9, 2] } } }), b = box({ [F.FOLLOW_KEY]: mixed });
  assert.deepEqual(F.createFollowBook(b, null).state.best, { 'v:spring': { full: [3, 27] } }); assert.equal(b.getItem(`${F.FOLLOW_KEY}:dropped`), mixed);
  const newer = JSON.stringify({ format: 'follow-log', version: 2, best: {} }), n = box({ [F.FOLLOW_KEY]: newer }), r = await F.createFollowBook(n, null).record({ type: 'play', song: 'v:spring', mode: 'easy', hit: 1, of: 2 });
  assert.equal(r.ok, false); assert.equal(n.getItem(F.FOLLOW_KEY), newer);
});
test('규칙과 화면 파일은 three.js 를 부르지 않는다', () => { for (const f of ['follow.js', 'follow-play.js']) assert.doesNotMatch(fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), /from '[^']*three/); });
