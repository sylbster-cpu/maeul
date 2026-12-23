// 연못가의 풀과 들꽃 (2026-12-23). 그림만 담당한다: 걷기를 막지 않고, 누를 수 없고, 저장하지 않는다.
// 물가의 모래 띠가 잔디로 넘어가는 자리에 낮은 풀포기를 무리 지어 두어 경계를 풀어 준다.
// 서쪽(마당 쪽)은 다가가 낚시하는 자리라 비워 둔다. 개구리가 앉는 자리도 가리지 않는다.
// T 를 받아 실제 게임과 자동 시험에서 같은 Three.js 기하를 쓴다(nature-art.js 와 같은 방식)
import { seeded } from './nature-art.js';
import { frogSpots } from './village-life-rules.js';

const TAU = Math.PI * 2;
export const SHORE_CLEAR = -0.25;   // 연못 가운데에서 서쪽으로 가로 반지름의 이 몫을 넘으면 풀을 두지 않는다
export const SHORE_NEAR = 0.58;     // 물가에서 이만큼(칸)부터 둔다. 돌과 갈대(0.19~0.47)의 바깥이다
export const SHORE_FAR = 1.45;      // 여기까지
export const SHORE_CLUSTERS = 17;   // 무리의 수
export const FROG_ROOM = 0.6;       // 개구리 자리에서 이만큼은 비운다
export const TUFT_GAP = 0.1;        // 풀포기끼리 이보다 가까이 겹쳐 두지 않는다
// 낚시할 때의 카메라는 24도로 내려다본다(view.js FISHING_ELEVATION). 그 각도에서 풀이 화면에서 가리는 땅의 길이(칸).
// 찌는 물가에서 0.45칸 안쪽부터 떨어진다(fishing-play.js bobberSpot). 카메라가 어느 쪽에서 보든 풀이 그 안을 가리지 않게,
// 물가에 가까운 풀일수록 낮춘다(아래 tuftScaleMax). 물가의 풀이 낮고 뒤로 갈수록 높아지는 것은 보기에도 자연스럽다
export const VIEW_LOW = 24 * Math.PI / 180, BOBBER_EDGE = 0.45, HIDE_MARGIN = 0.1, WATER_DROP = 0.035;
export const TUFT_HEIGHT = 0.36, TUFT_LEAN = 0.17, TUFT_HALF = 0.06;
export const tuftReach = (s) => (TUFT_HEIGHT * s + WATER_DROP) / Math.tan(VIEW_LOW) + (TUFT_LEAN + TUFT_HALF) * s;
// 물가에서 d칸 떨어진 풀이 찌 자리를 가리지 않는 가장 큰 크기
export const tuftScaleMax = (d) => (d + BOBBER_EDGE - HIDE_MARGIN - WATER_DROP / Math.tan(VIEW_LOW)) / (TUFT_HEIGHT / Math.tan(VIEW_LOW) + TUFT_LEAN + TUFT_HALF);
const GROUND = -0.05; // 밑동을 땅(모래 띠 -0.043, 바깥 잔디 -0.07)에 살짝 묻어 떠 보이지 않게 한다
const TUFT_COLORS = [0xffffff, 0xe6f2d2, 0xd3e6b4];           // 풀포기마다 조금씩 다른 밝기(기하의 초록에 곱한다)
const FLOWER_COLORS = [0xfff6e8, 0xffd86b, 0xa994e6];         // 흰 꽃, 노란 꽃, 보랏빛 꽃(핀 순서대로 돌아가며 쓴다)

// 풀포기와 꽃이 놓일 자리. 같은 씨앗이면 늘 같은 자리다(다시 열어도 풀이 옮겨 다니지 않는다)
export function pondShorePlants(pond, { seed = 1223 } = {}) {
  const rng = seeded(seed), frogs = frogSpots(pond), tufts = [], flowers = [];
  const at = (a, out) => ({ x: pond.x + (pond.rx + out) * Math.cos(a), z: pond.z + (pond.rz + out) * Math.sin(a) });
  // 물가에서 얼마나 떨어졌는가(타원의 바깥쪽으로 잰 어림값. 자리의 방향으로 타원 반지름을 빼서 구한다)
  const out = (p) => { const dx = p.x - pond.x, dz = p.z - pond.z, a = Math.atan2(dz / pond.rz, dx / pond.rx); return Math.hypot(dx, dz) - Math.hypot(pond.rx * Math.cos(a), pond.rz * Math.sin(a)); };
  const fits = (p) => { const d = out(p); return (p.x - pond.x) / pond.rx >= SHORE_CLEAR && d >= SHORE_NEAR && d <= SHORE_FAR && frogs.every((f) => Math.hypot(f.x - p.x, f.z - p.z) >= FROG_ROOM); };
  const apart = (p) => tufts.every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= TUFT_GAP);
  const size = (p, s) => Math.min(s, tuftScaleMax(out(p))); // 물가에 가까우면 낮춘다
  // 열린 쪽(동쪽 반원과 남북)에 무리의 가운데를 고르게 두고, 가운데마다 풀포기 서넛에서 일곱을 흩는다
  const span = Math.acos(SHORE_CLEAR) - 0.12; // 가운데가 놓이는 각의 절반 너비
  for (let i = 0; i < SHORE_CLUSTERS; i++) {
    const a = -span + (2 * span) * ((i + 0.5 + (rng() - 0.5) * 0.7) / SHORE_CLUSTERS);
    const c = at(a, SHORE_NEAR + 0.12 + rng() * (SHORE_FAR - SHORE_NEAR - 0.3)), n = 3 + Math.floor(rng() * 5);
    for (let k = 0; k < n; k++) {
      const r = 0.3 * Math.sqrt(rng()), t = rng() * TAU, p = { x: c.x + r * Math.cos(t), z: c.z + r * Math.sin(t) };
      const tuft = { ...p, y: GROUND, s: size(p, 0.75 + rng() * 0.55), a: rng() * TAU, color: TUFT_COLORS[Math.floor(rng() * TUFT_COLORS.length)] };
      if (fits(p) && apart(p)) tufts.push(tuft);
    }
    // 무리 셋에 둘꼴로 가장자리에 꽃 한 송이
    const t = rng() * TAU, f = { x: c.x + 0.34 * Math.cos(t), z: c.z + 0.34 * Math.sin(t) }, bloom = i % 3 !== 2;
    const flower = { ...f, y: GROUND, s: size(f, 0.85 + rng() * 0.4), a: rng() * TAU, color: FLOWER_COLORS[flowers.length % FLOWER_COLORS.length] };
    if (bloom && fits(f)) flowers.push(flower);
  }
  return { tufts, flowers };
}

function geometry(T, pos, idx, colors) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// 풀포기 하나: 바깥으로 누운 잎 여섯. 밑동은 짙고 끝은 밝다. 삼각형 24개
export function grassTuftGeometry(T) {
  const pos = [], idx = [], colors = [], low = new T.Color(0x4f8a3f), high = new T.Color(0xa9d070);
  for (let blade = 0; blade < 6; blade++) {
    const a = blade * 2.399 + 0.4, dx = Math.cos(a), dz = Math.sin(a), h = TUFT_HEIGHT * (0.62 + 0.38 * ((blade * 5) % 6) / 5), lean = TUFT_LEAN - 0.07 + 0.035 * (blade % 3), start = pos.length / 3;
    for (let j = 0; j <= 2; j++) {
      const t = j / 2, w = TUFT_HALF * (1 - 0.78 * t), r = 0.03 + (lean - 0.03) * t * t;
      for (const sign of [-1, 1]) { pos.push(dx * r - dz * w * sign, h * t, dz * r + dx * w * sign); const c = low.clone().lerp(high, t); colors.push(c.r, c.g, c.b); }
      if (j) { const b = start + (j - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  return geometry(T, pos, idx, colors);
}
// 들꽃 하나: 엇갈린 줄기 둘과 위를 보는 꽃잎 넷. 꽃잎은 흰색이라 개체의 색이 그대로 꽃 색이 된다. 삼각형 12개.
// 개체의 색은 줄기와 꽃술에도 곱해져 조금 물든다(줄기는 평소 거리에서 한 화소쯤이라 따로 나누지 않았다)
export const FLOWER_HEIGHT = 0.3;
export function shoreFlowerGeometry(T) {
  const pos = [], idx = [], colors = [], stem = new T.Color(0x5c9247);
  const quad = (pts, c) => { const b = pos.length / 3; for (const p of pts) { pos.push(...p); colors.push(c.r, c.g, c.b); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (const [dx, dz] of [[1, 0], [0, 1]]) quad([[-0.014 * dx, 0, -0.014 * dz], [0.014 * dx, 0, 0.014 * dz], [0.014 * dx, FLOWER_HEIGHT, 0.014 * dz], [-0.014 * dx, FLOWER_HEIGHT, -0.014 * dz]], stem);
  const white = new T.Color(0xffffff), heart = new T.Color(0xf2d27a), y = FLOWER_HEIGHT, r = 0.085;
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4 + 0.5, n = a + TAU / 8, b = pos.length / 3;
    pos.push(0, y + 0.012, 0, Math.cos(a - TAU / 8) * r * 0.55, y + 0.03, Math.sin(a - TAU / 8) * r * 0.55, Math.cos(a) * r, y + 0.045, Math.sin(a) * r, Math.cos(n) * r * 0.55, y + 0.03, Math.sin(n) * r * 0.55);
    colors.push(heart.r, heart.g, heart.b, white.r, white.g, white.b, white.r, white.g, white.b, white.r, white.g, white.b);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return geometry(T, pos, idx, colors);
}
