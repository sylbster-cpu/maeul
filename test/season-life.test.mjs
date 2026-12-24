// 계절에 따라 달라지는 생물(2026-12-24, 14단계의 마지막 묶음)의 단위 시험.
// 철 따라 찾아오는 곤충(village-life-rules.js GUEST_SHARE), 계절을 타는 물고기(fishing.js FISH_SEASONS)와 주울 거리(gathering.js GATHER_SEASONS).
// 계절(src/season.js)을 함께 불러오므로 따로 둔다: 체험판(preview/v6)에는 그 파일이 없어 이 시험을 빌려 쓰지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SEASONS, SEASON_LABELS, kstDay, seasonOfDay, seasonAt, seasonNow, lifeSeasonNow } from '../src/season.js';
import {
  INSECTS, BUG_SITES, BUG_PHASES, BUG_TIMES, GUEST_SHARE, bugGuest, bugSpecies, bugChance, bugShare, bugBestPhases, bugLikesRain, bugOftenNow,
  bugStamp, bugsToTurn, bugWhen, bugNowNote, bookPages, emptyBook, readBook, validateInsectCommand, inverseInsect, applyInsect, KIND_HINT,
} from '../src/village-life-rules.js';
import {
  FISH, FISH_ORDER, FISH_SEASONS, FISH_TIMES, FISH_RAIN, FAVOR, fishIn, fishTier, fishFactor, fishSeasonFactor, fishTimeFactor, fishRainFactor, fishNow, fishShare, fishWhen, rollFish,
} from '../src/fishing.js';
import {
  GATHER_ORDER, GATHER_SEASONS, GATHER_MORE, SLOTS, daySeason, gatherWeights, gatherShare, gatherKind, gatherWhen, findsForDay, slotWeather,
} from '../src/gathering.js';
import { INSECT_ART_IDS, INSECT_PLATE_URL, INSECT_GUEST_PLATE_URL, drawInsectWing, drawInsectPortrait } from '../src/insect-art.js';
import { INSECT_MODEL_IDS, buildInsectBody, createInsectModelFactory } from '../src/insect-model.js';

const WEATHERS = ['clear', 'rain'];
const guests = INSECTS.filter((s) => s.season);
const residents = (habitat) => INSECTS.filter((s) => s.habitat === habitat && !s.season);
const noBatchim = (word) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 === 0;

test('철 따라 오는 곤충: 봄·여름·가을에 한 종씩, 서로 다른 서식처에 온다. 겨울에는 없다', () => {
  assert.deepEqual(guests.map((s) => [s.id, s.label, s.habitat, s.season]), [
    ['sulphur', '노랑나비', 'flowers', 'spring'], ['peacock', '제비나비', 'grove', 'summer'], ['darter', '고추잠자리', 'grass', 'autumn'],
  ]);
  // 늘 있는 여덟 종의 차례와 내용은 그대로다(찾아오는 종은 뒤에 붙는다)
  assert.deepEqual(INSECTS.slice(0, 8).map((s) => s.id), ['cabbage', 'swallow', 'hopper', 'cricket', 'ladybird', 'beetle', 'dragonfly', 'stag']);
  for (const s of guests) {
    assert.ok(SEASONS.includes(s.season) && s.season !== 'winter', s.id);
    assert.equal(s.kind, 'fly'); assert.ok(KIND_HINT[s.kind]); assert.ok(s.size > 0 && !s.rare, s.id);
    assert.ok(noBatchim(s.label), `${s.label}: "가 달아났어요", "가 더 자주"에 받침 없는 이름이 맞다`);
    assert.equal(bugGuest(s.habitat, s.season), s);
    assert.equal(residents(s.habitat).length, 2);
  }
  assert.equal(new Set(guests.map((s) => s.season)).size, 3); assert.equal(new Set(guests.map((s) => s.habitat)).size, 3);
  for (const site of BUG_SITES) {
    assert.equal(bugGuest(site.habitat, 'winter'), null);
    for (const bad of [null, undefined, '', 'monsoon', 'toString', 7]) assert.equal(bugGuest(site.habitat, bad), null);
  }
  assert.equal(bugGuest('rocks', 'spring'), null); assert.equal(bugGuest('nowhere', 'spring'), null); assert.equal(bugGuest('flowers', 'summer'), null);
});

test('철 따라 오는 곤충: 그 계절 그 서식처에서 주사위의 맨 위 30%를 차지하고, 나머지는 전의 몫 그대로 나뉜다', () => {
  assert.equal(GUEST_SHARE, 0.30);
  for (const weather of WEATHERS) for (const phase of BUG_PHASES) for (const site of BUG_SITES) for (const season of [...SEASONS, null, undefined, 'monsoon']) {
    const habitat = site.habitat, guest = bugGuest(habitat, season), pair = residents(habitat), tag = `${habitat} ${phase} ${weather} ${season}`;
    for (let i = 0; i < 200; i++) {
      const roll = (i + 0.5) / 200, got = bugSpecies(habitat, roll, phase, weather, season);
      // 찾아온 곤충이 없으면 그 서식처의 두 종을 둘째 종의 몫(bugChance)대로 가른다: 주사위가 그 몫보다 작으면 둘째 종
      // (같은 함수끼리 견주면 아무것도 지키지 못한다. 독립 검토 2026-12-24)
      if (!guest) assert.equal(got, roll < bugChance(pair[1].id, phase, weather) ? pair[1] : pair[0], tag + ' 찾아온 곤충이 없으면 전의 두 종을 전의 몫대로');
      else if (roll >= 1 - GUEST_SHARE) assert.equal(got, guest, tag);
      else assert.equal(got, bugSpecies(habitat, roll / (1 - GUEST_SHARE), phase, weather), tag);
    }
    if (guest) { assert.equal(bugSpecies(habitat, 1 - GUEST_SHARE, phase, weather, season), guest); assert.equal(bugSpecies(habitat, 0.999999, phase, weather, season), guest); assert.notEqual(bugSpecies(habitat, 0, phase, weather, season), guest); }
    // 몫: 그 서식처의 종을 모두 더하면 1. 찾아온 종은 30%, 늘 있는 종은 전의 몫의 70%
    const all = INSECTS.filter((s) => s.habitat === habitat), sum = all.reduce((t, s) => t + bugChance(s.id, phase, weather, season), 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, tag + sum);
    for (const s of all) {
      const c = bugChance(s.id, phase, weather, season);
      if (s.season) assert.equal(c, s === guest ? GUEST_SHARE : 0, tag + s.id);
      else {
        assert.ok(Math.abs(c - bugChance(s.id, phase, weather) * (guest ? 1 - GUEST_SHARE : 1)) < 1e-9, tag + s.id);
        // 찾아온 곤충이 있어도 늘 있는 종이 모두 나온다: 흔한 종 14% 이상, 드문 종 10% 이상
        assert.ok(c >= (s.rare ? 0.10 : 0.14) - 1e-9, tag + s.id + c);
      }
    }
    // 주사위를 고르게 굴리면 몫대로 나온다
    const n = 4000, count = new Map(all.map((s) => [s.id, 0]));
    for (let i = 0; i < n; i++) { const s = bugSpecies(habitat, (i + 0.5) / n, phase, weather, season); count.set(s.id, count.get(s.id) + 1); }
    for (const s of all) assert.ok(Math.abs(count.get(s.id) / n - bugChance(s.id, phase, weather, season)) < 0.002, tag + s.id);
  }
  // 시간대를 주지 않은 전의 고르기에도 계절이 있으면 찾아온 곤충이 낀다
  assert.equal(bugSpecies('flowers', 0.8, undefined, undefined, 'spring').id, 'sulphur'); assert.equal(bugSpecies('flowers', 0.1, undefined, undefined, 'spring').id, 'swallow');
  assert.equal(bugSpecies('nowhere', 0.9, 'day', 'clear', 'spring'), null);
  // 시간대를 모르면 몫은 0(늘 있는 종과 같다)
  assert.equal(bugChance('sulphur', 'noon', 'clear', 'spring'), 0); assert.equal(bugChance('sulphur', 'day', 'clear'), 0); assert.equal(bugChance('sulphur', 'day', 'clear', 'autumn'), 0);
  // 늘 있는 종의 자주 보이는 때와 비를 좋아하는지는 찾아오는 종 때문에 달라지지 않는다
  for (const s of guests) { assert.deepEqual(bugBestPhases(s.id), []); assert.equal(bugLikesRain(s.id), false); }
  assert.deepEqual(INSECTS.filter((s) => bugLikesRain(s.id)).map((s) => s.id), ['beetle', 'stag']);
  for (const site of BUG_SITES) for (const phase of BUG_PHASES) assert.equal(bugShare(site.habitat, phase, 'clear'), BUG_TIMES[site.habitat][phase]);
});

test('철 따라 오는 곤충: 수첩의 글과 카드, 계절이 바뀌면 멀리 있는 곤충을 다시 고른다', () => {
  for (const s of guests) {
    assert.equal(bugWhen(s.id), `${SEASON_LABELS[s.season]}에만 보입니다`);
    for (const phase of BUG_PHASES) for (const weather of WEATHERS) for (const season of [...SEASONS, null]) assert.equal(bugOftenNow(s.id, phase, weather, season), season === s.season, `${s.id} ${season}`);
    assert.equal(bugOftenNow(s.id, 'noon', 'clear', s.season), false);
  }
  // 늘 있는 종의 "지금 더 자주"는 계절을 보지 않는다
  for (const s of INSECTS.filter((i) => !i.season)) for (const phase of BUG_PHASES) for (const weather of WEATHERS) for (const season of SEASONS) assert.equal(bugOftenNow(s.id, phase, weather, season), bugOftenNow(s.id, phase, weather), s.id);
  // 지금의 글: 만난 종은 이름으로, 만나지 못한 종은 수로. 찾아온 곤충도 같은 줄에 적는다
  const none = { entries: {} }, met = { entries: { sulphur: { count: 1, best: 4.2, first: '2026-12-28' }, swallow: { count: 1, best: 7, first: '2026-12-01' } } };
  assert.equal(bugNowNote('day', none, 'clear', 'winter'), bugNowNote('day', none, 'clear'));
  assert.equal(bugNowNote('day', none, 'clear'), '지금은 낮입니다. 아직 만나지 못한 곤충 3종이 더 자주 보입니다.');
  assert.equal(bugNowNote('day', none, 'clear', 'spring'), '지금은 낮입니다. 아직 만나지 못한 곤충 4종이 더 자주 보입니다.');
  assert.equal(bugNowNote('day', met, 'clear', 'spring'), '지금은 낮입니다. 호랑나비, 노랑나비, 아직 만나지 못한 곤충 2종이 더 자주 보입니다.');
  assert.equal(bugNowNote('day', met, 'clear', 'autumn'), '지금은 낮입니다. 호랑나비, 아직 만나지 못한 곤충 3종이 더 자주 보입니다.');
  const all = { entries: Object.fromEntries(INSECTS.map((s) => [s.id, { count: 1, best: 1, first: '2026-12-01' }])) };
  assert.equal(bugNowNote('night', all, 'clear', 'summer'), '지금은 밤입니다. 귀뚜라미, 사슴벌레, 제비나비가 더 자주 보입니다.');
  assert.equal(bugNowNote('night', all, 'rain', 'winter'), '지금은 눈 오는 밤입니다. 귀뚜라미, 비단벌레, 사슴벌레가 더 자주 보입니다.');
  assert.equal(bugNowNote('noon', all, 'clear', 'spring'), '');
  // 고정 글: 겨울에는 비 대신 눈이 오므로 "비나 눈"이라고 적는다
  assert.equal(bugWhen('stag'), '밤, 그리고 비나 눈이 올 때 더 자주 보입니다'); assert.equal(bugWhen('cabbage'), '때를 가리지 않고 보입니다');
  // 도감: 찾아오는 종은 그 서식처의 셋째 카드다. 만나기 전에는 이름도 계절도 없다
  const pages = bookPages(emptyBook());
  assert.deepEqual(pages.map((p) => p.cards.length), [3, 3, 2, 3]);
  assert.ok(!JSON.stringify(pages).includes('노랑나비') && !JSON.stringify(pages).includes('에만'));
  const caught = applyInsect(emptyBook(), { type: 'catch', id: 'darter', size: 4.4, day: '2026-12-15' });
  assert.deepEqual(bookPages(caught)[1].cards[2], { found: true, id: 'darter', label: '고추잠자리', hint: KIND_HINT.fly, when: '가을에만 보입니다', count: 1, best: 4.4, first: '2026.12.15' });
  // 고른 때의 표시: 계절이 다르면 다시 고른다. 계절을 주지 않으면 전의 표시 그대로
  assert.equal(bugStamp('day', 'clear'), 'day/clear'); assert.equal(bugStamp('day', 'clear', 'spring'), 'day/clear/spring');
  const bugs = [{ x: 0, z: 0, stamp: bugStamp('day', 'clear', 'winter') }, { x: 20, z: 0, stamp: bugStamp('day', 'clear', 'winter') }, { x: 30, z: 0, stamp: bugStamp('day', 'clear', 'spring') }];
  assert.deepEqual(bugsToTurn(bugs, null, { x: 0, z: 0 }, bugStamp('day', 'clear', 'spring')), [1]);
});

test('철 따라 오는 곤충: 기록의 꼴과 판은 그대로이고 옛 기록을 그대로 읽는다', () => {
  // 옛 기록(여덟 종만 아는 때의 것)은 그대로 읽힌다
  const old = JSON.stringify({ version: 1, entries: { cabbage: { count: 2, best: 3.5, first: '2026-12-10' }, stag: { count: 1, best: 4.4, first: '2026-12-01' } } });
  assert.deepEqual(readBook(old), { ok: true, state: JSON.parse(old) });
  // 새 종의 명령: 크기는 그 종의 1.3배까지, 반대 명령으로 되돌아온다
  for (const s of guests) {
    const cmd = { type: 'catch', id: s.id, size: s.size, day: '2026-12-28' }, before = emptyBook();
    assert.equal(validateInsectCommand(before, cmd), true, s.id);
    assert.equal(validateInsectCommand(before, { ...cmd, size: s.size * 1.31 }), false, s.id);
    const after = applyInsect(before, cmd), undo = inverseInsect(before, cmd);
    assert.deepEqual(after.entries[s.id], { count: 1, best: s.size, first: '2026-12-28' });
    assert.deepEqual(applyInsect(after, undo), before);
    assert.deepEqual(readBook(JSON.stringify(after)), { ok: true, state: after });
  }
  // 모르는 종이 적힌 기록은 읽지 못한 것으로 다룬다(전과 같다. 이 판을 모르는 옛 화면이 새 종이 적힌 기록을 만났을 때도 이렇게 되어 덮어쓰지 않는다)
  assert.deepEqual(readBook(JSON.stringify({ version: 1, entries: { moth: { count: 1, best: 1, first: '2026-12-28' } } })), { ok: false });
});

test('철 따라 오는 곤충: 모형과 그림이 모든 종에 있고, 새 세 종의 그림판은 따로 있다', () => {
  const ids = INSECTS.map((s) => s.id);
  assert.deepEqual([...INSECT_ART_IDS], ids); assert.deepEqual([...INSECT_MODEL_IDS], ids);
  const webp = fs.readFileSync(new URL(INSECT_GUEST_PLATE_URL));
  assert.equal(webp.toString('ascii', 0, 4), 'RIFF'); assert.equal(webp.toString('ascii', 8, 12), 'WEBP'); assert.ok(webp.length > 20_000 && webp.length < 120_000, String(webp.length));
  assert.notEqual(INSECT_GUEST_PLATE_URL, INSECT_PLATE_URL);
  // 그리는 호출이 던지지 않는다(그리는 명령을 받아 주기만 하는 가짜 캔버스)
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const canvas = () => ({ width: 128, height: 228, getContext: () => g });
  for (const s of guests) {
    assert.equal(drawInsectPortrait(canvas(), s.id), true, s.id); assert.equal(drawInsectWing(canvas(), s.id), true, s.id);
    const geo = buildInsectBody(s.id), p = geo.getAttribute('position'), c = geo.getAttribute('color');
    assert.ok(p.count / 3 < 1500 && p.array.every(Number.isFinite) && c.array.every(Number.isFinite), s.id); geo.dispose();
  }
  // 몸의 생김새는 본래 종과 같고 빛깔이 다르다
  const colors = (id) => { const geo = buildInsectBody(id), out = [Buffer.from(geo.getAttribute('position').array.buffer).toString('base64'), Buffer.from(geo.getAttribute('color').array.buffer).toString('base64')]; geo.dispose(); return out; };
  for (const [guest, base] of [['sulphur', 'cabbage'], ['peacock', 'swallow'], ['darter', 'dragonfly']]) { const a = colors(guest), b = colors(base); assert.equal(a[0], b[0], guest); assert.notEqual(a[1], b[1], guest); }
  // 나는 곤충이라 날개 둘이 늘 보이고, 날개의 질감은 종마다 따로다
  const make = createInsectModelFactory(canvas), wings = (m) => m.root.children.filter((x) => x.isGroup);
  const mats = new Set();
  for (const id of ['cabbage', 'swallow', 'dragonfly', 'sulphur', 'peacock', 'darter']) { const m = make(id); m.animate(0, true, false); assert.equal(wings(m).filter((w) => w.visible).length, 2, id); mats.add(wings(m)[0].children[0].material); }
  assert.equal(mats.size, 6);
});

// ---- 물고기 ----
test('계절을 타는 물고기: 계절마다 연못과 바다에서 한 종씩 더 자주 온다. 어느 계절에도 모두 나온다', () => {
  assert.deepEqual(Object.keys(FISH_SEASONS), [...SEASONS]);
  for (const season of SEASONS) {
    const ids = Object.keys(FISH_SEASONS[season]);
    assert.deepEqual(ids.map((id) => FISH[id].water), ['pond', 'sea'], season);
    for (const id of ids) {
      const k = FISH_SEASONS[season][id];
      assert.ok(k > 1 && k <= 1.5, `${season} ${id}`); assert.equal(fishSeasonFactor(id, season), k);
      // 드문 물고기의 계절 배수는 그 물고기의 시간대·비 배수보다 크지 않다(등급의 한도가 그대로 지켜진다)
      if (fishTier(id) > 0) assert.ok(k <= Math.max(...Object.values(FISH_TIMES[id] || {}), FISH_RAIN[id] || 1), `${season} ${id}`);
    }
  }
  for (const bad of [null, undefined, 'monsoon', 'toString', '__proto__']) for (const id of FISH_ORDER) assert.equal(fishSeasonFactor(id, bad), 1);
  assert.equal(fishSeasonFactor('toString', 'spring'), 1); assert.equal(fishSeasonFactor('nothing', 'winter'), 1);
  // 배수는 곱하지 않고 큰 쪽 하나만 쓴다. 오늘 잘 잡히는 물고기의 배수는 그 위에 곱한다
  const share = (water, id, when, favored = null) => { const ids = fishIn(water), w = (x) => FISH[x].weight * fishFactor(x, favored, when); return w(id) / ids.reduce((s, x) => s + w(x), 0); };
  const limit = [1, 0.4, 0.25];
  for (const season of [...SEASONS, null]) for (const phase of ['dawn', 'day', 'dusk', 'night', undefined]) for (const weather of WEATHERS) for (const id of FISH_ORDER) {
    const when = { phase, weather, season }, f = fishFactor(id, null, when);
    assert.equal(f, Math.max(fishTimeFactor(id, phase), fishRainFactor(id, weather), fishSeasonFactor(id, season)), `${id} ${phase} ${weather} ${season}`);
    assert.equal(fishFactor(id, id, when), FAVOR * f);
    for (const favored of [null, ...fishIn(FISH[id].water)]) {
      const s = share(FISH[id].water, id, when, favored);
      assert.ok(s <= limit[fishTier(id)], `${id} ${phase} ${weather} ${season} ${favored} ${s.toFixed(3)}`);
      assert.ok(s >= 0.035, `${id} ${phase} ${weather} ${season} ${favored} ${s.toFixed(3)} 어느 때에도 나온다`);
    }
  }
  // 계절을 주지 않으면 전의 몫 그대로다
  for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const weather of WEATHERS) for (const id of FISH_ORDER) {
    assert.equal(fishFactor(id, null, { phase, weather }), Math.max(fishTimeFactor(id, phase), fishRainFactor(id, weather)));
  }
  // 겨울 한낮의 감성돔, 봄밤의 붕어는 여느 때보다 많다. 주사위를 고르게 굴리면 몫대로 나온다
  assert.ok(share('sea', 'porgy', { phase: 'day', weather: 'clear', season: 'winter' }) > 1.3 * share('sea', 'porgy', { phase: 'day', weather: 'clear' }));
  assert.ok(share('pond', 'crucian', { phase: 'night', weather: 'clear', season: 'spring' }) > 1.15 * share('pond', 'crucian', { phase: 'night', weather: 'clear' }));
  const n = 20000, when = { phase: 'day', weather: 'clear', season: 'winter' }, count = Object.fromEntries(fishIn('sea').map((id) => [id, 0]));
  let i = 0; for (let k = 0; k < n; k++) count[rollFish(() => (i++ + 0.5) / n, null, 'sea', when)]++;
  for (const id of fishIn('sea')) assert.ok(Math.abs(count[id] / n - share('sea', id, when)) < 0.002, id);
});

test('계절을 타는 물고기: 지금 더 자주 낚이는 물고기에 계절의 것이 들고, 수첩의 고정 글에는 계절을 적지 않는다', () => {
  assert.deepEqual(fishNow('pond', 'night', 'clear'), ['catfish']);
  assert.deepEqual(fishNow('pond', 'night', 'clear', 'spring'), ['crucian', 'catfish']);
  assert.deepEqual(fishNow('pond', 'night', 'clear', 'winter'), ['crucian', 'catfish']);
  assert.deepEqual(fishNow('sea', 'night', 'clear'), []);
  assert.deepEqual(fishNow('sea', 'night', 'clear', 'winter'), ['porgy']);
  assert.deepEqual(fishNow('sea', 'night', 'clear', 'autumn'), ['mackerel']);
  assert.deepEqual(fishNow('sea', 'night', 'clear', 'summer'), ['goby']);
  assert.deepEqual(fishNow('pond', 'day', 'clear', 'summer'), ['medaka', 'catfish']);
  for (const water of ['pond', 'sea']) for (const phase of ['dawn', 'day', 'dusk', 'night']) for (const weather of WEATHERS) {
    assert.deepEqual(fishNow(water, phase, weather, null), fishNow(water, phase, weather)); assert.deepEqual(fishNow(water, phase, weather, 'monsoon'), fishNow(water, phase, weather));
    for (const season of [...SEASONS, null]) {
      // "지금 더 자주"에 든 물고기는 실제 몫이 배수 없는 여느 때보다 많다(독립 검토 2026-12-24: 비 오는 봄날의 붕어는 배수가 붙어도 몫이 준다).
      // 거꾸로, 몫이 여느 때보다 많은 물고기는 모두 든다
      const when = { phase, weather, season }, now = fishNow(water, phase, weather, season);
      for (const id of fishIn(water)) assert.equal(now.includes(id), fishShare(id, water, when) > fishShare(id, water) + 1e-9, `${water} ${phase} ${weather} ${season} ${id}`);
      // 맑은 날에는 그 계절의 물고기가 늘 든다(비가 오면 큰 물고기에 밀려 빠질 수 있다)
      if (season && weather === 'clear') for (const id of Object.keys(FISH_SEASONS[season])) if (FISH[id].water === water) assert.ok(now.includes(id), `${season} ${phase} ${id}`);
    }
  }
  assert.deepEqual(Object.fromEntries(FISH_ORDER.map((id) => [id, fishWhen(id)])), {
    medaka: '낮에 더 자주 낚입니다', crucian: '', carp: '새벽과 저녁, 그리고 비나 눈이 올 때 더 자주 낚입니다', catfish: '저녁과 밤, 그리고 비나 눈이 올 때 더 자주 낚입니다',
    goby: '', mackerel: '낮에 더 자주 낚입니다', porgy: '새벽과 저녁, 그리고 비나 눈이 올 때 더 자주 낚입니다',
  });
});

// ---- 주울 거리 ----
test('계절을 타는 주울 거리: 봄에는 깃털, 가을에는 버섯, 겨울에는 솔방울이 더 많이 놓인다. 여름과 계절을 주지 않은 때는 전과 같다', () => {
  assert.deepEqual(Object.keys(GATHER_SEASONS), ['spring', 'autumn', 'winter']);
  for (const season of Object.keys(GATHER_SEASONS)) for (const [kind, k] of Object.entries(GATHER_SEASONS[season])) { assert.ok(GATHER_ORDER.includes(kind)); assert.ok(k > 1 && k <= GATHER_MORE); }
  for (let slot = 0; slot < SLOTS; slot++) for (const weather of WEATHERS) {
    const base = gatherWeights(slot, weather);
    for (const season of ['summer', null, undefined, 'monsoon', 'toString', '__proto__']) assert.deepEqual(gatherWeights(slot, weather, season), base, `${slot} ${weather} ${season}`);
    for (const season of SEASONS) {
      const w = gatherWeights(slot, weather, season), shares = GATHER_ORDER.map((k) => gatherShare(k, slot, weather, season));
      for (const kind of GATHER_ORDER) assert.ok(Math.abs(w[kind] - base[kind] * (GATHER_SEASONS[season]?.[kind] ?? 1)) < 1e-9, `${slot} ${weather} ${season} ${kind}`);
      assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
      // 어느 계절 어느 때에도 모두 놓인다: 한 종류가 60%를 넘지 않고 20% 아래로 내려가지 않는다
      for (const s of shares) assert.ok(s >= 0.2 && s <= 0.6, `${slot} ${weather} ${season} ${s}`);
      const n = 6000, count = Object.fromEntries(GATHER_ORDER.map((k) => [k, 0]));
      for (let i = 0; i < n; i++) count[gatherKind((i + 0.5) / n, slot, weather, season)]++;
      GATHER_ORDER.forEach((k, i) => assert.ok(Math.abs(count[k] / n - shares[i]) < 0.002, `${slot} ${weather} ${season} ${k}`));
    }
  }
  assert.ok(gatherShare('feather', 0, 'clear', 'spring') > 0.4 && gatherShare('mushroom', 0, 'clear', 'autumn') > 0.4 && gatherShare('pinecone', 0, 'clear', 'winter') > 0.45);
  assert.equal(gatherShare('nothing', 0, 'clear', 'winter'), 0);
  assert.equal(gatherWhen('mushroom'), '이른 아침과 비나 눈이 올 때 더 많이 놓입니다'); assert.equal(gatherWhen('pinecone'), '');
});

test('계절을 타는 주울 거리: 그 날의 계절은 날짜만으로 정하고, 자리와 id 는 계절과 상관없이 같다', () => {
  // 날짜의 계절은 season.js 의 것과 같다(한국 날짜의 한 주가 한 계절)
  for (let d = 0; d < 60; d++) {
    const day = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
    assert.equal(daySeason(day), seasonOfDay(kstDay(new Date(`${day}T12:00:00+09:00`))).id, day);
  }
  assert.equal(daySeason('2026-12-21'), 'winter'); assert.equal(daySeason('2026-12-27'), 'winter'); assert.equal(daySeason('2026-12-28'), 'spring'); assert.equal(daySeason('2027-01-04'), 'summer'); assert.equal(daySeason('2027-01-11'), 'autumn');
  assert.throws(() => daySeason('2026-13-01')); assert.throws(() => daySeason(null));
  // 놓인 것: 여러 주를 모으면 그 계절의 것이 가장 많다. 배수가 붙지 않는 맑은 밤(21~24시)만 센다
  const tally = Object.fromEntries(SEASONS.map((s) => [s, Object.fromEntries(GATHER_ORDER.map((k) => [k, 0]))]));
  for (let d = 0; d < 28 * 12; d++) {
    const day = new Date(Date.UTC(2026, 0, 5 + d)).toISOString().slice(0, 10);
    if (slotWeather(day, 7) !== 'clear') continue;
    const finds = findsForDay(day, 7).filter((f) => !f.special);
    // 자리와 id 는 날짜와 시간대만으로 정해진다(숲 6곳, 숲길 4곳)
    assert.equal(finds.filter((f) => /^7:s\d+$/.test(f.id)).length, 6, day); assert.equal(finds.filter((f) => /^7:t\d+$/.test(f.id)).length, 4, day);
    for (const f of finds) tally[daySeason(day)][f.kind]++;
  }
  const part = (season, kind) => tally[season][kind] / GATHER_ORDER.reduce((s, k) => s + tally[season][k], 0);
  assert.ok(part('spring', 'feather') > 0.38, JSON.stringify(tally.spring)); assert.ok(part('autumn', 'mushroom') > 0.38, JSON.stringify(tally.autumn)); assert.ok(part('winter', 'pinecone') > 0.42, JSON.stringify(tally.winter));
  for (const kind of GATHER_ORDER) assert.ok(Math.abs(part('summer', kind) - 1 / 3) < 0.06, `여름 ${kind} ${JSON.stringify(tally.summer)}`);
  for (const season of SEASONS) for (const kind of GATHER_ORDER) assert.ok(tally[season][kind] > 0, `${season} ${kind}`);
});

// ---- 생물이 따르는 계절 ----
test('생물의 계절: 주소의 ?season= 이 먼저, 없으면 날짜의 계절. 자동 시험이 정해 둔 계절만 있으면 계절을 타지 않는다', () => {
  const keep = globalThis.__when;
  try {
    delete globalThis.__when;
    const winter = new Date('2026-12-24T12:00:00+09:00'), spring = new Date('2026-12-28T00:30:00+09:00');
    assert.equal(lifeSeasonNow('', winter), 'winter'); assert.equal(lifeSeasonNow('', spring), 'spring'); assert.equal(lifeSeasonNow('?hour=3', spring), seasonAt(spring));
    assert.equal(lifeSeasonNow('?season=autumn', winter), 'autumn'); assert.equal(lifeSeasonNow('?season=monsoon', winter), 'winter');
    assert.equal(lifeSeasonNow('', new Date(NaN)), null);
    // 자동 시험이 정해 둔 계절: 풍경은 그 계절이지만 생물은 계절을 타지 않는다. 주소가 있으면 주소를 따른다
    globalThis.__when = { hour: 12, weather: 'clear', season: 'summer' };
    assert.equal(seasonNow('', winter), 'summer'); assert.equal(lifeSeasonNow('', winter), null); assert.equal(lifeSeasonNow('?season=spring', winter), 'spring');
    globalThis.__when = { season: 'winter' }; assert.equal(lifeSeasonNow('', spring), null);
    // 계절을 정해 두지 않은 __when(시각과 날씨만)이면 날짜의 계절이다
    globalThis.__when = { hour: 12 }; assert.equal(lifeSeasonNow('', spring), 'spring');
    globalThis.__when = { season: 'monsoon' }; assert.equal(lifeSeasonNow('', spring), 'spring');
  } finally { if (keep === undefined) delete globalThis.__when; else globalThis.__when = keep; }
  // 지금의 글: 화면의 계절(눈)과 생물의 계절을 따로 받는다
  const none = { entries: {} };
  assert.equal(bugNowNote('day', none, 'rain', 'winter', null), bugNowNote('day', none, 'rain').replace('비 오는', '눈 오는'));
  assert.ok(bugNowNote('day', none, 'rain', 'winter', null).startsWith('지금은 눈 오는 낮입니다. '));
  assert.equal(bugNowNote('day', none, 'clear', 'summer', null), bugNowNote('day', none, 'clear'));
  assert.equal(bugNowNote('day', none, 'clear', 'summer'), '지금은 낮입니다. 아직 만나지 못한 곤충 4종이 더 자주 보입니다.');
});
