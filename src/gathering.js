// 숲에서 줍기 (4단계 채집 실험, 2026-11-24 사용자 결정. 질문: 주운 것을 집에 두고 싶어 하는가).
// 3시간마다(한국 시각 0·3·6…21시) 숲의 12곳 가운데 6곳에 주울 거리가 새로 놓이고(2026-11-25 사용자 결정 "같은 날 다시 놓이게"),
// 금빛 고리의 "오늘의 발견"은 하루에 하나 주울 수 있다. 놓이는 자리·종류·크기는 날짜와 시간대만으로 정하므로
// 모두에게 같다(docs/GAME_PRINCIPLES.md 1-11). 하루에 주울 수는 제한하지 않는다.
// 기록을 바꾸는 것은 모두 명령을 거친다: validate → apply, 그리고 되돌리는 명령(inverseOf) (AGENTS.md 규칙 4).
// 기록은 집 저장·공유 링크·Firebase 와 섞지 않고 따로 둔다. 집에 놓기는 이번에 넣지 않는다.
// 만들기(아래 CRAFT)는 주운 것을 써서 쉼터 가구를 얻는다. 쓴 수와 만든 수만 이 기록에 적는다.
// three.js 를 부르지 않는다.
import { FOREST_DISCOVERIES, GATHER_SPOTS, TRAIL_GATHER_SPOTS, discoveryForDay, discoverySiteForDay, seededRandom } from './forest.js';
import { PARTS } from './parts.js';
import { weatherOfBlock, WEATHER_BLOCK_HOURS, BLOCKS_PER_DAY } from './weather.js';
import { seasonOfDay } from './season.js';
import { validate as houseValidate, apply as houseApply, derive as houseDerive } from './state.js'; // 집 규칙
import { addGift, copyGifts, giftCount, giftSpend, giftedOn, giftsFit, knownNeighbor, trimGifts } from './gifts.js'; // 주민에게 건넨 것의 셈
import { copyTraded, isTradeStep, tradeApply, tradeCheck, tradedFits, tradedNet, trimTraded } from './trade-log.js';
import { amount, countsHold, priceOf, sellCount, trimSold } from './market.js'; // 장터의 셈

// 크기(cm). 같은 것이라도 크기가 달라, 더 큰 것을 찾으러 다닐 이유가 된다(2026-11-24 사용자 결정)
export const GATHER = Object.freeze({
  pinecone: Object.freeze({ label: '솔방울', min: 3, max: 12, unit: '개' }),
  mushroom: Object.freeze({ label: '작은 버섯', min: 2, max: 8, unit: '개' }),
  feather: Object.freeze({ label: '새 깃털', min: 6, max: 24, unit: '개' }),
});
export const GATHER_ORDER = FOREST_DISCOVERIES.map((d) => d.id);
// 만들기 (2026-12-06 사용자 결정 "재료를 써서 만듦"). 주운 것을 써서 공동 쉼터에 놓는 가구를 만든다.
// cost 는 한 개를 만드는 데 드는 주운 것의 수다. 만든 가구의 모양은 craft-model.js, 놓는 규칙은 shelter-state.js 에 있다.
// 쉼터(Firebase)에는 놓은 가구의 종류만 간다. 이 기록의 수는 기기 안에만 있다(AGENTS.md 규칙 6)
export const CRAFT = Object.freeze({
  campfire: Object.freeze({ label: '모닥불', cost: Object.freeze({ pinecone: 4 }) }),
  mushroom_lamp: Object.freeze({ label: '버섯 등불', cost: Object.freeze({ mushroom: 3 }) }),
});
export const CRAFT_ORDER = Object.freeze(Object.keys(CRAFT));
export const DAILY_FINDS = 6; // 한 시간대에 숲에 놓이는 보통 주울 거리 수
export const DAILY_TRAIL_FINDS = 4; // 한 시간대에 쉼터로 가는 숲길에 놓이는 수(2026-12-01, 10곳 가운데)
// 다시 놓이는 간격(시간). 하루를 이만큼씩 나눈 시간대마다 새로 놓인다. 바꾸면 이 값 하나만 바꾼다
export const SLOT_HOURS = 3;
export const SLOTS = 24 / SLOT_HOURS;
export const SPECIAL_ID = 'special';
const SPECIAL_FROM = 0.85; // 보통 것은 크기 범위의 이만큼까지, 오늘의 발견은 그 위
// 이만큼 가까이 가면 줍는다. 오늘의 발견은 지금까지처럼 조금 더 멀리서(숲 연출의 발견하는 순간)
export const PICK_RADIUS = 0.8;
export const SPECIAL_RADIUS = 1.3;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// 달력에 있는 날짜인가 (2026-13-01, 2026-02-30 은 아니다). 모양만 보면 뒤에서 예외가 난다(PR #41 GPT 검토 3)
export const validDay = (day) => typeof day === 'string' && DAY.test(day) && Number.isFinite(Date.parse(`${day}T00:00:00Z`)) &&
  new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
const round1 = (v) => Math.round(v * 10) / 10;

// 한국 시각으로 몇째 날, 몇째 시간대인가. 한국은 서머타임이 없어 9시간을 더하면 된다
export function kstSlot(date = new Date()) {
  const t = new Date(date.getTime() + 9 * 3600 * 1000);
  return { day: t.toISOString().slice(0, 10), slot: Math.floor(t.getUTCHours() / SLOT_HOURS) };
}
// 다음 시간대가 시작하는 한국 시각(시). 마지막 시간대 다음은 0(자정)
export const nextSlotHour = (slot) => ((slot + 1) * SLOT_HOURS) % 24;
const validSlot = (slot) => Number.isInteger(slot) && slot >= 0 && slot < SLOTS;

// 오늘의 발견: 금빛 고리 자리. 하루 내내 같고, 언제나 그날 같은 종류의 보통 것보다 크다(크기 범위의 위쪽 15%)
const specials = new Map();
export function specialForDay(day) {
  if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다');
  if (specials.has(day)) return specials.get(day);
  const rand = seededRandom((dayNumber(day) * 2654435761 + 0x5eed) >>> 0);
  const kind = discoveryForDay(day).id;
  const { min, max } = GATHER[kind];
  const site = discoverySiteForDay(day);
  const out = Object.freeze({ id: SPECIAL_ID, x: site.x, z: site.z, kind, size: round1(min + (max - min) * (SPECIAL_FROM + 0.01 + (0.99 - SPECIAL_FROM) * rand())), special: true });
  specials.set(day, out);
  return out;
}

// ---- 때에 따라 더 많이 놓이는 것 (14단계, 2026-12-23) ----
// 이른 아침(3~9시)과 비 오는 시간대에는 작은 버섯이, 맑은 한낮(9~15시)에는 새 깃털이 더 많이 놓인다. 솔방울은 늘 같다.
// 게임 안의 규칙이다. 몫은 평소 셋 가운데 하나(33%)에서 47%쯤이 되고, 다른 둘은 26%쯤으로 줄 뿐 어느 때에도 모두 놓인다
// (계절의 배수 GATHER_SEASONS 까지 곱하면 한 종류의 몫은 21%에서 57%쯤 사이다).
// 시간대의 날씨는 그 시간대 한가운데(시작하고 1시간 반 뒤)의 날씨(weather.js)다. 날씨는 두 시간, 채집은 세 시간씩 끊기므로
// 화면에 보이는 비와 늘 같지는 않다(세 시간 가운데 적어도 두 시간은 같다. 독립 검토 2026-12-23: 시작하는 때의 날씨를 쓰면
// 한 시간만 같은 시간대가 절반이었다). 날짜와 시간대만으로 정하므로 모두에게 같고,
// 확인용 주소(?weather=)는 따르지 않는다(주울 때의 검증이 같은 답을 내야 한다).
// 어느 배수도 붙지 않는 시간대(맑은 0~3시와 15~24시)에는 전과 같은 종류가 놓인다
export const GATHER_MORE = 1.8;
export const EARLY_SLOTS = Object.freeze([1, 2]); // 3~9시
export const MIDDAY_SLOTS = Object.freeze([3, 4]); // 9~15시
export function slotWeather(day, slot) {
  if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다');
  if (!validSlot(slot)) throw new TypeError('시간대가 맞지 않습니다');
  return weatherOfBlock(dayNumber(day) * BLOCKS_PER_DAY + Math.floor((slot + 0.5) * SLOT_HOURS / WEATHER_BLOCK_HOURS));
}
// 계절을 타는 주울 거리(2026-12-24, 14단계의 마지막 묶음). 그 날의 계절(season.js, 한국 날짜의 한 주)에 따라 무게에 이만큼을 곱한다:
// 봄에는 새 깃털, 가을에는 작은 버섯, 겨울에는 솔방울이 더 많이 놓인다. 여름에는 곱하지 않는다(계절이 생기기 전과 같다).
// 시간대·비의 무게와 곱해도 한 종류의 몫은 60%를 넘지 않고, 어느 계절에도 모두 놓인다(단위 시험이 본다).
// 날짜만으로 정하므로 모두에게 같고, 확인용 주소(?season=)는 따르지 않는다(날씨와 같은 까닭: 주울 때의 검증이 같은 답을 내야 한다)
export const GATHER_SEASONS = Object.freeze({
  spring: Object.freeze({ feather: 1.5 }),
  autumn: Object.freeze({ mushroom: 1.5 }),
  winter: Object.freeze({ pinecone: 1.8 }),
});
export const daySeason = (day) => { if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다'); return seasonOfDay(dayNumber(day)).id; };
// 그 시간대에 종류마다 놓이는 무게. season 을 주지 않으면 계절을 곱하지 않는다
export function gatherWeights(slot, weather = 'clear', season = null) {
  const rain = weather === 'rain', w = Object.fromEntries(GATHER_ORDER.map((kind) => [kind, 1])); // 종류가 늘어도 무게 1에서 시작한다
  if (EARLY_SLOTS.includes(slot) || rain) w.mushroom = GATHER_MORE;
  if (MIDDAY_SLOTS.includes(slot) && !rain) w.feather = GATHER_MORE;
  const more = typeof season === 'string' && Object.prototype.hasOwnProperty.call(GATHER_SEASONS, season) ? GATHER_SEASONS[season] : null;
  if (more) for (const kind of GATHER_ORDER) if (Object.prototype.hasOwnProperty.call(more, kind)) w[kind] *= more[kind];
  return w;
}
// 그 시간대에 그 종류가 놓이는 몫(0~1)
export function gatherShare(kind, slot, weather = 'clear', season = null) {
  const w = gatherWeights(slot, weather, season);
  return Object.prototype.hasOwnProperty.call(w, kind) ? w[kind] / GATHER_ORDER.reduce((s, k) => s + w[k], 0) : 0;
}
// 주사위(0 이상 1 미만) 하나로 종류를 고른다. 무게가 모두 같으면 전의 고르기(셋으로 나눈 칸)와 같다
export function gatherKind(roll, slot, weather = 'clear', season = null) {
  const w = gatherWeights(slot, weather, season), total = GATHER_ORDER.reduce((s, k) => s + w[k], 0);
  let t = (Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 1 - 1e-12) : 0) * total;
  for (const kind of GATHER_ORDER) { if (t < w[kind]) return kind; t -= w[kind]; }
  return GATHER_ORDER[GATHER_ORDER.length - 1];
}
// 수첩에 적는 글. 주워 본 것에만 보인다(fishing-ui.js). 때를 가리지 않는 것은 빈 글
// 겨울에는 비 대신 눈이 오므로(season.js) "비나 눈"이라고 적는다. 계절의 몫(GATHER_SEASONS)은 적지 않는다
const GATHER_WHEN = Object.freeze({ mushroom: '이른 아침과 비나 눈이 올 때 더 많이 놓입니다', feather: '맑은 한낮에 더 많이 놓입니다' });
export const gatherWhen = (kind) => (Object.prototype.hasOwnProperty.call(GATHER_WHEN, kind) ? GATHER_WHEN[kind] : '');

// 그 날 그 시간대에 숲에 놓이는 것들. [{ id, x, z, kind, size, special }]. 숲의 보통 것 6개, 쉼터로 가는 숲길의 4개, 오늘의 발견.
// 보통 것의 id 는 "시간대:s자리"(숲)와 "시간대:t자리"(숲길)라서 시간대마다 다르다. 같은 날·시간대면 늘 같은 답이다.
// 숲길 것은 따로 섞어 뽑는다. 숲길이 생기기 전과 같은 날·시간대에 숲의 것은 같은 자리·종류·크기다
const cache = new Map();
export function findsForDay(day, slot) {
  if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다');
  if (!validSlot(slot)) throw new TypeError('시간대가 맞지 않습니다');
  const key = `${day}#${slot}`;
  if (cache.has(key)) return cache.get(key);
  const rand = seededRandom(((dayNumber(day) * SLOTS + slot) * 2654435761 + 0x9a7e) >>> 0);
  const weather = slotWeather(day, slot), season = daySeason(day);
  const order = GATHER_SPOTS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const finds = order.slice(0, DAILY_FINDS).sort((a, b) => a - b).map((i) => {
    const kind = gatherKind(rand(), slot, weather, season);
    const { min, max } = GATHER[kind];
    // 작은 것이 흔하고 큰 것은 드물다. 보통 것은 크기 범위의 85%까지만 나온다(그 위는 오늘의 발견)
    const size = round1(min + (max - min) * SPECIAL_FROM * rand() ** 1.6);
    return Object.freeze({ id: `${slot}:s${i}`, ...GATHER_SPOTS[i], kind, size, special: false });
  });
  const trailRand = seededRandom(((dayNumber(day) * SLOTS + slot) * 2654435761 + 0x7a11) >>> 0);
  const trailOrder = TRAIL_GATHER_SPOTS.map((_, i) => i);
  for (let i = trailOrder.length - 1; i > 0; i--) { const j = Math.floor(trailRand() * (i + 1)); [trailOrder[i], trailOrder[j]] = [trailOrder[j], trailOrder[i]]; }
  for (const i of trailOrder.slice(0, DAILY_TRAIL_FINDS).sort((a, b) => a - b)) {
    const kind = gatherKind(trailRand(), slot, weather, season);
    const { min, max } = GATHER[kind];
    const size = round1(min + (max - min) * SPECIAL_FROM * trailRand() ** 1.6);
    finds.push(Object.freeze({ id: `${slot}:t${i}`, ...TRAIL_GATHER_SPOTS[i], kind, size, special: false }));
  }
  finds.push(specialForDay(day));
  const out = Object.freeze(finds);
  cache.set(key, out);
  return out;
}
// id 로 그날의 주울 거리를 찾는다. 오늘의 발견이거나 "시간대:s자리"(숲)·"시간대:t자리"(쉼터로 가는 숲길) 꼴이어야 한다
export function findById(day, id) {
  if (!validDay(day) || typeof id !== 'string') return null;
  if (id === SPECIAL_ID) return specialForDay(day);
  const m = /^(\d+):[st]\d+$/.exec(id);
  const slot = m ? Number(m[1]) : -1;
  return validSlot(slot) ? findsForDay(day, slot).find((f) => f.id === id) || null : null;
}

// ---- 채집 기록 ----
// state = { version, log: { 종류: { best, first, count } }, day: 주운 자리를 적은 날 | null, picked: [그날 주운 것의 id],
//           spent: { 종류: 만드는 데 쓴 수 }, made: { 만든 것: 만든 수 },
//           gifts: { 주민: { items: { 종류: 건넨 수 }, last: 마지막으로 건넨 날 } } }  (0 인 항목은 적지 않는다)
// picked 는 날이 바뀌면 비운 것으로 본다(pickedOn). 시간대가 바뀌면 id 가 달라 새로 놓인 것은 주운 적이 없는 셈이다
// 2판(2026-11-25): 시간대마다 다시 놓이면서 보통 것의 id 가 "s자리"에서 "시간대:s자리"로 바뀌었다
// 3판(2026-12-01): 쉼터로 가는 숲길의 "시간대:t자리"가 생겼다. 2판 기록은 그대로 3판이다. 2판 게임이 3판 기록을 열면
// 모르는 id 를 손상으로 보지 않고 "더 새로운 판"으로 알아 저장을 멈추게 판 번호를 올렸다(AGENTS.md 규칙 6)
// 4판(2026-12-06): 만들기에 쓴 수(spent)와 만든 수(made)가 생겼다. 3판 기록은 둘을 비운 4판이다
// 5판(2026-12-23): 주민에게 건넨 것(gifts, gifts.js)이 생겼다. 4판 기록은 gifts 를 비운 5판이다. 가진 수는 건넨 수도 뺀 것이다
// 6판(2026-12-24): 장터에 판 수(sold)와 받은 잎전(earned)이 생겼다. 5판 기록은 둘을 비운 6판이다
// 7판(2026-12-24): 친구와 주고받은 것(traded, trade-log.js)이 생겼다. 6판 기록은 그것을 비운 7판이다
export const GATHER_VERSION = 7;
export function createGatherState() { return { version: GATHER_VERSION, log: {}, day: null, picked: [], spent: {}, made: {}, gifts: {}, sold: {}, earned: 0, traded: {} }; }
export const pickedOn = (state, day) => (state.day === day ? state.picked : []);

const knownKind = (kind) => typeof kind === 'string' && Object.prototype.hasOwnProperty.call(GATHER, kind);
const sizeFits = (kind, size) => Number.isFinite(size) && size >= GATHER[kind].min && size <= GATHER[kind].max;
function entryFits(kind, entry) {
  return !!entry && typeof entry === 'object' && sizeFits(kind, entry.best) &&
    validDay(entry.first) && Number.isInteger(entry.count) && entry.count >= 1;
}
const knownCraft = (item) => typeof item === 'string' && Object.prototype.hasOwnProperty.call(CRAFT, item);
const plainMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// 수를 적은 표: 아는 이름에 1 이상의 정수만 있다
const countsFit = (map, known) => plainMap(map) && Object.entries(map).every(([k, n]) => known(k) && Number.isSafeInteger(n) && n >= 1);
const sameCounts = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, n]) => b[k] === n);
// 만든 수({ 만든 것: 수 })에 든 주운 것의 수. 4판 기록에서 쓴 수(spent)는 늘 이것과 같다.
// 드는 수(CRAFT)를 바꾸려면 판을 올리고 옛 기록을 옮긴다. 이미 쓴 것을 새 값으로 다시 세지 않는다
export function craftSpend(made) {
  const out = {};
  for (const [item, n] of Object.entries(plainMap(made) ? made : {})) {
    if (!knownCraft(item)) continue;
    for (const [kind, need] of Object.entries(CRAFT[item].cost)) out[kind] = (out[kind] || 0) + need * n;
  }
  return out;
}
const countOf = (state, kind) => state.log?.[kind]?.count || 0;
// 줍거나 친구에게 받아 온 수(친구에게 보낸 것은 뺀다)
const hadCount = (state, kind) => countOf(state, kind) + tradedNet(state.traded, kind);
export const soldCount = (state, kind) => state?.sold?.[kind] || 0;
// 주민에게 건네거나 장터에 판 수
const goneOf = (state, kind) => giftCount(state?.gifts, kind) + soldCount(state, kind);
// 만드는 데 쓴 수까지 더한 것
const spentOf = (state, kind) => (state.spent?.[kind] || 0) + goneOf(state, kind);
function pickedFits(day, picked) {
  if (day === null) return Array.isArray(picked) && picked.length === 0;
  if (!validDay(day) || !Array.isArray(picked)) return false;
  return new Set(picked).size === picked.length && picked.every((id) => findById(day, id));
}

export function validate(state, cmd) {
  switch (cmd?.type) {
    case 'pick': {
      // 명령에는 날짜와 자리만 있다. 종류와 크기는 규칙이 날짜로 정하므로 지어낼 수 없다
      if (!validDay(cmd.day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
      if (!findById(cmd.day, cmd.id)) return { ok: false, reason: '그날 그 자리에는 주울 것이 없습니다' };
      if (pickedOn(state, cmd.day).includes(cmd.id)) return { ok: false, reason: '이미 주웠습니다' };
      return { ok: true };
    }
    case 'setGatherEntry':
      if (!knownKind(cmd.kind)) return { ok: false, reason: '모르는 것입니다' };
      if (cmd.entry !== null && !entryFits(cmd.kind, cmd.entry)) return { ok: false, reason: '기록이 맞지 않습니다' };
      if ('day' in cmd && !pickedFits(cmd.day, cmd.picked)) return { ok: false, reason: '주운 자리 기록이 맞지 않습니다' };
      // 이미 만드는 데 쓴 것보다 적게 고칠 수 없다(쓴 뒤의 줍기를 되돌리는 경우)
      if ((cmd.entry?.count || 0) + tradedNet(state.traded, cmd.kind) < spentOf(state, cmd.kind)) return { ok: false, reason: '만드는 데 쓰거나 건넨 수보다 적게 고칠 수 없습니다' };
      return { ok: true };
    case 'craft': {
      // 명령에는 만들 것만 있다. 드는 수는 규칙(CRAFT)이 정한다
      if (!knownCraft(cmd.item)) return { ok: false, reason: '만들 수 없는 것입니다' };
      for (const [kind, need] of Object.entries(CRAFT[cmd.item].cost)) {
        const have = hadCount(state, kind) - spentOf(state, kind);
        if (have < need) return { ok: false, reason: `${GATHER[kind].label}이 ${need}개 필요합니다 (가진 것 ${Math.max(0, have)}개)` };
      }
      return { ok: true };
    }
    case 'setCrafted':
      if (!countsFit(cmd.spent, knownKind) || !countsFit(cmd.made, knownCraft)) return { ok: false, reason: '만들기 기록이 맞지 않습니다' };
      if (Object.entries(cmd.spent).some(([kind, n]) => n + goneOf(state, kind) > hadCount(state, kind))) return { ok: false, reason: '주운 수보다 많이 쓴 기록입니다' };
      // 쓴 수는 만든 것에 든 수와 같아야 한다(2026-12-07 GPT 검토: 쓰지 않고 만든 기록이 받아들여졌다)
      if (!sameCounts(cmd.spent, craftSpend(cmd.made))) return { ok: false, reason: '쓴 수와 만든 수가 맞지 않습니다' };
      return { ok: true };
    case 'give': {
      // 명령에는 받는 주민, 건넬 것, 날짜, 집에 놓인 수(placed)가 있다. 건네는 수는 늘 하나다
      const check = giveCheck(state, cmd.who, cmd.id, cmd.day, cmd.placed ?? null);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'setGifts':
      if (!giftsFit(cmd.gifts, knownKind)) return { ok: false, reason: '주민에게 건넨 기록이 맞지 않습니다' };
      if (Object.entries(giftSpend(cmd.gifts)).some(([kind, n]) => n + (state.spent?.[kind] || 0) + soldCount(state, kind) > hadCount(state, kind))) return { ok: false, reason: '가진 수보다 많이 건넨 기록입니다' };
      return { ok: true };
    case 'sell': {
      // 명령에는 팔 것과 수, 날짜, 집에 놓인 수(placed)가 있다. 값은 규칙(market.js)이 날짜로 정한다
      const check = sellCheck(state, cmd.id, cmd.n, cmd.day, cmd.placed ?? null);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'setSales':
      if (!countsHold(cmd.sold, knownKind) || !amount(cmd.earned)) return { ok: false, reason: '장터 기록이 맞지 않습니다' };
      if (Object.entries(cmd.sold).some(([kind, n]) => n + (state.spent?.[kind] || 0) + giftCount(state.gifts, kind) > hadCount(state, kind))) return { ok: false, reason: '가진 수보다 많이 판 기록입니다' };
      return { ok: true };
    case 'tradeOut': case 'tradeBack': case 'tradeIn':
      // 친구와 주고받기. 집에 놓아 둔 것(placed)은 내보내지 못한다
      if (cmd.placed != null && !Object.values(cmd.placed).every(amount)) return { ok: false, reason: '집에 놓은 수가 맞지 않습니다' };
      return tradeCheck(state.traded, cmd, knownKind, (kind) => hadCount(state, kind) - spentOf(state, kind) - (cmd.placed?.[kind] || 0));
    case 'setTraded':
      if (!tradedFits(cmd.traded, knownKind) || GATHER_ORDER.some((kind) => countOf(state, kind) + tradedNet(cmd.traded, kind) < spentOf(state, kind))) return { ok: false, reason: '친구와 주고받은 기록이 맞지 않습니다' };
      return { ok: true };
    case 'setPicked':
      if (!pickedFits(cmd.day, cmd.picked)) return { ok: false, reason: '주운 자리 기록이 맞지 않습니다' };
      return { ok: true };
    default:
      return { ok: false, reason: '모르는 명령입니다' };
  }
}

// 명령을 적용한 새 상태를 돌려준다. 받은 상태는 고치지 않는다
export function apply(state, cmd) {
  const log = { ...state.log };
  let { day, picked } = state;
  let spent = { ...(state.spent || {}) }, made = { ...(state.made || {}) }, gifts = state.gifts || {}, sold = { ...(state.sold || {}) }, earned = state.earned || 0, traded = state.traded || {};
  if (isTradeStep(cmd.type)) {
    traded = tradeApply(traded, cmd);
  } else if (cmd.type === 'setTraded') {
    traded = copyTraded(cmd.traded);
  } else if (cmd.type === 'pick') {
    const find = findById(cmd.day, cmd.id);
    const was = log[find.kind];
    log[find.kind] = was
      ? { best: Math.max(was.best, find.size), first: was.first, count: was.count + 1 }
      : { best: find.size, first: cmd.day, count: 1 };
    picked = [...pickedOn(state, cmd.day), cmd.id];
    day = cmd.day;
  } else if (cmd.type === 'setGatherEntry') {
    if (cmd.entry) log[cmd.kind] = { ...cmd.entry }; else delete log[cmd.kind];
    if ('day' in cmd) { day = cmd.day; picked = [...cmd.picked]; }
  } else if (cmd.type === 'setPicked') {
    day = cmd.day; picked = [...cmd.picked];
  } else if (cmd.type === 'craft') {
    for (const [kind, need] of Object.entries(CRAFT[cmd.item].cost)) spent[kind] = (spent[kind] || 0) + need;
    made[cmd.item] = (made[cmd.item] || 0) + 1;
  } else if (cmd.type === 'setCrafted') {
    spent = { ...cmd.spent }; made = { ...cmd.made };
  } else if (cmd.type === 'give') {
    gifts = addGift(gifts, cmd.who, cmd.id, cmd.day);
  } else if (cmd.type === 'setGifts') {
    gifts = copyGifts(cmd.gifts);
  } else if (cmd.type === 'sell') {
    sold[cmd.id] = (sold[cmd.id] || 0) + cmd.n; earned += priceOf(cmd.id, cmd.day) * cmd.n;
  } else if (cmd.type === 'setSales') {
    sold = { ...cmd.sold }; earned = cmd.earned;
  }
  return { ...state, log, day, picked, spent, made, gifts, sold, earned, traded };
}

// 명령을 되돌리는 명령. 적용하기 전의 상태로 구한다
export function inverseOf(state, cmd) {
  if (cmd.type === 'pick') {
    const kind = findById(cmd.day, cmd.id).kind;
    const was = state.log[kind];
    return { type: 'setGatherEntry', kind, entry: was ? { ...was } : null, day: state.day, picked: [...state.picked] };
  }
  if (cmd.type === 'setGatherEntry') {
    const was = state.log[cmd.kind];
    const back = { type: 'setGatherEntry', kind: cmd.kind, entry: was ? { ...was } : null };
    return 'day' in cmd ? { ...back, day: state.day, picked: [...state.picked] } : back;
  }
  // 만들기를 되돌리면 쓴 수와 만든 수가 만들기 전으로 돌아간다
  if (cmd.type === 'craft' || cmd.type === 'setCrafted') return { type: 'setCrafted', spent: { ...(state.spent || {}) }, made: { ...(state.made || {}) } };
  if (cmd.type === 'give' || cmd.type === 'setGifts') return { type: 'setGifts', gifts: copyGifts(state.gifts) };
  if (cmd.type === 'sell' || cmd.type === 'setSales') return { type: 'setSales', sold: { ...(state.sold || {}) }, earned: state.earned || 0 };
  if (isTradeStep(cmd.type) || cmd.type === 'setTraded') return { type: 'setTraded', traded: copyTraded(state.traded) };
  return { type: 'setPicked', day: state.day, picked: [...state.picked] };
}

export function createGatherStore(initial = createGatherState()) {
  let state = initial;
  const listeners = new Set();
  return {
    get state() { return state; },
    can: (cmd) => validate(state, cmd),
    // 검증하고 적용한다. 통과하면 되돌리는 명령(inverse)도 돌려준다
    dispatch(cmd) {
      const result = validate(state, cmd);
      if (!result.ok) return result;
      const inverse = inverseOf(state, cmd);
      state = apply(state, cmd);
      for (const fn of listeners) fn(cmd);
      return { ok: true, inverse };
    },
    // 다른 탭이 저장한 기록으로 바꾼다
    replace(next) { state = next; for (const fn of listeners) fn({ type: 'replace' }); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

// ---- 저장 ----
export const GATHER_KEY = 'maeul:gathering';
// 형식을 바꾸면 GATHER_VERSION 을 올리고 여기에 변환을 더한다. MIGRATIONS[1] 은 1판을 2판으로 바꾼다
const MIGRATIONS = {
  // 1판은 미리 보기(Claude 게시 주소 판 35·36)에만 있었다. 종류별 기록은 그대로 두고, 그날 주운 자리는 id 꼴이 달라 비운다
  1: (data) => ({ ...data, version: 2, day: null, picked: [] }),
  // 2판의 id("시간대:s자리")는 3판에서도 같다
  2: (data) => ({ ...data, version: 3 }),
  // 3판에는 만들기가 없었다. 쓴 것도 만든 것도 없는 4판이다
  3: (data) => ({ ...data, version: 4, spent: {}, made: {} }),
  4: (data) => ({ ...data, version: 5, gifts: {} }),
  5: (data) => ({ ...data, version: 6, sold: {}, earned: 0 }),
  6: (data) => ({ ...data, version: 7, traded: {} }),
};

export function serializeGather(state) {
  return JSON.stringify({ format: 'gather-log', version: GATHER_VERSION, log: state.log, day: state.day, picked: state.picked, spent: state.spent || {}, made: state.made || {}, gifts: state.gifts || {}, sold: state.sold || {}, earned: state.earned || 0, traded: state.traded || {} });
}

// 글자를 기록으로 되읽는다. 지금 규칙에 맞지 않는 항목은 명령으로 다시 넣어 보며 걸러 낸다
export function parseGather(text) {
  // 어떤 글자가 와도 예외로 끝나지 않는다. 읽지 못하면 실패를 돌려주고, 저장소가 손상본을 옆에 남긴다
  try { return readGather(text); } catch { return { ok: false, reason: '채집 기록을 읽을 수 없습니다' }; }
}
function readGather(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, reason: '채집 기록을 읽을 수 없습니다' }; }
  if (!data || data.format !== 'gather-log' || typeof data.log !== 'object' || data.log === null) {
    return { ok: false, reason: '채집 기록의 형식이 다릅니다' };
  }
  let version = Number(data.version) || 0;
  if (version > GATHER_VERSION) return { ok: false, newer: true, reason: '더 새로운 판에서 저장한 채집 기록이라 읽을 수 없습니다' };
  while (version < GATHER_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, reason: `${version}판 채집 기록을 바꾸는 방법이 없습니다` };
    data = step(data);
    version++;
  }
  const store = createGatherStore();
  let dropped = 0;
  for (const [kind, entry] of Object.entries(data.log)) {
    if (!store.dispatch({ type: 'setGatherEntry', kind, entry }).ok) dropped++;
  }
  // 주운 자리가 맞지 않으면 아는 자리만 남긴다(놓이는 자리 규칙이 바뀌어 모르는 id 가 섞인 기록, 예: 숲길 자리를 늘이기 전
  // 미리 보기에서 주운 것. PR #58 GPT 검토). 그래도 맞지 않으면 그날 것만 비운다. 종류별 기록은 남는다
  if (data.day !== undefined && data.day !== null && !store.dispatch({ type: 'setPicked', day: data.day, picked: data.picked }).ok) {
    const known = Array.isArray(data.picked) ? [...new Set(data.picked)].filter((id) => findById(data.day, id)) : [];
    if (known.length && store.dispatch({ type: 'setPicked', day: data.day, picked: known }).ok) dropped += data.picked.length - known.length;
    else dropped++;
  }
  // 친구와 주고받은 것: 주운 것보다 많이 내보낸 기록은 뒤의 것부터 뺀다. 아래의 셈은 주고받은 합까지 더한 수로 한다
  const deals = trimTraded(data.traded, knownKind, (kind) => countOf(store.state, kind));
  if (!store.dispatch({ type: 'setTraded', traded: deals.traded }).ok) dropped++;
  dropped += deals.dropped;
  // 만들기 기록이 맞지 않으면 만든 수를 믿고 쓴 수를 그에 맞춘다(쓴 수만 빠졌거나 틀린 기록에서 만든 것을 잃지 않게).
  // 주운 수로 치를 수 없는 만큼은 만든 수에서 뺀다. 주운 적 없는 것으로 만든 기록은 있을 수 없기 때문이다.
  // 쉼터에 이미 놓인 가구는 서버에 있어 지워지지 않는다. 고쳐 읽었으면 repaired 로 알리고, 저장기가 원문을 따로 남긴다
  // (2026-12-07 GPT 검토: 쓴 수 없이 만든 수만 있는 기록이 그대로 읽혔다)
  const spent = data.spent ?? {}, made = data.made ?? {};
  let repaired = false;
  if (!store.dispatch({ type: 'setCrafted', spent, made }).ok) {
    const kept = {};
    for (const item of CRAFT_ORDER) {
      let n = plainMap(made) && Number.isSafeInteger(made[item]) && made[item] >= 1 ? made[item] : 0;
      const used = craftSpend(kept);
      for (const [kind, need] of Object.entries(CRAFT[item].cost)) n = Math.min(n, Math.floor((hadCount(store.state, kind) - (used[kind] || 0)) / need));
      if (n >= 1) kept[item] = n;
    }
    store.dispatch({ type: 'setCrafted', spent: craftSpend(kept), made: kept });
    dropped++; repaired = true;
  }
  // 주민에게 건넨 것: 만들고 남은 수로 감당되는 만큼만 남긴다
  const trimmed = trimGifts(data.gifts, knownKind, (kind) => hadCount(store.state, kind) - (store.state.spent[kind] || 0));
  if (!store.dispatch({ type: 'setGifts', gifts: trimmed.gifts }).ok) dropped++;
  dropped += trimmed.dropped;
  // 장터에서 판 것: 다른 데 쓰고 남은 수로 감당되는 만큼만 남긴다. 받은 잎전은 그대로 둔다
  const sales = trimSold(data.sold, knownKind, (kind) => hadCount(store.state, kind) - spentOf(store.state, kind));
  if (data.earned != null && !amount(data.earned)) dropped++;
  if (!store.dispatch({ type: 'setSales', sold: sales.sold, earned: amount(data.earned) ? data.earned : 0 }).ok) dropped++;
  dropped += sales.dropped;
  return repaired ? { ok: true, state: store.state, dropped, repaired } : { ok: true, state: store.state, dropped };
}

function isNewerRecord(text) {
  try { const data = JSON.parse(text); return data?.format === 'gather-log' && Number(data.version) > GATHER_VERSION; } catch { return false; }
}

// 저장소 하나에 읽고 쓴다. 낚시 기록(fishing.js createFishingSaver)과 같은 규칙이다.
// 읽지 못한 기록은 지우지 않고 옆(:broken)에 남긴다. 더 새로운 판의 기록은 읽지도 덮어쓰지도 않는다
export function createGatherSaver(storage, key = GATHER_KEY) {
  return {
    available: !!storage,
    load() {
      if (!storage) return null;
      let text = null;
      try { text = storage.getItem(key); } catch { return null; }
      if (text === null) return { ok: true, state: createGatherState(), dropped: 0 };
      const result = parseGather(text);
      if (!result.ok && !result.newer) {
        try { if (storage.getItem(`${key}:broken`) === null) storage.setItem(`${key}:broken`, text); } catch { /* 남기지 못해도 계속한다 */ }
      }
      // 만들기 기록을 고쳐 읽었으면 원문을 따로 남긴다(처음 한 번). 고친 기록은 다음 저장 때 적힌다
      if (result.ok && result.repaired) {
        try { if (storage.getItem(`${key}:crafted`) === null) storage.setItem(`${key}:crafted`, text); } catch { /* 남기지 못해도 계속한다 */ }
      }
      return result;
    },
    save(state) {
      if (!storage) return false;
      try {
        const now = storage.getItem(key);
        if (now !== null && isNewerRecord(now)) return false;
        storage.setItem(key, serializeGather(state));
        return true;
      } catch { return false; }
    },
    newerStored() {
      if (!storage) return false;
      try { const now = storage.getItem(key); return now !== null && isNewerRecord(now); } catch { return false; }
    },
  };
}

// ---- 집에 놓기 (4단계, 2026-11-25 사용자 결정) ----
// 가진 수는 채집 기록의 종류별 count(주운 수)다. 놓을 수 있는 수는 "가진 수 − 집에 놓인 수"로 센다(GPT 제안, 이슈 #4 글 107).
// 놓아도 채집 기록은 줄지 않는다. 치우면 다시 놓을 수 있다. 두 저장(집, 채집 기록)을 따로 늘리고 줄이지 않는다.
// 이 제한은 놓는 사람의 새 조작(history.js guard)에서만 본다. 되돌리기·다시 하기는 이미 있었던 상태로 돌아가므로 막지 않는다. 집 규칙(state.js)에 두면 불러오기·공유 링크·친구 집 구경에서
// 이미 놓인 것이 지워진다. 그래서 가진 것보다 많이 놓인 집(가져온 친구 집 등)은 그대로 두고, 더 놓지만 못하게 한다
const foundKind = (part) => (typeof part === 'string' && Object.prototype.hasOwnProperty.call(PARTS, part) ? PARTS[part].found || null : null);
const zeroCounts = () => Object.fromEntries(GATHER_ORDER.map((k) => [k, 0]));

// 집 전체(마당과 방)에 놓인 주운 것의 수
export function placedFound(house) {
  const out = zeroCounts();
  for (const space of Object.values(house?.spaces || {})) {
    for (const obj of Object.values(space?.objects || {})) { const k = foundKind(obj?.part); if (k) out[k]++; }
  }
  return out;
}
// 가진 수 (지금까지 주운 수 − 만드는 데 쓴 수 − 주민에게 건넨 수 − 판 수)
export function ownedFound(gather) {
  const out = zeroCounts();
  for (const k of GATHER_ORDER) out[k] = Math.max(0, (gather?.log?.[k]?.count || 0) + tradedNet(gather?.traded, k) - (gather?.spent?.[k] || 0) - goneOf(gather, k));
  return out;
}
// 만드는 데 쓴 수
export function spentFound(gather) {
  const out = zeroCounts();
  for (const k of GATHER_ORDER) out[k] = gather?.spent?.[k] || 0;
  return out;
}
// 주민에게 그것 하나를 건넬 수 있는가(15단계). 주민마다 하루에 하나다. 집에 놓아 둔 것(placed)은 건네지 못한다
export function giveCheck(gather, who, kind, day, placed = null) {
  if (!knownNeighbor(who)) return { ok: false, reason: '모르는 주민입니다' };
  if (!knownKind(kind)) return { ok: false, reason: '건넬 수 없는 것입니다' };
  if (!validDay(day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
  if (giftedOn(gather?.gifts, who, day)) return { ok: false, again: true, reason: '오늘은 이미 건넸습니다' };
  if (ownedFound(gather)[kind] - (placed?.[kind] || 0) < 1) return { ok: false, reason: `건넬 수 있는 ${GATHER[kind].label} 없음` };
  return { ok: true };
}
// 장터에서 그것을 n 개 팔 수 있는가. 받을 잎전(coins)도 알린다. 집에 놓아 둔 것(placed)은 팔지 못한다
export function sellCheck(gather, kind, n, day, placed = null) {
  if (!knownKind(kind)) return { ok: false, reason: '팔 수 없는 것입니다' };
  if (!sellCount(n)) return { ok: false, reason: '수가 맞지 않습니다' };
  if (!validDay(day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
  if (!amount(placed?.[kind] ?? 0)) return { ok: false, reason: '집에 놓은 수가 맞지 않습니다' };
  const have = Math.max(0, ownedFound(gather)[kind] - (placed?.[kind] || 0));
  if (!amount((gather?.earned || 0) + priceOf(kind, day) * n)) return { ok: false, reason: '잎전을 더 받을 수 없습니다' };
  return have < n ? { ok: false, reason: `팔 수 있는 ${GATHER[kind].label} ${have}${GATHER[kind].unit}` } : { ok: true, coins: priceOf(kind, day) * n };
}
// 만든 수
export const madeCount = (gather, item) => gather?.made?.[item] || 0;
// 지금 만들 수 있는가. 집에 놓아 둔 것(placed)은 쓰지 못한다. 모자라면 종류마다 모자란 수(lack)를 함께 돌려준다
export function craftCheck(gather, item, placed = null) {
  if (!knownCraft(item)) return { ok: false, reason: '만들 수 없는 것입니다', lack: {} };
  const owned = ownedFound(gather), lack = {};
  for (const [kind, need] of Object.entries(CRAFT[item].cost)) {
    const free = Math.max(0, owned[kind] - (placed?.[kind] || 0));
    if (free < need) lack[kind] = { need, free, placed: placed?.[kind] || 0 };
  }
  const short = Object.entries(lack);
  if (!short.length) return { ok: true, lack };
  const [kind, l] = short[0];
  const label = GATHER[kind].label;
  return { ok: false, lack, reason: l.placed > 0 && l.free + l.placed >= l.need
    ? `${label}이 ${l.need}개 필요합니다 · 집에 놓은 것을 치우면 쓸 수 있습니다 (쓸 수 있는 것 ${l.free}개)`
    : `${label}이 ${l.need}개 필요합니다 (쓸 수 있는 것 ${l.free}개) · 숲에서 주울 수 있습니다` };
}
// 만드는 데 드는 것을 한 줄로: "솔방울 4개"
export const craftCostText = (item) => Object.entries(CRAFT[item].cost).map(([kind, n]) => `${GATHER[kind].label} ${n}${GATHER[kind].unit}`).join(', ');
// 더 놓을 수 있는 수
export function availableFound(house, gather) {
  const placed = placedFound(house), owned = ownedFound(gather);
  return Object.fromEntries(GATHER_ORDER.map((k) => [k, Math.max(0, owned[k] - placed[k])]));
}
// 종류마다 가진 수·놓인 수·더 놓을 수 있는 수. 꾸미기 목록과 안내 줄이 함께 쓴다
export function foundCounts(house, gather) {
  const placed = placedFound(house), owned = ownedFound(gather);
  const spent = spentFound(gather);
  return Object.fromEntries(GATHER_ORDER.map((k) => [k, { owned: owned[k], placed: placed[k], available: Math.max(0, owned[k] - placed[k]), spent: spent[k] }]));
}
// 꾸미기 목록의 버튼 아래 줄. 휴대폰에서는 마우스를 올려 보는 설명(title)이 뜨지 않으므로 버튼에 바로 적는다.
// 0 은 "아직 주운 적 없음"과 "모두 놓음"을 가른다(PR #42 GPT 사용성 제안 1, 2026-11-26 사용자 결정 "가진 수 고쳐요")
export function foundShort({ owned, available, count = 0 }) {
  if (owned === 0) return count > 0 ? '남은 것 없음' : '아직 없음';
  return available === 0 ? '다 놓음' : `남은 ${available}개`;
}
// 그 버튼을 골랐을 때 안내 줄. 가진 수·놓인 수·더 놓을 수 있는 수를 모두 적는다
export function foundHint(kind, { owned, placed, available, count = 0 }) {
  const label = GATHER[kind].label;
  if (owned === 0) {
    if (count > 0 && placed === 0) return `주운 ${label}을 모두 썼습니다. 숲에서 더 주워 오세요.`;
    return placed === 0 ? `아직 주운 ${label}이 없습니다. 숲에서 주워 오세요.`
      : `이 집에 ${label} ${placed}개가 놓여 있지만 주운 것은 없습니다. 숲에서 주워 오면 더 놓을 수 있습니다.`;
  }
  if (placed === 0) return `가진 ${label} ${owned}개를 놓을 수 있습니다.`;
  if (placed > owned) return `놓인 ${label} ${placed}개가 가진 ${owned}개보다 많습니다. 더 놓으려면 숲에서 더 주워 와야 합니다.`;
  if (available === 0) return `가진 ${label} ${owned}개를 모두 놓았습니다.`;
  return `가진 ${label} ${owned}개 가운데 ${placed}개를 놓았습니다. ${available}개 더 놓을 수 있습니다.`;
}
// 새 조작으로 보낼 명령들이 가진 것보다 많이 놓게 되지 않는가. 집의 복사본에 명령을 차례대로 집 규칙(state.js validate → apply)으로
// 적용해 보고, 그 결과를 센다(PR #42 GPT 검토·재검토). 집 규칙에 막히는 명령은 건너뛴다. history.run 이 하는 것과 같으므로
// 같은 것을 두 번 치우거나, 실패한 놓기와 같은 id 로 다시 놓는 묶음도 실제로 놓일 수만큼 센다.
// 처음부터 가진 것보다 많이 놓인 집(가져온 친구 집 등)은 그보다 늘리지만 않으면 된다
// only(kind): 볼 종류를 가린다(아래 createFoundBackGuard)
export function checkFoundCommands(house, gather, cmds, only = null) {
  const list = Array.isArray(cmds) ? cmds : [];
  if (!house?.spaces) return { ok: true };
  // 주운 것을 놓거나 무엇을 치우는 명령이 없으면 셀 것이 없다(가구만 놓고 옮기는 조작은 그대로 보낸다)
  if (!list.some((c) => c?.type === 'removeObject' || (c?.type === 'placeObject' && foundKind(c.part)))) return { ok: true };
  const owned = ownedFound(gather);
  const start = placedFound(house);
  const trial = JSON.parse(JSON.stringify(house)); // 집 상태는 글자로 저장되는 데이터뿐이다
  let derived = houseDerive(trial);
  for (const cmd of list) {
    if (!houseValidate(trial, derived, cmd).ok) continue;
    houseApply(trial, derived, cmd);
    derived = houseDerive(trial);
  }
  const count = placedFound(trial);
  for (const k of GATHER_ORDER) {
    if (count[k] <= owned[k] || count[k] <= start[k] || (only && !only(k))) continue;
    const label = GATHER[k].label;
    return {
      ok: false,
      reason: owned[k] === 0 ? (gather?.log?.[k] ? `남은 ${label}이 없습니다. 숲에서 더 주워 오세요` : `${label}을 아직 주운 적이 없습니다. 숲에서 주워 오세요`)
        : `${label}을 더 놓으려면 숲에서 더 주워 와야 합니다 (가진 것 ${owned[k]}개, 놓인 것 ${start[k]}개)`,
    };
  }
  return { ok: true };
}

// 꾸미기의 되돌리기와 다시 하기에 거는 제한(history.js guardBack). 이번 접속에서 만들기에 쓰거나 건넨 종류만 본다:
// 치운 솔방울을 주민에게 건넨 뒤 되돌리면 건넨 것이 집에 다시 놓여 늘어난다. 쓴 적이 없는 종류는 예전처럼 막지 않는다.
// 돌려주는 것: { skip: 다시 놓을 수 없는 물건의 id 들, note: 알릴 글 }. 나머지는 그대로 되돌린다
export function createFoundBackGuard(gatherStore) {
  const used = (k) => spentFound(gatherStore.state)[k] + goneOf(gatherStore.state, k);
  const start = Object.fromEntries(GATHER_ORDER.map((k) => [k, used(k)]));
  return (house, cmds) => {
    const skip = [], labels = [], usedNow = GATHER_ORDER.filter((k) => used(k) > start[k]);
    for (const k of usedNow) {
      const left = () => cmds.filter((c) => !skip.includes(c.id));
      for (const cmd of [...cmds].reverse()) {
        if (cmd.type !== 'placeObject' || foundKind(cmd.part) !== k) continue; // 먼저 거른다: 아래 셈은 집 전체를 다시 보아 무겁다
        if (checkFoundCommands(house, gatherStore.state, left(), (x) => x === k).ok) break;
        skip.push(cmd.id); if (!labels.includes(GATHER[k].label)) labels.push(GATHER[k].label);
      }
    }
    return { skip, note: skip.length ? `쓰거나 보낸 ${labels.join(', ')} ${skip.length}개는 다시 놓지 않았습니다` : null };
  };
}
