// 요리의 손질(2026-12-23, 13단계 "요리·제작의 직접 조작과 연출"). three.js 를 불러오지 않는다.
// 광장 작업대에서 요리를 만들 때, 재료를 쓰기 전에 손으로 한 번 다룬다: 조림과 찜은 냄비를 둥글게 젓고, 구이는 한 번 뒤집는다.
// 기록이 아니다: 아무것도 저장하지 않는다. 재료는 손질을 마친 뒤에 farming.js 의 make 명령으로만 줄어든다.
// 실패가 없다: 늦어도 타지 않고, 서툴러도 같은 요리가 된다. 그만두면 재료는 그대로다(docs/GAME_PRINCIPLES.md 1-9 "출구는 늘 열려 있어야 한다").
const TAU = Math.PI * 2;

// kind: 'stir'(젓기) | 'flip'(뒤집기). 여기에 없는 만들 것(바구니, 화병, 어항)은 손질 없이 바로 만든다
// turns: 저어야 하는 바퀴 수. sear: 한 면이 익는 데 걸리는 초
export const COOK = Object.freeze({
  mackerel_stew: Object.freeze({ kind: 'stir', turns: 3, title: '고등어 조림 끓이기', verb: '젓기',
    guide: '냄비 위에서 손가락을 둥글게 돌려 저어 주세요. 젓기 단추를 눌러도 됩니다.',
    lines: Object.freeze(['순무와 고등어를 냄비에 담았습니다', '보글보글 끓어오릅니다', '양념이 배어듭니다', '고등어 조림이 다 됐습니다']) }),
  crucian_stew: Object.freeze({ kind: 'stir', turns: 3, title: '붕어찜 찌기', verb: '끼얹기',
    guide: '냄비 위에서 손가락을 둥글게 돌려 국물을 끼얹어 주세요. 끼얹기 단추를 눌러도 됩니다.',
    lines: Object.freeze(['순무를 깔고 붕어를 올렸습니다', '김이 오르기 시작합니다', '국물이 자작하게 졸아듭니다', '붕어찜이 다 됐습니다']) }),
  porgy_grill: Object.freeze({ kind: 'flip', sear: 1.6, title: '감성돔 굽기', verb: '뒤집기',
    guide: '한 면이 노릇해지면 생선을 누르거나 뒤집기 단추를 눌러 뒤집어 주세요. 늦어도 타지 않습니다.',
    lines: Object.freeze(['석쇠에 감성돔을 올렸습니다', '한 면이 노릇해졌습니다. 뒤집어 주세요', '뒤집었습니다. 반대쪽을 굽습니다', '감성돔 구이가 다 됐습니다']) }),
});
// Object.hasOwn 은 쓰지 않는다(옛 브라우저에 없다. state.js 와 같다). toString 같은 이름이 요리로 읽히지 않게 제 것만 본다
export const cooked = (item) => typeof item === 'string' && Object.prototype.hasOwnProperty.call(COOK, item);

// 한 번 누르는 것이 젓는 양(바퀴). 손가락을 돌리기 어려운 사람도 여섯 번 누르면 끝난다
export const STIR_TAP = 0.5;
// 냄비 가운데에서는 조금만 움직여도 각도가 크게 바뀐다. 반지름의 이 비율 안쪽은 세지 않는다
const DEAD = 0.18;
// 한 번의 움직임으로 인정하는 가장 큰 각도(라디안). 손가락이 가운데를 가로지르거나 건너뛴 것은 젓는 것이 아니다
const MAX_STEP = 1.1;
const EPS = 1e-6;

export function startCook(item) {
  if (!cooked(item)) return null;
  const spec = COOK[item];
  return spec.kind === 'stir'
    ? { item, kind: 'stir', turned: 0, need: spec.turns, done: false }
    : { item, kind: 'flip', side: 0, heat: 0, done: false };
}

// 얼마나 됐는지(0~1). 구이는 두 면이 반씩이다
export function cookProgress(state) {
  if (!state) return 0;
  if (state.done) return 1;
  if (state.kind === 'stir') return Math.min(1, state.turned / state.need);
  return Math.min(1, (state.side + Math.min(1, state.heat)) / 2);
}

// 지금 보일 글의 번호(COOK[item].lines 의 자리)
export function cookStage(state) {
  if (state.done) return 3;
  // 꼭 두 바퀴를 돌렸을 때 소수 오차로 앞 글에 머물지 않게 조금 너그럽게 본다
  if (state.kind === 'stir') { const p = cookProgress(state) + EPS; return p >= 2 / 3 ? 2 : p >= 1 / 3 ? 1 : 0; }
  if (state.side === 0) return state.heat >= 1 ? 1 : 0;
  return 2;
}
export const cookLine = (state) => COOK[state.item].lines[cookStage(state)];

const turnedTo = (state, turned) => { const done = turned >= state.need - EPS; return { ...state, turned: done ? state.need : turned, done }; };

// 손가락이 from 에서 to 로 움직였다. 둘 다 냄비 가운데를 0,0 으로, 반지름을 1 로 본 자리다.
// 어느 쪽으로 돌려도, 오가며 저어도 센다
export function stirMove(state, from, to) {
  if (!state || state.kind !== 'stir' || state.done) return state;
  const ok = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.hypot(p.x, p.y) >= DEAD;
  if (!ok(from) || !ok(to)) return state;
  let d = Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x);
  if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  const step = Math.abs(d);
  if (step === 0 || step > MAX_STEP) return state;
  return turnedTo(state, state.turned + step / TAU);
}
export function stirTap(state) {
  if (!state || state.kind !== 'stir' || state.done) return state;
  return turnedTo(state, state.turned + STIR_TAP);
}

// 시간이 흘렀다(초). 굽는 면이 익는다. 다 익은 뒤에는 더 변하지 않는다(타지 않는다).
// 둘째 면이 다 익으면 끝난다
export function grillTick(state, dt) {
  if (!state || state.kind !== 'flip' || state.done || !(dt > 0)) return state;
  const heat = Math.min(1, state.heat + dt / COOK[state.item].sear);
  if (heat === state.heat) return state;
  return { ...state, heat, done: state.side === 1 && heat >= 1 };
}
// 뒤집는다. 아직 덜 익었으면 뒤집지 않고 까닭을 돌려준다(재촉하지도, 벌을 주지도 않는다)
export function grillFlip(state) {
  if (!state || state.kind !== 'flip' || state.done) return { ok: false, state, reason: '' };
  if (state.side !== 0) return { ok: false, state, reason: '이미 뒤집었습니다. 조금만 기다려 주세요' };
  if (state.heat < 1) return { ok: false, state, reason: '아직 덜 익었습니다. 조금만 더 기다려 주세요' };
  return { ok: true, state: { ...state, side: 1, heat: 0 } };
}
// 뒤집을 때가 됐는지(단추와 생선을 돋보이게 할 때 쓴다)
export const canFlip = (state) => !!state && state.kind === 'flip' && !state.done && state.side === 0 && state.heat >= 1;
