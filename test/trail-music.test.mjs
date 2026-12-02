// 쉼터로 가는 숲길의 음악(2026-12-01). 소리 상자 없이 곡의 짜임만 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { TRAIL_SONG, BEAT, BAR, LOOP, barEvents } from '../src/trail-music.js';
import { TRAIL_LENGTH, TRAIL_CHASE_S } from '../src/forest.js';

test('여유로운 빠르기의 네 마디 곡이고, 숲길을 천천히 걷는 동안 한 바퀴 남짓 돈다', () => {
  assert.ok(TRAIL_SONG.bpm >= 60 && TRAIL_SONG.bpm <= 84);
  assert.equal(TRAIL_SONG.bars.length, 4);
  assert.ok(Math.abs(LOOP - BAR * 4) < 1e-9 && Math.abs(BAR - BEAT * 4) < 1e-9);
  // 숲길(뒤따르는 카메라 구간)을 숲길 걸음(초당 5.2 × 0.6칸)으로 걷는 시간과 견준다
  const walk = (TRAIL_LENGTH - TRAIL_CHASE_S) / (5.2 * 0.6);
  // 2026-12-02 사용자가 곡을 네 마디로 줄이고 길을 55칸으로 정했다가, 같은 날 "조금만 더 줄입시다"로 47칸을 골랐다:
  // 숲길을 걷는 동안 곡이 거의 한 바퀴 돌아, 곡이 한 번 끝날 즈음 쉼터 집에 닿는다
  assert.ok(walk > 12 && walk < 15, '숲길을 걷는 시간: ' + walk.toFixed(1));
  assert.ok(walk > LOOP * 0.9 && walk < LOOP * 1.1, `곡 ${LOOP.toFixed(1)}초, 걷기 ${walk.toFixed(1)}초`);
});
test('마디마다 화음·베이스·가락이 있고, 가락은 마디 안에서 끝나며 바장조 음만 쓴다', () => {
  const F_MAJOR = new Set([5, 7, 9, 10, 0, 2, 4]); // F G A B♭ C D E
  for (let i = 0; i < TRAIL_SONG.bars.length; i++) {
    const events = barEvents(i);
    assert.equal(events.filter((e) => e.kind === 'pad').length, 4);
    assert.equal(events.filter((e) => e.kind === 'bass').length, 2);
    const lead = events.filter((e) => e.kind === 'lead');
    assert.ok(lead.length >= 2);
    for (const e of events) {
      assert.ok(e.at >= 0 && e.at < BAR && e.len > 0, JSON.stringify(e));
      if (e.kind === 'lead') assert.ok(e.at + e.len <= BAR + 1e-9, '마디를 넘는 가락: ' + JSON.stringify(e));
      assert.ok(F_MAJOR.has(e.midi % 12), '바장조 밖의 음: ' + JSON.stringify(e));
      if (e.kind === 'lead') assert.ok(e.midi >= 60 && e.midi <= 84);
      if (e.kind === 'bass') assert.ok(e.midi >= 36 && e.midi <= 56);
    }
  }
  assert.deepEqual(barEvents(TRAIL_SONG.bars.length), barEvents(0));
  assert.deepEqual(barEvents(-1), barEvents(TRAIL_SONG.bars.length - 1));
});
