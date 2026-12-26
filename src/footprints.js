// 발자취 (2026-12-23, 수첩의 다섯째 칸). three.js 와 화면(DOM)을 부르지 않는다.
// 낚시·채집·곤충·농사·음악의 기록을 읽기만 해서 한 쪽에 모아 보인다(21단계 "실제로 남긴 흔적으로 돌아본다"의 첫 조각).
// 아무것도 저장하지 않고 기록을 바꾸지 않는다. 명령이 없다. 저장소에서는 읽기(getItem)만 한다.
// 종류가 모두 몇 가지인지는 알리지 않는다(2026-11-26 사용자 결정. 수첩의 다른 칸과 같다): 만난 종 수와 모은 수만 적는다.
// 지금 마을의 모습도 한 줄 적는다. 동물이 나와 있는 곳만 알리고 어떤 동물인지는 밝히지 않는다("너무 다 가르쳐주면 재미 없어요")
import { FISH, FISHING_KEY, parseFishing } from './fishing.js';
import { GATHER, CRAFT, GATHER_KEY, parseGather } from './gathering.js';
import { CROPS, MAKES, FARM_KEY, parseFarm } from './farming.js';
import { YIELDS, CARE_MAKES, CARE_KEY, parseCare } from './care.js';
import { FINDS, ISLE_MAKES, ISLE_KEY, parseIsle } from './isle.js';
import { WOOD_KEY, WOOD_MAKES, parseWood } from './wood.js';
import { HUNT_KEY, HUNT_MARKS, huntMarks, parseHunt } from './hunt.js';
import { KINDS as SHADES } from './shade.js';
import { INSECTS, PHASE_LABELS, BOOK_KEY, readBook, frogCount, squirrelCount, rabbitCount, snailCount } from './village-life-rules.js';
import { MUSIC_KEY, readMusic } from './music-state.js';
import { FEST_KEY, festList, parseFest } from './festival.js';
import { COIN, PRICES, GOODS, balance } from './market.js';
import { SEASONS, SEASON_LABELS, SEASON_KEY, readSeasonBook, metSeasons, skyWord } from './season.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const BUGS = Object.freeze(Object.fromEntries(INSECTS.map((s) => [s.id, s])));

// { 이름: { count, first } } 꼴의 기록에서 아는 이름만 센다: 종 수, 모은 수, 가장 이른 날
function tally(entries, known) {
  let kinds = 0, count = 0, first = null;
  if (plain(entries)) for (const id of Object.keys(entries)) {
    const e = entries[id];
    if (!own(known, id) || !plain(e) || !Number.isSafeInteger(e.count) || e.count < 1) continue;
    kinds++; count += e.count;
    if (typeof e.first === 'string' && DAY.test(e.first) && (!first || e.first < first)) first = e.first;
  }
  return { kinds, count, first };
}
// { 이름: 수 } 꼴의 기록(만든 것)
function tallyCounts(map, known) {
  let kinds = 0, count = 0;
  if (plain(map)) for (const id of Object.keys(map)) {
    if (!own(known, id) || !Number.isSafeInteger(map[id]) || map[id] < 1) continue;
    kinds++; count += map[id];
  }
  return { kinds, count };
}

// 남아 있는 곡 가운데 가장 먼저 지은 날(한국 날짜). 2020년 이전이나 수가 아닌 때는 건너뛴다
const SONG_FLOOR = Date.UTC(2020, 0, 1);
function songDay(songs) {
  let first = null;
  if (plain(songs)) for (const id of Object.keys(songs)) {
    const at = songs[id]?.createdAt;
    if (!Number.isSafeInteger(at) || at < SONG_FLOOR || at > 8.64e15 - 9 * 3600e3) continue;
    const day = new Date(at + 9 * 3600e3).toISOString().slice(0, 10);
    if (!first || day < first) first = day;
  }
  return first;
}

export const FOOTPRINT_ORDER = Object.freeze(['gather', 'fish', 'insect', 'farm', 'care', 'isle', 'wood', 'hunt', 'make', 'market', 'music', 'fest']);
export const FOOTPRINT_LABELS = Object.freeze({ gather: '채집', fish: '낚시', insect: '곤충', farm: '농사', care: '농원', isle: '섬', wood: '그늘숲', hunt: '깊은 숲', make: '만들기', market: '장터', music: '음악', fest: '잔치' });
// 저장된 기록들을 읽는다(수첩을 열 때마다. 다른 탭에서 남긴 것도 보인다). 저장소에서는 getItem 만 부른다:
// 저장기의 load 는 깨진 원문의 사본(:broken)을 남기기도 하므로 쓰지 않고 원문을 읽는 함수만 쓴다.
// held = { fish, gather, insects, farm, care, isle, wood, hunt, fest }: 이 화면이 들고 있는 기록. 저장소가 없거나 저장된 것을 읽지 못하면 이것을 쓴다(이번 접속의 기록).
// 돌려주는 것: { records, problems }. problems 는 저장된 것을 읽지 못한 생활의 이름들이다(깨졌거나 더 새 판의 기록, 읽기 거부).
// 읽지 못한 것을 말없이 0으로 보이면 기록이 사라진 것처럼 보이므로 화면이 그렇다고 알린다
export function readFootprintRecords(storage, held = {}) {
  const h = plain(held) ? held : {}, records = { fish: h.fish ?? null, gather: h.gather ?? null, insects: h.insects ?? null, farm: h.farm ?? null, care: h.care ?? null, isle: h.isle ?? null, wood: h.wood ?? null, hunt: h.hunt ?? null, music: null, fest: h.fest ?? null }, problems = [];
  if (!storage) return { records, problems };
  const read = (id, key, parse) => {
    try {
      const text = storage.getItem(key);
      if (text === null) return; // 저장된 것이 없다: 들고 있는 기록(빈 기록이거나 아직 저장하지 못한 것)을 쓴다
      const state = parse(text);
      if (state) records[id] = state; else problems.push(FOOTPRINT_LABELS[id === 'insects' ? 'insect' : id]);
    } catch { problems.push(FOOTPRINT_LABELS[id === 'insects' ? 'insect' : id]); }
  };
  const viaParser = (parse) => (text) => { const r = parse(text); return r?.ok ? r.state : null; };
  read('fish', FISHING_KEY, viaParser(parseFishing));
  read('gather', GATHER_KEY, viaParser(parseGather));
  read('insects', BOOK_KEY, viaParser(readBook));
  read('farm', FARM_KEY, viaParser(parseFarm));
  read('care', CARE_KEY, viaParser(parseCare));
  read('isle', ISLE_KEY, viaParser(parseIsle));
  read('wood', WOOD_KEY, viaParser(parseWood));
  read('hunt', HUNT_KEY, viaParser(parseHunt));
  read('music', MUSIC_KEY, (text) => readMusic(JSON.parse(text))); // 맞지 않으면 던진다
  read('fest', FEST_KEY, viaParser(parseFest));
  return { records, problems };
}
// 기록들(없거나 깨진 것은 빈 것으로 본다)에서 생활마다의 발자취를 낸다.
// records = { fish: 낚시 기록, gather: 채집 기록, insects: 곤충 기록, farm: 농사 기록, care: 농원 기록, isle: 섬 기록, wood: 그늘숲 기록, hunt: 사냥 기록, music: 음악 기록, fest: 잔치 기록 }
// 돌려주는 것: { rows: [{ id, label, kinds, count, text }], first: 가장 이른 날('YYYY-MM-DD') 또는 null, any: 하나라도 있는가 }
// problems: 읽지 못한 생활의 이름들. 쓴 잎전은 농사 기록에만 있어, 하나라도 읽지 못하면 가진 잎전이 틀리므로 적지 않는다
export function footprints(records = {}, problems = []) {
  const r = plain(records) ? records : {};
  const gather = tally(r.gather?.log, GATHER), fish = tally(r.fish?.log, FISH), insect = tally(r.insects?.entries, BUGS), farm = tally(r.farm?.crops, CROPS), care = tally(r.care?.got, YIELDS), isle = tally(r.isle?.found, FINDS);
  // 그늘숲: 만난 그늘(비춰 흩은 것과 달랜 것을 더한다)
  const wood = tally(plain(r.wood?.met) ? Object.fromEntries(Object.entries(r.wood.met).map(([id, e]) => [id, { count: (e?.gone || 0) + (e?.friend || 0), first: e?.first }])) : null, SHADES);
  const hunt = tally(huntMarks(r.hunt), HUNT_MARKS); // 깊은 숲: 잡은 수와 지켜본 모습의 수를 더한다
  const crafted = tallyCounts(r.gather?.made, CRAFT), cooked = tallyCounts(r.farm?.made, MAKES), kept = tallyCounts(r.care?.made, CARE_MAKES), built = tallyCounts(r.isle?.made, ISLE_MAKES), carved = tallyCounts(r.wood?.made, WOOD_MAKES);
  const make = { kinds: crafted.kinds + cooked.kinds + kept.kinds + built.kinds + carved.kinds, count: crafted.count + cooked.count + kept.count + built.count + carved.count };
  const feasts = plain(r.fest?.held) ? festList(r.fest) : [];
  const songs = plain(r.music?.songs) ? Object.keys(r.music.songs).length : 0;
  // 장터(2026-12-24): 판 수는 농사, 채집, 농원, 섬, 그늘숲 기록에, 들인 물건(산 것과 주민이 준 것)은 농사 기록에 있다
  const sold = [r.farm?.sold, r.gather?.sold, r.care?.sold, r.isle?.sold, r.wood?.sold, r.hunt?.sold].map((m) => tallyCounts(m, PRICES)), goods = tallyCounts(r.farm?.goods, Object.fromEntries(GOODS.map((id) => [id, 1])));
  const market = { kinds: sold.reduce((n, t) => n + t.kinds, goods.kinds), count: sold.reduce((n, t) => n + t.count, 0) };
  const blind = ['farm', 'gather', 'care', 'isle', 'wood', 'hunt'].some((id) => problems.includes(FOOTPRINT_LABELS[id]));
  const coins = blind ? 0 : balance(r.farm, r.gather, r.care, r.isle, r.wood, r.hunt); // 가진 잎전
  const line = (id, t, unit, verb) => ({ id, label: FOOTPRINT_LABELS[id], kinds: t.kinds, count: t.count, text: t.kinds ? `${t.kinds}종 · 모두 ${t.count}${unit} ${verb}` : '' });
  const rows = [
    line('gather', gather, '개', '주움'),
    line('fish', fish, '마리', '낚음'),
    line('insect', insect, '마리', '만남'),
    line('farm', farm, '개', '거둠'),
    line('care', care, '개', '거둠'),
    line('isle', isle, '개', '찾음'),
    line('wood', wood, '번', '만남'),
    line('hunt', hunt, '번', '만남'),
    { id: 'make', label: FOOTPRINT_LABELS.make, kinds: make.kinds, count: make.count, text: make.kinds ? `${make.kinds}가지 · 모두 ${make.count}개 만듦` : '' },
    { id: 'market', label: FOOTPRINT_LABELS.market, kinds: market.kinds || (coins ? 1 : 0), count: market.count, text: [market.count && `${market.count}개 팖`, goods.count && `물건 ${goods.count}개 들임`, coins && `${COIN} ${coins}개 있음`].filter(Boolean).join(' · ') },
    // 곡은 지금 보관함에 남아 있는 수다(지우면 준다). 다른 줄의 수는 지금까지 모은 수다
    { id: 'music', label: FOOTPRINT_LABELS.music, kinds: songs, count: songs, text: songs ? `${songs}곡 남김` : '' },
    { id: 'fest', label: FOOTPRINT_LABELS.fest, kinds: feasts.length, count: feasts.length, text: feasts.length ? `${feasts.length}번 엶` : '' },
  ];
  // 처음 남긴 날: 채집·낚시·곤충·농사의 처음 날과 남아 있는 곡을 지은 날 가운데 가장 이른 날(한국 날짜).
  // 만든 것에는 날이 없지만 재료를 먼저 줍거나 거둬야 하므로 더 이를 수 없다
  const days = [gather.first, fish.first, insect.first, farm.first, care.first, isle.first, wood.first, hunt.first, songDay(r.music?.songs), feasts.at(-1)?.day].filter(Boolean).sort();
  return { rows, first: days[0] || null, any: rows.some((row) => row.kinds > 0) };
}
export const footprintDay = (day) => (typeof day === 'string' && DAY.test(day) ? day.replaceAll('-', '.') : '');

// 지금 마을의 모습 한 줄. 동물이 나와 있는 곳(연못가, 숲, 숲길)만 알린다. 규칙은 village-life-rules.js 의 수 그대로다
// wet: 땅이 젖은 정도(weather.js wetNow). 비가 그친 뒤 웅덩이가 남아 있으면 그렇다고 적는다.
// 거의 마른 웅덩이(WET_SEEN 아래)는 화면에서 흐려 잘 보이지 않으므로 말하지 않는다(puddles.js 가 젖은 정도만큼 옅게 그린다)
export const WET_SEEN = 0.15;
// season: 지금의 계절(season.js). 겨울에 비가 올 토막이면 눈이 온다고 적는다(개구리는 겨울에 나오지 않고, 다른 동물은 비 오는 때와 같다)
export function villageNowText(phase, weather = 'clear', wet = 0, season = null) {
  if (!own(PHASE_LABELS, phase)) return '';
  const rain = weather === 'rain';
  const places = [];
  if (frogCount(phase, weather, season) > 0) places.push('연못가');
  if (squirrelCount(phase, weather) > 0) places.push('숲');
  if (rabbitCount(phase, weather) + snailCount(phase, weather) > 0) places.push('쉼터로 가는 숲길');
  const snow = rain && season === 'winter';
  const parts = [`지금은 ${skyWord(weather, season)}${PHASE_LABELS[phase]}입니다.`];
  if (places.length) parts.push(`${places.join(', ')}에 동물이 나와 있습니다.`);
  if (rain) parts.push(snow ? '길에 눈 녹은 물이 고였습니다.' : '길에 물이 고였습니다.');
  else if (Number.isFinite(wet) && wet >= WET_SEEN) parts.push(season === 'winter' ? '눈이 그친 지 얼마 되지 않아 길에 눈 녹은 물이 남아 있습니다.' : '비가 갠 지 얼마 되지 않아 길에 물웅덩이가 남아 있습니다.');
  return parts.join(' ');
}

// 계절을 알리는 글(수첩 발자취 칸). info: season.js 의 seasonInfoNow() 가 준 것. book: 맞은 계절의 기록(없으면 맞은 계절은 적지 않는다).
// 돌려주는 것: { now: 지금 계절과 다음 계절까지 남은 날, met: 이 마을에서 맞은 계절과 처음 맞은 날(없으면 빈 글) }
export function seasonLines(info, book = null) {
  if (!plain(info) || !SEASONS.includes(info.id)) return { now: '', met: '' };
  const label = SEASON_LABELS[info.id], next = SEASON_LABELS[info.next] ?? '';
  // 계절 이름은 모두 받침으로 끝나 '이'를 붙인다. nth, left 가 없으면(확인용으로 계절을 정해 둔 때) 며칠째인지는 적지 않는다
  const dated = Number.isSafeInteger(info.nth) && Number.isSafeInteger(info.left) && next;
  const now = dated ? `계절은 ${label}입니다(${info.nth}일째). ${info.left === 0 ? '내일' : `${info.left + 1}일 뒤`} ${next}이 됩니다.` : `계절은 ${label}입니다.`;
  const list = metSeasons(book).map((id) => `${SEASON_LABELS[id]}(${footprintDay(book.met[id])})`);
  return { now, met: list.length ? `이 마을에서 맞은 계절: ${list.join(', ')}` : '' };
}
// 저장된 계절 기록을 읽기만 한다(getItem 만 부른다). { book, problem }. 저장소가 없거나 저장된 것이 없으면 held(이 화면이 들고 있는 것)를 쓴다
export function readSeasonRecord(storage, held = null) {
  if (!storage) return { book: held, problem: false };
  try {
    const text = storage.getItem(SEASON_KEY);
    if (text === null) return { book: held, problem: false };
    const r = readSeasonBook(text);
    return r.ok ? { book: r.state, problem: false } : { book: held, problem: true };
  } catch { return { book: held, problem: true }; }
}
