// 어귀 앞에 서면 들어가는 단추가 나오는가(2026-12-26 사용자 "그늘숲 입장이 안 돼요": 문에 바짝 서면 단추가 나오지 않았다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEntrance, doorGap } from '../src/entrance.js';
import { THICKET } from '../src/thicket.js';
import { DEEPWOOD } from '../src/deepwood.js';

function open(place, at) {
  const make = () => ({ dataset: {}, className: '', textContent: '', append() {}, addEventListener() {}, contains: () => false }), had = globalThis.document, made = [];
  globalThis.document = { createElement: () => { const e = make(); made.push(e); return e; }, getElementById: () => null, activeElement: null };
  try {
    const door = createEntrance({ place, name: 'x', label: '들어가기', note: '', character: { place: 'yard', pos: at, walking: false, destination: null }, view: { viewSize: 20, camera: null }, input: { state: { mode: 'walk' } }, ui: {}, art: { select() {}, update() {} } });
    door.update(0.016); return door.focused;
  } finally { globalThis.document = had; }
}
test('어귀의 문 앞에서는 걸을 수 있는 끝까지 어디에 서도 단추가 나온다', () => {
  for (const [name, place, edge] of [['그늘숲', THICKET, -15], ['깊은 숲', DEEPWOOD, -40]]) {
    for (let z = place.stand.z + 0.8; z >= edge; z -= 0.1) for (const dx of [-0.7, 0, 0.7]) assert.ok(open(place, { x: place.x + dx, z }), `${name} ${dx} ${z.toFixed(1)}`);
    assert.equal(open(place, { x: place.x + 2, z: place.stand.z }), false); assert.equal(open(place, { x: place.x, z: place.stand.z + 2 }), false);
    assert.equal(doorGap(place, place.stand), 0);
  }
});
