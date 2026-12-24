// 조개섬에서 찾은 것과 만든 것, 나루의 모양과 자리(17단계). 새 규칙 파일이라 따로 둔 시험이다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { buildIsleGood, buildFind, buildShelf, SHELF_SPOTS } from '../src/isle-model.js';
import { ISLE_MAKES, ISLE_MAKE_ORDER, FIND_ORDER, createIsleState } from '../src/isle.js';
import { PARTS, ISLE_PARTS, shoreZ } from '../src/parts.js';
import { DOCK, DOCK_SOLIDS } from '../src/dock.js';
import { nearCommonSolid } from '../src/commons.js';
import { DESTINATIONS } from '../src/village-life-rules.js';
import { madeCounts, checkMadeCommands } from '../src/farm-goods.js';
import { createFarmState } from '../src/farming.js';
import { footprints } from '../src/footprints.js';
import { createState, createStore } from '../src/state.js';

const meshes = (g) => { let n = 0, tri = 0; g.traverse((o) => { if (!o.isMesh) return; n++; tri += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; }); return { n, tri }; };
test('만든 것이 부품의 크기 안에 들고 그리기 수가 적다', () => {
  assert.deepEqual([...ISLE_PARTS], [...ISLE_MAKE_ORDER]);
  for (const id of ISLE_MAKE_ORDER) {
    const g = buildIsleGood(id), b = new THREE.Box3().setFromObject(g), { min, max } = PARTS[id].bounds, { n, tri } = meshes(g);
    assert.equal(PARTS[id].label, ISLE_MAKES[id].label); assert.ok(n <= 3 && tri < 4500, `${id} ${n} ${tri}`);
    ['x', 'y', 'z'].forEach((a, i) => assert.ok(b.min[a] >= min[i] - 0.001 && b.max[a] <= max[i] + 0.001, `${id} ${a} ${b.min[a]} ${b.max[a]}`));
    for (const i of [0, 2]) assert.ok(Math.max(-min[i], max[i]) * PARTS[id].scale <= 0.5, `${id}가 한 칸을 넘는다`);
  }
});
test('찾은 것마다 돌단에 자리가 있고 돌단 위에 놓인다', () => {
  assert.equal(SHELF_SPOTS.length, FIND_ORDER.length);
  const shelf = new THREE.Box3().setFromObject(buildShelf());
  for (const [i, id] of FIND_ORDER.entries()) { const b = new THREE.Box3().setFromObject(buildFind(id)), [x, y, z] = SHELF_SPOTS[i]; assert.ok(b.min.y > -0.1 && x + b.min.x > shelf.min.x && x + b.max.x < shelf.max.x && z < shelf.max.z && y > 0.4, id); }
});
test('나루와 돌단의 서는 자리는 뭍이고 막히지 않는다', () => {
  for (const key of ['boat', 'shelf']) { const { stand } = DOCK[key]; assert.ok(stand.z < shoreZ(stand.x) - 0.5 && !nearCommonSolid(stand.x, stand.z, 0.4), key); }
  assert.ok(DOCK.boat.z > shoreZ(DOCK.boat.x) + 1); for (const [x, z] of DOCK_SOLIDS) assert.ok(nearCommonSolid(x, z));
  const d = DESTINATIONS.find((p) => p.id === 'dock'); assert.deepEqual([d.x, d.z], [DOCK.boat.stand.x, DOCK.boat.stand.z]);
});
test('만든 수만큼만 집에 놓는다', () => {
  const store = createStore(createState(), 'p1'), farm = createFarmState(), isle = { ...createIsleState(), made: { moss_jar: 1 } }, place = (id, x) => ({ type: 'placeObject', space: 'yard', obj: null, id, part: 'moss_jar', x, y: 1, rot: 0 });
  assert.deepEqual(madeCounts(store.state, farm, null, isle).moss_jar, { owned: 1, placed: 0, available: 1 });
  assert.deepEqual(madeCounts(store.state, farm).moss_jar, { owned: 0, placed: 0, available: 0 });
  assert.ok(checkMadeCommands(store.state, farm, [place('a', 1)], null, isle).ok);
  assert.equal(checkMadeCommands(store.state, farm, [place('a', 1), place('b', 2)], null, isle).ok, false);
});
test('발자취가 섬에서 찾은 것과 만든 것을 센다', () => {
  const p = footprints({ isle: { ...createIsleState(), found: { shell: { count: 5, first: '2026-12-24' }, star: { count: 1, first: '2026-12-25' } }, made: { shell_chime: 1 } } });
  assert.deepEqual(p.rows.filter((r) => r.kinds).map((r) => [r.id, r.kinds, r.count]), [['isle', 2, 6], ['make', 1, 1]]); assert.equal(p.first, '2026-12-24');
});
