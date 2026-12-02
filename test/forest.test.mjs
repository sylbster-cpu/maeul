import test from 'node:test';
import assert from 'node:assert/strict';
import { FOREST_DISCOVERIES, discoveryForDay, koreaDay, todaysDiscovery, discoverySiteForDay, FOREST_SITES, forestViewingPoint,
  forestFloorLayout, forestCue, seededRandom, FOREST_PATHS, FOREST_MOUTH, inForest, GATHER_SPOTS,
  TRAIL_LINE, TRAIL_LENGTH, TRAIL_CHASE_S, trailNearest, trailPoint, onTrail, inShelterHouse, trailTrees, TRAIL_GATHER_SPOTS } from '../src/forest.js';
import { TREES, TREE_RADIUS, LEVELS, OUTDOOR, TRAIL, SHELTER_HOUSE, YARD } from '../src/parts.js';
import { houseRect } from '../src/state.js';

test('한국 날짜 자정에 발견물이 바뀐다', () => {
  const before = new Date('2026-11-23T14:59:59Z');
  const after = new Date('2026-11-23T15:00:00Z');
  assert.equal(koreaDay(before), '2026-11-23');
  assert.equal(koreaDay(after), '2026-11-24');
  assert.notEqual(todaysDiscovery(before).id, todaysDiscovery(after).id);
});
test('날짜가 같으면 발견물도 같고 세 종류가 돌아온다', () => {
  const days = ['2026-11-23','2026-11-24','2026-11-25'];
  assert.equal(new Set(days.map(d=>discoveryForDay(d).id)).size, FOREST_DISCOVERIES.length);
  assert.deepEqual(discoveryForDay(days[0]),discoveryForDay(days[0]));
  assert.deepEqual(discoveryForDay(days[0]),discoveryForDay('2026-11-26'));
});
test('날마다 발견 위치가 달라지고 다시 순환한다', () => {
  const days = ['2026-11-23','2026-11-24','2026-11-25'];
  const sites = days.map(discoverySiteForDay);
  assert.equal(new Set(sites.map(p => p.x + ',' + p.z)).size, FOREST_SITES.length);
  assert.deepEqual(discoverySiteForDay('2026-11-23'), discoverySiteForDay('2026-11-26'));
});
test('잘못된 날짜 형식은 거부한다', () => {
  assert.throws(()=>discoveryForDay('2026/11/23'),TypeError);
  assert.throws(()=>koreaDay(new Date(NaN)),TypeError);
});

test('카메라 네 방향에서 발견물 뒤에 관찰 지점을 둔다', () => {
  const site = { x: -8, z: -6 };
  for (const forward of [{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1}]) {
    const point = forestViewingPoint(site, forward);
    assert.ok(Math.abs(Math.hypot(point.x-site.x,point.z-site.z)-1.15)<1e-9);
    assert.ok((point.x-site.x)*forward.x+(point.z-site.z)*forward.z>0);
  }
});

// ---- 2026-11-24 숲 연출 ----
test('씨앗이 같으면 바닥 꾸밈 자리가 같고, 씨앗이 다르면 다르다', () => {
  assert.deepEqual(forestFloorLayout(), forestFloorLayout());
  assert.notDeepEqual(forestFloorLayout(1), forestFloorLayout(2));
  const a = seededRandom(7), b = seededRandom(7);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});
test('바닥 꾸밈은 숲 안에, 길·줄기·발견 자리를 비우고 놓인다', () => {
  const { stones, tufts, flowers } = forestFloorLayout();
  const all = [...stones, ...tufts, ...flowers];
  assert.ok(stones.length >= 10 && tufts.length >= 20 && flowers.length >= 8, `${stones.length} ${tufts.length} ${flowers.length}`);
  for (const p of all) {
    assert.ok(inForest(p), JSON.stringify(p));
    assert.ok(!FOREST_PATHS.some(([x, z, w, d]) => Math.abs(p.x - x) < w / 2 && Math.abs(p.z - z) < d / 2), '길 위: ' + JSON.stringify(p));
    assert.ok(!TREES.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < TREE_RADIUS + 0.3), '줄기 곁: ' + JSON.stringify(p));
    assert.ok(!FOREST_SITES.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < 1.2), '발견 자리 곁: ' + JSON.stringify(p));
    assert.ok(trailNearest(p.x, p.z).d > TRAIL.half + 0.3, '쉼터 숲길 위: ' + JSON.stringify(p));
  }
});

// 숲 공터에서 서쪽으로 이어지는 숲길과 그 끝의 공동 쉼터 집 (2026-12-01 사용자 결정)
test('숲길은 숲 공터에서 시작해 걷는 범위 밖으로 길게 이어지고, 꾸미는 마당과 겹치지 않는다', () => {
  const first = TRAIL_LINE[0], last = TRAIL_LINE[TRAIL_LINE.length - 1];
  assert.ok(inForest(first) && Math.hypot(first.x - FOREST_PATHS[2][0], first.z - FOREST_PATHS[2][1]) < 1.5, '숲 공터에서 시작');
  assert.ok(last.x < OUTDOOR.x0 - 25, '걷는 범위 밖으로 25칸 넘게 간다: ' + last.x);
  assert.ok(TRAIL_LENGTH > 30 && TRAIL_CHASE_S > 3 && TRAIL_CHASE_S < 10, `${TRAIL_LENGTH} ${TRAIL_CHASE_S}`);
  for (const p of TRAIL_LINE) assert.ok(!(p.x + TRAIL.walk > 0 && p.z + TRAIL.walk > 0 && p.x < YARD.w && p.z < YARD.h), '마당 칸: ' + JSON.stringify(p));
  // 점 사이가 촘촘하고 s 가 늘어난다
  for (let i = 1; i < TRAIL_LINE.length; i++) {
    const a = TRAIL_LINE[i - 1], b = TRAIL_LINE[i];
    assert.ok(b.s > a.s && Math.hypot(b.x - a.x, b.z - a.z) < 0.6);
  }
  const mid = trailPoint(TRAIL_LENGTH / 2);
  assert.ok(Math.abs(trailNearest(mid.x, mid.z).s - TRAIL_LENGTH / 2) < 0.05 && trailNearest(mid.x, mid.z).d < 1e-6);
  assert.ok(onTrail(mid.x - mid.tz * (TRAIL.walk - 0.1), mid.z + mid.tx * (TRAIL.walk - 0.1)));
  assert.ok(!onTrail(mid.x - mid.tz * (TRAIL.walk + 0.1), mid.z + mid.tx * (TRAIL.walk + 0.1)));
  // 숲길 시작 쪽(걷는 범위 안)이 기존 나무 줄기에 막히지 않는다
  for (const p of TRAIL_LINE.filter((q) => q.x > OUTDOOR.x0)) assert.ok(TREES.every(([x, z]) => Math.hypot(p.x - x, p.z - z) > TREE_RADIUS + 0.7), JSON.stringify(p));
});
test('쉼터 집은 숲길 끝에 서고, 문 앞과 돌아오는 자리는 숲길 위다', () => {
  const { door, out } = SHELTER_HOUSE;
  assert.ok(!inShelterHouse(door.x, door.z, 0.34) && onTrail(door.x, door.z, 0.34), '문 앞에 설 수 있다');
  // 길찾기는 칸 가운데를 거쳐 간다. 문 앞 자리가 든 칸이 벽(몸 반지름만큼 넓힌)에 걸리면 문 앞에 닿지 못한다
  const cx = Math.floor(door.x) + 0.5, cz = Math.floor(door.z) + 0.5;
  assert.ok(!inShelterHouse(cx, cz, 0.34) && onTrail(cx, cz, 0.34), '문 앞 자리가 든 칸에 닿을 수 있다');
  assert.ok(onTrail(out.x, out.z, 0.34) && trailNearest(out.x, out.z).s < TRAIL_LENGTH - 3 && trailNearest(out.x, out.z).s > TRAIL_CHASE_S + 3, '돌아오는 자리');
  assert.ok(Math.hypot(door.x - (SHELTER_HOUSE.x + SHELTER_HOUSE.w / 2), door.z - SHELTER_HOUSE.z) < 1, '문은 동쪽 벽(숲길 쪽) 가운데');
  assert.ok(trailNearest(door.x, door.z).s > TRAIL_LENGTH - 0.5, '숲길 끝');
  assert.ok(SHELTER_HOUSE.x + SHELTER_HOUSE.w / 2 < OUTDOOR.x0, '걷는 범위 밖');
});
// 길찾기(character.js)는 칸 가운데를 4방향으로 이어 간다. 걷는 범위 밖에서는 숲길 띠(몸 반지름만큼 안쪽) 안이고
// 쉼터 집(몸 반지름만큼 넓힌) 밖인 칸만 지난다. 숲길 어귀에서 문 앞 칸까지, 그리고 숲길 주울 거리 곁까지 이어지는지 본다
test('숲길 칸은 어귀에서 쉼터 집 문 앞과 숲길 주울 거리 곁까지 이어진다', () => {
  const R = 0.34, key = (x, z) => `${x},${z}`;
  const open = (cx, cz) => {
    const x = cx + 0.5, z = cz + 0.5;
    if (cx >= OUTDOOR.x0) return cx < OUTDOOR.x0 + 2 && onTrail(x, z, R); // 걷는 범위 안쪽 어귀 몇 칸만 본다
    return onTrail(x, z, R) && !inShelterHouse(x, z, R);
  };
  const p0 = trailPoint(TRAIL_CHASE_S - 1);
  const start = [Math.floor(p0.x), Math.floor(p0.z)];
  assert.ok(open(...start), '어귀 칸');
  const seen = new Set([key(...start)]), queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (!seen.has(key(nx, nz)) && open(nx, nz)) { seen.add(key(nx, nz)); queue.push([nx, nz]); }
    }
  }
  const door = SHELTER_HOUSE.door;
  assert.ok(seen.has(key(Math.floor(door.x), Math.floor(door.z))), '문 앞 칸까지 이어진다');
  for (const s of TRAIL_GATHER_SPOTS) {
    // 줍는 거리(0.8) 안에 닿는 칸이 하나는 있다
    const near = [...seen].some((k) => { const [x, z] = k.split(',').map(Number); return Math.hypot(x + 0.5 - s.x, z + 0.5 - s.z) < 0.8; });
    assert.ok(near, '주울 거리 곁: ' + JSON.stringify(s));
  }
});
test('숲길의 나무는 빽빽하고, 걸을 수 있는 띠와 쉼터 집과 걷는 범위 밖에 선다', () => {
  const trees = trailTrees();
  assert.deepEqual(trees, trailTrees());
  assert.ok(trees.length > 120, '나무 수: ' + trees.length);
  for (const t of trees) {
    assert.ok(t.x < OUTDOOR.x0, '걷는 범위 안: ' + JSON.stringify(t));
    assert.ok(trailNearest(t.x, t.z).d > TRAIL.walk + 0.7, '걷는 띠 곁: ' + JSON.stringify(t));
    assert.ok(!inShelterHouse(t.x, t.z, 1.2), '집 곁: ' + JSON.stringify(t));
  }
  // 집 뒤와 양옆도 나무가 감싼다
  const around = (dx, dz) => trees.some((t) => Math.hypot(t.x - (SHELTER_HOUSE.x + dx), t.z - (SHELTER_HOUSE.z + dz)) < 3);
  assert.ok(around(-SHELTER_HOUSE.w, 0) && around(0, SHELTER_HOUSE.d) && around(0, -SHELTER_HOUSE.d));
});
test('숲 밖에서는 숲길 어귀 쪽으로, 숲 안에서는 오늘의 발견 자리 쪽으로 단서가 흐른다', () => {
  const site = FOREST_SITES[1];
  const out = forestCue({ x: 4, z: 3 }, site);
  const toMouth = { x: FOREST_MOUTH.x - 4, z: FOREST_MOUTH.z - 3 };
  assert.ok(out.dir.x * toMouth.x + out.dir.z * toMouth.z > 0 && !out.inside);
  const pos = { x: -5, z: -5 };
  const inn = forestCue(pos, site);
  assert.ok(inn.inside && inn.dir.x * (site.x - pos.x) + inn.dir.z * (site.z - pos.z) > 0);
  assert.ok(Math.abs(Math.hypot(inn.dir.x, inn.dir.z) - 1) < 1e-9);
  assert.equal(forestCue({ x: site.x + 0.5, z: site.z }, site), null); // 거의 닿았으면 내지 않는다
  assert.equal(forestCue({ x: FOREST_MOUTH.x + 1, z: FOREST_MOUTH.z }, site), null);
  assert.throws(() => forestCue({ x: NaN, z: 0 }, site), TypeError);
});
test('집 앞에서는 단서가 집 벽을 가로지르지 않고 모서리를 돌아간다', () => {
  for (const level of Object.keys(LEVELS).map(Number)) {
    const r = houseRect(level);
    const front = { x: r.x0 + r.w / 2, z: r.z0 + r.d + 3.6 };
    const c = forestCue(front, FOREST_SITES[0], r);
    // 단서가 2.5칸쯤 흘러가는 길이 집 안을 지나지 않는다
    for (let k = 0; k <= 1; k += 0.05) {
      const x = c.x + c.dir.x * 2.8 * k, z = c.z + c.dir.z * 2.8 * k;
      assert.ok(!(x > r.x0 && x < r.x0 + r.w && z > r.z0 && z < r.z0 + r.d), `단계 ${level}: ${x.toFixed(2)},${z.toFixed(2)}`);
    }
    assert.ok(c.dir.x < 0, '숲(서쪽)을 향한다');
  }
});
