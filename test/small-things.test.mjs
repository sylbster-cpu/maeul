// 작은 물건(parts.js 의 sits)은 바닥에도, 탁자나 수납장 위에도 놓인다 (2026-12-27)
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS } from '../src/parts.js';
import { createState, createStore, layerIn, layerOf } from '../src/state.js';
import { createHistory } from '../src/history.js';
import { parse, serialize } from '../src/save.js';

function setup() {
  const store = createStore(createState(), 'p1'), history = createHistory(store);
  const run = (cmd) => history.run([{ space: 'main', ...cmd }]);
  const put = (part, x, y, id, rot = 0) => run({ type: 'placeObject', id, part, x, y, rot, by: 'p1' });
  return { store, history, run, put, at: (id) => store.state.spaces.main.objects[id] };
}
const objects = (state) => JSON.stringify(Object.entries(state.spaces.main.objects).sort().map(([k, o]) => [k, Object.entries(o).sort()]));

test('작은 물건은 모두 한 칸짜리 바닥 물건이다', () => {
  const small = Object.entries(PARTS).filter(([, p]) => p.sits);
  assert.ok(small.length > 20);
  for (const [id, p] of small) { assert.deepEqual(p.size, [1, 1], id); assert.equal(layerOf(id), 'furniture', id); assert.ok(!p.surface && !p.seat, id); }
});

test('탁자가 있는 칸이면 탁자 위에, 빈 칸이면 바닥에 놓인다', () => {
  const { put, at, store } = setup();
  assert.ok(put('table', 1, 1, 't').ok); assert.ok(put('apple_pie', 1, 1, 'pie').ok);
  assert.equal(at('pie').on, 't'); assert.equal(layerIn(at('pie')), 'top');
  assert.equal(store.derived.occ.main.furniture.get('1,1'), 't'); assert.equal(store.derived.occ.main.top.get('1,1'), 'pie');
  assert.ok(put('honey_pot', 4, 4, 'pot').ok); assert.ok(!('on' in at('pot'))); assert.equal(store.derived.occ.main.furniture.get('4,4'), 'pot');
  assert.ok(!put('table_lamp', 1, 1, 'lamp').ok, '한 칸에 하나만 올린다'); assert.ok(put('table_lamp', 2, 1, 'lamp').ok);
  assert.ok(!put('apple_basket', 2, 1, 'b').ok); assert.ok(!put('chair', 4, 4, 'c').ok, '바닥의 작은 물건은 자리를 차지한다');
  assert.ok(put('bed', 4, 0, 'bed').ok); assert.ok(!put('apple_basket', 4, 0, 'b').ok, '윗면이 없는 가구 위에는 놓지 못한다');
});

test('탁자를 옮기고 돌리고 치우면 함께 가고, 되돌리면 그대로 돌아온다', () => {
  const { put, at, run, store, history } = setup();
  put('table', 1, 1, 't'); put('apple_pie', 2, 1, 'pie'); const before = objects(store.state);
  assert.ok(run({ type: 'moveObject', id: 't', x: 3, y: 2, rot: 1 }).ok); assert.equal(at('pie').on, 't');
  assert.equal(store.derived.occ.main.furniture.get(`${at('pie').x},${at('pie').y}`), 't'); assert.ok(history.undo()); assert.equal(objects(store.state), before);
  assert.ok(run({ type: 'removeObject', id: 't' }).ok); assert.equal(at('pie'), undefined); history.undo(); assert.equal(objects(store.state), before);
});

test('탁자와 바닥 사이를 옮기고 되돌린다', () => {
  const { put, at, run, store, history } = setup();
  put('table', 1, 1, 't'); put('apple_pie', 5, 3, 'pie'); const floor = objects(store.state);
  assert.ok(run({ type: 'moveObject', id: 'pie', x: 1, y: 1, rot: 0 }).ok); const up = objects(store.state); assert.equal(at('pie').on, 't');
  assert.ok(run({ type: 'moveObject', id: 'pie', x: 5, y: 4, rot: 0 }).ok); assert.ok(!('on' in at('pie')));
  history.undo(); assert.equal(objects(store.state), up); history.undo(); assert.equal(objects(store.state), floor); history.redo(); assert.equal(objects(store.state), up);
});

test('저장하고 다시 열어도 그대로다. 바닥에 놓은 3판의 집도 그대로 읽힌다', () => {
  const { put, store } = setup();
  put('apple_pie', 5, 3, 'a'); put('table', 1, 1, 't'); put('honey_pot', 1, 1, 'b'); put('table_lamp', 2, 1, 'c');
  const back = parse(serialize(store.state)); assert.ok(back.ok); assert.equal(back.dropped, 0); assert.equal(objects(back.state), objects(store.state));
  const old = setup(); old.put('apple_pie', 5, 3, 'a'); old.put('table', 1, 1, 't'); old.put('turnip_basket', 0, 3, 'b');
  const text = JSON.stringify({ ...JSON.parse(serialize(old.store.state)), version: 3 }), read = parse(text);
  assert.ok(read.ok); assert.equal(read.dropped, 0); assert.equal(objects(read.state), objects(old.store.state));
});
