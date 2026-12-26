// 그림자를 다시 그릴 때 (src/shadow-pace.js. 2026-12-26 마을과 쉼터가 함께 쓰게 떼어 냄)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShadowPace } from '../src/shadow-pace.js';

const thing = (parent) => { const e = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; return { parent, visible: true, matrixWorld: { elements: e }, e }; };
const setup = () => { const scene = { parent: null }, renderer = { shadowMap: {} }, pace = createShadowPace(renderer, scene); const draws = (dt = 0.01, busy) => { pace.frame(dt, busy); return renderer.shadowMap.needsUpdate; }; return { scene, renderer, pace, draws }; };

test('처음 두 화면은 그리고, 가만히 있으면 0.25초마다 한 번 그린다', () => {
  const { renderer, draws } = setup();
  assert.equal(renderer.shadowMap.autoUpdate, false);
  assert.deepEqual([draws(), draws(), draws()], [true, true, false]);
  let n = 0; for (let i = 0; i < 100; i++) if (draws(0.02)) n++; // 2초
  assert.ok(n >= 7 && n <= 8, `${n}번`);
});

test('알려 둔 것이 옮겨지거나 돌거나 사라지면 그 화면에 그린다', () => {
  const { scene, pace, draws } = setup(), a = thing(scene); pace.track(a); draws(); draws();
  assert.equal(draws(), false);
  a.e[12] += 0.01; assert.equal(draws(), false, '아주 작은 움직임');
  a.e[12] += 0.01; assert.equal(draws(), true, '옮겨짐'); assert.equal(draws(), false);
  a.e[2] += 0.05; assert.equal(draws(), true, '돌았음'); assert.equal(draws(), false);
  a.visible = false; assert.equal(draws(), true, '사라짐'); assert.equal(draws(), false);
});

test('그래픽이 끊겼다 돌아오면 두 화면을 다시 그린다', () => {
  const canvas = new EventTarget(), renderer = { shadowMap: {}, domElement: canvas }, pace = createShadowPace(renderer, { parent: null }), draw = () => { pace.frame(0.01); return renderer.shadowMap.needsUpdate; };
  draw(); draw(); assert.equal(draw(), false);
  canvas.dispatchEvent(new Event('webglcontextrestored')); assert.deepEqual([draw(), draw(), draw()], [true, true, false]);
});

test('알리면 한 번, 바쁜 동안에는 늘 그리고, 장면에서 빠진 것은 놓아 준다', () => {
  const { scene, pace, draws } = setup(), a = thing(scene); pace.track(a); draws(); draws();
  pace.force(); assert.deepEqual([draws(), draws()], [true, false]);
  assert.deepEqual([draws(0.01, true), draws(0.01, true), draws()], [true, true, false]);
  assert.equal(pace.counts.shadowTracked, 1); a.parent = null; pace.force(); draws(); assert.equal(pace.counts.shadowTracked, 0);
  assert.equal(pace.counts.shadowFrames, 8);
});
