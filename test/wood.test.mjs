import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../src/wood.js';
import * as M from '../src/shade.js';
import { seededRandom } from '../src/forest.js';
import { PALS } from '../src/wood-play.js';
import { NEIGHBOR_IDS } from '../src/gifts.js';

const DAY = '2026-12-24', NEXT = '2026-12-25', LATER = '2027-01-04';
const go = (s, cmd) => { const c = W.validate(s, cmd); assert.equal(c.ok, true, c.reason); const next = W.apply(s, cmd), back = W.inverseOf(s); assert.equal(W.validate(next, back).ok, true); assert.deepEqual(W.apply(next, back), s, '되돌리면 그 전과 같다'); return next; };
const rich = (found) => ({ ...W.createWoodState(), found });

test('그늘숲: 빈터는 다섯이고 날마다 바뀌며 가장 깊은 곳은 늘 큰뿔 그늘이다', () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) { const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10), wood = W.woodOfDay(day); assert.equal(wood.length, W.GLADES); assert.deepEqual(wood[4], ['stag']); assert.ok(wood.flat().every((id) => M.KINDS[id])); assert.deepEqual(wood, W.woodOfDay(day)); seen.add(JSON.stringify(wood)); }
  assert.ok(seen.size > 15); assert.throws(() => W.woodOfDay('어제'));
});
test('그늘숲: 흩으면 조각, 달래면 실을 얻고 하루에 한 번이다', () => {
  let s = go(W.createWoodState(), { type: 'meet', day: DAY, glade: 0, no: 0, how: 'gone' }); assert.deepEqual(s.found, { shard: 1 });
  assert.equal(W.validate(s, { type: 'meet', day: DAY, glade: 0, no: 0, how: 'friend' }).ok, false);
  s = go(s, { type: 'meet', day: NEXT, glade: 0, no: 0, how: 'friend' }); assert.deepEqual(s.found, { shard: 1, thread: 1 }); assert.deepEqual(s.taken, ['0:0']);
  assert.equal(W.validate(s, { type: 'meet', day: DAY, glade: 1, no: 0, how: 'gone' }).ok, false, '지난 날로는 적지 않는다');
  for (const bad of [{ glade: 5, no: 0 }, { glade: 0, no: 3 }, { glade: '0', no: 0 }, { glade: 0, no: 0, how: 'hit' }, { glade: 0, no: 0, day: 'x' }]) assert.equal(W.validate(W.createWoodState(), { type: 'meet', day: DAY, how: 'gone', ...bad }).ok, false);
});
test('그늘숲: 별뿔은 한 계절에 하나다', () => {
  let s = go(W.createWoodState(), { type: 'meet', day: DAY, glade: 4, no: 0, how: 'gone' }); assert.deepEqual(s.found, { shard: 3, horn: 1 });
  s = go(s, { type: 'meet', day: NEXT, glade: 4, no: 0, how: 'friend' }); assert.deepEqual(s.found, { shard: 3, thread: 3, horn: 1 });
  s = go(s, { type: 'meet', day: LATER, glade: 4, no: 0, how: 'friend' }); assert.equal(s.found.horn, 2); assert.equal(W.metCount(s, 'stag'), 3);
});
test('그늘숲: 도구는 두 번까지 고치고 드는 것이 모자라면 못 고친다', () => {
  let s = rich({ shard: 13 }); assert.equal(W.gearCheck(s, 'bell').ok, false); assert.equal(W.gearCheck(s, 'toString').ok, false);
  s = go(s, { type: 'gear', id: 'lamp' }); assert.equal(W.woodLeft(s, 'shard'), 9); s = go(s, { type: 'gear', id: 'lamp' }); assert.equal(W.woodLeft(s, 'shard'), 0); assert.equal(W.gearCheck({ ...s, found: { shard: 99 } }, 'lamp').ok, false);
  // 등불만 쓰거나 방울만 쓰는 사람도 제 도구를 끝까지 고친다
  for (const [id, find] of [['lamp', 'shard'], ['bell', 'thread']]) assert.ok(W.GEARS[id].steps.every((c) => Object.keys(c).join() === find));
});
test('그늘숲: 만들면 드는 만큼 줄고, 기록을 되읽어도 같다', () => {
  let s = rich({ shard: 5, thread: 4, horn: 1 }); for (const item of W.WOOD_MAKE_ORDER) s = go(s, { type: 'make', item }); assert.deepEqual([W.woodLeft(s, 'shard'), W.woodLeft(s, 'thread'), W.woodLeft(s, 'horn')], [1, 0, 0]); assert.equal(W.woodMakeCheck(s, 'horn_stand').ok, false);
  assert.deepEqual(W.parseWood(W.serializeWood(s)), { ok: true, state: s, dropped: 0 });
});
test('그늘숲: 깨진 기록은 맞는 것만 남기고, 새 판은 읽지 않는다', () => {
  for (const bad of ['', '{', 'null', '[]', '{"format":"isle-log","version":1}']) assert.equal(W.parseWood(bad).ok, false);
  assert.equal(W.parseWood(JSON.stringify({ format: 'wood-log', version: W.WOOD_VERSION + 1 })).newer, true);
  const r = W.parseWood(JSON.stringify({ format: 'wood-log', version: 1, day: 'x', taken: ['9:9'], met: { hare: { gone: 1, friend: 0, first: DAY }, toString: 3 }, found: { shard: 5, gold: 3 }, gear: { lamp: 2, bell: 1 }, made: { shade_lantern: 2 }, horn: 'a' }));
  assert.equal(r.ok, true); assert.deepEqual(r.state, { ...W.createWoodState(), met: { hare: { gone: 1, friend: 0, first: DAY } }, found: { shard: 5 }, gear: { lamp: 1 } }); assert.ok(r.dropped >= 6);
});
test('그늘숲: 두 탭이 번갈아 적어도 잃지 않고, 못 적으면 그대로다', async () => {
  const data = new Map(), storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { if (storage.full) throw new Error('full'); data.set(k, v); } };
  const a = W.createWoodBook(storage, null), b = W.createWoodBook(storage, null);
  await a.record({ type: 'meet', day: DAY, glade: 0, no: 0, how: 'gone' }); await b.record({ type: 'meet', day: DAY, glade: 1, no: 0, how: 'friend' }); a.reload(); assert.deepEqual(a.state.found, { shard: 1, thread: 1 });
  storage.full = true; assert.equal((await a.record({ type: 'meet', day: DAY, glade: 4, no: 0, how: 'gone' })).ok, false); assert.deepEqual(a.state.found, { shard: 1, thread: 1 });
  storage.full = false; data.set(W.WOOD_KEY, JSON.stringify({ format: 'wood-log', version: 9 })); assert.equal((await a.record({ type: 'meet', day: DAY, glade: 4, no: 0, how: 'gone' })).ok, false); assert.equal(JSON.parse(data.get(W.WOOD_KEY)).version, 9);
});

// 손을 흉내 낸다. lamp: 비킨 뒤 비춘다. bell: 때를 기다려 울린다. mash: 등불만 쉬지 않고 누른다. still: 아무것도 하지 않는다
function play(foes, style, seed, { react = 0.45, jitter = 0.12, gear = {}, max = 90, friend = null } = {}) {
  const r = seededRandom(seed), m = M.startMeet({ foes, gear, friend, random: r }); let plan = null, next = 0;
  while (!m.over && m.time < max) {
    M.stepMeet(m, 0.033); const far = (f) => Math.hypot(f.x - m.self.x, f.z - m.self.z);
    for (const e of m.events) {
      if (e.type === 'tell' || e.type === 'trick') { const T = M.KINDS[m.foes[e.no].id].tell, j = (r() - 0.5) * 2 * jitter; if (style === 'bell') plan = { at: m.time + T - 0.17 + j, act: 'ring', no: e.no }; else if (style === 'lamp') plan = { at: m.time + react + j, act: 'dodge', no: e.no }; }
      if (e.type === 'dazed' && style === 'lamp') plan = { at: m.time + 0.3, act: 'shine', no: e.no };
    }
    m.events.length = 0; const near = M.nearest(m); if (!near) continue;
    if (style === 'mash' && m.self.rest <= 0) { if (far(near) < 3.4) M.shine(m); else if (m.time > next) { M.walkTo(m, near.x, near.z); next = m.time + 0.3; } }
    if (plan && m.time >= plan.at) {
      const f = m.foes[plan.no]; if (f.done) plan = null; else if (plan.act === 'ring') { M.ring(m); plan = null; } else if (plan.act === 'dodge') { M.sidestep(m); plan = null; } else if (f.state !== 'dazed') plan = null; else if (far(f) < 3.4) M.shine(m, f.no); else if (m.time > next) { M.walkTo(m, f.x, f.z); next = m.time + 0.2; }
    }
    if (style === 'bell' && !plan && m.time > next) { if (far(near) > 3) M.walkTo(m, near.x * 0.6 + m.self.x * 0.4, near.z * 0.6 + m.self.z * 0.4); next = m.time + 0.6; }
  }
  return { won: m.over === 'clear', out: m.over === 'out', hits: m.hits, time: m.time, flame: m.flame, how: m.foes.map((f) => f.done) };
}
const many = (foes, style, opt) => { const list = Array.from({ length: 80 }, (_, i) => play(foes, style, i + 1, opt)); return { won: list.filter((o) => o.won).length / 80, hits: list.reduce((a, o) => a + o.hits, 0) / 80, time: list.reduce((a, o) => a + o.time, 0) / 80, flame: list.reduce((a, o) => a + o.flame, 0) / 80, how: list.flatMap((o) => o.how) }; };
const SETS = [['hare'], ['hare', 'hare'], ['boar'], ['fox'], ['owl', 'hare'], ['fox', 'boar'], ['hare', 'hare', 'owl'], ['stag']];
test('마주하기: 비킨 뒤 비추는 길과 때맞춰 울리는 길 모두로 끝까지 간다', () => {
  for (const foes of SETS) { const lamp = many(foes, 'lamp'), bell = many(foes, 'bell'); assert.ok(lamp.won > 0.95 && lamp.hits < 0.6, `등불 ${foes} ${JSON.stringify([lamp.won, lamp.hits])}`); assert.ok(bell.won > 0.9, `방울 ${foes} ${bell.won}`); assert.ok(lamp.how.filter(Boolean).every((h) => h === 'gone') && bell.how.filter(Boolean).every((h) => h === 'friend')); }
});
test('마주하기: 보지 않고 등불만 누르면 깊은 곳에서는 통하지 않는다', () => { assert.ok(many(['stag'], 'mash').won < 0.3); assert.ok(many(['fox', 'boar'], 'mash').hits > 2); });
test('마주하기: 가만히 있으면 불씨가 꺼져 숲 어귀로 돌아간다', () => { assert.ok(play(['hare'], 'still', 3).out); });
test('마주하기: 고친 방울은 서툰 손에도 더 자주 통한다', () => { const slow = { jitter: 0.25 }; assert.ok(many(['owl', 'hare'], 'bell', { ...slow, gear: { bell: 2 } }).won > many(['owl', 'hare'], 'bell', slow).won + 0.05); });
test('마주하기: 함께 온 주민은 저마다 다르게 돕는다', () => {
  const foes = ['fox', 'boar'], alone = many(foes, 'lamp', { jitter: 0.3 }), lamp = many(foes, 'lamp', { jitter: 0.3, friend: 'lamp' }), slow = { jitter: 0.25 };
  assert.ok(lamp.time < alone.time * 0.92, `함께 비추면 빨리 끝난다 ${lamp.time} ${alone.time}`);
  assert.ok(many(['owl', 'hare'], 'bell', { ...slow, friend: 'bell' }).won > many(['owl', 'hare'], 'bell', slow).won + 0.05, '방울이 더 자주 통한다');
  // 불씨: 빈터마다 한 번만, 조금 뒤에 되살린다. 다 꺼지면 되살리지 않는다
  const m = M.startMeet({ foes: ['boar'], friend: 'ember' }), f = m.foes[0], hold = (sec) => { for (let i = 0; i < sec / 0.033; i++) { f.state = 'dazed'; f.t = 0; M.stepMeet(m, 0.033); } }; hold(5); assert.equal(m.flame, M.FLAME);
  m.flame = 2; m.hits = 2; m.friend.rest = M.PAL.ember.after; hold(1); assert.equal(m.flame, 2); hold(2); assert.equal(m.flame, 3); assert.ok(m.events.some((e) => e.type === 'ember' && e.flame === 3)); hold(8); assert.equal(m.flame, 3);
  assert.equal(play(['hare'], 'still', 3, { friend: 'ember' }).out, true, '가만히 있으면 되살려도 꺼진다'); assert.equal(f.left, M.KINDS.boar.need, '불씨를 돌보는 주민은 비추지 않는다');
  // 정말 맞아서 시작되는 되살리기: 그늘 셋에게 연달아 맞아도 꺼지기 전에 한 번은 돕는다
  for (let i = 0; i < 40; i++) { const q = M.startMeet({ foes: ['fox', 'owl', 'boar'], friend: 'ember', random: seededRandom(i + 1) }); while (!q.over && q.time < 90) M.stepMeet(q, 0.033); assert.equal(q.over, 'out'); assert.equal(q.friend.spare, 0, `${i}번째 판에서 돕지 못했다`); }
  // 기다리는 동안 빈터가 끝나면 그때 되살린다
  { const q = M.startMeet({ foes: ['hare'], friend: 'ember', random: seededRandom(1) }), h = q.foes[0]; while (!q.hits) M.stepMeet(q, 0.033); while (h.state !== 'dazed') M.stepMeet(q, 0.033); h.left = 1; q.events.length = 0; M.shine(q, 0); assert.deepEqual([q.over, q.flame, q.friend.spare], ['clear', M.FLAME, 0]); assert.ok(q.events.findIndex((e) => e.type === 'ember') < q.events.findIndex((e) => e.type === 'clear')); }
  // 방울: 두드리기만 해서는 고친 방울과 보름이 함께여도 숲을 다 깨지 못한다(울릴 때가 다시 울리는 시간보다 넉넉히 짧다)
  for (const bell of [0, 1, 2]) { const q = M.startMeet({ foes: ['hare'], gear: { bell }, friend: 'bell' }), h = q.foes[0], t = M.KINDS.hare.tell; h.state = 'tell'; h.feint = false; let open = 0; for (h.t = 0; h.t < t; h.t += 0.01) if (M.ringTime(q, h)) open += 0.01; assert.ok(open <= M.GEAR.bell.rest * 0.8 && open >= M.GEAR.bell.open[bell], `${bell}단 ${open}`); }
  for (const help of Object.keys(M.PAL)) for (const set of SETS) assert.ok(many(set, 'lamp', { friend: help }).won > 0.95, `${help} ${set}`);
});
test('마주하기: 선 자리로 곧장 덮쳐도 맞은 뒤 한자리에 겹치지 않는다', () => {
  // 시작 자리와 빈터의 끝을 돌며 맞아 본다. 끝에서는 밖으로 밀 수 없어 둘레로 밀린다
  for (const id of ['hare', 'owl', 'boar', 'fox', 'stag']) for (let i = 0; i < 40; i++) { const m = M.startMeet({ foes: [id], random: seededRandom(i + 1) }), f = m.foes[0]; if (i) { const a = i * 0.4, R = i % 2 ? 5.85 : 2; Object.assign(m.self, { x: Math.sin(a) * R, z: Math.cos(a) * R }); } while (!m.hits && m.time < 40) M.stepMeet(m, 0.033); while (f.state === 'strike') M.stepMeet(m, 0.033); assert.equal(m.hits, 1, id); assert.ok(Math.hypot(m.self.x - f.x, m.self.z - f.z) > M.KINDS[id].size + 0.5, `${id} ${i} ${Math.hypot(m.self.x - f.x, m.self.z - f.z)}`); assert.ok(Math.hypot(m.self.x, m.self.z) <= M.FIELD); }
});
test('마주하기: 닿지 않는 곳에서 울린 방울은 멀다고 알린다', () => {
  const m = M.startMeet({ foes: ['boar'] }), f = m.foes[0]; Object.assign(m.self, { x: 0, z: 5 }); Object.assign(f, { x: 0, z: -0.4, state: 'tell', t: M.KINDS.boar.tell - 0.1 }); assert.ok(M.ringTime(m, f) && !M.bellReach(m, f)); M.ring(m); const e = m.events.find((q) => q.type === 'ring'); assert.deepEqual([e.hit, e.early, e.far], [0, 0, 1]);
});
test('마주하기: 처음 만나는 사람에게는 첫 그늘이 더 기다려 준다', () => {
  const first = (ease) => { const m = M.startMeet({ foes: ['hare'], ease, random: seededRandom(4) }); while (!m.events.some((e) => e.type === 'tell')) M.stepMeet(m, 0.033); return m.time; }; assert.ok(first(2.4) - first(0) > 2);
});
test('마주하기: 누구도 빈터 밖으로 나가지 않고, 한꺼번에 덤비지 않는다', () => {
  const m = M.startMeet({ foes: ['fox', 'boar', 'owl'], friend: 'lamp', random: seededRandom(5) }), r = seededRandom(9);
  for (let i = 0; i < 1500; i++) { if (i % 11 === 0) M.walkTo(m, (r() - 0.5) * 20, (r() - 0.5) * 20); m.flame = 4; M.stepMeet(m, 0.033); for (const q of [m.self, ...m.foes]) assert.ok(Math.hypot(q.x, q.z) <= M.FIELD + 1e-6 && Number.isFinite(q.x)); assert.ok(m.foes.filter((f) => ['tell', 'strike'].includes(f.state)).length <= 1); }
});
test('마주하기: 모두 보낸 뒤에도 둘레를 걷고, 불씨가 다 꺼지면 멈춘다', () => {
  const m = M.startMeet({ foes: ['hare'] }), f = m.foes[0]; Object.assign(f, { state: 'dazed', t: 0, left: 1, x: 0, z: 2.6 }); M.shine(m); assert.equal(m.over, 'clear');
  assert.equal(M.walkTo(m, 2.5, 1), true); for (let i = 0; i < 60; i++) M.stepMeet(m, 0.033); assert.ok(Math.hypot(m.self.x - 2.5, m.self.z - 1) < 0.05); assert.equal(m.over, 'clear'); assert.ok(f.t > 1);
  m.over = 'out'; assert.equal(M.walkTo(m, 0, 0), false);
});
test('마주하기: 큰뿔 그늘에 바짝 붙어 있어도 비키기 한 번이면 둘레치기를 벗어난다', () => {
  let hits = 0, seen = 0; const r = seededRandom(7);
  for (let n = 0; n < 300; n++) {
    const m = M.startMeet({ foes: ['stag'], random: r }), f = m.foes[0], a = r() * 6.28, b = r() * 6.28, d = r() * 0.7, R = r() * 4; f.x = Math.sin(a) * R; f.z = Math.cos(a) * R; m.self.x = f.x + Math.sin(b) * d; m.self.z = f.z + Math.cos(b) * d; f.wait = 0;
    let moved = false; for (let i = 0; i < 60 && f.state !== 'dazed'; i++) { M.stepMeet(m, 0.033); if (f.state === 'tell' && f.t > 0.3 && !moved) { moved = true; M.sidestep(m); } } if (moved) { seen++; hits += m.hits; }
  }
  assert.ok(seen > 250 && hits / seen < 0.06, `${hits}/${seen}`);
});
test('그늘숲: 앞서 있던 시계가 돌아와도 갇히지 않고, 자정을 넘긴 옛 화면은 막는다', () => {
  const meet = (day) => ({ type: 'meet', day, glade: 0, no: 0, how: 'gone' }), ahead = W.apply(W.createWoodState(), meet('2027-06-01'));
  assert.ok(W.validate(ahead, meet(DAY)).ok); const now = W.apply(ahead, meet(DAY)); assert.deepEqual([now.day, now.taken], [DAY, ['0:0']]); assert.equal(W.validate(now, meet(DAY)).ok, false);
  const next = W.apply(W.createWoodState(), meet('2026-12-25')); assert.equal(W.validate(next, meet('2026-12-24')).ok, false);
});
test('그늘숲: 저장된 것을 읽지 못하면 덮어쓰지 않고, 알리다 던져도 두 번 적지 않는다', async () => {
  const data = new Map(), storage = { getItem: (k) => { if (storage.deny) throw new Error('거부'); return data.get(k) ?? null; }, setItem: (k, v) => data.set(k, v) }; data.set(W.WOOD_KEY, W.serializeWood({ ...W.createWoodState(), found: { shard: 99 } }));
  const book = W.createWoodBook(storage, null), before = data.get(W.WOOD_KEY); storage.deny = true; assert.equal((await book.record({ type: 'make', item: 'shade_lantern' })).ok, false); assert.equal(data.get(W.WOOD_KEY), before); storage.deny = false;
  const locked = W.createWoodBook(storage, { request: async (_, run) => run() }); let n = 0; locked.subscribe(() => { if (++n === 2) throw new Error('구독자'); }); await locked.record({ type: 'make', item: 'shade_lantern' }).catch(() => {}); assert.equal(JSON.parse(data.get(W.WOOD_KEY)).made.shade_lantern, 1);
});

test('모자란 까닭의 조사가 단위에 맞다', () => {
  const s = W.createWoodState(), why = (item) => W.woodMakeCheck(s, item).reason;
  for (const item of W.WOOD_MAKE_ORDER) assert.match(why(item), /(개가|가닥이) 필요합니다 · 그늘숲에서 얻습니다$/, why(item));
  assert.match(W.gearCheck(s, 'lamp').reason, /(개가|가닥이) 필요합니다$/);
});
test('함께 갈 수 있는 주민마다 돕는 법과 말이 있다', () => { for (const who of NEIGHBOR_IDS) { assert.ok(M.PAL[PALS[who]?.help], who); assert.ok(PALS[who].word, who); } assert.equal(new Set(NEIGHBOR_IDS.map((w) => PALS[w].help)).size, NEIGHBOR_IDS.length); });
