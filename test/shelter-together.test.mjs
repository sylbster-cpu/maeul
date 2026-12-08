import test from 'node:test';
import assert from 'node:assert/strict';
import { createTogether } from '../src/shelter-together.js';
import { createPresence, apply, HEARTBEAT_MS, STALE_MS, SEND_GAP_MS, SAY_KEEP_MS } from '../src/shelter-presence.js';
const A = 'ownerAa123456789', B = 'guestBb987654321', FS = 'friendFRIEND';
const SERVER = 1700000000000; // 서버 시계는 내 시계보다 이만큼 앞선다
const tick = () => new Promise((r) => setImmediate(r));

// 흉내 시계와 타이머, 흉내 서버
function setup({ deny = false, hold = false, place = undefined, sparse = undefined, at = { x: 3.5, z: 0.5 } } = {}) {
  let time = 0, ids = 0;
  const queue = new Map(), writes = [], events = [], steps = [], statuses = [], docs = new Map();
  let receive = null, fail = null, stopped = 0, release = [], breakNext = false;
  const says = [];
  const pos = { ...at };
  let walking = false, dest = null;
  const friendAt = new Map();
  const emit = () => receive?.([...docs.entries()].map(([mark, value]) => ({ mark, data: value.data, at: value.at })));
  const source = {
    watch(onDocs, onError) { receive = onDocs; fail = onError; return () => { stopped++; receive = null; }; },
    write(doc) {
      writes.push(doc);
      if (deny) return Promise.reject(Object.assign(new Error('거절'), { code: 'permission-denied' }));
      if (breakNext) { breakNext = false; return Promise.reject(new Error('쓰기 실패')); }
      const commit = () => { docs.set('tree', { data: doc, at: SERVER + time }); emit(); };
      if (hold) return new Promise((resolve) => release.push(() => { commit(); resolve(); }));
      commit();
      return Promise.resolve();
    },
  };
  const together = createTogether({ uid: A, mark: 'tree', source, members: () => ({ tree: A, wind: B }),
    position: () => ({ ...pos }), walking: () => walking, destination: () => dest, friendPosition: (m) => friendAt.get(m) ?? null,
    onFriend: (m, step) => { steps.push(step); events.push([m, step.action, step.wave || false]); if (step.at) friendAt.set(m, step.at); if (step.to) friendAt.set(m, step.to); },
    onStatus: (s) => statuses.push(s), onSay: (r) => says.push([r.ok, r.text]), now: () => time, random: () => 0.5,
    ...(place ? { place } : {}), ...(sparse ? { sparse } : {}),
    timers: { set(fn, ms) { const id = ++ids; queue.set(id, { fn, at: time + ms }); return id; }, clear(id) { queue.delete(id); } } });
  // 시간을 넘기며 때가 된 타이머를 차례로 부른다
  async function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...queue.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      queue.delete(next[0]); time = Math.max(time, next[1].at); next[1].fn(); await tick();
    }
    time = end; await tick();
  }
  const friend = (change = {}, at = SERVER + time) => {
    const old = docs.get('wind')?.data ?? createPresence(B, FS, { x: 6.5, z: 4.5 });
    docs.set('wind', { data: { ...old, ...change }, at }); emit();
  };
  // 같은 계정의 다른 화면이 내 표식(나무)에 쓴 글
  const elsewhere = (change = {}, at = SERVER + time) => {
    docs.set('tree', { data: { ...apply(createPresence(A, 'otherOTHER12', { x: 1.5, z: 5.5 }), { type: 'beat' }), ...change }, at }); emit();
  };
  return { together, writes, events, steps, statuses, says, set hold(v) { hold = v; }, set deny(v) { deny = v; }, breakNext() { breakNext = true; }, pos, advance, friend, elsewhere, docs, emit, source, get time() { return time; },
    set walking(v) { walking = v; }, set dest(v) { dest = v; }, get stopped() { return stopped; }, fail: (e) => fail(e),
    release() { const fns = release; release = []; fns.forEach((fn) => fn()); return tick(); } };
}

test('시작하면 내 자리를 한 번 보낸다', async () => {
  const t = setup(); t.together.start(); await tick();
  assert.equal(t.writes.length, 1);
  assert.deepEqual([t.writes[0].uid, t.writes[0].seq, t.writes[0].to], [A, 0, { x: 3.5, z: 0.5 }]);
});
test('연달아 눌러도 1초에 한 번만 보내고 마지막 목적지는 꼭 보낸다', async () => {
  const t = setup(); t.together.start(); await tick();
  for (let i = 1; i <= 5; i++) { t.together.walk({ x: i + 0.5, z: 5.5 }); await t.advance(100); }
  assert.equal(t.writes.length, 1);
  await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, 2);
  assert.deepEqual(t.writes[1].to, { x: 5.5, z: 5.5 });
});
test('손인사와 걷기는 한 글에 함께 실린다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.wave(); await tick();
  assert.deepEqual([t.writes.length, t.writes[1].wave], [2, 1]);
  t.together.walk({ x: 6.5, z: 6.5 }); t.together.wave(); await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.length, t.writes[2].wave, t.writes[2].to], [3, 2, { x: 6.5, z: 6.5 }]);
});
test('말은 걷기와 한 글에 실리고, 적힌 뒤 10초에 지워져 간다', async () => {
  const t = setup(); t.together.start(); await tick();
  await t.advance(SEND_GAP_MS);
  assert.equal(t.together.say('안녕'), true);
  t.together.walk({ x: 6.5, z: 2.5 });
  await tick(); // 말이 실린 글이 지금 적힌다(흉내 시계는 글이 나가기 전에 넘기면 적힌 때가 늦게 잡힌다)
  assert.deepEqual(t.says, [[true, '안녕']]);
  await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.at(-1).say, t.writes.at(-1).said, t.writes.at(-1).to], ['안녕', 1, { x: 6.5, z: 2.5 }]);
  assert.equal(t.together.say(' 다듬지 않은 말'), false);
  assert.equal(t.together.say(''), false);
  t.pos.x = 6.5; t.pos.z = 2.5;
  const before = t.writes.length;
  await t.advance(SAY_KEEP_MS - SEND_GAP_MS - 1);
  assert.equal(t.writes.length, before);
  await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.length, t.writes.at(-1).say, t.writes.at(-1).said], [before + 1, '', 1]);
});
// 2026-12-06 GPT 검토: 쓰기가 1초 넘게 걸리는 동안 두 번 말하면 첫 말이 덮여 서버에 가지 않았다
test('앞의 말이 서버에 적히기 전에는 다음 말을 받지 않아, 쓰기가 늦어도 말이 사라지지 않는다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.hold = true;
  t.together.walk({ x: 6.5, z: 2.5 }); await tick(); // 이 글의 응답이 늦는다
  assert.equal(t.together.say('첫 번째'), true);
  await t.advance(SEND_GAP_MS + 100);
  assert.equal(t.together.say('두 번째'), false);
  assert.deepEqual([t.together.sayPending, t.together.own.say, t.together.own.said, t.says.length], [true, '첫 번째', 1, 0]);
  await t.release(); await tick(); // 걷기 글이 적히고 첫 말이 나간다
  assert.equal(t.together.say('두 번째'), false);
  await t.release();
  assert.deepEqual([t.writes.at(-1).say, t.writes.at(-1).said, t.together.sayPending], ['첫 번째', 1, false]);
  assert.deepEqual(t.says, [[true, '첫 번째']]);
  assert.equal(t.together.say('두 번째'), true);
  await t.advance(SEND_GAP_MS); await t.release();
  assert.deepEqual([t.writes.at(-1).say, t.writes.at(-1).said], ['두 번째', 2]);
  assert.deepEqual(t.says, [[true, '첫 번째'], [true, '두 번째']]);
  assert.deepEqual(t.writes.filter((w) => w.say).map((w) => w.say), ['첫 번째', '두 번째']);
});
// 2026-12-06 GPT 검토: 계속 걷거나 인사하면 생존 신호가 가지 않아 마지막 말이 70초 뒤에도 서버에 남았다
test('말한 뒤 계속 손인사를 해도 10초 뒤에는 말이 실리지 않는다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.say('두 번째'); await tick(); await t.advance(SEND_GAP_MS);
  for (let i = 0; i < 7; i++) { await t.advance(9000); t.together.wave(); await t.advance(SEND_GAP_MS); }
  assert.equal(t.writes.at(-1).wave, 7);
  // 말이 실린 글은 말한 글 하나뿐이다. 10초 뒤의 글에는 말이 없다
  assert.deepEqual(t.writes.filter((w) => w.say).map((w) => w.seq), [1]);
  assert.ok(t.writes.filter((w) => !w.say && w.wave >= 1).length >= 7);
  assert.equal(t.docs.get('tree').data.say, '');
});
test('새 말을 하면 앞의 말의 정리 기한은 버리고 새 말부터 다시 센다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.say('하나'); await tick(); await t.advance(SAY_KEEP_MS - 1000);
  t.together.say('둘'); await tick(); await t.advance(2000);
  assert.equal(t.docs.get('tree').data.say, '둘');
  await t.advance(SAY_KEEP_MS - 2000 - 1);
  assert.equal(t.docs.get('tree').data.say, '둘');
  await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.docs.get('tree').data.say, t.docs.get('tree').data.said], ['', 2]);
});
test('쓰기가 실패한 말은 가지 못했다고 알리고, 다음 글에 뒤늦게 실리지 않는다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.breakNext();
  assert.equal(t.together.say('안 가는 말'), true); await tick();
  assert.deepEqual([t.says, t.together.sayPending, t.together.own.say], [[[false, '안 가는 말']], false, '']);
  await t.advance(SEND_GAP_MS);
  t.together.walk({ x: 6.5, z: 2.5 }); await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.at(-1).say, t.writes.at(-1).to], ['', { x: 6.5, z: 2.5 }]);
  // 다시 보내면 간다. 말한 횟수는 건너뛰어도 늘기만 한다
  assert.equal(t.together.say('다시'), true); await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.docs.get('tree').data.say, t.docs.get('tree').data.said, t.says.at(-1)], ['다시', 2, [true, '다시']]);
});
test('보내기 전에 화면을 떠나면 그 말은 가지 못했다고 알린다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.hold = true;
  t.together.walk({ x: 6.5, z: 2.5 }); await tick();
  t.together.say('잠깐만');
  t.together.setVisible(false);
  assert.deepEqual([t.says, t.together.sayPending], [[[false, '잠깐만']], false]);
  await t.release(); await t.advance(SEND_GAP_MS); await t.release();
  assert.deepEqual([t.docs.get('tree').data.here, t.docs.get('tree').data.say], [false, '']);
  assert.equal(t.writes.some((w) => w.say), false);
});
test('말이 실린 글을 쓰는 동안 화면을 떠나면 그 글의 결과로 알린다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.hold = true;
  t.together.say('먼저 갈게'); await tick();
  t.together.setVisible(false);
  assert.deepEqual([t.says.length, t.together.sayPending], [0, true]);
  await t.release();
  assert.deepEqual(t.says, [[true, '먼저 갈게']]);
});
test('친구 보기가 꺼지면 기다리던 말은 가지 못했다고 알린다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.deny = true;
  assert.equal(t.together.say('안녕'), true); await tick();
  assert.deepEqual([t.says, t.together.available], [[[false, '안녕']], false]);
  assert.equal(t.together.say('안녕'), false);
});
test('물러나 있느라 지우지 못한 말은 되찾은 뒤의 글에 싣지 않는다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.say('곧 갈게'); await tick(); await t.advance(2000);
  t.elsewhere(); // 같은 계정의 다른 화면이 자리를 쓴다 → 물러난다
  assert.equal(t.together.yielded, true);
  const before = t.writes.length;
  await t.advance(SAY_KEEP_MS);
  assert.equal(t.writes.length, before);
  t.together.wave(); await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.length > before, t.writes.at(-1).say, t.writes.at(-1).said], [true, '', 1]);
});

// 2026-12-06 GPT 재검토: 말을 지우는 글만 실패하면 다음 생존 신호까지(말한 지 30초) 서버에 말이 남았다
test('말을 지우는 글이 실패하면 2초 뒤 다시 보내 지운다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.say('곧 지울 말'); await tick();
  await t.advance(SAY_KEEP_MS - 1);
  t.breakNext();
  await t.advance(1);
  assert.deepEqual([t.docs.get('tree').data.say, t.together.own.say], ['곧 지울 말', '']);
  await t.advance(2000);
  assert.deepEqual([t.docs.get('tree').data.say, t.docs.get('tree').data.said], ['', 1]);
});
test('지우는 글을 다시 보내는 것은 두 번까지이고, 그 뒤에는 생존 신호가 지운다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.say('곧 지울 말'); await tick();
  await t.advance(SAY_KEEP_MS - 1);
  const before = t.writes.length;
  t.breakNext(); await t.advance(1); // 지우는 글 실패
  t.breakNext(); await t.advance(2000); // 첫 번째 다시 보내기 실패
  t.breakNext(); await t.advance(2000); // 두 번째 다시 보내기 실패
  assert.equal(t.writes.length, before + 3);
  await t.advance(10000);
  assert.deepEqual([t.writes.length, t.docs.get('tree').data.say], [before + 3, '곧 지울 말']);
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.docs.get('tree').data.say, '');
});
test('친구의 말을 알리고, 같은 말이 다시 실려 와도 또 알리지 않는다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1, say: '', said: 0 });
  t.friend({ seq: 2, say: '여기야', said: 1 });
  t.friend({ seq: 3, to: { x: 7.5, z: 4.5 } });
  t.friend({ seq: 4, say: '' });
  assert.deepEqual(t.steps.map((s) => s.say ?? null), [null, '여기야', null, null]);
});

test('박수와 앉기를 보내고, 앉은 채 걷기 시작하면 일어난 것으로 보낸다', async () => {
  const t = setup(); t.together.start(); await tick();
  assert.equal(t.together.clap(), true);
  await t.advance(SEND_GAP_MS);
  t.pos.x = 5.5; t.pos.z = 2.5;
  assert.equal(t.together.sit(), true);
  assert.equal(t.together.sit(), false); // 이미 앉아 있다
  await t.advance(SEND_GAP_MS);
  assert.deepEqual(t.writes.map((w) => [w.clap, w.sit, w.to]), [[0, false, { x: 3.5, z: 0.5 }], [1, false, { x: 3.5, z: 0.5 }], [1, true, { x: 5.5, z: 2.5 }]]);
  // 앉아 있으면 멈춘 자리 보정을 다시 보내지 않는다(앉을 때 자리를 함께 적었다)
  assert.equal(t.together.settle(), false);
  t.walking = true; t.dest = { x: 8.5, z: 2.5 };
  t.together.walk({ x: 8.5, z: 2.5 });
  await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.at(-1).sit, t.writes.at(-1).to], [false, { x: 8.5, z: 2.5 }]);
  assert.equal(t.together.stand(), false); // 이미 일어났다
  t.walking = false; t.pos.x = 8.5;
  t.together.sit(); await t.advance(SEND_GAP_MS);
  assert.equal(t.together.stand(), true); await t.advance(SEND_GAP_MS);
  assert.deepEqual(t.writes.slice(-2).map((w) => w.sit), [true, false]);
});
test('친구의 박수와 앉기를 알린다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1 });
  t.friend({ seq: 2, clap: 1 });
  t.friend({ seq: 3, sit: true });
  t.friend({ seq: 4 }); // 생존 신호
  t.friend({ seq: 5, sit: false, to: { x: 7.5, z: 4.5 } });
  assert.deepEqual(t.steps.map((s) => [s.action, s.clap ?? false, s.sit]), [['appear', false, false], ['update', true, false], ['update', false, true], ['update', false, true], ['update', false, false]]);
});

test('달라진 것이 없으면 20초마다 생존 신호만 보낸다', async () => {
  const t = setup(); t.together.start(); await tick();
  await t.advance(HEARTBEAT_MS * 3 + 100);
  assert.equal(t.writes.length, 4);
  assert.deepEqual(t.writes.map((w) => w.seq), [0, 1, 2, 3]);
});
test('멈춘 자리가 알린 목적지와 다르면 보정을 보낸다', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  t.walking = true; t.together.walk({ x: 8.5, z: 8.5 }); await tick();
  assert.equal(t.together.settle(), false); // 걷는 동안은 보내지 않는다
  t.walking = false; t.pos.x = 8.5; t.pos.z = 8.5;
  assert.equal(t.together.settle(), false); // 목적지에 닿았으면 보내지 않는다
  t.pos.x = 7.5;
  assert.equal(t.together.settle(), true);
  await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.at(-1).from, t.writes.at(-1).to], [{ x: 7.5, z: 8.5 }, { x: 7.5, z: 8.5 }]);
});
test('앞의 글이 적히기 전에는 다음 글을 보내지 않고, 적힌 뒤 마지막 것만 보낸다', async () => {
  const t = setup({ hold: true }); t.together.start(); await tick();
  t.together.walk({ x: 5.5, z: 5.5 }); await t.advance(HEARTBEAT_MS * 3);
  t.together.walk({ x: 9.5, z: 9.5 }); await t.advance(SEND_GAP_MS * 3);
  assert.equal(t.writes.length, 1);
  await t.release(); await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, 2);
  assert.deepEqual(t.writes[1].to, { x: 9.5, z: 9.5 });
});
test('내 글이 서버에 적힌 것을 본 뒤에야 친구가 보인다', async () => {
  const t = setup({ hold: true }); t.together.start(); await tick();
  t.friend({}, SERVER - STALE_MS * 10); // 열흘 전처럼 낡은 글
  assert.deepEqual(t.events, []);
  await t.release();
  assert.deepEqual(t.events, []);
  t.friend({ seq: 1 });
  assert.deepEqual(t.events, [['wind', 'appear', false]]);
  assert.deepEqual(t.together.present, ['wind']);
});
test('친구의 걸음과 손인사를 차례로 알린다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1 });
  t.friend({ seq: 2, from: { x: 6.5, z: 4.5 }, to: { x: 9.5, z: 4.5 } });
  t.friend({ seq: 2, from: { x: 6.5, z: 4.5 }, to: { x: 9.5, z: 4.5 } }); // 같은 순번은 한 번만
  t.friend({ seq: 3, wave: 1 });
  assert.deepEqual(t.events, [['wind', 'appear', false], ['wind', 'update', false], ['wind', 'update', true]]);
});
test('60초 소식이 없으면 친구가 떠난 것으로 보고, 다시 오면 다시 보인다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1 });
  await t.advance(STALE_MS - 6000);
  assert.equal(t.events.length, 1);
  await t.advance(12000);
  assert.deepEqual(t.events.at(-1), ['wind', 'leave', false]);
  assert.deepEqual(t.together.present, []);
  t.friend({ seq: 2 });
  assert.deepEqual(t.events.at(-1), ['wind', 'appear', false]);
});
test('자리를 비웠다고 알린 친구는 바로 사라진다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1 }); t.friend({ seq: 2, here: false });
  assert.deepEqual(t.events.map((e) => e[1]), ['appear', 'leave']);
});
test('회원이 아닌 계정이 쓴 자리와 형식이 다른 자리는 보이지 않는다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1, uid: 'otherCc555555555' });
  t.friend({ seq: 2, uid: B, extra: 1 });
  t.docs.set('star', { data: createPresence('otherCc555555555', FS, { x: 1.5, z: 5.5 }), at: SERVER }); t.emit();
  assert.deepEqual(t.events, []);
});
test('화면을 숨기면 자리를 비웠다고 바로 알리고 생존 신호를 멈춘다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.together.setVisible(false); await tick();
  assert.deepEqual([t.writes.length, t.writes[1].here], [2, false]);
  await t.advance(HEARTBEAT_MS * 3);
  assert.equal(t.writes.length, 2);
  t.pos.x = 5.5; t.together.setVisible(true); await tick();
  assert.deepEqual([t.writes.length, t.writes[2].here, t.writes[2].to], [3, true, { x: 5.5, z: 0.5 }]);
  await t.advance(HEARTBEAT_MS + 100);
  assert.equal(t.writes.length, 4);
});
test('같은 계정의 다른 화면이 내 표식을 쓰면 물러나고, 다시 걸으면 되찾는다', async () => {
  const t = setup(); t.together.start(); await tick();
  const other = apply(createPresence(A, 'otherOTHER12', { x: 1.5, z: 5.5 }), { type: 'beat' });
  t.docs.set('tree', { data: other, at: SERVER + 10 }); t.emit();
  assert.equal(t.together.yielded, true);
  await t.advance(HEARTBEAT_MS * 2);
  assert.equal(t.writes.length, 1); // 생존 신호를 멈춘다
  t.together.setVisible(false); t.together.setVisible(true); await tick();
  assert.equal(t.writes.length, 1); // 숨겼다 돌아와도 다른 화면의 자리를 건드리지 않는다
  t.together.walk({ x: 4.5, z: 4.5 }); await tick();
  assert.deepEqual([t.together.yielded, t.writes.length, t.writes[1].here], [false, 2, true]);
});
// 2026-12-04 GPT 검토(PR #67)
test('멀리 걸어 도착한 친구의 생존 신호와 손인사는 걸음을 되돌리지 않는다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1, from: { x: 2.5, z: 2.5 }, to: { x: 2.5, z: 2.5 } });
  t.friend({ seq: 2, from: { x: 2.5, z: 2.5 }, to: { x: 8.5, z: 2.5 } }); // 6칸 걷기. 흉내 화면은 목적지에 선 것으로 적는다
  t.friend({ seq: 3 }); // 20초 생존 신호
  t.friend({ seq: 4, wave: 1 }); // 손인사
  assert.deepEqual(t.steps.map((s) => [s.action, s.moved ?? null, s.snap ?? null]),
    [['appear', null, null], ['update', true, null], ['update', false, null], ['update', false, null]]);
  assert.equal(t.steps[3].wave, true);
});
test('물러나면 보내려던 글을 버린다', async () => {
  const t = setup(); t.together.start(); await tick();
  await t.advance(100);
  t.together.walk({ x: 6.5, z: 6.5 }); // 1초 간격 제한으로 뒤로 미뤄진 글
  await t.advance(100);
  t.elsewhere();
  assert.equal(t.together.yielded, true);
  await t.advance(SEND_GAP_MS * 5);
  assert.equal(t.writes.length, 1);
});
test('보내는 중에 물러나면 뒤따르던 글을 버리고, 보내던 글이 마지막으로 적히면 자리를 잇는다', async () => {
  const t = setup({ hold: true }); t.together.start(); await tick(); await t.release();
  await t.advance(SEND_GAP_MS);
  t.together.walk({ x: 6.5, z: 6.5 }); await tick(); // 둘째 글을 보내는 중
  t.together.walk({ x: 9.5, z: 9.5 }); // 뒤따를 글
  t.elsewhere();
  assert.deepEqual([t.together.yielded, t.writes.length], [true, 2]);
  await t.release(); await t.advance(SEND_GAP_MS * 3);
  assert.deepEqual([t.together.yielded, t.writes.length], [false, 2]); // 서버의 마지막 글이 내 것이므로 물러난 것을 푼다
  await t.advance(HEARTBEAT_MS); await t.release();
  assert.equal(t.writes.length, 3); // 생존 신호를 잇는다
});
test('물러난 뒤 손인사로 되찾으면 버린 목적지가 아니라 지금 선 자리를 알린다', async () => {
  // 2026-12-04 GPT 재검토: 걷기 글을 보내기 전에 물러나고 다른 자리에 멈춘 뒤 인사하면, 버린 출발 자리와 목적지가 갔다
  const t = setup(); t.together.start(); await tick();
  await t.advance(100); t.together.walk({ x: 9.5, z: 0.5 });
  await t.advance(100); t.elsewhere();
  t.pos.x = 4.5; assert.equal(t.together.settle(), false);
  await t.advance(2000);
  assert.equal(t.writes.length, 1);
  assert.equal(t.together.wave(), true); await tick();
  const sent = t.writes.at(-1);
  assert.deepEqual([sent.from, sent.to, sent.wave, sent.here], [{ x: 4.5, z: 0.5 }, { x: 4.5, z: 0.5 }, 1, true]);
  assert.equal(t.together.yielded, false);
});

test('물러난 뒤 걷는 중에 되찾으면 지금 자리에서 가던 곳까지를 알린다', async () => {
  const t = setup(); t.together.start(); await tick();
  await t.advance(100); t.together.walk({ x: 9.5, z: 0.5 });
  await t.advance(1500); t.elsewhere();
  t.walking = true; t.dest = { x: 9.5, z: 0.5 }; t.pos.x = 6.5;
  t.together.wave(); await t.advance(SEND_GAP_MS);
  assert.deepEqual([t.writes.at(-1).from, t.writes.at(-1).to, t.writes.at(-1).wave], [{ x: 6.5, z: 0.5 }, { x: 9.5, z: 0.5 }, 1]);
  // 다른 화면의 소식이 끊겨 스스로 되찾을 때는 멈춘 자리를 알린다
  const v = setup(); v.together.start(); await tick();
  await v.advance(100); v.together.walk({ x: 9.5, z: 0.5 });
  await v.advance(1500); v.elsewhere();
  v.pos.x = 5.5;
  await v.advance(70000);
  assert.deepEqual([v.writes.at(-1).from, v.writes.at(-1).to, v.writes.at(-1).here], [{ x: 5.5, z: 0.5 }, { x: 5.5, z: 0.5 }, true]);
});

test('닫힌 화면이 늦게 남긴 자리 비움에는 물러나지 않고 내 자리를 다시 쓴다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.pos.x = 5.5;
  t.elsewhere({ here: false });
  await tick();
  assert.deepEqual([t.together.yielded, t.writes.length, t.writes[1].here, t.writes[1].to], [false, 2, true, { x: 5.5, z: 0.5 }]);
  await t.advance(SEND_GAP_MS * 3);
  assert.equal(t.writes.length, 2); // 한 번만 다시 쓴다
});
test('물러난 뒤 다른 화면의 소식이 60초 끊기면 보이는 화면이 자리를 되찾는다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.elsewhere();
  await t.advance(STALE_MS - 10000);
  assert.deepEqual([t.together.yielded, t.writes.length], [true, 1]);
  await t.advance(16000);
  assert.deepEqual([t.together.yielded, t.writes.length, t.writes[1].here], [false, 2, true]);
});
test('물러난 뒤 다른 화면이 자리를 비우면 보이는 화면이 되찾고, 숨긴 화면은 돌아왔을 때 되찾는다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.elsewhere();
  t.together.setVisible(false); await tick();
  assert.equal(t.writes.length, 1); // 물러난 화면은 숨겨도 다른 화면의 자리를 건드리지 않는다
  t.elsewhere({ seq: 5, here: false });
  await tick();
  assert.equal(t.writes.length, 1); // 숨긴 동안에는 되찾지 않는다
  t.together.setVisible(true); await tick();
  assert.deepEqual([t.together.yielded, t.writes.length, t.writes[1].here], [false, 2, true]);
});
test('새로 연 화면은 지난 화면이 남긴 내 글을 보고 물러나지 않는다', async () => {
  const t = setup({ hold: true });
  t.docs.set('tree', { data: createPresence(A, 'otherOTHER12', { x: 1.5, z: 5.5 }), at: SERVER - 5000 });
  t.together.start(); await tick(); t.emit();
  assert.equal(t.together.yielded, false);
  await t.release();
  assert.equal(t.together.yielded, false);
});
test('쓰기가 거절되면 함께 걷기만 끄고 다시 보내지 않는다', async () => {
  const t = setup({ deny: true }); t.together.start(); await tick(); await tick();
  assert.equal(t.together.available, false);
  assert.equal(t.statuses.at(-1).available, false);
  assert.equal(t.stopped, 1);
  t.together.walk({ x: 5.5, z: 5.5 }); t.together.wave(); await t.advance(HEARTBEAT_MS * 3);
  assert.equal(t.writes.length, 1);
});
test('읽기가 거절되면 보이던 친구를 내보내고 끈다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.friend({ seq: 1 });
  t.fail(Object.assign(new Error('거절'), { code: 'permission-denied' }));
  assert.deepEqual(t.events.map((e) => e[1]), ['appear', 'leave']);
  assert.equal(t.together.available, false);
});
test('닫으면 자리를 비웠다고 한 번 알리고 더 보내지 않는다', async () => {
  const t = setup(); t.together.start(); await tick();
  t.together.close(); await tick();
  assert.deepEqual([t.writes.length, t.writes[1].here, t.stopped], [2, false, 1]);
  t.together.walk({ x: 5.5, z: 5.5 }); await t.advance(HEARTBEAT_MS * 2);
  assert.equal(t.writes.length, 2);
});

// ---- 마을(2026-12-07 사용자 결정 "모든 곳에서") ----
const townFriend = (at = { x: -20.5, z: 10.5 }) => createPresence(B, FS, at, 'village');
test('쉼터 화면은 쉼터 자리(판 3 꼴)를, 마을 화면은 있는 곳이 실린 판 4 자리를 보낸다', async () => {
  const s = setup(); s.together.start(); await tick();
  assert.equal(s.writes[0].version, 3);
  assert.equal('place' in s.writes[0], false);
  const v = setup({ place: 'village', at: { x: 12, z: 14 } }); v.together.start(); await tick();
  assert.deepEqual([v.writes[0].version, v.writes[0].place, v.writes[0].to], [4, 'village', { x: 12, z: 14 }]);
});
test('다른 곳에 있는 친구는 여기 없는 것으로 본다', async () => {
  // 쉼터 화면: 친구가 마을에 있으면 보이지 않는다. 쉼터로 오면 나타나고, 마을로 가면 떠난다
  const s = setup(); s.together.start(); await tick();
  s.docs.set('wind', { data: townFriend(), at: SERVER }); s.emit();
  assert.deepEqual(s.events, []);
  assert.deepEqual(s.together.present, []);
  s.docs.set('wind', { data: createPresence(B, 'friendSHELT1', { x: 6.5, z: 4.5 }), at: SERVER }); s.emit();
  assert.deepEqual(s.events.map((e) => e[1]), ['appear']);
  s.docs.set('wind', { data: townFriend(), at: SERVER }); s.emit();
  assert.deepEqual(s.events.map((e) => e[1]), ['appear', 'leave']);
  // 마을 화면: 쉼터에 있는 친구는 보이지 않고 마을에 있는 친구만 보인다
  const v = setup({ place: 'village', at: { x: 12, z: 14 } }); v.together.start(); await tick();
  v.docs.set('wind', { data: createPresence(B, FS, { x: 6.5, z: 4.5 }), at: SERVER }); v.emit();
  assert.deepEqual(v.events, []);
  v.docs.set('wind', { data: townFriend(), at: SERVER }); v.emit();
  assert.deepEqual(v.events.map((e) => e[1]), ['appear']);
  assert.deepEqual(v.steps[0].at, { x: -20.5, z: 10.5 });
});
test('마을에서 혼자인 동안은 걸음을 보내지 않고 생존 신호만 보낸다', async () => {
  const t = setup({ place: 'village', sparse: true, at: { x: 12, z: 14 } }); t.together.start(); await tick();
  assert.equal(t.writes.length, 1);
  for (let i = 0; i < 5; i++) { assert.equal(t.together.walk({ x: 13 + i, z: 14 }), false); await t.advance(SEND_GAP_MS); }
  assert.equal(t.together.settle(), false);
  assert.equal(t.writes.length, 1, '혼자 걸어도 쓰기가 늘지 않는다');
  // 생존 신호는 간다. 멈춰 선 자리가 알린 자리와 다르면 그때 고쳐 보낸다
  t.pos.x = 17; t.pos.z = 14;
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.writes.length, 2);
  assert.deepEqual(t.writes[1].to, { x: 17, z: 14 });
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.writes.length, 3);
  assert.equal(t.writes[2].seq, 2);
});
test('마을에서 친구가 보이면 그때의 내 자리를 바로 보내고, 그 뒤로는 걸음을 보낸다', async () => {
  const t = setup({ place: 'village', sparse: true, at: { x: 12, z: 14 } }); t.together.start(); await t.advance(SEND_GAP_MS);
  // 혼자 걷던 중(가는 곳은 알리지 않았다)에 친구가 나타난다
  t.together.walk({ x: 20.5, z: 14.5 }); t.pos.x = 15; t.walking = true; t.dest = { x: 20.5, z: 14.5 };
  await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, 1);
  t.docs.set('wind', { data: townFriend(), at: SERVER + t.time }); t.emit(); await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, 2);
  assert.deepEqual([t.writes[1].from, t.writes[1].to], [{ x: 15, z: 14 }, { x: 20.5, z: 14.5 }]);
  // 친구가 있는 동안은 걸음이 간다
  assert.equal(t.together.walk({ x: 10.5, z: 10.5 }), true); await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, 3);
  assert.deepEqual(t.writes[2].to, { x: 10.5, z: 10.5 });
  // 친구가 쉼터로 가면 다시 혼자다
  t.docs.set('wind', { data: createPresence(B, 'friendSHELT1', { x: 6.5, z: 4.5 }), at: SERVER + t.time }); t.emit();
  assert.equal(t.together.walk({ x: 11.5, z: 10.5 }), false);
  // 서 있을 때 친구가 나타나면 선 자리를 보낸다
  t.walking = false; t.dest = null; t.pos.x = 11.5; t.pos.z = 10.5;
  const before = t.writes.length;
  t.docs.set('wind', { data: { ...townFriend(), session: 'friendTOWN22' }, at: SERVER + t.time }); t.emit(); await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, before + 1);
  assert.deepEqual(t.writes[before].to, { x: 11.5, z: 10.5 });
});
test('쉼터 화면은 혼자여도 걸음을 보낸다(아끼기는 마을에서만 쓴다)', async () => {
  const t = setup(); t.together.start(); await t.advance(SEND_GAP_MS);
  assert.equal(t.together.walk({ x: 5.5, z: 5.5 }), true); await t.advance(SEND_GAP_MS);
  assert.equal(t.writes.length, 2);
});

// 2026-12-07 자체 검토: 혼자인 채 물러나 있다가 걸으면, 보내지 않고 되찾기만 해 생존 신호가 다시 돌지 않았다
test('마을에서 혼자여도 물러났다가 걸으면 되찾는 글을 보내고 생존 신호를 잇는다', async () => {
  const t = setup({ place: 'village', sparse: true, at: { x: 12, z: 14 } }); t.together.start(); await tick();
  t.elsewhere(); // 같은 계정의 다른 화면(쉼터)이 자리를 쓴다 → 물러난다
  assert.equal(t.together.yielded, true);
  await t.advance(HEARTBEAT_MS * 2);
  assert.equal(t.writes.length, 1);
  t.walking = true; t.dest = { x: 15, z: 14 };
  assert.equal(t.together.walk({ x: 15, z: 14 }), true);
  await tick();
  assert.deepEqual([t.together.yielded, t.writes.length, t.writes[1].place, t.writes[1].to], [false, 2, 'village', { x: 15, z: 14 }]);
  // 되찾은 뒤에는 다시 혼자인 것으로 걸음을 보내지 않고, 생존 신호는 돈다
  t.walking = false; t.pos.x = 15;
  assert.equal(t.together.walk({ x: 16, z: 14 }), false);
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.writes.length, 3);
});

// ---- 2026-12-07 GPT 검토(PR #75) ----
test('마을: 숨긴 사이 다른 화면(쉼터)이 자리를 쓴 뒤 돌아와 혼자 걸으면 자리를 되찾고 생존 신호를 잇는다', async () => {
  const t = setup({ place: 'village', sparse: true, at: { x: 12, z: 14 } }); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.setVisible(false); await tick();
  assert.deepEqual([t.writes.length, t.writes[1].here], [2, false]);
  t.elsewhere(); // 같은 계정의 쉼터 화면(판 3, 와 있음)
  assert.equal(t.together.yielded, true);
  t.together.setVisible(true); await tick();
  assert.equal(t.writes.length, 2, '살아 있는 다른 화면의 자리를 건드리지 않는다');
  t.walking = true; t.dest = { x: 16, z: 14 };
  assert.equal(t.together.walk({ x: 16, z: 14 }), true);
  await t.advance(SEND_GAP_MS);
  const back = t.writes[2];
  assert.deepEqual([t.together.yielded, back.here, back.place, back.version, back.to], [false, true, 'village', 4, { x: 16, z: 14 }]);
  assert.equal(t.docs.get('tree').data.session, t.together.session, '서버의 자리는 다시 이 화면의 것이다');
  t.walking = false; t.dest = null; t.pos.x = 16;
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.writes.length, 4, '생존 신호가 다시 돈다');
});
test('마을: 떠났다 되살아난 화면은 돌아왔다고 알리고, 쉼터 화면이 늦게 남긴 자리 비움을 덮어 쓴다', async () => {
  const t = setup({ place: 'village', sparse: true, at: { x: 12, z: 14 } }); t.together.start(); await t.advance(SEND_GAP_MS);
  t.together.setVisible(false); await t.advance(SEND_GAP_MS); // 쉼터로 떠남
  t.together.setVisible(true); await t.advance(SEND_GAP_MS); // 뒤로 가기로 되살아남
  assert.deepEqual([t.writes.length, t.writes[2].here, t.writes[2].place], [3, true, 'village']);
  t.elsewhere({ here: false }); await t.advance(SEND_GAP_MS); // 쉼터 화면의 자리 비움이 늦게 적힌다
  const last = t.docs.get('tree').data;
  assert.deepEqual([last.session, last.here, last.place], [t.together.session, true, 'village']);
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.docs.get('tree').data.session, t.together.session);
});
test('마을: 혼자 걷는 중의 생존 신호는 지금 자리와 가는 곳을 싣는다(쓰기는 늘지 않는다)', async () => {
  const t = setup({ place: 'village', sparse: true, at: { x: 10, z: 20 } }); t.together.start(); await tick();
  t.walking = true; t.dest = { x: 25, z: 20 };
  assert.equal(t.together.walk({ x: 25, z: 20 }), false);
  t.pos.x = 20;
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.writes.length, 2);
  assert.deepEqual([t.writes[1].from, t.writes[1].to], [{ x: 20, z: 20 }, { x: 25, z: 20 }]);
  // 멈춘 뒤의 생존 신호는 멈춘 자리를 싣는다
  t.walking = false; t.dest = null; t.pos.x = 25;
  await t.advance(HEARTBEAT_MS);
  assert.equal(t.writes.length, 3);
  assert.deepEqual(t.writes[2].to, { x: 25, z: 20 });
  await t.advance(HEARTBEAT_MS);
  assert.deepEqual([t.writes.length, t.writes[3].seq, t.writes[3].to], [4, 3, { x: 25, z: 20 }]);
});
// 두 화면이 같은 서버를 본다. 둘 다 혼자였다가(걸음을 보내지 않던 상태) 서로를 다시 찾는다
test('마을: 두 사람이 모두 자리를 비웠다 돌아와도 서로를 지금 자리에서 다시 본다', async () => {
  let time = 0, ids = 0;
  const queue = new Map(), docs = new Map(), subs = new Set();
  const emit = () => { const list = [...docs].map(([mark, v]) => ({ mark, data: v.data, at: v.at })); for (const fn of [...subs]) fn(list); };
  const timers = { set(fn, ms) { const id = ++ids; queue.set(id, { fn, at: time + ms }); return id; }, clear(id) { queue.delete(id); } };
  async function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...queue.entries()].filter(([, q]) => q.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      queue.delete(next[0]); time = Math.max(time, next[1].at); next[1].fn(); await tick();
    }
    time = end; await tick();
  }
  const make = (uid, mark, at, seed) => {
    const me = { pos: { ...at }, writes: [], shown: new Map() };
    me.together = createTogether({ uid, mark, place: 'village', sparse: true, members: () => ({ tree: A, wind: B }),
      source: { watch(fn) { subs.add(fn); return () => subs.delete(fn); },
        write(doc) { me.writes.push(doc); docs.set(mark, { data: doc, at: SERVER + time }); emit(); return Promise.resolve(); } },
      position: () => ({ ...me.pos }), walking: () => false, friendPosition: (m) => me.shown.get(m) ?? null,
      onFriend(m, step) { if (step.action === 'leave') me.shown.delete(m); else me.shown.set(m, step.snap && !step.to ? step.snap : (step.at ?? step.to)); },
      now: () => time, random: () => seed, timers });
    return me;
  };
  const a = make(A, 'tree', { x: 12, z: 14 }, 0.1), b = make(B, 'wind', { x: 20, z: 20 }, 0.7);
  a.together.start(); b.together.start(); await advance(SEND_GAP_MS * 2);
  assert.deepEqual([a.shown.get('wind'), b.shown.get('tree')], [{ x: 20, z: 20 }, { x: 12, z: 14 }]);
  // 둘 다 방에 들어간다 → 서로 보이지 않는다
  a.together.setVisible(false); b.together.setVisible(false); await advance(SEND_GAP_MS * 2);
  assert.deepEqual([a.together.present, b.together.present], [[], []]);
  // 방 안에서 자리가 바뀌지는 않지만, 나올 때의 자리는 다르다(문 앞). 한 사람이 먼저 나와 혼자 걷는다
  a.pos.x = 30; a.pos.z = 5;
  a.together.setVisible(true); await advance(SEND_GAP_MS * 2);
  a.pos.x = 34; assert.equal(a.together.walk({ x: 34, z: 5 }), false);
  b.pos.x = -20; b.pos.z = 10;
  b.together.setVisible(true); await advance(SEND_GAP_MS * 3);
  assert.deepEqual([a.together.present, b.together.present], [['wind'], ['tree']]);
  assert.deepEqual([a.shown.get('wind'), b.shown.get('tree')], [{ x: -20, z: 10 }, { x: 34, z: 5 }]);
});
