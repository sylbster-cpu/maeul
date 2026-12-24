// 계절의 규칙(src/season.js)과 맞은 계절의 기록(src/season-book.js), 수첩 글(src/footprints.js)의 단위 시험.
// 새 규칙 파일의 시험은 따로 둔 파일에 넣는다(체험판의 옛 src 사본에는 이 파일들이 없어 smoke 가 건너뛴다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SEASONS, SEASON_LABELS, SEASON_DAYS, YEAR_DAYS, kstDay, seasonOfDay, seasonAt, kstDayText, seasonOverride, seasonNow, seasonInfoNow, seasonToRecord, snowing, skyWord,
  seasonColor, seasonTint, seasonGround, dimGround, seasonMark, FEATHER_ON_SNOW, seasonFall, SEASON_KINDS, TINT_MAX, SNOW_BRIGHT,
  SEASON_KEY, SEASON_VERSION, emptySeasonBook, readSeasonBook, validateSeason, inverseSeason, applySeason, serializeSeasonBook, metSeasons,
} from '../src/season.js';
import { createSeasonBook } from '../src/season-book.js';
import { villageNowText, seasonLines, readSeasonRecord } from '../src/footprints.js';
import { bugNowNote } from '../src/village-life-rules.js';

const kst = (text) => new Date(text + '+09:00');
const memory = (init = {}) => { const m = new Map(Object.entries(init)); let writes = 0; return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { writes++; m.set(k, String(v)); }, get writes() { return writes; }, map: m }; };

test('계절: 한국 날짜의 월요일에 바뀌고 한 주가 한 계절, 네 주가 한 해다', () => {
  assert.equal(SEASON_DAYS, 7); assert.equal(YEAR_DAYS, 28);
  assert.deepEqual([...SEASONS], ['spring', 'summer', 'autumn', 'winter']);
  // 이 기능을 넣은 주(2026-12-21 월요일~12-27 일요일)는 겨울이다
  assert.equal(seasonAt(kst('2026-12-20T23:59:59')), 'autumn');
  assert.equal(seasonAt(kst('2026-12-21T00:00:00')), 'winter');
  assert.equal(seasonAt(kst('2026-12-27T23:59:59')), 'winter');
  assert.equal(seasonAt(kst('2026-12-28T00:00:00')), 'spring');
  assert.equal(seasonAt(kst('2027-01-04T00:00:00')), 'summer');
  assert.equal(seasonAt(kst('2027-01-11T00:00:00')), 'autumn');
  assert.equal(seasonAt(kst('2027-01-18T00:00:00')), 'winter');
  // 한국 날짜로 센다: 세계시로는 아직 일요일인 월요일 0시(한국)에 바뀐다
  assert.equal(seasonAt(new Date('2026-12-27T15:00:00Z')), 'spring');
  assert.equal(seasonAt(new Date('2026-12-27T14:59:59Z')), 'winter');
  // 어느 28일을 잡아도 네 계절이 7일씩이고, 며칠째와 남은 날이 맞는다
  for (const start of [0, 20810, -400, 123456]) {
    const count = Object.fromEntries(SEASONS.map((s) => [s, 0]));
    for (let d = start; d < start + YEAR_DAYS; d++) {
      const s = seasonOfDay(d); count[s.id]++;
      assert.ok(s.nth >= 1 && s.nth <= 7 && s.left === 7 - s.nth, `${d}`);
      assert.equal(s.next, SEASONS[(s.index + 1) % 4]);
      assert.equal(seasonOfDay(d + s.left + 1).id, s.next, '남은 날이 지나면 다음 계절이다');
      assert.equal(seasonOfDay(d + YEAR_DAYS).id, s.id, '28일 뒤는 같은 계절이다');
    }
    assert.deepEqual(Object.values(count), [7, 7, 7, 7]);
  }
  assert.equal(kstDay(kst('1970-01-01T00:00:00')), 0);
  assert.equal(kstDayText(new Date('2026-12-27T15:00:00Z')), '2026-12-28');
  assert.throws(() => seasonOfDay(1.5)); assert.throws(() => kstDay(new Date(NaN))); assert.throws(() => kstDay(NaN)); assert.throws(() => kstDay('2026-12-23'));
  // 날짜는 밀리초(수)로 넘겨도 같다(now() 가 수를 돌려주는 곳이 있다)
  const ms = kst('2026-12-23T12:00:00').getTime();
  assert.equal(kstDay(ms), kstDay(new Date(ms))); assert.equal(kstDayText(ms), '2026-12-23'); assert.equal(seasonAt(ms), 'winter');
});

test('계절: 주소의 ?season= 이 먼저이고, 그다음이 자동 시험이 정해 둔 계절, 없으면 날짜다. 잘못된 값은 무시한다', () => {
  const before = globalThis.__when;
  try {
    delete globalThis.__when;
    assert.equal(seasonOverride('?season=autumn'), 'autumn');
    for (const bad of ['', '?season=', '?season=snow', '?season=SPRING', '?season=__proto__', '?hour=3']) assert.equal(seasonOverride(bad), null, bad);
    assert.equal(seasonNow('', kst('2026-12-23T12:00:00')), 'winter');
    assert.equal(seasonNow('?season=spring', kst('2026-12-23T12:00:00')), 'spring');
    assert.equal(seasonNow('', new Date(NaN)), 'summer', '잘못된 날짜에도 던지지 않는다');
    globalThis.__when = { season: 'summer' };
    assert.equal(seasonNow('', kst('2026-12-23T12:00:00')), 'summer');
    assert.equal(seasonNow('?season=winter', kst('2026-12-23T12:00:00')), 'winter', '주소가 먼저다');
    globalThis.__when = { season: 'monsoon' };
    assert.equal(seasonNow('', kst('2026-12-23T12:00:00')), 'winter', '모르는 값은 무시한다');
    delete globalThis.__when;
    assert.deepEqual(seasonInfoNow('', kst('2026-12-23T12:00:00')), { id: 'winter', index: 3, nth: 3, left: 4, next: 'spring' });
    assert.deepEqual(seasonInfoNow('?season=autumn', kst('2026-12-23T12:00:00')), { id: 'autumn', index: 2, nth: null, left: null, next: 'winter' }, '정해 둔 계절은 며칠째인지 모른다');
    assert.equal(seasonInfoNow('', new Date(NaN)).id, 'summer');
    assert.equal(seasonNow('', kst('2026-12-23T12:00:00').getTime()), 'winter', '수로 넘긴 날짜도 읽는다');
    // 기록에 적을 계절: 주소의 ?season= 으로 보는 동안에는 적지 않는다. 자동 시험이 정해 둔 계절과 날짜의 계절은 적는다
    assert.equal(seasonToRecord('', kst('2026-12-23T12:00:00')), 'winter');
    for (const preview of ['?season=autumn', '?season=winter', '?season=snow', '?season=', '?hour=3&season=spring']) assert.equal(seasonToRecord(preview, kst('2026-12-23T12:00:00')), null, preview);
    assert.equal(seasonToRecord('?hour=3&weather=rain', kst('2026-12-29T12:00:00')), 'spring');
    assert.equal(seasonToRecord('', new Date(NaN)), null);
    globalThis.__when = { season: 'autumn' };
    assert.equal(seasonToRecord('', kst('2026-12-23T12:00:00')), 'autumn');
    assert.equal(seasonToRecord('?season=spring', kst('2026-12-23T12:00:00')), null);
    delete globalThis.__when;
  } finally { if (before === undefined) delete globalThis.__when; else globalThis.__when = before; }
});

test('계절의 빛깔: 여름은 바탕색 그대로이고, 다른 계절은 종류마다 달라진다', () => {
  const bases = { leaf: 0x6b9a59, ground: 0x87b66b, bush: 0x4c8a48, grass: 0x6fae55, flower: 0xf7a1c4 };
  assert.deepEqual([...SEASON_KINDS].sort(), Object.keys(bases).sort());
  const lum = (hex) => 0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);
  for (const [kind, base] of Object.entries(bases)) {
    for (let i = 0; i < 5; i++) assert.equal(seasonColor(kind, base, 'summer', i), base, `${kind} 여름`);
    assert.deepEqual(seasonTint(kind, base, 'summer'), [1, 1, 1]);
    for (const season of ['autumn', 'winter']) assert.notEqual(seasonColor(kind, base, season), base, `${kind} ${season}`);
    for (const season of SEASONS) for (let i = -2; i < 6; i++) {
      const c = seasonColor(kind, base, season, i);
      assert.ok(Number.isInteger(c) && c >= 0 && c <= 0xffffff, `${kind} ${season} ${i}`);
      for (const v of seasonTint(kind, base, season, i)) assert.ok(Number.isFinite(v) && v > 0 && v <= TINT_MAX);
    }
  }
  // 겨울의 땅과 잎은 밝고(눈), 가을의 잎은 붉은 쪽이 초록보다 세다
  assert.ok(lum(seasonColor('ground', bases.ground, 'winter')) > 220);
  for (let i = 0; i < 3; i++) {
    assert.ok(lum(seasonColor('leaf', bases.leaf, 'winter', i)) > 190);
    const a = seasonColor('leaf', bases.leaf, 'autumn', i); assert.ok(((a >> 16) & 255) > ((a >> 8) & 255), '단풍');
  }
  // 봄에는 셋에 하나가 꽃나무(붉은 쪽이 초록보다 세다)
  const spring = [0, 1, 2].map((i) => seasonColor('leaf', bases.leaf, 'spring', i));
  assert.equal(spring.filter((c) => ((c >> 16) & 255) > ((c >> 8) & 255)).length, 1);
  // 모르는 종류와 계절은 바탕색 그대로
  assert.equal(seasonColor('roof', 0x123456, 'winter'), 0x123456);
  assert.equal(seasonColor('leaf', 0x123456, 'monsoon'), 0x123456);
  assert.equal(seasonColor('__proto__', 0x123456, 'winter'), 0x123456);
  // 곱할 값은 바탕의 대표색을 계절의 빛깔로 바꾼다(선형 공간)
  const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const to = seasonColor('grass', bases.grass, 'autumn'), tint = seasonTint('grass', bases.grass, 'autumn');
  [16, 8, 0].forEach((shift, n) => assert.ok(Math.abs(lin((bases.grass >> shift) & 255) * tint[n] - lin((to >> shift) & 255)) < 1e-6));
  // 땅: 여름은 바탕색의 선형 값 그대로, 겨울은 더 밝다
  const g = seasonGround(bases.ground, 'summer');
  [16, 8, 0].forEach((shift, n) => assert.ok(Math.abs(g[n] - lin((bases.ground >> shift) & 255)) < 1e-9));
  assert.ok(SNOW_BRIGHT > 1 && seasonGround(bases.ground, 'winter').every((v, n) => v > g[n]));
  // 어두운 테마의 땅(바탕색이 어둡다): 여름은 그대로, 다른 계절은 달라지되 밝은 테마의 여름 땅보다 어둡게 남는다(겨울의 흰 땅이 테마의 어둑함을 지우지 않는다)
  const dark = 0x35604a, lumLin = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], d = seasonGround(dark, 'summer', true);
  assert.equal(dimGround(dark), true); assert.equal(dimGround(0x8fc46f), false);
  // 숲길 바닥처럼 원래 짙은 땅은 어두운 테마로 보지 않고 넘겨받은 대로만 한다: 겨울에는 눈빛으로 밝다
  assert.ok(lumLin(seasonGround(0x5c8250, 'winter')) > 0.8);
  [16, 8, 0].forEach((shift, n) => assert.ok(Math.abs(d[n] - lin((dark >> shift) & 255)) < 1e-9));
  for (const season of ['spring', 'autumn', 'winter']) {
    const c = seasonGround(dark, season, true);
    assert.ok(c.some((v, n) => Math.abs(v - d[n]) > 0.01), `${season}: 여름과 다르다`);
    assert.ok(lumLin(c) < lumLin(g) && c.every((v) => v > 0 && v < 1), `${season}: 어둑함이 남는다 ${lumLin(c)}`);
  }
  assert.ok(lumLin(seasonGround(dark, 'winter', true)) > lumLin(d), '어두운 테마에서도 겨울의 땅이 여름보다는 밝다');
  // 땅 위의 밝은 표시: 눈 위에서는 짙은 빛깔로. 여름과 모르는 종류는 바탕색 그대로
  for (const [kind, base] of [['tap', 0xffffff], ['seed', 0xfff2c4], ['bug', 0xf5da89]]) {
    assert.equal(seasonMark(kind, base, 'summer'), base); assert.equal(seasonMark(kind, base, 'spring'), base);
    assert.ok(lum(seasonMark(kind, base, 'winter')) < 160, `${kind}: 눈 위에서 보이게 짙다`);
  }
  assert.equal(seasonMark('roof', 0x123456, 'winter'), 0x123456); assert.equal(seasonMark('__proto__', 0x123456, 'winter'), 0x123456); assert.equal(seasonMark('tap', 0xffffff, 'monsoon'), 0xffffff);
  assert.ok(lum(FEATHER_ON_SNOW) < 170, '눈 위의 깃털은 눈빛보다 뚜렷이 어둡다');
});

test('떨어지는 것: 봄은 꽃잎, 여름은 잎, 가을은 낙엽이 더 자주, 겨울에는 없다. 겨울의 비는 눈이다', () => {
  assert.equal(seasonFall('winter'), null);
  assert.ok(seasonFall('autumn').wait < seasonFall('spring').wait && seasonFall('spring').wait < seasonFall('summer').wait);
  assert.deepEqual([...seasonFall('summer').tones], [0xb8c95a, 0xd9b450, 0x9fbf5a, 0xe0a24a], '여름은 계절이 생기기 전 그대로');
  assert.equal(seasonFall('summer').wait, 4); assert.equal(seasonFall('summer').spread, 3);
  assert.equal(seasonFall('monsoon'), seasonFall('summer'));
  assert.equal(snowing('winter', 'rain'), true);
  for (const [s, w] of [['winter', 'clear'], ['summer', 'rain'], ['spring', 'rain'], [null, 'rain']]) assert.equal(snowing(s, w), false);
  assert.equal(skyWord('rain', 'winter'), '눈 오는 '); assert.equal(skyWord('rain', 'summer'), '비 오는 '); assert.equal(skyWord('rain'), '비 오는 '); assert.equal(skyWord('clear', 'winter'), '');
});

test('맞은 계절의 기록: 명령을 지나야만 바뀌고, 반대 명령으로 되돌아간다', () => {
  const empty = emptySeasonBook();
  assert.deepEqual(empty, { version: SEASON_VERSION, met: {} });
  const meet = { type: 'meet', season: 'winter', day: '2026-12-23' };
  assert.equal(validateSeason(empty, meet), true);
  const one = applySeason(empty, meet);
  assert.deepEqual(one, { version: 1, met: { winter: '2026-12-23' } });
  assert.deepEqual(empty, { version: 1, met: {} }, '받은 것은 고치지 않는다');
  assert.deepEqual(inverseSeason(empty, meet), { type: 'forget', season: 'winter' });
  assert.deepEqual(applySeason(one, inverseSeason(empty, meet)), empty);
  assert.deepEqual(inverseSeason(one, { type: 'forget', season: 'winter' }), meet);
  // 이미 맞은 계절을 다시 맞을 수 없다(처음 맞은 날이 바뀌지 않는다)
  assert.equal(validateSeason(one, { type: 'meet', season: 'winter', day: '2026-12-24' }), false);
  assert.equal(applySeason(one, { type: 'meet', season: 'winter', day: '2026-12-24' }), null);
  for (const bad of [null, {}, { type: 'meet' }, { type: 'meet', season: 'monsoon', day: '2026-12-23' }, { type: 'meet', season: 'spring', day: '2026-13-01' }, { type: 'meet', season: 'spring', day: '2026-02-30' },
    { type: 'meet', season: 'spring', day: 20261223 }, { type: 'meet', season: '__proto__', day: '2026-12-23' }, { type: 'forget', season: 'spring' }, { type: 'erase', season: 'winter' }]) {
    assert.equal(validateSeason(one, bad), false, JSON.stringify(bad));
    assert.equal(applySeason(one, bad), null); assert.equal(inverseSeason(one, bad), null);
  }
  assert.equal(validateSeason({ version: 2, met: {} }, meet), false);
  for (const met of [[], 'ab', 7, null]) { assert.equal(validateSeason({ version: 1, met }, meet), false, JSON.stringify(met)); assert.equal(applySeason({ version: 1, met }, meet), null); }
  // 맞은 차례로 늘어놓는다
  let s = empty;
  for (const [season, day] of [['winter', '2026-12-23'], ['spring', '2026-12-28'], ['summer', '2027-01-04']]) s = applySeason(s, { type: 'meet', season, day });
  assert.deepEqual(metSeasons(s), ['winter', 'spring', 'summer']);
  assert.deepEqual(metSeasons(null), []);
});

test('맞은 계절의 기록: 저장된 글을 그대로 읽고, 맞지 않는 것과 더 새 판은 읽지 않는다', () => {
  assert.deepEqual(readSeasonBook(null), { ok: true, state: emptySeasonBook() });
  const state = { version: 1, met: { winter: '2026-12-23', spring: '2026-12-28' } };
  assert.deepEqual(readSeasonBook(serializeSeasonBook(state)), { ok: true, state });
  assert.equal(serializeSeasonBook(state), '{"version":1,"met":{"spring":"2026-12-28","winter":"2026-12-23"}}');
  assert.deepEqual(readSeasonBook('{"version":2,"met":{},"more":1}'), { ok: false, newer: true });
  for (const bad of ['', '{', 'null', '[]', '{"version":1}', '{"version":1,"met":{"__proto__":"2026-12-23"}}', '{"version":1,"met":{"constructor":"2026-12-23"}}', '{"version":1,"met":{"winter ":"2026-12-23"}}', '{"version":1,"met":[]}', '{"version":1,"met":{"monsoon":"2026-12-23"}}', '{"version":1,"met":{"winter":"어제"}}', '{"version":1,"met":{"winter":"2026-02-31"}}', '{"version":0,"met":{}}'])
    assert.deepEqual(readSeasonBook(bad), { ok: false, newer: false }, bad);
});

test('맞은 계절의 기록 저장: 처음 맞은 계절만 적고, 읽지 못한 기록 위에는 쓰지 않는다', () => {
  const clock = { t: kst('2026-12-23T12:00:00').getTime() };
  const storage = memory();
  const book = createSeasonBook({ storage, now: () => clock.t, search: () => '' });
  assert.deepEqual(book.meet(), { season: 'winter', first: true });
  assert.equal(storage.map.get(SEASON_KEY), '{"version":1,"met":{"winter":"2026-12-23"}}');
  assert.equal(book.meet(), null, '같은 계절은 다시 적지 않는다'); assert.equal(storage.writes, 1);
  clock.t = kst('2026-12-28T00:00:01').getTime();
  assert.deepEqual(book.meet(), { season: 'spring', first: false });
  assert.deepEqual(book.state.met, { winter: '2026-12-23', spring: '2026-12-28' });
  // 다른 탭이 먼저 적었으면 그것을 읽고 다시 적지 않는다
  const other = createSeasonBook({ storage, now: () => clock.t, search: () => '' });
  assert.equal(other.meet(), null); assert.equal(storage.writes, 2);
  // 확인용 주소(?season=)로 보는 계절은 적지 않는다(한 번 열어 본 것으로 그 계절을 맞은 것이 되면 안 된다)
  assert.equal(createSeasonBook({ storage, now: () => clock.t, search: () => '?season=autumn' }).meet(), null); assert.equal(storage.writes, 2);
  // 시계가 뒤로 가도 이미 맞은 계절의 날은 그대로다
  clock.t = kst('2026-12-22T09:00:00').getTime();
  assert.equal(other.meet(), null); assert.equal(storage.map.get(SEASON_KEY), '{"version":1,"met":{"spring":"2026-12-28","winter":"2026-12-23"}}');
  clock.t = kst('2026-12-28T00:00:01').getTime();
  // 깨진 기록과 더 새 판의 기록은 그대로 둔다
  for (const raw of ['{깨짐', '{"version":2,"met":{"winter":"2026-12-23"},"more":true}']) {
    const kept = memory({ [SEASON_KEY]: raw }), b = createSeasonBook({ storage: kept, now: () => clock.t, search: () => '' });
    assert.equal(b.problem, true); assert.equal(b.meet(), null); assert.equal(kept.writes, 0); assert.equal(kept.map.get(SEASON_KEY), raw);
    assert.deepEqual(readSeasonRecord(kept, b.state), { book: b.state, problem: true });
  }
  // 저장소가 없거나 쓰지 못해도 던지지 않는다
  assert.equal(createSeasonBook({ storage: null }).meet(), null);
  const full = { getItem: () => null, setItem: () => { throw new Error('가득 참'); } }, f = createSeasonBook({ storage: full, now: () => clock.t, search: () => '' });
  assert.equal(f.meet(), null); assert.deepEqual(f.state.met, {}, '쓰지 못하면 들고 있는 것도 바꾸지 않는다');
  const denied = { getItem: () => { throw new Error('거부'); }, setItem: () => { throw new Error('거부'); } };
  assert.equal(createSeasonBook({ storage: denied }).meet(), null);
  assert.deepEqual(readSeasonRecord(denied, null), { book: null, problem: true });
  assert.deepEqual(readSeasonRecord(storage, null).book.met, { winter: '2026-12-23', spring: '2026-12-28' });
  assert.deepEqual(readSeasonRecord(memory(), emptySeasonBook()), { book: emptySeasonBook(), problem: false });
});

test('수첩의 글: 계절과 다음 계절까지 남은 날, 맞은 계절. 겨울의 비는 눈이라고 적는다', () => {
  const book = { version: 1, met: { winter: '2026-12-23', spring: '2026-12-28' } };
  assert.deepEqual(seasonLines({ id: 'winter', index: 3, nth: 3, left: 4, next: 'spring' }, book),
    { now: '계절은 겨울입니다(3일째). 5일 뒤 봄이 됩니다.', met: '이 마을에서 맞은 계절: 겨울(2026.12.23), 봄(2026.12.28)' });
  assert.equal(seasonLines({ id: 'winter', index: 3, nth: 7, left: 0, next: 'spring' }).now, '계절은 겨울입니다(7일째). 내일 봄이 됩니다.');
  assert.deepEqual(seasonLines({ id: 'autumn', index: 2, nth: null, left: null, next: 'winter' }, emptySeasonBook()), { now: '계절은 가을입니다.', met: '' });
  for (const bad of [null, {}, { id: 'monsoon' }]) assert.deepEqual(seasonLines(bad, book), { now: '', met: '' });
  for (const id of SEASONS) { const last = SEASON_LABELS[id].charCodeAt(SEASON_LABELS[id].length - 1); assert.ok((last - 0xac00) % 28 !== 0, `${id}: 받침으로 끝나야 '이'가 맞다`); }
  // 계절을 주지 않으면 예전 글 그대로
  assert.equal(villageNowText('day', 'rain', 1), '지금은 비 오는 낮입니다. 연못가, 쉼터로 가는 숲길에 동물이 나와 있습니다. 길에 물이 고였습니다.');
  assert.equal(villageNowText('day', 'rain', 1, 'summer'), villageNowText('day', 'rain', 1));
  assert.equal(villageNowText('day', 'rain', 1, 'winter'), '지금은 눈 오는 낮입니다. 연못가, 쉼터로 가는 숲길에 동물이 나와 있습니다. 길에 눈 녹은 물이 고였습니다.');
  assert.equal(villageNowText('night', 'clear', 0, 'winter'), villageNowText('night', 'clear', 0));
  assert.ok(villageNowText('day', 'clear', 0.6, 'winter').endsWith('눈이 그친 지 얼마 되지 않아 길에 눈 녹은 물이 남아 있습니다.'));
  assert.ok(villageNowText('day', 'clear', 0.6, 'spring').endsWith('비가 갠 지 얼마 되지 않아 길에 물웅덩이가 남아 있습니다.'));
  assert.equal(villageNowText('day', 'clear', 0.6, 'summer'), villageNowText('day', 'clear', 0.6));
  assert.ok(bugNowNote('night', { entries: {} }, 'rain', 'winter').startsWith('지금은 눈 오는 밤입니다.'));
  // 겨울에는 찾아오는 곤충이 없어 계절을 주지 않은 글과 머리말만 다르다. 여름에는 찾아온 곤충(제비나비)이 한 종 더해진다(test/season-life.test.mjs)
  assert.equal(bugNowNote('night', { entries: {} }, 'rain', 'winter').replace('눈 오는', '비 오는'), bugNowNote('night', { entries: {} }, 'rain'));
  assert.equal(bugNowNote('night', { entries: {} }, 'rain', 'summer'), '지금은 비 오는 밤입니다. 아직 만나지 못한 곤충 4종이 더 자주 보입니다.');
});

test('계절의 규칙 파일은 three.js 와 DOM, 저장소 이름을 직접 부르지 않는다', () => {
  for (const file of ['season.js', 'season-book.js']) {
    const text = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/three\.js'|from 'three'/.test(text), file);
    assert.ok(!/\bdocument\b|\bwindow\b|localStorage/.test(text), file);
    assert.ok(!/Object\.hasOwn\b/.test(text), file);
  }
});
