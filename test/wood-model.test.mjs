// 그늘숲에서 만든 것과 숲 어귀의 자리, 마을과 이어지는 곳(18단계). 새 규칙 파일이라 따로 둔 시험이다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { buildShade, buildWoodGood } from '../src/wood-model.js';
import { WOOD_MAKES, WOOD_MAKE_ORDER, createWoodState } from '../src/wood.js';
import { KIND_ORDER } from '../src/shade.js';
import { PARTS, WOOD_PARTS } from '../src/parts.js';
import { THICKET } from '../src/thicket.js';
import { nearCommonSolid } from '../src/commons.js';
import { DESTINATIONS } from '../src/village-life-rules.js';
import { madeCounts, checkMadeCommands } from '../src/farm-goods.js';
import { createFarmState } from '../src/farming.js';
import { footprints } from '../src/footprints.js';
import { createState, createStore } from '../src/state.js';

const meshes = (g) => { let n = 0, tri = 0; g.traverse((o) => { if (!o.isMesh) return; n++; tri += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; }); return { n, tri }; };
test('만든 것이 부품의 크기 안에 들고 그리기 수가 적다', () => {
  assert.deepEqual([...WOOD_PARTS], [...WOOD_MAKE_ORDER]);
  for (const id of WOOD_MAKE_ORDER) {
    const g = buildWoodGood(id), b = new THREE.Box3().setFromObject(g), { min, max } = PARTS[id].bounds, { n, tri } = meshes(g);
    assert.equal(PARTS[id].label, WOOD_MAKES[id].label); assert.ok(n <= 3 && tri < 4500, `${id} ${n} ${tri}`);
    ['x', 'y', 'z'].forEach((a, i) => assert.ok(b.min[a] >= min[i] - 0.001 && b.max[a] <= max[i] + 0.001, `${id} ${a} ${b.min[a]} ${b.max[a]}`));
    for (const i of [0, 2]) assert.ok(Math.max(-min[i], max[i]) * PARTS[id].scale <= 0.5, `${id}가 한 칸을 넘는다`);
  }
});
test('그늘 다섯의 모양이 모두 있고 땅에 선다', () => {
  for (const id of KIND_ORDER) { const g = buildShade(id), root = g.isObject3D ? g : g.root || g.group, b = new THREE.Box3().setFromObject(root); assert.ok(b.max.y > 0.4 && b.min.y > -0.35, `${id} ${b.min.y} ${b.max.y}`); }
});
test('숲 어귀의 서는 자리는 막히지 않고 안내에 있다', () => {
  assert.ok(!nearCommonSolid(THICKET.stand.x, THICKET.stand.z, 0.4)); const d = DESTINATIONS.find((p) => p.id === 'wood'); assert.deepEqual([d.x, d.z], [THICKET.stand.x, THICKET.stand.z]);
});
test('만든 수만큼만 집에 놓는다', () => {
  const store = createStore(createState(), 'p1'), farm = createFarmState(), wood = { ...createWoodState(), made: { moon_mobile: 1 } }, place = (id, x) => ({ type: 'placeObject', space: 'yard', obj: null, id, part: 'moon_mobile', x, y: 1, rot: 0 });
  assert.deepEqual(madeCounts(store.state, farm, null, null, wood).moon_mobile, { owned: 1, placed: 0, available: 1 });
  assert.deepEqual(madeCounts(store.state, farm).moon_mobile, { owned: 0, placed: 0, available: 0 });
  assert.ok(checkMadeCommands(store.state, farm, [place('a', 1)], null, null, wood).ok);
  assert.equal(checkMadeCommands(store.state, farm, [place('a', 1), place('b', 2)], null, null, wood).ok, false);
});
test('발자취가 만난 그늘과 만든 것을 센다', () => {
  const p = footprints({ wood: { ...createWoodState(), met: { hare: { gone: 2, friend: 3, first: '2026-12-24' }, stag: { gone: 0, friend: 1, first: '2026-12-25' } }, made: { horn_stand: 1 } } });
  assert.deepEqual(p.rows.filter((r) => r.kinds).map((r) => [r.id, r.kinds, r.count]), [['wood', 2, 6], ['make', 1, 1]]); assert.equal(p.first, '2026-12-24');
});
