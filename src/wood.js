// 그늘숲의 길과 기록(2026-12-24, 18단계). 숲 오솔길 끝에서 들어가는 깊은 숲이다. 마주하는 규칙은 shade.js 에 있다.
// 빈터 다섯을 차례로 지난다. 깊을수록 그늘이 여럿이고 가장 깊은 곳에 큰뿔 그늘이 있다. 어디서든 돌아갈 수 있고, 마주하지 않고 지나갈 수도 있다.
// 그늘을 비춰 흩으면 그늘 조각, 방울로 달래면 달빛 실을 얻는다. 어느 한쪽만 해도 도구를 고치고 집에 놓을 것을 만든다.
// 그늘 하나에서는 하루에 한 번 얻는다. 나올 그늘은 날마다 바뀐다. 불씨가 다 꺼져도 숲 어귀로 돌아올 뿐 얻은 것은 그대로 가진다.
// 기록은 이 브라우저에만 따로 둔다(maeul:wood). 집 저장, 공유 링크, Firebase, 다른 생활의 기록과 섞지 않는다(AGENTS.md 규칙 6).
// 바꾸는 것은 모두 validate → apply 를 지나고 되돌리는 명령(inverseOf)이 있다. three.js 와 DOM 을 부르지 않는다
import { validDay } from './gathering.js';
import { seededRandom } from './forest.js';
import { KINDS } from './shade.js';
import { copyLedger, emptyLedger, isLedgerStep, ledgerApply, ledgerCheck, ledgerFits, ledgerOut, trimLedger } from './goods-ledger.js';
import { createRecordSaver, createRecordStore, recordCommand } from './records.js';

export const WOOD_KEY = 'maeul:wood';
// 2판(2026-12-25): 판 것과 건넨 것(goods-ledger.js)이 생겼다. 1판 기록은 그것을 비운 2판이다
export const WOOD_VERSION = 2;
export const FINDS = Object.freeze({
  shard: Object.freeze({ label: '그늘 조각', unit: '개' }),
  thread: Object.freeze({ label: '달빛 실', unit: '가닥' }),
  horn: Object.freeze({ label: '별뿔', unit: '개' }),
});
export const FIND_ORDER = Object.freeze(Object.keys(FINDS));
// 도구 고치기(숲 어귀의 그루터기). steps[단계] = 다음 단계로 가는 데 드는 것
const gear = (label, words, ...steps) => Object.freeze({ label, words: Object.freeze(words), steps: Object.freeze(steps.map(Object.freeze)) });
export const GEARS = Object.freeze({
  lamp: gear('등불', ['멀리 비춥니다', '더 넓게 비춥니다'], { shard: 4 }, { shard: 9 }),
  bell: gear('방울', ['울릴 때가 길어집니다', '더 길어집니다'], { thread: 4 }, { thread: 9 }),
  shoes: gear('신발', ['더 자주 비킵니다', '더 빨리 비킵니다'], { shard: 3, thread: 3 }, { shard: 6, thread: 6 }),
});
export const GEAR_ORDER = Object.freeze(Object.keys(GEARS));
// 만드는 것(광장 작업대). 집에만 놓는다. 이름은 parts.js 의 부품 이름과 같다
export const WOOD_MAKES = Object.freeze({
  shade_lantern: Object.freeze({ label: '그늘 등롱', cost: Object.freeze({ shard: 4 }) }),
  moon_mobile: Object.freeze({ label: '달빛 모빌', cost: Object.freeze({ thread: 4 }) }),
  horn_stand: Object.freeze({ label: '별뿔 장식', cost: Object.freeze({ horn: 1 }) }),
});
export const WOOD_MAKE_ORDER = Object.freeze(Object.keys(WOOD_MAKES));

// ---- 숲의 길 ----
export const GLADES = 5;
const POOLS = Object.freeze([
  [['hare'], ['owl']],
  [['hare', 'hare'], ['boar'], ['fox']],
  [['owl', 'hare'], ['boar', 'hare'], ['fox', 'hare']],
  [['fox', 'boar'], ['owl', 'boar'], ['hare', 'hare', 'owl']],
  [['stag']],
]);
const dayNo = (day) => { if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다'); return Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000); };
export const weekOfDay = (day) => Math.floor((dayNo(day) + 3) / 7); // season.js 와 같은 월요일
// 그 날 빈터마다 있는 그늘들
export function woodOfDay(day) { const random = seededRandom(18120000 + dayNo(day) * 7919); return POOLS.map((pool) => pool[Math.floor(random() * pool.length)]); }

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v), count = (n) => Number.isSafeInteger(n) && n >= 1;
const no = (reason, more) => ({ ok: false, reason, ...more }), HOW = ['gone', 'friend'];
const knownLoot = (id) => typeof id === 'string' && own(FINDS, id);
export const spotKey = (glade, i) => `${glade}:${i}`;
export function createWoodState() { return { version: WOOD_VERSION, day: null, taken: [], met: {}, found: {}, gear: {}, made: {}, horn: null, ...emptyLedger() }; }

// ---- 셈 ----
export const foundCount = (s, id) => (own(s?.found || {}, id) ? s.found[id] : 0);
export const madeOf = (s, item) => (s && own(s.made, item) ? s.made[item] : 0);
export const gearOf = (s, id) => (s && own(s.gear, id) ? s.gear[id] : 0);
export const takenOn = (s, day) => (s.day === day ? s.taken : []);
export const metCount = (s, id) => (own(s?.met || {}, id) ? s.met[id].gone + s.met[id].friend : 0);
export function woodSpend({ gear = {}, made = {} }) {
  const sum = {}, add = (cost, n) => { for (const [id, need] of Object.entries(cost)) sum[id] = (sum[id] || 0) + need * n; };
  for (const [id, level] of Object.entries(gear)) if (own(GEARS, id)) GEARS[id].steps.slice(0, level).forEach((c) => add(c, 1));
  for (const [item, n] of Object.entries(made)) if (own(WOOD_MAKES, item)) add(WOOD_MAKES[item].cost, n);
  return sum;
}
// 가진 수: 얻은 것에서 고치고 만드는 데 쓴 것, 건넨 것, 판 것을 뺀다
export const woodLeft = (s, id) => foundCount(s, id) - (woodSpend(s)[id] || 0) - ledgerOut(s, id);
export const costWord = (cost) => Object.entries(cost).map(([id, n]) => `${FINDS[id].label} ${n}${FINDS[id].unit}`).join(', ');
export const woodNeeds = (s, item) => Object.entries(WOOD_MAKES[item].cost).map(([id, need]) => ({ id, label: FINDS[id].label, unit: FINDS[id].unit, need, have: woodLeft(s, id) }));
const lacks = (s, cost) => Object.entries(cost).filter(([id, n]) => woodLeft(s, id) < n).map(([id, n]) => `${FINDS[id].label} ${n}${FINDS[id].unit}`).join(', ');
// 그늘 하나에서 얻는 것. 큰뿔 그늘은 한 계절에 한 번 별뿔을 더 준다
export function lootOf(s, id, how, day) { const big = id === 'stag', loot = { [how === 'gone' ? 'shard' : 'thread']: big ? 3 : 1 }; if (big && s.horn !== weekOfDay(day)) loot.horn = 1; return loot; }

// ---- 명령 ----
const dayFits = (d) => d === null || validDay(d), takenFits = (l) => Array.isArray(l) && l.length <= 32 && new Set(l).size === l.length && l.every((k) => typeof k === 'string' && /^[0-4]:[0-3]$/.test(k));
const foundFits = (f) => plain(f) && Object.entries(f).every(([id, n]) => own(FINDS, id) && count(n)), madeFits = (m) => plain(m) && Object.entries(m).every(([id, n]) => own(WOOD_MAKES, id) && count(n));
const gearFits = (g) => plain(g) && Object.entries(g).every(([id, n]) => own(GEARS, id) && count(n) && n <= GEARS[id].steps.length), tally = (n) => Number.isSafeInteger(n) && n >= 0;
const metOne = (e) => plain(e) && tally(e.gone) && tally(e.friend) && e.gone + e.friend >= 1 && validDay(e.first), metFits = (m) => plain(m) && Object.entries(m).every(([id, e]) => own(KINDS, id) && metOne(e));
const weekFits = (w) => w === null || Number.isSafeInteger(w), holds = (s) => FIND_ORDER.every((id) => woodLeft(s, id) >= 0);
const short = (miss) => `${miss}${miss.endsWith('가닥') ? '이' : '가'} 필요합니다`;
export function gearCheck(s, id) { if (!own(GEARS, id)) return no('모르는 도구입니다'); const cost = GEARS[id].steps[gearOf(s, id)]; if (!cost) return no('더 고칠 곳이 없습니다'); const miss = lacks(s, cost); return miss ? no(short(miss)) : { ok: true }; }
export function woodMakeCheck(s, item) { if (!own(WOOD_MAKES, item)) return no('모르는 물건입니다'); const miss = lacks(s, WOOD_MAKES[item].cost); return miss ? no(`${short(miss)} · 그늘숲에서 얻습니다`) : { ok: true }; }
export function validate(s, cmd) {
  if (!plain(cmd)) return no('모르는 명령입니다');
  if (isLedgerStep(cmd.type)) return ledgerCheck(s, cmd, FINDS, (id) => woodLeft(s, id));
  switch (cmd.type) {
    case 'meet': {
      if (!validDay(cmd.day)) return no('날짜가 필요합니다'); if (!HOW.includes(cmd.how)) return no('모르는 방식입니다'); // 자정을 넘긴 옛 탭만 막는다. 기록의 날이 이틀 넘게 앞서면 휴대폰 시계가 틀렸던 것이므로 오늘로 새로 연다
      if (s.day && dayNo(s.day) - dayNo(cmd.day) === 1) return no('지난 날의 숲입니다');
      const foe = Number.isInteger(cmd.glade) && Number.isInteger(cmd.no) ? woodOfDay(cmd.day)[cmd.glade]?.[cmd.no] : null; if (!foe) return no('그곳에는 그늘이 없습니다');
      return takenOn(s, cmd.day).includes(spotKey(cmd.glade, cmd.no)) ? no('오늘은 이미 만난 그늘입니다') : { ok: true };
    }
    case 'gear': return gearCheck(s, cmd.id);
    case 'make': return woodMakeCheck(s, cmd.item);
    case 'setWood': return dayFits(cmd.day) && takenFits(cmd.taken) && metFits(cmd.met) && foundFits(cmd.found) && gearFits(cmd.gear) && madeFits(cmd.made) && weekFits(cmd.horn) && ledgerFits(cmd, knownLoot) && holds(cmd) ? { ok: true } : no('그늘숲 기록이 맞지 않습니다');
    default: return no('모르는 명령입니다');
  }
}
const copy = (s) => ({ day: s.day, taken: [...s.taken], met: Object.fromEntries(Object.entries(s.met).map(([k, e]) => [k, { ...e }])), found: { ...s.found }, gear: { ...s.gear }, made: { ...s.made }, horn: s.horn, ...copyLedger(s) });
export function apply(s, cmd) {
  if (cmd.type === 'setWood') return { version: WOOD_VERSION, ...copy(cmd) };
  const next = { version: WOOD_VERSION, ...copy(s) };
  if (cmd.type === 'meet') {
    const id = woodOfDay(cmd.day)[cmd.glade][cmd.no], loot = lootOf(s, id, cmd.how, cmd.day); if (next.day !== cmd.day) Object.assign(next, { day: cmd.day, taken: [] });
    next.taken.push(spotKey(cmd.glade, cmd.no)); const e = own(next.met, id) ? next.met[id] : { gone: 0, friend: 0, first: cmd.day }; e[cmd.how]++; next.met[id] = e;
    for (const [k, n] of Object.entries(loot)) next.found[k] = (next.found[k] || 0) + n; if (loot.horn) next.horn = weekOfDay(cmd.day);
  } else if (cmd.type === 'gear') next.gear[cmd.id] = gearOf(s, cmd.id) + 1;
  else if (cmd.type === 'make') next.made[cmd.item] = madeOf(s, cmd.item) + 1;
  else if (isLedgerStep(cmd.type)) Object.assign(next, ledgerApply(s, cmd));
  return next;
}
// 어느 명령이든 그 전의 기록 전체로 돌아간다
export const inverseOf = (s) => ({ type: 'setWood', ...copy(s) });

// ---- 저장 ----
export const serializeWood = (s) => JSON.stringify({ format: 'wood-log', ...copy(s), version: WOOD_VERSION });
// 맞지 않는 항목은 그것만 걸러 내고 나머지는 남긴다. 던지지 않는다
export function parseWood(text) {
  try {
    const d = JSON.parse(text); if (!plain(d) || d.format !== 'wood-log') return no('그늘숲 기록의 형식이 다릅니다');
    if (Number(d.version) > WOOD_VERSION) return no('더 새로운 판에서 저장한 그늘숲 기록이라 읽을 수 없습니다', { newer: true }); if (d.version !== 1 && d.version !== WOOD_VERSION) return no('그늘숲 기록의 판을 알 수 없습니다');
    let dropped = 0; const pick = (v, fits, other) => { if (fits(v)) return v; dropped++; return other; }, each = (o, fits, put) => { if (!plain(o)) { dropped++; return; } for (const [k, v] of Object.entries(o)) if (fits(k, v)) put(k, v); else dropped++; };
    const s = { ...createWoodState(), day: pick(d.day, dayFits, null), taken: pick(d.taken, takenFits, []), horn: pick(d.horn, weekFits, null) };
    each(d.met, (k, v) => own(KINDS, k) && metOne(v), (k, v) => { s.met[k] = { gone: v.gone, friend: v.friend, first: v.first }; });
    each(d.found, (k, v) => own(FINDS, k) && count(v), (k, v) => { s.found[k] = v; });
    // 고친 도구와 만든 수는 찾은 수로 감당되는 만큼만 남긴다
    each(d.gear, (k, v) => own(GEARS, k) && count(v), (k, v) => { let n = 0; while (n < v && gearCheck(s, k).ok) s.gear[k] = ++n; if (n !== v) dropped++; });
    each(d.made, (k, v) => own(WOOD_MAKES, k) && count(v), (k, v) => { const n = Math.min(v, ...Object.entries(WOOD_MAKES[k].cost).map(([id, need]) => Math.floor(woodLeft(s, id) / need))); if (n >= 1) s.made[k] = n; if (n !== v) dropped++; });
    const { dropped: cut, ...ledger } = trimLedger(d, knownLoot, (id) => woodLeft(s, id)); Object.assign(s, ledger); dropped += cut;
    return { ok: true, state: s, dropped };
  } catch { return no('그늘숲 기록을 읽을 수 없습니다'); }
}
// 기록 하나를 여는 곳(마을의 숲 어귀와 작업대, 그늘숲 화면)이 함께 쓰는 읽기와 쓰기. 다른 탭이 저장한 것을 먼저 읽고 명령을 더한다.
// 쓰지 못했으면 상태를 바꾸지 않는다. 읽지 못한 원문을 옆에 남기는 것과 더 새 판을 덮지 않는 것은 records.js 에 있다
const NEWER = '더 새로운 판의 그늘숲 기록이 있어 저장하지 못합니다. 새로 고쳐 주세요.', WHY = Object.freeze({ newer: NEWER, full: '그늘숲 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요.', read: '그늘숲 기록을 읽지 못해 저장하지 않았습니다.' });
export function createWoodBook(storage, locks) {
  let last = null; // 마지막으로 읽은 결과(읽을 것이 없었으면 null)
  const saver = createRecordSaver(storage, WOOD_KEY, { format: 'wood-log', version: WOOD_VERSION, empty: () => { last = null; return createWoodState(); }, parse: (text) => (last = parseWood(text)), serialize: serializeWood });
  const first = saver.load(), store = createRecordStore(first?.ok ? first.state : createWoodState(), { validate, apply, inverseOf });
  const reload = () => { const latest = saver.load(); if (!latest) return !storage; if (latest.ok) store.replace(latest.state); return true; };
  const record = (cmd) => recordCommand({ key: WOOD_KEY, saver, store, locks }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : no(WHY[r.why])));
  const problem = () => (!storage ? '이 화면에서는 기록이 남지 않습니다.' : !last ? '' : last.newer ? NEWER : !last.ok ? '그늘숲 기록을 읽지 못해 새로 시작합니다.' : last.dropped ? `그늘숲 기록 ${last.dropped}개를 읽지 못해 뺐습니다.` : '');
  return { get state() { return store.state; }, get newer() { return saver.newerStored(); }, get problem() { return problem(); }, reload, record, subscribe: store.subscribe };
}
