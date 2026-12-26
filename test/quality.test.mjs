// 화면의 품질 세 단계(src/village-life-rules.js, 2026-12-26 「품질 선명」)
import test from 'node:test';
import assert from 'node:assert/strict';
import { pixelRatio, nextQuality, qualityOf, QUALITY_CAPS, QUALITY_NAMES } from '../src/village-life-rules.js';
import { shadowSize, treeDetail } from '../src/render-detail.js';

test('기본은 2배, 선명은 3배, 가볍게는 1배까지 그리고 기기의 배율을 넘지 않는다', () => {
  assert.deepEqual(['light', 'standard', 'sharp'].map((q) => pixelRatio(3.5, q)), [1, 2, 3]);
  assert.deepEqual(['light', 'standard', 'sharp'].map((q) => pixelRatio(2.6, q)), [1, 2, 2.6]);
  assert.deepEqual(['light', 'standard', 'sharp'].map((q) => pixelRatio(1.5, q)), [1, 1.5, 1.5]);
  for (const odd of [undefined, NaN, 0, -1]) assert.equal(pixelRatio(odd, 'sharp'), 1);
});
test('저장된 값이 없거나 모르는 값이면 기본이다', () => {
  for (const raw of [null, undefined, '', 'high', 'toString', '__proto__']) assert.equal(qualityOf(raw), 'standard');
  for (const q of Object.keys(QUALITY_CAPS)) { assert.equal(qualityOf(q), q); assert.ok(QUALITY_NAMES[q]); }
});
test('단추는 세 단계를 돌고, 선명이 기본과 같은 기기에서는 두 단계만 돈다', () => {
  const round = (ratio) => { const out = []; let q = 'standard'; do { q = nextQuality(q, ratio); out.push(q); } while (q !== 'standard' && out.length < 9); return out; };
  assert.deepEqual(round(3), ['sharp', 'light', 'standard']);
  assert.deepEqual(round(2), ['light', 'standard']);
  assert.equal(nextQuality('sharp', 2), 'light'); // 다른 기기에서 고른 값이 남아 있어도 막히지 않는다
});
test('선명은 배율만 다르고 그림자와 나무의 단계는 기본과 같다', () => {
  assert.equal(shadowSize('sharp'), shadowSize('standard'));
  for (const [d, was, px] of [[5, 'low', 0], [18, 'high', 0], [30, 'low', 20], [30, 'medium', 13], [30, 'low', 5]]) assert.equal(treeDetail(d, was, 'sharp', px), treeDetail(d, was, 'standard', px));
});
