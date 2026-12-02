// 화면 속도 표시(2026-12-02). 화면 없이 셈과 켜고 끄기만 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFpsMeter } from '../src/fps-meter.js';

const fake = () => {
  const handlers = {};
  return {
    chip: { hidden: true, textContent: '' },
    button: { attrs: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, fn) { handlers[type] = fn; }, click() { handlers.click(); } },
    storage: { m: new Map(), getItem(k) { return this.m.get(k) ?? null; }, setItem(k, v) { this.m.set(k, v); }, removeItem(k) { this.m.delete(k); } },
  };
};

test('처음에는 꺼져 있고, 버튼으로 켜고 끄며, 이 브라우저에 기억한다', () => {
  const f = fake();
  const m = createFpsMeter(f);
  assert.equal(m.on, false);
  assert.equal(f.chip.hidden, true);
  assert.equal(f.button.attrs['aria-pressed'], 'false');
  f.button.click();
  assert.equal(m.on, true);
  assert.equal(f.chip.hidden, false);
  assert.equal(f.storage.getItem('maeul:fps'), '1');
  assert.equal(createFpsMeter({ ...fake(), storage: f.storage }).on, true, '다시 열어도 켜져 있다');
  f.button.click();
  assert.equal(m.on, false);
  assert.equal(f.storage.getItem('maeul:fps'), null);
});
test('주소에 ?fps=1 이 있으면 켜진다. 저장소가 막혀도 깨지지 않는다', () => {
  assert.equal(createFpsMeter({ ...fake(), search: '?fps=1' }).on, true);
  const broken = { getItem() { throw new Error('막힘'); }, setItem() { throw new Error('막힘'); }, removeItem() { throw new Error('막힘'); } };
  const f = fake();
  const m = createFpsMeter({ ...f, storage: broken });
  assert.equal(m.on, false);
  f.button.click();
  assert.equal(m.on, true);
});
test('0.5초마다 초당 화면 수와 가장 오래 걸린 한 화면의 시간을 보인다', () => {
  const f = fake();
  const m = createFpsMeter({ ...f, search: '?fps=1' });
  // 50ms 간격(초당 20장)으로 0.4초 그리다가 한 번 120ms 걸려 0.52초에 한 번 셈이 끝난다(10장)
  let t = 1000;
  m.tick(t);
  for (let i = 0; i < 8; i++) { t += 50; m.tick(t); }
  t += 120; m.tick(t);
  assert.match(f.chip.textContent, /^초당 \d+장 · 가장 긴 \d+ms$/);
  assert.ok(m.shown.fps >= 17 && m.shown.fps <= 20, JSON.stringify(m.shown));
  assert.equal(m.shown.worst, 120);
  // 꺼져 있으면 세지 않는다
  m.set(false);
  m.tick(t + 1000);
  assert.equal(f.chip.hidden, true);
});

test('화면을 떠났다 돌아오면 새로 세어, 숨어 있던 시간이 가장 긴 시간에 섞이지 않는다 (GPT 검토 PR #62)', () => {
  const f = fake();
  const listeners = {};
  const doc = { addEventListener(type, fn) { listeners[type] = fn; } };
  const m = createFpsMeter({ ...f, search: '?fps=1', doc });
  let t = 0;
  m.tick(t);
  for (let i = 0; i < 4; i++) { t += 50; m.tick(t); }
  listeners.visibilitychange(); // 숨었다가
  t += 5000; // 5초 뒤 돌아왔다
  m.tick(t);
  for (let i = 0; i < 11; i++) { t += 50; m.tick(t); }
  assert.ok(m.shown.worst <= 60, JSON.stringify(m.shown));
  assert.ok(m.shown.fps >= 19 && m.shown.fps <= 21, '간격으로 세면 초당 20장: ' + JSON.stringify(m.shown));
});
