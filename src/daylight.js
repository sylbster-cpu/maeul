// 시간대 색감 (2026-12-04 사용자 결정, 정돈 둘째 묶음): 실제 한국 시각에 따라 새벽·낮·저녁·밤의 빛깔이 된다.
// three.js 를 부르지 않는다. 화면(view.js)은 테마(밝게/어둡게)의 빛 위에 여기서 셈한 배율과 빛깔을 덧입힌다.
// 밤에도 화면이 어두워 안 보이지 않게, 빛깔까지 셈한 밝기(선형 빛의 휘도)를 낮의 60% 넘게 둔다. 밤은 짙게 어둡히지 않고
// 옅은 푸른 빛, 화면 뒤 밤하늘, 창 불빛, 반딧불이로 나타낸다(사용자 결정: "밤에도 어두워 안 보이지 않게 밝기는 둔다").
// 처음에는 세기만 셈해 70%라 여겼는데, 푸른 빛깔이 밝기를 깎아 실제로는 약 35%였다(GPT 사전 검토 2026-12-04). 단위 시험이 휘도로 본다
// 확인용으로 주소에 ?hour=21 처럼 시각(0~24, 소수 가능)을 붙이면 그 시각으로 본다(메뉴에는 없다).

// 시간대마다의 빛
//   sunTint   해(달) 빛깔에 곱하는 색, sunK 해 세기 배율
//   skyTint   하늘빛(반구 빛)의 하늘 쪽 빛깔, skyK 하늘빛 세기 배율
//   skyTop, skyBottom  화면 뒤 하늘 그라데이션의 위·아래 빛깔, skyMix 테마의 하늘과 섞는 정도(0이면 테마 그대로)
//   glow      창 불빛(0~1), fireflies 반딧불이(0~1)
export const PHASES = Object.freeze({
  day: Object.freeze({ sunTint: 0xffffff, sunK: 1, skyTint: 0xffffff, skyK: 1, skyTop: 0xbfe3ee, skyBottom: 0xe6f3dc, skyMix: 0, glow: 0, fireflies: 0 }),
  dawn: Object.freeze({ sunTint: 0xffd2c2, sunK: 0.85, skyTint: 0xffe6e0, skyK: 0.95, skyTop: 0xf2c4c8, skyBottom: 0xfde8d2, skyMix: 0.75, glow: 0.3, fireflies: 0 }),
  // 저녁빛은 옅은 노을색. 더 짙게 하면 풀밭이 흙빛으로 탁해졌다(2026-12-04 화면으로 견줌)
  dusk: Object.freeze({ sunTint: 0xffc59c, sunK: 0.85, skyTint: 0xffe2c8, skyK: 0.95, skyTop: 0xe9a47f, skyBottom: 0xffdcae, skyMix: 0.8, glow: 0.7, fireflies: 0.3 }),
  night: Object.freeze({ sunTint: 0xc6d3ff, sunK: 0.9, skyTint: 0xc2d1f5, skyK: 1.05, skyTop: 0x1b2a4a, skyBottom: 0x3b5175, skyMix: 1, glow: 1, fireflies: 1 }),
});

// 한국 시각(시)에 따른 시간대. 사이는 부드럽게 넘어간다(새벽 5~7시, 저녁 17~19시 반)
export const KEYS = Object.freeze([
  [0, 'night'], [5, 'night'], [6, 'dawn'], [7.5, 'day'], [16.5, 'day'], [17.8, 'dusk'], [19.3, 'night'], [24, 'night'],
].map(Object.freeze));

// 한국 시각을 0~24 의 시로. 날짜 계산은 하지 않는다
export function kstHours(date = new Date()) {
  const t = date.getTime();
  if (!Number.isFinite(t)) throw new TypeError('올바른 날짜가 필요합니다');
  const ms = ((t + 9 * 3600e3) % 86400e3 + 86400e3) % 86400e3;
  return ms / 3600e3;
}

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const hex = ([r, g, b]) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
const mixHex = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };

// 그 시각의 빛. 이름(name)은 가장 가까운 시간대, weights 는 앞뒤 두 시간대의 몫
export function daylight(hours) {
  if (!Number.isFinite(hours)) throw new TypeError('시각이 필요합니다');
  const h = ((hours % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const [h0, a] = KEYS[i], [h1, b] = KEYS[i + 1];
  const k = h1 > h0 ? Math.min(1, Math.max(0, (h - h0) / (h1 - h0))) : 0;
  const s = k * k * (3 - 2 * k); // 부드럽게
  const A = PHASES[a], B = PHASES[b];
  const out = { name: s < 0.5 ? a : b, from: a, to: b, k: s };
  for (const key of Object.keys(A)) {
    out[key] = /Tint|sky(Top|Bottom)/.test(key) ? mixHex(A[key], B[key], s) : A[key] + (B[key] - A[key]) * s;
  }
  return out;
}

// 주소의 ?hour= (확인용). 없거나 잘못되면 자동 시험이 정해 둔 시각(globalThis.__when.hour)을 보고, 그것도 없으면 null.
// 자동 시험(tools/shot.mjs)은 낮 12시와 맑음으로 정해 둔다: 2026-12-23부터 물고기와 곤충의 몫, 새와 반딧불이가 시각과 날씨를 따르므로,
// 정해 두지 않으면 시험을 돌린 시각에 따라 결과가 달라진다
const validHour = (n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 24 ? n : null);
export function hourOverride(search = '') {
  try {
    const v = new URLSearchParams(search).get('hour');
    if (v !== null && v !== '') { const n = validHour(Number(v)); if (n !== null) return n; }
  } catch { /* 주소를 읽지 못하면 아래로 */ }
  try { return validHour(globalThis.__when?.hour); } catch { return null; }
}

// 지금의 시간대 이름(dawn, day, dusk, night). 주소의 ?hour= 를 따르고, 잘못된 값을 받아도 던지지 않고 낮으로 본다.
// 물고기와 곤충이 시간대에 따라 달라지는 데 쓴다(fishing.js FISH_TIMES, village-life-rules.js BUG_TIMES)
export const PHASE_NAMES = Object.freeze(['dawn', 'day', 'dusk', 'night']);
export const PHASE_LABELS = Object.freeze({ dawn: '새벽', day: '낮', dusk: '저녁', night: '밤' });
export function phaseNow(search = '', date = new Date()) {
  try { return daylight(hourOverride(search) ?? kstHours(date)).name; } catch { return 'day'; }
}

export { mixHex };
