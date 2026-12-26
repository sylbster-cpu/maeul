// 그늘숲에서 상대와 마주하는 규칙(2026-12-24, 18단계. 사용자 결정: 그림자를 상대하는 방식을 먼저 넣고 동물 사냥은 뒤에 따로 넣는다).
// 이 파일은 상대가 무엇인지 모른다. 상대의 버릇은 KINDS 에, 도구의 힘은 GEAR 에 숫자로만 적혀 있어 나중에 다른 상대에도 그대로 쓴다.
// 한 판은 둥근 빈터다. 상대는 몸을 웅크려 어디로 덤빌지 바닥에 드러내고(tell), 덤비고(strike), 숨을 고른다(dazed). 맞서는 길이 둘이다:
//   등불: 옆으로 비킨 뒤 숨을 고르는 동안 비춘다. 그때만 옅어진다. 다 옅어지면 흩어진다. 아무 때나 비추면 밀려날 뿐이고 오히려 빨리 덤빈다.
//   방울: 비키지 않고 기다렸다 덤비기 바로 전에 울린다. 때가 맞으면 멈춰 서서 귀를 기울인다. 다 풀리면 달래진다.
// 싸우지 않고 지나가도 된다(나가는 길은 늘 열려 있다). 닿으면 등불의 불씨가 하나 줄고, 다 꺼지면 숲 어귀로 돌아갈 뿐 찾은 것은 그대로 가진다.
// 시간은 초, 길이는 칸이다. three.js 와 DOM 을 부르지 않는다
export const FIELD = 6.2; // 빈터의 반지름
export const SELF = Object.freeze({ speed: 4.2, dash: 11, dashTime: 0.2, dashRest: 0.75, size: 0.35, safe: 1.1 });
// 상대의 버릇. need: 물러나거나 달래지기까지의 수, pace: 걷는 빠르기, near: 이만큼 가까우면 웅크린다, tell: 웅크리는 시간, rest: 숨을 고르는 시간,
// gap: 다음에 웅크리기까지의 시간, form: 덤비는 모양(line 은 곧게 달리고, spot 은 그 자리에 내려앉고, ring 은 제 둘레를 친다)
const kind = (o) => Object.freeze({ ...o, forms: Object.freeze(o.forms.map(Object.freeze)) });
export const KINDS = Object.freeze({
  hare: kind({ label: '토끼 그늘', need: 2, pace: 2.6, near: 3.6, tell: 0.85, rest: 1.5, gap: 1.2, size: 0.45, forms: [{ shape: 'spot', r: 0.95, reach: 3.4, time: 0.34 }] }),
  boar: kind({ label: '멧돼지 그늘', need: 4, pace: 1.8, near: 5.6, tell: 1.05, rest: 1.9, gap: 1.6, size: 0.7, forms: [{ shape: 'line', r: 0.75, reach: 8, time: 0.55 }] }),
  owl: kind({ label: '부엉이 그늘', need: 3, pace: 3, near: 5.2, tell: 0.95, rest: 1.7, gap: 1.4, size: 0.55, forms: [{ shape: 'spot', r: 1.35, reach: 9, time: 0.3 }] }),
  fox: kind({ label: '여우 그늘', need: 3, pace: 3.2, near: 4.6, tell: 0.75, rest: 1.35, gap: 1.1, size: 0.5, forms: [{ shape: 'line', r: 0.6, reach: 5.5, time: 0.36 }], feint: true }),
  stag: kind({ label: '큰뿔 그늘', need: 9, pace: 2, near: 6.4, tell: 1, rest: 1.8, gap: 1.3, size: 0.95, forms: [{ shape: 'line', r: 0.9, reach: 9, time: 0.55 }, { shape: 'ring', r: 2.7, reach: 0, time: 0.3 }] }),
});
export const KIND_ORDER = Object.freeze(Object.keys(KINDS));
// 도구의 힘. 단계(0~2)는 기록(wood.js)의 장비에서 온다
export const GEAR = Object.freeze({
  lamp: Object.freeze({ reach: Object.freeze([3.4, 4, 4.6]), half: Object.freeze([0.5, 0.6, 0.72]), rest: 0.55, push: 0.9 }),
  bell: Object.freeze({ reach: 4.2, open: Object.freeze([0.34, 0.42, 0.5]), rest: 0.7, hush: 1.6 }), // open: 덤비기 전 이만큼(초)이 울릴 때다
  shoes: Object.freeze({ rest: Object.freeze([1, 0.8, 0.62]) }), // 다시 비킬 수 있을 때까지의 시간에 곱한다
});
export const FLAME = 4; // 불씨의 수
// 함께 온 주민이 돕는 법(2026-12-26). lamp: 숨을 고르는 상대를 이따금 함께 비춘다, ember: 꺼진 불씨를 빈터마다 한 번 되살린다, bell: 방울이 울릴 때가 길어진다
export const PAL = Object.freeze({ lamp: Object.freeze({ every: 6 }), ember: Object.freeze({ after: 2.2 }), bell: Object.freeze({ open: 0.16, most: 0.54 }) }); // most: 늘어나도 이만큼까지다(다시 울리는 데 0.7초라, 더 길면 두드리기만 해도 다 맞는다)
const TAU = Math.PI * 2, hyp = Math.hypot;
const turn = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const inside = (o, r) => { const d = hyp(o.x, o.z), m = FIELD - r; if (d > m) { o.x *= m / d; o.z *= m / d; } };

// 한 판을 연다. foes: 상대의 이름들. gear: { lamp, bell, shoes } 단계. flame: 남은 불씨. friend: 함께 온 주민이 돕는 법(PAL 의 하나. 없으면 null)
// ease: 처음 만나는 사람이 글을 읽을 수 있게 첫 그늘이 이만큼(초) 더 기다린다
export function startMeet({ foes, gear = {}, flame = FLAME, friend = null, ease = 0, random = Math.random }) {
  const n = foes.length;
  return {
    time: 0, flame, over: null, gear: { lamp: gear.lamp || 0, bell: gear.bell || 0, shoes: gear.shoes || 0 }, hits: 0,
    self: { x: 0, z: 4.2, face: Math.PI, goal: null, dash: 0, dashDir: [0, 0], dashRest: 0, safe: 0, rest: 0, act: null, actAt: -9 },
    friend: friend ? { x: 1.3, z: 4.9, rest: friend === 'ember' ? 0 : 3, at: -9, to: null, help: friend, spare: 1 } : null,
    foes: foes.map((id, i) => { const a = Math.PI + (i - (n - 1) / 2) * 0.9; return { id, no: i, x: Math.sin(a) * 3.2, z: Math.cos(a) * 3.2, face: a + Math.PI, state: 'roam', t: 0, wait: 1.1 + ease + i * 0.9 + random() * 0.5, left: KINDS[id].need, calm: 0, form: null, aim: null, dir: [0, 1], from: null, veer: random() < 0.5 ? 1 : -1, feint: false, done: null }; }),
    events: [], random,
  };
}
const awake = (f) => !f.done;
const foeAt = (m, no) => m.foes.find((f) => f.no === no && awake(f)) || null;
export const nearest = (m) => m.foes.filter(awake).sort((a, b) => hyp(a.x - m.self.x, a.z - m.self.z) - hyp(b.x - m.self.x, b.z - m.self.z))[0] || null;
const say = (m, type, more = {}) => m.events.push({ type, ...more });

// ---- 하는 일 셋. 누른 순간에 부른다 ----
// 걷기. 덤비는 때이거나 멀리 눌렀으면 첫걸음이 빠르다(따로 비키는 단추를 외우지 않아도 된다)
// lead: 손가락을 따라 걷는 중이다. 갈 곳이 자꾸 바뀌므로 첫걸음을 빠르게 하지 않는다. 비키려면 새로 누른다
export function walkTo(m, x, z, { lead = false } = {}) {
  if (m.over === 'out') return false; // 모두 보낸 뒤(clear)에는 둘레를 걸을 수 있다
  const s = m.self, d = hyp(x - s.x, z - s.z), goal = { x, z }; inside(goal, SELF.size); s.goal = goal;
  if (!lead && d > 0.5 && s.dashRest <= 0 && m.foes.some((f) => awake(f) && ['tell', 'strike'].includes(f.state))) {
    s.dash = SELF.dashTime; s.dashDir = [(x - s.x) / d, (z - s.z) / d]; s.dashRest = SELF.dashRest * GEAR.shoes.rest[m.gear.shoes]; say(m, 'dash');
  }
  return true;
}
// 비키기 단추: 덤비는 길에서 가장 가까이 벗어나는 쪽으로 간다
export function sidestep(m) {
  const s = m.self, f = m.foes.filter((q) => awake(q) && ['tell', 'strike'].includes(q.state)).sort((a, b) => b.t / KINDS[b.id].tell - a.t / KINDS[a.id].tell)[0]; let best = null;
  // 두 걸음 반이면 거의 벗어난다. 둘레를 넓게 칠 때 바짝 붙어 있었으면 더 멀리 간다
  for (const far of [2.5, 4]) for (let i = 0; i < 16; i++) {
    if (far > 2.5 && best && best.room > 0.3) break; const a = i / 16 * TAU, p = { x: s.x + Math.sin(a) * far, z: s.z + Math.cos(a) * far }; if (hyp(p.x, p.z) > FIELD - SELF.size) continue;
    const room = Math.min(3, ...m.foes.filter((q) => awake(q) && q.aim).map((q) => clear(q, p))), score = room - hyp(p.x, p.z) * 0.08 + (f ? 0 : 0.2 * hyp(p.x - (nearest(m)?.x ?? 0), p.z - (nearest(m)?.z ?? 0)));
    if (!best || score > best.score) best = { ...p, score, room };
  }
  return best ? walkTo(m, best.x, best.z) : false;
}
// 등불. to: 상대의 번호(없으면 가장 가까운 상대). 바라보는 부채꼴 안의 상대가 모두 물러난다
export function shine(m, to = null) {
  const s = m.self; if (m.over || s.rest > 0) return false; const f = foeAt(m, to) || nearest(m), reach = GEAR.lamp.reach[m.gear.lamp], half = GEAR.lamp.half[m.gear.lamp];
  if (f) s.face = Math.atan2(f.x - s.x, f.z - s.z); s.goal = null; s.rest = GEAR.lamp.rest; s.act = 'shine'; s.actAt = m.time; let hit = 0;
  for (const q of m.foes.filter(awake)) {
    const dx = q.x - s.x, dz = q.z - s.z, d = hyp(dx, dz), k = KINDS[q.id]; if (d > reach + k.size || (d > k.size + 0.3 && Math.abs(turn(Math.atan2(dx, dz) - s.face)) > half)) continue;
    // 덤비는 중에는 빛이 닿아도 멈추지 않는다
    if (q.state === 'strike') { say(m, 'miss', { no: q.no }); continue; }
    if (q.state === 'tell') { say(m, 'dull', { no: q.no }); continue; }
    const push = q.state === 'dazed' ? 0.25 : GEAR.lamp.push; q.x += dx / (d || 1) * push; q.z += dz / (d || 1) * push; inside(q, k.size);
    if (q.state !== 'dazed') { q.wait -= 0.5; say(m, 'dull', { no: q.no }); continue; }
    hit++; q.left--; say(m, 'lit', { no: q.no, left: q.left }); if (q.left === 0) finish(m, q, 'gone');
  }
  say(m, 'shine', { hit }); return true;
}
const bellOpen = (m) => { const open = GEAR.bell.open[m.gear.bell]; return m.friend?.help === 'bell' ? Math.max(open, Math.min(PAL.bell.most, open + PAL.bell.open)) : open; };
// 방울을 울릴 때인가: 덤비기 바로 전의 짧은 동안
// 방울 소리가 닿는가
export const bellReach = (m, f) => hyp(f.x - m.self.x, f.z - m.self.z) <= GEAR.bell.reach + KINDS[f.id].size + (f.id === 'owl' ? 1.5 : 0);
export const ringTime = (m, f) => f.state === 'tell' && !f.feint && KINDS[f.id].tell - f.t <= bellOpen(m);
export function ring(m) {
  const s = m.self; if (m.over || s.rest > 0) return false; s.goal = null; s.rest = GEAR.bell.rest; s.act = 'ring'; s.actAt = m.time; let hit = 0, early = 0, far = 0;
  for (const f of m.foes.filter(awake)) {
    if (!bellReach(m, f)) { if (f.state === 'tell') far++; continue; }
    if (ringTime(m, f)) {
      hit++; f.calm += 1; const need = Math.ceil(KINDS[f.id].need / 2) + (f.id === 'stag' ? 0 : 1); Object.assign(f, { state: 'hush', t: 0, aim: null, form: null }); say(m, 'calm', { no: f.no, calm: f.calm, need });
      if (f.calm >= need) finish(m, f, 'friend');
    } else if (f.state === 'tell') early++;
  }
  if (hit && m.friend?.help === 'bell') { m.friend.at = m.time; m.friend.to = m.foes.find((f) => f.t === 0 && ['hush', 'friend'].includes(f.state))?.no ?? null; }
  say(m, 'ring', { hit, early, far }); return true;
}
export const calmNeed = (id) => Math.ceil(KINDS[id].need / 2) + (id === 'stag' ? 0 : 1);
// 불씨를 돌보는 주민이 꺼진 불씨 하나를 되살린다. 빈터마다 한 번이고, 기다리는 동안 빈터가 끝나면 그때 되살린다
function mend(m) { const c = m.friend; if (c?.help !== 'ember' || !m.hits || !c.spare || m.flame <= 0 || m.flame >= FLAME) return; c.spare--; m.flame++; c.at = m.time; c.to = null; say(m, 'ember', { flame: m.flame }); }
function finish(m, f, how) { f.done = how; f.state = how; f.t = 0; f.aim = null; say(m, how, { no: f.no, id: f.id }); if (!m.foes.some(awake)) { mend(m); m.over = 'clear'; say(m, 'clear'); } }

// 덤비는 자리에서 점 p 까지의 여유(0 보다 작으면 닿는다)
export function clear(f, p) {
  const a = f.aim; if (!a) return 9;
  if (a.shape !== 'line') return hyp(p.x - a.x, p.z - a.z) - a.r - SELF.size;
  const dx = a.to.x - a.x, dz = a.to.z - a.z, L = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L)); return hyp(p.x - a.x - dx * k, p.z - a.z - dz * k) - a.r - SELF.size;
}
function aimAt(m, f) {
  const k = KINDS[f.id], s = m.self, dx = s.x - f.x, dz = s.z - f.z, d = hyp(dx, dz) || 1, form = k.forms.length > 1 && d < 2.6 ? k.forms[1] : k.forms[0]; f.form = form; f.dir = [dx / d, dz / d]; f.face = Math.atan2(dx, dz);
  if (form.shape === 'line') { 
    // 곧게 달리다 빈터 끝에서 멈춘다(끝을 안으로 당기면 바닥의 줄이 휘어 나를 비켜 간다)
    const u = dx / d, v = dz / d, b = f.x * u + f.z * v, m2 = FIELD - k.size, far = Math.min(form.reach, -b + Math.sqrt(Math.max(0, b * b - f.x * f.x - f.z * f.z + m2 * m2))), to = { x: f.x + u * far, z: f.z + v * far }; f.aim = { shape: 'line', x: f.x, z: f.z, to, r: form.r }; }
  else if (form.shape === 'ring') f.aim = { shape: 'ring', x: f.x, z: f.z, r: form.r };
  else { const q = Math.min(d, form.reach); f.aim = { shape: 'spot', x: f.x + dx / d * q, z: f.z + dz / d * q, r: form.r }; }
}
// 맞은 뒤 밀려나는 자리. 그늘과 한자리에 겹치지 않는다: 달려든 것은 그 길의 옆으로, 덮친 것은 바깥으로 민다. 빈터의 끝이면 둘레로 돌려 민다
function thrown(s, f) {
  const need = KINDS[f.id].size + 0.75, fits = (p) => hyp(p.x, p.z) <= FIELD - SELF.size; let list;
  if (f.aim?.shape === 'line') { const [u, v] = f.dir, a = f.aim, k = (s.x - a.x) * u + (s.z - a.z) * v, side = Math.sign((s.x - a.x) * v - (s.z - a.z) * u) || f.veer; list = [side, -side].map((q) => ({ x: a.x + u * k + v * need * q, z: a.z + v * k - u * need * q })); }
  else { const d = hyp(s.x - f.x, s.z - f.z), base = d > 0.05 ? Math.atan2(s.x - f.x, s.z - f.z) : Math.atan2(f.dir[0], f.dir[1]), far = Math.max(need, d + 0.8); list = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, Math.PI].map((q) => ({ x: f.x + Math.sin(base + q) * far, z: f.z + Math.cos(base + q) * far })); }
  const p = list.find(fits) || list[0]; inside(p, SELF.size); return p;
}
function touch(m, f) {
  const s = m.self; if (s.safe > 0 || s.dash > 0) return; m.flame--; m.hits++; s.safe = SELF.safe; s.goal = null; Object.assign(s, thrown(s, f)); if (m.friend?.help === 'ember' && m.friend.rest <= 0) m.friend.rest = PAL.ember.after; /* 기다리는 동안 또 맞아도 처음부터 다시 기다리지 않는다 */ say(m, 'hurt', { flame: m.flame });
  if (m.flame <= 0) { m.over = 'out'; say(m, 'out'); }
}
// 한 걸음 흐른다. dt 는 0.05 를 넘지 않게 부른다. 일어난 일(events)은 부른 쪽이 읽고 비운다
export function stepMeet(m, dt) {
  m.time += dt; if (m.over === 'out') return m; const s = m.self;
  for (const k of ['rest', 'dashRest', 'safe']) s[k] = Math.max(0, s[k] - dt);
  if (s.dash > 0) { const t = Math.min(dt, s.dash); s.x += s.dashDir[0] * SELF.dash * t; s.z += s.dashDir[1] * SELF.dash * t; s.face = Math.atan2(...s.dashDir); s.dash -= t; if (s.dash < 1e-6) s.dash = 0; if (s.goal && hyp(s.goal.x - s.x, s.goal.z - s.z) < 0.1) s.goal = null; }
  else if (s.goal) { const dx = s.goal.x - s.x, dz = s.goal.z - s.z, d = hyp(dx, dz), q = SELF.speed * dt; if (d <= q) { s.x = s.goal.x; s.z = s.goal.z; s.goal = null; } else { s.x += dx / d * q; s.z += dz / d * q; } if (d > 0.02) s.face = Math.atan2(dx, dz); }
  inside(s, SELF.size);
  const busy = () => m.foes.filter((f) => awake(f) && ['tell', 'strike'].includes(f.state)).length;
  for (const f of m.foes) {
    f.t += dt; if (!awake(f)) continue; const k = KINDS[f.id], dx = s.x - f.x, dz = s.z - f.z, d = hyp(dx, dz) || 1;
    if (f.state === 'roam') {
      f.wait -= dt; const want = k.near * 0.72, go = d > want + 0.4 ? 1 : d < want - 0.6 ? -0.7 : 0, side = f.veer * 0.6, p = k.pace * dt; f.x += (dx / d * go - dz / d * side) * p; f.z += (dz / d * go + dx / d * side) * p; f.face = Math.atan2(dx, dz); inside(f, k.size);
      if (hyp(f.x, f.z) > FIELD - k.size - 0.05) f.veer *= -1;
      // 한꺼번에 덤비지 않는다: 하나가 웅크리면 다른 것은 기다린다
      if (f.wait <= 0 && d < k.near && busy() === 0) { f.state = 'tell'; f.t = 0; f.feint = !!k.feint && !f.tricked && m.random() < 0.4; f.tricked = f.feint; aimAt(m, f); say(m, 'tell', { no: f.no, feint: f.feint }); }
    } else if (f.state === 'tell') {
      // 속임: 여우는 절반쯤 웅크리다 자리를 옮겨 다시 웅크린다
      if (f.feint && f.t >= k.tell * 0.5) { f.x += -dz / d * 1.5 * f.veer; f.z += dx / d * 1.5 * f.veer; inside(f, k.size); f.feint = false; f.t = 0; aimAt(m, f); say(m, 'trick', { no: f.no }); }
      else if (f.t >= k.tell) { f.state = 'strike'; f.t = 0; f.from = { x: f.x, z: f.z }; say(m, 'strike', { no: f.no, shape: f.form.shape }); }
    } else if (f.state === 'strike') {
      const q = Math.min(1, f.t / f.form.time), a = f.aim;
      if (a.shape === 'line') { f.x = a.x + (a.to.x - a.x) * q; f.z = a.z + (a.to.z - a.z) * q; if (hyp(s.x - f.x, s.z - f.z) < a.r + SELF.size) touch(m, f); }
      else if (a.shape === 'spot') { f.x = f.from.x + (a.x - f.from.x) * q; f.z = f.from.z + (a.z - f.from.z) * q; }
      if (q >= 1) { if (a.shape !== 'line' && clear(f, s) < 0) touch(m, f); f.state = 'dazed'; f.t = 0; f.aim = null; inside(f, k.size); say(m, 'dazed', { no: f.no }); }
    } else if (f.state === 'dazed' ? f.t >= k.rest : f.state === 'hush' && f.t >= GEAR.bell.hush) { f.state = 'roam'; f.t = 0; f.wait = k.gap * (0.8 + m.random() * 0.4); f.veer *= m.random() < 0.5 ? 1 : -1; }
    if (m.over) return m;
  }
  // 함께 온 주민: 뒤를 따르며 저마다의 법으로 돕는다
  const c = m.friend; if (c) {
    const dx = s.x - c.x, dz = s.z - c.z, d = hyp(dx, dz); if (d > 1.7) { const q = Math.min(d - 1.7, 3.8 * dt); c.x += dx / d * q; c.z += dz / d * q; } c.rest -= dt;
    // 꺼진 불씨를 조금 뒤에 되살린다. 다 꺼지면 늦다
    if (c.rest <= 0 && !m.over) mend(m);
    // 비추어 주되 혼자 이기지는 않게 마지막 하나는 남긴다
    const f = c.help === 'lamp' && c.rest <= 0 && m.foes.find((q) => awake(q) && q.state === 'dazed' && q.left > 1); if (f) { f.left--; c.rest = PAL.lamp.every; c.at = m.time; c.to = f.no; say(m, 'help', { no: f.no, left: f.left }); }
  }
  return m;
}
