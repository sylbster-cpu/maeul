// 한 해 돌아보기의 규칙과 기록 (2026-12-24, 21단계 "마을의 역사와 첫해 엔딩"). three.js 와 DOM 을 부르지 않는다.
// 마을의 한 해는 네 계절(네 주)이다. 첫 흔적을 남긴 날이 든 주의 월요일부터 센다. 날마다 오지 않아도 해는 지나간다.
// 한 해가 지나면 광장의 돌등에서 그해를 돌아본다: 계절마다 처음 만난 것, 지은 곡, 연 잔치를 그때의 풍경에서 다시 본다.
// 보이는 것은 모두 다른 생활의 기록에 이미 적힌 날에서 셈한다. 여기 따로 적는 것은 돌아본 해와 그날, 그리고 해를 세기 시작한 첫날뿐이다(maeul:year).
// 이 기록은 이 브라우저에만 둔다. 집 저장, 공유 링크, Firebase 와 섞지 않는다(AGENTS.md 규칙 6). 바꾸는 것은 validate → apply 를 지나고 되돌리는 명령이 있다
import { FISH } from './fishing.js';
import { GATHER, validDay } from './gathering.js';
import { CROPS } from './farming.js';
import { YIELDS } from './care.js';
import { FINDS } from './isle.js';
import { KINDS as SHADES } from './shade.js';
import { HUNT_MARKS, huntMarks } from './hunt.js';
import { INSECTS } from './village-life-rules.js';
import { SEASONS, YEAR_DAYS, SEASON_DAYS, seasonOfDay, kstDayText } from './season.js';
import { festList } from './festival.js';
import { createRecordSaver, createRecordStore, recordCommand } from './records.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const no = (reason, extra) => ({ ok: false, reason, ...extra });
const BUGS = Object.freeze(Object.fromEntries(INSECTS.map((s) => [s.id, s])));
export const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
const dayText = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const SONG_FLOOR = Date.UTC(2020, 0, 1);
// 곡을 지은 날(한국 날짜). 알 수 없으면 null
const songDay = (at) => (Number.isSafeInteger(at) && at >= SONG_FLOOR && at < 8.64e15 - 9 * 3600e3 ? kstDayText(at) : null);

// ---- 흔적의 차례 ----
// 날이 적힌 흔적을 모두 이른 것부터: { id, kind, label, day }. kind 는 생활의 이름(footprints.js 와 같다)
export function traces(records) {
  const r = plain(records) ? records : {}, out = [];
  const take = (kind, entries, known, dayOf = (e) => e.first) => {
    if (!plain(entries)) return;
    for (const id of Object.keys(entries)) { const e = entries[id], day = own(known, id) && plain(e) ? dayOf(e) : null; if (validDay(day)) out.push({ id, kind, label: known[id].label, day }); }
  };
  take('fish', r.fish?.log, FISH); take('gather', r.gather?.log, GATHER); take('insect', r.insects?.entries, BUGS); take('farm', r.farm?.crops, CROPS);
  take('care', r.care?.got, YIELDS); take('isle', r.isle?.found, FINDS); take('wood', r.wood?.met, SHADES); take('hunt', huntMarks(r.hunt), HUNT_MARKS);
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}
// 지금 보관함에 있는 곡을 지은 차례로: { title, notes, day }
export function songsOf(music) {
  if (!plain(music?.songs)) return [];
  return Object.values(music.songs).map((s) => ({ title: s.title, notes: s.notes, day: songDay(s.createdAt) })).filter((s) => s.day).sort((a, b) => (a.day < b.day ? -1 : 1));
}
// 마을의 첫날: 가장 이른 흔적. 맞은 계절의 기록만 있으면 그날이다. 없으면 null
export function firstDay(records, seasonBook = null) {
  const days = [traces(records)[0]?.day, songsOf(records?.music)[0]?.day, festList(records?.fest).at(-1)?.day, ...Object.values(plain(seasonBook?.met) ? seasonBook.met : {})].filter(validDay).sort();
  return days[0] || null;
}

// ---- 해 ----
const mondayOf = (n) => n - ((((n + 3) % 7) + 7) % 7);
// no 번째 해의 첫 월요일(날짜 번호). 첫해가 1이다
const startOf = (first, no) => mondayOf(dayNumber(first)) + (no - 1) * YEAR_DAYS;
// 그 날까지 다 지난 해의 수
export function yearsDone(first, today) {
  if (!validDay(first) || !validDay(today)) return 0;
  return Math.max(0, Math.floor((dayNumber(today) - startOf(first, 1)) / YEAR_DAYS));
}
const NAMES = ['첫', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째'];
export const yearLabel = (no) => (no === 1 ? '첫해' : NAMES[no - 1] ? `${NAMES[no - 1]} 해` : `${no}번째 해`);

// ---- 장면 ----
// 흔적이 있는 곳. 물고기는 물에 따라 연못과 바다로 나뉜다
export const AREAS = Object.freeze(['forest', 'pond', 'sea', 'meadow', 'farm', 'orchard', 'dock', 'wood', 'deepwood', 'stage', 'home']);
const AREA_OF = Object.freeze({ gather: 'forest', insect: 'meadow', farm: 'farm', care: 'orchard', isle: 'dock', wood: 'wood', hunt: 'deepwood' });
export const areaOf = (t) => (t.kind === 'fish' ? (FISH[t.id].water === 'sea' ? 'sea' : 'pond') : AREA_OF[t.kind]);
// 그해의 네 장면: [{ season, from, to, seen: 그 주에 처음 만난 것, songs: 그 주에 지은 곡, fest: 그 주의 잔치 또는 null, area }]
// 풍경은 흔적이 가장 많은 곳이다. 앞에서 보인 곳은 되도록 피한다. 아무것도 없던 계절은 집 앞이다
export function chapters(records, first, no) {
  const start = startOf(first, no), all = traces(records), songs = songsOf(records?.music), feasts = festList(records?.fest), used = new Set();
  return SEASONS.map((_, i) => {
    const from = start + i * SEASON_DAYS, a = dayText(from), b = dayText(from + SEASON_DAYS - 1), during = (x) => x.day >= a && x.day <= b;
    const seen = all.filter(during), mine = songs.filter(during), fest = feasts.find(during) || null, count = new Map();
    for (const t of seen) count.set(areaOf(t), (count.get(areaOf(t)) || 0) + 1);
    if (fest || mine.length) count.set('stage', (count.get('stage') || 0) + 2 * mine.length + (fest ? 4 : 0));
    const order = [...count].sort((x, y) => y[1] - x[1]).map(([id]) => id), area = order.find((id) => !used.has(id)) || order[0] || 'home';
    used.add(area);
    return { season: seasonOfDay(from).id, from: a, to: b, seen, songs: mine, fest, area };
  });
}
// 장면에 흐르는 곡. 그 계절의 잔치에 올린 곡, 그 주에 지은 곡, 그해의 다른 곡의 차례로 고르고 없으면 마을의 노래(tunes)다. 마지막은 마무리 장면의 곡이다
export function tunesFor(list, tunes) {
  const year = list.flatMap((c) => [...(c.fest?.songs || []), ...c.songs]), pick = (s) => ({ title: s.title, notes: s.notes });
  const each = list.map((c, i) => pick(c.fest?.songs[0] || c.songs[0] || (year.length ? year[i % year.length] : tunes[c.season])));
  return [...each, pick(year.at(-1) || tunes[list[0].season])];
}
// 그해에 가장 자주 한 생활. 셀 것이 없으면 null
export function favorite(list) {
  const count = new Map(); for (const c of list) for (const t of c.seen) count.set(t.kind, (count.get(t.kind) || 0) + 1);
  const music = list.reduce((n, c) => n + 2 * c.songs.length + (c.fest ? 2 : 0), 0); if (music) count.set('music', music);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
// 마무리 장면에서 떠오르는 등불의 수: 그해에 남긴 흔적 하나에 하나
export const LANTERNS_MIN = 6, LANTERNS_MAX = 40;
export const lanternCount = (list) => Math.max(LANTERNS_MIN, Math.min(LANTERNS_MAX, list.reduce((n, c) => n + c.seen.length + c.songs.length + (c.fest ? 1 : 0), 0)));
// 마무리 장면에서 세 주민이 하는 말. 가장 자주 한 생활을 잘 아는 주민이 그 이야기를 한다
const FAVORITE = Object.freeze({
  farm: ['dani', '밭에서 자주 봤어요.\n그때마다 반가웠어요.'], care: ['dani', '농원 동물들이\n발소리를 다 외웠대요.'],
  fish: ['haesol', '물가에 발자국이\n제일 많았어요.'], isle: ['haesol', '섬에 다녀온 이야기,\n아직도 생각나요.'],
  insect: ['boreum', '풀숲에서 자주 만났죠.\n조용히 걷는 게 좋았어요.'], gather: ['boreum', '숲길을 참 많이\n걸었어요, 그렇죠?'],
  wood: ['boreum', '그늘숲이 환해졌어요.\n덕분이에요.'], hunt: ['boreum', '숲에서는 늘\n발소리를 죽이고 걸었죠.'], music: ['boreum', '노래가 들리면\n창문을 열어 두곤 했어요.'],
});
const PLAIN = Object.freeze({ dani: '벌써 한 해네요.\n같이 밥 먹은 기분이에요.', haesol: '바다는 그대로인데\n마을은 조금 달라졌어요.', boreum: '오늘은 별보다\n등불이 더 많네요.' });
export function farewell(list) {
  const fav = FAVORITE[favorite(list)] || null, order = ['dani', 'haesol', 'boreum'];
  if (fav) { order.splice(order.indexOf(fav[0]), 1); order.push(fav[0]); }
  return order.map((who) => ({ who, text: fav && who === fav[0] ? fav[1] : PLAIN[who] }));
}

// ---- 기록 ----
export const YEAR_KEY = 'maeul:year';
export const YEAR_VERSION = 1;
export const YEAR_MAX = 999;
// state = { version, first: 해를 세기 시작한 날 | null, seen: { 해의 번호: 처음 돌아본 날 } }
// 첫날은 처음 돌아볼 때 적어 두고 다시 바꾸지 않는다. 가장 이른 흔적이 곡이면 그 곡을 지울 때 첫날이 늦춰져 해의 번호가 밀리기 때문이다
export const createYearState = () => ({ version: YEAR_VERSION, first: null, seen: {} });
const noFits = (n) => Number.isSafeInteger(n) && n >= 1 && n <= YEAR_MAX;
export const seenYears = (state) => Object.keys(state?.seen || {}).map(Number).sort((a, b) => a - b);
export const seenOn = (state, n) => (own(state.seen, String(n)) ? state.seen[n] : null);
// 명령: see { no, day, first } 그해를 돌아보았다. 다시 보아도 처음 본 날은 그대로다. first 는 해를 세는 첫날이고 적힌 것이 있으면 그대로 둔다. 아직 알 수 없으면 null 이고 다음에 다시 셈한다
//       setSeen { no, day, first } 그 해의 기록과 첫날을 그대로 바꾼다(null 이면 지운다)
export function validate(state, cmd) {
  if (!plain(cmd) || (cmd.type !== 'see' && cmd.type !== 'setSeen')) return no('모르는 명령입니다');
  if (!noFits(cmd.no)) return no('해의 번호가 맞지 않습니다');
  if (cmd.first !== null && !validDay(cmd.first)) return no('첫날이 맞지 않습니다');
  if (cmd.type === 'setSeen' && cmd.day === null) return { ok: true };
  if (!validDay(cmd.day)) return no('날짜가 맞지 않습니다');
  return cmd.type === 'see' && seenOn(state, cmd.no) ? no('이미 돌아본 해입니다') : { ok: true };
}
export function apply(state, cmd) {
  const seen = { ...state.seen }; if (cmd.day === null) delete seen[cmd.no]; else seen[cmd.no] = cmd.day;
  return { version: YEAR_VERSION, first: cmd.type === 'see' ? state.first || cmd.first : cmd.first, seen };
}
export const inverseOf = (state, cmd) => ({ type: 'setSeen', no: cmd.no, day: seenOn(state, cmd.no), first: state.first });

export const serializeYear = (s) => JSON.stringify({ format: 'year-log', version: YEAR_VERSION, first: s.first, seen: s.seen });
// 글자를 기록으로 되읽는다. 맞지 않는 해는 그것만 걸러 낸다. 던지지 않는다
export function parseYear(text) {
  try {
    const d = JSON.parse(text);
    if (!plain(d) || d.format !== 'year-log') return no('돌아본 해의 기록이 아닙니다');
    if (Number(d.version) > YEAR_VERSION) return no('더 새로운 판에서 저장한 기록이라 읽을 수 없습니다', { newer: true });
    if (d.version !== YEAR_VERSION || !plain(d.seen)) return no('돌아본 해의 기록의 판을 알 수 없습니다');
    const seen = {}; let dropped = d.first == null || validDay(d.first) ? 0 : 1;
    for (const [key, day] of Object.entries(d.seen)) if (String(Number(key)) === key && noFits(Number(key)) && validDay(day)) seen[key] = day; else dropped++;
    return { ok: true, state: { version: YEAR_VERSION, first: validDay(d.first) ? d.first : null, seen }, dropped };
  } catch { return no('돌아본 해의 기록을 읽을 수 없습니다'); }
}
const WHY = Object.freeze({ newer: '더 새로운 판의 기록이 있어 저장하지 못했습니다. 새로 고쳐 주세요', full: '돌아본 해를 저장하지 못했습니다. 저장 공간을 확인해 주세요', read: '돌아본 해의 기록을 읽지 못했습니다' });
export function createYearBook(storage, locks) {
  const saver = createRecordSaver(storage, YEAR_KEY, { format: 'year-log', version: YEAR_VERSION, empty: createYearState, parse: parseYear, serialize: serializeYear }), first = saver.load();
  const store = createRecordStore(first?.ok ? first.state : createYearState(), { validate, apply, inverseOf });
  const reload = () => { const latest = saver.load(); if (latest?.ok) store.replace(latest.state); };
  // 처음 돌아본 해만 적는다. 이미 적혀 있으면 그대로 둔다
  const see = (n, day, first) => recordCommand({ key: YEAR_KEY, saver, store, locks }, () => (seenOn(store.state, n) ? null : { type: 'see', no: n, day, first })).then((r) => (r.ok || r.why === 'rule' ? r : no(WHY[r.why])));
  return { get state() { return store.state; }, get newer() { return saver.newerStored(); }, reload, see };
}
