// 조개섬과 등불 동굴의 규칙과 기록 (2026-12-24, 17단계 "광산, 동굴, 항해와 섬"). 동굴과 배를 두는 생각은 GPT 초안 #116에서 이어받았고 길과 고르는 방식은 새로 정했다.
// 섬에는 바닷가 나루에서 배로 간다. 동굴은 갈림길이 있는 방 아홉이다. 등불 하나로 하루에 다섯 방을 밝힌다. 그래서 어느 길로 갈지 고른다:
//   갈림길마다 그 너머의 기척이 보인다(수정의 반짝임, 물소리, 이끼의 빛, 조개 무늬). 바람이 부는 길은 가장 깊은 방으로 이어진다.
//   깊은 방까지는 네 방이다. 좋아하는 것을 찾아 옆으로 갈지, 바람을 따라 깊이 갈지는 하는 사람이 정한다.
// 가 본 방은 지도에 남는다. 계절이 바뀌면(한 주) 동굴의 길도 바뀐다. 체력이나 실패는 없고, 언제 돌아와도 찾은 것은 그대로 가진다.
// 기록은 이 브라우저에만 따로 둔다(maeul:isle). 집 저장, 공유 링크, Firebase, 다른 생활의 기록과 섞지 않는다(AGENTS.md 규칙 6).
// 바꾸는 것은 모두 validate → apply 를 지나고 되돌리는 명령(inverseOf)이 있다. three.js 와 DOM 을 부르지 않는다
import { validDay } from './gathering.js';
import { seededRandom } from './forest.js';

// 찾는 것
export const FINDS = Object.freeze({
  crystal: Object.freeze({ label: '수정', unit: '개' }),
  fossil: Object.freeze({ label: '조개 화석', unit: '개' }),
  moss: Object.freeze({ label: '빛이끼', unit: '줌' }),
  pearl: Object.freeze({ label: '진주', unit: '알' }),
  shell: Object.freeze({ label: '소라 껍데기', unit: '개' }),
  star: Object.freeze({ label: '별돌', unit: '개' }),
});
export const FIND_ORDER = Object.freeze(Object.keys(FINDS));
// 만드는 것(광장 작업대). 집에만 놓는다: 공동 쉼터의 가구 종류는 운영 보안 규칙에 있어 따로 승인을 받아야 한다. 이름은 parts.js 의 부품 이름과 같다
export const ISLE_MAKES = Object.freeze({
  shell_chime: Object.freeze({ label: '소라 풍경', cost: Object.freeze({ shell: 4 }) }),
  moss_jar: Object.freeze({ label: '이끼 유리병', cost: Object.freeze({ moss: 3 }) }),
  fossil_slab: Object.freeze({ label: '화석 돌판', cost: Object.freeze({ fossil: 3 }) }),
  crystal_lamp: Object.freeze({ label: '수정 등', cost: Object.freeze({ crystal: 3, moss: 1 }) }),
  pearl_box: Object.freeze({ label: '진주 보석함', cost: Object.freeze({ pearl: 2, shell: 1 }) }),
});
export const ISLE_MAKE_ORDER = Object.freeze(Object.keys(ISLE_MAKES));

// ---- 동굴의 길 ----
export const LIGHT = 5; // 등불 하나로 하루에 밝히는 방의 수
export const DEPTH = 4; // 가장 깊은 방까지 지나는 방의 수(깊은 방도 센다)
export const GATE = 'gate';
export const ROOMS = Object.freeze(['a1', 'a2', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3', 'deep']);
export const levelOf = (room) => (room === GATE ? 0 : room === 'deep' ? DEPTH : 'abc'.indexOf(room[0]) + 1);
// 방 여덟에 나눠 두는 것. 한 갈림길의 두 길이 되도록 서로 다르게 섞는다
const POOL = ['crystal', 'crystal', 'crystal', 'fossil', 'fossil', 'moss', 'moss', 'pearl'];
const mod = (a, m) => ((a % m) + m) % m;
// 그 날의 동굴 번호. 한 주가 하나이고 계절과 함께 바뀐다(season.js seasonOfDay 와 같은 월요일)
export function caveOfDay(day) {
  if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다');
  return Math.floor((Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000) + 3) / 7);
}
const caves = new Map();
// 동굴 하나: { exits: { 방: [이어진 깊은 쪽 방들] }, kinds: { 방: 있는 것 }, way: 깊은 방으로 이어지는 셋째 층의 방 }
export function caveFor(no) {
  if (!Number.isSafeInteger(no)) throw new TypeError('동굴 번호가 필요합니다');
  if (caves.has(no)) return caves.get(no);
  const random = seededRandom(20261224 + no * 7919), pick = (list) => list[Math.floor(random() * list.length)];
  // 가운데 방(b2)은 두 첫 방 모두에서 간다. 셋째 층은 어느 쪽에서 들어가느냐에 따라 닿는 방이 다르다
  const middle = pick([['c1', 'c2'], ['c2', 'c3']]), exits = { [GATE]: ['a1', 'a2'], a1: ['b1', 'b2'], a2: ['b2', 'b3'], b1: ['c1', 'c2'], b2: middle, b3: ['c2', 'c3'], c1: [], c2: [], c3: [], deep: [] };
  const way = pick(['c1', 'c2', 'c3']); exits[way] = ['deep'];
  const rooms = ROOMS.filter((r) => r !== 'deep'), same = (kinds) => Object.values(exits).filter((e) => e.length === 2 && kinds[e[0]] === kinds[e[1]]).length;
  let kinds = null, worst = 99;
  for (let k = 0; k < 24 && worst > 0; k++) {
    const pool = [...POOL]; for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const next = Object.fromEntries(rooms.map((r, i) => [r, pool[i]])), n = same(next); if (n < worst) { worst = n; kinds = next; }
  }
  const cave = Object.freeze({ no, way, exits: Object.freeze(exits), kinds: Object.freeze({ ...kinds, deep: 'star' }) });
  if (caves.size > 8) caves.clear();
  caves.set(no, cave); return cave;
}
// 그 방으로 돌아오는 쪽(얕은 쪽)의 방들
export const backOf = (cave, room) => Object.keys(cave.exits).filter((from) => cave.exits[from].includes(room));
// 깊은 방까지 이어지는 방인가(바람이 부는 길)
export const windy = (cave, room) => room === 'deep' || cave.exits[room].some((next) => windy(cave, next));

// ---- 섬의 바닷가: 하루에 소라 껍데기 셋 ----
export const SHELL_SPOTS = 3;

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (n) => Number.isSafeInteger(n) && n >= 1;
export const knownFind = (id) => typeof id === 'string' && own(FINDS, id);
export const knownIsleMake = (id) => typeof id === 'string' && own(ISLE_MAKES, id);
const knownRoom = (room) => typeof room === 'string' && ROOMS.includes(room);

// ---- 기록 ----
// state = { version, day: 마지막으로 등불을 켠 날 또는 null, lit: [그날 밝힌 방], taken: [그날 캔 방과 주운 자리('shell0')],
//   cave: 지도에 적힌 동굴 번호 또는 null, seen: [그 동굴에서 가 본 방], star: 별돌을 캔 마지막 동굴 번호 또는 null,
//   found: { 찾은 것: { count, first: 처음 찾은 날 } }, left: { 찾은 것: 마을에 남긴 날 }, made: { 만든 것: 수 } }
export const ISLE_KEY = 'maeul:isle';
export const ISLE_VERSION = 1;
export const createIsleState = () => ({ version: ISLE_VERSION, day: null, lit: [], taken: [], cave: null, seen: [], star: null, found: {}, left: {}, made: {} });
// 그날의 등불과 캔 자리. 날이 다르면 새 등불이다
export const litOn = (state, day) => (state.day === day ? state.lit : []);
export const takenOn = (state, day) => (state.day === day ? state.taken : []);
export const seenIn = (state, no) => (state.cave === no ? state.seen : []);
export const lightLeft = (state, day) => LIGHT - litOn(state, day).length;
export const foundCount = (state, id) => (plain(state?.found) && own(state.found, id) ? state.found[id].count : 0);
export const isleMade = (state, item) => (plain(state?.made) && own(state.made, item) ? state.made[item] : 0);
export const isLeft = (state, id) => plain(state?.left) && own(state.left, id);
export function isleSpend(made) {
  const out = {};
  for (const [item, n] of Object.entries(made)) if (own(ISLE_MAKES, item)) for (const [id, need] of Object.entries(ISLE_MAKES[item].cost)) out[id] = (out[id] || 0) + need * n;
  return out;
}
// 가진 수: 찾은 것에서 만드는 데 쓴 것과 마을에 남긴 것을 뺀다
export const isleLeft = (state, id) => foundCount(state, id) - (isleSpend(state.made)[id] || 0) - (isLeft(state, id) ? 1 : 0);
export const isleCostText = (item) => Object.entries(ISLE_MAKES[item].cost).map(([id, n]) => `${FINDS[id].label} ${n}${FINDS[id].unit}`).join(', ');
export const isleNeeds = (state, item) => Object.entries(ISLE_MAKES[item].cost).map(([id, need]) => ({ id, label: FINDS[id].label, need, have: isleLeft(state, id) }));
export function isleMakeCheck(state, item) {
  if (!knownIsleMake(item)) return no('만들 수 없는 것입니다');
  const lack = isleNeeds(state, item).find((n) => n.have < n.need);
  return lack ? no(`${lack.label}${/[이가]$/.test(lack.label) || (lack.label.charCodeAt(lack.label.length - 1) - 0xac00) % 28 === 0 ? '가' : '이'} ${lack.need - lack.have}${FINDS[lack.id].unit} 모자랍니다`) : { ok: true };
}
// 그 방에서 한 번에 얻는 수의 범위. 벽을 두드려 찾는 것은 잘 찾으면 둘이다
export const YIELD = Object.freeze({ crystal: [1, 2], fossil: [1, 2], moss: [2, 2], pearl: [1, 1], star: [1, 1], shell: [1, 1] });
export const NEEDS_TAP = Object.freeze(['crystal', 'fossil', 'star']); // 벽을 두드려 찾는 것
// 그 방에 지금 캘 것이 있는가. 별돌은 동굴 하나에 하나다
export function roomFind(state, room, day) {
  const no = caveOfDay(day), kind = caveFor(no).kinds[room];
  return takenOn(state, day).includes(room) || (kind === 'star' && state.star === no) ? null : kind;
}

const no = (reason, more = {}) => ({ ok: false, reason, ...more });
const foundFits = (f) => plain(f) && Object.entries(f).every(([id, e]) => knownFind(id) && entryFits(e));
const entryFits = (e) => plain(e) && Object.keys(e).length === 2 && count(e.count) && validDay(e.first);
const leftFits = (l) => plain(l) && Object.entries(l).every(([id, day]) => knownFind(id) && validDay(day));
const madeFits = (m) => plain(m) && Object.entries(m).every(([id, n]) => knownIsleMake(id) && count(n));
const roomsFit = (list) => Array.isArray(list) && list.every(knownRoom) && new Set(list).size === list.length;
const takenFits = (list) => Array.isArray(list) && new Set(list).size === list.length && list.every((t) => knownRoom(t) || /^shell[0-2]$/.test(t));
const caveNo = (n) => n === null || Number.isSafeInteger(n);
const holds = (s) => FIND_ORDER.every((id) => isleLeft(s, id) >= 0);
const dayFits = (day) => day === null || validDay(day);
// 방으로 들어갈 수 있는가: 입구나 오늘 밝힌 방에서 이어져 있고, 새 방이면 등불이 남아 있어야 한다
export function enterCheck(state, room, day) {
  if (!knownRoom(room) || !validDay(day)) return no('갈 수 없는 길입니다');
  const lit = litOn(state, day); if (lit.includes(room)) return { ok: true };
  if (lit.length >= LIGHT) return no('등불이 다 되었습니다. 내일 새 등불을 켭니다', { dark: true });
  return backOf(caveFor(caveOfDay(day)), room).some((from) => from === GATE || lit.includes(from)) ? { ok: true } : no('이어지지 않은 길입니다');
}
export function validate(state, cmd) {
  if (!plain(cmd)) return no('명령이 비었습니다');
  switch (cmd.type) {
    case 'enter': return enterCheck(state, cmd.room, cmd.day);
    case 'take': {
      if (!knownRoom(cmd.room) || !validDay(cmd.day) || !litOn(state, cmd.day).includes(cmd.room)) return no('밝힌 방에서만 캡니다');
      const kind = roomFind(state, cmd.room, cmd.day); if (!kind) return no('오늘은 이미 캔 자리입니다', { again: true });
      return Number.isSafeInteger(cmd.n) && cmd.n >= YIELD[kind][0] && cmd.n <= YIELD[kind][1] ? { ok: true } : no('캔 수가 맞지 않습니다');
    }
    case 'shell':
      if (!Number.isInteger(cmd.spot) || cmd.spot < 0 || cmd.spot >= SHELL_SPOTS || !validDay(cmd.day)) return no('주울 수 없는 자리입니다');
      return takenOn(state, cmd.day).includes(`shell${cmd.spot}`) ? no('오늘은 이미 주웠습니다', { again: true }) : { ok: true };
    case 'leave':
      if (!knownFind(cmd.id) || !validDay(cmd.day)) return no('남길 수 없는 것입니다');
      if (isLeft(state, cmd.id)) return no('이미 마을에 남겼습니다', { again: true });
      return isleLeft(state, cmd.id) >= 1 ? { ok: true } : no(`${FINDS[cmd.id].label}${(FINDS[cmd.id].label.charCodeAt(FINDS[cmd.id].label.length - 1) - 0xac00) % 28 ? '이' : '가'} 없습니다`);
    case 'make': return isleMakeCheck(state, cmd.item);
    case 'setIsle':
      return dayFits(cmd.day) && roomsFit(cmd.lit) && cmd.lit.length <= LIGHT && takenFits(cmd.taken) && caveNo(cmd.cave) && roomsFit(cmd.seen) && caveNo(cmd.star)
        && foundFits(cmd.found) && leftFits(cmd.left) && madeFits(cmd.made) && holds(cmd) ? { ok: true } : no('섬 기록이 맞지 않습니다');
    default: return no('모르는 명령입니다');
  }
}
const copy = (s) => ({ day: s.day, lit: [...s.lit], taken: [...s.taken], cave: s.cave, seen: [...s.seen], star: s.star, found: Object.fromEntries(Object.entries(s.found).map(([k, e]) => [k, { ...e }])), left: { ...s.left }, made: { ...s.made } });
// 명령을 적용한 새 상태를 돌려준다. 받은 상태는 고치지 않는다
export function apply(state, cmd) {
  if (cmd.type === 'setIsle') return { version: ISLE_VERSION, ...copy(cmd) };
  const next = { version: ISLE_VERSION, ...copy(state) };
  const gain = (id, n) => { next.found[id] = own(next.found, id) ? { count: next.found[id].count + n, first: next.found[id].first } : { count: n, first: cmd.day }; };
  if (['enter', 'take', 'shell'].includes(cmd.type) && next.day !== cmd.day) Object.assign(next, { day: cmd.day, lit: [], taken: [] });
  if (cmd.type === 'enter') {
    const no = caveOfDay(cmd.day); if (next.cave !== no) { next.cave = no; next.seen = []; }
    if (!next.lit.includes(cmd.room)) next.lit.push(cmd.room);
    if (!next.seen.includes(cmd.room)) next.seen.push(cmd.room);
  } else if (cmd.type === 'take') { const kind = roomFind(state, cmd.room, cmd.day); gain(kind, cmd.n); next.taken.push(cmd.room); if (kind === 'star') next.star = caveOfDay(cmd.day); }
  else if (cmd.type === 'shell') { gain('shell', 1); next.taken.push(`shell${cmd.spot}`); }
  else if (cmd.type === 'leave') next.left[cmd.id] = cmd.day;
  else if (cmd.type === 'make') next.made[cmd.item] = (next.made[cmd.item] || 0) + 1;
  return next;
}
// 명령을 되돌리는 명령. 적용하기 전의 상태로 구한다. 어느 명령이든 그 전의 기록 전체로 돌아간다
export const inverseOf = (state) => ({ type: 'setIsle', ...copy(state) });

export function createIsleStore(initial = createIsleState()) {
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
export const serializeIsle = (s) => JSON.stringify({ format: 'isle-log', ...copy(s), version: ISLE_VERSION });
// 글자를 기록으로 되읽는다. 맞지 않는 항목은 그것만 걸러 내고 나머지는 남긴다. 던지지 않는다
export function parseIsle(text) {
  try {
    const d = JSON.parse(text);
    if (!plain(d) || d.format !== 'isle-log') return no('섬 기록의 형식이 다릅니다');
    if (Number(d.version) > ISLE_VERSION) return no('더 새로운 판에서 저장한 섬 기록이라 읽을 수 없습니다', { newer: true });
    if (d.version !== ISLE_VERSION) return no('섬 기록의 판을 알 수 없습니다');
    let dropped = 0;
    const pick = (value, fits, other) => { if (fits(value)) return value; dropped++; return other; };
    const day = pick(d.day, dayFits, null), cave = pick(d.cave, caveNo, null);
    const next = { day, cave, lit: pick(d.lit, (l) => roomsFit(l) && l.length <= LIGHT, []), taken: pick(d.taken, takenFits, []), seen: pick(d.seen, roomsFit, []), star: pick(d.star, caveNo, null), found: {}, left: {}, made: {} };
    for (const [id, e] of Object.entries(plain(d.found) ? d.found : {})) if (knownFind(id) && entryFits(e)) next.found[id] = { ...e }; else dropped++;
    if (!plain(d.found)) dropped++;
    // 남긴 것과 만든 수는 찾은 수로 감당되는 만큼만 남긴다
    for (const [id, when] of Object.entries(plain(d.left) ? d.left : {})) if (knownFind(id) && validDay(when) && isleLeft(next, id) >= 1) next.left[id] = when; else dropped++;
    for (const [item, n] of Object.entries(plain(d.made) ? d.made : {})) {
      const keep = knownIsleMake(item) && count(n) ? Math.min(n, ...Object.entries(ISLE_MAKES[item].cost).map(([id, need]) => Math.floor(isleLeft(next, id) / need))) : 0;
      if (keep >= 1) next.made[item] = keep;
      if (keep !== n) dropped++;
    }
    const store = createIsleStore(), result = store.dispatch({ type: 'setIsle', ...next });
    return result.ok ? { ok: true, state: store.state, dropped } : result;
  } catch { return no('섬 기록을 읽을 수 없습니다'); }
}
const isNewer = (text) => { try { const d = JSON.parse(text); return d?.format === 'isle-log' && Number(d.version) > ISLE_VERSION; } catch { return false; } };
// 저장소 하나에 읽고 쓴다. 농원 기록(care.js createCareSaver)과 같은 규칙이다: 읽지 못한 기록은 옆(:broken)에 남기고, 더 새로운 판은 덮어쓰지 않는다
export function createIsleSaver(storage, key = ISLE_KEY) {
  return {
    available: !!storage,
    load() {
      if (!storage) return null;
      let text = null;
      try { text = storage.getItem(key); } catch { return null; }
      if (text === null) return { ok: true, state: createIsleState(), dropped: 0 };
      const result = parseIsle(text);
      if ((!result.ok && !result.newer) || result.dropped > 0) {
        try { if (storage.getItem(`${key}:broken`) === null) storage.setItem(`${key}:broken`, text); } catch { /* 남기지 못해도 계속한다 */ } }
      return result;
    },
    save(state) {
      if (!storage) return false;
      try { const now = storage.getItem(key); if (now !== null && isNewer(now)) return false; storage.setItem(key, serializeIsle(state)); return true; } catch { return false; }
    },
    newerStored() { try { const now = storage?.getItem(key) ?? null; return now !== null && isNewer(now); } catch { return false; } },
  };
}
// 기록 하나를 여는 곳(마을의 나루와 작업대, 섬 화면)이 함께 쓰는 쓰기. 다른 탭이 저장한 것을 먼저 읽고 명령을 더한다.
// 저장소가 있는데 쓰지 못했으면 명령 전으로 되돌린다
export function createIsleBook(storage, locks = typeof navigator !== 'undefined' ? navigator.locks : null) {
  const saver = createIsleSaver(storage), first = saver.load(), store = createIsleStore(first?.ok ? first.state : createIsleState());
  const problem = !saver.available ? '이 화면에서는 기록이 남지 않습니다. 찾은 것은 이번 접속 동안만 갖고 있습니다' : first?.newer ? '더 새로운 판에서 저장한 섬 기록이 있어, 이 화면에서는 섬 기록을 저장하지 않습니다. 새로 고쳐 주세요'
    : first && !first.ok ? `${first.reason}. 새 기록으로 시작합니다` : first?.dropped ? `섬 기록 가운데 ${first.dropped}개는 맞지 않아 빼고 불러왔습니다` : '';
  const reload = () => { const latest = saver.load(); if (latest?.ok) store.replace(latest.state); };
  function record(cmd) {
    const run = () => {
      reload();
      const before = store.state, r = store.dispatch(cmd); if (!r.ok) return r;
      const saved = saver.save(store.state);
      if (!saved && saver.available) { store.replace(before); return no(saver.newerStored() ? '더 새로운 판의 섬 기록이 있어 저장하지 못했습니다. 새로 고쳐 주세요' : '섬 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요'); }
      return { ok: true, saved, before };
    };
    return locks?.request ? locks.request(ISLE_KEY, run).catch(() => run()) : Promise.resolve(run());
  }
  return { store, saver, problem, reload, record };
}

// ---- 벽 두드리기 (화면은 tap-ui.js. 기록이 아니다: 찾은 뒤에 take 명령 하나로만 적는다) ----
// 벽 어딘가에 숨은 자리가 있다. 두드리면 가까울수록 금이 크게 가고 소리가 맑다. 네 번 안에 찾으면 둘을 얻는다. 못 찾는 일은 없다:
// 여덟 번을 넘기면 저절로 드러난다. 자리는 벽의 왼쪽 위를 0,0 으로, 오른쪽 아래를 1,1 로 본 값이다
export const TAP = Object.freeze({ hit: 0.12, good: 4, last: 8, far: 0.75, edge: 0.14 });
export function startTap(random = Math.random) {
  const at = () => TAP.edge + random() * (1 - TAP.edge * 2);
  return { x: at(), y: at(), taps: [], done: false };
}
export const tapHeat = (d) => Math.max(0, Math.min(1, 1 - d / TAP.far)); // 0 멀다 ~ 1 바로 그 자리
export function tapWall(state, x, y) {
  if (state.done || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return state;
  const d = Math.hypot(x - state.x, y - state.y), taps = [...state.taps, { x, y, heat: tapHeat(d) }];
  return { ...state, taps, done: d <= TAP.hit || taps.length >= TAP.last };
}
export const tapYield = (state, kind) => (state.taps.length <= TAP.good ? YIELD[kind][1] : YIELD[kind][0]);
// 단추로 두드릴 때의 자리: 가장 가까웠던 곳에서 숨은 자리 쪽으로 다가간다(손가락으로 자리를 고르기 어려운 사람을 위해)
export function tapNext(state) {
  const best = state.taps.reduce((a, b) => (!a || b.heat > a.heat ? b : a), null); if (!best) return { x: 0.5, y: 0.5 };
  return { x: best.x + (state.x - best.x) * 0.6, y: best.y + (state.y - best.y) * 0.6 };
}
