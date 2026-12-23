// 숲의 하루 발견물. 한국 날짜만 사용하며 저장이나 접속 보상을 만들지 않는다.
// Three.js와 무관한 규칙: 브라우저와 기기에 관계없이 같은 날 같은 발견이다.
import { TREES, TREE_RADIUS, FOREST, TRAIL, SHELTER_HOUSE, OUTDOOR } from './parts.js';
export const FOREST_DISCOVERIES = Object.freeze([
  { id: 'pinecone', name: '솔방울', description: '바람에 떨어진 솔방울이 숲길에 놓여 있습니다.' },
  { id: 'mushroom', name: '작은 버섯', description: '나무 그늘에서 작은 버섯을 발견했습니다.' },
  { id: 'feather', name: '새 깃털', description: '새가 지나간 자리에 깃털 하나가 남았습니다.' },
]);

export function koreaDay(date = new Date()) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw new TypeError('올바른 날짜가 필요합니다');
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

// 3일 단위 순환. 발견은 수집하거나 소비하지 않고, 바라보고 확인하는 경험이다.
export function discoveryForDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new TypeError('YYYY-MM-DD 날짜가 필요합니다');
  const index = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000);
  if (!Number.isFinite(index)) throw new TypeError('올바른 날짜가 필요합니다');
  return FOREST_DISCOVERIES[((index % FOREST_DISCOVERIES.length) + FOREST_DISCOVERIES.length) % FOREST_DISCOVERIES.length];
}
// 매일 다른 위치. 길의 중앙에서 벗어나 캐릭터가 발견물 위에 서지 않도록 한다.
export const FOREST_SITES = Object.freeze([
  Object.freeze({ x: -9.1, z: -5.0 }),
  Object.freeze({ x: -8.0, z: -10.0 }),
  Object.freeze({ x: -5.6, z: -8.1 }),
]);
export function discoverySiteForDay(day) {
  const item = discoveryForDay(day);
  return FOREST_SITES[FOREST_DISCOVERIES.findIndex(entry => entry.id === item.id)];
}
export function todaysDiscoverySite(now = new Date()) {
  return discoverySiteForDay(koreaDay(now));
}
export function todaysDiscovery(now = new Date()) {
  return discoveryForDay(koreaDay(now));
}

// 카메라 쪽에 서면 발견물이 몸 뒤로 가린다. 카메라 반대쪽 관찰 지점을 계산한다.
// view.basis().forward는 카메라에서 멀어지는 세계 방향이다.
export function forestViewingPoint(site, forward, distance = 1.15) {
  if (![site?.x, site?.z, forward?.x, forward?.z, distance].every(Number.isFinite) || distance <= 0) {
    throw new TypeError('올바른 발견 위치와 카메라 방향이 필요합니다');
  }
  const length = Math.hypot(forward.x, forward.z);
  if (length < 1e-6) throw new TypeError('카메라 방향이 필요합니다');
  return { x: site.x + forward.x / length * distance, z: site.z + forward.z / length * distance };
}

// ---- 숲 연출에 쓰는 규칙 (2026-11-24 사용자 결정: 숲 연출 네 가지, 코드는 Claude) ----
// 저장하지 않는다. 화면이 같은 답을 내도록 계산만 한다. three.js 를 부르지 않는다.
// 숲으로 이어지는 길 [가운데 x, 가운데 z, 너비, 깊이]. 화면(forest-view.js)과 바닥 꾸밈이 함께 쓴다
export const FOREST_PATHS = Object.freeze([[-1, -3, 8, 1.5], [-5.5, -3, 4, 1.5], [-8, -3.7, 2.2, 2.4], [-8, -9, 1.5, 7], [-3, -12, 11, 1.5]]);
// 주울 거리가 놓일 수 있는 자리 12곳 (4단계 채집, gathering.js). 날마다 이 가운데 6곳에 놓인다.
// 줄기에서 1.5칸, 오늘의 발견 자리에서 1.5칸, 서로 1.8칸 넘게 떨어져 있다. 길 위도 있고 나무 사이도 있다
export const GATHER_SPOTS = Object.freeze([
  [-12.3, -5.8], [-9.6, -7.4], [-6.4, -4.6], [-4.2, -5.6], [-6.2, -12.9], [-9.6, -9.9],
  [-12.6, -12.5], [-3.4, -9.6], [-2.9, -13.6], [-12.6, -3.2], [-7.1, -7.8], [-4.6, -11.9],
].map(([x, z]) => Object.freeze({ x, z })));
// 마당에서 숲길로 들어서는 곳 (입구 표지 곁)
export const FOREST_MOUTH = Object.freeze({ x: -1.5, z: -3 });

// 씨앗이 같으면 같은 수열 (docs/GAME_PRINCIPLES.md 1-11). mulberry32
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FOREST_SEED = 20261124;
export const inForest = (p) => p.x >= FOREST.x0 && p.x <= FOREST.x1 && p.z >= FOREST.z0 && p.z <= FOREST.z1;
const onPath = (x, z, pad) => FOREST_PATHS.some(([px, pz, w, d]) => Math.abs(x - px) < w / 2 + pad && Math.abs(z - pz) < d / 2 + pad);

// 숲 바닥에 흩뿌릴 돌·풀·꽃의 자리. 모두에게 같다(씨앗 고정).
// 발견물과 닮은 것(버섯, 솔방울, 깃털)은 흩뿌리지 않는다. 진짜 발견을 가짜와 헷갈리지 않게 한다(1-8).
// 길 위(쉼터로 가는 숲길 포함), 나무줄기 곁, 발견 자리 곁은 비운다. 걷기를 막지 않는 장식이다
export function forestFloorLayout(seed = FOREST_SEED, { stones = 16, tufts = 30, flowers = 14 } = {}) {
  const rand = seededRandom(seed);
  const cx = (FOREST.x0 + FOREST.x1) / 2, cz = (FOREST.z0 + FOREST.z1) / 2;
  const hx = (FOREST.x1 - FOREST.x0) / 2 - 0.4, hz = (FOREST.z1 - FOREST.z0) / 2 - 0.4;
  const taken = [];
  const free = (x, z, gap) =>
    ((x - cx) / hx) ** 4 + ((z - cz) / hz) ** 4 <= 1 && // 네모 모서리를 깎은 둥근 모양 안
    !onPath(x, z, 0.25) &&
    !TREES.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < TREE_RADIUS + 0.35) &&
    !FOREST_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < 1.3) &&
    !GATHER_SPOTS.some((s) => Math.hypot(x - s.x, z - s.z) < 0.8) && // 주울 거리와 헷갈리지 않게
    trailNearest(x, z).d > TRAIL.half + 0.3 && // 쉼터로 가는 숲길 위
    !taken.some((p) => Math.hypot(x - p.x, z - p.z) < gap);
  function scatter(n, gap) {
    const out = [];
    for (let tries = 0; out.length < n && tries < n * 40; tries++) {
      const x = cx + (rand() * 2 - 1) * hx, z = cz + (rand() * 2 - 1) * hz;
      if (!free(x, z, gap)) continue;
      const p = { x: +x.toFixed(2), z: +z.toFixed(2), size: +(0.7 + rand() * 0.6).toFixed(2), turn: +(rand() * Math.PI * 2).toFixed(2), tone: Math.floor(rand() * 3) };
      out.push(p); taken.push(p);
    }
    return out;
  }
  return { stones: scatter(stones, 0.7), tufts: scatter(tufts, 0.45), flowers: scatter(flowers, 0.4) };
}

// 선분 (a→b) 이 네모 r = {x0, z0, w, d} 를 지나는가
function crosses(a, b, r) {
  for (let i = 0; i <= 20; i++) {
    const k = i / 20, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
    if (x > r.x0 && x < r.x0 + r.w && z > r.z0 && z < r.z0 + r.d) return true;
  }
  return false;
}

// 숲 쪽으로 이끄는 단서가 일어날 자리와 흘러갈 방향 (1-10, 움직이는 것으로 길 안내).
// 숲 밖이면 숲길 어귀로, 숲 안이면 오늘의 발견 자리로 향한다. 거의 닿았으면 null.
// block (집 네모)을 가로지르면 집 모서리를 돌아가는 쪽을 가리킨다. 잎이 집 벽 속으로 흘러가지 않게 한다
export function forestCue(pos, site, block = null) {
  if (![pos?.x, pos?.z, site?.x, site?.z].every(Number.isFinite)) throw new TypeError('올바른 자리가 필요합니다');
  const inside = inForest(pos);
  let goal = inside ? site : FOREST_MOUTH;
  if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 1.8) return null;
  if (block && !inside) {
    const r = { x0: block.x0 - 1, z0: block.z0 - 1, w: block.w + 2, d: block.d + 2 };
    if (crosses(pos, goal, r)) {
      const corners = [[r.x0, r.z0], [r.x0 + r.w, r.z0], [r.x0, r.z0 + r.d], [r.x0 + r.w, r.z0 + r.d]].map(([x, z]) => ({ x, z }));
      const inner = { x0: block.x0 - 0.2, z0: block.z0 - 0.2, w: block.w + 0.4, d: block.d + 0.4 };
      const ok = corners.filter((c) => !crosses(pos, c, inner) && !crosses(c, goal, inner));
      if (ok.length) {
        const len = (c) => Math.hypot(c.x - pos.x, c.z - pos.z) + Math.hypot(goal.x - c.x, goal.z - c.z);
        goal = ok.reduce((best, c) => (len(c) < len(best) ? c : best));
      }
    }
  }
  const dx = goal.x - pos.x, dz = goal.z - pos.z, d = Math.hypot(dx, dz);
  if (d < 0.5) return null;
  const ux = dx / d, uz = dz / d, ahead = Math.min(2.2, d * 0.5);
  return { x: pos.x + ux * ahead, z: pos.z + uz * ahead, dir: { x: ux, z: uz }, inside };
}

// ---- 쉼터로 가는 숲길 (2026-12-01 사용자 결정, parts.js TRAIL·SHELTER_HOUSE) ----
// 저장하지 않는다. 화면·걷기·카메라가 같은 답을 내도록 계산만 한다. three.js 를 부르지 않는다.
function catmull(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  return [f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])];
}
// 중심선의 촘촘한 점들(0.4칸쯤마다). 점마다 s 는 시작(숲 공터)에서 길을 따라 잰 거리다
export const TRAIL_LINE = (() => {
  const P = TRAIL.points, raw = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.4));
    for (let k = 0; k < n; k++) raw.push(catmull(a, b, c, d, k / n));
  }
  raw.push(P[P.length - 1]);
  let s = 0;
  return Object.freeze(raw.map(([x, z], i) => {
    if (i) s += Math.hypot(x - raw[i - 1][0], z - raw[i - 1][1]);
    return Object.freeze({ x, z, s });
  }));
})();
export const TRAIL_LENGTH = TRAIL_LINE[TRAIL_LINE.length - 1].s;
// 중심선에서 가장 가까운 점. d 는 거리, (tx, tz) 는 그 자리에서 길이 나아가는 방향(쉼터 집 쪽)
export function trailNearest(x, z) {
  let best = null;
  for (let i = 0; i < TRAIL_LINE.length - 1; i++) {
    const a = TRAIL_LINE[i], b = TRAIL_LINE[i + 1];
    const vx = b.x - a.x, vz = b.z - a.z, len2 = vx * vx + vz * vz;
    const k = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / len2));
    const px = a.x + vx * k, pz = a.z + vz * k, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) {
      const len = Math.sqrt(len2);
      best = { s: a.s + (b.s - a.s) * k, d, x: px, z: pz, tx: vx / len, tz: vz / len };
    }
  }
  return best;
}
// 중심선 위 s 자리의 점과 나아가는 방향. 끝을 넘으면 끝의 방향으로 곧게 늘인다
export function trailPoint(s) {
  const L = TRAIL_LINE;
  let i = 0;
  if (s >= L[L.length - 1].s) i = L.length - 2;
  else if (s > 0) while (i < L.length - 2 && L[i + 1].s < s) i++;
  const a = L[i], b = L[i + 1], len = b.s - a.s;
  const tx = (b.x - a.x) / len, tz = (b.z - a.z) / len, k = s - a.s;
  return { x: a.x + tx * k, z: a.z + tz * k, tx, tz };
}
// 숲길 띠 안인가. r 은 몸 반지름(가운데가 그만큼 더 안쪽이어야 한다)
export const onTrail = (x, z, r = 0) => trailNearest(x, z).d <= TRAIL.walk - r;
// 쉼터 집 벽 안인가 (r 만큼 넓혀서)
export function inShelterHouse(x, z, r = 0) {
  const h = SHELTER_HOUSE;
  return Math.abs(x - h.x) < h.w / 2 + r && Math.abs(z - h.z) < h.d / 2 + r;
}
// 뒤따르는 카메라로 바뀌는 곳: 중심선이 걷는 범위(OUTDOOR)의 서쪽 끝을 지나는 s
export const TRAIL_CHASE_S = (() => {
  for (let i = 1; i < TRAIL_LINE.length; i++) {
    const a = TRAIL_LINE[i - 1], b = TRAIL_LINE[i];
    if (a.x > OUTDOOR.x0 && b.x <= OUTDOOR.x0) return a.s + (b.s - a.s) * (a.x - OUTDOOR.x0) / (a.x - b.x);
  }
  return 0;
})();
// 걷는 범위 밖에서 숲길이 차지하는 칸의 서쪽 끝(길찾기 범위에 쓴다)
export const TRAIL_WEST = Math.floor(Math.min(...TRAIL_LINE.map((p) => p.x), SHELTER_HOUSE.x - SHELTER_HOUSE.w / 2) - TRAIL.walk - 1);

// 숲길 양옆과 쉼터 집 둘레의 빽빽한 나무 (씨앗 고정, 모두에게 같다). 걷는 범위 밖에만 서고,
// 걸을 수 있는 띠와 집에서 떨어져 있어 걷기를 막지 않는다(띠 밖은 어차피 걷지 못한다)
export function trailTrees(seed = FOREST_SEED + 12) {
  const rand = seededRandom(seed);
  const out = [];
  const free = (x, z) => x < OUTDOOR.x0 - 0.6 && trailNearest(x, z).d > TRAIL.walk + 0.8 &&
    !inShelterHouse(x, z, 1.4) && !out.some((t) => Math.hypot(t.x - x, t.z - z) < 1.15);
  for (let s = TRAIL_CHASE_S - 2; s < TRAIL_LENGTH + 9; s += 0.9 + rand() * 0.5) {
    const p = trailPoint(s);
    const rows = s > TRAIL_LENGTH + 5.6 ? [0, 1, 2, 3, 4] : [1, 2, 3, 4]; // 집 뒤에는 길 가운데 줄에도 선다
    for (const side of [-1, 1]) for (const row of rows) {
      const off = row === 0 ? rand() * 0.8 : TRAIL.walk + 1.5 + (row - 1) * 1.45 + rand() * 0.8;
      const along = (rand() - 0.5) * 0.8;
      const x = p.x - p.tz * side * off + p.tx * along, z = p.z + p.tx * side * off + p.tz * along;
      const size = 0.8 + rand() * 0.55, tone = Math.floor(rand() * 3), turn = rand() * Math.PI * 2;
      if (!free(x, z)) continue;
      out.push({ x: +x.toFixed(2), z: +z.toFixed(2), size: +size.toFixed(2), tone, turn: +turn.toFixed(2) });
    }
  }
  return out;
}

// 쉼터로 가는 숲길의 주울 거리 자리 10곳 (2026-12-01 사용자 요청: "주울 수 있는 아이템이 공동 쉼터 들어가는 길에도").
// 길을 130칸으로 늘였을 때 14곳으로 했다가, 55칸으로 줄이며 10곳으로 되돌렸다(2026-12-02). 47칸으로 줄일 때도 10곳으로 두었다(약 3칸 간격)
// 길 가장자리(걷는 띠 안, 중심선에서 0.75~1.05칸)에 번갈아 놓여, 걷다가 몇 걸음 비켜 줍는다. 시간대마다 이 가운데 몇 곳에 놓인다(gathering.js)
export const TRAIL_GATHER_SPOTS = (() => {
  const rand = seededRandom(FOREST_SEED + 53);
  const n = 10, s0 = TRAIL_CHASE_S + 4, s1 = TRAIL_LENGTH - 6;
  return Object.freeze(Array.from({ length: n }, (_, i) => {
    const p = trailPoint(s0 + (s1 - s0) * (i + 0.2 + rand() * 0.6) / n);
    const side = i % 2 ? 1 : -1, off = 0.75 + rand() * 0.3;
    return Object.freeze({ x: +(p.x - p.tz * side * off).toFixed(2), z: +(p.z + p.tx * side * off).toFixed(2) });
  }));
})();

// 숲길 가장자리의 동물 자리 (2026-12-23, 14단계. 화면은 trail-critters.js, 규칙은 village-life-rules.js).
// 흙길 바로 옆의 풀 가장자리(걷는 띠 안)에 있다. 길가 덤불(중심선에서 1.85칸부터, trail-view.js)보다 안쪽이라 뒤따르는 카메라에서 덤불에 가리지 않는다
// (덤불 띠에 두었을 때는 귀만 보였다. 화면으로 확인). 걷기를 막지 않는다.
// (ox, oz) 는 길 바깥쪽(숲 속)을 보는 단위 방향이다. 씨앗이 고정된 나무(trailTrees)에서 셈하므로 모두에게 같다.
// 토끼 자리 세 곳: 토끼가 바깥쪽으로 TRAIL_RABBIT_RUN 칸을 뛰어 덤불 띠를 지나 나무 사이로 달아나므로 그 길에 나무 줄기가 없는 곳만 고른다. 길을 따라 8칸 넘게 떨어져 있다.
// 달팽이 자리 두 곳: 토끼 자리와 주울 거리에서 떨어져 있다.
// 둘 다 뒤따르는 카메라 구간(TRAIL_CHASE_S 뒤)에 있다. 내려다보는 카메라에서는 작아서 보이지 않는다.
// 처음 쓸 때 한 번 셈한다(숲길 나무를 훑으므로 10ms쯤 든다. forest.js 를 불러오기만 하는 쉼터 화면과 규칙 코드가 그 값을 치르지 않게 한다)
export const TRAIL_RABBIT_OFF = 1.2, TRAIL_RABBIT_RUN = 2.6, TRAIL_SNAIL_OFF = 1.35;
const TRAIL_RABBIT_CLEAR = 0.7; // 달아나는 길과 나무 줄기 가운데 사이의 거리(칸). 굵은 줄기의 밑동 반지름이 0.53칸이다
function trailSideSpots({ off, from, to, gap, count, fits }) {
  const out = [];
  for (let s = from; s < to && out.length < count; s += 0.5) {
    if (out.length && s - out[out.length - 1].s < gap) continue;
    const p = trailPoint(s), side = out.length % 2 ? 1 : -1; // 될 수 있으면 길의 양쪽에 번갈아 놓는다
    for (const k of [side, -side]) {
      const ox = -p.tz * k, oz = p.tx * k, x = p.x + ox * off, z = p.z + oz * off;
      // 굽은 길에서 길의 다른 곳과 가까워지지 않는다
      if (trailNearest(x, z).d < off - 0.1 || !fits(x, z, ox, oz)) continue;
      out.push(Object.freeze({ x: +x.toFixed(2), z: +z.toFixed(2), s: +s.toFixed(1), ox: +ox.toFixed(4), oz: +oz.toFixed(4) }));
      break;
    }
  }
  return Object.freeze(out);
}
const once = (make) => { let value = null; return () => (value ||= make()); };
const trailTreeList = once(() => trailTrees());
const trailTreeFree = (x, z, r) => !trailTreeList().some((t) => Math.hypot(t.x - x, t.z - z) < r);
const trailGatherFree = (x, z, r) => !TRAIL_GATHER_SPOTS.some((g) => Math.hypot(g.x - x, g.z - z) < r);
export const trailRabbitSpots = once(() => trailSideSpots({ off: TRAIL_RABBIT_OFF, from: TRAIL_CHASE_S + 6, to: TRAIL_LENGTH - 9, gap: 8, count: 3, fits(x, z, ox, oz) {
  if (!trailGatherFree(x, z, 1.5)) return false;
  // 달아나는 길을 0.1칸마다 끝까지 본다(소수 걸음으로 세면 끝이 빠진다. 독립 검토 2026-12-23)
  const steps = Math.round(TRAIL_RABBIT_RUN / 0.1);
  for (let i = 0; i <= steps; i++) { const r = TRAIL_RABBIT_RUN * i / steps; if (!trailTreeFree(x + ox * r, z + oz * r, TRAIL_RABBIT_CLEAR) || trailNearest(x + ox * r, z + oz * r).d < TRAIL_RABBIT_OFF + r - 0.4) return false; }
  return true;
} }));
export const trailSnailSpots = once(() => trailSideSpots({ off: TRAIL_SNAIL_OFF, from: TRAIL_CHASE_S + 5, to: TRAIL_LENGTH - 7, gap: 14, count: 2,
  fits: (x, z) => trailTreeFree(x, z, 0.9) && trailGatherFree(x, z, 1.5) && !trailRabbitSpots().some((r) => Math.hypot(r.x - x, r.z - z) < 3) }));

// 비 올 때 물이 고이는 자리 (2026-12-23, 14단계. 화면은 puddles.js, 젖은 정도는 weather.js 의 wetNow).
// 숲과 숲 들머리의 흙길 네 곳, 쉼터로 가는 숲길의 흙길 세 곳이다. 마당 칸에는 두지 않는다(가구를 놓는 곳이다).
// r 은 크기(칸. 화면에서는 긴 쪽이 1.25배, 짧은 쪽이 0.8배이고 가장자리가 울퉁불퉁하다), turn 은 길쭉한 쪽의 방향.
// 주울 거리, 오늘의 발견 자리, 동물 자리와 겹치지 않는다(단위 시험이 본다). 걷기를 막지 않는다.
// 숲길의 세 곳은 주울 거리와 토끼·달팽이 자리를 피해 처음 쓸 때 한 번 셈한다
const FOREST_PUDDLES = Object.freeze([[-3.8, -3.0, 0.5, 0.2], [-8.15, -6.9, 0.46, 1.5], [-8.0, -12.0, 0.55, 0.6], [-1.0, -12.0, 0.48, 0.1]]);
export const puddleSpots = once(() => {
  const critters = [...trailRabbitSpots(), ...trailSnailSpots()];
  const onPath = trailSideSpots({ off: 0.25, from: TRAIL_CHASE_S + 4, to: TRAIL_LENGTH - 6, gap: 9, count: 3,
    fits: (x, z) => trailGatherFree(x, z, 1.3) && !critters.some((c) => Math.hypot(c.x - x, c.z - z) < 1.6) });
  return Object.freeze([
    ...FOREST_PUDDLES.map(([x, z, r, turn]) => Object.freeze({ x, z, r, turn, where: 'forest' })),
    // 길쭉한 쪽(웅덩이의 X 축)이 길이 나아가는 쪽을 따른다
    ...onPath.map((p, i) => Object.freeze({ x: p.x, z: p.z, r: +(0.42 + 0.04 * i).toFixed(2), turn: +Math.atan2(p.ox, p.oz).toFixed(2), where: 'trail' })),
  ]);
});
