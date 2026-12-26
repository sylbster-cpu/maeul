// 깊은 숲에서 짐승에게 다가가는 규칙(2026-12-26, 사용자 승인 "당신의 안대로. 다만 멧토끼보단 산토끼가 더 낫겠어요").
// 흔적을 찾고, 살금살금 다가가고, 활을 당겼다 놓는다. 활을 쓰지 않고 지켜보기만 해도 된다. 맞으면 낙엽이 흩날리고 꾸러미가 남는다(피나 쓰러진 모습을 그리지 않는다).
// 요령은 글로 알려 주지 않는다. 짐승의 몸짓(고개, 귀), 바람에 날리는 잎, 발밑의 소리로 알게 한다:
//   눈: 고개를 숙이고 있을 때는 거의 보지 못한다. 덤불과 풀, 나무 뒤에 있으면 덜 보인다. 멈춰 있으면 덜 보인다
//   귀: 뛰면 멀리서도 듣는다. 살금살금 걸으면 가까이에서만 듣는다. 마른 잎을 밟으면 살금살금 걸어도 들린다
//   코: 바람이 내 쪽에서 불어 가면 멀리서도 알아챈다
// 화면(hunt-view.js)과 흐름(hunt-play.js)은 여기의 상태를 읽기만 한다. three.js 와 DOM 을 부르지 않는다. 수치는 모두 임시값이다
import { seededRandom } from './forest.js';

export const FIELD = 27; // 숲의 반지름. 가운데가 0,0 이고 깊은 쪽이 -z, 들어오는 곳이 +z 끝
export const GATE = Object.freeze({ x: 0, z: FIELD - 1.6 });
export const BODY = 0.34, SNEAK = 1.35, RUN = 3.3, NEAR_TAP = 3.4; // 이보다 가까운 곳을 누르면 살금살금 걷는다
export const RANGE = 7.5, PULL = 0.95, STEADY = 2.6, LEAST = 0.35, ARROW = 18; // 화살이 닿는 거리, 다 당기는 때, 이보다 오래 들고 있으면 손이 떨린다, 이만큼은 당겨야 나간다, 화살의 빠르기
export const WATCH = 2, WATCH_RANGE = 10; // 한 모습을 이만큼 이어서 보면 수첩에 남는다
export const DAILY = 3; // 하루에 잡는 수
const kind = (o) => Object.freeze({ ...o, ear: Object.freeze(o.ear), acts: Object.freeze(o.acts.map(Object.freeze)) });
// see: 고개를 들었을 때 보는 거리, ear: 살금살금·마른 잎·뛰는 소리를 듣는 거리, nose: 바람을 타고 오는 냄새, run: 달아나는 빠르기, flee: 이만큼 놀라면 숲을 떠난다
// acts: [모습, 짧게, 길게, 몫, 고개를 숙이는가]
export const PREY = Object.freeze({
  hare: kind({ label: '산토끼', size: 0.42, high: 0.42, see: 8, ear: [1.7, 4.8, 10.5], nose: 5, run: 7.4, walk: 1.5, flee: 4, acts: [['graze', 2.8, 4.8, 5, true], ['wash', 2.3, 3.2, 2, true], ['stand', 2.3, 3, 2, false]] }),
  deer: kind({ label: '사슴', size: 0.62, high: 1.05, see: 10, ear: [2.4, 6.2, 13], nose: 8, run: 8.6, walk: 1.2, flee: 3, acts: [['graze', 3.2, 5.6, 6, true], ['listen', 2.3, 3.2, 2, false], ['drink', 3, 4.4, 2, true]] }),
});
export const PREY_ORDER = Object.freeze(Object.keys(PREY));
// 지켜보면 수첩에 남는 모습. fawn: 새끼와 함께 있는 모습
export const POSES = Object.freeze({
  hare: Object.freeze({ graze: '풀 뜯기', wash: '세수하기', stand: '서서 살피기' }),
  deer: Object.freeze({ graze: '풀 뜯기', listen: '귀 세우기', drink: '물 마시기', fawn: '새끼와 함께' }),
});

// ---- 숲의 땅(날마다 같다. 자리를 외우는 것도 사냥이다) ----
export const POND = Object.freeze({ x: -8.5, z: -4.5, r: 2.5 });
const apart = (list, x, z, gap) => list.every((q) => Math.hypot(q.x - x, q.z - z) > gap + (q.r || 0));
function scatter(random, n, r, gap, others, lo = 2.5, hi = FIELD - 1.8) {
  const out = []; for (let k = 0; k < 3000 && out.length < n; k++) { const a = random() * Math.PI * 2, d = lo + Math.sqrt(random()) * (hi - lo), x = Math.sin(a) * d, z = Math.cos(a) * d; if (Math.hypot(x - GATE.x, z - GATE.z) > 3.2 && Math.hypot(x - POND.x, z - POND.z) > POND.r + r + 0.6 && apart(out, x, z, gap) && others.every((l) => apart(l, x, z, r + 0.3))) out.push(Object.freeze({ x, z, r, s: random() })); }
  return Object.freeze(out);
}
const ground = seededRandom(20261226);
export const TRUNKS = scatter(ground, 74, 0.36, 2.8, []);
export const COVERS = scatter(ground, 36, 0.95, 3.4, [TRUNKS]); // 덤불과 키 큰 풀. 안에 들어가면 덜 보인다
export const LITTER = scatter(ground, 26, 1.35, 3.6, [TRUNKS, COVERS]); // 마른 잎. 밟으면 소리가 난다
const inside = (list, x, z) => list.some((q) => Math.hypot(q.x - x, q.z - z) < q.r);
export const inCover = (x, z) => inside(COVERS, x, z), onLitter = (x, z) => inside(LITTER, x, z);
const open = (x, z, r = 0.7) => Math.hypot(x, z) < FIELD - 1 && Math.hypot(x - POND.x, z - POND.z) > POND.r + r && !TRUNKS.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r);
// 두 자리 사이의 나무. 있으면 화살이 막히고 서로 보이지 않는다
export function trunkBetween(ax, az, bx, bz, pad = 0) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; let hit = null, first = 2;
  for (const q of TRUNKS) { const t = ((q.x - ax) * dx + (q.z - az) * dz) / L2; if (t > 0.02 && t < 0.98 && t < first && Math.hypot(ax + dx * t - q.x, az + dz * t - q.z) < q.r + pad) { hit = q; first = t; } } return hit;
}

// ---- 그날의 짐승 ----
const dayNo = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
// who: hare 산토끼, stag 수사슴, doe 암사슴, fawn 새끼. herd 가 같으면 함께 다닌다. safe: 새끼가 있어 겨눌 수 없다
export function preyOfDay(day) {
  const random = seededRandom(26120000 + dayNo(day) * 6151), turn = random() * Math.PI * 2, list = [], homes = [];
  const home = (lo, hi) => { for (let k = 0; k < 400; k++) { const a = random() * Math.PI * 2, d = lo + random() * (hi - lo), x = Math.sin(a) * d, z = Math.cos(a) * d; if (open(x, z, 1) && Math.hypot(x - GATE.x, z - GATE.z) > 10 && homes.every((h) => Math.hypot(h.x - x, h.z - z) > 8 - k / 80)) { const h = { x, z }; homes.push(h); return h; } } return { x: 0, z: -9 }; };
  const add = (who, id, h, herd, safe = false) => list.push({ who, id, x: h.x, z: h.z, herd, safe });
  for (let i = 0; i < 3; i++) add('hare', 'hare', home(6, 22), i);
  const near = (h, d) => { for (let k = 0; k < 40; k++) { const a = random() * 6.28, x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d; if (open(x, z)) return { x, z }; } return h; };
  const a = home(12, 23); add('stag', 'deer', a, 10); if (random() < 0.5) add('doe', 'deer', near(a, 2), 10);
  const b = home(12, 23); if (random() < 0.6) { add('doe', 'deer', b, 11, true); add('fawn', 'deer', near(b, 1.3), 11, true); } else add(random() < 0.4 ? 'stag' : 'doe', 'deer', b, 11);
  return { list, wind: { x: Math.sin(turn), z: Math.cos(turn) } };
}

// ---- 하루의 숲 ----
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), angle = (from, to) => Math.atan2(to.x - from.x, to.z - from.z), swing = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export function startHunt({ day, gone = [], left = DAILY, random = Math.random }) {
  const { list, wind } = preyOfDay(day), h = { day, time: 0, wind, random, left, self: { x: GATE.x, z: GATE.z - 2.6, face: Math.PI, /* 문에 가리지 않는 자리 */ goal: null, pace: 'still', cover: false, loud: false }, prey: [], bags: [], prints: [], leaves: [], bow: null, watch: null, arrow: null, events: [] };
  list.forEach((p, no) => { if (gone.includes(no)) return; const a = { ...p, no, home: { x: p.x, z: p.z }, face: random() * 6.28, alarm: 0, act: 'graze', t: 0, long: 2 + random() * 3, to: null, spooks: 0, hurt: false, state: 'calm', step: 0 }; h.prey.push(a); if (p.who !== 'fawn') trailTo(h, a); });
  const first = h.prey.filter((p) => p.who !== 'fawn').sort((a, b) => far(a, GATE) - far(b, GATE))[0]; if (first) trailTo(h, first, { x: 1.7, z: GATE.z - 2.4 }); // 들머리에서 보이는 발자국 하나가 가장 가까운 짐승에게 이어진다
  return h;
}
// 들어오는 쪽에서 있는 곳까지 이어지는 발자국. 가까울수록 새것이다
function trailTo(h, p, start = null) {
  const r = h.random, from = start || { x: p.x * 0.35 + (r() - 0.5) * 5, z: Math.min(FIELD - 5, p.z + 8 + r() * 4) }, bend = (r() - 0.5) * 5, n = Math.floor(far(from, p) / 0.95); let last = from;
  for (let i = 1; i <= n; i++) { const k = i / n, x = from.x + (p.x - from.x) * k + Math.sin(k * Math.PI) * bend, z = from.z + (p.z - from.z) * k; if (open(x, z, 0.1)) print(h, p, x, z, angle(last, { x, z }), start ? 0.75 : k * 0.7); last = { x, z }; }
}
function print(h, p, x, z, face, fresh = 1) { h.prints.push({ who: p.who, x, z, face, fresh }); if (h.prints.length > 320) h.prints.shift(); }

// ---- 나 ----
export function walkTo(h, x, z, pace = null) {
  const s = h.self; if (h.bow) return; const d = Math.hypot(x, z), k = d > FIELD - 0.8 ? (FIELD - 0.8) / d : 1; s.goal = { x: x * k, z: z * k }; s.pace = pace || (far(s, s.goal) <= NEAR_TAP ? 'sneak' : 'run'); s.stuck = 0; h.watch = null;
}
export function halt(h) { h.self.goal = null; h.self.pace = 'still'; }
function moveSelf(h, dt) {
  const s = h.self; if (s.goal) {
    const d = far(s, s.goal), v = (s.pace === 'run' ? RUN : SNEAK) * dt; if (d <= v) { s.x = s.goal.x; s.z = s.goal.z; halt(h); } else {
      s.face = angle(s, s.goal); const ox = s.x, oz = s.z; s.x += Math.sin(s.face) * v; s.z += Math.cos(s.face) * v; push(s, BODY, s.goal);
      if (far(s, s.goal) > d - v * 0.12) { s.stuck += dt; if (s.stuck > 0.35) halt(h); } else s.stuck = 0; s.step += Math.hypot(s.x - ox, s.z - oz); if (s.step > (s.pace === 'run' ? 1.05 : 0.7)) { s.step = 0; h.events.push({ type: 'step', pace: s.pace, dry: onLitter(s.x, s.z) }); }
    }
  }
  s.cover = inCover(s.x, s.z); s.loud = !!s.goal && onLitter(s.x, s.z);
}
// 나무와 못을 비켜 간다. 곧장 막히면 가려는 쪽에 가까운 옆으로 민다
function push(s, r, goal) {
  for (const q of [...TRUNKS, POND]) { const d = Math.hypot(s.x - q.x, s.z - q.z), need = q.r + r; if (d >= need) continue; const a = d > 0.001 ? Math.atan2(s.x - q.x, s.z - q.z) : 0; let turn = 0; if (goal) { const g = Math.atan2(goal.x - q.x, goal.z - q.z), w = Math.atan2(Math.sin(g - a), Math.cos(g - a)); turn = Math.sign(w || 1) * Math.min(Math.abs(w), 0.07); } s.x = q.x + Math.sin(a + turn) * need; s.z = q.z + Math.cos(a + turn) * need; }
  const d = Math.hypot(s.x, s.z); if (d > FIELD - 0.7) { s.x *= (FIELD - 0.7) / d; s.z *= (FIELD - 0.7) / d; }
}

// ---- 짐승 ----
const headDown = (p) => p.state === 'calm' && !p.to && !!PREY[p.id].acts.find(([a]) => a === p.act)?.[4] && p.t < p.long - 0.45; // 고개를 들기 조금 전에 귀를 쫑긋한다. 그 틈에 멈추면 된다
export { headDown };
// 지금 이 짐승이 나를 얼마나 알아채고 있는가(1초에 느는 몫)
export function sense(h, p) {
  const s = h.self, k = PREY[p.id], d = far(s, p), out = { eye: 0, ear: 0, nose: 0 };
  if (s.goal) { const reach = k.ear[s.pace === 'run' ? 2 : s.loud ? 1 : 0]; if (d < reach) out.ear = (s.pace === 'run' ? 3 : 1.1) * (1 - d / reach) + 0.25; }
  const wide = p.id === 'hare' ? 2.3 : 1.95, blocked = trunkBetween(p.x, p.z, s.x, s.z, 0.05);
  const reach = k.see * (headDown(p) ? 0.3 : 1) * (s.cover ? 0.45 : 1) * (s.goal ? 1 : 0.62); if (!blocked && d < reach && swing(p.face, angle(p, s)) < wide) out.eye = 1.7 * (1 - d / reach) + 0.15;
  if (d < k.nose && d > 0.01) { const w = ((p.x - s.x) * h.wind.x + (p.z - s.z) * h.wind.z) / d; if (w > 0.6) out.nose = 0.5 * (w - 0.6) / 0.4 * (1 - d / k.nose) + 0.03; }
  return out;
}
const noise = (h, x, z, r, amount) => { for (const p of h.prey) { const d = Math.hypot(p.x - x, p.z - z); if (d < r && p.state !== 'flee' && p.state !== 'left') p.alarm = Math.min(1.2, p.alarm + amount * (1 - d / r * 0.6)); } };
function nextAct(h, p) {
  const k = PREY[p.id], r = h.random, list = k.acts.filter(([a]) => a !== 'drink' || Math.hypot(p.x - POND.x, p.z - POND.z) < POND.r + 5), total = list.reduce((n, a) => n + a[3], 0);
  // 이따금 몇 걸음 옮긴다. 놀라 달아났던 산토끼는 있던 곳으로 돌아온다
  if (r() < 0.45 && p.act !== 'move') { const back = far(p, p.home) > 4, a = back ? angle(p, p.home) + (r() - 0.5) * 0.5 : r() * 6.28, d = back ? 3.5 : 1.2 + r() * 2, to = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }; if (open(to.x, to.z)) { Object.assign(p, { act: 'move', to, t: 0, long: 9 }); return; } }
  let pick = r() * total; const [act, lo, hi] = list.find((a) => (pick -= a[3]) <= 0) || list[0]; Object.assign(p, { act, t: 0, long: lo + r() * (hi - lo), to: null });
  if (act === 'drink') { const a = Math.atan2(p.x - POND.x, p.z - POND.z); Object.assign(p, { act: 'move', next: 'drink', to: { x: POND.x + Math.sin(a) * (POND.r + 0.55), z: POND.z + Math.cos(a) * (POND.r + 0.55) }, long: 9 }); }
}
export function scare(h, p) {
  if (p.state === 'flee' || p.state === 'left') return; const s = h.self, r = h.random, k = PREY[p.id]; p.spooks++; p.alarm = 1; const why = p.why || null; let best = null, score = -1e9;
  const quit = p.spooks >= k.flee; for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = quit ? FIELD + 1 : p.hurt ? 5 + r() * 3 : 8 + r() * 9, x = quit ? Math.sin(a) * d : p.x + Math.sin(a) * d, z = quit ? Math.cos(a) * d : p.z + Math.cos(a) * d; if (!quit && !open(x, z, 1)) continue; if (quit && best && swing(angle(p, { x, z }), angle(p, s)) < 1.3) continue; /* 숲을 떠날 때도 나를 지나쳐 뛰지 않는다 */ const v = Math.hypot(x - s.x, z - s.z) - swing(angle(p, { x, z }), angle(s, p)) * (quit ? 40 : 5) + r() * 3; if (v > score) { score = v; best = { x, z }; } }
  Object.assign(p, { state: 'flee', act: 'flee', t: 0, to: best || { x: p.x, z: p.z }, quit, step: 0 }); h.events.push({ type: 'flee', no: p.no, quit, why });
  for (const q of h.prey) if (q !== p && q.herd === p.herd && far(q, p) < 7) scare(h, q); // 무리는 함께 달아난다
}
function moveFoe(h, p, v, dt) {
  const d = far(p, p.to), step = v * dt; if (d <= step) { p.x = p.to.x; p.z = p.to.z; return true; } let f = angle(p, p.to); if (p.state === 'flee' && p.id === 'hare' && d > 2) f += Math.sin(p.t * 9) * 0.5; // 산토끼는 지그재그로 뛴다
  p.face += Math.atan2(Math.sin(f - p.face), Math.cos(f - p.face)) * Math.min(1, dt * 12); p.x += Math.sin(f) * step; p.z += Math.cos(f) * step; if (!p.quit) push(p, 0.3, p.to); p.step += step;
  if (p.step > (p.state === 'flee' ? 1.5 : 0.9)) { p.step = 0; if (p.who !== 'fawn') print(h, p, p.x, p.z, f); if (p.hurt && p.state === 'flee') h.leaves.push({ x: p.x, z: p.z, r: h.random() }); } return false;
}
function stepPrey(h, p, dt) {
  const k = PREY[p.id]; p.t += dt; if (p.state === 'left') return;
  if (p.state === 'flee') { if (moveFoe(h, p, k.run * (p.hurt ? 0.72 : 1), dt) || p.t > (p.quit ? 12 : 6)) { if (p.quit) { p.state = 'left'; h.events.push({ type: 'left', no: p.no }); return; } Object.assign(p, { state: 'calm', act: p.id === 'hare' ? 'stand' : 'listen', to: null, t: 0, long: p.hurt ? 5 : 3.2, alarm: 0.3 }); } return; }
  const got = sense(h, p), rate = got.eye + got.ear + got.nose; p.why = rate ? Object.keys(got).reduce((a, b) => (got[b] > got[a] ? b : a)) : null; p.alarm = rate ? Math.min(1.2, p.alarm + rate * dt) : Math.max(0, p.alarm - 0.2 * dt);
  if (p.alarm >= 1) { scare(h, p); return; }
  if (p.state === 'calm' && p.alarm > 0.45) { Object.assign(p, { state: 'look', act: 'look', to: null, t: 0 }); h.events.push({ type: 'look', no: p.no }); }
  if (p.state === 'look') { const a = angle(p, h.self); if (p.alarm > 0.45) p.face += Math.atan2(Math.sin(a - p.face), Math.cos(a - p.face)) * Math.min(1, dt * 5); if (p.alarm < 0.22 && p.t > 1.2) { p.state = 'calm'; nextAct(h, p); } return; }
  if (p.who === 'fawn') { const m = h.prey.find((q) => q.herd === p.herd && q.who === 'doe'); if (m && far(p, m) > 1.9 && m.state !== 'left') { p.to = { x: m.x + Math.sin(p.no) * 1.1, z: m.z + 1 }; p.act = 'move'; if (moveFoe(h, p, k.walk * 1.4, dt)) p.to = null; return; } if (p.to) { p.to = null; p.act = 'graze'; } }
  if (p.to) { if (moveFoe(h, p, k.walk, dt) || p.t > p.long) { const next = p.next; Object.assign(p, { to: null, next: null }); if (next && Math.hypot(p.x - POND.x, p.z - POND.z) < POND.r + 0.9) Object.assign(p, { act: next, t: 0, long: 3 + h.random() * 1.4, face: angle(p, POND) }); else nextAct(h, p); } } else if (p.t > p.long) nextAct(h, p);
}

// ---- 활 ----
export const visible = (h, p) => p.state !== 'left' && far(h.self, p) <= WATCH_RANGE;
// 겨눌 수 있는가. 까닭을 돌려준다
export function aimCheck(h, p) { if (!p || p.state === 'left') return '가까이에 짐승이 없습니다.'; if (h.left <= h.bags.length) return h.bags.length ? '남은 꾸러미부터 줍습니다.' : '오늘은 그만 잡습니다. 지켜볼 수는 있습니다.'; if (p.safe) return '새끼가 곁에 있어 겨누지 않습니다.'; if (far(h.self, p) > RANGE) return '너무 멉니다.'; return ''; }
export const aimable = (h, p) => !aimCheck(h, p);
export function nearestPrey(h, fits = () => true) { let best = null; for (const p of h.prey) if (visible(h, p) && fits(p) && (!best || far(h.self, p) < far(h.self, best))) best = p; return best; }
export function pull(h, no) { const p = h.prey.find((q) => q.no === no), why = aimCheck(h, p); if (why) return why; if (h.bow || h.arrow) return ''; halt(h); h.watch = null; h.bow = { no, t: 0, phase: h.random() * 6.28 }; h.self.face = angle(h.self, p); noise(h, h.self.x, h.self.z, 3.2, 0.3); h.events.push({ type: 'pull' }); return ''; }
// 겨눈 곳이 짐승의 가운데에서 벗어난 정도(칸. x 는 화면의 가로, y 는 높이라 보이는 그대로 맞는다). 당길수록 잦아들고 오래 들면 다시 떨린다
export function sway(h) {
  const b = h.bow, p = h.prey.find((q) => q.no === b.no), d = far(h.self, p), draw = Math.min(1, b.t / PULL), tired = Math.max(0, b.t - STEADY) * 0.35, wide = (0.12 + d * 0.13) * (1.9 - draw * 1.25 + tired);
  return { x: Math.sin(b.t * 2.7 + b.phase) * wide, y: Math.sin(b.t * 3.9 + b.phase * 1.7) * wide * 0.6, wide, draw };
}
export function loose(h) {
  const b = h.bow; if (!b) return false; const p = h.prey.find((q) => q.no === b.no), off = sway(h); h.bow = null; if (off.draw < LEAST) { h.events.push({ type: 'rest' }); return false; }
  const s = h.self, d = far(s, p), reach = d / (ARROW * (0.55 + 0.45 * off.draw)), at = { x: p.x + off.x, z: p.z, y: PREY[p.id].high + off.y }, wood = trunkBetween(s.x, s.z, at.x, at.z, 0.02);
  h.arrow = { no: b.no, from: { x: s.x, z: s.z, y: 1.1 }, to: wood ? { x: wood.x, z: wood.z, y: 1 } : at, t: 0, draw: off.draw, tired: b.t > STEADY, time: wood ? reach * Math.hypot(wood.x - s.x, wood.z - s.z) / (d || 1) : reach, wood: !!wood }; h.events.push({ type: 'loose', draw: off.draw }); return true;
}
export function letGo(h) { if (h.bow) { h.bow = null; h.events.push({ type: 'rest' }); } }
// 꾸러미는 걸어가 주울 수 있는 곳에 남는다. 못에 들었거나 숲 끝을 넘었으면 가까운 가장자리로 옮긴다
function ashore(p) {
  let { x, z } = p; const d = Math.hypot(x - POND.x, z - POND.z), need = POND.r + BODY; if (d < need) { const a = Math.atan2(x - POND.x, z - POND.z); x = POND.x + Math.sin(a) * need; z = POND.z + Math.cos(a) * need; }
  const e = Math.hypot(x, z), most = FIELD - 0.8; return e > most ? { x: x * most / e, z: z * most / e } : { x, z };
}
// 주운 꾸러미를 적지 못했으면 그 자리에 되돌려 놓는다. 한 걸음 물러났다 다시 와야 줍는다
export function putBack(h, bag) { h.bags.push({ ...bag, held: true }); h.left++; }
function land(h) {
  const w = h.arrow, p = h.prey.find((q) => q.no === w.no); h.arrow = null; if (!p) { h.events.push({ type: 'miss', x: w.to.x, z: w.to.z, wood: w.wood }); return; } const k = PREY[p.id], off = Math.hypot(p.x - w.to.x, p.z - w.to.z, (w.to.y - k.high) * 0.9) / k.size;
  if (!w.wood && p.state !== 'left' && off < 1) {
    if (p.id === 'hare' || off < 0.5 || p.hurt) { h.prey.splice(h.prey.indexOf(p), 1); h.bags.push({ no: p.no, who: p.who, ...ashore(p) }); h.events.push({ type: 'hit', no: p.no, who: p.who, x: p.x, z: p.z, clean: off < 0.5 }); for (const q of [...h.prey]) if (far(q, p) < 9) scare(h, q); return; }
    p.hurt = true; h.events.push({ type: 'graze', no: p.no }); scare(h, p); return;
  }
  h.events.push({ type: 'miss', x: w.to.x, z: w.to.z, wood: w.wood, draw: w.draw, tired: w.tired }); noise(h, w.to.x, w.to.z, 6, 1.1);
}

// ---- 지켜보기 ----
const poseOf = (h, p) => (p.id === 'deer' && p.state === 'calm' && h.prey.some((q) => q.herd === p.herd && q.who === (p.who === 'fawn' ? 'doe' : 'fawn') && far(q, p) < 3) ? 'fawn' : p.state === 'calm' && Object.hasOwn(POSES[p.id], p.act) ? p.act : null);
export function look(h, no) { const p = h.prey.find((q) => q.no === no); if (!p || !visible(h, p)) return '가까이에 짐승이 없습니다.'; halt(h); letGo(h); h.self.face = angle(h.self, p); h.watch = { no, pose: null, t: 0 }; return ''; }
export function lookAway(h) { h.watch = null; }
function stepWatch(h, dt) {
  const w = h.watch, p = h.prey.find((q) => q.no === w.no); if (!p || !visible(h, p) || h.self.goal) { h.watch = null; return; } h.self.face = angle(h.self, p); const pose = trunkBetween(h.self.x, h.self.z, p.x, p.z) ? null : poseOf(h, p);
  if (pose !== w.pose) { w.pose = pose; w.t = 0; } if (pose) { const was = w.t; w.t += dt; if (was < WATCH && w.t >= WATCH) h.events.push({ type: 'seen', no: p.no, id: p.id, pose }); }
}

export function stepHunt(h, dt) {
  h.time += dt; moveSelf(h, dt); for (const p of [...h.prey]) stepPrey(h, p, dt);
  if (h.bow) { const p = h.prey.find((q) => q.no === h.bow.no); h.bow.t += dt; if (!p || p.state === 'left' || far(h.self, p) > RANGE + 2.5) letGo(h); else h.self.face = angle(h.self, p); }
  if (h.arrow && (h.arrow.t += dt) >= h.arrow.time) land(h);
  if (h.watch) stepWatch(h, dt);
  for (const b of [...h.bags]) { const d = far(h.self, b); if (b.held && d > 1.5) b.held = false; if (!b.held && d < 0.9) { h.bags.splice(h.bags.indexOf(b), 1); h.left--; h.events.push({ type: 'bag', no: b.no, who: b.who, x: b.x, z: b.z }); } }
  return h;
}
