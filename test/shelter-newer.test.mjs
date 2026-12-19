// 옛 화면이 모르는 새 가구가 든 쉼터 문서를 만났을 때(2026-12-19 GPT 지적의 뒤처리).
// 새 판이 가구 종류를 늘리면, 이미 열려 있던 옛 화면은 그 문서를 읽지 못한다. 읽지 못하는 것은 그대로 두고 까닭만 가려 새로 고치라고 알린다.
// 체험판(preview/v6)의 쉼터 규칙에는 이 안내가 없으므로 체험판 시험 실행기는 이 파일을 빌리지 않는다(run-tests.mjs 의 productionOnly)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createShelter, readShelter, validate, apply, SHELTER_NEWER, SHELTER_NEWER_CODE } from '../src/shelter-state.js';
import { createShelterSession } from '../src/shelter-session.js';
const A = 'ownerAa123456789', B = 'guestBb987654321', ID = 'AbCdEf0123456789GhIj';
const place = (mark, slot, cell, kind = 'stool', rot = 0) => ({ type: 'place', mark, slot, piece: { kind, cell, rot } });
const joined = () => apply(createShelter(A), B, { type: 'join', mark: 'wind' });

test('서버 상태 판독: 모양은 맞는데 모르는 종류의 가구는 새로 고치라고 가려 알린다', () => {
  const base = apply(joined(), B, place('wind', '0', '2_2', 'mackerel_stew'));
  const withKind = (kind, more = {}) => ({ ...base, items: { ...base.items, wind: { 0: { kind, cell: '2_2', rot: 0, ...more } } } });
  assert.doesNotThrow(() => readShelter(base));
  for (const kind of ['honey_jar', 'a', 'fish_stew_2']) {
    assert.throws(() => readShelter(withKind(kind)), (error) => error.message === SHELTER_NEWER && error.code === SHELTER_NEWER_CODE, kind);
  }
  // 가구 이름의 모양이 아니거나 다른 칸이 틀린 것은 전과 같이 맞지 않는 문서다
  for (const bad of [withKind('Honey'), withKind(''), withKind(3), withKind('x'.repeat(41)), withKind('honey jar'), withKind('honey_jar', { rot: 4 }), withKind('honey_jar', { extra: 1 })]) {
    assert.throws(() => readShelter(bad), (error) => error.message === '쉼터 정보가 맞지 않습니다' && error.code === undefined);
  }
  // 모르는 가구를 놓는 명령은 전과 같이 거절한다
  assert.equal(validate(joined(), B, place('wind', '0', '2_2', 'honey_jar')).ok, false);
});

test('세션: 읽지 못한 까닭이 새 판의 가구이면 그 안내를 상태에 싣고, 다시 읽히면 지운다', async () => {
  let connection, fail = null;
  const latest = joined(), seen = [];
  const newer = Object.assign(new Error(SHELTER_NEWER), { code: SHELTER_NEWER_CODE });
  const service = { uid: A, watch(_id, _cb, cs) { connection = cs; return () => {}; }, command() { return Promise.reject(new Error('x')); },
    async get() { if (fail) throw fail; return latest; } };
  const session = createShelterSession({ service, id: ID, initial: latest, onStatus: (s) => seen.push([s.connected, s.problem]) });
  session.start();
  connection(false, newer); assert.deepEqual(seen.at(-1), [false, SHELTER_NEWER]);
  connection(false, new Error('끊김')); assert.deepEqual(seen.at(-1), [false, ''], '다른 끊김은 안내를 싣지 않는다');
  connection(true); assert.deepEqual(seen.at(-1), [true, '']);
  // 다시 읽기가 같은 까닭으로 실패해도 안내가 실린다
  fail = newer; await assert.rejects(session.refresh(), (e) => e.code === SHELTER_NEWER_CODE);
  assert.ok(seen.some(([ok, problem]) => !ok && problem === SHELTER_NEWER));
  assert.equal(session.connected, false);
  fail = null; assert.equal(await session.refresh(), true); assert.deepEqual(seen.at(-1), [true, '']);
});
