import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from '../src/three.js';
import { createFarmView } from '../src/farming-view.js';
import { CROP_ORDER, PLOTS } from '../src/farming.js';

test('밭 여섯 칸의 성장 단계와 수확 연출, 움직임 줄이기', () => {
  for (const calm of [true, false]) {
    const root = new Group(), art = createFarmView(root, calm);
    const meshes = () => {
      const list = [];
      root.traverseVisible((m) => { if (m.isMesh && m.material.visible) list.push(m); });
      return list;
    };
    art.update(0, true);
    for (let stage = 0; stage <= 3; stage++) {
      art.setPlots(PLOTS.map((_, i) => ({ crop: CROP_ORDER[i % 3], stage, ripe: stage === 3 })));
      assert.equal(meshes().length, stage === 3 ? 19 : 13);
      for (const m of meshes()) {
        m.geometry.computeBoundingSphere();
        assert.ok(Number.isFinite(m.geometry.boundingSphere.radius));
      }
    }
    art.setPlots([]);
    const empty = meshes().length;
    art.celebrate(0, 'turnip');
    art.update(0.1, true);
    assert.equal(meshes().length, empty + (calm ? 0 : 1));
    art.update(0.6, true);
    assert.equal(meshes().length, empty);
  }
});
