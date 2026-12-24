// 밭에서 거둔 것으로 만든 것을 집에 놓기 (11단계, 2026-12-16 사용자 결정 "집과 공동 쉼터 둘 다에 놓기")
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placedMade, madeCounts, madeShort, madeHint, checkMadeCommands } from '../src/farm-goods.js';
import { MAKES, MAKE_ORDER, SHARE_MAKES, SHELTER_MAKES, createFarmState } from '../src/farming.js';
import { createCareState } from '../src/care.js';
import { PARTS, MADE_PARTS, CARE_PARTS, ISLE_PARTS, WOOD_PARTS } from '../src/parts.js';
import { createState, createStore } from '../src/state.js';
import { createHistory } from '../src/history.js';
import { serialize, parse } from '../src/save.js';
import { SHELTER_KINDS } from '../src/shelter-state.js';
import { MADE_MODELS } from '../src/farm-model.js';
import { GOODS } from '../src/market.js';

const farm = (made) => ({ ...createFarmState(), made });
const place = (id, part, x, y = 1, space = 'yard') => ({ type: 'placeObject', id, space, part, x, y, rot: 0 });
const houseWith = (...cmds) => { const store = createStore(createState()); for (const c of cmds) assert.ok(store.dispatch(c).ok, JSON.stringify(c)); return store; };

test('만든 것의 부품은 농사 기록의 만드는 것과 이름·순서가 같고 그림이 있다. 모두 쉼터 가구 종류다. 조림·찜·구이·어항은 씨앗을 나눠 주지 않는다', () => {
  assert.deepEqual([...MADE_PARTS], [...MAKE_ORDER]);
  assert.deepEqual([...MADE_MODELS], [...MAKE_ORDER]);
  for (const id of MAKE_ORDER) {
    assert.equal(PARTS[id].made, id);
    assert.equal(PARTS[id].label, MAKES[id].label);
    assert.equal(SHELTER_KINDS.includes(id), !MAKES[id].homeOnly, id);
  }
  assert.deepEqual(MAKE_ORDER.filter((id) => MAKES[id].noShare), ['mackerel_stew', 'crucian_stew', 'porgy_grill', 'medaka_bowl']);
  // 집에만 놓는 것은 이제 없다(2026-12-22 운영 규칙 게시 뒤). 일곱 모두 쉼터 가구 종류이고 운영 규칙의 목록에 있다
  assert.deepEqual(MAKE_ORDER.filter((id) => MAKES[id].homeOnly), []);
  for (const id of MAKE_ORDER) assert.ok(fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').includes(`'${id}'`), id);
  assert.deepEqual([...SHELTER_MAKES], [...MAKE_ORDER]);
  assert.deepEqual([...SHARE_MAKES], ['turnip_basket', 'berry_basket', 'sunflower_vase']);
});
test('집 규칙은 만든 것을 다른 가구처럼 놓는다(만든 수는 보지 않는다). 저장하고 되읽어도 남는다', () => {
  const store = houseWith(place('a', 'turnip_basket', 1), place('b', 'sunflower_vase', 2));
  const again = parse(serialize(store.state));
  assert.ok(again.ok);
  assert.equal(again.dropped, 0);
  assert.equal(again.state.spaces.yard.objects.a.part, 'turnip_basket');
  assert.deepEqual(placedMade(again.state), { turnip_basket: 1, berry_basket: 0, sunflower_vase: 1, mackerel_stew: 0, crucian_stew: 0, porgy_grill: 0, medaka_bowl: 0, ...Object.fromEntries([...GOODS, ...CARE_PARTS, ...ISLE_PARTS, ...WOOD_PARTS].map((id) => [id, 0])) });
  // 물고기만으로 만든 것도 다른 만든 것처럼 놓이고 되읽힌다
  const fishy = houseWith(place('g', 'porgy_grill', 1), place('h', 'medaka_bowl', 3));
  const fishyAgain = parse(serialize(fishy.state));
  assert.deepEqual([fishyAgain.ok, fishyAgain.dropped, placedMade(fishyAgain.state).porgy_grill, placedMade(fishyAgain.state).medaka_bowl], [true, 0, 1, 1]);
  assert.equal(madeHint('medaka_bowl', { owned: 0, placed: 0, available: 0 }), '아직 만든 송사리 어항이 없습니다. 광장 작업대에서 만듭니다.');
  // 붕어찜도 다른 만든 것처럼 놓이고 되읽힌다
  const stew = houseWith(place('c', 'crucian_stew', 3));
  const stewAgain = parse(serialize(stew.state));
  assert.deepEqual([stewAgain.ok, stewAgain.dropped, placedMade(stewAgain.state).crucian_stew], [true, 0, 1]);
  assert.deepEqual(madeCounts(stew.state, farm({ crucian_stew: 1 })).crucian_stew, { owned: 1, placed: 1, available: 0 });
  assert.equal(madeHint('crucian_stew', { owned: 1, placed: 0, available: 1 }), '만든 붕어찜 1개를 놓을 수 있습니다.');
  assert.equal(checkMadeCommands(stew.state, farm({ crucian_stew: 1 }), [place('d', 'crucian_stew', 5)]).ok, false);
});
test('놓을 수 있는 수는 만든 수에서 이 집에 놓인 수를 뺀 것이다', () => {
  const store = houseWith(place('a', 'turnip_basket', 1), place('b', 'turnip_basket', 2));
  const counts = madeCounts(store.state, farm({ turnip_basket: 3, sunflower_vase: 1 }));
  assert.deepEqual(counts.turnip_basket, { owned: 3, placed: 2, available: 1 });
  assert.deepEqual(counts.berry_basket, { owned: 0, placed: 0, available: 0 });
  assert.deepEqual(counts.sunflower_vase, { owned: 1, placed: 0, available: 1 });
  // 농사 기록이 없으면(아직 읽지 못했으면) 만든 것이 없다고 본다
  assert.deepEqual(madeCounts(store.state, null).turnip_basket, { owned: 0, placed: 2, available: 0 });
  assert.equal(madeShort(counts.turnip_basket), '남은 1개');
  assert.equal(madeShort(counts.berry_basket), '아직 없음');
  assert.equal(madeShort({ owned: 2, placed: 2, available: 0 }), '다 놓음');
});
test('안내 줄은 만든 수·놓인 수·더 놓을 수 있는 수를 알리고 조사가 맞다', () => {
  assert.equal(madeHint('sunflower_vase', { owned: 0, placed: 0, available: 0 }), '아직 만든 해바라기 화병이 없습니다. 광장 작업대에서 만듭니다.');
  assert.match(madeHint('turnip_basket', { owned: 0, placed: 0, available: 0 }), /^아직 만든 순무 바구니가 없습니다/);
  assert.equal(madeHint('turnip_basket', { owned: 2, placed: 0, available: 2 }), '만든 순무 바구니 2개를 놓을 수 있습니다.');
  assert.equal(madeHint('turnip_basket', { owned: 2, placed: 1, available: 1 }), '만든 순무 바구니 2개 가운데 1개를 놓았습니다. 1개 더 놓을 수 있습니다.');
  assert.match(madeHint('turnip_basket', { owned: 2, placed: 2, available: 0 }), /모두 놓았습니다/);
  assert.match(madeHint('turnip_basket', { owned: 1, placed: 2, available: 0 }), /놓인 순무 바구니 2개가 만든 1개보다 많습니다/);
  assert.match(madeHint('turnip_basket', { owned: 0, placed: 1, available: 0 }), /놓여 있지만 만든 것은 없습니다/);
});
test('새 조작은 만든 수보다 많이 놓지 못한다. 치우면 다시 놓을 수 있다', () => {
  const store = houseWith(place('a', 'turnip_basket', 1));
  const mine = farm({ turnip_basket: 2 });
  assert.ok(checkMadeCommands(store.state, mine, [place('b', 'turnip_basket', 2)]).ok);
  const two = checkMadeCommands(store.state, mine, [place('b', 'turnip_basket', 2), place('c', 'turnip_basket', 3)]);
  assert.equal(two.ok, false);
  assert.match(two.reason, /순무 바구니를 더 놓으려면 광장 작업대에서 더 만들어야 합니다 \(만든 것 2개, 놓인 것 1개\)/);
  // 치우고 놓는 묶음은 그대로 둘이다
  assert.ok(checkMadeCommands(store.state, mine, [{ type: 'removeObject', space: 'yard', id: 'a' }, place('b', 'turnip_basket', 2), place('c', 'turnip_basket', 3)]).ok);
  // 만든 적이 없는 것
  const none = checkMadeCommands(store.state, mine, [place('v', 'sunflower_vase', 4)]);
  assert.equal(none.ok, false);
  assert.match(none.reason, /해바라기 화병을 아직 만들지 않았습니다/);
  // 농사 기록이 없으면 놓지 못한다
  assert.equal(checkMadeCommands(store.state, null, [place('b', 'turnip_basket', 2)]).ok, false);
  // 집 규칙에 막히는 놓기(겹치는 칸)는 세지 않는다
  assert.ok(checkMadeCommands(store.state, farm({ turnip_basket: 1 }), [place('b', 'turnip_basket', 1)]).ok);
  // 만든 것과 관계없는 조작은 보지 않는다
  assert.ok(checkMadeCommands(store.state, null, [place('s', 'stool', 5)]).ok);
  assert.ok(checkMadeCommands(store.state, null, [{ type: 'removeObject', space: 'yard', id: 'a' }]).ok);
  assert.ok(checkMadeCommands(null, null, [place('b', 'turnip_basket', 2)]).ok);
});
test('만든 것보다 많이 놓인 집(가져온 집 등)은 그대로 두고, 옮길 수 있고, 더 놓지만 못한다', () => {
  const store = houseWith(place('a', 'berry_basket', 1), place('b', 'berry_basket', 2));
  const mine = farm({ berry_basket: 1 });
  assert.ok(checkMadeCommands(store.state, mine, [{ type: 'moveObject', space: 'yard', id: 'a', x: 5, y: 5, rot: 0 }]).ok);
  assert.equal(checkMadeCommands(store.state, mine, [place('c', 'berry_basket', 3)]).ok, false);
});
test('기록 관리자의 guard 로 쓰면 놓기는 막고 되돌리기·다시 하기는 막지 않는다', () => {
  const store = createStore(createState());
  let mine = farm({ turnip_basket: 1 });
  const history = createHistory(store, { guard: (cmds) => checkMadeCommands(store.state, mine, cmds) });
  assert.ok(history.run([place('a', 'turnip_basket', 1)]).ok);
  const more = history.run([place('b', 'turnip_basket', 2)]);
  assert.equal(more.ok, false);
  assert.equal(Object.keys(store.state.spaces.yard.objects).filter((id) => store.state.spaces.yard.objects[id].part === 'turnip_basket').length, 1);
  assert.ok(history.undo().ok);
  assert.equal(placedMade(store.state).turnip_basket, 0);
  mine = farm({}); // 그사이 기록이 바뀌어도 다시 하기는 이미 있었던 상태로 돌아가는 것이라 막지 않는다
  assert.ok(history.redo().ok);
  assert.equal(placedMade(store.state).turnip_basket, 1);
});
test('집에 놓기 규칙 파일은 three.js 를 부르지 않는다', () => {
  const text = fs.readFileSync(new URL('../src/farm-goods.js', import.meta.url), 'utf8');
  assert.ok(!/from '\.\/three\.js'|from 'three'/.test(text));
});
test('농원에서 거둔 것으로 만든 것: 농원 기록에 적힌 만든 수만큼만 놓는다', () => {
  const store = houseWith(place('a', 'apple_basket', 1)), care = { ...createCareState(), made: { apple_basket: 2 } };
  assert.deepEqual(madeCounts(store.state, farm({}), care).apple_basket, { owned: 2, placed: 1, available: 1 });
  assert.deepEqual(madeCounts(store.state, farm({}), care).wool_rug, { owned: 0, placed: 0, available: 0 });
  assert.ok(checkMadeCommands(store.state, farm({}), [place('b', 'apple_basket', 2)], care).ok);
  assert.equal(checkMadeCommands(store.state, farm({}), [place('b', 'apple_basket', 2), place('c', 'apple_basket', 3)], care).ok, false);
  assert.equal(checkMadeCommands(store.state, farm({}), [place('b', 'wool_rug', 4)], care).ok, false);
  assert.equal(checkMadeCommands(store.state, farm({}), [place('b', 'apple_basket', 2)]).ok, false, '농원 기록이 없으면 놓지 못한다');
});
