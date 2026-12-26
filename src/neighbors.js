// 마을 주민 (2026-12-23, 15단계 "마을 이야기와 장터"의 첫 묶음). 이름은 GPT 초안 #116의 주민 셋을 이어받았다.
// 세 주민이 때에 따라 마을의 다른 곳에 나와 있다. 이야기를 나누거나 가진 것을 하나 건네면 조금씩 가까워진다.
// 이야기는 하루(한국 날짜) 한 번, 건네기는 주민마다 하루 하나까지 센다. 며칠 쉬어도 멀어지지 않는다. 건네지 않아도 이야기만으로 가까워진다.
// 가까워진 정도는 이야기한 날(이 기록)과 건넨 것(농사·채집 기록의 gifts, gifts.js)에서 셈하고 따로 적지 않는다.
// 기록은 이 브라우저에만 둔다(maeul:neighbors). 집 저장, 공유 링크, Firebase 와 섞지 않는다. three.js 와 DOM 을 부르지 않는다.
// 모든 변경은 validateNeighbor → applyNeighbor 를 지난다. 반대 명령은 inverseNeighbor
import { NEIGHBOR_IDS, knownNeighbor, validGiftDay } from './gifts.js';
import { CROPS, CROP_ORDER } from './farming.js';
import { FISH, FISH_ORDER } from './fishing.js';
import { GATHER, GATHER_ORDER } from './gathering.js';
import { YIELDS, YIELD_ORDER } from './care.js';
import { FINDS as ISLE_FINDS, FIND_ORDER as ISLE_ORDER } from './isle.js';
import { FINDS as WOOD_FINDS, FIND_ORDER as WOOD_ORDER } from './wood.js';
import { FINDS as HUNT_FINDS, FIND_ORDER as HUNT_ORDER } from './hunt.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const spot = (x, z, place) => Object.freeze({ x, z, place });
// coat: 상의 빛깔(내 상의, 친구 표식의 빛깔과 겹치지 않게), hair: 머리 빛깔의 배율(villager-art.js setHair), hat: 쓰는 것(neighbors-view.js), look: 머리 모양과 눈매(villager-art.js)
// likes: 좋아하는 것(하나에 더 가까워진다). 처음부터 알려 주지 않고, 건네 본 뒤에 수첩에 적힌다
// spots: 때마다 나와 있는 두 자리. 그 사이를 이따금 오간다. 자리의 조건은 test/neighbors.test.mjs 가 지킨다
export const NEIGHBORS = Object.freeze({
  dani: Object.freeze({
    label: '단이', about: '밭과 부엌을 좋아하는 주민', coat: 0xd9764f, hair: Object.freeze([1.02, 0.92, 0.82]), hat: 'straw', look: 'braids',
    likes: Object.freeze(['strawberry', 'mushroom', 'goby', 'honey', 'moss']),
    spots: Object.freeze({
      dawn: Object.freeze([spot(49.5, -32.5, '초원의 밭 옆'), spot(42.5, -33.5, '초원의 밭 옆')]),
      day: Object.freeze([spot(18.5, -29.5, '광장 작업대 옆'), spot(20.5, -28.5, '광장 작업대 옆')]),
      dusk: Object.freeze([spot(8.5, -21.5, '광장 분수 앞'), spot(6.5, -22.5, '광장 분수 앞')]),
      night: Object.freeze([spot(18.5, -22.5, '광장 화단 옆'), spot(16.5, -21.5, '광장 화단 옆')]),
    }),
  }),
  haesol: Object.freeze({
    label: '해솔', about: '바다와 물고기를 좋아하는 주민', coat: 0x2f6f8f, hair: Object.freeze([0.74, 0.74, 0.76]), hat: 'cap', look: 'short',
    likes: Object.freeze(['mackerel', 'pinecone', 'turnip', 'apple', 'pearl']),
    spots: Object.freeze({
      dawn: Object.freeze([spot(16.5, 28.5, '바닷가'), spot(19.5, 28.5, '바닷가')]),
      day: Object.freeze([spot(16.5, 28.5, '바닷가'), spot(8.5, 28.5, '바닷가')]),
      dusk: Object.freeze([spot(26.5, 12.5, '연못가'), spot(29.5, 12.5, '연못가')]),
      night: Object.freeze([spot(8.5, -28.5, '광장 연주대 앞'), spot(6.5, -29.5, '광장 연주대 앞')]),
    }),
  }),
  boreum: Object.freeze({
    label: '보름', about: '풀숲과 밤하늘을 좋아하는 주민', coat: 0x7a5c9e, hair: Object.freeze([1.2, 1.22, 1.24]), hat: 'scarf', look: 'curls',
    likes: Object.freeze(['sunflower', 'feather', 'medaka', 'wool', 'thread']),
    spots: Object.freeze({
      dawn: Object.freeze([spot(31.5, -28.5, '초원 어귀'), spot(33.5, -29.5, '초원 어귀')]),
      day: Object.freeze([spot(48.5, -28.5, '초원 한가운데'), spot(44.5, -26.5, '초원 한가운데')]),
      dusk: Object.freeze([spot(41.5, -21.5, '초원의 꽃밭 옆'), spot(43.5, -23.5, '초원의 꽃밭 옆')]),
      night: Object.freeze([spot(14.5, -29.5, '광장 벤치 옆'), spot(15.5, -28.5, '광장 벤치 옆')]),
    }),
  }),
});
export const neighborPlace = (who, phase) => { const list = NEIGHBORS[who].spots; return (own(list, phase) ? list[phase] : list.day)[0].place; };
export const TALK_RADIUS = 2.4; // 이만큼 다가서면 이야기할 수 있다

// ---- 건넬 수 있는 것 ----
export const giftKind = (id) => (own(CROPS, id) ? 'crop' : own(FISH, id) ? 'fish' : own(GATHER, id) ? 'found' : own(YIELDS, id) ? 'care' : own(ISLE_FINDS, id) ? 'isle' : own(WOOD_FINDS, id) ? 'wood' : own(HUNT_FINDS, id) ? 'hunt' : null);
export const giftInfo = (id) => { const kind = giftKind(id); return kind === 'crop' ? CROPS[id] : kind === 'fish' ? { ...FISH[id], unit: '마리' } : kind === 'care' ? YIELDS[id] : kind === 'isle' ? ISLE_FINDS[id] : kind === 'wood' ? WOOD_FINDS[id] : kind === 'hunt' ? HUNT_FINDS[id] : kind ? GATHER[id] : null; };
export const GIFT_ORDER = Object.freeze([...CROP_ORDER, ...FISH_ORDER, ...GATHER_ORDER, ...YIELD_ORDER, ...ISLE_ORDER, ...WOOD_ORDER, ...HUNT_ORDER]);
export const loves = (who, id) => knownNeighbor(who) && NEIGHBORS[who].likes.includes(id);

// ---- 가까워진 정도 ----
export const GIFT_POINTS = 1, LOVED_POINTS = 2;
// from: 이만큼부터 그 사이다. 이야기만 하면 닷새, 열이틀, 스무나흘째다(초기값)
export const BONDS = Object.freeze([
  Object.freeze({ id: 'none', from: 0, label: '아직 모르는 사이' }),
  Object.freeze({ id: 'met', from: 1, label: '인사하는 사이' }),
  Object.freeze({ id: 'neighbor', from: 5, label: '가까운 이웃' }),
  Object.freeze({ id: 'friend', from: 12, label: '친구' }),
  Object.freeze({ id: 'old', from: 24, label: '오랜 친구' }),
]);
// 농사, 채집, 농원, 섬, 그늘숲 기록의 건넨 것을 주민 하나로 모은다: { 종류: 수 }
export function giftsOf(who, ...lists) {
  const out = {};
  for (const gifts of lists) for (const [id, n] of Object.entries(gifts && own(gifts, who) ? gifts[who].items : {})) out[id] = (out[id] || 0) + n;
  return out;
}
export function bondPoints(state, who, items = {}) {
  let points = state?.met && own(state.met, who) ? state.met[who].days : 0;
  for (const [id, n] of Object.entries(items)) points += n * (loves(who, id) ? LOVED_POINTS : GIFT_POINTS);
  return points;
}
export const bondOf = (points) => BONDS.reduce((at, b, i) => (points >= b.from ? i : at), 0);

// ---- 기록 ----
// state = { version, met: { 주민: { first: 처음 이야기한 날, last: 마지막으로 이야기한 날, days: 이야기한 날의 수 } } }
export const NEIGHBOR_KEY = 'maeul:neighbors';
export const NEIGHBOR_VERSION = 1;
export const emptyNeighbors = () => ({ version: NEIGHBOR_VERSION, met: {} });
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const entryFits = (e) => plain(e) && Object.keys(e).length === 3 && validGiftDay(e.first) && validGiftDay(e.last) && Number.isSafeInteger(e.days) && e.days >= 1;
const stateFits = (state) => state?.version === NEIGHBOR_VERSION && plain(state.met);
export const talkedOn = (state, who, day) => !!state?.met && own(state.met, who) && state.met[who].last === day;

// 저장된 글을 읽는다. { ok: true, state } | { ok: false, newer }. 던지지 않는다. ok 가 아니면 화면은 그 위에 쓰지 않는다
export function readNeighbors(raw) {
  if (raw == null) return { ok: true, state: emptyNeighbors() };
  try {
    const d = JSON.parse(raw);
    if (Number.isSafeInteger(d?.version) && d.version > NEIGHBOR_VERSION) return { ok: false, newer: true };
    if (!stateFits(d) || !Object.entries(d.met).every(([who, e]) => knownNeighbor(who) && entryFits(e))) return { ok: false, newer: false };
    return { ok: true, state: { version: NEIGHBOR_VERSION, met: Object.fromEntries(Object.entries(d.met).map(([who, e]) => [who, { ...e }])) } };
  } catch { return { ok: false, newer: false }; }
}
// 명령: { type: 'talk', who, day } 그날 처음 이야기했다. { type: 'setMet', who, entry } 그 주민의 기록을 그대로 바꾼다(null 이면 지운다. talk 의 반대 명령)
export function validateNeighbor(state, cmd) {
  if (!stateFits(state) || !knownNeighbor(cmd?.who)) return false;
  if (cmd.type === 'talk') return validGiftDay(cmd.day) && !talkedOn(state, cmd.who, cmd.day);
  return cmd.type === 'setMet' && (cmd.entry === null || entryFits(cmd.entry));
}
export function applyNeighbor(state, cmd) {
  if (!validateNeighbor(state, cmd)) return null;
  const met = { ...state.met }, was = own(met, cmd.who) ? met[cmd.who] : null;
  if (cmd.type === 'talk') met[cmd.who] = was ? { first: was.first, last: cmd.day, days: was.days + 1 } : { first: cmd.day, last: cmd.day, days: 1 };
  else if (cmd.entry) met[cmd.who] = { ...cmd.entry };
  else delete met[cmd.who];
  return { version: NEIGHBOR_VERSION, met };
}
export function inverseNeighbor(state, cmd) {
  if (!validateNeighbor(state, cmd)) return null;
  return { type: 'setMet', who: cmd.who, entry: own(state.met, cmd.who) ? { ...state.met[cmd.who] } : null };
}
export const serializeNeighbors = (state) => JSON.stringify({ version: NEIGHBOR_VERSION, met: Object.fromEntries(NEIGHBOR_IDS.filter((who) => own(state.met, who)).map((who) => [who, state.met[who]])) });

// ---- 수첩에 적을 것 ----
// 이야기했거나 무엇을 건넨 주민만 적는다. unmet: 아직 만나지 않은 주민이 있는가(몇인지는 알리지 않는다)
export function neighborPages(state, ...given) {
  const rows = [];
  for (const who of NEIGHBOR_IDS) {
    const items = giftsOf(who, ...given), entry = state?.met && own(state.met, who) ? state.met[who] : null;
    if (!entry && !Object.keys(items).length) continue;
    const bond = bondOf(bondPoints(state, who, items));
    rows.push({ who, label: NEIGHBORS[who].label, about: NEIGHBORS[who].about, bond, bondLabel: BONDS[bond].label, first: entry?.first ?? null, days: entry?.days ?? 0,
      given: Object.values(items).reduce((a, n) => a + n, 0), liked: GIFT_ORDER.filter((id) => own(items, id) && loves(who, id)).map((id) => giftInfo(id).label) });
  }
  return { rows, unmet: rows.length < NEIGHBOR_IDS.length };
}
