// 마을에서 모르는 회원을 알아보기 위한 쉼터 다시 읽기 (src/village-members.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemberLookup, MEMBER_REFRESH_MS, MEMBER_TRIES } from '../src/village-members.js';

const ME = 'ownerAa123456789', WIND = 'friendBb98765432', GHOST = 'goneCc1122334455';
const tick = () => new Promise((resolve) => setImmediate(resolve));
const doc = (mark, uid) => ({ mark, data: { uid }, at: 1 });
function setup({ since = -Infinity } = {}) {
  let time = 0; const results = [];
  const state = { members: { tree: ME }, server: { tree: ME }, fail: 0, hold: null, calls: 0 };
  const lookup = createMemberLookup({ now: () => time, since, read() {
    state.calls++;
    if (state.hold) return new Promise((resolve) => { state.hold = resolve; });
    if (state.fail > 0) { state.fail--; return Promise.reject(new Error('네트워크 오류')); }
    return Promise.resolve({ members: { ...state.server } });
  } });
  // 화면이 하는 것과 같다: 읽은 것이 있으면 회원을 바꾼다
  async function see(docs) {
    const reading = lookup.note(docs, state.members, 'tree');
    if (!reading) return false;
    const shelter = await reading; results.push(shelter);
    if (shelter) state.members = shelter.members;
    return true;
  }
  return { lookup, state, results, see, pass(ms) { time += ms; } };
}

test('모르는 회원의 글이 보이면 쉼터를 다시 읽어 새 회원을 알아본다', async () => {
  const t = setup(); t.state.server.wind = WIND;
  assert.equal(await t.see([doc('tree', ME), doc('wind', WIND)]), true);
  assert.deepEqual([t.state.calls, t.state.members.wind], [1, WIND]);
  // 알아본 뒤에는 다시 읽지 않는다
  t.pass(MEMBER_REFRESH_MS * 3);
  assert.equal(await t.see([doc('tree', ME), doc('wind', WIND)]), false);
  assert.equal(t.state.calls, 1);
});
test('첫 읽기가 실패해도 1분 뒤 다시 읽어 새 회원을 알아본다', async () => {
  const t = setup({ since: 0 }); t.state.server.wind = WIND; t.state.fail = 1;
  t.pass(MEMBER_REFRESH_MS + 1000);
  assert.equal(await t.see([doc('wind', WIND)]), true);
  assert.deepEqual([t.state.calls, t.results[0], t.state.members.wind], [1, null, undefined]);
  // 1분 안에는 다시 묻지 않는다
  t.pass(MEMBER_REFRESH_MS - 1);
  assert.equal(await t.see([doc('wind', WIND)]), false);
  t.pass(1);
  assert.equal(await t.see([doc('wind', WIND)]), true);
  assert.deepEqual([t.state.calls, t.state.members.wind], [2, WIND]);
});
test('읽기가 계속 실패하면 1분에 한 번씩 계속 다시 묻는다(실패는 세지 않는다)', async () => {
  const t = setup(); t.state.server.wind = WIND; t.state.fail = MEMBER_TRIES + 2;
  for (let i = 0; i < MEMBER_TRIES + 2; i++) { assert.equal(await t.see([doc('wind', WIND)]), true); t.pass(MEMBER_REFRESH_MS); }
  assert.equal(t.state.members.wind, undefined);
  assert.equal(await t.see([doc('wind', WIND)]), true);
  assert.deepEqual([t.state.calls, t.state.members.wind], [MEMBER_TRIES + 3, WIND]);
});
test('읽은 것이 조금 전의 것이면 다음 차례에 다시 읽는다', async () => {
  const t = setup();
  assert.equal(await t.see([doc('wind', WIND)]), true); // 서버에 아직 실리지 않았다
  assert.equal(t.state.members.wind, undefined);
  t.state.server.wind = WIND; t.pass(MEMBER_REFRESH_MS);
  assert.equal(await t.see([doc('wind', WIND)]), true);
  assert.deepEqual([t.state.calls, t.state.members.wind], [2, WIND]);
});
test('나간 회원이 남긴 문서로는 몇 번만 읽고 그친다', async () => {
  const t = setup();
  for (let i = 0; i < MEMBER_TRIES + 4; i++) { await t.see([doc('moon', GHOST)]); t.pass(MEMBER_REFRESH_MS); }
  assert.equal(t.state.calls, MEMBER_TRIES);
  // 그 뒤에 다른 새 회원이 오면 다시 읽는다
  t.state.server.wind = WIND;
  assert.equal(await t.see([doc('moon', GHOST), doc('wind', WIND)]), true);
  assert.deepEqual([t.state.calls, t.state.members.wind], [MEMBER_TRIES + 1, WIND]);
});
test('읽는 중에는 또 읽지 않고, 화면을 열 때 읽은 뒤 1분 안에도 읽지 않는다', async () => {
  const t = setup({ since: 0 }); t.state.server.wind = WIND;
  t.pass(MEMBER_REFRESH_MS - 1);
  assert.equal(t.lookup.note([doc('wind', WIND)], t.state.members, 'tree'), null);
  t.pass(1); t.state.hold = true;
  const reading = t.lookup.note([doc('wind', WIND)], t.state.members, 'tree');
  assert.ok(reading); await tick();
  t.pass(MEMBER_REFRESH_MS * 2);
  assert.equal(t.lookup.note([doc('wind', WIND)], t.state.members, 'tree'), null, '읽는 중');
  assert.equal(t.lookup.busy, true);
  t.state.hold({ members: { ...t.state.server } });
  assert.deepEqual((await reading).members, { tree: ME, wind: WIND });
  assert.deepEqual([t.lookup.busy, t.state.calls, t.lookup.reads], [false, 1, 1]);
});
test('내 표식, 아는 회원, 형식이 틀린 글은 읽기를 부르지 않는다', () => {
  const t = setup();
  const members = { tree: ME, wind: WIND };
  for (const docs of [[doc('tree', 'otherScreen12345')], [doc('wind', WIND)], [doc('sun', GHOST)], [{ mark: 'moon', data: {} }], [{ mark: 'moon', data: { uid: 7 } }], [null], 'x', null]) {
    assert.equal(t.lookup.note(docs, members, 'tree'), null);
  }
  assert.equal(t.state.calls, 0);
});
