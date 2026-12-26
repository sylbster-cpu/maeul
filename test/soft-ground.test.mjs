// 흙길과 땅의 옅어지는 가장자리 (2026-12-26)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { softRibbon, straightPath, softPatch } from '../src/nature-art.js';
import { snowCover, plazaSnowGeometry } from '../src/plaza-snow.js';
import { PLAZA, LINKS, FOUNTAIN, BENCHES } from '../src/commons.js';
import { trailPoint, FOREST_PATHS, TRAIL_LENGTH } from '../src/forest.js';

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

// 위에서 본 자리 (x, z) 를 덮는 가장 또렷한 정도. 덮는 면이 없으면 0
const cover = (g, x, z) => {
  const P = g.attributes.position, C = g.attributes.color, I = g.index; let best = 0;
  for (let i = 0; i < I.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => I.getX(i + k)), ax = P.getX(a), az = P.getZ(a), bx = P.getX(b) - ax, bz = P.getZ(b) - az, cx = P.getX(c) - ax, cz = P.getZ(c) - az, det = bx * cz - cx * bz;
    if (Math.abs(det) < 1e-9) continue;
    const u = ((x - ax) * cz - cx * (z - az)) / det, v = (bx * (z - az) - (x - ax) * bz) / det;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) best = Math.max(best, (1 - u - v) * C.getW(a) + u * C.getW(b) + v * C.getW(c));
  }
  return best;
};
const along = (from, to, step) => Array.from({ length: Math.ceil((to - from) / step) + 1 }, (_, i) => trailPoint(from + (to - from) * i / Math.ceil((to - from) / step)));

test('굽은 길과 넓은 숲 바닥도 법선이 모두 위를 본다', () => {
  const floor = softRibbon(THREE, along(-4, TRAIL_LENGTH + 11, 0.5), 9, { fade: 1.6, wild: 0.3, ends: 2 }), N = floor.attributes.normal;
  for (let i = 0; i < N.count; i++) assert.deepEqual([N.getX(i), N.getY(i), N.getZ(i)], [0, 1, 0]);
});

test('숲길은 처음부터 끝까지 가운데와 옆이 또렷하다', () => {
  const g = softRibbon(THREE, along(0, TRAIL_LENGTH, 0.4), 1);
  for (let s = 0; s <= TRAIL_LENGTH; s += 0.17) { const p = trailPoint(s); for (const k of [-0.8, 0, 0.8]) assert.ok(cover(g, p.x - p.tz * k, p.z + p.tx * k) > 0.75, `${s.toFixed(1)}칸 ${k}`); }
});

test('숲의 네모 길은 안쪽이 또렷하게 덮인다', () => {
  for (const [x, z, w, d] of FOREST_PATHS) { const g = straightPath(THREE, x, z, w, d, { ends: 0.5 }); for (const i of [-0.42, 0, 0.42]) for (const k of [-0.42, 0, 0.42]) assert.ok(cover(g, x + w * i, z + d * k) > 0.9, `${x},${z}`); }
});

test('땅과 길의 재질은 비치고 깊이를 쓰지 않으며, 땅 다음에 길을 그린다', () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['commons-view.js', 'trail-view.js']) { assert.match(read(f), /const SOFT = \{ vertexColors: true, transparent: true, depthWrite: false \}/); assert.match(read(f), /renderOrder = -1/); assert.match(read(f), /renderOrder = -2/); }
  assert.match(read('forest-view.js'), /Object\.assign\(pathMat, \{ vertexColors: true, transparent: true, depthWrite: false \}\)/); assert.match(read('forest-view.js'), /m\.renderOrder = -1;/); assert.match(read('forest-view.js'), /ground\.renderOrder = -1\.5;/);
  assert.match(read('care-view.js'), /vertexColors: true, transparent: true, depthWrite: false/); assert.match(read('care-view.js'), /ground\.renderOrder = -2/);
});

test('마을 숲의 바닥은 안쪽이 또렷하고 바깥으로 갈수록 사라지며 위를 본다', () => {
  // 옆이 우묵한 둘레로 본다(숲 바닥도 우묵한 데가 있다)
  const line = [[-4, -4], [0, -4], [0, -1], [4, 1], [4, 4], [-4, 4]].flatMap(([x, y], i, all) => { const [bx, by] = all[(i + 1) % all.length]; return [0, 1, 2].map((k) => [x + (bx - x) * k / 3, y + (by - y) * k / 3]); });
  const g = softPatch(THREE, line), P = g.attributes.position, C = g.attributes.color, I = g.index, n = line.length;
  assert.equal(P.count, n * 2);
  for (let i = 0; i < n; i++) { assert.deepEqual([P.getX(i), P.getY(i), C.getW(i)], [Math.fround(line[i][0]), Math.fround(line[i][1]), 1]); assert.equal(C.getW(n + i), 0); assert.ok(Math.hypot(P.getX(n + i) - line[i][0], P.getY(n + i) - line[i][1]) > 0.3); }
  for (let i = 0; i < I.count; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => I.getX(i + k)); assert.ok((P.getX(b) - P.getX(a)) * (P.getY(c) - P.getY(a)) - (P.getX(c) - P.getX(a)) * (P.getY(b) - P.getY(a)) > 0, `면 ${i / 3}`); }
});

test('겨울 광장의 눈은 울타리 밑과 구석에 쌓이고 다니는 길과 분수 둘레, 벤치는 비운다', () => {
  for (const [x, z] of [[PLAZA.x0, PLAZA.z0], [PLAZA.x1, PLAZA.z0], [PLAZA.x0, PLAZA.z1], [PLAZA.x1, PLAZA.z1]]) assert.ok(snowCover(x, z) > 0.85, `구석 ${x},${z}`);
  for (let a = 0; a < 6.3; a += 0.2) assert.equal(snowCover(FOUNTAIN.x + Math.sin(a) * (FOUNTAIN.r + 3.7), FOUNTAIN.z + Math.cos(a) * (FOUNTAIN.r + 3.7)), 0);
  for (const [x, z] of BENCHES) assert.equal(snowCover(x, z), 0);
  // 드나드는 길의 한가운데에서 분수까지
  for (const l of LINKS) { const x = Math.min(PLAZA.x1, Math.max(PLAZA.x0, (l.x0 + l.x1) / 2)), z = Math.min(PLAZA.z1, Math.max(PLAZA.z0, (l.z0 + l.z1) / 2)); if (x === PLAZA.x1 && z === PLAZA.z1) continue; for (let k = 0; k <= 1; k += 0.1) assert.ok(snowCover(x + (FOUNTAIN.x - x) * k, z + (FOUNTAIN.z - z) * k) < 0.1, `길 ${x},${z} ${k}`); }
  const g = plazaSnowGeometry(THREE), P = g.attributes.position, C = g.attributes.color, I = g.index;
  assert.ok(I.count / 3 < 900, `삼각형 ${I.count / 3}`);
  for (let i = 0; i < P.count; i++) { assert.ok(P.getX(i) >= PLAZA.x0 - 0.31 && P.getX(i) <= PLAZA.x1 + 0.31 && P.getZ(i) >= PLAZA.z0 - 0.31 && P.getZ(i) <= PLAZA.z1 + 0.31); assert.ok(C.getW(i) >= 0 && C.getW(i) <= 1); }
  for (let i = 0; i < I.count; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => I.getX(i + k)); assert.ok((P.getZ(b) - P.getZ(a)) * (P.getX(c) - P.getX(a)) - (P.getX(b) - P.getX(a)) * (P.getZ(c) - P.getZ(a)) > 0, `면 ${i / 3}`); }
});
