// 날씨 규칙(src/weather.js)과 물고기의 시간대·비 규칙(src/fishing.js)의 단위 시험 (2026-12-23, 14단계)
import test from 'node:test';
import assert from 'node:assert/strict';
import { WEATHER_BLOCK_HOURS, BLOCKS_PER_DAY, RAIN_SHARE, WEATHERS, WEATHER_LABELS, weatherBlock, weatherOfBlock, weatherAt, weatherOverride, weatherNow, dayShare, rainLight, rainSky, RAIN_DIM } from '../src/weather.js';
import { FISH, FISH_ORDER, WATER_ORDER, fishIn, rollFish, FISH_TIMES, FISH_RAIN, fishFactor, fishTimeFactor, fishRainFactor, fishBestPhases, fishNow, fishWhen, fishTier, FAVOR } from '../src/fishing.js';
import { PHASE_NAMES, PHASE_LABELS, phaseNow, daylight, hourOverride } from '../src/daylight.js';

test('날씨: 한국 시각 두 시간 토막마다 정해지고 같은 토막 안에서는 같다', () => {
  const at = (s) => new Date(s);
  assert.equal(weatherBlock(at('2026-12-23T00:00:00+09:00')) + 1, weatherBlock(at('2026-12-23T02:00:00+09:00')));
  assert.equal(weatherBlock(at('2026-12-23T00:00:00+09:00')), weatherBlock(at('2026-12-23T01:59:59+09:00')));
  // 기기의 시간대와 상관없이 같은 순간이면 같은 토막이다
  assert.equal(weatherBlock(at('2026-12-23T03:10:00+09:00')), weatherBlock(at('2026-12-22T18:10:00Z')));
  for (let h = 0; h < 24; h += WEATHER_BLOCK_HOURS) {
    const a = weatherAt(at(`2026-12-23T${String(h).padStart(2, '0')}:00:00+09:00`)), b = weatherAt(at(`2026-12-23T${String(h + 1).padStart(2, '0')}:59:00+09:00`));
    assert.equal(a, b, String(h)); assert.ok(WEATHERS.includes(a));
  }
  assert.throws(() => weatherBlock(new Date('잘못된 날짜')), TypeError);
  assert.deepEqual(Object.keys(WEATHER_LABELS).sort(), [...WEATHERS].sort());
});
test('날씨: 비 오는 토막은 다섯에 하나쯤이고, 날마다(한국 날짜) 적어도 한 번은 비가 온다', () => {
  assert.equal(BLOCKS_PER_DAY, 12);
  // 20년을 본다. 날마다 비 토막이 하나는 있으므로(규칙으로 지킨다) 비 없이 이어지는 동안은 이틀(24토막)이 못 된다
  const first = weatherBlock(new Date('2026-01-01T00:00:00+09:00')), days = 365 * 20;
  assert.equal(first % BLOCKS_PER_DAY, 0, '한국 날짜의 첫 토막');
  let rain = 0, run = 0, longest = 0, dry = 0, longestDry = 0;
  for (let d = 0; d < days; d++) {
    let any = 0;
    for (let i = 0; i < BLOCKS_PER_DAY; i++) {
      if (weatherOfBlock(first + d * BLOCKS_PER_DAY + i) === 'rain') { any++; rain++; run++; dry = 0; longest = Math.max(longest, run); } else { run = 0; dry++; longestDry = Math.max(longestDry, dry); }
    }
    assert.ok(any >= 1, `${d}째 날에 비가 없다`);
  }
  const share = rain / (days * BLOCKS_PER_DAY);
  assert.ok(Math.abs(share - RAIN_SHARE) < 0.02, String(share));
  assert.ok(longest < BLOCKS_PER_DAY, `가장 긴 비 ${longest}토막`);
  assert.ok(longestDry < 2 * BLOCKS_PER_DAY, `가장 긴 맑음 ${longestDry}토막`);
  // 음수와 큰 토막 번호에도 던지지 않는다
  for (const b of [-1, -13, -1e6, 1e9, 0]) assert.ok(WEATHERS.includes(weatherOfBlock(b)), String(b));
});
// 밝기 셈은 test/living.test.mjs 와 같다(sRGB 를 선형으로 바꾼 휘도에 세기를 곱한다. 밝은 테마의 해 2.4, 하늘 1.25)
const linear = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luma = (hex) => 0.2126 * linear((hex >> 16) & 255) + 0.7152 * linear((hex >> 8) & 255) + 0.0722 * linear(hex & 255);
const power = (d, weather) => { const wet = rainLight(d, weather); return luma(d.sunTint) * d.sunK * wet.sunK * 2.4 + luma(wet.skyTint) * d.skyK * 1.25; };
test('비 올 때의 빛: 하루 내내 낮의 60% 넘게 밝고, 낮에만 흐려지며, 사이는 부드럽게 넘어간다', () => {
  const day = 2.4 + 1.25;
  let prev = rainLight(daylight(0), 'rain').sunK * daylight(0).sunK;
  for (let h = 0; h <= 24; h += 0.05) {
    const d = daylight(h), wet = rainLight(d, 'rain'), dry = rainLight(d, 'clear');
    assert.ok(power(d, 'rain') / day > 0.6, `${h.toFixed(2)}시 비 ${(power(d, 'rain') / day).toFixed(3)}`);
    assert.equal(dry.sunK, 1); assert.equal(dry.skyTint, d.skyTint);
    assert.ok(wet.sunK <= 1 && wet.sunK >= 1 - RAIN_DIM - 1e-9);
    const share = dayShare(d);
    assert.ok(share >= 0 && share <= 1);
    if (share === 0) { assert.equal(wet.sunK, 1, `${h}시`); assert.equal(wet.skyTint, d.skyTint); }
    const now = wet.sunK * d.sunK;
    assert.ok(Math.abs(now - prev) < 0.03, `${h.toFixed(2)}시에 비 오는 날의 해 세기가 갑자기 바뀐다`);
    prev = now;
  }
  assert.equal(dayShare(daylight(12)), 1); assert.equal(dayShare(daylight(22)), 0); assert.equal(dayShare(daylight(0)), 0);
  assert.ok(Math.abs(rainLight(daylight(12), 'rain').sunK - (1 - RAIN_DIM)) < 1e-9);
  assert.ok(power(daylight(12), 'rain') < power(daylight(12), 'clear'), '한낮의 비는 흐리다');
  assert.equal(power(daylight(22), 'rain'), power(daylight(22), 'clear'), '밤의 밝기는 그대로다');
  assert.equal(dayShare(null), 0); assert.equal(rainLight({ skyTint: 0x123456 }, 'rain').sunK, 1);
});
test('비 올 때의 하늘: 잿빛으로 물이 빠지되 밝아지지 않는다', () => {
  for (const hex of [0xbfe3ee, 0xe6f3dc, 0x1b2a4a, 0x3b5175, 0x16233a, 0xe9a47f, 0x000000, 0xffffff]) {
    const wet = rainSky(hex, 'rain');
    assert.equal(rainSky(hex, 'clear'), hex);
    assert.ok(luma(wet) <= luma(hex) + 1e-9, hex.toString(16));
    const spread = (c) => Math.max((c >> 16) & 255, (c >> 8) & 255, c & 255) - Math.min((c >> 16) & 255, (c >> 8) & 255, c & 255);
    assert.ok(spread(wet) <= spread(hex), '물이 빠진다 ' + hex.toString(16));
    if (spread(hex) > 10) assert.notEqual(wet, hex);
  }
});
test('날씨: 확인용 주소와 잘못된 값', () => {
  assert.equal(weatherOverride('?weather=rain'), 'rain'); assert.equal(weatherOverride('?hour=3&weather=clear'), 'clear');
  for (const s of ['', '?weather=', '?weather=snow', '?weather=toString', '?weather=RAIN']) assert.equal(weatherOverride(s), null, s);
  assert.equal(weatherNow('?weather=rain', new Date('잘못')), 'rain');
  assert.equal(weatherNow('', new Date('잘못')), 'clear', '잘못된 날짜를 받아도 던지지 않는다');
  const d = new Date('2026-12-23T12:00:00+09:00');
  assert.equal(weatherNow('', d), weatherAt(d));
});
test('자동 시험이 정해 둔 때: 주소에 없으면 globalThis.__when 을 따르고, 주소가 먼저다', () => {
  try {
    globalThis.__when = { hour: 12, weather: 'rain' };
    assert.equal(hourOverride(''), 12); assert.equal(hourOverride('?hour=22'), 22); assert.equal(hourOverride('?hour=99'), 12);
    assert.equal(weatherOverride(''), 'rain'); assert.equal(weatherOverride('?weather=clear'), 'clear'); assert.equal(weatherOverride('?weather=snow'), 'rain');
    assert.equal(phaseNow('', new Date('2026-12-23T23:00:00+09:00')), 'day'); assert.equal(weatherNow('', new Date('잘못')), 'rain');
    for (const bad of [{ hour: '12', weather: 'snow' }, { hour: 25 }, { hour: NaN, weather: 3 }, 'rain', 7, null]) {
      globalThis.__when = bad;
      assert.equal(hourOverride(''), null, JSON.stringify(bad)); assert.equal(weatherOverride(''), null, JSON.stringify(bad));
    }
  } finally { delete globalThis.__when; }
  assert.equal(hourOverride(''), null); assert.equal(weatherOverride(''), null);
});
test('시간대 이름: 빛의 시간대와 같고, 주소의 시각을 따른다', () => {
  assert.deepEqual(Object.keys(PHASE_LABELS).sort(), [...PHASE_NAMES].sort());
  for (let h = 0; h < 24; h += 0.25) assert.ok(PHASE_NAMES.includes(daylight(h).name), String(h));
  assert.equal(phaseNow('?hour=22'), 'night'); assert.equal(phaseNow('?hour=12'), 'day'); assert.equal(phaseNow('?hour=6.5'), 'dawn'); assert.equal(phaseNow('?hour=18.4'), 'dusk');
  assert.equal(phaseNow('', new Date('2026-12-23T13:00:00+09:00')), 'day'); assert.equal(phaseNow('', new Date('2026-12-23T23:00:00+09:00')), 'night');
  assert.equal(phaseNow('', new Date('잘못')), 'day', '잘못된 날짜를 받아도 던지지 않는다');
});

const share = (water, id, when, favored = null) => {
  const w = (x) => FISH[x].weight * fishFactor(x, favored, when);
  return w(id) / fishIn(water).reduce((s, x) => s + w(x), 0);
};
test('물고기의 시간대: 적힌 물고기와 시간대가 실제로 있고 배수는 1보다 크다', () => {
  for (const [id, times] of Object.entries(FISH_TIMES)) {
    assert.ok(FISH[id], id);
    for (const [p, k] of Object.entries(times)) { assert.ok(PHASE_NAMES.includes(p), id + p); assert.ok(k > 1 && k <= 3, id + p + k); }
  }
  for (const [id, k] of Object.entries(FISH_RAIN)) { assert.ok(FISH[id], id); assert.ok(k > 1 && k <= 2, id); }
  for (const id of FISH_ORDER) for (const p of [undefined, null, '', 'noon', 'toString', 'constructor', '__proto__']) assert.equal(fishTimeFactor(id, p), 1, id + String(p));
  for (const id of ['toString', 'constructor', '__proto__', 'nothing']) { assert.equal(fishTimeFactor(id, 'night'), 1); assert.equal(fishRainFactor(id, 'rain'), 1); assert.deepEqual(fishBestPhases(id), []); }
  assert.equal(fishRainFactor('catfish', 'clear'), 1); assert.equal(fishRainFactor('catfish', undefined), 1); assert.equal(fishRainFactor('medaka', 'rain'), 1);
});
test('물고기의 시간대: 어느 때 어느 날씨에도 모든 물고기가 5% 이상 나온다', () => {
  for (const water of WATER_ORDER) for (const phase of PHASE_NAMES) for (const weather of WEATHERS) for (const favored of [null, ...fishIn(water)]) {
    let total = 0;
    for (const id of fishIn(water)) { const s = share(water, id, { phase, weather }, favored); total += s; assert.ok(s >= 0.05, `${id} ${phase} ${weather} ${favored} ${s}`); }
    assert.ok(Math.abs(total - 1) < 1e-9);
  }
});
test('물고기의 시간대: 오늘의 물고기·시간대·비가 겹쳐도 "아주 드묾"은 25%, "드묾"은 40%를 넘지 않는다(등급 표시와 어긋나지 않게)', () => {
  // 시간대와 비의 배수는 곱하지 않고 큰 쪽만 쓰고, 오늘 잘 잡히는 물고기의 배수는 그 위에 늘 곱한다
  for (const id of FISH_ORDER) for (const phase of [...PHASE_NAMES, undefined]) for (const weather of [...WEATHERS, undefined]) for (const favored of [null, id]) {
    assert.equal(fishFactor(id, favored, { phase, weather }), (favored === id ? FAVOR : 1) * Math.max(fishTimeFactor(id, phase), fishRainFactor(id, weather)), `${id} ${phase} ${weather}`);
  }
  assert.equal(fishFactor('crucian', null, null), 1); assert.equal(fishFactor('crucian', 'crucian'), FAVOR);
  assert.equal(fishFactor('catfish', 'catfish', { phase: 'night', weather: 'rain' }), FAVOR * FISH_TIMES.catfish.night);
  const limit = [1, 0.4, 0.25];
  for (const water of WATER_ORDER) for (const phase of PHASE_NAMES) for (const weather of WEATHERS) for (const favored of [null, ...fishIn(water)]) {
    for (const id of fishIn(water)) { const s = share(water, id, { phase, weather }, favored); assert.ok(s <= limit[fishTier(id)], `${id} ${phase} ${weather} ${favored} ${s.toFixed(3)}`); }
  }
});
test('물고기의 시간대: 오늘 잘 잡히는 물고기는 어느 때 어느 날씨에도 더 자주 오고, "지금 더 자주"는 여느 때보다 많다는 뜻이다', () => {
  for (const water of WATER_ORDER) for (const phase of PHASE_NAMES) for (const weather of WEATHERS) {
    const when = { phase, weather };
    for (const id of fishIn(water)) assert.ok(share(water, id, when, id) > share(water, id, when) * 1.15, `${id} ${phase} ${weather}`);
    for (const id of fishNow(water, phase, weather)) assert.ok(share(water, id, when) > share(water, id, null), `${id} ${phase} ${weather}`);
    // 배수가 붙지 않은 물고기는 알리지 않는다
    for (const id of fishIn(water)) assert.equal(fishNow(water, phase, weather).includes(id), fishFactor(id, null, when) > 1);
  }
});
test('물고기의 시간대: 밤의 메기와 새벽의 감성돔이 더 자주 오고, 비가 오면 큰 물고기가 더 온다', () => {
  assert.ok(share('pond', 'catfish', { phase: 'night', weather: 'clear' }) > 2 * share('pond', 'catfish', { phase: 'day', weather: 'clear' }));
  assert.ok(share('sea', 'porgy', { phase: 'dawn', weather: 'clear' }) > 1.4 * share('sea', 'porgy', { phase: 'night', weather: 'clear' }));
  assert.ok(share('pond', 'carp', { phase: 'day', weather: 'rain' }) > share('pond', 'carp', { phase: 'day', weather: 'clear' }));
  assert.ok(share('pond', 'medaka', { phase: 'day', weather: 'clear' }) > share('pond', 'medaka', { phase: 'night', weather: 'clear' }));
});
test('물고기의 시간대: 고르기가 몫을 따르고, 때를 주지 않으면 전과 같다', () => {
  for (const water of WATER_ORDER) for (const when of [{ phase: 'night', weather: 'clear' }, { phase: 'dawn', weather: 'rain' }, { phase: 'day', weather: 'clear' }]) {
    const count = Object.fromEntries(fishIn(water).map((id) => [id, 0])), n = 4000;
    for (let i = 0; i < n; i++) count[rollFish(() => (i + 0.5) / n, null, water, when)]++;
    for (const id of fishIn(water)) assert.ok(Math.abs(count[id] / n - share(water, id, when)) < 0.002, `${water} ${id} ${JSON.stringify(when)}`);
  }
  for (let i = 0; i < 200; i++) {
    const r = (i + 0.5) / 200;
    for (const water of WATER_ORDER) {
      assert.equal(rollFish(() => r, null, water, null), rollFish(() => r, null, water));
      assert.equal(rollFish(() => r, 'catfish', water, {}), rollFish(() => r, 'catfish', water));
      assert.equal(rollFish(() => r, null, water, { phase: 'noon', weather: 'snow' }), rollFish(() => r, null, water));
    }
  }
  // 같은 주사위라도 밤에는 메기, 낮에는 잉어가 온다
  assert.equal(rollFish(() => 0.85, null, 'pond', { phase: 'night', weather: 'clear' }), 'catfish');
  assert.equal(rollFish(() => 0.85, null, 'pond', { phase: 'day', weather: 'clear' }), 'carp');
});
test('물고기의 시간대: 드문 정도의 등급은 그대로다', () => {
  assert.deepEqual(FISH_ORDER.map((id) => fishTier(id)), [0, 0, 1, 2, 0, 0, 2]);
});
test('물고기의 시간대: 수첩에 적는 글과 지금 자주 낚이는 물고기', () => {
  assert.deepEqual(Object.fromEntries(FISH_ORDER.map((id) => [id, fishWhen(id)])), {
    medaka: '낮에 더 자주 낚입니다', crucian: '', carp: '새벽과 저녁, 그리고 비나 눈이 올 때 더 자주 낚입니다', catfish: '저녁과 밤, 그리고 비나 눈이 올 때 더 자주 낚입니다',
    goby: '', mackerel: '낮에 더 자주 낚입니다', porgy: '새벽과 저녁, 그리고 비나 눈이 올 때 더 자주 낚입니다' });
  assert.deepEqual(fishNow('pond', 'night', 'clear'), ['catfish']); assert.deepEqual(fishNow('pond', 'night', 'rain'), ['carp', 'catfish']);
  assert.deepEqual(fishNow('sea', 'night', 'clear'), []); assert.deepEqual(fishNow('sea', 'night', 'rain'), ['porgy']);
  assert.deepEqual(fishNow('pond', 'day'), ['medaka']); assert.deepEqual(fishNow('sea', 'dawn'), ['porgy']);
  // 연못에는 어느 시간대에도 더 자주 낚이는 물고기가 있다
  for (const p of PHASE_NAMES) assert.ok(fishNow('pond', p).length > 0, p);
});
