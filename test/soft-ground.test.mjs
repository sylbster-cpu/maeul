// 흙길과 땅의 옅어지는 가장자리 (2026-12-26)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { softRibbon, straightPath } from '../src/nature-art.js';

const line = Array.from({ length: 11 }, (_, i) => ({ x: i, z: 0, tx: 1, tz: 0 }));

test('흙길은 가운데가 또렷하고 양옆과 두 끝이 사라진다', () => {
  const g = softRibbon(THREE, line, 1), P = g.attributes.position, C = g.attributes.color;
  assert.equal(C.itemSize, 4);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = Math.abs(P.getZ(i)), a = C.getW(i);
    if (x < -0.8 || x > 10.8) assert.equal(a, 0, `끝 ${x}`);
    if (x >= 0 && x <= 10) { if (a) assert.ok(z <= 1.15, `또렷한 폭 ${z}`); else assert.ok(z > 1 && z < 1.6, `옅은 폭 ${z}`); }
  }
});

test('흙길은 뒤집힌 면이 없고 위를 본다', () => {
  const g = softRibbon(THREE, line, 1), P = g.attributes.position, I = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < I.count; i += 3) {
    a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2));
    assert.ok(b.sub(a).cross(c.sub(a)).y > 0, `면 ${i / 3}`);
  }
});

test('숲의 네모 길도 같은 띠로 그려 뒤집힌 면이 없고 네모를 덮는다', () => {
  for (const [w, d] of [[8, 1.5], [4, 1.5], [2.2, 2.4], [1.5, 7], [11, 1.5]]) {
    const g = straightPath(THREE, 3, -4, w, d, { ends: 0.5 }), P = g.attributes.position, I = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < I.count; i += 3) {
      a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2));
      assert.ok(b.sub(a).cross(c.sub(a)).y > 0, `${w}×${d} 면 ${i / 3}`);
    }
    g.computeBoundingBox(); const { min, max } = g.boundingBox;
    assert.ok(min.x <= 3 - w / 2 && max.x >= 3 + w / 2 && min.z <= -4 - d / 2 && max.z >= -4 + d / 2);
  }
});
