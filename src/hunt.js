// 깊은 숲의 기록(2026-12-26, 사냥). 짐승에게 다가가는 규칙은 prey.js 에 있다.
// 하루에 셋까지 잡는다. 잡은 것과 지켜본 모습이 수첩에 남고, 얻은 것은 장터에 팔거나 주민에게 건넨다. 다른 활동에 꼭 필요한 것은 없다(IDENTITY.md 2번).
// 기록은 이 브라우저에만 따로 둔다(maeul:hunt). 집 저장, 공유 링크, Firebase, 다른 생활의 기록과 섞지 않는다(AGENTS.md 규칙 6).
// 바꾸는 것은 모두 validate → apply 를 지나고 되돌리는 명령(inverseOf)이 있다. three.js 와 DOM 을 부르지 않는다
import { validDay } from './gathering.js';
import { DAILY, POSES, PREY, PREY_ORDER, preyOfDay } from './prey.js';
import { copyLedger, emptyLedger, isLedgerStep, ledgerApply, ledgerCheck, ledgerFits, ledgerOut, trimLedger } from './goods-ledger.js';
import { createRecordSaver, createRecordStore, recordCommand } from './records.js';

export const HUNT_KEY = 'maeul:hunt';
export const HUNT_VERSION = 1;
const thing = (label, unit) => Object.freeze({ label, unit });
export const FINDS = Object.freeze({ game: thing('들고기', '덩이'), fur: thing('토끼털', '줌'), hide: thing('사슴 가죽', '장'), antler: thing('사슴뿔', '개') });
export const FIND_ORDER = Object.freeze(Object.keys(FINDS));
const LOOT = Object.freeze({ hare: { game: 1, fur: 1 }, doe: { game: 2, hide: 1 }, stag: { game: 2, hide: 1, antler: 1 } });
export const lootOf = (who) => ({ ...LOOT[who] });

const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v), count = (n) => Number.isSafeInteger(n) && n >= 1;
const no = (reason, more) => ({ ok: false, reason, ...more }), dayNo = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
const knownLoot = (id) => typeof id === 'string' && own(FINDS, id);
export const createHuntState = () => ({ version: HUNT_VERSION, day: null, taken: [], caught: {}, seen: {}, found: {}, ...emptyLedger() });

// ---- 셈 ----
export const foundCount = (s, id) => (own(s?.found, id) ? s.found[id] : 0);
export const huntLeft = (s, id) => foundCount(s, id) - ledgerOut(s, id); // 가진 수: 얻은 것에서 건네고 판 것을 뺀다
export const takenOn = (s, day) => (s.day === day ? s.taken : []);
export const isFull = (s, day) => takenOn(s, day).length >= DAILY;
export const caughtCount = (s, id) => (own(s?.caught, id) ? s.caught[id].n : 0);
export const seenPoses = (s, id) => (own(s?.seen, id) ? Object.keys(POSES[id]).filter((p) => own(s.seen[id], p)) : []);
// 발자취와 한 해 돌아보기가 읽는 꼴(footprints.js, year.js): 짐승마다 만난 수와 처음 만난 날. 그늘숲의 토끼 그늘(hare)과 섞이지 않게 앞말을 붙인다
export const HUNT_MARKS = Object.freeze(Object.fromEntries(PREY_ORDER.map((id) => [`hunt_${id}`, Object.freeze({ label: PREY[id].label })])));
export function huntMarks(s) {
  const out = {}; for (const id of PREY_ORDER) { const days = [...(own(s?.caught, id) ? [s.caught[id].first] : []), ...seenPoses(s, id).map((p) => s.seen[id][p])].filter(validDay).sort(), n = caughtCount(s, id) + seenPoses(s, id).length; if (n > 0 && days.length) out[`hunt_${id}`] = { count: n, first: days[0] }; } return out;
}
export const metPrey = (s, id) => caughtCount(s, id) > 0 || seenPoses(s, id).length > 0;

// ---- 명령 ---- catch { day, no }: 꾸러미를 주웠다, see { day, id, pose }: 모습을 지켜보았다, give 와 sell 은 goods-ledger.js
const dayFits = (d) => d === null || validDay(d), takenFits = (l) => Array.isArray(l) && l.length <= DAILY && new Set(l).size === l.length && l.every((n) => Number.isInteger(n) && n >= 0 && n < 12);
const caughtOne = (id, e) => own(PREY, id) && plain(e) && count(e.n) && validDay(e.first), caughtFits = (m) => plain(m) && Object.entries(m).every(([id, e]) => caughtOne(id, e));
const seenOne = (id, pose, day) => own(PREY, id) && own(POSES[id], pose) && validDay(day), seenFits = (m) => plain(m) && Object.entries(m).every(([id, e]) => own(PREY, id) && plain(e) && Object.entries(e).every(([p, d]) => seenOne(id, p, d)));
const foundFits = (f) => plain(f) && Object.entries(f).every(([id, n]) => own(FINDS, id) && count(n)), holds = (s) => FIND_ORDER.every((id) => huntLeft(s, id) >= 0);
export function validate(s, cmd) {
  if (!plain(cmd)) return no('모르는 명령입니다');
  if (isLedgerStep(cmd.type)) return ledgerCheck(s, cmd, FINDS, (id) => huntLeft(s, id));
  switch (cmd.type) {
    case 'catch': {
      if (!validDay(cmd.day)) return no('날짜가 필요합니다'); if (s.day && dayNo(s.day) - dayNo(cmd.day) === 1) return no('지난 날의 숲입니다'); // 자정을 넘긴 옛 탭만 막는다(wood.js 와 같다)
      const p = Number.isInteger(cmd.no) ? preyOfDay(cmd.day).list[cmd.no] : null; if (!p) return no('그런 짐승은 없습니다'); if (p.safe) return no('새끼가 곁에 있어 겨누지 않습니다');
      return takenOn(s, cmd.day).includes(cmd.no) ? no('이미 주운 꾸러미입니다') : isFull(s, cmd.day) ? no('오늘은 그만 잡습니다') : { ok: true };
    }
    case 'see': return seenOne(cmd.id, cmd.pose, cmd.day) ? (own(s.seen[cmd.id], cmd.pose) ? no('이미 본 모습입니다', { again: true }) : { ok: true }) : no('모르는 모습입니다');
    case 'setHunt': return dayFits(cmd.day) && takenFits(cmd.taken) && caughtFits(cmd.caught) && seenFits(cmd.seen) && foundFits(cmd.found) && ledgerFits(cmd, knownLoot) && holds(cmd) ? { ok: true } : no('사냥 기록이 맞지 않습니다');
    default: return no('모르는 명령입니다');
  }
}
const deep = (m) => Object.fromEntries(Object.entries(m).map(([k, e]) => [k, { ...e }]));
const copy = (s) => ({ day: s.day, taken: [...s.taken], caught: deep(s.caught), seen: deep(s.seen), found: { ...s.found }, ...copyLedger(s) });
export function apply(s, cmd) {
  if (cmd.type === 'setHunt') return { version: HUNT_VERSION, ...copy(cmd) };
  const next = { version: HUNT_VERSION, ...copy(s) };
  if (cmd.type === 'catch') {
    const p = preyOfDay(cmd.day).list[cmd.no]; if (next.day !== cmd.day) Object.assign(next, { day: cmd.day, taken: [] }); next.taken.push(cmd.no);
    next.caught[p.id] = { n: caughtCount(s, p.id) + 1, first: own(s.caught, p.id) ? s.caught[p.id].first : cmd.day }; for (const [id, n] of Object.entries(lootOf(p.who))) next.found[id] = foundCount(next, id) + n;
  } else if (cmd.type === 'see') next.seen[cmd.id] = { ...next.seen[cmd.id], [cmd.pose]: cmd.day };
  else if (isLedgerStep(cmd.type)) Object.assign(next, ledgerApply(s, cmd));
  return next;
}
// 어느 명령이든 그 전의 기록 전체로 돌아간다
export const inverseOf = (s) => ({ type: 'setHunt', ...copy(s) });

// ---- 저장 ----
export const serializeHunt = (s) => JSON.stringify({ format: 'hunt-log', ...copy(s), version: HUNT_VERSION });
// 맞지 않는 항목은 그것만 걸러 내고 나머지는 남긴다. 던지지 않는다
export function parseHunt(text) {
  try {
    const d = JSON.parse(text); if (!plain(d) || d.format !== 'hunt-log') return no('사냥 기록의 형식이 다릅니다');
    if (Number(d.version) > HUNT_VERSION) return no('더 새로운 판에서 저장한 사냥 기록이라 읽을 수 없습니다', { newer: true }); if (d.version !== HUNT_VERSION) return no('사냥 기록의 판을 알 수 없습니다');
    let dropped = 0; const pick = (v, fits, other) => { if (fits(v)) return v; dropped++; return other; }, each = (o, fits, put) => { if (!plain(o)) { dropped++; return; } for (const [k, v] of Object.entries(o)) if (fits(k, v)) put(k, v); else dropped++; };
    const s = { ...createHuntState(), day: pick(d.day, dayFits, null), taken: pick(d.taken, takenFits, []) };
    each(d.caught, caughtOne, (k, v) => { s.caught[k] = { n: v.n, first: v.first }; });
    each(d.seen, (k, v) => own(PREY, k) && plain(v), (k, v) => { const got = {}; each(v, (p, day) => seenOne(k, p, day), (p, day) => { got[p] = day; }); if (Object.keys(got).length) s.seen[k] = got; });
    each(d.found, (k, v) => own(FINDS, k) && count(v), (k, v) => { s.found[k] = v; });
    const { dropped: cut, ...ledger } = trimLedger(d, knownLoot, (id) => foundCount(s, id)); Object.assign(s, ledger); dropped += cut;
    return { ok: true, state: s, dropped };
  } catch { return no('사냥 기록을 읽을 수 없습니다'); }
}
// 마을(어귀, 장터, 이웃)과 깊은 숲 화면이 함께 쓰는 읽기와 쓰기. 쓰지 못했으면 상태를 바꾸지 않는다(records.js)
const NEWER = '더 새로운 판의 사냥 기록이 있어 저장하지 못합니다. 새로 고쳐 주세요.', WHY = Object.freeze({ newer: NEWER, full: '사냥 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요.', read: '사냥 기록을 읽지 못해 저장하지 않았습니다.' });
export function createHuntBook(storage, locks) {
  let last = null; const saver = createRecordSaver(storage, HUNT_KEY, { format: 'hunt-log', version: HUNT_VERSION, empty: () => { last = null; return createHuntState(); }, parse: (text) => (last = parseHunt(text)), serialize: serializeHunt });
  const first = saver.load(), store = createRecordStore(first?.ok ? first.state : createHuntState(), { validate, apply, inverseOf });
  const reload = () => { const latest = saver.load(); if (!latest) return !storage; if (latest.ok) store.replace(latest.state); return true; };
  const record = (cmd) => recordCommand({ key: HUNT_KEY, saver, store, locks }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : no(WHY[r.why])));
  const problem = () => (!storage ? '이 화면에서는 기록이 남지 않습니다.' : !last ? '' : last.newer ? NEWER : !last.ok ? '사냥 기록을 읽지 못해 새로 시작합니다.' : last.dropped ? `사냥 기록 ${last.dropped}개를 읽지 못해 뺐습니다.` : '');
  return { get state() { return store.state; }, get problem() { return problem(); }, reload, record, subscribe: store.subscribe };
}
