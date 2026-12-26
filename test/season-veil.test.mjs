// 겨울의 눈빛 덮기 (2026-12-27, src/season-veil.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { addVeil, paintSeason } from '../src/season-veil.js';
import { seasonTint, seasonVeil } from '../src/season.js';
import { ShaderLib } from '../vendor/three.module.min.js';

const plain = () => ({ userData: {}, color: { rgb: null, setRGB(...v) { this.rgb = v; } }, onBeforeCompile() {}, customProgramCacheKey: () => 'plain' });
const shaderOf = () => ({ uniforms: {}, vertexShader: 'V', fragmentShader: 'A\n#include <color_fragment>\nB' });

test('눈빛은 겨울의 꽃과 덤불에만 있고 땅보다 짙지 않은 흰빛이다', () => {
  for (const kind of ['flower', 'bush']) {
    for (const season of ['spring', 'summer', 'autumn', 'monsoon']) assert.equal(seasonVeil(kind, season), null);
    const v = seasonVeil(kind, 'winter'); assert.equal(v.length, 4); assert.ok(v.slice(0, 3).every((c) => c > 0.6 && c <= 1) && v[3] > 0.5 && v[3] < 1);
  }
  for (const kind of ['grass', 'leaf', '__proto__']) assert.equal(seasonVeil(kind, 'winter'), null);
});
test('먼저 넣은 바람을 지우지 않고 그 뒤에 잇는다', () => {
  const m = plain(); let wind = 0; m.onBeforeCompile = (s) => { wind += 1; s.vertexShader = 'WIND'; }; m.customProgramCacheKey = () => 'wind:x';
  addVeil(m); const s = shaderOf(); m.onBeforeCompile(s);
  assert.equal(wind, 1); assert.equal(s.vertexShader, 'WIND'); assert.equal(m.customProgramCacheKey(), 'wind:x:veil');
  assert.ok(s.fragmentShader.startsWith('uniform vec4 uSeasonVeil;') && s.fragmentShader.indexOf('#include <color_fragment>') < s.fragmentShader.indexOf('mix('));
  assert.equal(s.uniforms.uSeasonVeil, m.userData.veil);
});
test('겨울에는 덮고, 다른 계절에는 덮지 않고 빛깔을 곱한다. 돌아오면 여름 그대로다', () => {
  const m = addVeil(plain());
  paintSeason(m, 'flower', 0xf7a1c4, 'winter'); assert.deepEqual(m.color.rgb, [1, 1, 1]); assert.deepEqual(m.userData.veil.value, seasonVeil('flower', 'winter'));
  paintSeason(m, 'flower', 0xf7a1c4, 'autumn'); assert.deepEqual(m.color.rgb, seasonTint('flower', 0xf7a1c4, 'autumn')); assert.equal(m.userData.veil.value[3], 0);
  paintSeason(m, 'flower', 0xf7a1c4, 'summer'); assert.deepEqual(m.color.rgb, [1, 1, 1]); assert.equal(m.userData.veil.value[3], 0);
});
test('덮을 자리를 만들지 않은 재질은 전처럼 곱한다', () => {
  const m = plain(); paintSeason(m, 'bush', 0x4c8a48, 'winter'); assert.deepEqual(m.color.rgb, seasonTint('bush', 0x4c8a48, 'winter'));
});
test('쓰는 three.js 의 셰이더에 끼울 자리가 있고, 열쇠를 정하지 않은 재질은 안쪽 셈이 다르면 열쇠도 다르다', () => {
  assert.ok(ShaderLib.standard.fragmentShader.includes('#include <color_fragment>'));
  const bare = (fn) => { const m = Object.create({ customProgramCacheKey() { return this.onBeforeCompile.toString(); } }); Object.assign(m, { userData: {}, onBeforeCompile: fn }); return addVeil(m).customProgramCacheKey(); };
  assert.notEqual(bare((s) => { s.a = 1; }), bare((s) => { s.b = 2; }));
});
