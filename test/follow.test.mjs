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
test('얼마나 맞게 눌렀는지 가리고 점수와 연속을 센다. 모두 딱 맞으면 만 점이다', () => {
  const run = F.createRun(SONG, 'full'), at = F.LEAD; // 0:2 200:3 400:4 900:2 900:5 1500:1
  run.press(2, at); assert.equal(run.last.id, 'exact'); run.press(3, at + 200 + 100); assert.equal(run.last.id, 'good'); run.press(4, at + 400 + 215); assert.equal(run.last.id, 'close'); assert.deepEqual([run.chain, run.longest], [3, 3]);
  assert.equal(run.press(7, at + 650), -1); assert.deepEqual([run.chain, run.longest], [0, 3], '헛치면 연속이 끊긴다'); assert.deepEqual(run.counts, { exact: 1, good: 1, close: 1, miss: 0 });
  assert.equal(run.score, Math.round((9000 * (1 + 0.7 + 0.4) + 1000 * 3) / 6));
  for (const mode of ['easy', 'full']) { const all = F.createRun(SONG, mode); for (const b of all.chart) { all.advance(b.at); assert.ok(all.press(b.n, b.at) >= 0); } all.advance(all.end); assert.deepEqual([all.score, all.longest, all.failed, all.gauge], [F.SCORE_MAX, all.chart.length, false, F.GAUGE]); }
  const early = F.createRun(SONG, 'full'); assert.equal(early.press(0, at - 900), -1); early.press(2, at); assert.equal(early.chain, 1);
  assert.deepEqual([10000, 9500, 9499, 8500, 8499, 7000, 6999, 0].map(F.gradeOf), ['S', 'S', 'A', 'A', 'B', 'B', 'C', 'C']);
});
test('때가 지난 음은 놓친 것으로 한 번만 세고, 기운이 다하면 끝난다', () => {
  const run = F.createRun(SONG, 'full'), at = F.LEAD; run.press(2, at); assert.equal(run.advance(at + 200 + F.HIT), 0); assert.equal(run.press(3, at + 200), 1); assert.equal(run.advance(at + 400 + F.HIT + 1), 1);
  assert.deepEqual([run.last.id, run.chain, run.longest, run.counts.miss, run.missed.has(2)], ['miss', 0, 2, 1, true]); assert.equal(run.advance(at + 400 + F.HIT + 1), 0); assert.equal(run.press(4, at + 400 + F.HIT), -1, '놓친 음은 다시 맞힐 수 없다');
  const notes = Array.from({ length: 60 }, (_, i) => [i * 500, i % 8]);
  for (const [mode, most] of [['full', 8], ['easy', 12]]) { const none = F.createRun(notes, mode); none.advance(1e6); assert.equal(none.failed, true); assert.deepEqual([none.counts.miss, none.missed.size, none.score, none.gauge], [most, most, 0, 0]); assert.equal(none.press(notes[most][1], F.LEAD + most * 500), -1, '끝난 뒤에는 맞지 않는다'); }
  const half = F.createRun(notes, 'full'); half.chart.forEach((b, i) => { half.advance(b.at); if (i % 2) half.press(b.n, b.at); }); assert.equal(half.failed, true, '절반만 맞히면 끝까지 가지 못한다');
  const most = F.createRun(notes, 'full'); most.chart.forEach((b, i) => { most.advance(b.at); if (i % 4) most.press(b.n, b.at); }); most.advance(most.end); assert.equal(most.failed, false); assert.equal(F.gradeOf(most.score), 'C');
  const brief = F.createRun(SONG.slice(0, 1), 'full'); brief.advance(1e6); assert.equal(brief.failed, true);
});
// 화면처럼 0.016초마다 때를 넘기며, 음마다 late(i) 만큼 뒤에 누른다(null 이면 누르지 않는다)
const perform = (notes, mode, late) => { const run = F.createRun(notes, mode), todo = run.chart.map((b, i) => [late(i), b.n, b.at]).filter(([l]) => l !== null).map(([l, n, at]) => [at + l, n]); for (let t = 0; t <= run.end && !run.failed; t += 16) { run.advance(t); while (todo.length && todo[0][0] <= t) { const [at, n] = todo.shift(); run.press(n, at); } } return run; };
test('연속은 음의 차례로 센다. 놓침이 늦게 정해져도 그 뒤에 맞힌 음을 지우지 않는다', () => {
  const quick = Array.from({ length: 20 }, (_, i) => [i * 150, i % 8]), run = perform(quick, 'full', (i) => (i === 10 ? null : 0)); assert.deepEqual([run.longest, run.chain, run.counts.miss], [10, 9, 1]);
  const pair = F.createRun([[0, 1], [500, 2], [500, 4], [1000, 3], [1500, 3]], 'full'), at = F.LEAD; pair.press(1, at); pair.press(4, at + 500); assert.deepEqual([pair.chain, pair.longest], [2, 1], '함께 울리는 음이 정해지기 전에는 가장 긴 연속에 잇지 않는다');
  pair.advance(at + 800); assert.deepEqual([pair.chain, pair.longest], [1, 1]); pair.press(3, at + 1000); assert.equal(pair.chain, 2); pair.press(7, at + 1100); assert.equal(pair.chain, 0); pair.press(3, at + 1500); assert.deepEqual([pair.chain, pair.longest], [1, 2]);
});
test('늘 늦는 손도 때를 넘기는 셈과 함께 끝까지 맞는다. 마구 누르면 끝까지 가지 못한다', () => {
  const notes = Array.from({ length: 30 }, (_, i) => [i * 600, i % 8]); const slow = perform(notes, 'full', (i) => Math.min(290, 150 + i * 14)); assert.deepEqual([slow.lit.size, slow.counts.miss, slow.longest], [30, 0, 30]); // 0.22초를 넘게 늦어도 손에 맞춘 만큼 기다린다
  for (const mode of ['easy', 'full']) { const run = F.createRun(notes, mode); for (let t = 0; t <= run.end && !run.failed; t += 60) { run.advance(t); for (const n of mode === 'easy' ? [0] : [0, 1, 2, 3, 4, 5, 6, 7]) run.press(n, t); } assert.equal(run.failed, true, mode); }
  const some = F.createRun(notes, 'full'); some.press(0, 100); assert.equal(some.gauge, F.GAUGE, '첫 음 앞에서는 괜찮다'); some.chart.forEach((b, i) => { some.advance(b.at); some.press(b.n, b.at); if (i % 3 === 0) some.press((b.n + 1) % 8, b.at + 300); }); assert.equal(some.failed, false); some.press(0, some.end); assert.equal(some.chain > 0, true, '모두 지난 뒤에는 괜찮다');
  const heal = F.createRun(notes, 'full'); heal.advance(F.LEAD + F.HIT + 1); const low = heal.gauge; assert.equal(low, F.GAUGE - F.DRAIN.full); heal.press(1, F.LEAD + 600 + 100); assert.equal(heal.gauge, low + 3); heal.press(5, F.LEAD + 900); assert.equal(heal.gauge, low); 
});
const mark = (score, hit, chain, of) => ({ score, hit, chain, of });
test('저마다 나은 쪽을 남기고, 쉬움과 보통을 따로 적고, 되돌리면 전과 같다', () => {
  let s = F.createFollowState(); const song = F.songKey(SONG), play = (song, mode, ...m) => ({ type: 'play', song, mode, ...mark(...m) });
  for (const cmd of [play(song, 'easy', 5000, 2, 2, 3), play(song, 'full', 7000, 5, 2, 6), play(song, 'full', 7400, 4, 4, 6), play('v:spring', 'full', 10000, 27, 27, 27), { type: 'setBest', song, entry: null }]) {
    assert.equal(F.validate(s, cmd).ok, true); const back = F.inverseOf(s, cmd), next = F.apply(s, cmd); assert.equal(F.validate(next, back).ok, true); assert.deepEqual(F.apply(next, back), s); s = next;
    if (cmd.score === 7400) assert.deepEqual(F.bestOf(s, song, 'full'), mark(7400, 5, 4, 6));
  }
  const had = F.apply(s, play('v:summer', 'full', 8000, 40, 30, 50)), less = F.apply(had, play('v:summer', 'full', 6000, 20, 9, 27)); assert.deepEqual(F.bestOf(less, 'v:summer', 'full'), mark(8000, 20, 9, 27)); assert.equal(F.parseFollow(F.serializeFollow(less)).dropped, 0, '자리 수가 달라져도 기록이 빠지지 않는다');
  assert.equal(F.bestOf(s, song, 'easy'), null); assert.deepEqual(F.bestOf(s, 'v:spring', 'full'), mark(10000, 27, 27, 27));
});
test('맞지 않는 명령을 거절하고, 곡이 다 차면 있는 곡만 고쳐 적는다', () => {
  const s = F.createFollowState(), good = { type: 'play', song: 'v:spring', mode: 'easy', ...mark(4000, 1, 1, 2) }; assert.equal(F.validate(s, good).ok, true);
  for (const bad of [null, {}, { ...good, song: 'v:none' }, { ...good, song: 'v:constructor' }, { ...good, mode: 'hard' }, { ...good, hit: 0 }, { ...good, hit: 3 }, { ...good, of: MAX_NOTES + 1 }, { ...good, score: -1 }, { ...good, score: 10001 }, { ...good, score: 1.5 }, { ...good, chain: 2 }, { ...good, chain: undefined }, { type: 'setBest', song: 'v:spring', entry: {} }, { type: 'setBest', song: 'v:spring', entry: { easy: [1, 2] } }, { type: 'setBest', song: 'v:spring' }]) assert.equal(F.validate(s, bad).ok, false, JSON.stringify(bad));
  const best = Object.fromEntries(Array.from({ length: F.FOLLOW_MAX }, (_, i) => [`s:${i.toString(16).padStart(16, '0')}`, { easy: mark(4000, 1, 1, 2) }])), full = { version: F.FOLLOW_VERSION, best };
  assert.equal(F.validate(full, good).ok, false); assert.equal(F.validate(full, { ...good, song: 's:0000000000000001', hit: 2 }).ok, true); assert.equal(F.validate(full, { type: 'setBest', song: 'v:spring', entry: null }).ok, true);
});
test('저장하고 되읽는다. 망가진 곡은 그것만 빼고 원문을 남기고, 더 새 판은 덮지 않는다', async () => {
  const store = box(), book = F.createFollowBook(store, null); assert.equal((await book.record({ type: 'play', song: 'v:autumn', mode: 'easy', ...mark(4100, 9, 5, 20) })).ok, true);
  assert.deepEqual(F.createFollowBook(store, null).state, book.state); assert.equal(JSON.parse(store.getItem(F.FOLLOW_KEY)).version, 2);
  const mixed = JSON.stringify({ format: 'follow-log', version: 2, best: { 'v:spring': { full: mark(900, 3, 2, 27) }, bad: { full: mark(1, 1, 1, 1) }, 'v:summer': { full: mark(1, 9, 1, 2) }, 'v:winter': { full: [3, 27] } } }), b = box({ [F.FOLLOW_KEY]: mixed });
  assert.deepEqual(F.createFollowBook(b, null).state.best, { 'v:spring': { full: mark(900, 3, 2, 27) } }); assert.equal(b.getItem(`${F.FOLLOW_KEY}:dropped`), mixed);
  const newer = JSON.stringify({ format: 'follow-log', version: 3, best: {} }), n = box({ [F.FOLLOW_KEY]: newer }), r = await F.createFollowBook(n, null).record({ type: 'play', song: 'v:spring', mode: 'easy', ...mark(1, 1, 1, 2) });
  assert.equal(r.ok, false); assert.equal(n.getItem(F.FOLLOW_KEY), newer);
});
test('1판의 기록(맞힌 수와 모두)을 그대로 읽고, 다시 치면 이어서 적는다', async () => {
  const old = box({ [F.FOLLOW_KEY]: JSON.stringify({ format: 'follow-log', version: 1, best: { 'v:spring': { easy: [12, 20], full: [27, 27] }, 'v:summer': { full: [9, 2] } } }) }), book = F.createFollowBook(old, null);
  assert.deepEqual(book.state, { version: 2, best: { 'v:spring': { easy: mark(0, 12, 0, 20), full: mark(0, 27, 0, 27) } } });
  assert.equal((await book.record({ type: 'play', song: 'v:spring', mode: 'full', ...mark(8000, 25, 11, 27) })).ok, true);
  assert.deepEqual(JSON.parse(old.getItem(F.FOLLOW_KEY)).best['v:spring'], { easy: mark(0, 12, 0, 20), full: mark(8000, 27, 11, 27) });
});
test('규칙과 화면 파일은 three.js 를 부르지 않는다', () => { for (const f of ['follow.js', 'follow-play.js', 'kalimba-keys.js']) assert.doesNotMatch(fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), /from '[^']*three/); });
test('끝난 까닭: 헛누른 것이 기운을 더 줄였는가', () => {
  const notes = Array.from({ length: 40 }, (_, i) => [i * 1000, 0]), wild = F.createRun(notes, 'easy'); for (let i = 0; i < 40; i++) wild.press(0, F.LEAD + 400 + i);
  assert.equal(wild.failed, true); assert.equal(wild.wild, true); const idle = F.createRun(notes, 'easy'); idle.advance(1e6); assert.equal(idle.failed, true); assert.equal(idle.wild, false);
});
