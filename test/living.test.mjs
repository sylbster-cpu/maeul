// 정돈 둘째 묶음 "살아 있는 세계"(2026-12-04)의 규칙: 바람 하나, 시간대 색감, 새 입자 설정
import test from 'node:test';
import assert from 'node:assert/strict';
import { WIND, windAt, WIND_GLSL } from '../src/wind.js';
import { daylight, kstHours, hourOverride, PHASES, KEYS } from '../src/daylight.js';
import { spawn, step, PRESETS } from '../src/particles.js';
import { seededRandom } from '../src/forest.js';

test('바람: -1~1 사이이고, 자리마다 박자가 어긋나며, 방향은 길이 1이다', () => {
  assert.ok(Math.abs(Math.hypot(WIND.dir.x, WIND.dir.z) - 1) < 0.002);
  let lo = 1, hi = -1;
  for (let t = 0; t < 60; t += 0.1) { const w = windAt(t, 3, -4); lo = Math.min(lo, w); hi = Math.max(hi, w); }
  assert.ok(lo >= -1 && hi <= 1 && hi - lo > 1, `${lo} ~ ${hi}`);
  assert.notEqual(windAt(5, 0, 0).toFixed(3), windAt(5, 6, 0).toFixed(3), '자리가 다르면 박자가 다르다');
});

test('바람: 그래픽 장치용 식(WIND_GLSL)이 같은 수를 쓴다', () => {
  for (const v of [WIND.freq, WIND.kx, WIND.kz, WIND.gustFreq, WIND.gustSpread, WIND.dir.x, WIND.dir.z]) assert.ok(WIND_GLSL.includes(v.toFixed(4)), String(v));
});

test('시간대: 한국 시각으로 센다', () => {
  assert.ok(Math.abs(kstHours(new Date('2026-12-04T03:00:00Z')) - 12) < 1e-9, 'UTC 3시는 한국 정오');
  assert.ok(Math.abs(kstHours(new Date('2026-12-04T15:30:00Z')) - 0.5) < 1e-9, 'UTC 15시 반은 한국 0시 반');
});

test('시간대: 정오는 낮(테마 그대로), 밤 10시는 밤(푸르고 불빛·반딧불이), 저녁 6시 반쯤은 노을', () => {
  const noon = daylight(12), night = daylight(22), dusk = daylight(18.5);
  assert.equal(noon.name, 'day');
  assert.equal(noon.skyMix, 0); assert.equal(noon.sunK, 1); assert.equal(noon.glow, 0);
  assert.equal(night.name, 'night');
  assert.equal(night.glow, 1); assert.equal(night.fireflies, 1); assert.equal(night.skyMix, 1);
  const [r, , b] = [(night.sunTint >> 16) & 255, 0, night.sunTint & 255];
  assert.ok(b > r, '밤빛은 푸르다');
  assert.ok(dusk.glow > 0.5 && ((dusk.skyTop >> 16) & 255) > (dusk.skyTop & 255), '저녁 하늘은 붉다');
});

test('시간대: 밤에도 빛 세기는 낮의 60% 넘게 둔다(어두워 안 보이지 않게)', () => {
  for (let h = 0; h < 24; h += 0.25) {
    const d = daylight(h);
    const power = d.sunK * 2.4 + d.skyK * 1.25, day = 2.4 + 1.25;
    assert.ok(power / day > 0.6, `${h}시 ${(power / day).toFixed(2)}`);
  }
});

test('시간대: 사이는 부드럽게 넘어가고, 하루가 돌아 이어진다', () => {
  let prev = daylight(0);
  for (let h = 0.05; h <= 24; h += 0.05) {
    const d = daylight(h);
    assert.ok(Math.abs(d.sunK - prev.sunK) < 0.02, `${h}시에 해 세기가 갑자기 바뀐다`);
    prev = d;
  }
  assert.deepEqual(daylight(0), daylight(24));
  assert.equal(KEYS[0][0], 0); assert.equal(KEYS[KEYS.length - 1][0], 24);
  for (const name of Object.keys(PHASES)) assert.ok(KEYS.some(([, n]) => n === name), name);
});

test('시간대: 확인용 ?hour= 는 0~24 의 수만 받는다', () => {
  assert.equal(hourOverride('?hour=21'), 21);
  assert.equal(hourOverride('?hour=6.5&x=1'), 6.5);
  assert.equal(hourOverride('?hour=25'), null);
  assert.equal(hourOverride('?hour=밤'), null);
  assert.equal(hourOverride(''), null);
});

test('새 입자 설정: 바람에 떨어지는 잎은 천천히 바람 쪽으로 흐르며 내려앉고, 연기는 오르며 퍼지고 옅어지며, 반딧불이는 깜빡인다', () => {
  const [leaf] = spawn(PRESETS.windLeaf(0, 4, 0, 0x88aa44), seededRandom(4));
  const x0 = leaf.x, y0 = leaf.y;
  for (let i = 0; i < 40; i++) step(leaf, 0.05);
  assert.ok(leaf.y < y0 && y0 - leaf.y < 1.4, '천천히 내려온다');
  assert.ok((leaf.x - x0) * WIND.dir.x > 0, '바람 쪽으로 흐른다');
  const [smoke] = spawn(PRESETS.smoke(0, 4.5, 0), seededRandom(5));
  const s0 = smoke.size0;
  for (let i = 0; i < 30; i++) step(smoke, 0.05);
  assert.ok(smoke.y > 4.5 && smoke.size > s0 * 1.5 && smoke.alpha < 0.41, '오르며 퍼지고 옅다');
  const [fly] = spawn(PRESETS.firefly(0, 1, 0), seededRandom(6));
  const seen = [];
  while (step(fly, 0.05)) seen.push(fly.alpha);
  assert.ok(Math.max(...seen) > 0.6 && seen.some((a, i) => i > 3 && a < seen[i - 3] - 0.2), '밝았다 어두워졌다 한다');
});
