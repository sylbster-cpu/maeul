// 계절 (2026-12-23, 14단계 "계절, 날씨, 동물과 생태"). three.js 와 DOM 을 부르지 않는다.
// 한국 날짜로 한 주(월요일~일요일)가 한 계절이다. 네 주가 한 해다. 날짜만으로 정하므로 모두에게 같고 저장하지 않는다
// (시간대 daylight.js, 날씨 weather.js 와 같은 방식. 실제 달력의 계절을 따르면 한 계절을 놓쳤을 때 아홉 달을 기다려야 한다).
// 계절 때문에 못 하는 활동은 없다. 풍경의 빛깔과 떨어지는 것(꽃잎, 낙엽, 눈)이 달라지고, 2026-12-24부터 생물도 계절을 탄다.
// 수첩의 곤충 카드 셋만은 그 계절(네 주 가운데 한 주)에 와야 채울 수 있다:
// 봄·여름·가을에 한 종씩 찾아오는 곤충(village-life-rules.js GUEST_SHARE. 그 계절에만 보인다. 놓치면 세 주 뒤에 다시 온다),
// 조금 더 자주 낚이는 물고기(fishing.js FISH_SEASONS)와 더 많이 놓이는 주울 거리(gathering.js GATHER_SEASONS. 이 둘은 어느 계절에도 모두 나온다).
// 확인용으로 주소에 ?season=spring|summer|autumn|winter 를 붙이면 그 계절로 본다(메뉴에는 없다).
// 여름의 빛깔은 계절이 생기기 전의 빛깔 그대로다(seasonColor 가 바탕색을 그대로 돌려준다). 자동 시험은 여름으로 정해 두고 돈다(tools/shot.mjs).
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const SEASON_LABELS = Object.freeze({ spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' });
export const SEASON_DAYS = 7;
export const YEAR_DAYS = SEASON_DAYS * SEASONS.length;
// 주 번호에 더하는 수. 이 기능을 넣은 주(2026-12-21 월요일부터)가 겨울이 되게 맞췄다
const WEEK_SHIFT = 2;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const mod = (a, m) => ((a % m) + m) % m;

// 한국 날짜의 번호(1970-01-01 이 0)
// 날짜는 Date 로도, 1970년부터의 밀리초(수)로도 받는다
const timeOf = (date) => (typeof date === 'number' ? date : date.getTime());
export function kstDay(date = new Date()) {
  const t = timeOf(date);
  if (!Number.isFinite(t)) throw new TypeError('올바른 날짜가 필요합니다');
  return Math.floor((t + 9 * 3600e3) / 86400e3);
}
// 그 날짜 번호의 계절과 그 계절의 며칠째인지(1~7), 다음 계절까지 남은 날(오늘을 빼고 0~6), 다음 계절
export function seasonOfDay(day) {
  if (!Number.isSafeInteger(day)) throw new TypeError('날짜 번호가 필요합니다');
  // 1970-01-01 은 목요일이다. 3을 더하면 월요일이 7의 배수가 된다
  const n = day + 3, index = mod(Math.floor(n / SEASON_DAYS) + WEEK_SHIFT, SEASONS.length), nth = mod(n, SEASON_DAYS) + 1;
  return { id: SEASONS[index], index, nth, left: SEASON_DAYS - nth, next: SEASONS[(index + 1) % SEASONS.length] };
}
export const seasonAt = (date = new Date()) => seasonOfDay(kstDay(date)).id;
// 한국 날짜를 'YYYY-MM-DD' 로
export function kstDayText(date = new Date()) {
  const t = timeOf(date);
  if (!Number.isFinite(t)) throw new TypeError('올바른 날짜가 필요합니다');
  return new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
}

// 주소의 ?season= (확인용). 없거나 모르는 값이면 자동 시험이 정해 둔 계절(globalThis.__when.season)을 보고, 그것도 없으면 null
export function seasonOverride(search = '') {
  try {
    const v = new URLSearchParams(search).get('season');
    if (SEASONS.includes(v)) return v;
  } catch { /* 주소를 읽지 못하면 아래로 */ }
  try { const s = globalThis.__when?.season; return SEASONS.includes(s) ? s : null; } catch { return null; }
}
// 지금의 계절. 잘못된 날짜를 받아도 던지지 않고 여름(바탕 빛깔)으로 본다
export function seasonNow(search = '', date = new Date()) {
  try { return seasonOverride(search) ?? seasonAt(date); } catch { return 'summer'; }
}
// 생물이 따르는 지금의 계절(찾아오는 곤충 village-life-rules.js, 계절을 타는 물고기 fishing.js). 주소의 ?season= 이 먼저이고, 없으면 날짜의 계절이다.
// 자동 시험이 정해 둔 계절(globalThis.__when.season)만 있을 때에는 null(계절을 타지 않는 몫)이다: 정해 둔 계절은 풍경을 여름 빛깔에 묶어 두려는 것이고,
// 생물까지 따르면 계절이 생기기 전에 쓴 시험의 몫이 모두 달라진다. 생물의 계절을 보는 시험은 주소에 ?season= 을 붙인다(test/season-life.mjs)
export function lifeSeasonNow(search = '', date = new Date()) {
  try { const v = new URLSearchParams(search).get('season'); if (SEASONS.includes(v)) return v; } catch { /* 아래로 */ }
  try { if (SEASONS.includes(globalThis.__when?.season)) return null; } catch { /* 아래로 */ }
  try { return seasonAt(date); } catch { return null; }
}
// 지금 계절의 자세한 것(며칠째, 남은 날). 확인용으로 계절을 정해 두었으면 며칠째인지는 알 수 없다(null)
export function seasonInfoNow(search = '', date = new Date()) {
  try {
    const forced = seasonOverride(search);
    if (forced) { const index = SEASONS.indexOf(forced); return { id: forced, index, nth: null, left: null, next: SEASONS[(index + 1) % SEASONS.length] }; }
    return seasonOfDay(kstDay(date));
  } catch { return { id: 'summer', index: 1, nth: null, left: null, next: 'autumn' }; }
}
// 기록에 적을 계절(season-book.js). 주소의 ?season= 으로 본 계절은 확인용이라 적지 않는다(null):
// 적으면 확인 주소를 한 번 연 것만으로 그 계절을 맞은 것이 되고, 진짜로 그 계절이 왔을 때 알리지 못한다.
// 자동 시험이 정해 둔 계절(globalThis.__when.season)과 날짜의 계절은 적는다
export function seasonToRecord(search = '', date = new Date()) {
  try { if (new URLSearchParams(search).has('season')) return null; } catch { return null; }
  try { return seasonOverride('') ?? seasonAt(date); } catch { return null; }
}
// 겨울에는 비 대신 눈이 온다(날씨의 값은 그대로 'rain' 이다. 그림과 글만 눈으로 바꾼다)
export const snowing = (season, weather) => season === 'winter' && weather === 'rain';

// 때를 알리는 글에 넣는 말: 맑으면 빈 글, 비가 오면 '비 오는 ', 겨울에 비가 올 토막이면 '눈 오는 '
export const skyWord = (weather, season = null) => (weather === 'rain' ? (season === 'winter' ? '눈 오는 ' : '비 오는 ') : '');

// ---- 계절의 빛깔 (화면이 쓴다. 단위 시험이 여름은 그대로이고 계절마다 다른지를 본다) ----
const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const hexOf = (c) => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
const blend = (a, b, k) => hexOf(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k));
// 종류마다 계절의 물들 빛깔(여럿이면 i 로 고른다)과 섞는 몫. 여름은 없다(바탕색 그대로)
const LOOKS = Object.freeze({
  // 나뭇잎: 봄은 셋에 하나가 꽃나무(연분홍), 가을은 주황·노랑·붉은 단풍, 겨울은 눈 얹힌 가지
  leaf: { spring: [[0xa9d67a, 0.5], [0xf7bccb, 0.93], [0xb8dd86, 0.5]], autumn: [[0xd8752e, 0.88], [0xe2a53a, 0.88], [0xbf4a2c, 0.88]], winter: [[0xe4eef6, 0.86], [0xcddde4, 0.84], [0xf0f5fb, 0.88]] },
  // 풀밭과 숲 바닥: 봄은 새순의 연두, 가을은 누런 풀, 겨울은 눈
  ground: { spring: [[0xa6d880, 0.3]], autumn: [[0xc8b468, 0.5]], winter: [[0xf3f6fb, 0.92]] },
  // 덤불과 울타리 나무
  bush: { spring: [[0x8fc86a, 0.35]], autumn: [[0xb5702f, 0.7], [0xc99a3c, 0.7], [0x9a5a2e, 0.7]], winter: [[0xdfe8e6, 0.72], [0xc4d2ce, 0.7]] },
  // 키 큰 풀, 풀포기, 갈대: 가을은 볏짚 빛, 겨울은 마른 풀
  grass: { spring: [[0x9ed36c, 0.35]], autumn: [[0xc9ad58, 0.65]], winter: [[0xd9d3b4, 0.72]] },
  // 꽃: 가을은 빛이 바래고, 겨울은 눈에 덮인다
  flower: { autumn: [[0xd9a86a, 0.4]], winter: [[0xf4f7f7, 0.8]] },
});
export const SEASON_KINDS = Object.freeze(Object.keys(LOOKS));
// 바탕색(여름의 빛깔)을 그 계절의 빛깔로. 모르는 종류나 계절, 여름이면 바탕색 그대로
export function seasonColor(kind, base, season, i = 0) {
  const list = own(LOOKS, kind) && own(LOOKS[kind], season) ? LOOKS[kind][season] : null;
  if (!list || !Number.isFinite(base)) return base;
  const [to, k] = list[mod(Math.floor(Number.isFinite(i) ? i : 0), list.length)];
  return blend(base, to, k);
}
// 빛깔을 하나씩 다시 칠할 수 없는 것(한 재질에 색이 곱해지는 묶음)에 쓰는 곱할 값 [r, g, b].
// 바탕의 대표색을 계절의 빛깔로 바꾸는 배수이고 1보다 클 수 있다(초록을 주황이나 흰빛으로 올리려면 붉은 쪽을 키워야 한다).
// 재질의 빛깔은 선형 공간에서 곱해지므로 선형 값으로 셈한다. 여름은 [1, 1, 1]
const linear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const TINT_MAX = 12;
export function seasonTint(kind, base, season, i = 0) {
  const to = seasonColor(kind, base, season, i);
  if (to === base) return [1, 1, 1];
  const a = rgb(base).map(linear), b = rgb(to).map(linear);
  return b.map((v, n) => Math.min(TINT_MAX, a[n] > 1e-4 ? v / a[n] : 1));
}
// 색이 여럿 섞인 재질에 겨울에 덮을 눈의 빛깔과 몫 [r, g, b, 몫](선형). 겨울이 아니거나 덮을 것이 없으면 null (season-veil.js)
const VEILS = Object.freeze({ flower: [0xf4f7fb, 0.8], bush: [0xdfe9ec, 0.68] });
export function seasonVeil(kind, season) {
  if (season !== 'winter' || !own(VEILS, kind)) return null;
  const [to, k] = VEILS[kind];
  return [...rgb(to).map(linear), k];
}
// 눈 덮인 땅은 빛을 더 되비춘다: 땅의 빛깔에 곱하는 밝기 [r, g, b]. 해가 노란빛이라 셋을 같은 값(1.22)으로 밝히면 눈이 크림빛이 되고
// 크림색 단추가 땅에 묻힌다(화면의 눈이 (232,229,214)였다). 푸른빛을 더 얹는다(2026-12-27)
export const SNOW_LIGHT = Object.freeze([1.18, 1.26, 1.44]);
// 어두운 테마의 마당 땅에는 계절의 빛깔을 낮춰 넣는다. 그대로 넣으면 겨울의 흰 땅이 테마의 어둑함을 지운다
const DIM_K = Object.freeze({ spring: 0.72, autumn: 0.6, winter: 0.42 });
// 테마가 정한 땅의 빛깔이 어두운가(어두운 테마의 풀밭 0x35604a 는 참, 밝은 테마의 0x8fc46f 는 거짓)
export function dimGround(base) {
  const [r, g, b] = rgb(base).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.13;
}
// 땅 재질에 넣을 선형 빛깔 [r, g, b]: 계절의 빛깔에 겨울이면 SNOW_LIGHT 를 곱한다(1을 조금 넘을 수 있다). 여름은 바탕색 그대로.
// dim: 어두운 테마의 마당 땅이면 참. 밝히지 않고 DIM_K 만큼 낮춘다(숲길처럼 원래 짙은 땅에는 쓰지 않는다)
export function seasonGround(base, season, dim = false) {
  const from = rgb(base).map(linear);
  if (season === 'summer' || !own(DIM_K, season)) return from;
  const to = rgb(seasonColor('ground', base, season)).map(linear);
  if (dim) return to.map((v) => v * DIM_K[season]);
  return season === 'winter' ? to.map((v, n) => v * SNOW_LIGHT[n]) : to;
}
// 땅 위에 그리는 밝은 표시(누른 자리, 씨앗 주머니와 곤충의 고리)의 빛깔. 눈 덮인 땅에서는 밝은 고리가 묻히므로 짙은 빛깔로 바꾼다.
// kind: 'tap'(누른 자리) | 'seed'(씨앗 주머니) | 'bug'(곤충) | 'ready'(농원에서 거둘 것) | 'pick'(농원에서 고른 것). 모르는 종류와 계절은 바탕색 그대로
const MARKS = Object.freeze({ tap: { winter: 0x3a6a8c }, seed: { autumn: 0xfffbea, winter: 0xc9781f }, bug: { winter: 0xd08a1e }, ready: { winter: 0xc9781f }, pick: { winter: 0x3a6a8c } });
export function seasonMark(kind, base, season) {
  return own(MARKS, kind) && own(MARKS[kind], season) ? MARKS[kind][season] : base;
}
// 눈 위에 놓인 깃털(주울 거리)의 빛깔. 크림빛 깃털은 눈 덮인 숲 바닥에서 보이지 않는다
export const FEATHER_ON_SNOW = 0x7f93ad;
// 숲과 숲길에서 가끔 떨어지는 것의 빛깔과 간격(초). 봄은 꽃잎, 여름은 잎, 가을은 낙엽(더 자주). 겨울에는 떨어지는 잎이 없다
const FALLS = Object.freeze({
  spring: Object.freeze({ tones: Object.freeze([0xf7c1cf, 0xfbe3ea, 0xf3a9bd, 0xffffff]), wait: 2.5, spread: 2.5, name: '꽃잎' }),
  summer: Object.freeze({ tones: Object.freeze([0xb8c95a, 0xd9b450, 0x9fbf5a, 0xe0a24a]), wait: 4, spread: 3, name: '잎' }),
  autumn: Object.freeze({ tones: Object.freeze([0xd8752e, 0xe2a53a, 0xbf4a2c, 0xe9c04f]), wait: 1.6, spread: 2, name: '낙엽' }),
  winter: null,
});
export const seasonFall = (season) => (own(FALLS, season) ? FALLS[season] : FALLS.summer);

// ---- 맞은 계절의 기록 (이 브라우저에만 둔다. 집 저장, 공유 링크, Firebase 와 섞지 않는다) ----
// 계절마다 이 마을에서 처음 맞은 날(한국 날짜)을 적는다. 수첩의 발자취 칸이 보이고, 첫해의 회상(21단계)이 쓸 수 있다.
// 모든 변경은 validateSeason → applySeason 을 지난다. 반대 명령은 inverseSeason
export const SEASON_KEY = 'maeul:seasons';
export const SEASON_VERSION = 1;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (day) => typeof day === 'string' && DAY.test(day) && !Number.isNaN(Date.parse(day + 'T00:00:00Z')) && new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day;
export const emptySeasonBook = () => ({ version: SEASON_VERSION, met: {} });
// 저장된 글을 읽는다. { ok: true, state } | { ok: false, newer }. 던지지 않는다.
// 읽지 못한 기록 위에 쓰지 않도록, 화면은 ok 가 아니면 쓰지 않는다(더 새 판의 기록도 그렇다)
export function readSeasonBook(raw) {
  if (raw == null) return { ok: true, state: emptySeasonBook() };
  try {
    const d = JSON.parse(raw);
    if (Number.isSafeInteger(d?.version) && d.version > SEASON_VERSION) return { ok: false, newer: true };
    if (d?.version !== SEASON_VERSION || !d.met || typeof d.met !== 'object' || Array.isArray(d.met)) return { ok: false, newer: false };
    const met = {};
    for (const [id, day] of Object.entries(d.met)) {
      if (!SEASONS.includes(id) || !realDay(day)) return { ok: false, newer: false };
      met[id] = day;
    }
    return { ok: true, state: { version: SEASON_VERSION, met } };
  } catch { return { ok: false, newer: false }; }
}
// 명령: { type: 'meet', season, day } 아직 맞지 않은 계절을 그 날에 맞았다고 적는다.
//       { type: 'forget', season } 맞은 계절의 기록을 지운다(meet 의 반대 명령)
export function validateSeason(state, cmd) {
  if (state?.version !== SEASON_VERSION || !state.met || typeof state.met !== 'object' || Array.isArray(state.met) || !SEASONS.includes(cmd?.season)) return false;
  if (cmd.type === 'meet') return !own(state.met, cmd.season) && realDay(cmd.day);
  return cmd.type === 'forget' && own(state.met, cmd.season);
}
export function inverseSeason(state, cmd) {
  if (!validateSeason(state, cmd)) return null;
  return cmd.type === 'meet' ? { type: 'forget', season: cmd.season } : { type: 'meet', season: cmd.season, day: state.met[cmd.season] };
}
// 새 상태를 돌려준다(받은 것은 고치지 않는다). 맞지 않는 명령이면 null
export function applySeason(state, cmd) {
  if (!validateSeason(state, cmd)) return null;
  const met = { ...state.met };
  if (cmd.type === 'meet') met[cmd.season] = cmd.day; else delete met[cmd.season];
  return { version: SEASON_VERSION, met };
}
export const serializeSeasonBook = (state) => JSON.stringify({ version: SEASON_VERSION, met: Object.fromEntries(SEASONS.filter((id) => own(state.met, id)).map((id) => [id, state.met[id]])) });
// 맞은 계절을 맞은 차례로(같은 날이면 계절의 차례로)
export const metSeasons = (state) => SEASONS.filter((id) => own(state?.met ?? {}, id)).sort((a, b) => (state.met[a] < state.met[b] ? -1 : state.met[a] > state.met[b] ? 1 : 0));
