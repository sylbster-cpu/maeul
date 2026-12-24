// 따라 치기의 규칙과 기록(2026-12-24, 사용자 제안 "악기 연주를 일종의 리듬 게임처럼"). 곡의 음이 내려오고, 건반에 닿을 때 누르면 그 음이 울린다.
// 곡은 마을의 노래, 보관함의 내 곡, 친구가 보낸 곡이다. 실패와 등급은 없다. 놓친 음은 울리지 않고 지나간다. three.js 를 부르지 않는다
import { validNote, MAX_NOTES } from './music-state.js';
import { VILLAGE_TUNES } from './festival.js';
import { createRecordStore, createRecordSaver, recordCommand } from './records.js';

export const MODES = Object.freeze({ easy: '쉬움', full: '보통' });
export const LEAD = 2400; // 첫 음까지(밀리초). 자리를 볼 틈이다
export const TAIL = 1100; // 마지막 음 뒤
export const HIT = 220; // 이만큼(밀리초) 어긋나도 맞은 것이다
export const EASY_GAP = 450; // 쉬움에서 누르는 자리는 이보다 촘촘하지 않다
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
  const chart = chartOf(notes, mode), lit = new Set(); let shift = 0;
  return {
    chart, lit, mode, end: chart.at(-1).at + TAIL,
    get shift() { return shift; },
    press(n, at) {
      let best = -1, gap = HIT + 1;
      chart.forEach((b, i) => { const d = Math.abs(at - shift - b.at); if (d < gap && !lit.has(i) && (mode === 'easy' || b.n === n)) { best = i; gap = d; } });
      if (best < 0) return -1;
      lit.add(best); /* 다음부터는 이 손의 버릇만큼 옮겨 본다. 그림은 옮기지 않는다 */ shift = Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, shift + (at - shift - chart[best].at) * 0.15));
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
export const FOLLOW_VERSION = 1;
export const FOLLOW_MAX = 300; // 기록을 두는 곡의 수
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const no = (reason, extra) => ({ ok: false, reason, ...extra });
const keyFits = (k) => typeof k === 'string' && (/^s:[0-9a-f]{16}$/.test(k) || (k.startsWith('v:') && own(VILLAGE_TUNES, k.slice(2))));
const markFits = (m) => Array.isArray(m) && m.length === 2 && m.every(Number.isSafeInteger) && m[0] >= 1 && m[0] <= m[1] && m[1] <= MAX_NOTES;
const entryFits = (e) => plain(e) && Object.keys(e).length >= 1 && Object.keys(e).every((m) => own(MODES, m) && markFits(e[m]));
const copyEntry = (e) => Object.fromEntries(Object.entries(e).map(([m, v]) => [m, [...v]]));
// state = { version, best: { 곡: { easy: [맞힌 수, 모두], full: [맞힌 수, 모두] } } }
export const createFollowState = () => ({ version: FOLLOW_VERSION, best: {} });
export const bestOf = (state, key, mode) => (own(state.best, key) && own(state.best[key], mode) ? state.best[key][mode] : null);

// 명령: play { song, mode, hit, of } 한 곡을 끝까지 쳤다(많이 맞힌 쪽을 남긴다) · setBest { song, entry } 그 곡의 기록을 그대로 바꾼다(null 이면 지운다)
export function validate(state, cmd) {
  if (!plain(cmd) || !['play', 'setBest'].includes(cmd.type)) return no('모르는 명령입니다');
  if (!keyFits(cmd.song)) return no('곡을 알 수 없습니다');
  if (cmd.type === 'setBest' ? !(cmd.entry === null || entryFits(cmd.entry)) : !own(MODES, cmd.mode) || !markFits([cmd.hit, cmd.of])) return no('연주 기록이 맞지 않습니다');
  if (cmd.entry !== null && !own(state.best, cmd.song) && Object.keys(state.best).length >= FOLLOW_MAX) return no(`기록은 ${FOLLOW_MAX}곡까지 남습니다`);
  return { ok: true };
}
export function apply(state, cmd) {
  const best = { ...state.best };
  if (cmd.type === 'play') { const had = bestOf(state, cmd.song, cmd.mode); best[cmd.song] = { ...(best[cmd.song] || {}), [cmd.mode]: had && had[0] >= cmd.hit ? [...had] : [cmd.hit, cmd.of] }; }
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
    if (d.version !== FOLLOW_VERSION || !plain(d.best)) return no('연주 기록의 판을 알 수 없습니다');
    const best = {}; let dropped = 0;
    for (const [key, e] of Object.entries(d.best)) if (keyFits(key) && entryFits(e) && Object.keys(best).length < FOLLOW_MAX) best[key] = copyEntry(e); else dropped++;
    return { ok: true, state: { version: FOLLOW_VERSION, best }, dropped };
  } catch { return no('연주 기록을 읽을 수 없습니다'); }
}
const WHY = Object.freeze({ newer: '더 새로운 판의 기록이 있어 남기지 못했습니다', full: '기록을 저장하지 못했습니다', read: '기록을 읽지 못해 저장하지 않았습니다' });
export function createFollowBook(storage, locks) {
  const saver = createRecordSaver(storage, FOLLOW_KEY, { format: 'follow-log', version: FOLLOW_VERSION, empty: createFollowState, parse: parseFollow, serialize: serializeFollow }), first = saver.load();
  const store = createRecordStore(first?.ok ? first.state : createFollowState(), { validate, apply, inverseOf });
  return { get state() { return store.state; }, record: (cmd) => recordCommand({ key: FOLLOW_KEY, saver, store, locks }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : no(WHY[r.why]))) };
}
