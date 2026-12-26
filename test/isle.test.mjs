// 조개섬과 동굴의 규칙(17단계). 길의 모양, 등불, 캐기, 남기기, 만들기, 저장, 벽 두드리기
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, GATE, LIGHT, DEPTH, FIND_ORDER, FINDS, ISLE_MAKE_ORDER, caveOfDay, caveFor, backOf, windy, levelOf, createIsleState, createIsleStore, createIsleSaver, createIsleBook, parseIsle, serializeIsle, validate, apply, inverseOf,
  lightLeft, isleLeft, roomFind, isLeft, isleMakeCheck, foundCount, seenIn, startTap, tapWall, tapNext, tapYield, tapBonus, ISLE_MAKES, findUse, TAP, ISLE_KEY, NEEDS_TAP, YIELD } from '../src/isle.js';
import { seasonOfDay } from '../src/season.js';

const D = '2026-12-24', NEXT = '2026-12-25', WEEK = '2026-12-28';
const run = (state, ...cmds) => cmds.reduce((s, c) => { const r = validate(s, c); assert.ok(r.ok, `${JSON.stringify(c)} ${r.reason}`); return apply(s, c); }, state);
const pathTo = (cave) => { const out = ['deep']; while (out[0] !== GATE) out.unshift(backOf(cave, out[0])[0]); return out.slice(1); };
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('동굴은 한 주에 하나이고 계절과 같은 날에 바뀐다', () => {
  for (let i = 0; i < 60; i++) { const a = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10), b = new Date(Date.UTC(2026, 11, 2 + i)).toISOString().slice(0, 10), n = Math.round(Date.parse(a) / 86400000); assert.equal(caveOfDay(a) !== caveOfDay(b), seasonOfDay(n).id !== seasonOfDay(n + 1).id); }
});
test('어느 동굴이든 모든 방에 닿고, 깊은 방은 네 방째이며, 갈림길마다 바람을 가릴 수 있다', () => {
  let alike = 0; const ways = new Set();
  for (let no = 2900; no < 3300; no++) {
    const cave = caveFor(no); ways.add(cave.way);
    const seen = new Set([GATE]), queue = [GATE]; while (queue.length) for (const next of cave.exits[queue.shift()]) if (!seen.has(next)) { assert.equal(levelOf(next) > 0, true); seen.add(next); queue.push(next); }
    assert.equal(seen.size, ROOMS.length + 1); assert.equal(pathTo(cave).length, DEPTH); assert.ok(DEPTH < LIGHT);
    for (const [from, to] of Object.entries(cave.exits)) { assert.ok(to.length <= 2); for (const t of to) assert.equal(levelOf(t), levelOf(from) + 1); if (to.length === 2 && cave.kinds[to[0]] === cave.kinds[to[1]]) alike++; }
    assert.ok(windy(cave, GATE)); assert.deepEqual(Object.values(cave.kinds).sort(), ['crystal', 'crystal', 'crystal', 'fossil', 'fossil', 'moss', 'moss', 'pearl', 'star']);
  }
  assert.equal(ways.size, 3); assert.equal(alike, 0, '갈림길의 두 길은 서로 다른 것을 보인다');
  assert.equal(caveFor(3000), caveFor(3000));
});
test('등불 하나로 하루 다섯 방. 이어진 방만 가고, 밝힌 방은 다시 드나든다. 다음 날에는 새 등불이다', () => {
  const cave = caveFor(caveOfDay(D)), way = pathTo(cave); let s = createIsleState();
  assert.equal(validate(s, { type: 'enter', room: way[1], day: D }).ok, false, '건너뛰지 못한다');
  s = run(s, ...way.map((room) => ({ type: 'enter', room, day: D }))); assert.equal(lightLeft(s, D), 1);
  s = run(s, { type: 'enter', room: way[0], day: D }); assert.equal(lightLeft(s, D), 1, '밝힌 방은 등불을 쓰지 않는다');
  const other = way[0] === 'a1' ? 'a2' : 'a1'; s = run(s, { type: 'enter', room: other, day: D }); assert.equal(lightLeft(s, D), 0);
  const more = cave.exits[other].find((r) => !s.lit.includes(r)); if (more) assert.equal(validate(s, { type: 'enter', room: more, day: D }).dark, true);
  assert.equal(lightLeft(s, NEXT), LIGHT); s = run(s, { type: 'enter', room: way[0], day: NEXT }); assert.equal(s.seen.length, LIGHT, '지도는 남는다'); assert.deepEqual(s.lit, [way[0]]);
  const w = run(s, { type: 'enter', room: 'a1', day: WEEK }); assert.deepEqual(seenIn(w, caveOfDay(WEEK)), ['a1'], '계절이 바뀌면 지도도 새로 그린다'); assert.deepEqual(seenIn(w, caveOfDay(D)), []);
});
test('밝힌 방에서 하루 한 번 캔다. 별돌은 동굴 하나에 하나다', () => {
  const cave = caveFor(caveOfDay(D)), way = pathTo(cave); let s = createIsleState();
  assert.equal(validate(s, { type: 'take', room: way[0], day: D, n: 1 }).ok, false);
  s = run(s, ...way.map((room) => ({ type: 'enter', room, day: D })));
  const kind = cave.kinds[way[0]]; assert.equal(validate(s, { type: 'take', room: way[0], day: D, n: YIELD[kind][1] + 1 }).ok, false);
  s = run(s, { type: 'take', room: way[0], day: D, n: YIELD[kind][1] }); assert.equal(foundCount(s, kind), YIELD[kind][1]); assert.equal(validate(s, { type: 'take', room: way[0], day: D, n: YIELD[kind][0] }).again, true);
  s = run(s, { type: 'take', room: 'deep', day: D, n: 1 }); assert.equal(foundCount(s, 'star'), 1);
  s = run(s, ...way.map((room) => ({ type: 'enter', room, day: NEXT }))); assert.equal(roomFind(s, 'deep', NEXT), null); assert.equal(roomFind(s, way[0], NEXT), kind); assert.equal(validate(s, { type: 'take', room: 'deep', day: NEXT, n: 1 }).ok, false);
});
test('소라 껍데기 셋, 마을에 남기기, 만들기. 가진 것보다 더 쓰지 못한다', () => {
  let s = run(createIsleState(), ...[0, 1, 2].map((spot) => ({ type: 'shell', spot, day: D }))); assert.equal(isleLeft(s, 'shell'), 3); assert.equal(validate(s, { type: 'shell', spot: 0, day: D }).again, true); assert.equal(validate(s, { type: 'shell', spot: 3, day: D }).ok, false);
  assert.equal(isleMakeCheck(createIsleState(), 'pearl_box').reason, '진주 2알, 소라 껍데기 1개가 모자랍니다 · 조개섬에서 찾습니다'); assert.equal(isleMakeCheck(s, 'shell_chime').reason, '소라 껍데기가 1개 모자랍니다 · 조개섬에서 찾습니다');
  s = run(s, { type: 'leave', id: 'shell', day: D }); assert.ok(isLeft(s, 'shell')); assert.equal(isleLeft(s, 'shell'), 2); assert.equal(validate(s, { type: 'leave', id: 'shell', day: D }).again, true); assert.equal(validate(s, { type: 'leave', id: 'star', day: D }).reason, '별돌이 없습니다');
  s = run(s, { type: 'shell', spot: 0, day: NEXT }, { type: 'shell', spot: 1, day: NEXT }, { type: 'make', item: 'shell_chime' }); assert.equal(isleLeft(s, 'shell'), 0); assert.equal(validate(s, { type: 'make', item: 'shell_chime' }).ok, false);
});
test('어느 명령이든 되돌리면 그 전과 같다. 받은 상태는 고치지 않는다', () => {
  let s = createIsleState(); const cave = caveFor(caveOfDay(D)), way = pathTo(cave);
  const cmds = [{ type: 'shell', spot: 1, day: D }, ...way.flatMap((room) => [{ type: 'enter', room, day: D }, { type: 'take', room, day: D, n: YIELD[cave.kinds[room]][0] }]), { type: 'leave', id: 'star', day: D }, { type: 'enter', room: 'a1', day: WEEK }];
  for (const c of cmds) { const before = JSON.stringify(s), inv = inverseOf(s), next = run(s, c); assert.equal(JSON.stringify(s), before); assert.equal(validate(next, inv).ok, true); assert.equal(JSON.stringify(apply(next, inv)), before); s = next; }
});
test('무작위로 만 번 해도 가진 수가 어긋나지 않고, 저장했다 읽으면 같다', () => {
  let seed = 7, s = createIsleState(); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), any = (l) => l[Math.floor(rnd() * l.length)]; let ok = 0;
  for (let i = 0; i < 10000; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + Math.floor(i / 40))).toISOString().slice(0, 10);
    const c = any([{ type: 'enter', room: any(ROOMS), day }, { type: 'take', room: any(ROOMS), day, n: any([1, 2]) }, { type: 'shell', spot: any([0, 1, 2]), day }, { type: 'leave', id: any(FIND_ORDER), day }, { type: 'make', item: any(ISLE_MAKE_ORDER) }]);
    if (validate(s, c).ok) { s = apply(s, c); ok++; } for (const id of FIND_ORDER) assert.ok(isleLeft(s, id) >= 0);
  }
  assert.ok(ok > 1500); for (const id of FIND_ORDER) assert.ok(foundCount(s, id) > 0, id);
  const back = parseIsle(serializeIsle(s)); assert.equal(back.dropped, 0); assert.deepEqual(back.state, s);
});
test('망가진 항목은 그것만 빼고 읽고 원문을 남긴다. 더 새로운 판은 덮어쓰지 않는다', () => {
  const st = memory(), good = { ...JSON.parse(serializeIsle(run(createIsleState(), { type: 'shell', spot: 0, day: D }))) };
  st.setItem(ISLE_KEY, JSON.stringify({ ...good, made: { shell_chime: 3, nope: 1 }, left: { star: D }, lit: ['zz'] }));
  const r = createIsleSaver(st).load(); assert.equal(r.ok, true); assert.equal(r.dropped, 4); assert.equal(foundCount(r.state, 'shell'), 1); assert.ok(st.getItem(`${ISLE_KEY}:dropped`));
  st.setItem(ISLE_KEY, JSON.stringify({ format: 'isle-log', version: 99 })); const saver = createIsleSaver(st); assert.equal(saver.load().newer, true); assert.equal(saver.save(createIsleState()), false); assert.equal(saver.newerStored(), true);
  for (const t of ['', '{', '[]', 'null', '{"format":"isle-log"}']) assert.equal(parseIsle(t).ok, false);
});
test('두 화면이 함께 적어도 서로의 것을 지우지 않는다. 쓰지 못하면 되돌린다', async () => {
  const st = memory(), a = createIsleBook(st, null), b = createIsleBook(st, null);
  assert.equal((await a.record({ type: 'shell', spot: 0, day: D })).ok, true); assert.equal((await b.record({ type: 'shell', spot: 1, day: D })).ok, true); a.reload(); assert.equal(foundCount(a.store.state, 'shell'), 2);
  assert.equal((await a.record({ type: 'shell', spot: 1, day: D })).again, true);
  st.setItem = () => { throw new Error('가득 참'); }; const r = await a.record({ type: 'shell', spot: 2, day: D }); assert.equal(r.ok, false); assert.equal(foundCount(a.store.state, 'shell'), 2);
});
test('벽 두드리기: 가까울수록 크게 울리고, 못 찾는 일이 없고, 단추만 눌러도 네 번 안에 찾는다', () => {
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let slow = 0;
  for (let i = 0; i < 400; i++) {
    let s = startTap(rnd); while (!s.done) { const p = tapNext(s), next = tapWall(s, p.x, p.y); if (s.taps.length) assert.ok(next.taps.at(-1).heat >= s.taps.at(-1).heat); s = next; } if (s.taps.length > TAP.good) slow++;
    let w = startTap(rnd), n = 0; while (!w.done) { w = tapWall(w, 0, 0); n++; } assert.ok(n <= TAP.last); assert.equal(tapYield(w, 'crystal'), n <= TAP.good ? 2 : 1);
  }
  assert.equal(slow, 0); const s = startTap(rnd); assert.equal(tapWall(s, 2, 0), s); assert.deepEqual(NEEDS_TAP, ['crystal', 'fossil', 'star']); for (const id of FIND_ORDER) assert.ok(FINDS[id].label && YIELD[id][0] >= 1);
});
test('점은 네 번 안에 찾으면 더 얻는 것에만 보이고, 찾는 것마다 쓸 곳을 한마디로 말한다', () => {
  assert.deepEqual(NEEDS_TAP.filter(tapBonus), ['crystal', 'fossil']);
  for (const id of FIND_ORDER) assert.match(findUse(id), id === 'star' ? /돌단/ : /작업대/); assert.match(findUse('star', true), /장터/);
  const used = new Set(Object.values(ISLE_MAKES).flatMap((m) => Object.keys(m.cost))); for (const id of FIND_ORDER) assert.equal(used.has(id), id !== 'star', id);
});
