// 수첩의 발자취 칸(src/footprints.js)의 단위 시험 (2026-12-23).
// 새 파일을 정적으로 불러오므로 체험판 실행기(preview/v6/run-tests.mjs)는 이 파일을 건너뛴다
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { footprints, footprintDay, villageNowText, readFootprintRecords, FOOTPRINT_ORDER, FOOTPRINT_LABELS, WET_SEEN } from '../src/footprints.js';
import { FISH, FISHING_KEY, createFishingState, createFishingSaver } from '../src/fishing.js';
import { GATHER, CRAFT, GATHER_KEY, createGatherState, createGatherSaver } from '../src/gathering.js';
import { CROPS, MAKES, FARM_KEY, createFarmState, createFarmSaver } from '../src/farming.js';
import { INSECTS, BOOK_KEY, emptyBook, BUG_PHASES, frogCount, squirrelCount, rabbitCount, snailCount } from '../src/village-life-rules.js';
import { CARE_KEY, createCareState, createCareSaver } from '../src/care.js';
import { ISLE_KEY, createIsleState, createIsleSaver } from '../src/isle.js';
import { WOOD_KEY, createWoodState, serializeWood } from '../src/wood.js';
import { HUNT_KEY, createHuntState, serializeHunt } from '../src/hunt.js';
import { FEST_KEY, createFestState, serializeFest } from '../src/festival.js';
import { MUSIC_KEY, createMusicState } from '../src/music-state.js';

const entry = (count, first) => ({ best: 5, first, count });
const fishIds = Object.keys(FISH), gatherIds = Object.keys(GATHER), cropIds = Object.keys(CROPS);
const sample = () => ({
  fish: { version: 2, log: { [fishIds[0]]: entry(4, '2026-11-25'), [fishIds[1]]: entry(1, '2026-12-02') } },
  gather: { ...createGatherState(), log: { [gatherIds[0]]: entry(7, '2026-11-22'), [gatherIds[1]]: entry(2, '2026-11-30'), [gatherIds[2]]: entry(1, '2026-12-01') }, made: { [Object.keys(CRAFT)[0]]: 1 } },
  insects: { version: 1, entries: { [INSECTS[0].id]: { count: 3, best: 3, first: '2026-12-13' } } },
  farm: { ...createFarmState(), crops: { [cropIds[0]]: { count: 6, first: '2026-12-16' } }, made: { [Object.keys(MAKES)[0]]: 2, [Object.keys(MAKES)[3]]: 1 } },
  music: { version: 1, songs: { '0123456789abcdef': { title: '첫 곡', notes: [[0, 1]], createdAt: Date.UTC(2026, 11, 20, 3) }, 'fedcba9876543210': { title: '둘째 곡', notes: [[0, 2]], createdAt: Date.UTC(2026, 11, 21, 3) } } },
});
const row = (p, id) => p.rows.find((r) => r.id === id);

test('발자취: 기록마다 만난 종 수와 모은 수를 세고, 가장 이른 날을 찾는다', () => {
  const p = footprints(sample());
  assert.deepEqual(p.rows.map((r) => r.id), FOOTPRINT_ORDER);
  assert.deepEqual(p.rows.map((r) => r.label), FOOTPRINT_ORDER.map((id) => FOOTPRINT_LABELS[id]));
  assert.deepEqual([row(p, 'gather').kinds, row(p, 'gather').count, row(p, 'gather').text], [3, 10, '3종 · 모두 10개 주움']);
  assert.deepEqual([row(p, 'fish').kinds, row(p, 'fish').count, row(p, 'fish').text], [2, 5, '2종 · 모두 5마리 낚음']);
  assert.deepEqual([row(p, 'insect').kinds, row(p, 'insect').count, row(p, 'insect').text], [1, 3, '1종 · 모두 3마리 만남']);
  assert.deepEqual([row(p, 'farm').kinds, row(p, 'farm').count, row(p, 'farm').text], [1, 6, '1종 · 모두 6개 거둠']);
  // 만들기는 주운 것으로 만든 것(채집 기록)과 거둔 것으로 만든 것(농사 기록)을 더한다
  assert.deepEqual([row(p, 'make').kinds, row(p, 'make').count, row(p, 'make').text], [3, 4, '3가지 · 모두 4개 만듦']);
  assert.deepEqual([row(p, 'music').kinds, row(p, 'music').text], [2, '2곡 남김']);
  assert.equal(p.first, '2026-11-22'); assert.equal(p.any, true);
  assert.equal(footprintDay(p.first), '2026.11.22'); assert.equal(footprintDay(null), ''); assert.equal(footprintDay('어제'), '');
  // 곡을 지은 날도 본다(한국 날짜). 곡만 있어도 처음 남긴 날이 있고, 곡이 가장 먼저면 그날이다
  const song = (at) => ({ title: '곡', notes: [[0, 1]], createdAt: at });
  assert.equal(footprints({ music: { version: 1, songs: { a: song(Date.UTC(2026, 10, 30, 16)) } } }).first, '2026-12-01', '한국 시각으로 다음 날');
  assert.equal(footprints({ ...sample(), music: { version: 1, songs: { a: song(Date.UTC(2026, 10, 1, 3)), b: song(Date.UTC(2026, 11, 1, 3)) } } }).first, '2026-11-01');
  for (const at of [0, 1, -5, NaN, Infinity, 9e15, '2026', null]) assert.equal(footprints({ music: { version: 1, songs: { a: song(at) } } }).first, null, String(at));
});
test('발자취: 종류가 모두 몇 가지인지 드러내지 않는다(2026-11-26 사용자 결정)', () => {
  const p = footprints(sample());
  const totals = [fishIds.length, gatherIds.length, INSECTS.length, cropIds.length, Object.keys(CRAFT).length + Object.keys(MAKES).length];
  for (const r of p.rows) {
    assert.ok(!/\//.test(r.text) && !/가운데|중에|남은/.test(r.text), r.text);
    assert.deepEqual(Object.keys(r).sort(), ['count', 'id', 'kinds', 'label', 'text'], '전체 수를 담은 칸이 없다');
  }
  // 모두 모았을 때도 "모두 모았다"고 알리지 않는다(같은 글 꼴)
  const all = footprints({ fish: { version: 2, log: Object.fromEntries(fishIds.map((id) => [id, entry(1, '2026-12-01')])) } });
  assert.equal(row(all, 'fish').text, `${totals[0]}종 · 모두 ${totals[0]}마리 낚음`);
});
test('발자취: 빈 기록, 없는 기록, 깨진 기록은 빈 것으로 본다. 모르는 이름은 세지 않는다', () => {
  const empty = footprints({ fish: createFishingState(), gather: createGatherState(), insects: emptyBook(), farm: createFarmState(), music: createMusicState() });
  assert.equal(empty.any, false); assert.equal(empty.first, null); assert.ok(empty.rows.every((r) => r.kinds === 0 && r.count === 0 && r.text === ''));
  for (const bad of [undefined, null, {}, [], 'x', 3, { fish: null, gather: 5, insects: [], farm: 'a', music: { songs: [] } }, { fish: { log: [] }, gather: { log: 'x', made: [] }, farm: { crops: null, made: 3 } }]) {
    const p = footprints(bad); assert.equal(p.any, false, JSON.stringify(bad)); assert.equal(p.rows.length, 12);
  }
  const odd = footprints({
    fish: { log: { toString: entry(9, '2026-01-01'), dragon: entry(9, '2026-01-01'), [fishIds[0]]: entry(2, '2026-12-05'), [fishIds[1]]: { count: 0, first: '2026-01-01' }, [fishIds[2]]: { count: 1.5 }, [fishIds[3]]: null } },
    gather: { log: { [gatherIds[0]]: { count: 1, first: '12월 1일' } }, made: { constructor: 3, [Object.keys(CRAFT)[0]]: -1 } },
    farm: { crops: { __proto__: null, [cropIds[0]]: { count: 2, first: '2026-12-20' } }, made: { [Object.keys(MAKES)[0]]: '3' } },
  });
  assert.deepEqual([row(odd, 'fish').kinds, row(odd, 'fish').count], [1, 2]);
  assert.deepEqual([row(odd, 'gather').kinds, row(odd, 'gather').count], [1, 1]);
  assert.equal(row(odd, 'make').kinds, 0); assert.equal(row(odd, 'farm').count, 2);
  assert.equal(odd.first, '2026-12-05', '날짜 꼴이 아닌 것은 건너뛴다');
  // 받은 기록을 바꾸지 않는다
  const s = sample(), before = JSON.stringify(s); footprints(s); assert.equal(JSON.stringify(s), before);
});
test('지금 마을의 모습: 동물이 나와 있는 곳만 알리고 이름은 밝히지 않는다. 규칙의 수와 맞는다', () => {
  for (const phase of BUG_PHASES) for (const weather of ['clear', 'rain']) {
    const text = villageNowText(phase, weather, weather === 'rain' ? 1 : 0);
    assert.ok(text.startsWith('지금은 '), text);
    assert.equal(text.includes('비 오는'), weather === 'rain', text);
    assert.equal(text.includes('연못가'), frogCount(phase, weather) > 0, `${phase}/${weather} 연못가`);
    assert.equal(/[ ,]숲에|숲,/.test(text), squirrelCount(phase, weather) > 0, `${phase}/${weather} 숲: ${text}`);
    assert.equal(text.includes('숲길'), rabbitCount(phase, weather) + snailCount(phase, weather) > 0, `${phase}/${weather} 숲길`);
    assert.ok(!/개구리|다람쥐|토끼|달팽이/.test(text), '동물 이름을 밝히지 않는다');
    assert.ok(!/undefined|NaN|null/.test(text));
  }
  assert.equal(villageNowText('day', 'clear', 0), '지금은 낮입니다. 숲, 쉼터로 가는 숲길에 동물이 나와 있습니다.');
  assert.equal(villageNowText('day', 'rain', 1), '지금은 비 오는 낮입니다. 연못가, 쉼터로 가는 숲길에 동물이 나와 있습니다. 길에 물이 고였습니다.');
  assert.equal(villageNowText('night', 'clear', 0), '지금은 밤입니다. 연못가에 동물이 나와 있습니다.');
  // 비 갠 뒤: 젖은 땅이 남아 있으면 그렇다고 적는다. 비가 오는 동안에는 그 말을 하지 않는다
  assert.ok(villageNowText('day', 'clear', 0.4).endsWith('비가 갠 지 얼마 되지 않아 길에 물웅덩이가 남아 있습니다.'));
  assert.ok(villageNowText('day', 'clear', WET_SEEN).includes('물웅덩이'));
  assert.ok(!villageNowText('day', 'rain', 1).includes('비가 갠'));
  // 거의 마른 웅덩이는 화면에서 흐려 잘 보이지 않으므로 말하지 않는다
  for (const wet of [0, WET_SEEN - 0.01, -1, NaN, undefined, null, 'x']) assert.ok(!villageNowText('day', 'clear', wet).includes('물웅덩이'), String(wet));
  for (const bad of [undefined, null, '', 'noon', 'toString']) assert.equal(villageNowText(bad, 'clear', 0), '');
});

// ---- 저장된 기록 읽기 ----
function memory(init = {}) {
  const m = new Map(Object.entries(init)), calls = { get: 0, set: 0, remove: 0 };
  return { calls, map: m, getItem(k) { calls.get++; return m.has(k) ? m.get(k) : null; }, setItem(k, v) { calls.set++; m.set(k, String(v)); }, removeItem(k) { calls.remove++; m.delete(k); } };
}
// 게임의 저장기가 쓰는 원문 그대로
function rawOf(makeSaver, key, state) { const s = memory(); assert.equal(makeSaver(s).save(state), true); return s.map.get(key); }
const stored = () => {
  const s = sample();
  return {
    [FISHING_KEY]: rawOf(createFishingSaver, FISHING_KEY, { version: 2, log: { [fishIds[0]]: { best: (FISH[fishIds[0]].min + FISH[fishIds[0]].max) / 2, first: '2026-11-25', count: 4 } } }),
    [GATHER_KEY]: rawOf(createGatherSaver, GATHER_KEY, { ...createGatherState(), log: { [gatherIds[0]]: { best: (GATHER[gatherIds[0]].min + GATHER[gatherIds[0]].max) / 2, first: '2026-11-22', count: 7 } } }),
    [BOOK_KEY]: JSON.stringify({ version: 1, entries: { [INSECTS[0].id]: { count: 3, best: INSECTS[0].size, first: '2026-12-13' } } }),
    [FARM_KEY]: rawOf(createFarmSaver, FARM_KEY, { ...createFarmState(), crops: { [cropIds[0]]: { count: 6, first: '2026-12-16' } } }),
    [MUSIC_KEY]: JSON.stringify(s.music),
    [ISLE_KEY]: rawOf(createIsleSaver, ISLE_KEY, { ...createIsleState(), found: { shell: { count: 2, first: '2026-12-24' } } }),
    [WOOD_KEY]: serializeWood({ ...createWoodState(), met: { hare: { gone: 2, friend: 1, first: '2026-12-24' } }, found: { shard: 2, thread: 1 } }),
    [HUNT_KEY]: serializeHunt({ ...createHuntState(), day: '2026-12-26', taken: [0], caught: { hare: { n: 2, first: '2026-12-26' } }, seen: { hare: { graze: '2026-12-26' } }, found: { game: 2, fur: 2 } }),
    [CARE_KEY]: rawOf(createCareSaver, CARE_KEY, { ...createCareState(), got: { apple: { count: 4, first: '2026-12-24' } } }),
    [FEST_KEY]: serializeFest({ ...createFestState(), held: { 2973: { day: '2026-12-24', season: 'winter', songs: [{ title: '한 음', notes: [[0, 1]] }], lamps: 3 } } }),
  };
};
test('저장된 기록 읽기: 열 기록을 읽고, 저장소에는 읽기만 한다', () => {
  const storage = memory(stored()), before = JSON.stringify([...storage.map]);
  const { records, problems } = readFootprintRecords(storage, {});
  assert.deepEqual(problems, []);
  const p = footprints(records);
  assert.deepEqual(p.rows.map((r) => [r.id, r.kinds, r.count]), [['gather', 1, 7], ['fish', 1, 4], ['insect', 1, 3], ['farm', 1, 6], ['care', 1, 4], ['isle', 1, 2], ['wood', 1, 3], ['hunt', 1, 3], ['make', 0, 0], ['market', 0, 0], ['music', 2, 2], ['fest', 1, 1]]);
  assert.equal(p.first, '2026-11-22');
  assert.deepEqual([storage.calls.set, storage.calls.remove], [0, 0], '쓰지 않는다'); assert.equal(storage.calls.get, 10); assert.equal(JSON.stringify([...storage.map]), before);
  // 저장된 것이 들고 있는 것보다 먼저다(다른 탭에서 남긴 것이 보인다)
  const held = { fish: createFishingState(), gather: createGatherState(), insects: emptyBook(), farm: createFarmState() };
  assert.equal(row(footprints(readFootprintRecords(memory(stored()), held).records), 'insect').count, 3);
});
test('저장된 기록 읽기: 저장소가 없거나 저장된 것이 없으면 들고 있는 기록을 쓴다(문제로 알리지 않는다)', () => {
  const s = sample(), held = { fish: s.fish, gather: s.gather, insects: s.insects, farm: s.farm };
  for (const storage of [null, undefined, memory()]) {
    const { records, problems } = readFootprintRecords(storage, held);
    assert.deepEqual(problems, []); assert.equal(records.fish, s.fish); assert.equal(records.insects, s.insects); assert.equal(records.music, null);
    assert.equal(row(footprints(records), 'gather').count, 10);
  }
  for (const bad of [undefined, null, 'x', [], { fish: undefined }]) { const r = readFootprintRecords(null, bad); assert.deepEqual(r.problems, []); assert.equal(footprints(r.records).any, false); }
  // 구경하는 동안에는 들고 있는 곤충 기록이 없다: 저장된 것을 읽는다
  const guest = readFootprintRecords(memory(stored()), { fish: s.fish, gather: s.gather, insects: undefined, farm: s.farm });
  assert.deepEqual(guest.problems, []); assert.equal(row(footprints(guest.records), 'insect').count, 3);
});
test('저장된 기록 읽기: 읽지 못한 기록은 이름을 알리고 들고 있는 기록을 쓴다. 원문은 그대로다', () => {
  const s = sample(), held = { fish: s.fish, gather: s.gather, insects: s.insects, farm: s.farm };
  const cases = [
    [BOOK_KEY, JSON.stringify({ version: 9, entries: {} }), '곤충'], [BOOK_KEY, '{깨진 기록', '곤충'], [BOOK_KEY, JSON.stringify({ version: 1, entries: { dragon: { count: 1, best: 1, first: '2026-12-01' } } }), '곤충'],
    [MUSIC_KEY, '{깨진 곡', '음악'], [MUSIC_KEY, JSON.stringify({ version: 2, songs: {} }), '음악'], [MUSIC_KEY, 'null', '음악'],
    [FISHING_KEY, '{', '낚시'], [FISHING_KEY, JSON.stringify({ format: 'fishing-log', version: 99, log: {} }), '낚시'],
    [GATHER_KEY, '[]', '채집'], [FARM_KEY, JSON.stringify({ format: 'farm-log', version: 99 }), '농사'],
  ];
  for (const [key, raw, name] of cases) {
    const storage = memory({ ...stored(), [key]: raw }), before = JSON.stringify([...storage.map]);
    const { records, problems } = readFootprintRecords(storage, held);
    assert.deepEqual(problems, [name], `${key}: ${raw.slice(0, 20)}`);
    assert.equal(JSON.stringify([...storage.map]), before, '원문과 다른 열쇠를 건드리지 않는다(깨진 사본도 만들지 않는다)'); assert.equal(storage.calls.set, 0);
    // 읽지 못한 것은 들고 있는 기록(음악은 없음), 나머지는 저장된 기록
    const p = footprints(records);
    if (name === '곤충') assert.equal(records.insects, s.insects); else assert.equal(row(p, 'insect').count, 3);
    if (name === '음악') assert.equal(row(p, 'music').kinds, 0); else assert.equal(row(p, 'music').kinds, 2);
    if (name === '낚시') assert.equal(records.fish, s.fish); else assert.equal(row(p, 'fish').count, 4);
  }
  // 여러 개를 읽지 못하면 모두 알린다. 읽기를 거부하는 저장소에서도 던지지 않는다
  const many = readFootprintRecords(memory({ ...stored(), [BOOK_KEY]: '{', [MUSIC_KEY]: '{' }), held);
  assert.deepEqual(many.problems, ['곤충', '음악']);
  const denied = readFootprintRecords({ getItem() { throw new Error('거부'); } }, held);
  assert.deepEqual(denied.problems, ['낚시', '채집', '곤충', '농사', '농원', '섬', '그늘숲', '깊은 숲', '음악', '잔치']); assert.equal(denied.records.fish, s.fish); assert.equal(row(footprints(denied.records), 'gather').count, 10);
});
test('발자취의 규칙 파일은 three.js 와 화면(DOM)을 부르지 않는다', () => {
  const src = readFileSync(new URL('../src/footprints.js', import.meta.url), 'utf8');
  assert.ok(!/from '\.\/three\.js'|document\.|window\.|localStorage|Object\.hasOwn\(/.test(src));
  assert.ok(!/setItem|removeItem/.test(src), '저장소에 쓰지 않는다');
});
test('발자취: 농원에서 거둔 것, 만든 것, 판 것도 센다', () => {
  const care = { ...createCareState(), got: { apple: { count: 9, first: '2026-11-01' }, honey: { count: 2, first: '2026-12-24' } }, made: { apple_basket: 2 }, sold: { apple: 3 }, earned: 9 };
  const before = footprints(sample()), p = footprints({ ...sample(), care });
  assert.deepEqual([row(p, 'care').kinds, row(p, 'care').count], [2, 11]); assert.equal(p.first, '2026-11-01');
  assert.deepEqual([row(p, 'make').kinds - row(before, 'make').kinds, row(p, 'make').count - row(before, 'make').count], [1, 2]);
  assert.equal(row(p, 'market').count - row(before, 'market').count, 3);
});
