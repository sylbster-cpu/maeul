// 깊은 숲에서 짐승에게 다가가는 규칙(src/prey.js)의 단위 시험 (2026-12-26)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/prey.js';
import { seededRandom } from '../src/forest.js';

const DAY = '2026-12-26', days = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 26) + i * 864e5).toISOString().slice(0, 10));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 짐승 하나만 정한 자리에 세운다. 바람은 나를 향해 분다(냄새가 가지 않는다)
function scene(who = 'hare', { d = 5, act = 'graze', face = Math.PI, safe = false, seed = 3, cover = false } = {}) {
  const h = P.startHunt({ day: DAY, random: seededRandom(seed) }); const spot = clear(d + 1);
  Object.assign(h.self, { x: spot.x, z: spot.z, goal: null, pace: 'still' }); const p = { ...h.prey[0], who, id: who === 'hare' ? 'hare' : 'deer', no: 0, herd: 0, safe, x: spot.x, z: spot.z - d, home: { x: spot.x, z: spot.z - d }, face, alarm: 0, act, t: 0, long: 4, to: null, spooks: 0, hurt: false, state: 'calm' };
  h.prey = [p]; h.wind = { x: 0, z: 1 }; if (cover) h.self.cover = true; return { h, p };
}
// 앞이 트인 자리(나무, 덤불, 마른 잎이 없다)
function clear(d) {
  for (let x = -20; x <= 20; x += 0.5) for (let z = -8; z <= 22; z += 0.5) {
    const line = Array.from({ length: Math.ceil(d / 0.4) + 1 }, (_, i) => z - i * 0.4), free = (list, pad) => line.every((q) => list.every((o) => Math.hypot(o.x - x, o.z - q) > o.r + pad));
    if (Math.hypot(x, z) < P.FIELD - 3 && Math.hypot(x, z - d) < P.FIELD - 3 && free(P.TRUNKS, 0.6) && free(P.COVERS, 0.3) && free(P.LITTER, 0.3) && free([P.POND], 1.2)) return { x, z };
  } throw new Error('트인 자리가 없다');
}
const run = (h, sec, each = () => {}) => { const seen = []; for (let t = 0; t < sec; t += 0.05) { P.stepHunt(h, 0.05); each(h); seen.push(...h.events.splice(0)); } return seen; };

test('숲의 땅은 날마다 같고, 들어오는 곳과 못이 막히지 않는다', () => {
  assert.equal(P.TRUNKS.length, 74); assert.equal(P.COVERS.length, 36); assert.equal(P.LITTER.length, 26);
  for (const q of [...P.TRUNKS, ...P.COVERS, ...P.LITTER]) { assert.ok(Math.hypot(q.x, q.z) < P.FIELD - 1); assert.ok(far(q, P.GATE) > 3); assert.ok(far(q, P.POND) > P.POND.r); }
});
test('그날의 짐승은 누구에게나 같고, 산토끼 셋과 사슴이 있으며, 새끼 곁의 어미와 새끼는 겨눌 수 없다', () => {
  let fawns = 0; for (const day of days) {
    const a = P.preyOfDay(day); assert.deepEqual(a, P.preyOfDay(day)); assert.equal(a.list.filter((p) => p.who === 'hare').length, 3); assert.ok(a.list.length <= 12 && a.list.some((p) => p.id === 'deer' && !p.safe)); assert.ok(a.list.filter((p) => !p.safe).length >= P.DAILY + 1);
    for (const p of a.list) { assert.ok(Math.hypot(p.x, p.z) < P.FIELD); assert.ok(p.who === 'fawn' || far(p, P.GATE) > 6); assert.equal(p.safe, a.list.some((q) => q.herd === p.herd && q.who === 'fawn')); }
    if (a.list.some((p) => p.who === 'fawn')) fawns++;
  } assert.ok(fawns > 40 && fawns < 100, String(fawns)); assert.notDeepEqual(P.preyOfDay(days[0]).list, P.preyOfDay(days[1]).list);
});
test('가까운 곳은 살금살금, 먼 곳은 뛴다. 숲 밖으로 나가지 않는다', () => {
  const { h } = scene(); h.prey = []; const s = h.self; P.walkTo(h, s.x, s.z - 2); assert.equal(s.pace, 'sneak'); P.walkTo(h, s.x, s.z - 6); assert.equal(s.pace, 'run'); P.halt(h); assert.equal(s.pace, 'still');
  P.walkTo(h, 0, 500); run(h, 25); assert.ok(Math.hypot(s.x, s.z) < P.FIELD); assert.equal(s.goal, null, '닿았거나 막히면 멈춘다');
});
test('어디로 가든 나무 속에 서지 않는다', () => {
  const h = P.startHunt({ day: DAY, random: seededRandom(9) }), r = seededRandom(77); h.prey = [];
  for (let i = 0; i < 60; i++) { P.walkTo(h, (r() - 0.5) * 44, (r() - 0.5) * 44); run(h, 4, () => { for (const q of P.TRUNKS) assert.ok(far(h.self, q) > q.r + P.BODY - 0.12); assert.ok(far(h.self, P.POND) > P.POND.r); }); }
});
test('눈: 고개를 숙였을 때, 숨었을 때, 멈췄을 때 덜 보인다', () => {
  const up = scene('hare', { d: 4, act: 'stand', face: 0 }), eye = (o) => P.sense(o.h, o.p).eye; assert.ok(eye(up) > 0.2); up.h.self.goal = { x: 0, z: 0 }; const moving = eye(up); up.h.self.goal = null; assert.ok(moving > eye(up));
  assert.equal(eye(scene('hare', { d: 4, act: 'graze', face: 0 })), 0); const hid = scene('hare', { d: 4, act: 'stand', face: 0, cover: true }); assert.ok(eye(hid) < eye(up)); assert.equal(eye(scene('hare', { d: 4, act: 'stand', face: Math.PI })), 0, '뒤에 있으면 보지 못한다');
});
test('귀: 뛰면 멀리서도, 마른 잎을 밟으면 살금살금 걸어도 들린다. 코: 바람을 따라 간다', () => {
  const { h, p } = scene('deer', { d: 6 }), s = h.self, ear = () => P.sense(h, p).ear; assert.equal(ear(), 0); s.goal = { x: s.x, z: s.z - 1 }; s.pace = 'sneak'; assert.equal(ear(), 0); s.loud = true; assert.ok(ear() > 0); s.loud = false; s.pace = 'run'; assert.ok(ear() > 1);
  s.goal = null; assert.equal(P.sense(h, p).nose, 0); h.wind = { x: 0, z: -1 }; assert.ok(P.sense(h, p).nose > 0);
});
test('뛰어가면 달아나고, 고개를 숙인 틈에만 살금살금 가면 가까이 갈 수 있다', () => {
  const loud = scene('hare', { d: 9 }); P.walkTo(loud.h, loud.p.x, loud.p.z, 'run'); assert.ok(run(loud.h, 4).some((e) => e.type === 'flee'));
  let near = 0; for (let seed = 1; seed <= 20; seed++) { const { h, p } = scene('hare', { d: 9, seed }); p.home = { x: p.x, z: p.z }; run(h, 60, () => { if (p.state !== 'flee' && far(h.self, p) < 4.5) h.close = true; if (P.headDown(p) && far(h.self, p) > 4) P.walkTo(h, p.x, p.z, 'sneak'); else P.halt(h); }); if (h.close) near++; } assert.ok(near >= 15, String(near));
});
test('여러 번 놀라면 숲을 떠난다. 무리는 함께 달아난다', () => {
  const { h, p } = scene('hare'); const got = []; for (let i = 0; i < P.PREY.hare.flee; i++) { p.state = 'calm'; P.scare(h, p); got.push(...run(h, 7)); } assert.equal(p.state, 'left'); assert.ok(got.some((e) => e.type === 'left')); assert.equal(P.nearestPrey(h), null);
  const two = scene('stag'); two.h.prey.push({ ...two.p, no: 1, who: 'doe', x: two.p.x + 1, home: { ...two.p.home } }); P.scare(two.h, two.p); assert.ok(two.h.prey.every((q) => q.state === 'flee'));
});
test('숲을 떠날 때도 나를 지나쳐 뛰지 않고 숲 끝까지 간다', () => {
  for (let seed = 1; seed <= 60; seed++) for (const who of ['hare', 'stag']) { const h = P.startHunt({ day: DAY, random: seededRandom(seed) }), p = h.prey.find((q) => q.who === who); h.prey = [p]; Object.assign(h.self, { x: p.x + Math.sin(seed) * 5, z: p.z + Math.cos(seed) * 5 }); p.spooks = 9; P.scare(h, p); let near = 9; run(h, 10, () => { if (p.state !== 'left') near = Math.min(near, far(h.self, p)); }); assert.equal(p.state, 'left'); assert.ok(near > 3.5, `${who} ${seed} ${near}`); assert.ok(Math.hypot(p.x, p.z) > P.FIELD); }
});
test('못 안이나 숲 끝에서 맞은 짐승의 꾸러미도 걸어가 주울 수 있다', () => {
  for (const at of [{ x: P.POND.x, z: P.POND.z }, { x: 0, z: -(P.FIELD + 0.8) }]) { const { h, p } = scene('hare', { d: 4 }); Object.assign(p, at); const k = P.PREY.hare; h.arrow = { no: 0, from: { x: 0, z: 0, y: 1 }, to: { ...at, y: k.high }, t: 0, time: 0.05, wood: false }; run(h, 0.2); assert.equal(h.bags.length, 1); const b = h.bags[0]; Object.assign(h.self, { x: b.x + (at.x ? 3 : 0), z: b.z + 3 }); run(h, 20, () => { if (h.bags.length && !h.self.goal) P.walkTo(h, b.x, b.z); }); assert.equal(h.bags.length, 0, JSON.stringify(at)); }
});
test('적지 못한 꾸러미는 되돌아오고, 물러났다 다시 와야 줍는다', () => {
  const { h } = scene('hare'); h.prey = []; h.left = 2; const b = { no: 0, who: 'hare', x: h.self.x, z: h.self.z }; P.putBack(h, b); assert.equal(h.left, 3); assert.equal(run(h, 1).length, 0); h.self.z += 2; run(h, 0.1); h.self.z -= 2; assert.ok(run(h, 0.1).some((e) => e.type === 'bag')); assert.equal(h.left, 2);
});
test('겨눌 수 없는 것: 새끼 곁의 사슴, 먼 짐승, 오늘 셋을 다 잡은 뒤, 없는 짐승', () => {
  const ok = scene('hare', { d: 5 }); assert.equal(P.aimCheck(ok.h, ok.p), ''); assert.ok(P.aimCheck(...Object.values(scene('doe', { d: 5, safe: true })))); assert.ok(P.aimCheck(...Object.values(scene('hare', { d: P.RANGE + 1 })))); ok.h.left = 0; assert.ok(P.aimCheck(ok.h, ok.p)); assert.ok(P.pull(ok.h, 0)); assert.equal(ok.h.bow, null); assert.ok(P.aimCheck(ok.h, null)); assert.ok(P.pull(ok.h, 99));
  // 줍지 않은 꾸러미도 오늘 잡은 수에 든다
  const full = scene('hare'); full.h.left = 1; full.h.bags = [{ no: 5, who: 'hare', x: 0, z: 0 }]; assert.ok(P.aimCheck(full.h, full.p));
});
test('활: 덜 당기면 나가지 않고, 당길수록 흔들림이 잦아들며, 오래 들면 다시 떨린다', () => {
  const { h, p } = scene('hare', { d: 5 }); assert.equal(P.pull(h, 0), ''); h.bow.t = 0.1; const loose0 = P.sway(h).wide; assert.equal(P.loose(h), false); assert.equal(h.arrow, null);
  P.pull(h, 0); h.bow.t = P.PULL; const held = P.sway(h).wide; assert.ok(held < loose0 * 0.6); h.bow.t = P.STEADY + 2; assert.ok(P.sway(h).wide > held); void p;
});
const shoot = (h, p, off) => { P.pull(h, p.no); h.bow.t = P.PULL + 0.1; let best = null; for (let i = 0; i < 4000; i++) { const s = P.sway(h), d = Math.hypot(s.x, s.y * 0.9); if (!best || Math.abs(d - off) < best.gap) best = { gap: Math.abs(d - off), phase: h.bow.phase }; h.bow.phase = i * 0.01; } h.bow.phase = best.phase; P.loose(h); return run(h, 1.2); };
test('맞으면 꾸러미가 남고, 걸어가 주우면 오늘 잡은 수가 는다', () => {
  const { h, p } = scene('hare', { d: 4 }), got = shoot(h, p, 0.02); assert.ok(got.some((e) => e.type === 'hit' && e.no === 0)); assert.equal(h.prey.length, 0); assert.equal(h.bags.length, 1); assert.equal(h.left, P.DAILY, '줍기 전에는 세지 않는다');
  P.walkTo(h, h.bags[0].x, h.bags[0].z); const bag = run(h, 6).find((e) => e.type === 'bag'); assert.deepEqual([bag.no, bag.who], [0, 'hare']); assert.equal(h.left, P.DAILY - 1); assert.equal(h.bags.length, 0);
});
test('사슴은 가장자리를 맞으면 스치고 달아나며 붉은 잎을 남긴다. 크게 벗어나면 빗나간다', () => {
  const a = scene('stag', { d: 5 }), got = shoot(a.h, a.p, 0.45); assert.ok(got.some((e) => e.type === 'graze'), JSON.stringify(got)); assert.ok(a.p.hurt); run(a.h, 2); assert.ok(a.h.leaves.length > 0); assert.equal(a.h.bags.length, 0);
  const b = scene('hare', { d: 7 }), miss = shoot(b.h, b.p, 0.62); assert.ok(miss.some((e) => e.type === 'miss')); assert.equal(b.h.prey.length, 1);
});
test('나무가 사이에 있으면 화살이 나무에 박힌다', () => {
  const { h, p } = scene('hare', { d: 5 }), q = P.TRUNKS.find((t) => Math.hypot(t.x, t.z) < 15 && !P.TRUNKS.some((o) => o !== t && far(o, t) < 3)); Object.assign(h.self, { x: q.x, z: q.z + 2.2 }); Object.assign(p, { x: q.x, z: q.z - 2.2 }); assert.ok(P.trunkBetween(h.self.x, h.self.z, p.x, p.z));
  const got = shoot(h, p, 0.02); assert.ok(got.some((e) => e.type === 'miss' && e.wood)); assert.equal(h.prey.length, 1);
});
test('들머리에서 보이는 발자국이 가까운 짐승에게 이어지고, 문에 가리지 않는 자리에서 시작한다', () => {
  for (const day of days.slice(0, 20)) { const h = P.startHunt({ day, random: seededRandom(3) }); assert.ok(h.self.z < P.GATE.z - 2, day); assert.ok(h.prints.some((q) => q.z > P.GATE.z - 6 && Math.abs(q.x) < 3), day); }
});
test('빗나간 까닭과 놀란 까닭을 함께 알린다', () => {
  const miss = (t) => { const { h, p } = scene('hare', { d: 5 }); P.pull(h, 0); h.bow.t = t; P.loose(h); h.arrow.to.x = p.x + 5; return run(h, 1.2).find((e) => e.type === 'miss'); };
  assert.equal(miss(P.PULL + 0.1).tired, false); assert.equal(miss(P.PULL + 0.1).draw, 1); assert.ok(miss(0.5).draw < 0.9); assert.equal(miss(P.STEADY + 1).tired, true);
  const { h, p } = scene('hare', { d: 7 }); p.face = 0; h.wind = { x: 0, z: 1 }; P.walkTo(h, h.self.x, h.self.z - 6, 'run'); const flee = run(h, 3).find((e) => e.type === 'flee'); assert.ok(['ear', 'eye', 'nose'].includes(flee?.why), flee?.why);
});
test('지켜보기: 한 모습을 이어서 보면 알리고, 새끼 곁의 사슴도 볼 수 있다. 걸으면 그만둔다', () => {
  const { h } = scene('hare', { d: 6 }); assert.equal(P.look(h, 0), ''); const got = run(h, P.WATCH + 0.4); assert.deepEqual(got.filter((e) => e.type === 'seen').map((e) => [e.id, e.pose]), [['hare', 'graze']]); P.walkTo(h, h.self.x + 1, h.self.z); assert.equal(h.watch, null);
  const doe = scene('doe', { d: 6, safe: true }); doe.h.prey.push({ ...doe.p, no: 1, who: 'fawn', x: doe.p.x + 1, home: { ...doe.p.home } }); P.look(doe.h, 0); assert.ok(run(doe.h, P.WATCH + 0.4).some((e) => e.type === 'seen' && e.pose === 'fawn'));
  const away = scene('hare', { d: P.WATCH_RANGE + 1 }); assert.ok(P.look(away.h, 0));
});
test('가만히 있으면 짐승이 놀라지 않고, 오래 있어도 숲을 벗어나거나 멈추지 않는다', () => {
  for (const day of days.slice(0, 12)) { const h = P.startHunt({ day, random: seededRandom(5) }); run(h, 60); for (const p of h.prey) { assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z)); assert.ok(p.state === 'calm' || p.state === 'look', p.state); assert.ok(Math.hypot(p.x, p.z) < P.FIELD + 0.5); } assert.ok(h.prints.length <= 320); }
});
test('오늘 이미 잡은 짐승은 나와 있지 않다', () => { const h = P.startHunt({ day: DAY, gone: [0, 2], left: 1 }); assert.ok(h.prey.every((p) => ![0, 2].includes(p.no))); assert.equal(h.left, 1); });
test('규칙 파일은 three.js 와 화면을 부르지 않는다', () => {
  for (const f of ['prey', 'hunt', 'hunt-art', 'deepwood', 'deepwood-play', 'entrance']) assert.doesNotMatch(readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8'), /from ['"]three|three\.js'|import\(/, f);
  assert.doesNotMatch(readFileSync(new URL('../src/hunt-play.js', import.meta.url), 'utf8'), /from ['"]three/);
});
