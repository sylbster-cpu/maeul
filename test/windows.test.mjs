// 이어 두 번 누른 것을 가리는 규칙과 맨 위 창(src/windows.js, 2026-12-27)
import test from 'node:test';
import assert from 'node:assert/strict';
import { FRESH, NEAR, closeWindow, onceEach, repeats, topWindow } from '../src/windows.js';

test('같은 자리를 0.4초 안에 또 누른 것만 되풀이로 본다', () => {
  const a = { x: 100, y: 200, at: 1000 };
  assert.equal(repeats(null, a), false);
  assert.equal(repeats(a, { x: 110, y: 205, at: 1000 + FRESH - 1 }), true);
  assert.equal(repeats(a, { x: 100, y: 200, at: 1000 + FRESH }), false);
  assert.equal(repeats(a, { x: 100 + NEAR + 1, y: 200, at: 1010 }), false);
});

test('onceEach: 이어 누른 것은 막고, 자판과 코드로 누른 것은 막지 않는다', () => {
  let heard = null; const node = { addEventListener: (type, fn, capture) => { assert.equal(type, 'click'); assert.equal(capture, true); heard = fn; } };
  onceEach(node);
  const tap = (x, at, detail = 1) => { let stopped = false; heard({ detail, clientX: x, clientY: 0, timeStamp: at, stopImmediatePropagation: () => { stopped = true; }, preventDefault() {} }); return stopped; };
  assert.equal(tap(10, 0), false); assert.equal(tap(10, 200), true); assert.equal(tap(10, 500), true, '세 번째도 앞의 누름에서 0.4초 안이다');
  assert.equal(tap(10, 1000), false); assert.equal(tap(10, 1100, 0), false); assert.equal(tap(90, 1200), false);
});

test('맨 위 창: 묻는 창, 나중에 연 창, 수첩과 메뉴의 차례다. 창은 제 닫는 길로 닫힌다', () => {
  const doc = (found) => ({ querySelector: (q) => found[q]?.[0] || null, querySelectorAll: (q) => (q === 'dialog[open]' ? found[q] || [] : found.layers || []) });
  assert.equal(topWindow(doc({})), null);
  assert.equal(topWindow(doc({ layers: ['메뉴', '수첩'] })), '수첩');
  assert.equal(topWindow(doc({ layers: ['수첩'], 'dialog[open]': ['장터', '요리'] })), '요리');
  assert.equal(topWindow(doc({ 'dialog[open]': ['장터'], '.ask-box[open]': ['물음'] })), '물음');
  const win = { Event: class { constructor(type) { this.type = type; } }, KeyboardEvent: class { constructor(type, o) { this.type = type; this.key = o.key; } } };
  const dialog = (allow) => ({ open: true, matches: () => true, dispatchEvent: () => allow, close() { this.open = false; } });
  const yes = dialog(true), no = dialog(false); closeWindow(yes, win); closeWindow(no, win); assert.equal(yes.open, false); assert.equal(no.open, true);
  let heard = null; closeWindow({ matches: () => false, dispatchEvent: (e) => { heard = e; } }, win); assert.equal(heard.key, 'Escape');
});
