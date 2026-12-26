// 따라 치기의 규칙과 기록(2026-12-24, 사용자 제안 "악기 연주를 일종의 리듬 게임처럼"). 곡의 음이 내려오고, 건반에 닿을 때 누르면 그 음이 울린다.
// 곡은 마을의 노래, 보관함의 내 곡, 친구가 보낸 곡이다. 등급, 연속 성공, 점수, 실패가 있다(같은 날 사용자 "등급 연속 성공 점수 실패도 넣어요"). 놓친 음은 울리지 않고 지나간다. three.js 를 부르지 않는다
import { validNote, MAX_NOTES } from './music-state.js';
import { VILLAGE_TUNES } from './festival.js';
import { createRecordStore, createRecordSaver, recordCommand } from './records.js';

export const MODES = Object.freeze({ easy: '쉬움', full: '보통' });
export const LEAD = 2400; // 첫 음까지(밀리초). 자리를 볼 틈이다
export const TAIL = 1100; // 마지막 음 뒤
export const HIT = 220; // 이만큼(밀리초) 어긋나도 맞은 것이다
export const EASY_GAP = 450; // 쉬움에서 누르는 자리는 이보다 촘촘하지 않다
// 얼마나 맞게 눌렀는가. 0.07초 안이면 딱, 0.14초 안이면 좋음, 나머지는 아슬
export const JUDGES = Object.freeze([{ id: 'exact', label: '딱!', within: 70, point: 1, heal: 5 }, { id: 'good', label: '좋아요', within: 140, point: 0.7, heal: 3 }, { id: 'close', label: '아슬', within: 220, point: 0.4, heal: 0 }].map(Object.freeze));
export const MISS = Object.freeze({ id: 'miss', label: '놓침' });
export const SCORE_MAX = 10000, SCORE_CHAIN = 1000; // 모두 딱 맞고 한 번도 끊기지 않으면 만 점. 그 가운데 천 점이 가장 긴 연속의 몫이다
export const GAUGE = 100, DRAIN = Object.freeze({ easy: 9, full: 14 }), STRAY = 3; // 기운. 놓칠 때마다 이만큼 줄고 0이 되면 거기서 끝난다. 헛치면 STRAY 만큼 준다(마구 눌러 끝까지 가지 못하게)
const FAIL_SHARE = 0.6; // 짧은 곡도 이만큼 내리 놓치면 끝난다
export const GRADES = Object.freeze([['S', 9500], ['A', 8500], ['B', 7000], ['C', 0]].map(Object.freeze));
export const gradeOf = (score) => GRADES.find(([, least]) => score >= least)[0];
export const SHIFT_MAX = 120; // 늘 빠르거나 늦게 누르는 손에 맞춰 주는 한도

// 누를 자리들: [{ at, n, tail: [[뒤로 얼마, 음]] }]. 쉬움에서는 촘촘한 음을 앞의 자리에 붙인다. 앞을 맞히면 이어서 저절로 울린다
export function chartOf(notes, mode) {
  const chart = [];
  for (const [t, n] of notes) {
    const last = chart.at(-1), at = LEAD + t;
    if (mode === 'easy' && last && at - last.at < EASY_GAP) last.tail.push([at - last.at, n]); else chart.push({ at, n, tail: [] });
  }
  return chart;
}
// 한 번 치기. press(음, 때): 쉬움은 어느 건반이든 되고, 보통은 그 음의 건반이어야 한다. 맞히면 그 자리의 번호, 아니면 -1
export function createRun(notes, mode) {
  const chart = chartOf(notes, mode), lit = new Set(), missed = new Set(), counts = { exact: 0, good: 0, close: 0, miss: 0 }, drain = Math.max(DRAIN[mode], GAUGE / (chart.length * FAIL_SHARE));
  let shift = 0, points = 0, chain = 0, longest = 0, gauge = GAUGE, last = null, passed = 0, strays = 0; const cuts = new Set(); // cuts: 헛쳐서 연속이 끊긴 자리
  // 연속은 누른 차례가 아닌 음의 차례로 센다. 놓침은 0.22초 뒤에야 정해지므로 그사이 맞힌 다음 음까지 지우지 않게 한다. 아직 정해지지 않은 음은 끊지 않되 가장 긴 연속에는 잇지 않는다
  function recount() {
    let now = 0, sure = 0; longest = 0;
    chart.forEach((_, i) => { if (cuts.has(i)) now = sure = 0; if (missed.has(i)) now = sure = 0; else if (lit.has(i)) { now++; longest = Math.max(longest, ++sure); } else sure = 0; });
    chain = cuts.has(chart.length) ? 0 : now;
  }
  return {
    chart, lit, missed, counts, mode, end: chart.at(-1).at + TAIL,
    get score() { return Math.round(((SCORE_MAX - SCORE_CHAIN) * points + SCORE_CHAIN * longest) / chart.length); },
    get chain() { return chain; }, get longest() { return longest; }, get strays() { return strays; }, get gauge() { return gauge; }, get failed() { return gauge <= 0; },
    // 기운을 더 많이 줄인 것이 헛누름이면 참. 끝난 까닭을 말할 때 쓴다
    get wild() { return strays * STRAY > missed.size * drain; },
    get last() { return last; }, // 마지막 판정 { id, label, at, i }
    // 때가 지난 음을 놓친 것으로 센다. 새로 놓친 수를 돌려준다
    advance(at) {
      let n = 0;
      while (passed < chart.length && at - shift > chart[passed].at + HIT) {
        const i = passed++; if (lit.has(i) || gauge <= 0) continue;
        missed.add(i); counts.miss++; gauge = Math.max(0, gauge - drain); if (gauge < 1e-6) gauge = 0; last = { ...MISS, at, i }; n++;
      }
      if (n) recount();
      return n;
    },
    get shift() { return shift; },
    press(n, at) {
      let best = -1, gap = HIT + 1; if (gauge <= 0) return -1;
      chart.forEach((b, i) => { const d = Math.abs(at - shift - b.at); if (d < gap && !lit.has(i) && !missed.has(i) && (mode === 'easy' || b.n === n)) { best = i; gap = d; } });
      if (best < 0) { // 헛치면 연속이 끊기고 기운이 조금 준다. 첫 음 앞과 모두 지난 뒤에는 괜찮다
        if (at - shift > chart[0].at - HIT && lit.size + missed.size < chart.length) { cuts.add(Math.max(-1, ...lit) + 1); gauge = Math.max(0, gauge - STRAY); strays++; recount(); }
        return -1;
      }
      const judge = JUDGES.find((j) => gap <= j.within); counts[judge.id]++; points += judge.point; gauge = Math.min(GAUGE, gauge + judge.heal); last = { id: judge.id, label: judge.label, at, i: best };
      lit.add(best); recount(); /* 다음부터는 이 손의 버릇만큼 옮겨 본다. 그림은 옮기지 않는다 */ shift = Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, shift + (at - shift - chart[best].at) * 0.15));
      return best;
    },
  };
}
export const resultText = (hit, of) => (hit === of ? `${of}음을 모두 쳤습니다` : `${of}음 가운데 ${hit}음`);

// 곡의 이름표. 내 곡과 친구의 곡은 음으로 정하므로 제목을 바꾸거나 보관해도 같은 곡이다
const hash = (text, seed) => { let h = seed; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); };
export function songKey(notes) { const text = JSON.stringify(notes); for (const [id, tune] of Object.entries(VILLAGE_TUNES)) if (JSON.stringify(tune.notes) === text) return `v:${id}`; return `s:${hash(text, 2166136261)}${hash(text, 84696351)}`; }

// ---- 기록 ----
export const FOLLOW_KEY = 'maeul:follow';
export const FOLLOW_VERSION = 2; // 2판(2026-12-24): 점수와 가장 긴 연속을 더했다. 1판의 [맞힌 수, 모두]는 점수 0으로 그대로 읽는다
export const FOLLOW_MAX = 300; // 기록을 두는 곡의 수
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const no = (reason, extra) => ({ ok: false, reason, ...extra });
const keyFits = (k) => typeof k === 'string' && (/^s:[0-9a-f]{16}$/.test(k) || (k.startsWith('v:') && own(VILLAGE_TUNES, k.slice(2))));
const MARK = ['score', 'hit', 'chain', 'of'];
const markFits = (m) => plain(m) && Object.keys(m).length === MARK.length && MARK.every((k) => Number.isSafeInteger(m[k])) && m.hit >= 1 && m.hit <= m.of && m.of <= MAX_NOTES && m.chain >= 0 && m.chain <= m.hit && m.score >= 0 && m.score <= SCORE_MAX;
const fromV1 = (m) => (Array.isArray(m) && m.length === 2 ? { score: 0, hit: m[0], chain: 0, of: m[1] } : null);
const entryFits = (e) => plain(e) && Object.keys(e).length >= 1 && Object.keys(e).every((m) => own(MODES, m) && markFits(e[m]));
const copyEntry = (e) => Object.fromEntries(Object.entries(e).map(([m, v]) => [m, { ...v }]));
// state = { version, best: { 곡: { easy: { score 점수, hit 맞힌 수, chain 가장 긴 연속, of 모두 }, full: 같은 꼴 } } }. 셋은 저마다 가장 좋았던 것이다
export const createFollowState = () => ({ version: FOLLOW_VERSION, best: {} });
export const bestOf = (state, key, mode) => (own(state.best, key) && own(state.best[key], mode) ? state.best[key][mode] : null);

// 명령: play { song, mode, score, hit, chain, of } 한 곡을 끝까지 쳤다(저마다 나은 쪽을 남긴다) · setBest { song, entry } 그 곡의 기록을 그대로 바꾼다(null 이면 지운다)
export function validate(state, cmd) {
  if (!plain(cmd) || !['play', 'setBest'].includes(cmd.type)) return no('모르는 명령입니다');
  if (!keyFits(cmd.song)) return no('곡을 알 수 없습니다');
  if (cmd.type === 'setBest' ? !(cmd.entry === null || entryFits(cmd.entry)) : !own(MODES, cmd.mode) || !markFits({ score: cmd.score, hit: cmd.hit, chain: cmd.chain, of: cmd.of })) return no('연주 기록이 맞지 않습니다');
  if (cmd.entry !== null && !own(state.best, cmd.song) && Object.keys(state.best).length >= FOLLOW_MAX) return no(`기록은 ${FOLLOW_MAX}곡까지 남습니다`);
  return { ok: true };
}
export function apply(state, cmd) {
  const best = { ...state.best };
  if (cmd.type === 'play') { const old = bestOf(state, cmd.song, cmd.mode), had = old && { ...old, ...(old.of === cmd.of ? null : { hit: 0, chain: 0 }) }; /* 자리 수가 달라졌으면(EASY_GAP 을 바꾼 때) 맞힌 수는 잇지 않는다 */ best[cmd.song] = { ...(best[cmd.song] || {}), [cmd.mode]: { score: Math.max(cmd.score, had?.score || 0), hit: Math.max(cmd.hit, had?.hit || 0), chain: Math.max(cmd.chain, had?.chain || 0), of: cmd.of } }; }
  else if (cmd.entry) best[cmd.song] = copyEntry(cmd.entry); else delete best[cmd.song];
  return { version: FOLLOW_VERSION, best };
}
export const inverseOf = (state, cmd) => ({ type: 'setBest', song: cmd.song, entry: own(state.best, cmd.song) ? copyEntry(state.best[cmd.song]) : null });

export const serializeFollow = (s) => JSON.stringify({ format: 'follow-log', version: FOLLOW_VERSION, best: s.best });
// 글자를 기록으로 되읽는다. 맞지 않는 곡은 그것만 걸러 낸다. 던지지 않는다
export function parseFollow(text) {
  try {
    const d = JSON.parse(text);
    if (!plain(d) || d.format !== 'follow-log') return no('연주 기록의 형식이 다릅니다');
    if (Number(d.version) > FOLLOW_VERSION) return no('더 새로운 판에서 저장한 연주 기록이라 읽을 수 없습니다', { newer: true });
    if (![1, FOLLOW_VERSION].includes(d.version) || !plain(d.best)) return no('연주 기록의 판을 알 수 없습니다');
    const best = {}; let dropped = 0;
    const all = d.version === 1 ? Object.entries(d.best).map(([k, e]) => [k, plain(e) ? Object.fromEntries(Object.entries(e).map(([m, v]) => [m, fromV1(v)])) : e]) : Object.entries(d.best);
    for (const [key, e] of all) if (keyFits(key) && entryFits(e) && Object.keys(best).length < FOLLOW_MAX) best[key] = copyEntry(e); else dropped++;
    return { ok: true, state: { version: FOLLOW_VERSION, best }, dropped };
  } catch { return no('연주 기록을 읽을 수 없습니다'); }
}
const WHY = Object.freeze({ newer: '더 새로운 판의 기록이 있어 남기지 못했습니다', full: '기록을 저장하지 못했습니다', read: '기록을 읽지 못해 저장하지 않았습니다' });
export function createFollowBook(storage, locks) {
  const saver = createRecordSaver(storage, FOLLOW_KEY, { format: 'follow-log', version: FOLLOW_VERSION, empty: createFollowState, parse: parseFollow, serialize: serializeFollow }), first = saver.load();
  const store = createRecordStore(first?.ok ? first.state : createFollowState(), { validate, apply, inverseOf });
  return { get state() { return store.state; }, record: (cmd) => recordCommand({ key: FOLLOW_KEY, saver, store, locks }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : no(WHY[r.why]))) };
}
