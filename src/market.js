// 느티 장터의 셈 (2026-12-24, 15단계 "마을 이야기와 장터"의 둘째 묶음). 이름과 "잎전"은 GPT 초안 #116에서 이어받았다.
// 거두거나 낚거나 주운 것을 팔아 잎전을 받고, 그날 좌판에 나온 물건을 산다. 가까워진 주민은 답례를 준다.
// 값, 오늘 찾는 것, 좌판에 나오는 것은 날짜(한국 시각)만으로 정하므로 모두에게 같다.
// three.js 와 DOM 을 부르지 않고, 농사·채집 규칙도 부르지 않는다(그쪽이 이 파일을 부른다).
//
// 판 수와 받은 잎전은 그것이 적힌 기록 안에 함께 적는다: 작물과 물고기는 농사 기록(farming.js), 주운 것은 채집 기록(gathering.js).
// 산 것과 쓴 잎전은 농사 기록에 함께 적는다. 그래서 가진 수와 잎전이 늘 한 번의 쓰기로 바뀌어, 도중에 끊겨도 반만 적히지 않는다.
// 농원에서 거둔 것(care.js)도 농원 기록 안에 함께 적는다.
// 가진 잎전 = 농사·채집·농원 기록의 받은 것 − 쓴 것. 받은 것은 늘기만 하므로 다른 탭의 옛 수를 읽어도 더 쓰게 되지는 않는다
import { seededRandom } from './forest.js';
import { NEIGHBOR_IDS, knownNeighbor } from './gifts.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const COIN = '잎전';
// 하나를 팔 때 받는 잎전(초기값. 기르는 시간과 드문 정도를 따랐다). 이름은 CROPS, FISH, GATHER, YIELDS 와 같다(단위 시험이 본다)
// 작물은 씨앗을 줍고 기다린 몫을 낚시보다 덜 받고 있어 2026-12-25에 올렸다(2, 5, 9 → 3, 7, 14)
export const HOME_PRICES = Object.freeze({
  turnip: 3, strawberry: 7, sunflower: 14,
  medaka: 3, crucian: 4, carp: 7, catfish: 12, goby: 3, mackerel: 6, porgy: 12,
  pinecone: 2, mushroom: 3, feather: 5,
  apple: 3, honey: 6, wool: 8, // 농원에서 거둔 것(care.js, 16단계)
});
// 조개섬(isle.js)과 그늘숲(wood.js)에서 얻은 것(2026-12-25), 깊은 숲(hunt.js)에서 얻은 것(2026-12-26). 이름은 세 파일의 FINDS 와 같다. 만들고 고치는 데 쓰는 재료라 많이 나오지 않는다.
// 오늘 찾는 것에는 넣지 않는다: 아직 가 보지 않은 사람에게 이름을 먼저 알리지 않는다. 친구와 바꾸는 것(trade.js)에도 들지 않는다
export const FAR_PRICES = Object.freeze({ crystal: 10, fossil: 9, moss: 4, pearl: 16, shell: 3, star: 60, shard: 5, thread: 5, horn: 60, game: 5, fur: 4, hide: 8, antler: 12 });
export const PRICES = Object.freeze({ ...HOME_PRICES, ...FAR_PRICES });
export const HOME_PRICE_IDS = Object.freeze(Object.keys(HOME_PRICES));
export const PRICE_IDS = Object.freeze(Object.keys(PRICES));
export const WANTED = 3, WANTED_TIMES = 2; // 하루에 찾는 것의 수와 그 값의 배
// 좌판에 나오는 물건(집에만 놓는다. 이름은 parts.js 의 부품 이름과 같다). 하루에 STALL 가지씩 돌아가며 나온다
export const SHOP = Object.freeze({ pinwheel: 20, stone_tower: 25, sotdae: 30, jar_stand: 40, lantern: 45, low_bench: 70 });
export const SHOP_IDS = Object.freeze(Object.keys(SHOP));
export const STALL = 3;
// 큰 물건(2026-12-25). 좌판에 늘 있고 값이 비싸다. 무엇을 보고 모을지 날마다 바뀌지 않게 한다
export const BIG = Object.freeze({ stone_lantern: 120, folding_screen: 160, flower_cart: 200, swing: 280, garden_pond: 420, vine_pavilion: 700 });
export const BIG_IDS = Object.freeze(Object.keys(BIG));
export const costOf = (id) => (own(SHOP, id) ? SHOP[id] : own(BIG, id) ? BIG[id] : 0);
// 주민이 친구가 되면 주는 것. 하나뿐이고 팔거나 사지 못한다
export const KEEPSAKES = Object.freeze({ dani: 'scarecrow', haesol: 'shell_lamp', boreum: 'telescope' });
export const GOODS = Object.freeze([...SHOP_IDS, ...Object.values(KEEPSAKES), ...BIG_IDS]);
// 답례의 차례. bond: 이 사이(neighbors.js BONDS 의 차례)부터 받는다. 하나씩 차례로 받는다
export const THANKS = Object.freeze([
  Object.freeze({ bond: 2, coins: 15 }),
  Object.freeze({ bond: 3, keepsake: true }),
  Object.freeze({ bond: 4, coins: 60 }),
]);

const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const amount = (n) => Number.isSafeInteger(n) && n >= 0; // 잎전의 수
export const knownGood = (id) => typeof id === 'string' && GOODS.includes(id);
export const isShop = (id) => typeof id === 'string' && (own(SHOP, id) || own(BIG, id)); // 장터에서 사는 것인가
const dayNo = (day) => { const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000); return Number.isSafeInteger(n) ? n : 0; };

// ---- 오늘의 장터 ----
export function wantedOn(day) {
  const random = seededRandom((dayNo(day) * 2654435761) ^ 0x6a09e667), pool = [...HOME_PRICE_IDS], out = [];
  while (out.length < WANTED) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
}
// 물건은 이틀이면 한 바퀴 돈다: 첫날 셋, 다음 날 나머지 셋. 여섯을 셋씩 나누는 방법 열 가지를 바퀴마다 다르게 쓰므로 같은 셋이 이틀 이어 나오지 않는다
// (독립 검토 2026-12-24: 바퀴마다 따로 섞었더니 바퀴가 바뀌는 날에 셋이 그대로일 때가 있었다)
const SPLITS = SHOP_IDS.slice(1).flatMap((b, i, rest) => rest.slice(i + 1).map((c) => [SHOP_IDS[0], b, c]));
export function stallOn(day) {
  const no = dayNo(day), round = Math.floor(no / 2), one = SPLITS[(round * 3) % SPLITS.length], first = seededRandom((round * 40503) ^ 0x3c6ef372)() < 0.5;
  return (no % 2 === 0) === first ? [...one] : SHOP_IDS.filter((id) => !one.includes(id));
}
export const priceOf = (id, day) => (own(PRICES, id) ? PRICES[id] * (wantedOn(day).includes(id) ? WANTED_TIMES : 1) : 0);
// others: 농사 기록 말고 잎전을 받은 기록들(채집, 농원, 섬, 그늘숲, 깊은 숲)
export const balance = (farm, ...others) => Math.max(0, others.reduce((sum, r) => sum + (r?.earned || 0), farm?.earned || 0) - (farm?.spent || 0));

// ---- 기록에 함께 적는 것 ----
// sold: { 종류: 판 수 }, goods: { 물건: 가진 수 }, thanks: { 주민: 받은 답례의 수 }. 0 인 것은 적지 않는다
const count = (n) => Number.isSafeInteger(n) && n >= 1;
export const countsHold = (map, known) => plain(map) && Object.entries(map).every(([id, n]) => known(id) && count(n));
export const thanksHold = (map) => plain(map) && Object.entries(map).every(([who, n]) => knownNeighbor(who) && count(n) && n <= THANKS.length);
// 주는 물건은 하나씩이고, 받은 답례의 수와 맞아야 한다
export const goodsHold = (goods, thanks) => countsHold(goods, knownGood) && NEIGHBOR_IDS.every((who) => (goods[KEEPSAKES[who]] || 0) === ((thanks?.[who] || 0) >= 2 ? 1 : 0));
export const goodCount = (farm, id) => (plain(farm?.goods) && own(farm.goods, id) ? farm.goods[id] : 0);

// 저장된 것에서 맞는 것만 남긴다. room(종류): 팔 수 있었던 수. dropped: 고치거나 뺀 항목의 수
export function trimSold(raw, known, room = () => Infinity) {
  if (raw == null) return { sold: {}, dropped: 0 };
  if (!plain(raw)) return { sold: {}, dropped: 1 };
  const sold = {}; let dropped = 0;
  for (const [id, n] of Object.entries(raw)) {
    const keep = known(id) && count(n) ? Math.min(n, Math.max(0, room(id))) : 0;
    if (keep >= 1) sold[id] = keep;
    if (keep !== n) dropped++;
  }
  return { sold, dropped };
}
export function trimGoods(rawGoods, rawThanks) {
  let dropped = 0;
  const goods = {}, thanks = {};
  if (plain(rawThanks)) for (const [who, n] of Object.entries(rawThanks)) { if (knownNeighbor(who) && count(n) && n <= THANKS.length) thanks[who] = n; else dropped++; } else if (rawThanks != null) dropped++;
  if (plain(rawGoods)) for (const [id, n] of Object.entries(rawGoods)) { if (isShop(id) && count(n)) goods[id] = n; else if (!Object.values(KEEPSAKES).includes(id)) dropped++; } else if (rawGoods != null) dropped++;
  // 주민이 준 물건은 받은 답례의 수로 정한다(물건만 빠지거나 남은 기록을 바로잡는다)
  for (const who of NEIGHBOR_IDS) {
    const id = KEEPSAKES[who], want = (thanks[who] || 0) >= 2 ? 1 : 0;
    if (want) goods[id] = 1;
    if ((plain(rawGoods) ? rawGoods[id] ?? 0 : 0) !== want) dropped++;
  }
  return { goods, thanks, dropped };
}

// ---- 할 수 있는가 ----
export const SELL_MAX = 9999; // 한 번에 파는 수의 한도
export const sellCount = (n) => Number.isSafeInteger(n) && n >= 1 && n <= SELL_MAX;
// purse: 채집, 농원, 섬, 그늘숲, 깊은 숲 기록에서 받은 잎전(farm 기록에는 없는 몫)
export function buyCheck(farm, item, day, purse = 0) {
  if (!isShop(item)) return { ok: false, reason: '팔지 않는 물건입니다' };
  if (own(SHOP, item) && !stallOn(day).includes(item)) return { ok: false, reason: '오늘은 나오지 않은 물건입니다' };
  const have = balance(farm, { earned: purse }), price = costOf(item);
  return have < price ? { ok: false, short: price - have, reason: `${COIN} ${price - have}개가 모자랍니다` } : { ok: true };
}
// 그 주민에게서 지금 받을 답례(없으면 null). bond: 그 주민과의 사이
export function thanksReady(farm, who, bond) {
  if (!knownNeighbor(who)) return null;
  const step = plain(farm?.thanks) && own(farm.thanks, who) ? farm.thanks[who] : 0, next = THANKS[step];
  return next && bond >= next.bond ? { step: step + 1, coins: next.coins || 0, item: next.keepsake ? KEEPSAKES[who] : null } : null;
}
