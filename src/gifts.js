// 주민에게 건넨 것의 셈 (2026-12-23, 15단계 "마을 이야기와 장터"의 첫 묶음). three.js 와 DOM 을 부르지 않고, 다른 규칙 파일도 부르지 않는다.
// 건넨 수는 그것이 적힌 기록 안에 함께 적는다: 거둔 작물과 낚은 물고기는 농사 기록(farming.js), 숲에서 주운 것은 채집 기록(gathering.js).
// 가진 수가 줄어드는 것과 건넨 것이 한 번의 쓰기로 함께 적히므로, 도중에 접속이 끊겨도 한쪽만 적히지 않는다.
// 가까워진 정도(neighbors.js)는 이 수에서 셈하고 따로 적지 않는다.
// gifts = { 주민: { items: { 종류: 건넨 수 }, last: 마지막으로 건넨 날('YYYY-MM-DD') } }. 0 인 것은 적지 않는다
export const NEIGHBOR_IDS = Object.freeze(['dani', 'haesol', 'boreum']);

const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const count = (n) => Number.isSafeInteger(n) && n >= 1;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const validGiftDay = (day) => typeof day === 'string' && DAY.test(day) && Number.isFinite(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
export const knownNeighbor = (who) => typeof who === 'string' && NEIGHBOR_IDS.includes(who);

// 건넨 기록 하나가 맞는가. known: 그 기록이 다루는 종류인가
const entryFits = (e, known) => plain(e) && Object.keys(e).length === 2 && validGiftDay(e.last) && plain(e.items)
  && Object.keys(e.items).length > 0 && Object.entries(e.items).every(([id, n]) => known(id) && count(n));
export const giftsFit = (gifts, known) => plain(gifts) && Object.entries(gifts).every(([who, e]) => knownNeighbor(who) && entryFits(e, known));

// 종류마다 모두에게 건넨 수
export function giftSpend(gifts) {
  const out = {};
  for (const e of Object.values(plain(gifts) ? gifts : {})) for (const [id, n] of Object.entries(plain(e?.items) ? e.items : {})) if (count(n)) out[id] = (own(out, id) ? out[id] : 0) + n;
  return out;
}
export const giftCount = (gifts, id) => { const s = giftSpend(gifts); return own(s, id) ? s[id] : 0; };
// 그 주민에게 그날 이미 건넸는가
export const giftedOn = (gifts, who, day) => plain(gifts) && own(gifts, who) && gifts[who]?.last === day;
// 하나를 건넨 새 기록. 받은 것은 고치지 않는다
export function addGift(gifts, who, id, day) {
  const was = plain(gifts) && own(gifts, who) ? gifts[who] : { items: {} };
  return { ...gifts, [who]: { items: { ...was.items, [id]: (was.items[id] || 0) + 1 }, last: day } };
}
export const copyGifts = (gifts) => Object.fromEntries(Object.entries(plain(gifts) ? gifts : {}).map(([who, e]) => [who, { items: { ...e.items }, last: e.last }]));

// 저장된 것에서 맞는 것만 남긴다. room(종류): 건넬 수 있었던 수(가진 적 있는 수에서 다른 데 쓴 수를 뺀 것). 그보다 많이 건넨 기록은 줄인다.
// dropped: 고치거나 뺀 항목의 수
export function trimGifts(raw, known, room = () => Infinity) {
  if (raw == null) return { gifts: {}, dropped: 0 };
  if (!plain(raw)) return { gifts: {}, dropped: 1 };
  const gifts = {}, used = {};
  let dropped = Object.keys(raw).filter((who) => !knownNeighbor(who)).length;
  for (const who of NEIGHBOR_IDS) {
    if (!own(raw, who)) continue;
    const e = raw[who];
    if (!plain(e) || !plain(e.items) || !validGiftDay(e.last)) { dropped++; continue; }
    const items = {};
    for (const [id, n] of Object.entries(e.items)) {
      const keep = known(id) && count(n) ? Math.min(n, Math.max(0, room(id) - (used[id] || 0))) : 0;
      if (keep >= 1) { items[id] = keep; used[id] = (used[id] || 0) + keep; }
      if (keep !== n) dropped++;
    }
    if (Object.keys(items).length) gifts[who] = { items, last: e.last };
  }
  return { gifts, dropped };
}
