import test from 'node:test';
import assert from 'node:assert/strict';
import { createLead, leadStep, EVERY, BLOCKED } from '../src/lead.js';

const make = () => { let t = 10; const lead = createLead({ clock: () => t }); return { lead, wait(dt) { t += dt; return lead.step(dt); } }; };

test('짧게 누르면 누른 곳이다. 조금 밀려도 같다', () => {
  const { lead, wait } = make(); lead.down(1, 100, 100); assert.equal(wait(0.1), null); lead.move(1, 110, 100);
  assert.deepEqual(lead.up(1, 110, 100), { kind: 'tap', x: 100, y: 100 }); assert.equal(lead.up(1), null);
});
test('끌면 따라 걷고 떼면 멈춘다', () => {
  const { lead, wait } = make(); lead.down(1, 100, 100); lead.move(1, 100, 150); assert.equal(wait(0.05), null, '스친 것인지 아직 모른다');
  assert.deepEqual(wait(0.12), { x: 100, y: 150, first: true }); assert.ok(lead.on); lead.move(1, 90, 190); assert.equal(wait(EVERY / 2), null); assert.deepEqual(wait(EVERY), { x: 90, y: 190, first: false });
  assert.deepEqual(lead.up(1, 90, 190), { kind: 'stop', x: 90, y: 190 }); assert.equal(lead.on, false);
});
test('끌다가 처음 자리로 돌아와 떼도 누른 것이 아니다', () => {
  const { lead, wait } = make(); lead.down(1, 100, 100); lead.move(1, 100, 160); wait(0.2); lead.move(1, 100, 100); wait(0.2); assert.equal(lead.up(1).kind, 'stop');
});
test('빠르게 스치면 뗀 곳으로 걷기만 한다', () => { const { lead } = make(); lead.down(1, 100, 100); assert.deepEqual(lead.up(1, 100, 200), { kind: 'walk', x: 100, y: 200 }); });
test('땅을 누르고 있으면 따라 걷고, 천천히 누른 것은 그곳까지 간다', () => {
  const { lead, wait } = make(); lead.down(1, 100, 100); assert.equal(wait(0.2), null); assert.ok(wait(0.2).first); assert.equal(lead.up(1).kind, 'tap');
  lead.down(1, 100, 100); wait(0.4); wait(0.5); assert.equal(lead.up(1).kind, 'stop');
});
test('사람이나 물건은 오래 눌러도 누른 것이고, 끌면 따라 걷는다', () => {
  const { lead, wait } = make(); lead.down(1, 100, 100, { solid: true }); assert.equal(wait(1), null); assert.equal(lead.up(1).kind, 'tap');
  lead.down(1, 100, 100, { solid: true }); lead.move(1, 140, 100); assert.ok(wait(0.2)); assert.equal(lead.up(1).kind, 'stop');
});
test('첫 손가락만 따른다. 끼어들면 그만둔다. 막히면 드물게 찾는다', () => {
  const { lead, wait } = make(); lead.down(1, 0, 0); assert.equal(lead.down(2, 5, 5), false); lead.move(2, 90, 90); assert.equal(lead.up(2), null); assert.equal(lead.cancel(), false);
  lead.down(1, 0, 0); lead.move(1, 50, 0); wait(0.2); lead.blocked(); assert.equal(wait(EVERY * 2), null); assert.ok(wait(BLOCKED)); assert.equal(lead.cancel(), true); assert.equal(wait(1), null); assert.equal(lead.id, null);
});

test('손가락 가까이에서 가다 서다 하지 않고, 갈 곳이 그대로면 새로 정하지 않는다', () => {
  const at = { x: 0, z: 0 };
  assert.equal(leadStep(at, { x: 0.3, z: 0 }, { walking: true }), 'stop'); assert.equal(leadStep(at, { x: 0.3, z: 0 }), null);
  assert.equal(leadStep(at, { x: 0.7, z: 0 }), null); assert.equal(leadStep(at, { x: 0.7, z: 0 }, { walking: true }), 'go'); assert.equal(leadStep(at, { x: 1, z: 0 }), 'go');
  assert.equal(leadStep(at, { x: 5, z: 0 }, { walking: true, dest: { x: 5.1, z: 0 } }), null); assert.equal(leadStep(at, { x: 5, z: 0 }, { walking: true, dest: { x: 5.5, z: 0 } }), 'go');
  assert.equal(leadStep(at, { x: 5, z: 0 }, { walking: false, dest: { x: 5, z: 0 } }), 'go', '막혀 섰으면 다시 정한다');
});

test('화면이 밀려 늦게 알게 되어도 손이 실제로 닿고 떨어진 때로 잰다', () => {
  let t = 100; const lead = createLead({ clock: () => t }); lead.down(1, 50, 50, { ms: 99900 }); t = 101; lead.step(0.1); assert.equal(lead.up(1, 50, 50, 100000).kind, 'tap');
  lead.down(1, 50, 50, { ms: 100900 }); t = 102; lead.step(1); assert.equal(lead.up(1, 50, 50, 101900).kind, 'stop');
  for (const odd of [0, NaN, undefined, 999e6]) { lead.down(1, 50, 50, { ms: odd }); assert.equal(lead.up(1, 50, 50, odd).kind, 'tap', '이상한 때는 쓰지 않는다'); }
});

test('화면이 밀리는 느린 기기에서 짧게 누른 것은 누른 곳까지 간다', () => {
  let t = 10; const lead = createLead({ clock: () => t }); lead.down(1, 50, 50); for (let i = 0; i < 4; i++) { t += 0.5; lead.step(0.05); } // 화면 한 장이 0.5초, 게임은 0.05초씩 간다
  assert.deepEqual(lead.up(1, 50, 50), { kind: 'tap', x: 50, y: 50, led: true });
});
