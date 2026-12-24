// 친구 사이의 거래(shelters/{쉼터}/trades)의 보안 규칙과 서비스를 실제 Firestore 에뮬레이터에서 검사한다. 운영 Firebase 에는 접근하지 않는다.
// 실행: firebase emulators:exec --project demo-maeul-online --only firestore "node test/firestore-trades.mjs"
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, collection, collectionGroup, query, where, limit, serverTimestamp, Timestamp, runTransaction, getDocFromServer, onSnapshot, setLogLevel } from 'firebase/firestore';
import { createShelterService } from '../src/shelter-service.js';
import { createTradeService } from '../src/trade-service.js';
import { takenHere } from '../src/trade.js';

setLogLevel('silent');
const env = await initializeTestEnvironment({ projectId: 'demo-maeul-trades', firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
const api = { doc, setDoc, collection, query, where, limit, serverTimestamp, runTransaction, getDocFromServer, onSnapshot };
let checks = 0;
const yes = async (action, name) => { try { await assertSucceeds(action); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } checks++; console.log('통과 허용:', name); };
const no = async (action, name) => { try { await assertFails(action); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } checks++; console.log('통과 차단:', name); };
const same = (a, b, name) => { assert.deepEqual(a, b, name); checks++; console.log('통과', name); };
try {
  const A = 'aliceAa12345678', B = 'bobbyBb12345678', C = 'carolCc12345678', X = 'outerXx12345678';
  const login = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['google-' + uid] } } }).firestore();
  const [a, b, c, x] = [A, B, C, X].map(login), anon = env.unauthenticatedContext().firestore();
  const shelter = (db, uid) => createShelterService({ uid, db, api }), trades = (db, uid) => createTradeService({ uid, db, api, signedUid: () => uid });
  const room = 'RoomRoomRoomRoom1234';
  await shelter(a, A).create(room); await shelter(b, B).join(room); await shelter(c, C).join(room);
  let made = 0; const id = () => 'Trade' + String(++made).padStart(15, '0');
  const at = (db, t, r = room) => doc(db, 'shelters', r, 'trades', t), list = (db) => query(collection(db, 'shelters', room, 'trades'), where('state', '==', 'open'), limit(24));
  const offer = (more = {}) => ({ version: 1, uid: A, mark: 'tree', give: { id: 'turnip', n: 3 }, want: { id: 'apple', n: 2 }, to: '', state: 'open', by: '', byMark: '', claim: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...more });
  const KEY = 'ClaimClaimClaimClaim', take = (uid, mark) => ({ state: 'taken', by: uid, byMark: mark, claim: KEY, updatedAt: serverTimestamp() }), cancel = () => ({ state: 'cancelled', updatedAt: serverTimestamp() });

  // 내놓기
  const first = id();
  await yes(setDoc(at(a, first), offer()), '회원이 내놓기');
  await yes(setDoc(at(a, id()), offer({ want: null })), '바라는 것 없이 건네기');
  await yes(setDoc(at(a, id()), offer({ give: { id: 'new_fruit', n: 1 } })), '앞으로 늘어날 종류(규칙을 다시 게시하지 않게)');
  await no(setDoc(at(anon, id()), offer()), '로그인 없이 내놓기');
  await no(setDoc(at(x, id()), offer({ uid: X })), '회원이 아닌 사람이 내놓기');
  await no(setDoc(at(b, id()), offer()), '남의 이름으로 내놓기');
  await no(setDoc(at(b, id()), offer({ uid: B })), '남의 표식으로 내놓기');
  await no(setDoc(at(a, 'short'), offer()), '번호의 꼴이 다름');
  for (const [name, more] of Object.entries({
    '수 0': { give: { id: 'turnip', n: 0 } }, '수 100': { give: { id: 'turnip', n: 100 } }, '소수': { give: { id: 'turnip', n: 1.5 } }, '음수를 바람': { want: { id: 'apple', n: -1 } }, '글자인 수': { give: { id: 'turnip', n: '3' } },
    '종류의 꼴이 다름': { give: { id: 'Turnip<b>', n: 1 } }, '긴 종류': { give: { id: 'a'.repeat(33), n: 1 } }, '같은 것끼리': { want: { id: 'turnip', n: 1 } }, '물건에 덧붙인 칸': { give: { id: 'turnip', n: 1, note: 'x' } },
    '이미 받은 것으로 만들기': { state: 'taken', by: B, byMark: 'wind' }, '받은 사람을 미리 적기': { by: B }, '받은 표시를 미리 적기': { claim: KEY }, '모르는 상태': { state: 'held' }, '회원이 아닌 사람에게': { to: X }, '나에게': { to: A }, '받을 사람이 글자가 아님': { to: null }, '덧붙인 칸': { note: '글' }, '글자를 바람': { want: 'apple' }, '목록을 바람': { want: ['apple', 1] }, '없음 대신 거짓': { want: false }, '빈 물건': { give: null }, '다른 판': { version: 2 }, '지난 시각': { createdAt: Timestamp.fromMillis(1000) },
  })) await no(setDoc(at(a, id()), offer(more)), '내놓기: ' + name);
  { const { want, ...short } = offer(); await no(setDoc(at(a, id()), short), '내놓기: 빠진 칸'); }

  await yes(setDoc(at(a, id()), offer({ state: 'cancelled' })), '처음부터 거둔 것으로 만들기(번호 막기)');

  // 읽기
  await yes(getDocs(list(b)), '회원이 열린 거래의 목록 읽기'); await yes(getDoc(at(b, first)), '회원이 하나 읽기'); await yes(getDoc(at(b, id())), '회원이 없는 번호 읽어 보기');
  await no(getDocs(list(x)), '회원이 아닌 사람의 목록 읽기'); await no(getDoc(at(x, first)), '회원이 아닌 사람의 하나 읽기'); await no(getDoc(at(x, id())), '회원이 아닌 사람이 없는 번호 읽기');
  await no(getDocs(list(anon)), '로그인 없는 목록 읽기'); await no(getDocs(collectionGroup(b, 'trades')), '모든 쉼터의 거래를 한꺼번에 읽기');
  await no(getDocs(query(collection(b, 'shelters', room, 'trades'), limit(24))), '끝난 거래까지 목록으로 읽기'); await no(getDocs(query(collection(b, 'shelters', room, 'trades'), where('state', '==', 'open'))), '수를 정하지 않은 목록 읽기');

  // 받기
  await no(updateDoc(at(a, first), take(A, 'tree')), '내가 내놓은 것을 내가 받기');
  await no(updateDoc(at(x, first), take(X, 'moon')), '회원이 아닌 사람이 받기');
  await no(updateDoc(at(b, first), take(C, 'star')), '남의 이름으로 받기'); await no(updateDoc(at(b, first), take(B, 'star')), '남의 표식으로 받기');
  await no(updateDoc(at(b, first), { ...take(B, 'wind'), give: { id: 'turnip', n: 99 } }), '받으면서 수 늘리기'); await no(updateDoc(at(b, first), { ...take(B, 'wind'), want: null }), '받으면서 바라는 것 지우기');
  await no(updateDoc(at(b, first), { ...take(B, 'wind'), uid: C }), '받으면서 내놓은 사람 바꾸기'); await no(updateDoc(at(b, first), cancel()), '남의 거래 거두기');
  await no(updateDoc(at(b, first), { ...take(B, 'wind'), claim: '' }), '표시 없이 받기'); await no(updateDoc(at(b, first), { ...take(B, 'wind'), createdAt: serverTimestamp() }), '받으면서 만든 시각 바꾸기'); await no(updateDoc(at(b, first), { ...take(B, 'wind'), note: 'x' }), '받으면서 칸 더하기'); await no(updateDoc(at(b, first), { ...take(B, 'wind'), updatedAt: Timestamp.fromMillis(1000) }), '지난 시각으로 받기'); await no(updateDoc(at(a, first), { ...cancel(), by: B }), '거두면서 받은 사람 적기');
  await no(updateDoc(at(a, first), { give: { id: 'turnip', n: 1 }, updatedAt: serverTimestamp() }), '내놓은 뒤 수 바꾸기');
  await yes(updateDoc(at(b, first), take(B, 'wind')), '친구가 받기');
  await no(updateDoc(at(c, first), take(C, 'star')), '이미 받은 것을 또 받기'); await no(updateDoc(at(b, first), take(B, 'wind')), '같은 사람이 두 번 받기');
  await no(updateDoc(at(a, first), cancel()), '받은 뒤에 거두기'); await no(setDoc(at(a, first), offer()), '끝난 거래를 다시 열기');
  await no(deleteDoc(at(a, first)), '거래 지우기'); await no(deleteDoc(at(b, first)), '받은 사람이 지우기');
  const second = id(); await setDoc(at(a, second), offer());
  await yes(updateDoc(at(a, second), cancel()), '내놓은 사람이 거두기'); await no(updateDoc(at(b, second), take(B, 'wind')), '거둔 것을 받기');

  // 받을 사람을 정한 거래
  const third = id(); await yes(setDoc(at(a, third), offer({ want: null, to: C })), '한 친구에게만 건네기');
  await no(updateDoc(at(b, third), take(B, 'wind')), '다른 친구에게 건넨 것을 받기'); await no(updateDoc(at(c, third), { ...take(C, 'star'), to: '' }), '받으면서 받을 사람 바꾸기'); await no(updateDoc(at(a, third), { ...cancel(), to: B }), '거두면서 받을 사람 바꾸기');
  await yes(updateDoc(at(c, third), take(C, 'star')), '건네받을 친구가 받기');

  // 서비스: 응답을 잃고 다시 하기, 함께 받기
  const sa = trades(a, A), sb = trades(b, B), sc = trades(c, C), goods = { mark: 'tree', give: { id: 'honey', n: 2 }, want: { id: 'carp', n: 1 } };
  const t1 = sa.newId(room), posted = await sa.post(room, t1, goods);
  same([posted.state, posted.give], ['open', goods.give], '서비스로 내놓기'); same(await sa.post(room, t1, goods), posted, '같은 번호로 다시 내놓아도 하나');
  await assert.rejects(sa.post(room, t1, { ...goods, give: { id: 'honey', n: 3 } }), /이미 쓰인/); await assert.rejects(sb.post(room, t1, { ...goods, mark: 'wind' }), /이미 쓰인/); checks++;
  const claims = { [B]: sb.newClaim(room), [C]: sc.newClaim(room) };
  const race = await Promise.all([sb.take(room, t1, 'wind', claims[B]), sc.take(room, t1, 'star', claims[C])]);
  same([race[0].state, race[0].by, race[1].by], ['taken', race[0].by, race[0].by], '둘이 함께 받아도 받은 사람은 하나이고 둘 다 같은 답을 듣는다');
  const winner = race[0].by === B ? sb : sc, mark = race[0].by === B ? 'wind' : 'star';
  same(takenHere(await winner.take(room, t1, mark, claims[winner.uid]), winner.uid, claims[winner.uid]), true, '받은 기기가 다시 물어도 받은 것 그대로'); same((await sa.cancel(room, t1, goods)).state, 'taken', '받은 뒤에 거두려 하면 받은 것을 안다');
  for (let i = 0; i < 6; i++) { const t = sa.newId(room); await sa.post(room, t, goods); const [p, q] = await Promise.all([sb.take(room, t, 'wind', claims[B]), sa.cancel(room, t, goods)]); assert.deepEqual([p.state, p.by], [q.state, q.by]); assert.notEqual(p.state, 'open'); }
  same(true, true, '받기와 거두기가 엇갈려도 결말은 하나(여섯 번)');

  const t0 = sa.newId(room); same((await sa.post(room, t0, { ...goods, want: null, to: C })).to, C, '서비스로 한 친구에게 건네기'); await assert.rejects(sb.take(room, t0, 'wind', claims[B]), /다른 친구/); same((await sa.cancel(room, t0, { ...goods, want: null })).state, 'cancelled', '한 친구에게 건넨 것 거두기');
  // 회원인데 거래만 거절되면(규칙이 되돌아감) 없는 것으로 읽지 않는다
  const denied = { ...api, runTransaction: async () => { throw Object.assign(new Error('거절'), { code: 'permission-denied' }); }, getDocFromServer: (d) => { if (d.path.includes('/trades/')) throw Object.assign(new Error('거절'), { code: 'permission-denied' }); return getDocFromServer(d); } };
  await assert.rejects(createTradeService({ uid: A, db: a, api: denied, signedUid: () => A }).cancel(room, t0, goods), (e) => e.code === 'permission-denied'); checks++; console.log('통과 회원인데 거절되면 끝난 것으로 읽지 않는다');

  // 같은 계정의 두 기기가 함께 받는다
  const twin = trades(login(B), B), keys = [sb.newClaim(room), twin.newClaim(room)], t6 = sa.newId(room); await sa.post(room, t6, { ...goods, want: null });
  const pair = await Promise.all([sb.take(room, t6, 'wind', keys[0]), twin.take(room, t6, 'wind', keys[1])]);
  same(pair.map((t, i) => takenHere(t, B, keys[i])).sort(), [false, true], '한 계정의 두 기기가 함께 받아도 한 기기만 받은 것이 된다');
  // 기다리기를 그만둔 쓰기가 뒤늦게 도착한다: 커밋을 늦춘 서비스로 만든다
  const slow = (ms) => ({ ...api, runTransaction: (db, run) => runTransaction(db, async (tx) => { const out = await run(tx); await new Promise((done) => setTimeout(done, ms)); return out; }) });
  const lateA = createTradeService({ uid: A, db: a, api: slow(900), signedUid: () => A }), lateB = createTradeService({ uid: B, db: b, api: slow(900), signedUid: () => B });
  const t7 = sa.newId(room), late = lateA.post(room, t7, goods); same(await sa.get(room, t7), null, '늦은 내놓기: 아직은 문서가 없다');
  same((await sa.cancel(room, t7, goods)).state, 'cancelled', '늦은 내놓기: 거두면 번호를 막는다'); same([(await late).state, (await sa.get(room, t7)).state], ['cancelled', 'cancelled'], '늦은 내놓기: 뒤늦게 도착해도 열리지 않고 같은 결말을 안다');
  const t8 = sa.newId(room); await sa.post(room, t8, goods); const lateTake = lateB.take(room, t8, 'wind', keys[0]); same((await sb.get(room, t8)).state, 'open', '늦은 받기: 아직은 열려 있다');
  same(takenHere(await sb.take(room, t8, 'wind', keys[0]), B, keys[0]), true, '늦은 받기: 같은 표시로 다시 받는다'); same(takenHere(await lateTake, B, keys[0]), true, '늦은 받기: 뒤늦게 도착해도 받은 것은 하나다');
  // 모르는 종류와 꼴
  const t9 = id(); await setDoc(at(a, t9), offer({ give: { id: 'new_fruit', n: 1 } }));
  await assert.rejects(sa.post(room, sa.newId(room), { ...goods, give: { id: 'new_fruit', n: 1 } }), /내놓을 물건/); await assert.rejects(sb.take(room, t9, 'wind', keys[0]), /새로 고친/); same((await sa.cancel(room, t9, { mark: 'tree', give: { id: 'new_fruit', n: 1 }, want: offer().want })).state, 'cancelled', '이 판이 모르는 종류는 내놓거나 받지 못하지만 거둘 수는 있다');

  // 나간 회원
  const t2 = sc.newId(room), t3 = sc.newId(room), t4 = sa.newId(room); await sc.post(room, t2, { ...goods, mark: 'star' }); await sc.post(room, t3, { ...goods, mark: 'star' }); await sa.post(room, t4, goods); await sc.take(room, t4, 'star', claims[C]); await sb.take(room, t2, 'wind', claims[B]); const t10 = sc.newId(room), t11 = sa.newId(room); await sa.post(room, t11, goods);
  await shelter(c, C).command(room, { type: 'leave', mark: 'star' });
  same((await sc.get(room, t2)).by, B, '나간 뒤에도 내가 내놓은 거래의 결과를 읽는다'); same((await sc.get(room, t4)).by, C, '나간 뒤에도 내가 받은 거래를 읽는다');
  same((await sc.cancel(room, t3, { ...goods, mark: 'star' })).state, 'cancelled', '나간 뒤에도 내놓은 것을 거둔다');
  same((await sc.cancel(room, t10, { ...goods, mark: 'star' })).state, 'gone', '나간 뒤에 만들어지지 않은 내 거래를 거두면 없는 것을 안다'); same((await sc.take(room, t11, 'star', claims[C])).state, 'gone', '나간 뒤에 받지 못한 거래는 없는 것으로 안다');
  await assert.rejects(createTradeService({ uid: C, db: c, api, signedUid: () => null }).cancel(room, t10, { ...goods, mark: 'star' }), (e) => e.code === 'permission-denied'); checks++; console.log('통과 로그아웃한 채 거절된 것은 없는 것으로 읽지 않는다');
  const t5 = sa.newId(room); await sa.post(room, t5, goods); await no(getDoc(at(c, t5)), '나간 사람이 남의 거래 읽기'); await no(updateDoc(at(c, t5), take(C, 'star')), '나간 사람이 받기'); await no(setDoc(at(c, id()), offer({ uid: C, mark: 'star' })), '나간 사람이 내놓기');

  // 다른 표식으로 다시 들어온 사람: 앞의 사람이 비운 자리를 바꿔 앉아도 내 거래다
  await shelter(c, C).join(room); await shelter(b, B).command(room, { type: 'leave', mark: 'wind' }); const t12 = sc.newId(room); await sc.post(room, t12, { ...goods, mark: 'star' });
  await shelter(c, C).command(room, { type: 'leave', mark: 'star' }); await shelter(c, C).join(room); same((await sc.post(room, t12, { ...goods, mark: 'wind' })).mark, 'star', '다른 표식으로 다시 들어와 같은 번호로 물어도 내 거래다'); await sc.cancel(room, t12, { ...goods, mark: 'wind' }); await shelter(b, B).join(room);

  // 듣기
  let stop, timer;
  try {
    const seen = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('거래 감시 응답 없음')), 15000); let had = false; stop = sb.watch(room, (rows) => { if (rows.some((t) => t.id === t5)) { if (!had) { had = true; sa.cancel(room, t5, goods); } } else if (had) resolve(rows); }, (ok, error) => { if (error) reject(error); }); });
    const rows = await seen; same(rows.every((t) => t.state === 'open' && t.give.id !== 'new_fruit'), true, '열린 것만 듣고, 거두면 목록에서 빠지고, 모르는 종류는 거른다');
  } finally { clearTimeout(timer); stop?.(); }
  console.log('친구 거래 보안 규칙 시험 전체 통과:', checks);
} finally { await env.cleanup(); }
