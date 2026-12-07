import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresence, readPresence, validate, apply, newSession, validSession, point, createClock, isFresh, friendStep, ownerOf, sayText,
  STALE_MS, SNAP_DISTANCE, SAY_MAX, PRESENCE_VERSION, PLACE_BOUNDS, PLACES, placeOf } from '../src/shelter-presence.js';
const A = 'ownerAa123456789', S = 'abcdefABCDEF', T = 'zzzzzz000000';
const start = () => createPresence(A, S, { x: 3.5, z: 0.5 });

test('화면 번호는 영숫자 12자이고 새로 만든 것도 그렇다', () => {
  assert.ok(validSession(newSession()));
  assert.ok(validSession(newSession(() => 0.999999999)));
  assert.equal(validSession('짧음'), false);
  assert.equal(validSession('abcdefABCDE!'), false);
});
test('자리는 쉼터 안으로 모으고 소수 둘째 자리까지만 쓴다', () => {
  assert.deepEqual(point(3.14159, -2), { x: 3.14, z: 0 });
  assert.deepEqual(point(99, 11.999), { x: 12, z: 12 });
});
test('처음 자리는 선 채로 시작한다', () => {
  const p = start();
  assert.deepEqual(p, { version: 3, uid: A, session: S, seq: 0, here: true, from: { x: 3.5, z: 0.5 }, to: { x: 3.5, z: 0.5 }, wave: 0, say: '', said: 0, clap: 0, sit: false });
  assert.throws(() => createPresence(A, 'x', { x: 1, z: 1 }));
  assert.throws(() => createPresence(A, S, { x: 13, z: 1 }));
});
test('명령마다 순번이 늘고 걷기·보정·손인사가 따로 적힌다', () => {
  let p = start();
  p = apply(p, { type: 'walk', from: { x: 3.5, z: 0.5 }, to: { x: 7.5, z: 6.5 } });
  assert.deepEqual([p.seq, p.from, p.to], [1, { x: 3.5, z: 0.5 }, { x: 7.5, z: 6.5 }]);
  p = apply(p, { type: 'wave' });
  assert.deepEqual([p.seq, p.wave, p.to], [2, 1, { x: 7.5, z: 6.5 }]);
  p = apply(p, { type: 'settle', at: { x: 6.5, z: 5.5 } });
  assert.deepEqual([p.seq, p.from, p.to], [3, { x: 6.5, z: 5.5 }, { x: 6.5, z: 5.5 }]);
  p = apply(p, { type: 'beat' });
  assert.deepEqual([p.seq, p.wave, p.to], [4, 1, { x: 6.5, z: 5.5 }]);
});
test('자리를 비운 동안은 걷기·손인사를 받지 않고 돌아오면 다시 받는다', () => {
  let p = apply(start(), { type: 'away' });
  assert.equal(p.here, false);
  for (const cmd of [{ type: 'walk', from: { x: 1, z: 1 }, to: { x: 2, z: 2 } }, { type: 'wave' }, { type: 'beat' }, { type: 'away' }, { type: 'settle', at: { x: 1, z: 1 } }])
    assert.equal(validate(p, cmd).ok, false, cmd.type);
  p = apply(p, { type: 'back', at: { x: 5.5, z: 5.5 } });
  assert.deepEqual([p.here, p.from, p.to, p.seq], [true, { x: 5.5, z: 5.5 }, { x: 5.5, z: 5.5 }, 2]);
  assert.equal(validate(p, { type: 'back', at: { x: 1, z: 1 } }).ok, false);
});
test('쉼터 밖 자리와 모르는 명령은 거절한다', () => {
  const p = start();
  assert.equal(validate(p, { type: 'walk', from: { x: 1, z: 1 }, to: { x: 12.5, z: 1 } }).ok, false);
  assert.equal(validate(p, { type: 'walk', from: { x: NaN, z: 1 }, to: { x: 2, z: 1 } }).ok, false);
  assert.equal(validate(p, { type: 'settle', at: { x: 1 } }).ok, false);
  assert.equal(validate(p, { type: 'jump' }).ok, false);
  assert.throws(() => apply(p, { type: 'jump' }));
});
test('읽은 문서는 엄격히 확인한다', () => {
  const p = apply(start(), { type: 'wave' });
  // 읽은 것에는 있는 곳이 붙는다. 판 3 까지의 문서는 쉼터에서 쓴 것이다
  assert.deepEqual(readPresence(JSON.parse(JSON.stringify(p))), { ...p, version: PRESENCE_VERSION, place: 'shelter' });
  for (const bad of [null, {}, { ...p, extra: 1 }, { ...p, version: 4 }, { ...p, version: 2 }, { ...p, version: 1 }, { ...p, session: 'x' }, { ...p, seq: 1.5 }, { ...p, seq: -1 },
    { ...p, wave: '1' }, { ...p, here: 1 }, { ...p, to: { x: 1, z: 13 } }, { ...p, from: { x: 1, z: 1, y: 0 } }, { ...p, uid: '' },
    { ...p, say: 3 }, { ...p, said: -1 }, { ...p, said: 1.5 }, { ...p, clap: -1 }, { ...p, clap: 0.5 }, { ...p, clap: '1' }, { ...p, sit: 1 }, { ...p, sit: null }])
    assert.equal(readPresence(bad), null);
  const { wave, ...missing } = p;
  assert.equal(readPresence(missing), null);
});
test('말이 없던 판 1 문서는 말이 없는 것으로 읽는다', () => {
  const { say, said, clap, sit, ...bare } = apply(start(), { type: 'wave' });
  const old = { ...bare, version: 1 };
  assert.deepEqual(readPresence(old), { ...bare, version: PRESENCE_VERSION, say: '', said: 0, clap: 0, sit: false, place: 'shelter' });
  assert.equal(readPresence({ ...bare, version: 2 }), null);
});
test('몸짓이 없던 판 2 문서는 박수 0번, 서 있는 것으로 읽는다', () => {
  const { clap, sit, ...v2 } = apply(apply(start(), { type: 'wave' }), { type: 'say', text: '안녕' });
  assert.deepEqual(readPresence({ ...v2, version: 2 }), { ...v2, version: PRESENCE_VERSION, clap: 0, sit: false, place: 'shelter' });
  // 판 2 에 몸짓 칸이 섞였거나 판 3 에 몸짓 칸이 빠졌으면 받지 않는다
  assert.equal(readPresence({ ...v2, version: 2, clap: 0, sit: false }), null);
  assert.equal(readPresence({ ...v2, version: 3 }), null);
});
test('박수는 횟수만 늘고, 앉기는 그 자리에 앉아 걷기 시작하면 일어난다', () => {
  let p = apply(start(), { type: 'walk', from: { x: 3.5, z: 0.5 }, to: { x: 7.5, z: 6.5 } });
  p = apply(p, { type: 'clap' });
  assert.deepEqual([p.seq, p.clap, p.wave, p.to, p.sit], [2, 1, 0, { x: 7.5, z: 6.5 }, false]);
  assert.equal(validate(p, { type: 'stand' }).ok, false);
  assert.equal(validate(p, { type: 'sit', at: { x: 13, z: 1 } }).ok, false);
  p = apply(p, { type: 'sit', at: { x: 6.44, z: 5.5 } });
  assert.deepEqual([p.seq, p.sit, p.from, p.to], [3, true, { x: 6.44, z: 5.5 }, { x: 6.44, z: 5.5 }]);
  assert.equal(validate(p, { type: 'sit', at: { x: 6.5, z: 5.5 } }).ok, false);
  // 앉은 채로 박수, 손인사, 말, 생존 신호, 보정을 해도 앉아 있다
  for (const cmd of [{ type: 'clap' }, { type: 'wave' }, { type: 'say', text: '안녕' }, { type: 'beat' }, { type: 'settle', at: { x: 6.5, z: 5.5 } }]) p = apply(p, cmd);
  assert.deepEqual([p.sit, p.clap], [true, 2]);
  // 자리를 비웠다 돌아와도 앉아 있다. 비운 동안은 박수도 앉기도 받지 않는다
  p = apply(p, { type: 'away' });
  assert.equal(validate(p, { type: 'clap' }).ok, false);
  assert.equal(validate({ ...p, sit: false }, { type: 'sit', at: { x: 6.5, z: 5.5 } }).ok, false);
  p = apply(p, { type: 'back', at: { x: 6.5, z: 5.5 } });
  assert.equal(p.sit, true);
  const up = apply(p, { type: 'stand' });
  assert.deepEqual([up.sit, up.to], [false, { x: 6.5, z: 5.5 }]);
  assert.equal(apply(p, { type: 'walk', from: { x: 6.5, z: 5.5 }, to: { x: 2.5, z: 2.5 } }).sit, false);
});
test('규칙은 통과하지만 다듬지 않은 말이 와도 그 사람은 그대로 읽고 말만 다듬는다', () => {
  // 2026-12-06 GPT 검토: 규칙은 길이만 보는데 읽기는 다듬은 말만 받아, 앞뒤 빈칸이 있는 말을 쓴 친구가 통째로 사라졌다
  const p = apply(apply(start(), { type: 'walk', from: { x: 3.5, z: 0.5 }, to: { x: 6.5, z: 2.5 } }), { type: 'say', text: '안녕' });
  for (const [raw, clean] of [[' 두 칸 ', '두 칸'], ['줄\n바꿈', '줄 바꿈'], ['   ', ''], ['안  녕', '안 녕']]) {
    const read = readPresence({ ...p, say: raw });
    assert.deepEqual([read.say, read.said, read.to, read.here], [clean, 1, { x: 6.5, z: 2.5 }, true]);
  }
  // 규칙이 막는 긴 말이 어떻게든 왔으면 말만 버린다
  assert.equal(readPresence({ ...p, say: '가'.repeat(SAY_MAX + 1) }).say, '');
});
test('보낼 말은 빈칸과 줄바꿈을 다듬고 40자까지 받는다', () => {
  assert.equal(sayText('  안녕\n하세요\t  반가워요 '), '안녕 하세요 반가워요');
  assert.equal(sayText('\u0000가\u2028나'), '가 나');
  assert.equal(sayText('   '), '');
  assert.equal(sayText(7), '');
  const p = start();
  assert.equal(validate(p, { type: 'say', text: '가'.repeat(SAY_MAX) }).ok, true);
  assert.equal(validate(p, { type: 'say', text: '가'.repeat(SAY_MAX + 1) }).ok, false);
  // 그림 글자는 두 자로 센다(서버 규칙과 같은 방식)
  assert.equal(validate(p, { type: 'say', text: '😀'.repeat(20) }).ok, true);
  assert.equal(validate(p, { type: 'say', text: '😀'.repeat(21) }).ok, false);
  for (const text of ['', ' 안녕', '안녕 ', '안\n녕', '안  녕', 5, null, undefined]) assert.equal(validate(p, { type: 'say', text }).ok, false);
  assert.equal(validate(apply(p, { type: 'away' }), { type: 'say', text: '안녕' }).ok, false);
});
test('말하면 말과 횟수가 적히고, 다음 생존 신호나 자리 비움에 말은 지워진다', () => {
  let p = apply(start(), { type: 'say', text: '안녕' });
  assert.deepEqual([p.say, p.said, p.seq], ['안녕', 1, 1]);
  p = apply(p, { type: 'walk', from: { x: 3.5, z: 0.5 }, to: { x: 5.5, z: 2.5 } });
  p = apply(p, { type: 'wave' });
  assert.deepEqual([p.say, p.said], ['안녕', 1]);
  p = apply(p, { type: 'say', text: '이리 와' });
  assert.deepEqual([p.say, p.said], ['이리 와', 2]);
  assert.deepEqual([apply(p, { type: 'beat' }).say, apply(p, { type: 'beat' }).said], ['', 2]);
  assert.deepEqual([apply(p, { type: 'away' }).say, apply(p, { type: 'away' }).said], ['', 2]);
  // 지난 말 지우기. 말한 횟수는 그대로이고, 지울 말이 없으면 받지 않는다
  const hushed = apply(p, { type: 'quiet' });
  assert.deepEqual([hushed.say, hushed.said, hushed.seq, hushed.to], ['', 2, p.seq + 1, p.to]);
  assert.equal(validate(hushed, { type: 'quiet' }).ok, false);
});
test('친구의 말은 같은 화면에서 말한 횟수가 늘었을 때만 보인다', () => {
  const at = { x: 3.5, z: 0.5 };
  const seen = { session: S, seq: 5, wave: 0, said: 1, from: at, to: at };
  const doc = { ...start(), seq: 6, say: '안녕', said: 2 };
  const step = friendStep(seen, doc, at);
  assert.deepEqual([step.action, step.moved, step.say, step.wave, step.seen.said], ['update', false, '안녕', false, 2]);
  // 걷기나 생존 신호에 같은 말이 다시 실려 와도 또 보이지 않는다
  assert.equal(friendStep(step.seen, { ...doc, seq: 7 }, at).say, null);
  assert.equal(friendStep(step.seen, { ...doc, seq: 7, say: '' }, at).say, null);
  // 처음 보이는 친구의 지난 말과 다른 화면으로 바뀐 글의 말은 보이지 않는다
  assert.equal(friendStep(null, doc, null).say, undefined);
  assert.equal(friendStep(seen, { ...doc, session: T, seq: 1, said: 9 }, at).say, null);
  // 말이 없던 때에 본 것(said 없음)에서 이어져도 된다
  assert.equal(friendStep({ session: S, seq: 5, wave: 0, from: at, to: at }, doc, at).say, '안녕');
});
test('서버 시계는 가장 덜 늦게 받은 것으로 어림한다', () => {
  const clock = createClock();
  assert.equal(clock.ready, false);
  assert.equal(clock.now(1000), null);
  clock.observe(500000, 1300); // 300ms 늦게 받음
  clock.observe(520000, 21100); // 100ms 늦게 받음
  clock.observe(540000, 41900); // 900ms 늦게 받음
  assert.equal(clock.now(41900), 540800);
  assert.equal(isFresh(540800 - STALE_MS + 1, clock.now(41900)), true);
  assert.equal(isFresh(540800 - STALE_MS, clock.now(41900)), false);
  assert.equal(isFresh(null, 1), false);
  assert.equal(isFresh(1, null), false);
});
test('처음 보이는 친구는 목적지에 서고 지난 손인사는 보이지 않는다', () => {
  const doc = { ...start(), seq: 9, wave: 4, from: { x: 1, z: 1 }, to: { x: 8.5, z: 8.5 } };
  const step = friendStep(null, doc, null);
  assert.deepEqual(step, { action: 'appear', at: { x: 8.5, z: 8.5 }, sit: false, seen: { session: S, seq: 9, wave: 4, said: 0, clap: 0, from: { x: 1, z: 1 }, to: { x: 8.5, z: 8.5 } } });
  // 앉아 있는 친구는 처음 보일 때부터 앉아 있다. 지난 박수는 보이지 않는다
  const sat = friendStep(null, { ...doc, sit: true, clap: 3 }, null);
  assert.deepEqual([sat.action, sat.sit, sat.clap ?? false, sat.seen.clap], ['appear', true, false, 3]);
});
test('같은 화면의 새 순번만 받고 손인사가 늘었을 때만 인사한다', () => {
  const seen = { session: S, seq: 5, wave: 1, from: { x: 3.5, z: 0.5 }, to: { x: 3.5, z: 0.5 } };
  const doc = { ...start(), seq: 5, wave: 1, to: { x: 4.5, z: 4.5 } };
  assert.equal(friendStep(seen, doc, { x: 3.5, z: 0.5 }).action, 'none');
  assert.equal(friendStep(seen, { ...doc, seq: 4 }, { x: 3.5, z: 0.5 }).action, 'none');
  const walk = friendStep(seen, { ...doc, seq: 6 }, { x: 3.5, z: 0.5 });
  assert.deepEqual(walk, { action: 'update', moved: true, snap: null, to: { x: 4.5, z: 4.5 }, wave: false, clap: false, sit: false, say: null,
    seen: { session: S, seq: 6, wave: 1, said: 0, clap: 0, from: { x: 3.5, z: 0.5 }, to: { x: 4.5, z: 4.5 } } });
  assert.equal(friendStep(seen, { ...doc, seq: 6, wave: 2 }, { x: 3.5, z: 0.5 }).wave, true);
  // 박수도 같은 화면에서 횟수가 늘었을 때만 보인다. 앉은 것은 횟수가 아니라 지금의 모습이다
  const clapped = friendStep(seen, { ...doc, seq: 6, clap: 1, sit: true }, { x: 3.5, z: 0.5 });
  assert.deepEqual([clapped.clap, clapped.wave, clapped.sit, clapped.seen.clap], [true, false, true, 1]);
  assert.equal(friendStep({ ...seen, clap: 1 }, { ...doc, seq: 7, clap: 1 }, { x: 3.5, z: 0.5 }).clap, false);
  assert.equal(friendStep({ ...seen, clap: 1 }, { ...doc, session: T, seq: 1, clap: 5 }, { x: 3.5, z: 0.5 }).clap, false);
});
test('다른 화면으로 바뀌면 순번을 새로 받고 손인사는 다시 보이지 않는다', () => {
  const seen = { session: S, seq: 50, wave: 1 };
  const step = friendStep(seen, { ...start(), session: T, seq: 1, wave: 7 }, { x: 3.5, z: 0.5 });
  assert.deepEqual([step.action, step.moved, step.wave, step.seen.session, step.seen.seq, step.seen.wave], ['update', true, false, T, 1, 7]);
});
test('내 화면의 친구가 출발 자리와 멀리 어긋났으면 옮겨 놓고 걷게 한다', () => {
  const seen = { session: S, seq: 1, wave: 0 };
  const doc = { ...start(), seq: 2, from: { x: 9.5, z: 9.5 }, to: { x: 10.5, z: 9.5 } };
  assert.deepEqual(friendStep(seen, doc, { x: 9.5, z: 9.5 - SNAP_DISTANCE - 0.1 }).snap, { x: 9.5, z: 9.5 });
  assert.equal(friendStep(seen, doc, { x: 9.5, z: 9.5 - SNAP_DISTANCE + 0.1 }).snap, null);
  assert.deepEqual(friendStep(seen, doc, null).snap, { x: 9.5, z: 9.5 });
});
// 2026-12-04 GPT 검토(PR #67): 순번만 늘린 소식이 옛 출발 자리와 견주어 도착한 친구를 되돌렸다
test('멀리 걸어 도착한 친구에게 생존 신호와 손인사가 와도 걸음을 되돌리지 않는다', () => {
  const walked = { ...start(), seq: 3, from: { x: 2.5, z: 2.5 }, to: { x: 8.5, z: 2.5 } };
  const seen = friendStep({ session: S, seq: 2, wave: 0, from: { x: 2.5, z: 2.5 }, to: { x: 2.5, z: 2.5 } }, walked, { x: 2.5, z: 2.5 }).seen;
  const arrived = { x: 8.5, z: 2.5 };
  const beat = friendStep(seen, { ...walked, seq: 4 }, arrived);
  assert.deepEqual([beat.action, beat.moved, beat.snap, beat.wave, beat.to], ['update', false, null, false, { x: 8.5, z: 2.5 }]);
  const wave = friendStep(beat.seen, { ...walked, seq: 5, wave: 1 }, arrived);
  assert.deepEqual([wave.action, wave.moved, wave.snap, wave.wave], ['update', false, null, true]);
});
test('걷는 중에 온 생존 신호는 가던 걸음을 바꾸지 않는다', () => {
  const walked = { ...start(), seq: 3, from: { x: 2.5, z: 2.5 }, to: { x: 10.5, z: 2.5 } };
  const seen = { session: S, seq: 3, wave: 0, from: { x: 2.5, z: 2.5 }, to: { x: 10.5, z: 2.5 } };
  const step = friendStep(seen, { ...walked, seq: 4 }, { x: 7, z: 2.5 }); // 출발 자리에서 4.5칸 온 곳
  assert.deepEqual([step.moved, step.snap], [false, null]);
});
test('도착한 자리에서 같은 목적지를 다시 눌러도 옮겨 놓지 않는다', () => {
  const seen = { session: S, seq: 3, wave: 0, from: { x: 2.5, z: 2.5 }, to: { x: 8.5, z: 2.5 } };
  const again = { ...start(), seq: 4, from: { x: 8.5, z: 2.5 }, to: { x: 8.5, z: 2.5 } };
  const step = friendStep(seen, again, { x: 8.5, z: 2.5 });
  assert.deepEqual([step.moved, step.snap, step.to], [true, null, { x: 8.5, z: 2.5 }]);
});
test('소식이 없거나 자리를 비웠으면 떠난 것으로 본다', () => {
  const seen = { session: S, seq: 1, wave: 0 };
  assert.deepEqual(friendStep(seen, null, null), { action: 'leave', seen: null });
  assert.deepEqual(friendStep(seen, { ...start(), seq: 2, here: false }, null), { action: 'leave', seen: null });
  assert.deepEqual(friendStep(null, null, null), { action: 'none', seen: null });
});
test('표식의 지금 회원이 쓴 자리만 받는다', () => {
  const members = { tree: A, wind: 'guestBb987654321' };
  assert.equal(ownerOf(members, 'tree', start()), true);
  assert.equal(ownerOf(members, 'wind', start()), false);
  assert.equal(ownerOf(members, 'star', start()), false);
  assert.equal(ownerOf(members, 'sun', start()), false);
});

// ---- 마을(판 4, 2026-12-07 사용자 결정 "모든 곳에서") ----
test('쉼터의 자리는 판 3 꼴 그대로이고 마을의 자리에만 있는 곳이 실린다', () => {
  const inShelter = createPresence(A, S, { x: 3.5, z: 0.5 });
  assert.equal(inShelter.version, 3);
  assert.equal('place' in inShelter, false, '옛 쉼터 화면이 읽을 수 있게 쉼터 문서는 바꾸지 않는다');
  assert.equal(placeOf(inShelter), 'shelter');
  const inVillage = createPresence(A, S, { x: -30.25, z: 20.5 }, 'village');
  assert.equal(inVillage.version, 4);
  assert.equal(inVillage.place, 'village');
  assert.deepEqual(inVillage.to, { x: -30.25, z: 20.5 });
  assert.equal(placeOf(inVillage), 'village');
  assert.deepEqual([...PLACES], ['shelter', 'village']);
  assert.throws(() => createPresence(A, S, { x: 1, z: 1 }, 'moon'));
  assert.throws(() => createPresence(A, S, { x: PLACE_BOUNDS.village.x0 - 1, z: 1 }, 'village'));
  assert.throws(() => createPresence(A, S, { x: -1, z: 1 }), '쉼터의 자리는 여전히 0~12 이다');
});
test('마을의 자리는 바깥 지도 범위에서 걷고, 읽을 때도 그 범위로 확인한다', () => {
  const b = PLACE_BOUNDS.village;
  assert.ok(b.x0 <= -61 && b.z0 <= -15 && b.x1 >= 38.5 && b.z1 >= 32.1, '숲길 서쪽 끝에서 바닷가까지 덮는다');
  assert.ok(b.x0 >= -200 && b.z0 >= -200 && b.x1 <= 200 && b.z1 <= 200, '서버 규칙의 상자(-200~200) 안이다');
  let p = createPresence(A, S, { x: 12, z: 12 }, 'village');
  assert.ok(validate(p, { type: 'walk', from: { x: 12, z: 12 }, to: { x: -40.5, z: 25.5 } }).ok);
  p = apply(p, { type: 'walk', from: { x: 12, z: 12 }, to: { x: -40.5, z: 25.5 } });
  assert.deepEqual(p.to, { x: -40.5, z: 25.5 });
  assert.equal(p.place, 'village');
  assert.equal(validate(p, { type: 'walk', from: { x: 12, z: 12 }, to: { x: b.x1 + 1, z: 0 } }).ok, false);
  assert.match(validate(p, { type: 'settle', at: { x: 0, z: b.z1 + 5 } }).reason, /마을 밖/);
  p = apply(p, { type: 'settle', at: { x: 30.123, z: -14.987 } });
  assert.deepEqual(p.to, { x: 30.12, z: -14.99 });
  const read = readPresence(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(read, p);
  // 범위 밖, 모르는 곳, 판과 맞지 않는 꼴은 받지 않는다
  for (const bad of [{ ...p, to: { x: 300, z: 0 } }, { ...p, place: 'shelter' }, { ...p, place: 'sea' }, { ...p, version: 3 }, (({ place, ...rest }) => rest)(p),
    (({ place, ...rest }) => ({ ...rest, version: 3, to: { x: -5, z: 3 } }))(p)])
    assert.equal(readPresence(bad), null, JSON.stringify(bad));
});
test('마을에서는 걷는 모습만 주고받는다', () => {
  const p = createPresence(A, S, { x: 12, z: 12 }, 'village');
  for (const cmd of [{ type: 'wave' }, { type: 'clap' }, { type: 'sit', at: { x: 12, z: 12 } }, { type: 'say', text: '안녕' }])
    assert.equal(validate(p, cmd).ok, false, cmd.type);
  for (const cmd of [{ type: 'beat' }, { type: 'away' }, { type: 'settle', at: { x: 13, z: 12 } }]) assert.ok(validate(p, cmd).ok, cmd.type);
  const away = apply(p, { type: 'away' });
  assert.ok(validate(away, { type: 'back', at: { x: -20, z: 5 } }).ok);
  assert.equal(apply(away, { type: 'back', at: { x: -20, z: 5 } }).place, 'village');
});
