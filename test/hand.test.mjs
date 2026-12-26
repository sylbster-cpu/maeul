import test from 'node:test';
import assert from 'node:assert/strict';
import { HAND_KEY, readHand } from '../src/hand.js';
const box = (v) => ({ getItem: (k) => (k === HAND_KEY ? v : null) });
test('저장한 손을 읽고, 없거나 모르는 값이면 오른손이다', () => {
  assert.equal(readHand(box('left')), 'left');
  for (const v of ['right', null, '', 'LEFT', '{}']) assert.equal(readHand(box(v)), 'right');
  assert.equal(readHand(null), 'right');
});
test('저장소를 읽지 못해도 멈추지 않는다', () => { assert.equal(readHand({ getItem() { throw new Error('막힘'); } }), 'right'); });
