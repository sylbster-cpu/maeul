// 농원의 규칙과 기록 (2026-12-24, 16단계 "목축, 양봉, 과수원". 세 가지를 한데 두는 생각은 GPT 초안 #116에서 이어받았고 돌보는 방식은 새로 정했다).
// 세 곳은 돌보는 방식이 서로 다르고, 그 방식이 거두는 수에 드러난다:
//   사과나무: 때를 고른다. 붉으면 딸 수 있고, 더 두어 단물이 들면 더 많이 딴다.
//   벌통: 자리를 고른다. 철마다 벌이 많이 모이는 자리가 달라, 그곳에 두면 꿀이 더 찬다.
//   양: 손으로 빗는다. 하루 한 번 빗어 준 날만큼 털이 는다.
// 모두 실제 시간으로 자라고, 게임을 닫아도 자란다. 오래 쉬어도 떨어지거나 죽거나 줄지 않는다(로드맵 16단계 "오래 쉬어도 복귀할 수 있다").
// 기록은 이 브라우저에만 따로 둔다(maeul:care). 집 저장, 공유 링크, Firebase, 다른 생활의 기록과 섞지 않는다(AGENTS.md 규칙 6).
// 바꾸는 것은 모두 validate → apply 를 지나고 되돌리는 명령(inverseOf)이 있다. three.js 와 DOM 을 부르지 않는다.
// 판 수와 받은 잎전, 주민에게 건넨 수, 만드는 데 쓴 수도 이 기록에 적는다(가진 수와 한 번에 적혀야 도중에 끊겨도 반만 적히지 않는다)
import { validDay } from './gathering.js';
import { SEASONS } from './season.js';
import { addGift, copyGifts, giftCount, giftSpend, giftedOn, giftsFit, knownNeighbor, trimGifts } from './gifts.js';
import { copyTraded, isTradeStep, tradeApply, tradeCheck, tradedFits, tradedNet, trimTraded } from './trade-log.js';
import { amount, countsHold, priceOf, sellCount, trimSold } from './market.js';

export const HOUR = 3600000;
// 거두는 것. 이름은 market.js PRICES 와 같다(단위 시험이 본다)
export const YIELDS = Object.freeze({
  apple: Object.freeze({ label: '사과', unit: '개' }),
  honey: Object.freeze({ label: '꿀', unit: '병' }),
  wool: Object.freeze({ label: '양털', unit: '뭉치' }),
});
export const YIELD_ORDER = Object.freeze(Object.keys(YIELDS));
// 만드는 것(광장 작업대). 집에만 놓는다: 공동 쉼터의 가구 종류는 운영 보안 규칙에 있어 따로 승인을 받아야 한다. 이름은 parts.js 의 부품 이름과 같다
export const CARE_MAKES = Object.freeze({
  apple_basket: Object.freeze({ label: '사과 바구니', cost: Object.freeze({ apple: 3 }) }),
  honey_pot: Object.freeze({ label: '꿀단지', cost: Object.freeze({ honey: 2 }) }),
  apple_pie: Object.freeze({ label: '꿀사과 파이', cost: Object.freeze({ apple: 2, honey: 1 }) }),
  wool_cushion: Object.freeze({ label: '양털 방석', cost: Object.freeze({ wool: 2 }) }),
  wool_rug: Object.freeze({ label: '양털 깔개', cost: Object.freeze({ wool: 4 }) }),
});
export const CARE_MAKE_ORDER = Object.freeze(Object.keys(CARE_MAKES));

// ---- 자리 (commons.js 의 ORCHARD 안. 조건은 test/care.test.mjs 가 지킨다) ----
const at = (x, z, sx, sz) => Object.freeze({ x, z, stand: Object.freeze({ x: sx, z: sz }) });
export const TREE_SPOTS = Object.freeze([at(4.5, -43.5, 5.5, -41.9), at(4.5, -48.5, 5.5, -46.9), at(4.5, -53.5, 5.5, -51.9)]);
export const HIVE_SPOTS = Object.freeze({
  apple: Object.freeze({ label: '사과나무 곁', ...at(8.5, -55, 8.5, -53.3) }),
  flower: Object.freeze({ label: '꽃밭', ...at(14, -54.5, 14, -52.8) }),
  wood: Object.freeze({ label: '솔숲 그늘', ...at(20.5, -55, 20.5, -53.3) }),
});
export const HIVE_ORDER = Object.freeze(Object.keys(HIVE_SPOTS));
// 양의 물통과 건초 더미(지나가지 못한다)
export const ORCHARD_PROPS = Object.freeze([Object.freeze({ kind: 'trough', x: 22.5, z: -50.5, r: 0.7 }), Object.freeze({ kind: 'hay', x: 21.8, z: -39.9, r: 0.75 }), Object.freeze({ kind: 'hay', x: 2.2, z: -55.8, r: 0.75 })]);
// 양이 서성이는 자리. 양마다 셋을 돌아간다
export const SHEEP = Object.freeze([
  Object.freeze({ label: '구름이', spots: Object.freeze([[17.5, -42.5], [20.5, -44], [18.5, -46]].map(([x, z]) => Object.freeze({ x, z }))) }),
  Object.freeze({ label: '몽실이', spots: Object.freeze([[21, -47.5], [17, -48.5], [21.5, -41.5]].map(([x, z]) => Object.freeze({ x, z }))) }),
]);

// ---- 자라는 시간과 거두는 수 (Claude 가 정한 초기값) ----
export const APPLE = Object.freeze({ green: 2 * HOUR, red: 4 * HOUR, sweet: 10 * HOUR, few: 2, many: 4 });
export const HONEY = Object.freeze({ full: 6 * HOUR, few: 2, many: 3 });
export const WOOL = Object.freeze({ full: 20 * HOUR, base: 1, brushMax: 2 });
// 그 철에 벌이 많이 모이는 자리. 화면은 벌의 수로만 보인다(글로 알려 주지 않는다)
export const BEST_SPOT = Object.freeze({ spring: 'apple', summer: 'flower', autumn: 'wood', winter: 'apple' });
// 자리마다 나와 있는 벌의 수(그림). 벌통이 있는 자리에는 하나 더 난다
export const beesAt = (spot, season) => (BEST_SPOT[season] === spot ? 4 : 1);

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (n) => Number.isSafeInteger(n) && n >= 1;
const validTime = (t) => Number.isSafeInteger(t) && t > 0;
export const knownYield = (id) => typeof id === 'string' && own(YIELDS, id);
export const knownCareMake = (id) => typeof id === 'string' && own(CARE_MAKES, id);
const knownSpot = (id) => typeof id === 'string' && own(HIVE_SPOTS, id);

// ---- 기록 ----
// state = { version, trees: [마지막으로 딴 때(ms) 또는 0], hive: { spot: 자리, at: 마지막으로 뜨거나 옮긴 때 또는 0 },
//   sheep: [{ at: 마지막으로 깎은 때 또는 0, brushed: 깎은 뒤 빗어 준 날의 수, last: 마지막으로 빗은 날 또는 null }],
//   got: { 거둔 것: { count, first: 처음 거둔 날 } }, made: { 만든 것: 수 }, gifts, sold: { 거둔 것: 판 수 }, earned: 받은 잎전, traded: 친구와 주고받은 것(trade-log.js) }
// 0 인 때는 아직 한 번도 거두지 않았다는 뜻이고 처음부터 거둘 것이 있다(처음 온 날 기다리지 않게)
export const CARE_KEY = 'maeul:care';
// 2판(2026-12-24): 친구와 주고받은 것(traded)이 생겼다. 1판 기록은 그것을 비운 2판이다
export const CARE_VERSION = 2;
export const createCareState = () => ({ version: CARE_VERSION, trees: TREE_SPOTS.map(() => 0), hive: { spot: 'wood', at: 0 }, sheep: SHEEP.map(() => ({ at: 0, brushed: 0, last: null })), got: {}, made: {}, gifts: {}, sold: {}, earned: 0, traded: {} });

const passed = (at, now, first) => (at === 0 ? first : Math.max(0, now - at)); // 기기 시계를 되돌리면 막 거둔 것으로 본다
// stage: 0 잎만, 1 풋사과, 2 붉은 사과(딸 수 있다), 3 단물이 든 사과. left: 다음 모습까지 남은 ms
export function treeGrowth(state, i, now) {
  const p = passed(state.trees[i], now, APPLE.red), stage = p >= APPLE.sweet ? 3 : p >= APPLE.red ? 2 : p >= APPLE.green ? 1 : 0;
  return { stage, count: stage === 3 ? APPLE.many : stage === 2 ? APPLE.few : 0, left: stage === 3 ? 0 : (stage === 2 ? (state.trees[i] === 0 ? Infinity : APPLE.sweet - p) : APPLE.red - p) };
}
export function hiveGrowth(state, now, season) {
  const p = passed(state.hive.at, now, HONEY.full), ready = p >= HONEY.full;
  return { spot: state.hive.spot, ready, count: ready ? (BEST_SPOT[season] === state.hive.spot ? HONEY.many : HONEY.few) : 0, left: Math.max(0, HONEY.full - p), share: Math.min(1, p / HONEY.full) };
}
export function sheepGrowth(state, i, now, day) {
  const s = state.sheep[i], p = passed(s.at, now, WOOL.full), ready = p >= WOOL.full;
  return { ready, brushed: s.brushed, brushedToday: s.last === day, count: WOOL.base + s.brushed, left: Math.max(0, WOOL.full - p) };
}

// ---- 가진 수 ----
export function careSpend(made) {
  const out = {};
  for (const [item, n] of Object.entries(plain(made) ? made : {})) if (knownCareMake(item)) for (const [id, need] of Object.entries(CARE_MAKES[item].cost)) out[id] = (out[id] || 0) + need * n;
  return out;
}
export const gotCount = (state, id) => (state?.got && own(state.got, id) ? state.got[id].count : 0);
export const careMade = (state, item) => (state?.made && own(state.made, item) ? state.made[item] : 0);
export const careSold = (state, id) => (state?.sold && own(state.sold, id) ? state.sold[id] : 0);
// 거두거나 친구에게 받아 온 수(친구에게 보낸 것은 뺀다)
const hadCount = (state, id) => gotCount(state, id) + tradedNet(state?.traded, id);
// 가진 수 (거둔 수 + 친구와 주고받은 합 − 만드는 데 쓴 수 − 주민에게 건넨 수 − 판 수)
export const careLeft = (state, id) => (knownYield(id) ? Math.max(0, hadCount(state, id) - (careSpend(state?.made)[id] || 0) - giftCount(state?.gifts, id) - careSold(state, id)) : 0);
export const careNeeds = (state, item) => Object.entries(CARE_MAKES[item].cost).map(([id, need]) => ({ kind: 'care', id, need, have: careLeft(state, id) }));
export const careCostText = (item) => Object.entries(CARE_MAKES[item].cost).map(([id, n]) => `${YIELDS[id].label} ${n}${YIELDS[id].unit}`).join(', ');

// ---- 할 수 있는가 ----
const no = (reason, more) => ({ ok: false, reason, ...more });
export function careMakeCheck(state, item) {
  if (!knownCareMake(item)) return no('만들 수 없는 것입니다');
  const lack = careNeeds(state, item).find((n) => n.have < n.need);
  return lack ? no(`${YIELDS[lack.id].label} ${lack.need}${YIELDS[lack.id].unit}${lack.id === 'honey' ? '이' : '가'} 필요합니다 (가진 것 ${lack.have}${YIELDS[lack.id].unit}) · 농원에서 거둡니다`) : { ok: true };
}
function giveCheck(state, who, id, day) {
  if (!knownNeighbor(who)) return no('모르는 주민입니다');
  if (!knownYield(id)) return no('건넬 수 없는 것입니다');
  if (!validDay(day)) return no('날짜가 맞지 않습니다');
  if (giftedOn(state.gifts, who, day)) return no('오늘은 이미 건넸습니다', { again: true });
  return careLeft(state, id) < 1 ? no(`가진 ${YIELDS[id].label} 없음`) : { ok: true };
}
function sellCheck(state, id, n, day) {
  if (!knownYield(id)) return no('팔 수 없는 것입니다');
  if (!sellCount(n)) return no('수가 맞지 않습니다');
  if (!validDay(day)) return no('날짜가 맞지 않습니다');
  if (careLeft(state, id) < n) return no(`가진 ${YIELDS[id].label} ${careLeft(state, id)}${YIELDS[id].unit}`);
  return amount(state.earned + priceOf(id, day) * n) ? { ok: true } : no('잎전을 더 받을 수 없습니다');
}
const treesFit = (list) => Array.isArray(list) && list.length === TREE_SPOTS.length && list.every((t) => t === 0 || validTime(t));
const hiveFits = (h) => plain(h) && Object.keys(h).length === 2 && knownSpot(h.spot) && (h.at === 0 || validTime(h.at));
const oneSheepFits = (s) => plain(s) && Object.keys(s).length === 3 && (s.at === 0 || validTime(s.at)) && Number.isInteger(s.brushed) && s.brushed >= 0 && s.brushed <= WOOL.brushMax
  && (s.last === null ? s.brushed === 0 : validDay(s.last));
const sheepFit = (list) => Array.isArray(list) && list.length === SHEEP.length && list.every(oneSheepFits);
const entryFits = (e) => plain(e) && Object.keys(e).length === 2 && count(e.count) && validDay(e.first);
const gotFits = (got) => plain(got) && Object.entries(got).every(([id, e]) => knownYield(id) && entryFits(e));
// 만들고 건네고 판 수의 합이 거둔 수를 넘지 않는가
function usesHold(cmd) {
  if (!tradedFits(cmd.traded ?? {}, knownYield) || !countsHold(cmd.made, knownCareMake) || !giftsFit(cmd.gifts, knownYield) || !countsHold(cmd.sold, knownYield)) return false;
  const spend = careSpend(cmd.made), given = giftSpend(cmd.gifts);
  return YIELD_ORDER.every((id) => (spend[id] || 0) + (given[id] || 0) + (cmd.sold[id] || 0) <= hadCount(cmd, id));
}

export function validate(state, cmd) {
  if (isTradeStep(cmd?.type)) return tradeCheck(state.traded, cmd, knownYield, (id) => careLeft(state, id));
  const timed = () => validTime(cmd.at) && validDay(cmd.day);
  switch (cmd?.type) {
    case 'pickApple': // 명령에는 나무와 때, 날짜만 있다. 몇 개인지는 규칙이 정한다
      if (!Number.isInteger(cmd.tree) || !TREE_SPOTS[cmd.tree] || !timed()) return no('사과나무나 시각이 맞지 않습니다');
      return treeGrowth(state, cmd.tree, cmd.at).count > 0 ? { ok: true } : no('아직 붉지 않습니다');
    case 'takeHoney':
      if (!timed() || !SEASONS.includes(cmd.season)) return no('시각이 맞지 않습니다');
      return hiveGrowth(state, cmd.at, cmd.season).ready ? { ok: true } : no('아직 꿀이 차지 않았습니다');
    case 'moveHive': // 꿀이 찼으면 먼저 뜬다(옮기면 처음부터 모으므로 잃지 않게). 계절은 찼는지를 가르지 않는다
      if (!knownSpot(cmd.spot) || !validTime(cmd.at)) return no('옮길 수 없는 자리입니다');
      if (cmd.spot === state.hive.spot) return no('이미 그 자리에 있습니다');
      return hiveGrowth(state, cmd.at, null).ready ? no('꿀을 먼저 떠 주세요') : { ok: true };
    case 'brush':
      if (!Number.isInteger(cmd.sheep) || !SHEEP[cmd.sheep] || !validDay(cmd.day)) return no('양이나 날짜가 맞지 않습니다');
      if (state.sheep[cmd.sheep].last === cmd.day) return no('오늘은 이미 빗어 주었습니다', { again: true });
      return { ok: true };
    case 'shear':
      if (!Number.isInteger(cmd.sheep) || !SHEEP[cmd.sheep] || !timed()) return no('양이나 시각이 맞지 않습니다');
      return sheepGrowth(state, cmd.sheep, cmd.at, cmd.day).ready ? { ok: true } : no('아직 털이 짧습니다');
    case 'make': return careMakeCheck(state, cmd.item);
    case 'give': return giveCheck(state, cmd.who, cmd.id, cmd.day);
    case 'sell': return sellCheck(state, cmd.id, cmd.n, cmd.day);
    case 'setCare':
      return treesFit(cmd.trees) && hiveFits(cmd.hive) && sheepFit(cmd.sheep) && gotFits(cmd.got) && usesHold(cmd) && amount(cmd.earned) ? { ok: true } : no('농원 기록이 맞지 않습니다');
    default: return no('모르는 명령입니다');
  }
}

const copy = (s) => ({ trees: [...s.trees], hive: { ...s.hive }, sheep: s.sheep.map((x) => ({ ...x })), got: Object.fromEntries(Object.entries(s.got).map(([k, e]) => [k, { ...e }])), made: { ...s.made }, gifts: copyGifts(s.gifts), sold: { ...s.sold }, earned: s.earned, traded: copyTraded(s.traded) });
// 명령을 적용한 새 상태를 돌려준다. 받은 상태는 고치지 않는다
export function apply(state, cmd) {
  if (cmd.type === 'setCare') return { version: CARE_VERSION, ...copy(cmd) };
  const next = { version: CARE_VERSION, ...copy(state) };
  const gain = (id, n) => { next.got[id] = own(next.got, id) ? { count: next.got[id].count + n, first: next.got[id].first } : { count: n, first: cmd.day }; };
  if (cmd.type === 'pickApple') { gain('apple', treeGrowth(state, cmd.tree, cmd.at).count); next.trees[cmd.tree] = cmd.at; }
  else if (cmd.type === 'takeHoney') { gain('honey', hiveGrowth(state, cmd.at, cmd.season).count); next.hive.at = cmd.at; }
  else if (cmd.type === 'moveHive') next.hive = { spot: cmd.spot, at: cmd.at };
  else if (cmd.type === 'brush') { const s = next.sheep[cmd.sheep]; s.brushed = Math.min(WOOL.brushMax, s.brushed + 1); s.last = cmd.day; }
  else if (cmd.type === 'shear') { gain('wool', sheepGrowth(state, cmd.sheep, cmd.at, cmd.day).count); next.sheep[cmd.sheep] = { at: cmd.at, brushed: 0, last: state.sheep[cmd.sheep].last }; }
  else if (cmd.type === 'make') next.made[cmd.item] = (next.made[cmd.item] || 0) + 1;
  else if (cmd.type === 'give') next.gifts = addGift(next.gifts, cmd.who, cmd.id, cmd.day);
  else if (isTradeStep(cmd.type)) next.traded = tradeApply(state.traded, cmd);
  else if (cmd.type === 'sell') { next.sold[cmd.id] = (next.sold[cmd.id] || 0) + cmd.n; next.earned += priceOf(cmd.id, cmd.day) * cmd.n; }
  return next;
}
// 명령을 되돌리는 명령. 적용하기 전의 상태로 구한다. 어느 명령이든 그 전의 기록 전체로 돌아간다
export const inverseOf = (state) => ({ type: 'setCare', ...copy(state) });

// 기기 시계가 앞서 있을 때 거둔 자리는 시계를 바로잡으면 그때까지 자라지 않는다. 지금보다 뒤인 때를 지금으로 당기는 명령(당길 것이 없으면 null).
// 1분 안쪽의 차이는 시계의 흔들림으로 보고 그대로 둔다
export function settleClock(state, now) {
  const ahead = (t) => t > now + 60000, pull = (t) => (ahead(t) ? now : t);
  if (!validTime(now) || ![...state.trees, state.hive.at, ...state.sheep.map((s) => s.at)].some(ahead)) return null;
  const next = copy(state);
  return { type: 'setCare', ...next, trees: next.trees.map(pull), hive: { ...next.hive, at: pull(next.hive.at) }, sheep: next.sheep.map((s) => ({ ...s, at: pull(s.at) })) };
}

export function createCareStore(initial = createCareState()) {
  let state = initial;
  const listeners = new Set();
  return {
    get state() { return state; },
    can: (cmd) => validate(state, cmd),
    dispatch(cmd) {
      const result = validate(state, cmd);
      if (!result.ok) return result;
      const inverse = inverseOf(state); state = apply(state, cmd);
      for (const fn of listeners) fn(cmd);
      return { ok: true, inverse };
    },
    replace(next) { state = next; for (const fn of listeners) fn({ type: 'replace' }); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

// ---- 저장 ----
export const serializeCare = (s) => JSON.stringify({ format: 'care-log', ...copy(s), version: CARE_VERSION });
// 글자를 기록으로 되읽는다. 맞지 않는 항목은 그것만 걸러 내고 나머지는 남긴다. 던지지 않는다
export function parseCare(text) {
  try {
    const d = JSON.parse(text);
    if (!plain(d) || d.format !== 'care-log') return no('농원 기록의 형식이 다릅니다');
    if (Number(d.version) > CARE_VERSION) return no('더 새로운 판에서 저장한 농원 기록이라 읽을 수 없습니다', { newer: true });
    if (d.version !== 1 && d.version !== CARE_VERSION) return no('농원 기록의 판을 알 수 없습니다');
    const blank = createCareState(); let dropped = 0;
    const pick = (value, fits, other) => { if (fits(value)) return value; dropped++; return other; };
    const trees = blank.trees.map((_, i) => pick(d.trees?.[i], (t) => t === 0 || validTime(t), 0));
    const hive = pick(d.hive, hiveFits, blank.hive), sheep = blank.sheep.map((s, i) => pick(d.sheep?.[i], oneSheepFits, s));
    const got = {}; for (const [id, e] of Object.entries(plain(d.got) ? d.got : {})) if (knownYield(id) && entryFits(e)) got[id] = { ...e }; else dropped++;
    // 만든 수, 건넨 수, 판 수는 거둔 수로 감당되는 만큼만 남긴다
    const deals = trimTraded(d.traded, knownYield, (id) => got[id]?.count || 0);
    const made = {}, used = {}, room = (id) => (got[id]?.count || 0) + tradedNet(deals.traded, id) - (used[id] || 0);
    for (const [item, n] of Object.entries(plain(d.made) ? d.made : {})) {
      const keep = knownCareMake(item) && count(n) ? Math.min(n, ...Object.entries(CARE_MAKES[item].cost).map(([id, need]) => Math.floor(room(id) / need))) : 0;
      if (keep >= 1) { made[item] = keep; for (const [id, need] of Object.entries(CARE_MAKES[item].cost)) used[id] = (used[id] || 0) + need * keep; }
      if (keep !== n) dropped++;
    }
    const gave = trimGifts(d.gifts, knownYield, room), sales = trimSold(d.sold, knownYield, (id) => room(id) - giftCount(gave.gifts, id));
    const earned = pick(d.earned, amount, 0), store = createCareStore();
    const result = store.dispatch({ type: 'setCare', trees, hive, sheep, got, made, gifts: gave.gifts, sold: sales.sold, earned, traded: deals.traded });
    return result.ok ? { ok: true, state: store.state, dropped: dropped + gave.dropped + sales.dropped + deals.dropped } : result;
  } catch { return no('농원 기록을 읽을 수 없습니다'); }
}
const isNewer = (text) => { try { const d = JSON.parse(text); return d?.format === 'care-log' && Number(d.version) > CARE_VERSION; } catch { return false; } };
// 저장소 하나에 읽고 쓴다. 농사 기록(farming.js createFarmSaver)과 같은 규칙이다: 읽지 못한 기록은 옆(:broken)에 남기고, 더 새로운 판은 덮어쓰지 않는다
export function createCareSaver(storage, key = CARE_KEY) {
  return {
    available: !!storage,
    load() {
      if (!storage) return null;
      let text = null;
      try { text = storage.getItem(key); } catch { return null; }
      if (text === null) return { ok: true, state: createCareState(), dropped: 0 };
      const result = parseCare(text);
      if ((!result.ok && !result.newer) || result.dropped > 0) { // 몇 항목만 걸러 냈을 때도 원문을 남긴다
        try { if (storage.getItem(`${key}:broken`) === null) storage.setItem(`${key}:broken`, text); } catch { /* 남기지 못해도 계속한다 */ } }
      return result;
    },
    save(state) {
      if (!storage) return false;
      try { const now = storage.getItem(key); if (now !== null && isNewer(now)) return false; storage.setItem(key, serializeCare(state)); return true; } catch { return false; }
    },
    newerStored() { try { const now = storage?.getItem(key) ?? null; return now !== null && isNewer(now); } catch { return false; } },
  };
}

// ---- 손으로 빗기 (화면은 brush-ui.js. 기록이 아니다: 다 빗은 뒤에 brush 명령 하나로만 적는다) ----
// 손가락이 양의 몸 위를 지나간 길이를 센다. 자리는 몸 가운데를 0,0 으로, 반지름을 1 로 본 값이다. 실패가 없고, 단추만 눌러도 끝난다(요리 손질과 같다)
export const BRUSH = Object.freeze({ need: 9, tap: 1.5, step: 0.9, edge: 1.15 });
export const startBrush = () => ({ stroked: 0, done: false });
export const brushProgress = (state) => (state.done ? 1 : Math.min(1, state.stroked / BRUSH.need));
const stroke = (state, n) => { const stroked = Math.min(BRUSH.need, state.stroked + n); return { stroked, done: stroked >= BRUSH.need - 1e-6 }; };
export function brushMove(state, from, to) {
  const on = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.hypot(p.x, p.y) <= BRUSH.edge;
  if (state.done || !on(from) || !on(to)) return state;
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  return d === 0 || d > BRUSH.step ? state : stroke(state, d); // 한 번에 건너뛴 것은 빗은 것이 아니다
}
export const brushTap = (state) => (state.done ? state : stroke(state, BRUSH.tap));
