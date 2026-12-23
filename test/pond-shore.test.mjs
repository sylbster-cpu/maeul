// 연못가의 풀과 들꽃(2026-12-23): 놓이는 자리와 기하의 크기를 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { POND, BEACH, OUTDOOR, TREES } from '../src/parts.js';
import { pondBankGeometry } from '../src/nature-art.js';
import { frogSpots } from '../src/village-life-rules.js';
import { pondShorePlants, grassTuftGeometry, shoreFlowerGeometry, SHORE_CLEAR, SHORE_NEAR, SHORE_FAR, FROG_ROOM, TUFT_GAP, TUFT_HEIGHT, FLOWER_HEIGHT, BOBBER_EDGE, tuftReach, tuftScaleMax } from '../src/pond-shore.js';

const plants = pondShorePlants(POND), all = [...plants.tufts, ...plants.flowers];
// 타원을 pad 만큼 키웠을 때 그 안인가
const inside = (p, pad) => ((p.x - POND.x) / (POND.rx + pad)) ** 2 + ((p.z - POND.z) / (POND.rz + pad)) ** 2 < 1;
const triangles = (g) => g.index.count / 3;
// 물가(타원)까지의 실제 거리. 규칙의 어림과 따로, 둘레를 촘촘히 훑어 잰다
const RIM = Array.from({ length: 1440 }, (_, i) => { const a = i * Math.PI * 2 / 1440; return { x: POND.x + POND.rx * Math.cos(a), z: POND.z + POND.rz * Math.sin(a) }; });
const fromWater = (p) => Math.min(...RIM.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));

test('물가 풀: 같은 씨앗이면 늘 같은 자리이고, 씨앗이 다르면 다르다', () => {
  assert.deepEqual(pondShorePlants(POND), plants);
  assert.notDeepEqual(pondShorePlants(POND, { seed: 7 }).tufts, plants.tufts);
});

// 수의 범위는 기본 씨앗에 맞춘 것이다(씨앗이나 놓는 상수를 바꾸면 다시 본다)
test('물가 풀: 휴대폰 예산 안의 수다(풀포기 50~110, 꽃 6~16)', () => {
  assert.ok(plants.tufts.length >= 50 && plants.tufts.length <= 110, `풀포기 ${plants.tufts.length}`);
  assert.ok(plants.flowers.length >= 6 && plants.flowers.length <= 16, `꽃 ${plants.flowers.length}`);
});

test('물가 풀: 물과 돌 띠의 바깥, 잔디 위에만 놓인다', () => {
  for (const p of all) {
    assert.ok(!inside(p, SHORE_NEAR - 0.08), `물가에 너무 가깝다 ${JSON.stringify(p)}`); // 돌과 갈대(0.19~0.47)의 바깥
    assert.ok(inside(p, SHORE_FAR + 0.08), `연못에서 너무 멀다 ${JSON.stringify(p)}`);
    assert.ok(p.z < BEACH.sand - 0.5, '모래밭에 놓이지 않는다');
    assert.ok(p.x > OUTDOOR.x0 && p.x < OUTDOOR.x1 && p.z > OUTDOOR.z0, '마을 안이다');
  }
});

test('물가 풀: 서쪽의 낚시 자리와 개구리 자리는 비운다', () => {
  for (const p of all) {
    assert.ok((p.x - POND.x) / POND.rx >= SHORE_CLEAR, `서쪽에 놓였다 ${JSON.stringify(p)}`);
    for (const f of frogSpots(POND)) assert.ok(Math.hypot(f.x - p.x, f.z - p.z) >= FROG_ROOM, '개구리 자리를 가린다');
  }
  // 그래도 열린 쪽은 고르게 덮는다: 북, 동, 남 세 쪽에 모두 있다
  const side = (p) => { const a = Math.atan2(p.z - POND.z, p.x - POND.x); return a < -0.7 ? 'north' : a > 0.7 ? 'south' : 'east'; };
  const count = { north: 0, east: 0, south: 0 }; for (const p of plants.tufts) count[side(p)]++;
  assert.ok(count.north >= 10 && count.east >= 10 && count.south >= 10, JSON.stringify(count));
});

test('물가 풀: 낚시할 때의 낮은 카메라(24도)가 어느 쪽에서 보든 찌가 떨어지는 자리를 가리지 않는다', () => {
  // 풀이 화면에서 가리는 땅의 길이에서 물가까지의 거리를 뺀 것이, 찌가 떨어지기 시작하는 안쪽 거리(0.45칸)보다 작아야 한다.
  // 카메라가 물가에 수직으로 볼 때가 가장 깊이 가리므로 방향과 무관하게 성립한다. 씨앗이 달라도 지켜진다
  for (const seed of [undefined, ...Array.from({ length: 200 }, (_, i) => i + 1)]) {
    const got = seed === undefined ? plants : pondShorePlants(POND, { seed });
    for (const p of [...got.tufts, ...got.flowers]) assert.ok(tuftReach(p.s) - fromWater(p) <= BOBBER_EDGE - 0.05, `씨앗 ${seed}: 찌 자리를 가린다 ${JSON.stringify(p)}`);
  }
  // 낮추는 규칙이 실제로 쓰인다: 물가에 가까운 풀은 낮고, 먼 풀은 제 크기다
  assert.ok(tuftScaleMax(SHORE_NEAR) < 0.9 && tuftScaleMax(1.1) > 1.3);
  const nearOnes = plants.tufts.filter((p) => fromWater(p) < 0.7), farOnes = plants.tufts.filter((p) => fromWater(p) > 1.1);
  assert.ok(nearOnes.length >= 3 && farOnes.length >= 3 && Math.max(...nearOnes.map((p) => p.s)) < Math.max(...farOnes.map((p) => p.s)));
});

test('물가 풀: 서로 포개지지 않고 나무 줄기와 떨어져 있다', () => {
  plants.tufts.forEach((p, i) => plants.tufts.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= TUFT_GAP - 1e-9)));
  for (const p of all) for (const [x, z] of TREES) assert.ok(Math.hypot(p.x - x, p.z - z) >= 1.5, '나무 줄기에 붙었다');
});

test('물가의 흙 띠: 물에 닿는 자리가 바깥의 마른 모래보다 짙다', () => {
  const g = pondBankGeometry(THREE, POND), c = g.attributes.color, n = 64, light = (row) => { let s = 0; for (let j = 0; j < n; j++) { const i = row * n + j; s += c.getX(i) + c.getY(i) + c.getZ(i); } return s / n; };
  assert.ok(light(0) < light(2) * 0.9 && light(1) < light(2) * 0.9, '젖은 띠(안쪽 두 줄)가 셋째 줄보다 짙다'); assert.ok(light(2) <= light(3) * 1.02);
  g.dispose();
});

test('물가 풀: 크기와 색이 정해진 범위다', () => {
  for (const p of plants.tufts) { assert.ok(p.s >= 0.75 && p.s <= 1.3); assert.ok(Number.isInteger(p.color)); assert.ok(p.y < -0.043 && p.y > -0.07, '밑동이 모래 띠와 잔디 사이에 묻힌다'); }
  assert.equal(new Set(plants.flowers.map((f) => f.color)).size, 3, '흰 꽃, 노란 꽃, 보랏빛 꽃이 모두 핀다');
});

test('물가 풀: 기하가 가볍다(풀포기 삼각형 24개, 꽃 12개)', () => {
  const tuft = grassTuftGeometry(THREE), flower = shoreFlowerGeometry(THREE);
  assert.equal(triangles(tuft), 24); assert.equal(triangles(flower), 12);
  tuft.computeBoundingBox(); flower.computeBoundingBox();
  assert.ok(Math.abs(tuft.boundingBox.max.y - TUFT_HEIGHT) < 1e-6 && tuft.boundingBox.min.y === 0, '풀은 땅에서 자란다');
  assert.ok(flower.boundingBox.max.y > FLOWER_HEIGHT && flower.boundingBox.max.y < FLOWER_HEIGHT + 0.06);
  // 가리는 길이 셈(tuftReach)이 실제 기하보다 작지 않다: 잎이 옆으로 뻗는 폭이 셈에 쓴 값 안이다
  assert.ok(Math.hypot(tuft.boundingBox.max.x, tuft.boundingBox.max.z) <= 0.17 + 0.06 + 1e-6 && flower.boundingBox.max.y <= TUFT_HEIGHT + 0.03);
  // 전체 삼각형: 풀과 꽃을 모두 그려도 3,000개를 넘지 않는다
  assert.ok(plants.tufts.length * 24 + plants.flowers.length * 12 <= 3000);
  for (const g of [tuft, flower]) { assert.equal(g.attributes.color.itemSize, 3); assert.ok(g.boundingSphere.radius < 0.5); g.dispose(); }
});

test('물가 풀: three.js 를 직접 불러오지 않는다(받아서 쓴다)', () => {
  const src = readFileSync(new URL('../src/pond-shore.js', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"][^'"]*three[^'"]*['"]/.test(src));
});
