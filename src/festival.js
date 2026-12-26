// 계절 잔치의 규칙과 기록 (2026-12-24, 19단계 "음악, 공연, 축제와 주민 행사"). 계절마다 한 번 잔치를 여는 생각은 GPT 초안 #116에서 이어받았고 여는 방식은 새로 정했다.
// 한 계절(한 주) 안에 아무 날이나 광장 연주대에서 연다. 올릴 곡을 셋까지 고른다: 내가 지은 곡, 친구에게서 받아 보관한 곡, 마을에 전해 오는 곡.
// 곡이 흐르는 동안 북을 쳐서 박자를 맞추면 등불이 하나씩 켜진다. 놓쳐도 곡은 이어지고 실패는 없다. 드는 재료도 없다.
// 잔치가 끝나면 그 계절 동안 광장에 등불이 걸려 있고, 올린 곡은 기록에 그대로 남아 뒤에 다시 듣는다(보관함에서 곡을 지워도 남는다).
// 같은 계절에 다시 열면 그 계절의 기록이 새로 올린 곡으로 바뀐다. 켜 둔 등불은 줄지 않는다.
// 기록은 이 브라우저에만 따로 둔다(maeul:festival). 집 저장, 공유 링크, Firebase, 음악 보관함과 섞지 않는다(AGENTS.md 규칙 6).
// 바꾸는 것은 모두 validate → apply 를 지나고 되돌리는 명령(inverseOf)이 있다. three.js 와 DOM 을 부르지 않는다
import { validDay } from './gathering.js';
import { validTitle, validNotes } from './music-state.js';
import { SEASONS, seasonOfDay } from './season.js';
import { createRecordSaver, createRecordStore, recordCommand } from './records.js';

export const FEST_MAX_SONGS = 3;
export const FEST_LABELS = Object.freeze({ spring: '봄꽃 잔치', summer: '바닷바람 잔치', autumn: '달맞이 잔치', winter: '눈등 잔치' });
// 마을에 전해 오는 곡. 계절마다 하나이고 이 게임을 위해 새로 지었다. [박, 음(music-state.js NOTES 의 자리)] 을 beat(밀리초)로 편다
const tune = (title, beat, text) => Object.freeze({ title, notes: Object.freeze(text.trim().split(/\s+/).map((s) => { const [at, n] = s.split(':').map(Number); return Object.freeze([Math.round(at * beat), n]); })) });
export const VILLAGE_TUNES = Object.freeze({
  spring: tune('꽃길', 480, '0:2 1:3 2:4 3:3 4:2 5:1 6:2 8:0 9:1 10:2 11:3 12:4 13:5 14:4 16:3 17:4 18:5 19:6 20:5 21:4 22:3 24:2 25:3 26:2 27:1 28:0 30:0'),
  summer: tune('돛단배', 420, '0:0 1.5:2 2:3 3:4 4:5 6:4 7:3 8:2 9.5:3 10:4 11:3 12:1 14:2 16:0 17.5:2 18:3 19:4 20:5 22:6 23:5 24:4 25.5:3 26:2 27:1 28:0 30:3 32:0'),
  autumn: tune('달마중', 560, '0:4 2:3 3:2 4:3 6:1 7:2 8:0 10:1 11:2 12:3 14:4 16:5 18:4 19:3 20:4 22:2 23:1 24:2 26:1 27:0 28:1 30:0'),
  winter: tune('눈 내리는 지붕', 520, '0:7 1:6 2:5 4:6 5:5 6:4 8:5 9:4 10:3 12:4 14:3 16:2 17:3 18:4 20:5 21:4 22:3 24:4 25:3 26:2 28:1 29:2 30:0'),
});

const weekOf = (day) => Math.floor((Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000) + 3) / 7);
// 그 날의 잔치 번호. 한 계절(한 주)에 하나다(season.js seasonOfDay 와 같은 월요일)
export function festOfDay(day) { if (!validDay(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다'); return weekOf(day); }
export const seasonOfFest = (no) => seasonOfDay(no * 7 - 3).id;

// ---- 곡의 차례와 북 ----
export const LEAD = 2600; // 첫 음까지(밀리초). 북을 볼 틈이다
export const GAP = 2000; // 곡과 곡 사이
export const TAIL = 1500; // 마지막 음 뒤
export const BEAT_MIN = 520; // 북을 치는 자리는 이보다 촘촘하지 않다. 빠른 곡에서도 손가락이 따라간다
export const HIT = 230; // 이만큼(밀리초) 어긋나도 맞은 것이다
export const LAMPS = 12; // 광장에 거는 등불의 수
// 곡들을 이어 붙인 차례: { notes: [{ at, n, song }], beats: [{ at, n }], songs: [{ title, at }], length }
export function programOf(songs) {
  const notes = [], beats = [], heads = []; let at = LEAD;
  songs.forEach((song, i) => {
    heads.push({ title: song.title, at }); let last = -Infinity;
    for (const [t, n] of song.notes) { notes.push({ at: at + t, n, song: i }); if (at + t - last >= BEAT_MIN) { beats.push({ at: at + t, n }); last = at + t; } }
    at += song.notes.at(-1)[0] + GAP;
  });
  return { notes, beats, songs: heads, length: at - GAP + TAIL };
}
// 그 때에 친 북이 맞힌 자리(아직 켜지 않은 것 가운데 가장 가까운 것). 없으면 -1
export function beatAt(beats, at, lit = new Set()) {
  let best = -1, gap = HIT + 1;
  beats.forEach((b, i) => { const d = Math.abs(b.at - at); if (d < gap && !lit.has(i)) { best = i; gap = d; } });
  return best;
}
// 박자를 벗어난 북이 빨랐는지(-1) 늦었는지(1). 가까운 등불이 없으면 0
export function offBeat(beats, at, lit = new Set()) {
  let best = 0, gap = HIT * 2 + 1;
  beats.forEach((b, i) => { const d = Math.abs(b.at - at); if (d < gap && !lit.has(i)) { best = at < b.at ? -1 : 1; gap = d; } });
  return best;
}
// 켠 자리의 수(lit)를 광장에 거는 등불의 수로. 잔치를 끝내면 하나도 못 맞혀도 셋은 켜져 있다
export const LAMPS_MIN = 3;
export const lampsLit = (lit, of) => (of > 0 ? Math.min(LAMPS, Math.round(LAMPS * lit / of)) : 0);
// 잔치의 마지막 날인가(다음 날은 다른 계절이다)
export const lastDayOf = (day) => festOfDay(new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)) !== festOfDay(day);
export const lampsFor = (lit, of) => Math.max(LAMPS_MIN, lampsLit(lit, of));

// ---- 모이는 주민 ----
// 주민마다 서는 자리와 걸어 들어오는 자리. 연주대 앞(8.5, -30.5)에 선 주인공을 둘러선다. 분수와 벤치, 장터를 피한다
const spot = (x, z, fromX, fromZ) => Object.freeze({ x, z, from: Object.freeze({ x: fromX, z: fromZ }) });
export const FEST_STAGE = Object.freeze({ x: 8.5, z: -30.5 }); // 주인공이 서는 자리(연주대 앞). 조금 떨어져 열어도 이리로 온다
// 카메라가 남동쪽 위에서 보므로 주인공의 남동쪽에 서면 북을 가린다. 단이는 오른쪽, 둘은 왼쪽에 선다
export const FEST_SPOTS = Object.freeze({ dani: spot(10.5, -31.1, 16.5, -21.5), haesol: spot(6.5, -28.5, 6.5, -20.5), boreum: spot(8.5, -27.5, 9.5, -19.5) });
// 끝난 뒤의 말. 앞의 것은 등불을 많이 켠 날, 뒤의 것은 적게 켠 날이다
export const FEST_LINES = Object.freeze({
  dani: Object.freeze(['북소리에 발이 저절로 움직였어요.', '노래 들으면서 먹으니까 더 맛있네요.']),
  haesol: Object.freeze(['등불이 꼭 밤바다의 배 같아요.', '파도 소리랑 잘 어울리는 노래였어요.']),
  boreum: Object.freeze(['별이 광장에 내려온 줄 알았어요.', '조용히 듣기 좋은 노래였어요.']),
});
// 그 잔치에서 말할 주민. 잔치마다 돌아가며 한 사람이 말한다
export const festWord = (no, lamps) => { const ids = Object.keys(FEST_LINES), who = ids[((no % ids.length) + ids.length) % ids.length]; return { who, text: FEST_LINES[who][lamps * 2 > LAMPS ? 0 : 1] }; };

// ---- 기록 ----
export const FEST_KEY = 'maeul:festival';
export const FEST_VERSION = 1;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const no = (reason, extra) => ({ ok: false, reason, ...extra });
const whole = (n) => Number.isSafeInteger(n) && n >= 0;
// state = { version, held: { 잔치 번호: { day, season, songs: [{ title, notes }], lamps: 켜진 등불의 수 } } }
export const createFestState = () => ({ version: FEST_VERSION, held: {} });
const songFits = (s) => plain(s) && Object.keys(s).length === 2 && validTitle(s.title) && validNotes(s.notes);
const songsFit = (list) => Array.isArray(list) && list.length >= 1 && list.length <= FEST_MAX_SONGS && list.every(songFits);
const lampsFit = (n) => Number.isSafeInteger(n) && n >= LAMPS_MIN && n <= LAMPS;
const entryFits = (key, e) => plain(e) && Object.keys(e).length === 4 && validDay(e.day) && String(festOfDay(e.day)) === key && SEASONS.includes(e.season) && songsFit(e.songs) && lampsFit(e.lamps);
const copyEntry = (e) => ({ day: e.day, season: e.season, songs: e.songs.map((s) => ({ title: s.title, notes: s.notes.map((n) => [...n]) })), lamps: e.lamps });
export const heldOn = (state, day) => { const key = String(festOfDay(day)); return own(state.held, key) ? state.held[key] : null; };
export const festCount = (state) => Object.keys(state?.held || {}).length;
// 지난 잔치들. 새것이 먼저다
export const festList = (state) => Object.keys(state?.held || {}).map(Number).sort((a, b) => b - a).map((n) => ({ no: n, ...state.held[n] }));

// 명령: hold { day, songs, lamps } 잔치를 마쳤다. 같은 계절에 다시 열었으면 곡과 날을 바꾸고 등불은 많은 쪽을 남긴다 · setHeld { no, entry } 그 잔치의 기록을 그대로 바꾼다(null 이면 지운다)
export function validate(state, cmd) {
  if (!plain(cmd)) return no('모르는 명령입니다');
  if (cmd.type === 'hold') {
    if (!validDay(cmd.day)) return no('날짜가 맞지 않습니다');
    if (!songsFit(cmd.songs)) return no('올릴 곡이 맞지 않습니다');
    return lampsFit(cmd.lamps) ? { ok: true } : no('등불의 수가 맞지 않습니다');
  }
  if (cmd.type === 'setHeld') return whole(cmd.no) && (cmd.entry === null || entryFits(String(cmd.no), cmd.entry)) ? { ok: true } : no('잔치 기록이 맞지 않습니다');
  return no('모르는 명령입니다');
}
export function apply(state, cmd) {
  const held = { ...state.held }, key = String(cmd.type === 'setHeld' ? cmd.no : festOfDay(cmd.day));
  if (cmd.type === 'hold') held[key] = copyEntry({ day: cmd.day, season: seasonOfFest(Number(key)), songs: cmd.songs, lamps: Math.max(cmd.lamps, held[key]?.lamps || 0) });
  else if (cmd.entry) held[key] = copyEntry(cmd.entry);
  else delete held[key];
  return { version: FEST_VERSION, held };
}
// 명령을 되돌리는 명령. 적용하기 전의 상태로 구한다
export function inverseOf(state, cmd) { const n = cmd.type === 'setHeld' ? cmd.no : festOfDay(cmd.day); return { type: 'setHeld', no: n, entry: own(state.held, String(n)) ? copyEntry(state.held[n]) : null }; }

// ---- 저장 ----
export const serializeFest = (s) => JSON.stringify({ format: 'festival-log', version: FEST_VERSION, held: s.held });
// 글자를 기록으로 되읽는다. 맞지 않는 잔치는 그것만 걸러 낸다. 던지지 않는다
export function parseFest(text) {
  try {
    const d = JSON.parse(text);
    if (!plain(d) || d.format !== 'festival-log') return no('잔치 기록의 형식이 다릅니다');
    if (Number(d.version) > FEST_VERSION) return no('더 새로운 판에서 저장한 잔치 기록이라 읽을 수 없습니다', { newer: true });
    if (d.version !== FEST_VERSION || !plain(d.held)) return no('잔치 기록의 판을 알 수 없습니다');
    const held = {}; let dropped = 0;
    for (const [key, e] of Object.entries(d.held)) if (entryFits(key, e)) held[key] = copyEntry(e); else dropped++;
    return { ok: true, state: { version: FEST_VERSION, held }, dropped };
  } catch { return no('잔치 기록을 읽을 수 없습니다'); }
}
// 저장소 하나에 읽고 쓴다. 다른 탭이 적은 것을 먼저 읽는 것, 읽지 못한 원문을 옆에 남기는 것, 더 새 판을 덮지 않는 것은 records.js 에 있다
const WHY = Object.freeze({ newer: '더 새로운 판의 잔치 기록이 있어 저장하지 못했습니다. 새로 고쳐 주세요', full: '잔치 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요', read: '잔치 기록을 읽지 못해 저장하지 않았습니다. 새로 고쳐 주세요' });
export function createFestBook(storage, locks) {
  const saver = createRecordSaver(storage, FEST_KEY, { format: 'festival-log', version: FEST_VERSION, empty: createFestState, parse: parseFest, serialize: serializeFest }), first = saver.load();
  const store = createRecordStore(first?.ok ? first.state : createFestState(), { validate, apply, inverseOf });
  const reload = () => { const latest = saver.load(); if (latest?.ok) store.replace(latest.state); };
  const record = (cmd) => recordCommand({ key: FEST_KEY, saver, store, locks }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : no(WHY[r.why])));
  return { get state() { return store.state; }, get newer() { return saver.newerStored(); }, reload, record };
}
