// 낚시 규칙. 물고기 표, 입질 계획, 누른 때의 판정, 낚시 기록과 그 저장.
// 집의 상태(state.js)와 따로 둔다. 낚시 기록은 집 저장, 공유 링크, Firebase 에 섞지 않는다.
// 기록을 바꾸는 것은 모두 명령을 거친다: validate → apply, 그리고 되돌리는 명령(inverseOf).
// three.js 와 브라우저를 불러오지 않는다. 우연(rng)과 저장소(storage)는 밖에서 넘겨받는다.
import { POND, shoreZ } from './parts.js';

// 낚시할 수 있는 물. 연못(마당 동쪽)과 바다(마당 남쪽 바닷가, 2026-11-22 사용자 결정)
export const WATERS = { pond: { label: '연못' }, sea: { label: '바다' } };
export const WATER_ORDER = Object.keys(WATERS);

// 물고기. water 는 사는 물, weight 는 그 물 안에서 나오는 비율, min·max 는 크기(cm), pattern 은 입질 모양,
// shadow 는 물속 그림자 크기. 드문 물고기는 나오는 비율과 그림자로만 구분하고, 누르는 시간 창은 모두 같다.
// 바다 물고기 셋은 2026-11-22 사용자 결정: 망둥어(작고 흔함), 고등어(중간, 잦게 건드림), 감성돔(크고 드묾)
export const FISH = {
  medaka: { water: 'pond', label: '송사리', min: 3, max: 6, weight: 30, pattern: 'steady', shadow: 0.32, color: 0xa7bcae },
  crucian: { water: 'pond', label: '붕어', min: 12, max: 32, weight: 40, pattern: 'steady', shadow: 0.55, color: 0x9a8a52 },
  carp: { water: 'pond', label: '잉어', min: 35, max: 75, weight: 22, pattern: 'tricky', shadow: 0.9, color: 0xd98a3a },
  catfish: { water: 'pond', label: '메기', min: 40, max: 90, weight: 8, pattern: 'tricky', shadow: 1.1, color: 0x4f4a42 },
  goby: { water: 'sea', label: '망둥어', min: 8, max: 20, weight: 50, pattern: 'steady', shadow: 0.42, color: 0x9c8f6e },
  mackerel: { water: 'sea', label: '고등어', min: 25, max: 45, weight: 38, pattern: 'tricky', shadow: 0.7, color: 0x4f7f95 },
  porgy: { water: 'sea', label: '감성돔', min: 30, max: 60, weight: 12, pattern: 'tricky', shadow: 0.95, color: 0x5d6670 },
};
export const FISH_ORDER = Object.keys(FISH);
// 한 물에 사는 물고기들 (표의 순서대로)
export const fishIn = (water) => FISH_ORDER.filter((id) => FISH[id].water === water);

// 찌가 완전히 잠긴 뒤 누를 수 있는 시간(초). 느린 휴대폰과 사람에게도 넉넉하게 둔다.
// 2026-11-22 사용자 결정(여유 쪽 제안)으로 1.0 에서 1.3 으로 늘렸다
export const BITE_WINDOW = 1.3;
// 진짜로 물기 직전의 잠잠한 시간(초). 이때 물고기 그림자가 흔들림을 멈추고 살짝 물러난다.
// 진짜로 물기 전에만 오므로 속이는 신호가 아니다. 마지막으로 건드린 뒤 찌가 다 떠오른 다음에 시작하게
// 마지막 건드림과 무는 때 사이를 HUSH_GAP 만큼은 띄운다
export const HUSH = 0.4;
export const HUSH_GAP = 0.75;

// 어느 물 위인지('pond', 'sea', 물이 아니면 null). pad 만큼 물을 넓히거나(+) 좁혀(-) 본다.
// 연못은 타원, 바다는 굽이치는 물가선(parts.js shoreZ) 너머다
export function waterAt(x, z, pad = 0) {
  const dx = (x - POND.x) / (POND.rx + pad), dz = (z - POND.z) / (POND.rz + pad);
  if (dx * dx + dz * dz < 1) return 'pond';
  if (z > shoreZ(x) - pad) return 'sea';
  return null;
}
// 물 위인지 (연못이든 바다든)
export const inWater = (x, z, pad = 0) => waterAt(x, z, pad) !== null;

// 오늘 잘 잡히는 물고기는 나오는 비율을 이만큼 곱한다(2026-11-22 사용자 결정: 확률만 조금).
// 붕어 40%→50%, 메기 8%→11.5% 쯤이 된다. 누르는 시간 창과 크기는 그대로다
export const FAVOR = 1.5;

// 시간대와 날씨에 따라 더 자주 낚이는 물고기(2026-12-23, 14단계 "같은 길에서도 시간과 날씨에 따라 다른 생물을 발견한다").
// 값은 나오는 비율에 곱하는 배수다. 적지 않은 때는 1 이라 어느 때든 모든 물고기가 나온다(특정 시간에 접속하지 못해도 기록을 채울 수 있다).
// 시간대 이름은 daylight.js 의 것(새벽 dawn, 낮 day, 저녁 dusk, 밤 night). 게임 안의 규칙이며 실제 생태를 옮긴 것이 아니다.
// 누르는 시간 창, 크기, 드문 정도의 등급(fishTier)은 그대로다. 맑은 밤의 메기는 8%에서 17%쯤, 맑은 새벽의 감성돔은 12%에서 18%쯤이 된다.
// 시간대와 비의 배수는 곱하지 않고 큰 쪽 하나만 쓴다(fishFactor). 오늘 잘 잡히는 물고기의 FAVOR 는 그 위에 늘 곱한다
// (2026-11-22 사용자 결정의 효과가 어느 때에도 남는다). 값은 셋이 겹쳐도 "아주 드묾" 물고기가 25%, "드묾" 물고기가 40%를 넘지 않게 골랐다:
// 낚은 카드의 등급 표시와 어긋나지 않는다(독립 검토 2026-12-23. 단위 시험이 모든 경우를 본다).
// "더 자주"는 여느 때(배수 없는 몫)보다 많다는 뜻이다. 비 오는 밤의 메기처럼, 함께 늘어난 다른 물고기 때문에 맑은 밤보다는 조금 적은 때가 있다.
// 계절이 생긴 뒤(2026-12-24)로는 배수가 붙어도 몫이 여느 때보다 줄 수 있어(비 오는 봄날의 붕어: 큰 물고기들이 비에 더 많이 늘어난다) fishNow 가 실제 몫을 견준다
const has = (object, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(object, key);
export const FISH_TIMES = Object.freeze({
  medaka: Object.freeze({ day: 1.3 }),
  carp: Object.freeze({ dawn: 1.55, dusk: 1.55 }),
  catfish: Object.freeze({ dusk: 1.6, night: 2.3 }),
  mackerel: Object.freeze({ day: 1.3 }),
  porgy: Object.freeze({ dawn: 1.6, dusk: 1.6 }),
});
// 비가 오면 큰 물고기가 조금 더 자주 온다
export const FISH_RAIN = Object.freeze({ carp: 1.5, catfish: 1.5, porgy: 1.5 });
// 계절을 타는 물고기(2026-12-24, 14단계의 마지막 묶음). 계절(한 주, season.js)마다 연못과 바다에서 한 종씩 조금 더 자주 온다.
// 시간대·비의 배수와 곱하지 않고 큰 쪽 하나만 쓴다. 드문 물고기(잉어, 메기, 감성돔)의 값은 그 물고기의 시간대·비 배수보다 크지 않게 골라
// 등급의 한도(아주 드묾 25%, 드묾 40%)가 그대로 지켜진다(단위 시험이 모든 경우를 본다). 어느 계절에도 모든 물고기가 나온다.
// 수첩의 고정 글(fishWhen)에는 적지 않고 "지금은 …" 글에만 나온다
export const FISH_SEASONS = Object.freeze({
  spring: Object.freeze({ crucian: 1.3, mackerel: 1.3 }),
  summer: Object.freeze({ catfish: 1.5, goby: 1.25 }),
  autumn: Object.freeze({ carp: 1.4, mackerel: 1.3 }), // 주민 보름의 가을 말("가을 고등어는 살이 올라요", neighbor-talk.js)과 맞춘다
  winter: Object.freeze({ crucian: 1.3, porgy: 1.5 }),
});
export const fishSeasonFactor = (id, season) => (has(FISH_SEASONS, season) && has(FISH_SEASONS[season], id) ? FISH_SEASONS[season][id] : 1);
export const fishTimeFactor = (id, phase) => (has(FISH_TIMES, id) && has(FISH_TIMES[id], phase) ? FISH_TIMES[id][phase] : 1);
export const fishRainFactor = (id, weather) => (weather === 'rain' && has(FISH_RAIN, id) ? FISH_RAIN[id] : 1);
// 그 물고기에 곱하는 배수: 오늘 잘 잡히는 물고기면 FAVOR, 거기에 시간대와 비, 계절의 배수 가운데 큰 쪽
export const fishFactor = (id, favored = null, when = null) => (id === favored ? FAVOR : 1) * Math.max(fishTimeFactor(id, when?.phase), fishRainFactor(id, when?.weather), fishSeasonFactor(id, when?.season));
// 그 물고기가 더 자주 낚이는 시간대들(차례는 새벽, 낮, 저녁, 밤)
export const fishBestPhases = (id) => (has(FISH_TIMES, id) ? ['dawn', 'day', 'dusk', 'night'].filter((p) => fishTimeFactor(id, p) > 1) : []);
// 그 물에서 그 물고기가 나오는 몫(오늘 잘 잡히는 물고기는 셈하지 않는다). when 이 없으면 배수 없는 여느 때의 몫
export function fishShare(id, water, when = null) {
  const ids = fishIn(water);
  if (!ids.includes(id)) return 0;
  const weightOf = (other) => FISH[other].weight * fishFactor(other, null, when);
  return weightOf(id) / ids.reduce((sum, other) => sum + weightOf(other), 0);
}
// 지금(그 시간대와 날씨, 계절에) 그 물에서 더 자주 낚이는 물고기들: 배수가 붙었고, 실제 몫이 여느 때보다 많은 것.
// 계절이 없을 때는 배수가 붙은 물고기의 몫이 늘 여느 때보다 많아 전과 같다(단위 시험이 본다)
export function fishNow(water, phase, weather = 'clear', season = null) {
  const when = { phase, weather, season };
  return fishIn(water).filter((id) => fishFactor(id, null, when) > 1 && fishShare(id, water, when) > fishShare(id, water) + 1e-9);
}
const PHASE_WORDS = { dawn: '새벽', day: '낮', dusk: '저녁', night: '밤' };
// 수첩에 적는 글. 네 시간대 이름 모두 받침으로 끝나 '과'로 잇는다. 때를 가리지 않으면 빈 글.
// 겨울에는 비 대신 눈이 오므로(season.js) "비나 눈"이라고 적는다
export function fishWhen(id) {
  const best = fishBestPhases(id), rain = has(FISH_RAIN, id);
  if (!best.length) return rain ? '비나 눈이 올 때 더 자주 낚입니다' : '';
  return `${best.map((p) => PHASE_WORDS[p]).join('과 ')}${rain ? ', 그리고 비나 눈이 올 때' : '에'} 더 자주 낚입니다`;
}

// 어떤 물고기가 올지. rng 는 0 이상 1 미만의 수를 돌려주는 함수. favored 는 오늘 잘 잡히는 물고기, water 는 던진 물,
// when 은 지금의 시간대와 날씨, 계절({ phase, weather, season }. 주지 않으면 때를 가리지 않던 전의 몫이다)
export function rollFish(rng, favored = null, water = 'pond', when = null) {
  const ids = fishIn(water);
  const weightOf = (id) => FISH[id].weight * fishFactor(id, favored, when);
  const total = ids.reduce((sum, id) => sum + weightOf(id), 0);
  let r = rng() * total;
  for (const id of ids) { r -= weightOf(id); if (r < 0) return id; }
  return ids[ids.length - 1];
}
// 크기(cm, 소수 한 자리). 작은 쪽이 흔하고 큰 것은 드물다
export function rollSize(fish, rng) {
  const { min, max } = FISH[fish];
  return Math.round((min + (max - min) * Math.pow(rng(), 1.6)) * 10) / 10;
}

// 입질 계획(초, 찌가 물에 닿은 때부터). 물고기가 다가오고(approach), 찌를 몇 번 건드린 뒤(nibbles),
// 찌를 완전히 끌고 들어간다(bite). steady 는 한두 번 느긋하게, tricky 는 여러 번 잦게 건드린다.
// 마지막 건드림과 무는 때 사이는 잠잠한 시간(HUSH)이 들어가도록 HUSH_GAP 이상 띄운다
export function planBite(fish, rng) {
  const tricky = FISH[fish].pattern === 'tricky';
  const approach = 1.2 + rng() * 1.8;
  const count = tricky ? 2 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 2);
  const gap = () => (tricky ? 0.4 + rng() * 0.5 : 0.7 + rng() * 0.5);
  const nibbles = [];
  let t = approach;
  for (let i = 0; i < count; i++) { nibbles.push(t); const g = gap(); t += i === count - 1 ? Math.max(HUSH_GAP, g) : g; }
  return { fish, approach, nibbles, bite: t, window: BITE_WINDOW };
}

// 크기의 무게감(0~1). 송사리 3cm 에서 메기 90cm 까지 로그로 잰다. 드문 정도는 섞지 않는다.
// 손에 떨어질 때의 낮고 묵직한 소리를 여기에 맞춘다(2026-11-23 사용자 결정: 크기는 낮은 소리, 드묾은 높은 종소리)
export function sizeFeel(size) {
  return Math.min(1, Math.max(0, Math.log(Math.max(size, 3) / 3) / Math.log(30)));
}
// 드문 정도의 등급. 같은 물 안에서 나오는 몫으로 정한다. 0 흔함(30% 이상), 1 드묾(15% 이상), 2 아주 드묾.
// 연못: 송사리·붕어 0, 잉어 1, 메기 2. 바다: 망둥어·고등어 0, 감성돔 2. 높은 종소리의 높이를 여기에 맞춘다
export function fishTier(fish) {
  const ids = fishIn(FISH[fish].water);
  const share = FISH[fish].weight / ids.reduce((sum, id) => sum + FISH[id].weight, 0);
  return share >= 0.3 ? 0 : share >= 0.15 ? 1 : 2;
}
// 등급의 이름. 낚은 카드가 색과 함께 글자로도 알린다(색만으로 알리지 않는다, 2026-12-04 정돈 셋째 묶음·GPT 의견).
// 흔한 것은 일부러 아무 표시도 하지 않는다(docs/GAME_PRINCIPLES.md 1-7: 흔한 것이 밋밋해야 드문 것이 산다)
export const TIER_LABELS = Object.freeze(['', '드묾', '아주 드묾']);

// 낚은 물고기의 무게감(0~1). 연출의 크기를 여기에 맞춘다: 크고 드문 물고기일수록 크게.
// 크기는 송사리 3cm 에서 메기 90cm 까지 로그로 재고, 같은 물 안에서의 드문 정도를 조금 더한다. 판정과 기록에는 쓰지 않는다
export function catchWeight(fish, size) {
  const most = Math.max(...fishIn(FISH[fish].water).map((id) => FISH[id].weight));
  const bySize = Math.log(Math.max(size, 3) / 3) / Math.log(30);
  const rarity = 1 - FISH[fish].weight / most;
  return Math.min(1, Math.max(0, bySize * 0.8 + rarity * 0.2));
}

// t 초에 눌렀을 때. 'reeled' 물고기가 오기 전에 거둠, 'early' 건드릴 때 당김, 'caught' 낚음, 'late' 놓침
export function judge(plan, t) {
  if (t < plan.nibbles[0]) return 'reeled';
  if (t < plan.bite) return 'early';
  if (t <= plan.bite + plan.window) return 'caught';
  return 'late';
}

// 한국 날짜 (YYYY-MM-DD). 기기의 시간대와 상관없이 모두에게 같은 날이 되게 한다
export function kstDay(now = Date.now()) {
  return new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

// 정해진 씨앗으로 물고기 순서를 섞는다. 같은 씨앗이면 어느 기기에서나 같은 순서다
function shuffledFish(seed, list) {
  let a = (seed * 2654435761 + 0x9e3779b9) >>> 0;
  const next = () => { // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const order = [...list];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}
// 오늘 잘 잡히는 물고기(day 는 kstDay 의 한국 날짜). 물마다 하나씩 있다. 날짜만으로 정하므로 모두에게 같고 저장하지 않는다.
// 물고기 수만큼의 날을 한 묶음으로, 묶음마다 모든 물고기를 한 번씩 섞어 늘어놓는다(드문 메기의 날도 꼭 온다).
// 같은 물고기가 이틀 잇달아 오지 않게, 묶음의 첫날이 앞 묶음의 끝날과 같으면 둘째 날과 바꾼다.
// 바꾸는 것은 첫째·둘째 날뿐이라 앞 묶음의 끝날은 그 앞 묶음에 따라 달라지지 않는다
// 연못의 씨앗은 바다를 더하기 전과 같아서, 연못의 날짜별 물고기는 바뀌지 않는다
const SEED_SALT = { pond: 0, sea: 0x5eaf00d };
export function todaysFish(day, water = 'pond') {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
  const list = fishIn(water);
  const len = list.length;
  const block = Math.floor(n / len);
  const order = shuffledFish(block + SEED_SALT[water], list);
  if (order[0] === shuffledFish(block - 1 + SEED_SALT[water], list)[len - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order[n - block * len];
}

// ---- 낚시 기록 ----
// state = { version, log: { 물고기: { best: 가장 큰 크기, first: 처음 잡은 날, count: 잡은 수 } } }
// 2판(2026-11-22): 바다 물고기가 생겼다. 1판 화면이 모르는 물고기를 빼고 덮어쓰지 않도록 판을 올렸다
export const FISHING_VERSION = 2;
export function createFishingState() { return { version: FISHING_VERSION, log: {} }; }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const knownFish = (fish) => typeof fish === 'string' && Object.prototype.hasOwnProperty.call(FISH, fish);
const sizeFits = (fish, size) => Number.isFinite(size) && size >= FISH[fish].min && size <= FISH[fish].max;
function entryFits(fish, entry) {
  return !!entry && typeof entry === 'object' && sizeFits(fish, entry.best) &&
    typeof entry.first === 'string' && DAY.test(entry.first) && Number.isInteger(entry.count) && entry.count >= 1;
}

export function validate(state, cmd) {
  switch (cmd?.type) {
    case 'recordCatch':
      if (!knownFish(cmd.fish)) return { ok: false, reason: '모르는 물고기입니다' };
      if (!sizeFits(cmd.fish, cmd.size)) return { ok: false, reason: '물고기 크기가 맞지 않습니다' };
      if (typeof cmd.day !== 'string' || !DAY.test(cmd.day)) return { ok: false, reason: '날짜가 맞지 않습니다' };
      return { ok: true };
    case 'setLogEntry':
      if (!knownFish(cmd.fish)) return { ok: false, reason: '모르는 물고기입니다' };
      if (cmd.entry !== null && !entryFits(cmd.fish, cmd.entry)) return { ok: false, reason: '기록이 맞지 않습니다' };
      return { ok: true };
    default:
      return { ok: false, reason: '모르는 명령입니다' };
  }
}

// 명령을 적용한 새 상태를 돌려준다. 받은 상태는 고치지 않는다
export function apply(state, cmd) {
  const log = { ...state.log };
  if (cmd.type === 'recordCatch') {
    const was = log[cmd.fish];
    log[cmd.fish] = was
      ? { best: Math.max(was.best, cmd.size), first: was.first, count: was.count + 1 }
      : { best: cmd.size, first: cmd.day, count: 1 };
  } else if (cmd.type === 'setLogEntry') {
    if (cmd.entry) log[cmd.fish] = { ...cmd.entry }; else delete log[cmd.fish];
  }
  return { ...state, log };
}

// 명령을 되돌리는 명령. 적용하기 전의 상태로 구한다
export function inverseOf(state, cmd) {
  const was = state.log[cmd.fish];
  return { type: 'setLogEntry', fish: cmd.fish, entry: was ? { ...was } : null };
}

export function createFishingStore(initial = createFishingState()) {
  let state = initial;
  const listeners = new Set();
  return {
    get state() { return state; },
    can: (cmd) => validate(state, cmd),
    // 검증하고 적용한다. 통과하면 되돌리는 명령(inverse)도 돌려준다
    dispatch(cmd) {
      const result = validate(state, cmd);
      if (!result.ok) return result;
      const inverse = inverseOf(state, cmd);
      state = apply(state, cmd);
      for (const fn of listeners) fn(cmd);
      return { ok: true, inverse };
    },
    // 다른 탭이 저장한 기록으로 바꾼다
    replace(next) { state = next; for (const fn of listeners) fn({ type: 'replace' }); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

// ---- 저장 ----
export const FISHING_KEY = 'house-lab-web:fishing';
// 형식을 바꾸면 FISHING_VERSION 을 올리고 여기에 변환을 더한다. MIGRATIONS[1] 은 1판을 2판으로 바꾼다
const MIGRATIONS = {
  1: (data) => ({ ...data, version: 2 }), // 기록의 모양은 같다. 바다 물고기를 받아들이게 될 뿐이다
};

export function serializeFishing(state) {
  return JSON.stringify({ format: 'fishing-log', version: FISHING_VERSION, log: state.log });
}

// 글자를 기록으로 되읽는다. 지금 규칙에 맞지 않는 항목은 명령으로 다시 넣어 보며 걸러 낸다
export function parseFishing(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, reason: '낚시 기록을 읽을 수 없습니다' }; }
  if (!data || data.format !== 'fishing-log' || typeof data.log !== 'object' || data.log === null) {
    return { ok: false, reason: '낚시 기록의 형식이 다릅니다' };
  }
  let version = Number(data.version) || 0;
  if (version > FISHING_VERSION) return { ok: false, newer: true, reason: '더 새로운 판에서 저장한 낚시 기록이라 읽을 수 없습니다' };
  while (version < FISHING_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, reason: `${version}판 낚시 기록을 바꾸는 방법이 없습니다` };
    data = step(data);
    version++;
  }
  const store = createFishingStore();
  let dropped = 0;
  for (const [fish, entry] of Object.entries(data.log)) {
    if (!store.dispatch({ type: 'setLogEntry', fish, entry }).ok) dropped++;
  }
  return { ok: true, state: store.state, dropped };
}

// 더 새로운 판(이 화면보다 나중에 나온 게임)에서 저장한 기록인지. 그런 기록은 읽지도 덮어쓰지도 않는다
function isNewerRecord(text) {
  try { const data = JSON.parse(text); return data?.format === 'fishing-log' && Number(data.version) > FISHING_VERSION; } catch { return false; }
}

// 저장소 하나에 읽고 쓴다. 저장소가 없거나 막혀 있으면 조용히 실패한다.
// 읽지 못한 기록은 지우지 않고 옆(:broken)에 남겨 둔다. 이미 남겨 둔 것이 있으면 덮어쓰지 않는다.
// 더 새로운 판의 기록은 망가진 것이 아니므로 옆에 옮기지 않고, 그 위에 쓰지도 않는다(그대로 남는다)
export function createFishingSaver(storage, key = FISHING_KEY) {
  return {
    available: !!storage,
    load() {
      if (!storage) return null;
      let text = null;
      try { text = storage.getItem(key); } catch { return null; }
      if (text === null) return { ok: true, state: createFishingState(), dropped: 0 };
      const result = parseFishing(text);
      if (!result.ok && !result.newer) {
        try { if (storage.getItem(`${key}:broken`) === null) storage.setItem(`${key}:broken`, text); } catch { /* 남기지 못해도 계속한다 */ }
      }
      return result;
    },
    save(state) {
      if (!storage) return false;
      try {
        const now = storage.getItem(key);
        if (now !== null && isNewerRecord(now)) return false; // 더 새 판의 기록을 1판으로 덮어쓰지 않는다
        storage.setItem(key, serializeFishing(state));
        return true;
      } catch { return false; }
    },
    // 지금 저장소에 더 새 판의 기록이 있는지 (저장하지 못한 까닭을 알리는 데 쓴다)
    newerStored() {
      if (!storage) return false;
      try { const now = storage.getItem(key); return now !== null && isNewerRecord(now); } catch { return false; }
    },
  };
}
