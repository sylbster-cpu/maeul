// 초원의 작은 밭 (11단계 "공동생활 알파", 2026-12-16 사용자 결정: 밭은 초원 한쪽의 고정된 자리,
// 기록은 낚시·채집처럼 이 브라우저에 저장, 씨앗 채집 → 재배 → 수확 → 제작과 공동 쉼터에서 활용).
// 초원에 3시간마다(한국 시각 0·3·6…21시) 씨앗이 놓인다. 놓이는 자리와 종류는 날짜와 시간대만으로 정하므로 모두에게 같다.
// 주운 씨앗을 밭 여섯 칸에 심으면 실제 시간이 흘러 자라고, 다 자라면 거둔다. 게임을 닫아도 자란다.
// 기록을 바꾸는 것은 모두 명령을 거친다: validate → apply, 그리고 되돌리는 명령(inverseOf) (AGENTS.md 규칙 4).
// 기록은 집 저장·공유 링크·Firebase·채집 기록과 섞지 않고 따로 둔다(maeul:farming). three.js 를 부르지 않는다.
import { seededRandom } from './forest.js';
import { validDay, SLOT_HOURS } from './gathering.js';
import { FISH, WATERS } from './fishing.js'; // 물고기의 이름과 사는 물만 읽는다. 낚시 기록은 바꾸지 않는다
import { addGift, copyGifts, giftCount, giftSpend, giftedOn, giftsFit, knownNeighbor, trimGifts } from './gifts.js'; // 주민에게 건넨 것의 셈
import { copyTraded, isTradeStep, tradeApply, tradeCheck, tradedFits, tradedNet, trimTraded } from './trade-log.js';
import { SHOP, amount, buyCheck, countsHold, goodsHold, priceOf, sellCount, thanksHold, thanksReady, trimGoods, trimSold } from './market.js'; // 장터의 셈

// minutes: 심어서 거둘 수 있을 때까지의 실제 시간(분). weight: 씨앗이 놓일 때 그 종류가 나오는 비중
export const CROPS = Object.freeze({
  turnip: Object.freeze({ label: '순무', minutes: 10, unit: '개', weight: 3 }),
  strawberry: Object.freeze({ label: '딸기', minutes: 60, unit: '개', weight: 2 }),
  sunflower: Object.freeze({ label: '해바라기', minutes: 180, unit: '송이', weight: 1 }),
});
export const CROP_ORDER = Object.freeze(Object.keys(CROPS));
export const growMs = (crop) => CROPS[crop].minutes * 60000;

// 거둔 것으로 만드는 것(2026-12-16, 사용자 결정의 "수확 → 제작"). cost: 드는 작물과 수. 드는 수를 바꾸려면 판을 올리고 옛 기록을 옮긴다
// fish: 함께 드는 낚은 물고기와 수(2026-12-17 사용자 결정 "낚시와 농사 잇기"). 낚은 수는 낚시 기록에 있고 이 규칙은 그것을 건네받아 읽기만 한다.
// noShare: 공동 쉼터에 놓아도 씨앗을 나눠 주지 않는다(조림과 찜에는 씨앗이 없다). 앞의 넷은 집과 공동 쉼터에 놓는다(2026-12-19 사용자 결정 "조림 보완")
// homeOnly: 집에만 놓는다. 공동 쉼터의 가구 종류(shelter-state.js SHELTER_KINDS, firestore.rules 의 목록)에 없는 것에 붙인다.
// 지금은 붙은 것이 없다: 일곱 모두 집과 공동 쉼터에 놓는다(2026-12-22 사용자 결정, 운영 규칙 게시 뒤). 새로 만드는 것을 규칙 게시 전에 먼저 넣을 때 쓴다.
// 붕어찜(2026-12-22 사용자 결정 "붕어찜 추가", 13단계): 연못에서 낚은 물고기에도 쓸 곳이 생긴다. 드는 수는 Claude 가 정한 초기값이다
export const MAKES = Object.freeze({
  turnip_basket: Object.freeze({ label: '순무 바구니', cost: Object.freeze({ turnip: 3 }) }),
  berry_basket: Object.freeze({ label: '딸기 바구니', cost: Object.freeze({ strawberry: 2 }) }),
  sunflower_vase: Object.freeze({ label: '해바라기 화병', cost: Object.freeze({ sunflower: 1 }) }),
  mackerel_stew: Object.freeze({ label: '고등어 조림', cost: Object.freeze({ turnip: 2 }), fish: Object.freeze({ mackerel: 1 }), noShare: true }),
  crucian_stew: Object.freeze({ label: '붕어찜', cost: Object.freeze({ turnip: 2 }), fish: Object.freeze({ crucian: 1 }), noShare: true }),
  // 낚은 물고기만으로 만드는 것(2026-12-22 사용자 결정 "요리 추가 … 전부 다 하세요", 13단계 "각 생활만 즐겨도 성과가 남는다").
  // 밭을 가꾸지 않고 낚시만 해도 집에 놓을 것이 생긴다. 드는 작물이 없다(cost 가 비었다). 바다의 감성돔과 연못의 송사리를 하나씩 골랐다.
  // 드는 수는 Claude 가 정한 초기값이다: 드물게 낚이는 감성돔은 한 마리, 흔한 송사리는 세 마리
  porgy_grill: Object.freeze({ label: '감성돔 구이', cost: Object.freeze({}), fish: Object.freeze({ porgy: 1 }), noShare: true }),
  medaka_bowl: Object.freeze({ label: '송사리 어항', cost: Object.freeze({}), fish: Object.freeze({ medaka: 3 }), noShare: true }),
});
export const MAKE_ORDER = Object.freeze(Object.keys(MAKES));
// 거둔 작물 하나를 씨앗으로 돌리면 받는 씨앗 수(2026-12-20, 로드맵 13단계 "농사의 깊이"의 첫 조각. Claude 가 정한 초기값).
// 씨앗 주머니를 기다리지 않고도 밭을 이어 갈 수 있다. 거둔 것을 만드는 데 쓸지 씨앗으로 돌릴지는 고르는 사람의 몫이다
export const SEED_YIELD = 2;
// 공동 쉼터에 놓으면 친구가 씨앗을 나눠 받는 것(바구니 둘과 화병)
export const SHARE_MAKES = Object.freeze(MAKE_ORDER.filter((item) => !MAKES[item].noShare));
// 공동 쉼터에도 놓는 것(쉼터의 가구 종류다). 집에만 놓는 것은 쉼터에서 만들지도 놓지도 않는다
export const SHELTER_MAKES = Object.freeze(MAKE_ORDER.filter((item) => !MAKES[item].homeOnly));

// ---- 나눔 바구니 (2026-12-16 사용자 결정) ----
// 친구가 공동 쉼터에 놓은 바구니·화병에서 씨앗을 나눠 받는다. 받는 것은 그것을 만드는 데 든 작물의 씨앗 하나다.
// 바구니 하나에서 하루(한국 시각) 한 번, 하루에 SHARE_LIMIT 번까지 받는다. 놓은 사람의 것은 줄지 않는다.
// 받은 표시는 이 기록에만 적는다. 쉼터 서버에는 아무것도 보내지 않으므로 놓은 사람은 누가 받았는지 알 수 없다.
// 바구니는 "쉼터:표식:칸" 으로 가린다(shareKey). 어느 바구니가 무엇인지는 쉼터 화면이 알려 준다(규칙은 쉼터 서버를 모른다)
export const SHARE_LIMIT = 6;
const SHARE_KEY = /^[A-Za-z0-9]{20}:(tree|wind|star|moon):[0-5]$/;
export const shareKey = (room, mark, slot) => `${room}:${mark}:${slot}`;
export const shareCrop = (item) => (SHARE_MAKES.includes(item) ? Object.keys(MAKES[item].cost)[0] : null);

// ---- 자리 ----
// 밭: 초원 북쪽 가운데, 바위 터와 작은 나무 군락 사이. 흙 칸 여섯(앞줄 셋, 뒷줄 셋). 칸 위로 걸어 다닐 수 있다.
// stand 는 심거나 거둘 때 서는 자리다: 앞줄은 칸의 남쪽, 뒷줄은 북쪽
export const FARM = Object.freeze({ x: 46, z: -35.8, w: 5.6, d: 3.6 });
export const PLOT_SIZE = 1.2;
export const PLOTS = Object.freeze([-1.6, 0, 1.6].flatMap((dx) => [0.8, -0.8].map((dz) => [dx, dz]))
  .sort((a, b) => b[1] - a[1] || a[0] - b[0])
  .map(([dx, dz]) => Object.freeze({ x: FARM.x + dx, z: FARM.z + dz, stand: Object.freeze({ x: FARM.x + dx, z: FARM.z + dz + (dz > 0 ? 1.15 : -1.15) }) })));
// 씨앗이 놓일 수 있는 곳 열. 조건(초원 안, 막힌 것·흙길·곤충 자리·밭에서 떨어짐)은 test/farming.test.mjs 가 지킨다
export const SEED_SPOTS = Object.freeze([
  [43.4, -31.6], [48.9, -31.4], [42.2, -38.4], [49.9, -38.6], [46.4, -19.6],
  [45.2, -24.4], [61, -28.2], [31.2, -30.4], [30.6, -37.6], [61.6, -38.4],
].map(([x, z]) => Object.freeze({ x, z })));
export const SLOT_SEEDS = 4; // 한 시간대에 놓이는 씨앗 수
export const SEED_RADIUS = 0.8; // 이만큼 다가서면 줍는다
const SLOTS = 24 / SLOT_HOURS;
const validSlot = (slot) => Number.isInteger(slot) && slot >= 0 && slot < SLOTS;
const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);

// 그 날 그 시간대에 초원에 놓이는 씨앗들. [{ id, x, z, crop }]. id 는 "시간대:m자리". 같은 날·시간대면 늘 같은 답이다
const cache = new Map();
export function seedsForDay(day, slot) {
  if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다');
  if (!validSlot(slot)) throw new TypeError('시간대가 맞지 않습니다');
  const key = `${day}#${slot}`;
  if (cache.has(key)) return cache.get(key);
  const rand = seededRandom(((dayNumber(day) * SLOTS + slot) * 2654435761 + 0xfa53) >>> 0);
  const order = SEED_SPOTS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const total = CROP_ORDER.reduce((sum, crop) => sum + CROPS[crop].weight, 0);
  const out = Object.freeze(order.slice(0, SLOT_SEEDS).sort((a, b) => a - b).map((i) => {
    let roll = rand() * total, crop = CROP_ORDER[0];
    for (const id of CROP_ORDER) { crop = id; roll -= CROPS[id].weight; if (roll < 0) break; }
    return Object.freeze({ id: `${slot}:m${i}`, ...SEED_SPOTS[i], crop });
  }));
  cache.set(key, out);
  return out;
}
export function findSeed(day, id) {
  if (!validDay(day) || typeof id !== 'string') return null;
  const m = /^(\d+):m\d+$/.exec(id);
  const slot = m ? Number(m[1]) : -1;
  return validSlot(slot) ? seedsForDay(day, slot).find((s) => s.id === id) || null : null;
}

// ---- 농사 기록 ----
// state = { version, seeds: { 작물: 가진 씨앗 수 }, plots: [null | { crop, at: 심은 때(ms) }] (밭 칸 수만큼),
//           crops: { 작물: { count: 거둔 수, first: 처음 거둔 날 } }, day: 씨앗 주운 자리를 적은 날 | null, picked: [그날 주운 씨앗의 id],
//           made: { 만든 것: 만든 수 }, shareDay: 나눠 받은 것을 적은 날 | null, shares: [그날 나눠 받은 바구니(shareKey)],
//           seeded: { 작물: 씨앗으로 돌린 수 }, gifts: { 주민: { items: { 작물이나 물고기: 건넨 수 }, last: 마지막으로 건넨 날 } } }
// 0 인 씨앗과 0 인 만든 것은 적지 않는다. picked 는 날이 바뀌면 비운 것으로 본다(pickedOn).
// 거둔 수(count)는 지금까지 거둔 수이고 만들어도 줄지 않는다. 만드는 데 쓴 수는 만든 수에서 셈한다(makeSpend)
// 2판(2026-12-16): 만든 수(made)가 생겼다. 1판 기록은 made 를 비운 2판이다
// 3판(2026-12-16): 나눠 받은 표시(shareDay, shares)가 생겼다. 2판 기록은 그것을 비운 3판이다. shares 도 날이 바뀌면 비운 것으로 본다(sharedOn)
// 4판(2026-12-17): 만드는 것이 하나 늘었다(고등어 조림). 기록의 모양은 같다. 3판 화면이 모르는 만든 것을 빼고 덮어쓰지 않도록 판을 올렸다
// 5판(2026-12-20): 씨앗으로 돌린 수(seeded)가 생겼다. 4판 기록은 seeded 를 비운 5판이다. 가진 작물은 거둔 수에서 만드는 데 쓴 수와 씨앗으로 돌린 수를 뺀 것이다
// 6판(2026-12-22): 만드는 것이 하나 늘었다(붕어찜). 기록의 모양은 같다. 5판 화면이 모르는 만든 것을 빼고 덮어쓰지 않도록 판을 올렸다
// 7판(2026-12-22): 만드는 것이 둘 늘었다(감성돔 구이, 송사리 어항). 기록의 모양은 같다. 6판 화면이 모르는 만든 것을 빼고 덮어쓰지 않도록 판을 올렸다
// 8판(2026-12-23): 주민에게 건넨 것(gifts, gifts.js)이 생겼다. 거둔 작물과 낚은 물고기를 적는다. 7판 기록은 gifts 를 비운 8판이다.
// 가진 작물과 물고기는 건넨 수도 뺀 것이다
export const FARM_VERSION = 10;
export function createFarmState() { return { version: FARM_VERSION, seeds: {}, plots: PLOTS.map(() => null), crops: {}, day: null, picked: [], made: {}, shareDay: null, shares: [], seeded: {}, gifts: {}, sold: {}, earned: 0, spent: 0, goods: {}, thanks: {}, traded: {} }; }
export const pickedOn = (state, day) => (state.day === day ? state.picked : []);
export const sharedOn = (state, day) => (state.shareDay === day ? state.shares || [] : []);
export const seedCount = (state, crop) => state.seeds?.[crop] || 0;
export const cropCount = (state, crop) => state.crops?.[crop]?.count || 0;
export const madeCount = (state, item) => state.made?.[item] || 0;
export const seededCount = (state, crop) => state.seeded?.[crop] || 0;
// 만든 수({ 만든 것: 수 })에 든 작물의 수
export function makeSpend(made) {
  const out = {};
  for (const [item, n] of Object.entries(made && typeof made === 'object' && !Array.isArray(made) ? made : {})) {
    if (!Object.prototype.hasOwnProperty.call(MAKES, item)) continue;
    for (const [crop, need] of Object.entries(MAKES[item].cost)) out[crop] = (out[crop] || 0) + need * n;
  }
  return out;
}
export const soldCount = (state, id) => state.sold?.[id] || 0;
// 거두거나 친구에게 받아 온 작물(친구에게 보낸 것은 뺀다). { 작물: { count } } 로 주어 crops 자리에 그대로 넣는다. 수첩의 거둔 수(crops)는 바꾸지 않는다
const cropsHad = (crops, traded) => Object.fromEntries(CROP_ORDER.map((id) => [id, { count: (crops?.[id]?.count || 0) + tradedNet(traded, id) }]));
// 가진 작물 수 (거둔 수 + 친구와 주고받은 합 − 만드는 데 쓴 수 − 씨앗으로 돌린 수 − 주민에게 건넨 수 − 판 수)
export const cropLeft = (state, crop) => Math.max(0, cropCount(state, crop) + tradedNet(state.traded, crop) - (makeSpend(state.made)[crop] || 0) - seededCount(state, crop) - giftCount(state.gifts, crop) - soldCount(state, crop));
// 만든 수({ 만든 것: 수 })에 든 물고기의 수
export function fishSpend(made) {
  const out = {};
  for (const [item, n] of Object.entries(made && typeof made === 'object' && !Array.isArray(made) ? made : {})) {
    if (!Object.prototype.hasOwnProperty.call(MAKES, item)) continue;
    for (const [fish, need] of Object.entries(MAKES[item].fish || {})) out[fish] = (out[fish] || 0) + need * n;
  }
  return out;
}
// 낚시 기록(fishing.js 의 log)에서 물고기마다 낚은 수만 뽑는다. 만들기 명령에 실어 보낸다
export function caughtFrom(log) {
  const out = {};
  for (const [fish, entry] of Object.entries(log && typeof log === 'object' && !Array.isArray(log) ? log : {})) {
    if (Object.prototype.hasOwnProperty.call(FISH, fish) && Number.isSafeInteger(entry?.count) && entry.count >= 1) out[fish] = entry.count;
  }
  return out;
}
// 가진 물고기 수 (낚은 수 + 친구와 주고받은 합 − 만드는 데 쓴 수 − 주민에게 건넨 수 − 판 수). caught: { 물고기: 낚은 수 }. 낚은 수는 만들어도 줄지 않는다(낚시 기록은 그대로다)
export const fishLeft = (state, caught, fish) => Math.max(0, (Number.isSafeInteger(caught?.[fish]) ? caught[fish] : 0) + tradedNet(state.traded, fish) - (fishSpend(state.made)[fish] || 0) - giftCount(state.gifts, fish) - soldCount(state, fish));
// 만들 수 있는가. 모자라면 무엇이 얼마나 모자란지 알린다(lack: 'crop' 작물, 'fish' 물고기). caught 는 물고기가 드는 것을 만들 때만 본다
export function makeCheck(state, item, caught = null) {
  if (!Object.prototype.hasOwnProperty.call(MAKES, item)) return { ok: false, reason: '만들 수 없는 것입니다' };
  for (const [crop, need] of Object.entries(MAKES[item].cost)) {
    const have = cropLeft(state, crop);
    if (have < need) return { ok: false, lack: 'crop', reason: `${CROPS[crop].label} ${need}${CROPS[crop].unit}가 필요합니다 (가진 것 ${have}${CROPS[crop].unit})` };
  }
  for (const [fish, need] of Object.entries(MAKES[item].fish || {})) {
    const have = fishLeft(state, caught, fish);
    if (have < need) return { ok: false, lack: 'fish', reason: `${FISH[fish].label} ${need}마리가 필요합니다 (가진 것 ${have}마리) · ${WATERS[FISH[fish].water].label}에서 낚습니다` };
  }
  return { ok: true };
}
// 만드는 것 하나에 드는 재료마다 드는 수(need), 가진 수(have), 모자란 수(short)를 알린다(2026-12-22, 로드맵 13단계).
// makeCheck 는 처음 모자란 것 하나만 알리지만 이것은 모두 알린다. 이미 만드는 데 쓴 작물·물고기와 씨앗으로 돌린 작물은 세지 않는다(cropLeft, fishLeft).
// seen: 그 재료를 하나라도 얻어 본 적이 있는가(거둔 적이 있는 작물, 낚은 적이 있는 물고기). 수첩은 얻어 본 재료가 드는 것만 적는다
export function makeNeeds(state, item, caught = null) {
  if (!Object.prototype.hasOwnProperty.call(MAKES, item)) return null;
  const everCaught = (fish) => (Number.isSafeInteger(caught?.[fish]) ? caught[fish] : 0) > 0;
  const parts = [
    ...Object.entries(MAKES[item].cost).map(([id, need]) => ({ kind: 'crop', id, need, have: cropLeft(state, id), seen: cropCount(state, id) > 0 || cropLeft(state, id) > 0 })),
    ...Object.entries(MAKES[item].fish || {}).map(([id, need]) => ({ kind: 'fish', id, need, have: fishLeft(state, caught, id), seen: everCaught(id) || fishLeft(state, caught, id) > 0 })),
  ].map((part) => ({ ...part, short: Math.max(0, part.need - part.have) }));
  return { item, ok: parts.every((part) => part.short === 0), seen: parts.some((part) => part.seen), parts };
}
// 만드는 것 모두를 한꺼번에 본다. rows: 만드는 것마다의 makeNeeds.
// contested: 지금 만들 수 있는 것들이 같은 재료를 두고 겨루는 경우. 함께 드는 수(need)가 가진 수(have)를 넘어 모두 만들 수는 없는 재료와, 그것이 드는 것들(items).
// 둘 다 만들 수 있으면 어느 것도 가리지 않고 고르게 한다(로드맵의 첫 검증 과제). 기록을 바꾸지 않는다
export function makePlan(state, caught = null) {
  const rows = MAKE_ORDER.map((item) => makeNeeds(state, item, caught));
  const shared = new Map();
  for (const row of rows.filter((r) => r.ok)) {
    for (const part of row.parts) {
      const key = `${part.kind}:${part.id}`;
      const sum = shared.get(key) || { kind: part.kind, id: part.id, have: part.have, need: 0, items: [] };
      sum.need += part.need; sum.items.push(row.item);
      shared.set(key, sum);
    }
  }
  return { rows, contested: [...shared.values()].filter((sum) => sum.items.length > 1 && sum.need > sum.have) };
}
// 재료의 수를 "3개", "1마리"처럼, 재료 하나를 "순무 3개", "고등어 1마리"처럼 적는다
export const partAmount = (part, n = part.need) => `${n}${part.kind === 'fish' ? '마리' : CROPS[part.id].unit}`;
export const partText = (part, n = part.need) => `${(part.kind === 'fish' ? FISH : CROPS)[part.id].label} ${partAmount(part, n)}`;
// 거둔 작물 하나를 씨앗으로 돌릴 수 있는가. 돌리면 그 작물의 씨앗 SEED_YIELD 개를 받는다
export function seedCheck(state, crop) {
  if (!knownCrop(crop)) return { ok: false, reason: '모르는 작물입니다' };
  if (cropLeft(state, crop) < 1) return { ok: false, reason: `씨앗을 받으려면 ${CROPS[crop].label} 1${CROPS[crop].unit}가 필요합니다` };
  return { ok: true, seeds: SEED_YIELD };
}
// 작물을 거둔 뒤에 알릴 것(2026-12-19 GPT 지적: 고등어를 먼저 낚고 순무를 나중에 채우면 조림을 알리지 못했다).
// 그 작물이 드는 것 가운데 지금 만들 수 있는 것을 모두 돌려준다(ready). 바구니와 조림을 둘 다 만들 수 있으면 둘 다 알려 고를 수 있게 한다.
// 하나도 없으면 가장 가까운 것 하나와 모자란 수를 돌려준다(near). 다른 재료(물고기, 다른 작물)까지 모자란 것은 뒤로 미룬다.
// 이미 만드는 데 쓴 작물과 물고기는 세지 않는다(cropLeft, fishLeft)
export function harvestHint(state, crop, caught = null) {
  const using = MAKE_ORDER.filter((item) => MAKES[item].cost[crop]);
  const ready = using.filter((item) => makeCheck(state, item, caught).ok);
  if (ready.length) return { ready };
  const have = cropLeft(state, crop);
  const others = (item) => Object.entries(MAKES[item].cost).some(([c, n]) => c !== crop && cropLeft(state, c) < n)
    || Object.entries(MAKES[item].fish || {}).some(([f, n]) => fishLeft(state, caught, f) < n);
  const near = using.map((item, order) => ({ item, left: MAKES[item].cost[crop] - have, far: others(item), order }))
    .filter((x) => x.left > 0)
    .sort((a, b) => (a.far - b.far) || (a.left - b.left) || (a.order - b.order))[0];
  return near ? { ready: [], near: { item: near.item, left: near.left } } : { ready: [] };
}
export const makeCostText = (item) => [
  ...Object.entries(MAKES[item].cost).map(([crop, n]) => `${CROPS[crop].label} ${n}${CROPS[crop].unit}`),
  ...Object.entries(MAKES[item].fish || {}).map(([fish, n]) => `${FISH[fish].label} ${n}마리`),
].join(', ');

// 주민에게 그것 하나를 건넬 수 있는가(15단계). 주민마다 하루에 하나다. caught 는 물고기를 건넬 때만 본다
export function giveCheck(state, who, id, day, caught = null) {
  if (!knownNeighbor(who)) return { ok: false, reason: '모르는 주민입니다' };
  if (!knownGift(id)) return { ok: false, reason: '건넬 수 없는 것입니다' };
  if (!validDay(day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
  if (giftedOn(state.gifts, who, day)) return { ok: false, again: true, reason: '오늘은 이미 건넸습니다' };
  const have = knownCrop(id) ? cropLeft(state, id) : fishLeft(state, caught, id);
  if (have < 1) return { ok: false, reason: `가진 ${(knownCrop(id) ? CROPS : FISH)[id].label} 없음` };
  return { ok: true };
}

// 장터에서 그것을 n 개 팔 수 있는가. 받을 잎전(coins)도 알린다. caught 는 물고기를 팔 때만 본다
export function sellCheck(state, id, n, day, caught = null) {
  if (!knownGift(id)) return { ok: false, reason: '팔 수 없는 것입니다' };
  if (!sellCount(n)) return { ok: false, reason: '수가 맞지 않습니다' };
  if (!validDay(day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
  const have = knownCrop(id) ? cropLeft(state, id) : fishLeft(state, caught, id);
  if (have < n) return { ok: false, reason: `가진 ${(knownCrop(id) ? CROPS : FISH)[id].label} ${have}${knownCrop(id) ? CROPS[id].unit : '마리'}` };
  if (!amount((state.earned || 0) + priceOf(id, day) * n)) return { ok: false, reason: '잎전을 더 받을 수 없습니다' };
  return { ok: true, coins: priceOf(id, day) * n };
}

// 그 바구니에서 지금 나눠 받을 수 있는가. 받을 수 있으면 받을 씨앗의 종류(crop)도 알린다
export function shareCheck(state, day, key, item) {
  const crop = shareCrop(item);
  if (!crop) return { ok: false, reason: '씨앗을 나눠 받을 수 없는 것입니다' };
  if (!validDay(day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
  if (typeof key !== 'string' || !SHARE_KEY.test(key)) return { ok: false, reason: '어느 바구니인지 알 수 없습니다' };
  const got = sharedOn(state, day);
  if (got.includes(key)) return { ok: false, again: true, reason: '오늘은 여기서 씨앗을 받았습니다 · 내일 다시 받을 수 있습니다' };
  if (got.length >= SHARE_LIMIT) return { ok: false, full: true, reason: `오늘은 씨앗을 ${SHARE_LIMIT}번 나눠 받았습니다 · 내일 다시 받을 수 있습니다` };
  return { ok: true, crop };
}

const knownCrop = (crop) => typeof crop === 'string' && Object.prototype.hasOwnProperty.call(CROPS, crop);
// 이 기록에서 건네는 것: 거둔 작물과 낚은 물고기
const knownGift = (id) => knownCrop(id) || (typeof id === 'string' && Object.prototype.hasOwnProperty.call(FISH, id));
const plainMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const validTime = (at) => Number.isSafeInteger(at) && at > 0;
const validPlotIndex = (i) => Number.isInteger(i) && i >= 0 && i < PLOTS.length;
const seedsFit = (map) => plainMap(map) && Object.entries(map).every(([k, n]) => knownCrop(k) && Number.isSafeInteger(n) && n >= 1);
const plotFits = (p) => p === null || (plainMap(p) && Object.keys(p).length === 2 && knownCrop(p.crop) && validTime(p.at));
const plotsFit = (list) => Array.isArray(list) && list.length === PLOTS.length && list.every(plotFits);
const cropEntryFits = (e) => plainMap(e) && Object.keys(e).length === 2 && Number.isSafeInteger(e.count) && e.count >= 1 && validDay(e.first);
const cropsFit = (map) => plainMap(map) && Object.entries(map).every(([k, e]) => knownCrop(k) && cropEntryFits(e));
const knownMake = (item) => typeof item === 'string' && Object.prototype.hasOwnProperty.call(MAKES, item);
const caughtFits = (map) => plainMap(map) && Object.entries(map).every(([k, n]) => Object.prototype.hasOwnProperty.call(FISH, k) && Number.isSafeInteger(n) && n >= 0);
// 만든 수가 맞는가: 아는 것이고 1 이상이며, 드는 작물이 거둔 수를 넘지 않는다.
// 드는 물고기는 여기서 보지 않는다. 낚은 수는 낚시 기록에 있어 이 기록만으로는 알 수 없다(만들 때의 명령에서만 본다)
const madeFits = (made, crops) => plainMap(made) && Object.entries(made).every(([k, n]) => knownMake(k) && Number.isSafeInteger(n) && n >= 1)
  && Object.entries(makeSpend(made)).every(([crop, n]) => n <= (crops?.[crop]?.count || 0));
// 씨앗으로 돌린 수가 맞는가: 아는 작물이고 1 이상이며, 만드는 데 쓴 수와 더해 거둔 수를 넘지 않는다
const seededFits = (seeded, crops, made) => plainMap(seeded) && Object.entries(seeded).every(([k, n]) => knownCrop(k) && Number.isSafeInteger(n) && n >= 1
  && n + (makeSpend(made)[k] || 0) <= (crops?.[k]?.count || 0));
// 건넨 것이 맞는가: 작물은 만드는 데 쓴 수, 씨앗으로 돌린 수와 더해 거둔 수를 넘지 않는다. 낚은 수는 이 기록만으로는 알 수 없다(madeFits 와 같다)
const giftsHold = (gifts, crops, made, seeded) => giftsFit(gifts, knownGift) && Object.entries(giftSpend(gifts)).every(([id, n]) => !knownCrop(id)
  || n + (makeSpend(made)[id] || 0) + (seeded?.[id] || 0) <= (crops?.[id]?.count || 0));
// 판 것이 맞는가: 작물은 다른 데 쓴 수와 더해 거둔 수를 넘지 않는다. 낚은 수는 이 기록만으로는 알 수 없다
const soldFits = (sold, crops, made, seeded, gifts) => countsHold(sold, knownGift) && Object.entries(sold).every(([id, n]) => !knownCrop(id)
  || n + (makeSpend(made)[id] || 0) + (seeded?.[id] || 0) + giftCount(gifts, id) <= (crops?.[id]?.count || 0));
function sharesFit(day, shares) {
  if (day === null) return Array.isArray(shares) && shares.length === 0;
  if (!validDay(day) || !Array.isArray(shares)) return false;
  return shares.length <= SHARE_LIMIT && new Set(shares).size === shares.length && shares.every((key) => typeof key === 'string' && SHARE_KEY.test(key));
}
function pickedFits(day, picked) {
  if (day === null) return Array.isArray(picked) && picked.length === 0;
  if (!validDay(day) || !Array.isArray(picked)) return false;
  return new Set(picked).size === picked.length && picked.every((id) => findSeed(day, id));
}

// 밭 한 칸이 얼마나 자랐는가. stage: 0 갓 심음, 1 싹, 2 자람, 3 다 자람(거둘 수 있음). left: 다 자랄 때까지 남은 ms.
// 기기 시계가 심은 때보다 앞이면(시계를 되돌림) 갓 심은 것으로 본다
export function plotGrowth(plot, now) {
  if (!plot) return null;
  const total = growMs(plot.crop), passed = Math.max(0, now - plot.at);
  const ripe = passed >= total;
  return { crop: plot.crop, stage: ripe ? 3 : passed >= total * 2 / 3 ? 2 : passed >= 30000 ? 1 : 0, ripe, left: Math.max(0, total - passed) };
}

export function validate(state, cmd) {
  switch (cmd?.type) {
    case 'pickSeed':
      // 명령에는 날짜와 자리만 있다. 종류는 규칙이 날짜로 정하므로 지어낼 수 없다
      if (!validDay(cmd.day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
      if (!findSeed(cmd.day, cmd.id)) return { ok: false, reason: '그날 그 자리에는 씨앗이 없습니다' };
      if (pickedOn(state, cmd.day).includes(cmd.id)) return { ok: false, reason: '이미 주웠습니다' };
      return { ok: true };
    case 'plant':
      if (!validPlotIndex(cmd.plot)) return { ok: false, reason: '없는 밭 칸입니다' };
      if (!knownCrop(cmd.crop)) return { ok: false, reason: '모르는 씨앗입니다' };
      if (!validTime(cmd.at)) return { ok: false, reason: '시각이 맞지 않습니다' };
      if (state.plots[cmd.plot]) return { ok: false, reason: '이미 심은 칸입니다' };
      if (seedCount(state, cmd.crop) < 1) return { ok: false, reason: `${CROPS[cmd.crop].label} 씨앗이 없습니다` };
      return { ok: true };
    case 'harvest': {
      if (!validPlotIndex(cmd.plot)) return { ok: false, reason: '없는 밭 칸입니다' };
      if (!validTime(cmd.at) || !validDay(cmd.day)) return { ok: false, reason: '시각이 맞지 않습니다' };
      const plot = state.plots[cmd.plot];
      if (!plot) return { ok: false, reason: '심은 것이 없습니다' };
      if (cmd.at - plot.at < growMs(plot.crop)) return { ok: false, reason: '아직 다 자라지 않았습니다' };
      return { ok: true };
    }
    case 'make': {
      // 명령에는 만들 것과, 물고기가 드는 것이면 낚은 수(caught: { 물고기: 수 }, caughtFrom)가 있다. 드는 수는 규칙(MAKES)이 정한다
      if (cmd.caught != null && !caughtFits(cmd.caught)) return { ok: false, reason: '낚은 수가 맞지 않습니다' };
      const check = makeCheck(state, cmd.item, cmd.caught ?? null);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'saveSeed': {
      // 명령에는 작물만 있다. 드는 수(하나)와 받는 씨앗 수(SEED_YIELD)는 규칙이 정한다
      const check = seedCheck(state, cmd.crop);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'give': {
      // 명령에는 받는 주민, 건넬 것, 날짜, 물고기면 낚은 수(caught)가 있다. 건네는 수는 늘 하나다
      if (cmd.caught != null && !caughtFits(cmd.caught)) return { ok: false, reason: '낚은 수가 맞지 않습니다' };
      const check = giveCheck(state, cmd.who, cmd.id, cmd.day, cmd.caught ?? null);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'sell': {
      // 명령에는 팔 것과 수, 날짜, 물고기면 낚은 수(caught)가 있다. 값은 규칙(market.js)이 날짜로 정한다
      if (cmd.caught != null && !caughtFits(cmd.caught)) return { ok: false, reason: '낚은 수가 맞지 않습니다' };
      const check = sellCheck(state, cmd.id, cmd.n, cmd.day, cmd.caught ?? null);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'buy': {
      // 명령에는 살 것과 날짜, 채집 기록에서 받은 잎전(purse)이 있다. 값은 규칙이 정한다
      if (!validDay(cmd.day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
      if (!amount(cmd.purse ?? 0)) return { ok: false, reason: '잎전의 수가 맞지 않습니다' };
      const check = buyCheck(state, cmd.item, cmd.day, cmd.purse ?? 0);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'thank':
      // 명령에는 주는 주민과 그 주민과의 사이(bond)가 있다. 무엇을 받는지는 규칙(THANKS)이 정한다
      return knownNeighbor(cmd.who) && thanksReady(state, cmd.who, Number.isSafeInteger(cmd.bond) ? cmd.bond : 0) ? { ok: true } : { ok: false, reason: '지금은 받을 것이 없습니다' };
    case 'takeShare': {
      // 명령에는 날짜, 바구니, 그 바구니의 종류가 있다. 받을 씨앗은 규칙(shareCrop)이 정한다
      const check = shareCheck(state, cmd.day, cmd.key, cmd.item);
      return check.ok ? { ok: true } : { ok: false, reason: check.reason };
    }
    case 'tradeOut': case 'tradeBack': case 'tradeIn':
      // 친구와 주고받기(trade-log.js). 물고기를 내보낼 때는 낚은 수(caught)를 함께 싣는다
      if (cmd.caught != null && !caughtFits(cmd.caught)) return { ok: false, reason: '낚은 수가 맞지 않습니다' };
      return tradeCheck(state.traded, cmd, knownGift, (id) => (knownCrop(id) ? cropLeft(state, id) : fishLeft(state, cmd.caught ?? null, id)));
    case 'setFarm': {
      if (!seedsFit(cmd.seeds) || !plotsFit(cmd.plots) || !cropsFit(cmd.crops)) return { ok: false, reason: '농사 기록이 맞지 않습니다' };
      if (!pickedFits(cmd.day, cmd.picked)) return { ok: false, reason: '씨앗 주운 자리 기록이 맞지 않습니다' };
      // 친구와 주고받은 것이 없는 명령은 비운 것으로 본다
      if (!tradedFits(cmd.traded ?? {}, knownGift)) return { ok: false, reason: '친구와 주고받은 기록이 맞지 않습니다' };
      const had = cropsHad(cmd.crops, cmd.traded);
      if (Object.values(had).some((e) => e.count < 0)) return { ok: false, reason: '친구와 주고받은 기록이 맞지 않습니다' };
      if (!madeFits(cmd.made, had)) return { ok: false, reason: '만든 것의 기록이 맞지 않습니다' };
      // 나눠 받은 표시가 없는 명령은 비운 것으로 본다
      if (!sharesFit(cmd.shareDay ?? null, cmd.shares ?? [])) return { ok: false, reason: '나눠 받은 기록이 맞지 않습니다' };
      // 씨앗으로 돌린 수가 없는 명령은 비운 것으로 본다
      if (!seededFits(cmd.seeded ?? {}, had, cmd.made)) return { ok: false, reason: '씨앗으로 돌린 기록이 맞지 않습니다' };
      // 건넨 것이 없는 명령은 비운 것으로 본다
      if (!giftsHold(cmd.gifts ?? {}, had, cmd.made, cmd.seeded)) return { ok: false, reason: '주민에게 건넨 기록이 맞지 않습니다' };
      // 장터의 기록이 없는 명령은 비운 것으로 본다
      if (!soldFits(cmd.sold ?? {}, had, cmd.made, cmd.seeded, cmd.gifts) || !amount(cmd.earned ?? 0) || !amount(cmd.spent ?? 0)
        || !thanksHold(cmd.thanks ?? {}) || !goodsHold(cmd.goods ?? {}, cmd.thanks ?? {})) return { ok: false, reason: '장터 기록이 맞지 않습니다' };
      return { ok: true };
    }
    default:
      return { ok: false, reason: '모르는 명령입니다' };
  }
}

// 명령을 적용한 새 상태를 돌려준다. 받은 상태는 고치지 않는다
export function apply(state, cmd) {
  const seeds = { ...state.seeds }, crops = { ...state.crops }, made = { ...(state.made || {}) };
  let plots = state.plots.map((p) => (p ? { ...p } : null));
  let { day, picked } = state;
  let shareDay = state.shareDay ?? null, shares = state.shares || [];
  const seeded = { ...(state.seeded || {}) };
  let gifts = state.gifts || {};
  const sold = { ...(state.sold || {}) }, goods = { ...(state.goods || {}) }, thanks = { ...(state.thanks || {}) };
  let earned = state.earned || 0, spent = state.spent || 0;
  let traded = state.traded || {};
  if (isTradeStep(cmd.type)) {
    traded = tradeApply(traded, cmd);
  } else if (cmd.type === 'sell') {
    sold[cmd.id] = (sold[cmd.id] || 0) + cmd.n; earned += priceOf(cmd.id, cmd.day) * cmd.n;
  } else if (cmd.type === 'buy') {
    goods[cmd.item] = (goods[cmd.item] || 0) + 1; spent += SHOP[cmd.item];
  } else if (cmd.type === 'thank') {
    const { step, coins, item } = thanksReady(state, cmd.who, cmd.bond);
    thanks[cmd.who] = step; earned += coins; if (item) goods[item] = 1;
  } else if (cmd.type === 'give') {
    gifts = addGift(gifts, cmd.who, cmd.id, cmd.day);
  } else if (cmd.type === 'saveSeed') {
    seeded[cmd.crop] = (seeded[cmd.crop] || 0) + 1;
    seeds[cmd.crop] = (seeds[cmd.crop] || 0) + SEED_YIELD;
  } else if (cmd.type === 'takeShare') {
    const crop = shareCrop(cmd.item);
    seeds[crop] = (seeds[crop] || 0) + 1;
    shares = [...sharedOn(state, cmd.day), cmd.key];
    shareDay = cmd.day;
  } else if (cmd.type === 'pickSeed') {
    const { crop } = findSeed(cmd.day, cmd.id);
    seeds[crop] = (seeds[crop] || 0) + 1;
    picked = [...pickedOn(state, cmd.day), cmd.id];
    day = cmd.day;
  } else if (cmd.type === 'plant') {
    if (seeds[cmd.crop] > 1) seeds[cmd.crop] -= 1; else delete seeds[cmd.crop];
    plots[cmd.plot] = { crop: cmd.crop, at: cmd.at };
  } else if (cmd.type === 'harvest') {
    const { crop } = plots[cmd.plot];
    const was = crops[crop];
    crops[crop] = was ? { count: was.count + 1, first: was.first } : { count: 1, first: cmd.day };
    plots[cmd.plot] = null;
  } else if (cmd.type === 'make') {
    made[cmd.item] = (made[cmd.item] || 0) + 1;
  } else if (cmd.type === 'setFarm') {
    return { ...state, seeds: { ...cmd.seeds }, plots: cmd.plots.map((p) => (p ? { ...p } : null)),
      crops: Object.fromEntries(Object.entries(cmd.crops).map(([k, e]) => [k, { ...e }])), day: cmd.day, picked: [...cmd.picked], made: { ...cmd.made },
      shareDay: cmd.shareDay ?? null, shares: [...(cmd.shares ?? [])], seeded: { ...(cmd.seeded ?? {}) }, gifts: copyGifts(cmd.gifts),
      sold: { ...(cmd.sold ?? {}) }, earned: cmd.earned ?? 0, spent: cmd.spent ?? 0, goods: { ...(cmd.goods ?? {}) }, thanks: { ...(cmd.thanks ?? {}) }, traded: copyTraded(cmd.traded) };
  }
  return { ...state, seeds, plots, crops, day, picked, made, shareDay, shares, seeded, gifts, sold, earned, spent, goods, thanks, traded };
}

// 명령을 되돌리는 명령. 적용하기 전의 상태로 구한다. 어느 명령이든 그 전의 기록 전체로 돌아간다
export function inverseOf(state) {
  return { type: 'setFarm', seeds: { ...state.seeds }, plots: state.plots.map((p) => (p ? { ...p } : null)),
    crops: Object.fromEntries(Object.entries(state.crops).map(([k, e]) => [k, { ...e }])), day: state.day, picked: [...state.picked], made: { ...(state.made || {}) },
    shareDay: state.shareDay ?? null, shares: [...(state.shares || [])], seeded: { ...(state.seeded || {}) }, gifts: copyGifts(state.gifts),
    sold: { ...(state.sold || {}) }, earned: state.earned || 0, spent: state.spent || 0, goods: { ...(state.goods || {}) }, thanks: { ...(state.thanks || {}) }, traded: copyTraded(state.traded) };
}

export function createFarmStore(initial = createFarmState()) {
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
export const FARM_KEY = 'maeul:farming';
// 형식을 바꾸면 FARM_VERSION 을 올리고 여기에 변환을 더한다. MIGRATIONS[n] 은 n판을 n+1판으로 바꾼다
const MIGRATIONS = {
  1: (data) => ({ ...data, version: 2, made: {} }),
  2: (data) => ({ ...data, version: 3, shareDay: null, shares: [] }),
  3: (data) => ({ ...data, version: 4 }), // 기록의 모양은 같다. 새로 만드는 것을 받아들이게 될 뿐이다
  4: (data) => ({ ...data, version: 5, seeded: {} }),
  5: (data) => ({ ...data, version: 6 }), // 기록의 모양은 같다. 새로 만드는 것을 받아들이게 될 뿐이다
  6: (data) => ({ ...data, version: 7 }), // 위와 같다
  7: (data) => ({ ...data, version: 8, gifts: {} }),
  8: (data) => ({ ...data, version: 9, sold: {}, earned: 0, spent: 0, goods: {}, thanks: {} }), // 장터와 답례(2026-12-24)
  9: (data) => ({ ...data, version: 10, traded: {} }), // 친구와 주고받은 것(2026-12-24)
};

export function serializeFarm(state) {
  return JSON.stringify({ format: 'farm-log', version: FARM_VERSION, seeds: state.seeds, plots: state.plots, crops: state.crops, day: state.day, picked: state.picked, made: state.made || {},
    shareDay: state.shareDay ?? null, shares: state.shares || [], seeded: state.seeded || {}, gifts: state.gifts || {},
    sold: state.sold || {}, earned: state.earned || 0, spent: state.spent || 0, goods: state.goods || {}, thanks: state.thanks || {}, traded: state.traded || {} });
}

// 글자를 기록으로 되읽는다. 지금 규칙에 맞지 않는 항목은 그것만 걸러 내고 나머지는 남긴다
export function parseFarm(text) {
  // 어떤 글자가 와도 예외로 끝나지 않는다. 읽지 못하면 실패를 돌려주고, 저장기가 손상본을 옆에 남긴다
  try { return readFarm(text); } catch { return { ok: false, reason: '농사 기록을 읽을 수 없습니다' }; }
}
function readFarm(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, reason: '농사 기록을 읽을 수 없습니다' }; }
  if (!plainMap(data) || data.format !== 'farm-log') return { ok: false, reason: '농사 기록의 형식이 다릅니다' };
  let version = Number(data.version) || 0;
  if (version > FARM_VERSION) return { ok: false, newer: true, reason: '더 새로운 판에서 저장한 농사 기록이라 읽을 수 없습니다' };
  while (version < FARM_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, reason: `${version}판 농사 기록을 바꾸는 방법이 없습니다` };
    data = step(data);
    version++;
  }
  let dropped = 0;
  const keep = (map, fits) => Object.fromEntries(Object.entries(plainMap(map) ? map : {}).filter(([k, v]) => { const ok = knownCrop(k) && fits(v); if (!ok) dropped++; return ok; }));
  const seeds = keep(data.seeds, (n) => Number.isSafeInteger(n) && n >= 1);
  const crops = keep(data.crops, cropEntryFits);
  const given = Array.isArray(data.plots) ? data.plots : [];
  const plots = PLOTS.map((_, i) => { const p = given[i] ?? null; if (plotFits(p)) return p; dropped++; return null; });
  dropped += Math.max(0, given.length - PLOTS.length);
  let day = data.day ?? null, picked = Array.isArray(data.picked) ? data.picked : [];
  if (!pickedFits(day, picked)) {
    // 아는 자리만 남긴다(놓이는 자리 규칙이 바뀌어 모르는 id 가 섞인 기록). 날짜가 맞지 않으면 그날 것만 비운다
    const known = validDay(day) ? [...new Set(picked)].filter((id) => findSeed(day, id)) : [];
    dropped += Math.max(1, picked.length - known.length);
    if (validDay(day)) picked = known; else { day = null; picked = []; }
  }
  // 친구와 주고받은 것: 거둔 것보다 많이 내보낸 기록은 뒤의 것부터 뺀다. 물고기는 낚은 수를 알 수 없어 그대로 둔다. 아래의 셈은 주고받은 합까지 더한 수(had)로 한다
  const deals = trimTraded(data.traded, knownGift, (id) => (knownCrop(id) ? crops[id]?.count || 0 : Infinity)), had = cropsHad(crops, deals.traded);
  dropped += deals.dropped;
  // 만든 수: 모르는 것과 맞지 않는 수는 빼고, 거둔 수로 감당되는 만큼만 남긴다(거둔 수 항목이 걸러졌을 수 있다)
  const made = {}, used = {};
  for (const item of MAKE_ORDER) {
    let n = plainMap(data.made) && Number.isSafeInteger(data.made[item]) && data.made[item] >= 1 ? data.made[item] : 0;
    for (const [crop, need] of Object.entries(MAKES[item].cost)) n = Math.min(n, Math.floor((had[crop].count - (used[crop] || 0)) / need));
    if (n > 0) { made[item] = n; for (const [crop, need] of Object.entries(MAKES[item].cost)) used[crop] = (used[crop] || 0) + need * n; }
    if (n !== (plainMap(data.made) ? data.made[item] ?? 0 : 0)) dropped++;
  }
  if (plainMap(data.made)) dropped += Object.keys(data.made).filter((k) => !knownMake(k)).length; else if (data.made != null) dropped++;
  // 씨앗으로 돌린 수: 모르는 작물과 맞지 않는 수는 빼고, 만드는 데 쓰고 남은 거둔 수로 감당되는 만큼만 남긴다
  const seeded = {};
  for (const crop of CROP_ORDER) {
    const given = plainMap(data.seeded) && Number.isSafeInteger(data.seeded[crop]) && data.seeded[crop] >= 1 ? data.seeded[crop] : 0;
    const n = Math.min(given, Math.max(0, had[crop].count - (used[crop] || 0)));
    if (n > 0) seeded[crop] = n;
    if (n !== (plainMap(data.seeded) ? data.seeded[crop] ?? 0 : 0)) dropped++;
  }
  if (plainMap(data.seeded)) dropped += Object.keys(data.seeded).filter((k) => !knownCrop(k)).length; else if (data.seeded != null) dropped++;
  // 주민에게 건넨 것: 만들고 씨앗으로 돌리고 남은 거둔 수로 감당되는 만큼만 남긴다. 물고기는 낚은 수를 알 수 없어 그대로 둔다
  const trimmed = trimGifts(data.gifts, knownGift, (id) => (knownCrop(id) ? had[id].count - (used[id] || 0) - (seeded[id] || 0) : Infinity));
  const gifts = trimmed.gifts; dropped += trimmed.dropped;
  // 장터에서 판 것: 다른 데 쓰고 남은 거둔 수로 감당되는 만큼만 남긴다. 받은 잎전은 그대로 둔다(판 값은 날마다 달라 되짚을 수 없다)
  const sales = trimSold(data.sold, knownGift, (id) => (knownCrop(id) ? had[id].count - (used[id] || 0) - (seeded[id] || 0) - giftCount(gifts, id) : Infinity));
  const got = trimGoods(data.goods, data.thanks); dropped += sales.dropped + got.dropped;
  const coins = (n) => { if (amount(n)) return n; if (n != null) dropped++; return 0; }, earned = coins(data.earned), spent = coins(data.spent);
  // 나눠 받은 표시: 맞는 것만 남긴다. 날짜가 맞지 않으면 비운다(그날 다시 받을 수 있게 될 뿐이다)
  let shareDay = data.shareDay ?? null, shares = Array.isArray(data.shares) ? data.shares : [];
  if (!sharesFit(shareDay, shares)) {
    const known = validDay(shareDay) ? [...new Set(shares)].filter((key) => typeof key === 'string' && SHARE_KEY.test(key)).slice(0, SHARE_LIMIT) : [];
    dropped += Math.max(1, shares.length - known.length);
    if (validDay(shareDay)) shares = known; else { shareDay = null; shares = []; }
  }
  const store = createFarmStore();
  const result = store.dispatch({ type: 'setFarm', seeds, plots, crops, day, picked, made, shareDay, shares, seeded, gifts, sold: sales.sold, earned, spent, goods: got.goods, thanks: got.thanks, traded: deals.traded });
  if (!result.ok) return { ok: false, reason: result.reason };
  return { ok: true, state: store.state, dropped };
}

function isNewerRecord(text) {
  try { const data = JSON.parse(text); return data?.format === 'farm-log' && Number(data.version) > FARM_VERSION; } catch { return false; }
}

// 저장소 하나에 읽고 쓴다. 채집 기록(gathering.js createGatherSaver)과 같은 규칙이다.
// 읽지 못한 기록은 지우지 않고 옆(:broken)에 남긴다. 더 새로운 판의 기록은 읽지도 덮어쓰지도 않는다
export function createFarmSaver(storage, key = FARM_KEY) {
  return {
    available: !!storage,
    load() {
      if (!storage) return null;
      let text = null;
      try { text = storage.getItem(key); } catch { return null; }
      if (text === null) return { ok: true, state: createFarmState(), dropped: 0 };
      const result = parseFarm(text);
      if (!result.ok && !result.newer) {
        try { if (storage.getItem(`${key}:broken`) === null) storage.setItem(`${key}:broken`, text); } catch { /* 남기지 못해도 계속한다 */ }
      }
      return result;
    },
    save(state) {
      if (!storage) return false;
      try {
        const now = storage.getItem(key);
        if (now !== null && isNewerRecord(now)) return false;
        storage.setItem(key, serializeFarm(state));
        return true;
      } catch { return false; }
    },
    newerStored() {
      if (!storage) return false;
      try { const now = storage.getItem(key); return now !== null && isNewerRecord(now); } catch { return false; }
    },
  };
}
