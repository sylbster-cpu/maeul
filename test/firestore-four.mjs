// 네 사람이 한 쉼터를 함께 쓰는 것을 실제 규칙(에뮬레이터)과 실제 서비스 코드로 본다. 운영 Firebase 에는 접근하지 않는다.
// 실행: firebase emulators:exec --project demo-maeul-online --only firestore "node test/firestore-four.mjs"
// 확인하는 것: 셋이 한꺼번에 들어온다, 넷이 동시에 꾸며도 저장됐다고 들은 것은 모두 남고 거절됐다고 들은 것은 남지 않는다,
// 둘이 끊겼다 돌아와도 넷이 같은 쉼터를 본다, 화면을 닫았다 열어도 같다, 넷이 서로의 걸음과 떠남을 본다.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, collection, serverTimestamp, runTransaction, getDocFromServer, onSnapshot, disableNetwork, enableNetwork, setLogLevel } from 'firebase/firestore';
import { createShelterService } from '../src/shelter-service.js';
import { createShelterSession } from '../src/shelter-session.js';
import { createPresenceService } from '../src/shelter-presence-service.js';
import { createTogether } from '../src/shelter-together.js';
import { MARKS, SLOTS, memberMark, validCell } from '../src/shelter-state.js';

setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId: 'demo-maeul-four', firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
const api = { doc, setDoc, collection, serverTimestamp, runTransaction, getDocFromServer, onSnapshot };
let checks = 0;
const ok = (name) => { checks++; console.log('통과', name); };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// 고정 시간이 아니라 그렇게 될 때까지 기다린다
async function until(test, name, limit = 20000) {
  for (const end = Date.now() + limit; Date.now() < end; await sleep(25)) if (test()) return;
  assert.fail(`${name}: ${limit / 1000}초 안에 되지 않음`);
}
// 같은 수에서 시작하면 같은 순서로 고른다(누가 먼저 닿는지는 그때마다 다르다)
let seed = Number(process.env.SEED) || 20261225;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(random() * list.length)];

const ROOM = 'FourFourFourFour1234';
const login = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['google-' + uid] } } }).firestore();
const people = ['aliceAa12345678', 'bobbyBb12345678', 'carolCc12345678', 'daisyDd12345678'].map((uid) => {
  const db = login(uid);
  return { uid, db, service: createShelterService({ uid, db, api }), mine: {}, saved: 0, refused: {} };
});
const [owner, ...guests] = people;

function open(person, initial) {
  person.session = createShelterSession({ service: person.service, id: ROOM, initial, onStatus: (s) => { person.heard = s.connected; } });
  person.heard = false; person.session.start();
}
const state = (person) => person.session.state;
// 내가 놓은 것. 다른 사람은 내 가구를 바꾸지 못하므로, 저장됐다고 들은 명령만 이어 붙인 것과 같아야 한다
const ownPieces = (s, person) => s.items[person.mark];

// 좁은 자리(9칸)에 몰아 놓아 자주 부딪히게 한다
const CROWD = ['5_5', '6_5', '7_5', '5_6', '6_6', '7_6', '5_7', '6_7', '7_7'];
assert.ok(CROWD.every(validCell));
function nextCommand(person) {
  const items = ownPieces(state(person), person), used = Object.keys(items), free = SLOTS.filter((slot) => !items[slot]);
  const { mark } = person;
  const type = !used.length ? 'place' : pick(free.length ? ['place', 'place', 'move', 'rotate', 'remove'] : ['move', 'rotate', 'remove']);
  if (type === 'place') return { type, mark, slot: free[0], piece: { kind: pick(['stool', 'plant', 'lamp']), cell: pick(CROWD), rot: Math.floor(random() * 4) } };
  const slot = pick(used), was = items[slot];
  if (type === 'remove') return { type, mark, slot, expect: { ...was } };
  if (type === 'rotate') return { type, mark, slot, expect: { ...was }, piece: { ...was, rot: (was.rot + 1) % 4 } };
  return { type, mark, slot, expect: { ...was }, piece: { ...was, cell: pick(CROWD) } };
}
async function act(person) {
  const cmd = nextCommand(person);
  try { await person.session.command(cmd); }
  catch (error) { person.refused[error.message] = (person.refused[error.message] ?? 0) + 1; return false; }
  person.saved++;
  if (cmd.type === 'remove') delete person.mine[cmd.slot]; else person.mine[cmd.slot] = { ...cmd.piece };
  return true;
}
const decorate = (person, times) => (async () => { for (let i = 0; i < times; i++) { await act(person); await sleep(random() * 30); } })();
async function sameForAll(name) {
  const server = await owner.service.get(ROOM);
  await until(() => people.every((p) => state(p).revision === server.revision), name);
  for (const p of people) {
    assert.deepEqual(state(p), server, `${name}: ${p.mark}의 화면이 서버와 다름`);
    assert.deepEqual(ownPieces(server, p), p.mine, `${name}: ${p.mark}이(가) 저장됐다고 들은 것과 남은 것이 다름`);
  }
  return server;
}

const together = [];
try {
  // 셋이 한꺼번에 들어온다
  await env.clearFirestore(); // 앞서 돌린 시험의 쉼터가 에뮬레이터에 남아 있을 수 있다
  await owner.service.create(ROOM);
  await Promise.all(guests.map((p) => p.service.join(ROOM)));
  const first = await owner.service.get(ROOM);
  for (const p of people) p.mark = memberMark(first, p.uid);
  assert.deepEqual(people.map((p) => p.mark).sort(), [...MARKS].sort());
  ok('셋이 한꺼번에 들어와 서로 다른 표식을 받는다');
  const fifth = login('extraEe12345678');
  await assert.rejects(createShelterService({ uid: 'extraEe12345678', db: fifth, api }).join(ROOM), /네 사람이 모두/);
  ok('다섯째는 자리가 없다는 말을 듣는다');

  // 넷이 동시에 꾸민다
  for (const p of people) open(p, first);
  await until(() => people.every((p) => p.heard), '넷의 연결'); // 세션의 connected 는 처음부터 참이라 서버의 소식을 기다린다
  // 막 띄운 에뮬레이터는 느려서 저장이 더 오래 겹친다. 몸을 푼 뒤부터 센다
  await Promise.all(people.map((p) => decorate(p, 3)));
  const warm = await sameForAll('몸 풀기');
  for (const p of people) { p.saved = 0; p.refused = {}; }
  const began = Date.now();
  await Promise.all(people.map((p) => decorate(p, 25)));
  const spent = Date.now() - began;
  const storm = await sameForAll('넷이 동시에 꾸민 뒤');
  const saved = () => people.reduce((n, p) => n + p.saved, 0);
  assert.equal(storm.revision, warm.revision + saved(), '저장됐다고 들은 수와 판 번호가 다름');
  ok(`넷이 100번을 동시에 꾸며도 넷의 화면과 서버가 같고, 저장됐다고 들은 것(${saved()}번)만 남는다 (${(spent / 1000).toFixed(1)}초)`);
  const reasons = {};
  for (const p of people) for (const [why, n] of Object.entries(p.refused)) reasons[why] = (reasons[why] ?? 0) + n;
  console.log('  거절된 까닭:', JSON.stringify(reasons));
  // 칸이 겹친 것은 당연한 거절이다. 권한 오류나 "잠시 뒤 다시"는 겹친 저장을 앱이 풀지 못한 것이다
  const unsolved = Object.entries(reasons).filter(([why]) => !/칸/.test(why)).reduce((n, [, times]) => n + times, 0);
  assert.ok(unsolved <= 10, `앱이 풀지 못한 겹침이 ${unsolved}번`);
  ok(`칸이 겹친 것 말고는 거의 모두 저장된다(풀지 못한 겹침 ${unsolved}번)`);

  // 둘이 끊긴 동안 남은 둘이 계속 꾸미고, 끊긴 둘은 저장되지 않는다는 말을 듣는다
  const [, , c, d] = people;
  await Promise.all([disableNetwork(c.db), disableNetwork(d.db)]);
  await until(() => !c.session.connected && !d.session.connected, '끊김을 앎');
  await assert.rejects(c.session.command(nextCommand(c)), /연결이 돌아온 뒤/);
  await Promise.all([owner, guests[0]].map((p) => decorate(p, 8)));
  await until(() => state(owner).revision === state(guests[0]).revision, '남은 둘의 화면');
  assert.ok(state(c).revision < state(owner).revision);
  ok('끊긴 두 사람은 꾸밀 수 없다는 말을 듣고, 남은 둘은 계속 꾸민다');
  await Promise.all([enableNetwork(c.db), enableNetwork(d.db)]);
  await until(() => c.session.connected && d.session.connected, '다시 이어짐');
  await sameForAll('다시 이어진 뒤');
  await Promise.all(people.map((p) => decorate(p, 5)));
  await sameForAll('다시 이어져 함께 꾸민 뒤');
  ok('다시 이어지면 넷이 같은 쉼터를 보고 함께 꾸민다');

  // 저장하는 도중에 화면을 닫고 다시 연다. 그 명령은 됐을 수도 안 됐을 수도 있으므로 서버에서 읽은 것이 기준이다
  const cut = d.session.command(nextCommand(d)).then(() => 0, () => 0);
  d.session.close(); await cut;
  open(d, await d.service.join(ROOM));
  d.mine = structuredClone(ownPieces(state(d), d));
  assert.equal(memberMark(state(d), d.uid), d.mark);
  await Promise.all(people.map((p) => decorate(p, 5)));
  await sameForAll('닫았다 연 뒤');
  ok('저장하다 닫은 화면을 다시 열어도 같은 표식이고, 넷이 같은 쉼터를 본다');

  // 넷이 함께 걷는다
  for (const p of people) {
    p.at = { x: 1 + MARKS.indexOf(p.mark) * 3, z: 4 }; p.sees = new Map(); p.waved = 0;
    p.walk = createTogether({ uid: p.uid, mark: p.mark, source: createPresenceService({ uid: p.uid, db: p.db, api }).source(ROOM, p.mark),
      members: () => state(p).members, position: () => ({ ...p.at }), walking: () => false,
      friendPosition: (m) => p.sees.get(m) ?? null,
      onFriend(m, step) {
        if (step.action === 'leave') { p.sees.delete(m); return; }
        const to = step.to ?? step.at; if (to) p.sees.set(m, to);
        if (step.wave) p.waved++;
      },
      onStatus({ available, error }) { if (!available) p.off = error; } });
    together.push(p.walk); p.walk.start();
  }
  const others = (p) => people.filter((q) => q !== p);
  const near = (a, b) => !!a && Math.hypot(a.x - b.x, a.z - b.z) < 0.3;
  const allSee = () => people.every((p) => others(p).every((q) => near(p.sees.get(q.mark), q.at)));
  await until(allSee, '넷이 서로를 봄');
  ok('넷이 서로를 제자리에서 본다');
  for (const p of people) { const to = { x: 11 - p.at.x, z: 9 }; p.walk.walk(to); p.at = to; }
  await until(allSee, '넷이 걸어간 자리');
  ok('넷이 동시에 걸어도 서로의 자리가 맞다');
  owner.walk.wave();
  await until(() => guests.every((p) => p.waved === 1), '손인사');
  assert.equal(owner.waved, 0);
  ok('한 사람의 손인사를 셋이 한 번씩 본다');
  d.walk.setVisible(false);
  await until(() => [owner, guests[0], c].every((p) => !p.sees.has(d.mark)), '떠남');
  d.walk.setVisible(true);
  await until(allSee, '돌아옴');
  ok('한 사람이 자리를 비우면 사라지고, 돌아오면 다시 보인다');
  assert.ok(people.every((p) => !p.off), '함께 걷기가 꺼진 화면이 있음');
} finally {
  for (const t of together) t.close();
  for (const p of people) p.session?.close();
  await env.cleanup();
}
console.log(`${checks} 통과`);
process.exit(0);
