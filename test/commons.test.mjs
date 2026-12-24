// 광장과 초원의 자리와 걷는 범위 (src/commons.js, 10단계 "마을 넓히기")
import test from 'node:test';
import assert from 'node:assert/strict';
import { ORCHARD_PROPS, TREE_SPOTS, HIVE_SPOTS } from '../src/care.js';
import { PLAZA, MEADOW, ORCHARD, LINKS, COMMON_AREAS, COMMON_BOUNDS, inCommons, areaAt, AREA_LABELS, FOUNTAIN, BENCHES, FLOWERBEDS, HABITATS, ROCKS, GROVE_TREES,
  COMMON_SOLIDS, nearCommonSolid, COMMON_PATHS, SIGNPOSTS } from '../src/commons.js';
import { OUTDOOR, YARD, POND, FOREST, TREES, TREE_RADIUS, TRAIL, SHELTER_HOUSE } from '../src/parts.js';
import { onTrail, TRAIL_WEST } from '../src/forest.js';
import { PLACE_BOUNDS, createPresence, readPresence, point } from '../src/shelter-presence.js';

const inRect = (a, x, z, pad = 0) => x >= a.x0 - pad && x <= a.x1 + pad && z >= a.z0 - pad && z <= a.z1 + pad;
const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const R = 0.34; // 캐릭터 반지름(character.js RADIUS)

test('광장과 초원은 기존 집터·연못·바닷가·숲·숲길과 겹치지 않는다', () => {
  const yard = { x0: 0, z0: 0, x1: YARD.w, z1: YARD.h }, old = { x0: OUTDOOR.x0, z0: OUTDOOR.z0, x1: OUTDOOR.x1, z1: OUTDOOR.z1 };
  const pond = { x0: POND.x - POND.rx, z0: POND.z - POND.rz, x1: POND.x + POND.rx, z1: POND.z + POND.rz };
  for (const area of [PLAZA, MEADOW, ORCHARD]) {
    for (const other of [yard, old, pond, FOREST]) assert.equal(overlap(area, other), false, JSON.stringify([area, other]));
    assert.ok(area.z1 < OUTDOOR.z0, '기존 바깥의 북쪽 끝보다 북쪽');
    for (const [x, z] of TRAIL.points) assert.equal(inRect(area, x, z, 2), false, '숲길과 떨어져 있다');
    assert.equal(inRect(area, SHELTER_HOUSE.x, SHELTER_HOUSE.z, 3), false);
  }
  assert.equal(overlap(PLAZA, MEADOW), false); assert.equal(overlap(ORCHARD, PLAZA), false); assert.equal(overlap(ORCHARD, MEADOW), false);
  // 잇는 길이 없는 곳의 틈과 바깥은 걷는 범위가 아니다(상자 하나로 넓히지 않았다)
  for (const [x, z] of [[26, -20], [26, -32], [5, -15.5], [20, -15.5], [45, -15.5], [70, -28], [5, -37], [20, -37], [26, -45], [-5, -26], [30, -5 - 40]]) {
    assert.equal(inCommons(x, z), false, `${x},${z}`);
  }
});

test('잇는 길은 두 땅에 맞닿아 있고, 기존 바깥에서 광장과 초원까지 칸으로 이어진다', () => {
  assert.equal(LINKS.length, 4);
  // 모서리가 칸의 가운데(.5)에 걸리면 그 바깥 반 칸에 선 주민이 길을 찾고도 지나지 못한다(2026-12-24 사용자 보고: 농원 어귀)
  for (const a of COMMON_AREAS) for (const v of [a.x0, a.z0, a.x1, a.z1]) assert.ok(Number.isInteger(v), JSON.stringify(a));
  // 길찾기와 같은 뜻으로 칸을 본다: 기존 바깥의 칸이거나 칸 가운데가 새 땅 안이고, 지나가지 못하는 것이 없다
  const open = (cx, cy) => {
    const x = cx + 0.5, z = cy + 0.5;
    const base = cx >= OUTDOOR.x0 && cy >= OUTDOOR.z0 && cx < OUTDOOR.x1 && cy < OUTDOOR.z1 - 2;
    return (base || inCommons(x, z)) && !nearCommonSolid(x, z, R) && !TREES.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < TREE_RADIUS + R);
  };
  const seen = new Set(['12,-3']), queue = [[12, -3]];
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i];
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const key = `${cx + dx},${cy + dy}`;
      if (seen.has(key) || !open(cx + dx, cy + dy)) continue;
      seen.add(key); queue.push([cx + dx, cy + dy]);
    }
  }
  for (const [x, z, name] of [[12, -20, '광장 남쪽'], [3, -34, '광장 북서'], [21, -18, '광장 남동'], [30, -26, '초원 서쪽'], [62, -38, '초원 북동'], [46, -28, '초원 가운데'], [32, -17, '초원 남쪽 길'], [12, -45, '농원 가운데'], [3.5, -57.5, '농원 북서'], [19, -40.5, '농원 남동']]) {
    assert.ok(seen.has(`${Math.floor(x)},${Math.floor(z)}`), name + '에 닿는다');
  }
  // 광장과 초원의 칸은 장애물 둘레만 빼고 모두 닿는다(갇힌 칸이 없다)
  let closed = 0;
  for (const area of [PLAZA, MEADOW, ORCHARD]) for (let cx = area.x0; cx < area.x1; cx++) for (let cy = area.z0; cy < area.z1; cy++) {
    if (open(cx, cy) && !seen.has(`${cx},${cy}`)) closed++;
  }
  assert.equal(closed, 0);
  // 틈새 칸(광장과 초원 사이, 길 밖)은 닿지 않는다
  for (const key of ['25,-20', '26,-33', '5,-16', '40,-16']) assert.equal(seen.has(key), false, key);
});

test('놓인 것은 제 땅 안에 있고 드나드는 길을 막지 않는다', () => {
  for (const p of [...ORCHARD_PROPS, ...TREE_SPOTS, ...Object.values(HIVE_SPOTS)]) assert.equal(nearCommonSolid(p.x, p.z, 0.1), true, `농원의 ${p.x},${p.z} 는 막혀 있다`);
  assert.ok(inRect(PLAZA, FOUNTAIN.x, FOUNTAIN.z, -FOUNTAIN.r - 2), '분수 둘레로 두 칸 넘게 걸을 수 있다');
  for (const [x, z] of BENCHES) assert.ok(inRect(PLAZA, x, z, -1));
  for (const [x, z, r] of FLOWERBEDS) assert.ok(inRect(PLAZA, x, z, -r - 0.9), '화단과 울타리 사이로 지나간다');
  for (const [x, z, r] of ROCKS) { assert.ok(inRect(MEADOW, x, z, -r - 1)); assert.ok(Math.hypot(x - HABITATS.rocks.x, z - HABITATS.rocks.z) < HABITATS.rocks.r); }
  for (const [x, z] of GROVE_TREES) { assert.ok(inRect(MEADOW, x, z, -1.5)); assert.ok(Math.hypot(x - HABITATS.grove.x, z - HABITATS.grove.z) < HABITATS.grove.r); }
  for (const h of Object.values(HABITATS)) assert.ok(inRect(MEADOW, h.x, h.z, -h.r + 2.1), h.label + ' 터가 초원 안에 있다');
  const hs = Object.values(HABITATS);
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
    assert.ok(Math.hypot(hs[i].x - hs[j].x, hs[i].z - hs[j].z) > hs[i].r + hs[j].r, '서식처끼리 겹치지 않는다');
  }
  // 길목(잇는 길과 그 양쪽 두 칸)에는 지나가지 못하는 것이 없다
  for (const l of LINKS) for (let x = l.x0 - 2; x <= l.x1 + 2; x += 0.5) for (let z = l.z0 - 2; z <= l.z1 + 2; z += 0.5) {
    if (x >= l.x0 + 0.5 && x <= l.x1 - 0.5) assert.equal(nearCommonSolid(x, z, R), false, `길목 ${x},${z}`);
  }
  // 흙길 가운데에는 지나가지 못하는 것과 나무가 없다
  for (const line of COMMON_PATHS) for (const [x, z] of line) {
    assert.equal(nearCommonSolid(x, z, R), false, `흙길 ${x},${z}`);
    assert.ok(TREES.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > TREE_RADIUS + R + 0.4), `흙길 곁의 나무 ${x},${z}`);
  }
  // 팻말은 걷는 범위 안에 서 있고 마당 칸(가구를 놓는 곳)에는 없다
  for (const [x, z, , arrow, text] of SIGNPOSTS) {
    assert.ok(inCommons(x, z) || inRect({ x0: OUTDOOR.x0, z0: OUTDOOR.z0, x1: OUTDOOR.x1, z1: OUTDOOR.z1 }, x, z), text);
    assert.equal(x >= 0 && x <= YARD.w && z >= 0 && z <= YARD.h, false, '마당 칸 밖');
    assert.ok(['up', 'left', 'right'].includes(arrow) && text.length > 0);
  }
  assert.ok(COMMON_SOLIDS.every(([x, z, r]) => Number.isFinite(x) && Number.isFinite(z) && r > 0));
});

test('있는 곳의 이름', () => {
  assert.equal(areaAt(12, -26.1 + 3), 'plaza');
  assert.equal(areaAt(46, -28), 'meadow');
  assert.equal(areaAt(12, -45), 'orchard');
  for (const [x, z] of [[12, 12], [12, -37], [12, -15.5], [26, -26], [-30, -3], [27.5, 18]]) assert.equal(areaAt(x, z), null);
  assert.deepEqual(Object.keys(AREA_LABELS), ['plaza', 'meadow', 'orchard']);
});

test('마을 자리 문서의 범위가 광장과 초원을 덮고, 운영 규칙의 상자(-200~200) 안이다', () => {
  const b = PLACE_BOUNDS.village;
  for (const a of COMMON_AREAS) assert.ok(b.x0 <= a.x0 && b.z0 <= a.z0 && b.x1 >= a.x1 && b.z1 >= a.z1);
  assert.ok(b.x0 <= TRAIL_WEST && b.z1 >= OUTDOOR.z1, '기존 범위도 그대로 덮는다');
  for (const v of [b.x0, b.z0, b.x1, b.z1, COMMON_BOUNDS.x0, COMMON_BOUNDS.z0, COMMON_BOUNDS.x1, COMMON_BOUNDS.z1]) assert.ok(v > -200 && v < 200);
  // 초원 구석의 자리가 깎이지 않고 그대로 실리고, 받는 쪽이 읽는다
  assert.deepEqual(point(62.5, -38.5, 'village'), { x: 62.5, z: -38.5 });
  const mine = createPresence('ownerAa123456789', 'AAAAAAAAAAAA', { x: 62.5, z: -38.5 }, 'village');
  const read = readPresence({ ...mine });
  assert.deepEqual([read.place, read.to], ['village', { x: 62.5, z: -38.5 }]);
  // 숲길은 여전히 걷는 길이다(바뀌지 않음)
  assert.equal(onTrail(TRAIL.points[5][0], TRAIL.points[5][1]), true);
});
