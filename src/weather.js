// 날씨 (2026-12-23, 14단계 "같은 길에서도 시간과 날씨에 따라 다른 생물을 발견한다"). three.js 를 부르지 않는다.
// 한국 시각을 두 시간씩 끊어 그 토막마다 맑음이나 비로 정한다. 시각만으로 정하므로 모두에게 같고 저장하지 않는다.
// 비가 와도 못 하는 일은 없다. 비는 물고기와 곤충의 몫을 조금 바꾸고(fishing.js FISH_RAIN, village-life-rules.js BUG_RAIN) 화면에 빗줄기와 길의 물웅덩이(아래 wetAt)로 보일 뿐이다.
// 확인용으로 주소에 ?weather=rain 이나 ?weather=clear 를 붙이면 그 날씨로 본다(메뉴에는 없다).
export const WEATHER_BLOCK_HOURS = 2;
// 비 오는 토막의 몫. 다섯 토막에 하나쯤(하루 열두 토막 가운데 두세 토막)
export const RAIN_SHARE = 0.22;
export const WEATHERS = Object.freeze(['clear', 'rain']);
export const WEATHER_LABELS = Object.freeze({ clear: '맑음', rain: '비' });

// 정수 하나를 0 이상 1 미만의 수로 고르게 섞는다
function mix(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
// 그 시각이 든 토막의 번호(한국 시각 기준)
export function weatherBlock(date = new Date()) {
  const t = date.getTime();
  if (!Number.isFinite(t)) throw new TypeError('올바른 날짜가 필요합니다');
  return Math.floor((t + 9 * 3600e3) / (WEATHER_BLOCK_HOURS * 3600e3));
}
// 하루(한국 날짜)의 토막 수
export const BLOCKS_PER_DAY = 24 / WEATHER_BLOCK_HOURS;
const rolledRain = (block) => mix(block) < RAIN_SHARE;
// 토막의 날씨. 주사위로 비가 한 번도 나오지 않은 날에는 그날의 한 토막에 비를 넣는다(날마다 적어도 한 번은 비가 온다.
// 주사위만으로는 80시간 넘게 비가 없는 때가 있었다. 독립 검토 2026-12-23)
export function weatherOfBlock(block) {
  if (rolledRain(block)) return 'rain';
  const day = Math.floor(block / BLOCKS_PER_DAY), first = day * BLOCKS_PER_DAY;
  for (let i = 0; i < BLOCKS_PER_DAY; i++) if (rolledRain(first + i)) return 'clear';
  return block - first === Math.floor(mix(day ^ 0x51ed270b) * BLOCKS_PER_DAY) ? 'rain' : 'clear';
}
export const weatherAt = (date = new Date()) => weatherOfBlock(weatherBlock(date));

// 주소의 ?weather= (확인용). 없거나 모르는 값이면 자동 시험이 정해 둔 날씨(globalThis.__when.weather, daylight.js 의 hourOverride 와 같다)를 보고, 그것도 없으면 null
export function weatherOverride(search = '') {
  try {
    const v = new URLSearchParams(search).get('weather');
    if (WEATHERS.includes(v)) return v;
  } catch { /* 주소를 읽지 못하면 아래로 */ }
  try { const w = globalThis.__when?.weather; return WEATHERS.includes(w) ? w : null; } catch { return null; }
}
// 지금의 날씨. 잘못된 날짜를 받아도 던지지 않고 맑음으로 본다
export function weatherNow(search = '', date = new Date()) {
  try { return weatherOverride(search) ?? weatherAt(date); } catch { return 'clear'; }
}

// ---- 비 올 때의 빛 (화면 view.js 가 쓴다. 단위 시험이 밝기의 하한을 본다) ----
const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const hexOf = (c) => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
const blend = (a, b, k) => hexOf(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k));
// 그 빛(daylight 의 결과)에서 낮이 차지하는 몫(0~1). 새벽·저녁으로 넘어가는 사이에는 부드럽게 줄어든다
export const dayShare = (light) => (light?.from === 'day' ? 1 - light.k : 0) + (light?.to === 'day' ? light.k : 0);
export const RAIN_DIM = 0.14;        // 한낮의 비가 해를 줄이는 몫
export const RAIN_TINT = 0xaab6c2;   // 하늘빛에 섞는 잿빛
// 비 올 때의 해 세기 배율과 하늘빛(반구 빛)의 빛깔. 낮의 몫만큼만 흐려진다: 새벽·저녁·밤의 밝기는 그대로다
// (daylight.js 가 그때의 밝기를 낮의 60%에 겨우 걸치게 맞춰 두어, 더 줄이면 "밤에도 어두워 안 보이지 않게"를 깬다. 독립 검토 2026-12-23)
export function rainLight(light, weather) {
  const k = weather === 'rain' ? dayShare(light) : 0;
  return { sunK: 1 - RAIN_DIM * k, skyTint: k > 0 ? blend(light.skyTint, RAIN_TINT, 0.3 * k) : light.skyTint };
}
// 화면 뒤 하늘의 빛깔. 비가 오면 그 빛깔의 밝기는 거의 그대로 두고 잿빛으로 물을 뺀다
// (밝은 잿빛을 섞으면 밤하늘과 어두운 테마의 하늘이 오히려 밝아진다. 독립 검토 2026-12-23)
export function rainSky(hex, weather) {
  if (weather !== 'rain') return hex;
  const [r, g, b] = rgb(hex), grey = (0.2126 * r + 0.7152 * g + 0.0722 * b) * 0.94;
  return blend(hex, hexOf([grey, grey, grey]), 0.55);
}

// ---- 젖은 땅 (2026-12-23, 14단계. 화면은 puddles.js 의 물웅덩이) ----
// 비가 오는 동안에는 땅이 젖어 있고(1), 비가 그친 다음 토막에서는 DRY_MINUTES 분에 걸쳐 마른다(0). 시각만으로 정하므로 모두에게 같고 저장하지 않는다.
// 비 갠 뒤에도 한동안 웅덩이가 남아, 맑음·비에 더해 "비 갠 뒤"의 풍경이 생긴다. 못 하는 일은 없다
export const DRY_MINUTES = 40;
export function wetAt(date = new Date()) {
  const block = weatherBlock(date);
  if (weatherOfBlock(block) === 'rain') return 1;
  if (weatherOfBlock(block - 1) !== 'rain') return 0;
  const into = (date.getTime() + 9 * 3600e3) / 60000 - block * WEATHER_BLOCK_HOURS * 60; // 이 토막에 들어선 지 몇 분
  return Math.max(0, Math.min(1, 1 - into / DRY_MINUTES));
}
// 주소의 ?wet= (확인용, 0~1. 메뉴에는 없다). 비 갠 뒤의 모습을 보려면 ?weather=clear&wet=0.6 처럼 연다. 없거나 수가 아니면 null
export function wetOverride(search = '') {
  try {
    const v = new URLSearchParams(search).get('wet');
    if (v === null || v.trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : null;
  } catch { return null; }
}
// 지금 땅이 젖은 정도. ?wet= 이 먼저이고, 확인용 날씨(?weather= 나 자동 시험이 정해 둔 날씨)가 있으면 비는 1, 맑음은 0 이다. 잘못된 날짜를 받아도 던지지 않는다
export function wetNow(search = '', date = new Date()) {
  try {
    const wet = wetOverride(search); if (wet !== null) return wet;
    const fixed = weatherOverride(search); return fixed ? (fixed === 'rain' ? 1 : 0) : wetAt(date);
  } catch { return 0; }
}
