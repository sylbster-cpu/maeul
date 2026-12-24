// 농원의 그림(16단계): 만든 것은 부딪힘 크기 안에 들고, 양과 벌통은 한두 덩어리로 합쳐져 있다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { PARTS, CARE_PARTS } from '../src/parts.js';
import { buildCareGood, buildSheep, buildHive } from '../src/care-model.js';

const meshes = (g) => { let n = 0, tri = 0; g.traverse((o) => { if (o.isMesh) { n++; tri += o.geometry.attributes.position.count / 3; } }); return { n, tri }; };
test('농원에서 만든 것: 부딪힘 크기 안에 들고 바닥에 닿으며 합쳐져 있다', () => {
  for (const id of CARE_PARTS) {
    const g = buildCareGood(id), b = new THREE.Box3().setFromObject(g), { min, max } = PARTS[id].bounds, { n, tri } = meshes(g);
    for (const [i, a] of ['x', 'y', 'z'].entries()) { assert.ok(b.min[a] >= min[i] - 0.021 && b.max[a] <= max[i] + 0.021, `${id} ${a} ${b.min[a].toFixed(3)}~${b.max[a].toFixed(3)}`); }
    assert.ok(Math.abs(b.min.y) < 0.02, id); assert.ok(n <= 2 && tri < 6500, `${id} ${n}덩어리 ${tri}`);
  }
});
test('양과 벌통: 털이 풍성할수록 크고, 한 번에 그린다', () => {
  for (const i of [0, 1]) {
    let before = 0;
    for (const fluff of [0, 1, 2, 3]) { const g = buildSheep(i, fluff), size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()), { n, tri } = meshes(g); assert.ok(size.x > before, `${i} ${fluff}`); before = size.x; assert.equal(n, 1); assert.ok(tri < 4200, `양 ${tri}`); }
  }
  assert.equal(meshes(buildHive()).n, 1);
});
