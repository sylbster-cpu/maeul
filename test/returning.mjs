// 옛 판의 기록을 가진 사람이 돌아왔을 때(2026-12-23, 22단계 "새 게임과 기존 저장 모두에서 주요 흐름"의 준비).
//   TOUCH=1 node tools/shot.mjs / shots/returning 390 844 test/returning.mjs
// 판마다의 변환은 단위 시험이 따로 본다. 여기서는 여섯 기록(집, 낚시, 채집, 농사, 곤충, 음악)을 가장 옛 판의 꼴로 한꺼번에 심고
// 실제 쪽을 열어, 게임이 그대로 읽는지, 손상본을 남기지 않는지, 고쳐 쓴 뒤와 다시 연 뒤에도 옛 것이 남는지를 본다.
// 읽을 수 없는 판(벽을 직접 긋던 1판의 집)은 원문이 옆에 남는지 본다. 실제 휴대폰에 남아 있는 저장으로 한 확인이 아니다
import { createState, createStore } from '../src/state.js';
import { sampleCommands } from '../src/sample.js';
import { SAVE_KEY, SAVE_VERSION, serialize, parse } from '../src/save.js';
import { FISH, FISHING_KEY, FISHING_VERSION, parseFishing } from '../src/fishing.js';
import { GATHER, GATHER_KEY, GATHER_VERSION, parseGather } from '../src/gathering.js';
import { CROPS, PLOTS, FARM_KEY, FARM_VERSION, parseFarm } from '../src/farming.js';
import { SEASON_KEY, readSeasonBook } from '../src/season.js';
import { NEIGHBOR_KEY, readNeighbors } from '../src/neighbors.js';
import { CARE_KEY, createCareState, serializeCare } from '../src/care.js';
import { FEST_KEY } from '../src/festival.js';
import { YEAR_KEY } from '../src/year.js';
import { ISLE_KEY, createIsleState, serializeIsle } from '../src/isle.js';
import { WOOD_KEY, createWoodState, serializeWood } from '../src/wood.js';
import { HUNT_KEY } from '../src/hunt.js';
import { GATHER_SPOTS } from '../src/forest.js';
import { footprints } from '../src/footprints.js';

const BOOK_KEY = 'maeul:insects', MUSIC_KEY = 'maeul:music';
// 맞은 계절의 기록(2026-12-23에 생김, 1판). 자동 시험은 여름으로 열리므로 여름을 이미 맞은 기록을 심으면 원문이 그대로 남는다
const SEASONS_OLD = JSON.stringify({ version: 1, met: { summer: '2026-12-05', winter: '2026-12-21' } });
// 이야기한 기록(2026-12-24에 생김, 1판). 말을 걸지 않으면 원문이 그대로 남는다
const NEIGHBORS_OLD = JSON.stringify({ version: 1, met: { dani: { first: '2026-12-10', last: '2026-12-15', days: 3 } } });
// 농원 기록(2026-12-24에 생김, 1판). 돌보지 않으면 원문이 그대로 남는다
// 1판의 원문(2026-12-24 농원이 처음 나왔을 때의 형식. 주고받은 것이 없다)
const CARE_OLD = (({ traded, ...old }) => JSON.stringify({ ...old, version: 1 }))(JSON.parse(serializeCare({ ...createCareState(), got: { apple: { count: 6, first: '2026-12-24' } } })));
// 섬 기록(2026-12-24에 생김, 1판). 배를 타지 않으면 원문이 그대로 남는다
const ISLE_OLD = (({ gifts, sold, earned, ...old }) => JSON.stringify({ ...old, version: 1 }))(JSON.parse(serializeIsle({ ...createIsleState(), found: { shell: { count: 3, first: '2026-12-24' } } })));
// 그늘숲 기록(2026-12-24에 생김, 1판). 숲에 들어가지 않으면 원문이 그대로 남는다
const WOOD_OLD = (({ gifts, sold, earned, ...old }) => JSON.stringify({ ...old, version: 1 }))(JSON.parse(serializeWood({ ...createWoodState(), day: '2026-12-24', taken: ['0:0'], met: { hare: { gone: 2, friend: 1, first: '2026-12-24' } }, found: { shard: 2, thread: 1 } })));
// 사냥 기록(2026-12-26에 생김, 1판). 깊은 숲에 들어가지 않으면 원문이 그대로 남는다
const HUNT_OLD = JSON.stringify({ format: 'hunt-log', version: 1, day: '2026-12-26', taken: [0], caught: { hare: { n: 2, first: '2026-12-26' } }, seen: { deer: { drink: '2026-12-26' } }, found: { game: 2, fur: 2 }, gifts: {}, sold: {}, earned: 0 });
const mid = (o) => +((o.min + o.max) / 2).toFixed(1);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = (map) => Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)));

// ---- 심을 옛 기록. 지금 규칙이 하나도 버리지 않고 읽는 것만 쓴다(아래 fixtures 에서 확인한다) ----
function houseV2() {
  const store = createStore(createState(), 'p1');
  store.dispatch({ type: 'setLevel', level: 2 });
  for (const cmd of sampleCommands(store)) store.dispatch(cmd);
  const data = JSON.parse(serialize(store.state));
  data.version = 2; // 2판에는 물건의 모양(look)이 없었다. 견본 집에는 화환이 없어 꼴이 같다
  return JSON.stringify(data);
}
const pond = Object.keys(FISH).filter((id) => FISH[id].water === 'pond'); // 1판에는 연못 물고기만 있었다
const gatherIds = Object.keys(GATHER), cropIds = Object.keys(CROPS);
const FISH_LOG = { [pond[0]]: { best: mid(FISH[pond[0]]), first: '2026-11-22', count: 5 }, [pond[1]]: { best: mid(FISH[pond[1]]), first: '2026-11-23', count: 2 } };
const GATHER_LOG = { [gatherIds[0]]: { best: mid(GATHER[gatherIds[0]]), first: '2026-11-24', count: 6 }, [gatherIds[1]]: { best: mid(GATHER[gatherIds[1]]), first: '2026-11-25', count: 1 } };
const FARM_OLD = {
  seeds: { [cropIds[0]]: 2 }, crops: { [cropIds[0]]: { count: 3, first: '2026-12-16' } },
  plots: PLOTS.map((_, i) => (i === 1 ? { crop: cropIds[0], at: Date.parse('2026-12-16T03:00:00Z') } : null)),
};
const BOOK = { version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, stag: { count: 2, best: 5.6, first: '2026-12-11' } } };
const MUSIC = { version: 1, songs: { '0123456789abcdef': { title: '첫 곡', notes: [[0, 1], [400, 3]], createdAt: Date.parse('2026-12-10T03:00:00Z') } } };
const FEST_OLD = JSON.stringify({ format: 'festival-log', version: 1, held: { 2972: { day: '2026-12-15', season: 'autumn', songs: [{ title: '첫 곡', notes: [[0, 1], [400, 3]] }], lamps: 5 } } });
const YEAR_OLD = JSON.stringify({ format: 'year-log', version: 1, first: '2026-11-18', seen: { 1: '2026-12-20' } });
const OLD = {
  [SAVE_KEY]: houseV2(),
  [FISHING_KEY]: JSON.stringify({ format: 'fishing-log', version: 1, log: FISH_LOG }),
  [GATHER_KEY]: JSON.stringify({ format: 'gather-log', version: 1, log: GATHER_LOG }), // 1판에는 그날 주운 자리도, 만들기도 없었다
  [FARM_KEY]: JSON.stringify({ format: 'farm-log', version: 1, ...FARM_OLD, day: null, picked: [] }), // 1판에는 만든 것, 나눈 것, 받은 씨앗이 없었다
  [BOOK_KEY]: JSON.stringify(BOOK),
  [MUSIC_KEY]: JSON.stringify(MUSIC),
  [SEASON_KEY]: SEASONS_OLD,
  [NEIGHBOR_KEY]: NEIGHBORS_OLD,
  [CARE_KEY]: CARE_OLD,
  [ISLE_KEY]: ISLE_OLD,
  [WOOD_KEY]: WOOD_OLD, [HUNT_KEY]: HUNT_OLD,
  [FEST_KEY]: FEST_OLD,
  [YEAR_KEY]: YEAR_OLD,
};
const HOUSE_V1 = JSON.stringify({ format: 'house-lab', version: 1, state: { walls: [[0, 0, 4, 0]], floors: [[0, 0]] } });

// 원문을 지금 규칙으로 읽어 견줄 것만 뽑는다(쪽 밖에서 읽으므로 게임의 상태와 따로 확인된다)
function readAll(raw) {
  const house = raw[SAVE_KEY] == null ? null : parse(raw[SAVE_KEY]), fish = raw[FISHING_KEY] == null ? null : parseFishing(raw[FISHING_KEY]);
  const gather = raw[GATHER_KEY] == null ? null : parseGather(raw[GATHER_KEY]), farm = raw[FARM_KEY] == null ? null : parseFarm(raw[FARM_KEY]);
  const version = (key) => { try { return JSON.parse(raw[key]).version; } catch { return null; } };
  return {
    ok: !!(house?.ok && fish?.ok && gather?.ok && farm?.ok), dropped: (house?.dropped || 0) + (fish?.dropped || 0) + (gather?.dropped || 0) + (farm?.dropped || 0),
    versions: { house: version(SAVE_KEY), fish: version(FISHING_KEY), gather: version(GATHER_KEY), farm: version(FARM_KEY) },
    house: house?.ok ? houseShape(house.state) : null, fish: fish?.ok ? sorted(fish.state.log) : null, gather: gather?.ok ? sorted(gather.state.log) : null,
    farm: farm?.ok ? { seeds: farm.state.seeds, crops: farm.state.crops, plots: farm.state.plots } : null,
  };
}
// 집에서 견줄 것: 단계와 겉모습, 방의 바닥·벽, 물건의 종류와 자리(id 는 다시 매겨질 수 있어 보지 않는다)
function houseShape(state) {
  const things = [];
  for (const space of ['yard', 'main']) for (const o of Object.values(state.spaces?.[space]?.objects || {})) things.push([space, o.part, o.x ?? null, o.y ?? null, o.rot ?? null, o.wall ?? null, o.i ?? null].join(':'));
  return { house: { ...state.house }, floor: state.spaces?.main?.floor, wall: state.spaces?.main?.wall, things: things.sort() };
}
const WANT = readAll(OLD);
if (!WANT.ok || WANT.dropped !== 0 || !same(WANT.fish, sorted(FISH_LOG)) || !same(WANT.gather, sorted(GATHER_LOG)) || !same(WANT.farm, FARM_OLD) || WANT.house.things.length < 10 || WANT.house.house.level !== 2) {
  throw new Error(`심을 옛 기록이 지금 규칙으로 온전히 읽히지 않습니다: ${JSON.stringify({ ok: WANT.ok, dropped: WANT.dropped })}`);
}
if (parse(HOUSE_V1).ok) throw new Error('1판의 집이 읽힙니다(읽을 수 없는 판이어야 합니다)');

export default async function returning(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const reload = async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await frames(6); };
  const raws = () => g(() => Object.fromEntries(Object.keys(window.localStorage).sort().map((k) => [k, window.localStorage.getItem(k)])));
  const put = (pairs) => g((list) => { window.localStorage.clear(); for (const [k, v] of list) window.localStorage.setItem(k, v); }, Object.entries(pairs));
  // 게임이 들고 있는 상태에서 같은 것을 뽑는다
  const held = () => g(() => {
    const G = window.__game, things = [];
    for (const space of ['yard', 'main']) for (const o of Object.values(G.store.state.spaces[space].objects)) things.push([space, o.part, o.x ?? null, o.y ?? null, o.rot ?? null, o.wall ?? null, o.i ?? null].join(':'));
    const s = G.farm.store.state;
    return {
      house: { house: { ...G.store.state.house }, floor: G.store.state.spaces.main.floor, wall: G.store.state.spaces.main.wall, things: things.sort() },
      fish: G.fishing.store.state.log, gather: G.gathering.store.state.log, farm: { seeds: s.seeds, crops: s.crops, plots: s.plots }, book: G.life.book,
    };
  });
  const spare = (raw) => Object.keys(raw).filter((k) => /:(broken|newer|dropped)/.test(k)); // 읽지 못했거나 빼고 읽었을 때 옆에 남기는 사본
  const prints = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    await page.locator('#log-tab-prints').tap(); await frames(3);
    const got = await g(() => ({ rows: Object.fromEntries([...document.querySelectorAll('#prints-list li')].map((li) => [li.dataset.kind, li.querySelector('span').textContent])),
      met: document.getElementById('prints-met')?.textContent || '', summary: document.getElementById('prints-summary')?.textContent || '', problem: document.getElementById('prints-problem')?.textContent || '' }));
    await page.locator('#fish-close').tap(); await frames(3);
    return got;
  };

  // 1. 가장 옛 판의 기록 여섯을 한꺼번에 심고 쪽을 다시 연다
  await put(OLD); await reload();
  const first = await held(), raw1 = await raws(), read1 = readAll(raw1);
  say('옛 판의 기록으로 열어도 쪽이 뜬다(오류 없음)', errors.length === 0, errors.slice(0, 3));
  say('집을 그대로 읽는다(2단계, 겉모습, 물건의 종류와 자리)', same(first.house, WANT.house), { 물건: first.house.things.length, 단계: first.house.house.level });
  say('낚시 기록(1판)을 그대로 읽는다', same(sorted(first.fish), WANT.fish), first.fish);
  say('채집 기록(1판)을 그대로 읽는다', same(sorted(first.gather), WANT.gather), first.gather);
  say('농사 기록(1판)을 그대로 읽는다(씨앗, 거둔 것, 심어 둔 칸)', same(first.farm, WANT.farm), first.farm);
  say('곤충 기록을 그대로 읽는다', same(first.book?.entries, BOOK.entries), first.book);
  say('읽지 못했다는 사본을 남기지 않는다', spare(raw1).length === 0, spare(raw1));
  say('저장소의 원문이 여전히 온전히 읽힌다(버린 것 없음)', read1.ok && read1.dropped === 0 && same(read1.house, WANT.house) && same(read1.fish, WANT.fish) && same(read1.gather, WANT.gather) && same(read1.farm, WANT.farm), read1.versions);
  say('곤충과 음악의 원문은 그대로다', raw1[BOOK_KEY] === OLD[BOOK_KEY] && raw1[MUSIC_KEY] === OLD[MUSIC_KEY]);
  say('맞은 계절의 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[SEASON_KEY] === SEASONS_OLD && readSeasonBook(raw1[SEASON_KEY]).ok, raw1[SEASON_KEY]);
  say('농원 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[CARE_KEY] === CARE_OLD && await g(() => window.__game.care.store.state.got.apple.count === 6), raw1[CARE_KEY]);
  say('섬 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[ISLE_KEY] === ISLE_OLD && await g(() => window.__game.dock.store.state.found.shell.count === 3), raw1[ISLE_KEY]);
  say('그늘숲 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[WOOD_KEY] === WOOD_OLD && await g(() => window.__game.thicket.state.met.hare.gone === 2), raw1[WOOD_KEY]);
  say('사냥 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[HUNT_KEY] === HUNT_OLD && await g(() => window.__game.deepwood.state.caught.hare.n === 2), raw1[HUNT_KEY]);
  say('잔치 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[FEST_KEY] === FEST_OLD && await g(() => window.__game.festival.store.state.held[2972]?.lamps === 5), raw1[FEST_KEY]);
  say('돌아본 해의 기록(1판)을 그대로 읽고 원문이 그대로다', raw1[YEAR_KEY] === YEAR_OLD && await g(() => window.__game.year.store.state.seen[1] === '2026-12-20'), raw1[YEAR_KEY]);
  say('이웃 기록(1판)을 그대로 읽고 원문이 그대로이며, 옛 판의 농사·채집 기록에는 건넨 것도 장터의 기록도 없다', raw1[NEIGHBOR_KEY] === NEIGHBORS_OLD && readNeighbors(raw1[NEIGHBOR_KEY]).ok && await g(() => { const G = window.__game; return G.neighbors.bond('dani') === 1 && !Object.keys(G.farm.store.state.gifts).length && !Object.keys(G.gathering.store.state.gifts).length && G.market.coins() === 0 && [G.farm.store.state.sold, G.farm.store.state.goods, G.farm.store.state.thanks, G.gathering.store.state.sold].every((o) => o && !Object.keys(o).length); }), raw1[NEIGHBOR_KEY]);

  // 2. 수첩의 발자취 칸이 옛 기록을 센다
  const want = footprints({ fish: { log: FISH_LOG }, gather: { log: GATHER_LOG, made: {} }, insects: BOOK, farm: { ...FARM_OLD, made: {} }, care: JSON.parse(CARE_OLD), isle: JSON.parse(ISLE_OLD), wood: JSON.parse(WOOD_OLD), hunt: JSON.parse(HUNT_OLD), music: MUSIC, fest: JSON.parse(FEST_OLD) });
  const shown = await prints();
  const lines = want.rows.filter((r) => r.text); // 기록이 없는 생활(여기서는 만들기)은 줄을 그리지 않는다
  say('발자취 칸이 옛 기록을 센다(열 줄의 글이 규칙과 같다)', lines.length === 10 && lines.every((r) => shown.rows[r.id] === r.text) && Object.keys(shown.rows).length === lines.length && !shown.problem, shown);
  say('발자취 칸이 맞은 계절을 처음 맞은 날과 함께 적는다', shown.met === '이 마을에서 맞은 계절: 여름(2026.12.05), 겨울(2026.12.21)', shown.met);
  await page.screenshot({ path: `${out}-1-prints.png` });

  // 3. 고쳐 쓴다: 숲에서 하나를 줍고(채집 기록이 새 판으로 적힌다) 집을 저장한다
  const count = (log) => Object.values(log).reduce((n, e) => n + e.count, 0), before = count(GATHER_LOG);
  for (const spot of GATHER_SPOTS) {
    await g(([x, z]) => { window.__game.character.setPlace('yard', x, z, 0); window.__game.view.snapFocus(x, z); }, [spot.x, spot.z]);
    const got = await page.waitForFunction((n) => Object.values(window.__game.gathering.store.state.log).reduce((a, e) => a + e.count, 0) > n, before, { timeout: 2500 }).then(() => true, () => false);
    if (got) break;
  }
  await g(() => { window.__game.character.setPlace('yard', 12, 14, 0); window.__game.view.snapFocus(12, 14); }); await frames(6);
  const saved = await g(() => window.__game.saveNow());
  // 기록은 조금 뒤에 적힌다. 채집 원문이 새 판이 될 때까지 기다린다
  await page.waitForFunction(([key, v]) => { try { return JSON.parse(window.localStorage.getItem(key)).version === v; } catch { return false; } }, [GATHER_KEY, GATHER_VERSION], { timeout: 10000 }).catch(() => {});
  const raw2 = await raws(), read2 = readAll(raw2), second = await held();
  const keptOld = (now, old) => Object.entries(old).every(([k, e]) => now?.[k] && now[k].first === e.first && now[k].count >= e.count && now[k].best >= e.best);
  say('숲에서 하나를 주웠다(채집의 수가 늘었다)', count(second.gather) > before, { 전: before, 뒤: count(second.gather) });
  say('채집 기록이 새 판으로 적히고 옛 것이 남는다', read2.versions.gather === GATHER_VERSION && read2.ok && read2.dropped === 0 && keptOld(read2.gather, GATHER_LOG) && count(read2.gather) === count(second.gather), { 판: read2.versions.gather, 기록: read2.gather });
  say('집이 새 판으로 적히고 그대로다', saved !== false && read2.versions.house === SAVE_VERSION && same(read2.house, WANT.house), { saved, 판: read2.versions.house });
  say('다른 기록은 건드리지 않는다(낚시, 농사, 곤충, 음악, 계절, 이웃, 농원, 섬, 그늘숲, 사냥)', raw2[WOOD_KEY] === WOOD_OLD && raw2[HUNT_KEY] === HUNT_OLD && raw2[ISLE_KEY] === ISLE_OLD && raw2[CARE_KEY] === CARE_OLD && same(read2.fish, WANT.fish) && same(read2.farm, WANT.farm) && raw2[BOOK_KEY] === OLD[BOOK_KEY] && raw2[MUSIC_KEY] === OLD[MUSIC_KEY] && raw2[SEASON_KEY] === SEASONS_OLD && raw2[NEIGHBOR_KEY] === NEIGHBORS_OLD, read2.versions);
  say('고쳐 쓴 뒤에도 사본을 남기지 않는다', spare(raw2).length === 0, spare(raw2));

  // 4. 다시 열어도 같다
  await reload();
  const third = await held(), raw3 = await raws();
  say('다시 열어도 집, 낚시, 농사, 곤충이 같다', same(third.house, WANT.house) && same(sorted(third.fish), WANT.fish) && same(third.farm, WANT.farm) && same(third.book?.entries, BOOK.entries));
  say('다시 열어도 주운 것까지 채집 기록이 같다', same(sorted(third.gather), sorted(second.gather)) && keptOld(third.gather, GATHER_LOG), third.gather);
  say('다시 연 뒤에도 사본이 없다', spare(raw3).length === 0, spare(raw3));

  // 5. 읽을 수 없는 판(벽을 직접 긋던 1판의 집): 지우지 않고 원문을 옆에 남긴다. 다른 기록은 그대로 읽는다
  await put({ ...OLD, [SAVE_KEY]: HOUSE_V1 }); await reload();
  const raw4 = await raws(), fourth = await held();
  const keptV1 = (raw) => raw[SAVE_KEY] === HOUSE_V1 || raw[`${SAVE_KEY}:broken`] === HOUSE_V1;
  say('1판의 집은 원문이 남는다(제자리 또는 옆의 사본)', keptV1(raw4), Object.keys(raw4).filter((k) => k.startsWith(SAVE_KEY)));
  say('1판의 집이어도 쪽이 뜨고 다른 기록은 그대로 읽는다', same(sorted(fourth.fish), WANT.fish) && same(sorted(fourth.gather), WANT.gather) && same(fourth.farm, WANT.farm) && fourth.house.house.level >= 1, { 단계: fourth.house.house.level });
  await g(() => window.__game.saveNow()); await frames(6);
  const raw5 = await raws();
  say('새 집을 저장한 뒤에도 1판의 원문이 남아 있다', keptV1(raw5) && raw5[`${SAVE_KEY}:broken`] === HOUSE_V1, Object.keys(raw5).filter((k) => k.startsWith(SAVE_KEY)));

  await put({}); // 다음 시험에 남기지 않는다
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
