// 물웅덩이(src/puddles.js, 젖은 정도는 weather.js, 자리는 forest.js)의 단위 시험 (2026-12-23, 14단계).
// 브라우저 없이 three.js 와 가짜 장면으로 본다. 새 파일을 정적으로 불러오므로 체험판 실행기(preview/v6/run-tests.mjs)는 이 파일을 건너뛴다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { TREES, TREE_RADIUS, TRAIL, OUTDOOR } from '../src/parts.js';
import { wetAt, wetNow, wetOverride, weatherOfBlock, weatherBlock, weatherAt, DRY_MINUTES, WEATHER_BLOCK_HOURS } from '../src/weather.js';
import { puddleSpots, FOREST_PATHS, GATHER_SPOTS, FOREST_SITES, TRAIL_GATHER_SPOTS, trailRabbitSpots, trailSnailSpots, trailNearest, trailPoint, TRAIL_CHASE_S, TRAIL_LENGTH } from '../src/forest.js';
import { SQUIRREL_SPOTS } from '../src/village-life-rules.js';
import { createPuddles, puddleEdge, PUDDLE_FILL, PUDDLE_DRY, PUDDLE_OPACITY, PUDDLE_LONG, PUDDLE_SHORT } from '../src/puddles.js';

const BLOCK_MS = WEATHER_BLOCK_HOURS * 3600e3;
const blockStart = (block) => new Date(block * BLOCK_MS - 9 * 3600e3);
const minutesInto = (block, m) => new Date(blockStart(block).getTime() + m * 60000);
// 비가 온 토막 바로 다음의 맑은 토막, 그리고 앞 토막도 맑았던 맑은 토막을 찾는다
const START = weatherBlock(new Date('2026-12-23T00:00:00+09:00'));
const find = (fits) => { for (let b = START; b < START + 400; b++) if (fits(b)) return b; throw new Error('없다'); };
const AFTER = find((b) => weatherOfBlock(b) === 'clear' && weatherOfBlock(b - 1) === 'rain');
const DRY = find((b) => weatherOfBlock(b) === 'clear' && weatherOfBlock(b - 1) === 'clear');
const RAIN = AFTER - 1;

test('젖은 땅: 비가 오는 동안에는 젖어 있고, 비가 그친 토막에서 40분에 걸쳐 마른다', () => {
  assert.equal(weatherBlock(blockStart(AFTER)), AFTER); assert.equal(weatherBlock(minutesInto(AFTER, 119)), AFTER);
  for (const m of [0, 30, 119]) assert.equal(wetAt(minutesInto(RAIN, m)), 1, `비 ${m}분`);
  assert.ok(Math.abs(wetAt(minutesInto(AFTER, 0)) - 1) < 1e-9);
  assert.ok(Math.abs(wetAt(minutesInto(AFTER, DRY_MINUTES / 2)) - 0.5) < 1e-9);
  assert.equal(wetAt(minutesInto(AFTER, DRY_MINUTES)), 0); assert.equal(wetAt(minutesInto(AFTER, 100)), 0);
  for (const m of [0, 10, 60, 119]) assert.equal(wetAt(minutesInto(DRY, m)), 0, `맑음 ${m}분`);
  // 마르는 동안 늘지 않는다. 날씨는 맑음이다(비 갠 뒤)
  let before = 1; for (let m = 0; m <= 60; m++) { const w = wetAt(minutesInto(AFTER, m)); assert.ok(w <= before && w >= 0 && w <= 1); before = w; }
  assert.equal(weatherAt(minutesInto(AFTER, 5)), 'clear');
  // 확인용 날씨가 있으면 그것을 따른다. 잘못된 날짜에도 던지지 않는다
  assert.equal(wetNow('?weather=rain', minutesInto(DRY, 10)), 1); assert.equal(wetNow('?weather=clear', minutesInto(RAIN, 10)), 0);
  assert.equal(wetNow('', minutesInto(AFTER, 10)), 0.75); assert.equal(wetNow('?weather=snow', minutesInto(RAIN, 10)), 1);
  assert.equal(wetNow('', new Date(NaN)), 0); assert.throws(() => wetAt(new Date(NaN)));
  // 확인용 ?wet= 이 가장 먼저다(비 갠 뒤의 모습을 본다). 수가 아니면 없는 것으로 본다
  assert.equal(wetNow('?weather=clear&wet=0.6', minutesInto(DRY, 10)), 0.6); assert.equal(wetNow('?wet=0', minutesInto(RAIN, 10)), 0); assert.equal(wetNow('?wet=7', minutesInto(DRY, 10)), 1); assert.equal(wetNow('?wet=-2'), 0);
  for (const bad of ['', '?wet=', '?wet=abc', '?wet=%20', '?wet=NaN', '?wet=Infinity']) assert.equal(wetOverride(bad), null, bad);
  assert.equal(wetNow('?wet=abc&weather=rain', minutesInto(DRY, 10)), 1);
});
test('물웅덩이 자리: 숲의 흙길 네 곳과 숲길의 흙길 세 곳이고, 주울 거리·발견 자리·동물 자리·나무와 겹치지 않는다', () => {
  const spots = puddleSpots();
  assert.equal(spots.length, 7); assert.equal(puddleSpots(), spots, '한 번만 셈한다');
  assert.deepEqual(spots.map((s) => s.where), ['forest', 'forest', 'forest', 'forest', 'trail', 'trail', 'trail']);
  const others = [...trailRabbitSpots(), ...trailSnailSpots(), ...SQUIRREL_SPOTS];
  for (const s of spots) {
    assert.ok(s.r >= 0.4 && s.r <= 0.6 && Number.isFinite(s.turn));
    assert.ok(s.x < -0.5, '마당 칸(가구를 놓는 곳) 밖이다');
    for (const g of [...GATHER_SPOTS, ...TRAIL_GATHER_SPOTS]) assert.ok(Math.hypot(g.x - s.x, g.z - s.z) > 1.3, '주울 거리와 떨어져 있다');
    for (const g of FOREST_SITES) assert.ok(Math.hypot(g.x - s.x, g.z - s.z) > 1.5, '오늘의 발견 자리와 떨어져 있다');
    for (const g of others) assert.ok(Math.hypot(g.x - s.x, g.z - s.z) > 1.5, '동물 자리와 떨어져 있다');
    for (const [x, z] of TREES) assert.ok(Math.hypot(x - s.x, z - s.z) > TREE_RADIUS + 0.8, '나무 줄기 곁이 아니다');
    if (s.where === 'forest') assert.ok(s.x > OUTDOOR.x0 && s.z > OUTDOOR.z0, '마을 안이다');
    if (s.where === 'trail') { const n = trailNearest(s.x, s.z); assert.ok(n.s > TRAIL_CHASE_S + 3 && n.s < TRAIL_LENGTH - 5); }
  }
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) > 3);
});

// 계절을 여름으로 정해 둔다(src/season.js seasonOverride). 겨울에는 비 대신 눈이 와서 빗방울 물결이 없으므로,
// 정해 두지 않으면 아래 시험의 날짜가 든 주의 계절에 따라 결과가 달라진다. 겨울은 맨 아래에서 따로 본다
globalThis.__when = { season: 'summer' };
const seeded = () => { let s = 99; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
function world({ when = '?weather=rain', calm = false, date = minutesInto(DRY, 10), pos = { x: 12, z: 8 }, place = 'yard' } = {}) {
  const w = { search: when, date, character: { place, pos: { ...pos } }, view: { outside: new THREE.Group() } };
  w.puddles = createPuddles({ view: w.view, character: w.character, calm, random: seeded(), search: () => w.search, now: () => w.date });
  w.run = (seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) w.puddles.update(dt); };
  return w;
}
// 화면에 그려지는 웅덩이의 윤곽(마당의 자리). 실제 모양의 꼭짓점에 그 웅덩이의 행렬을 곱한다
function outlineOf(water, i) {
  const m = new THREE.Matrix4(); water.getMatrixAt(i, m);
  const pos = water.geometry.getAttribute('position'), out = [];
  for (let k = 1; k < pos.count; k++) out.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(m));
  return out;
}
// 마당의 한 점이 그 웅덩이의 물 안인가(웅덩이의 행렬을 되돌려 가장자리의 굴곡과 견준다)
function inWater(water, i, x, z) {
  const m = new THREE.Matrix4(); water.getMatrixAt(i, m);
  const p = new THREE.Vector3(x, 0.016, z).applyMatrix4(m.invert());
  return Math.hypot(p.x, p.z) <= puddleEdge(Math.atan2(-p.z, p.x)) + 1e-6;
}
const scaleOf = (mesh, i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return { p, s }; };

test('물웅덩이: 비가 오면 차 있고 물결이 번지며, 맑으면 보이지 않는다. 그리기는 두 번이다', () => {
  const dry = world({ when: '?weather=clear' });
  assert.equal(dry.view.outside.children.length, 2, '웅덩이와 물결이 한 묶음씩이다');
  assert.equal(dry.puddles.state.level, 0); assert.equal(dry.puddles.meshes.water.visible, false); assert.equal(dry.puddles.meshes.rings.visible, false);
  dry.run(3); assert.equal(dry.puddles.state.visible, false); assert.equal(dry.puddles.state.rings, 0);
  const w = world(), { water, rings } = w.puddles.meshes;
  assert.equal(w.puddles.state.level, 1, '열 때부터 차 있다'); assert.ok(water.visible && !water.castShadow && !rings.castShadow);
  assert.equal(water.count, 7); assert.equal(rings.count, 21);
  assert.ok(Math.abs(water.material.opacity - PUDDLE_OPACITY) < 1e-9 && water.material.transparent && !water.material.depthWrite);
  const spots = puddleSpots();
  spots.forEach((s, i) => { const { p, s: sc } = scaleOf(water, i); assert.ok(Math.abs(p.x - s.x) < 1e-4 && Math.abs(p.z - s.z) < 1e-4 && p.y > 0.006 && p.y < 0.03); assert.ok(Math.abs(sc.x - s.r * 1.25) < 1e-4 && Math.abs(sc.z - s.r * 0.8) < 1e-4); });
  // 빗방울 물결: 웅덩이 안에서 번지고, 여러 개가 엇갈려 보인다
  let most = 0, seen = 0, drops = 0, widest = 0;
  for (let t = 0; t < 6; t += 0.05) {
    w.puddles.update(0.05); most = Math.max(most, w.puddles.state.rings); if (w.puddles.state.rings) seen++;
    for (let i = 0; i < 21; i++) {
      const { p, s } = scaleOf(rings, i); if (s.x <= 1e-6) continue;
      assert.ok(p.y > 0.016); drops++; widest = Math.max(widest, s.x);
      // 물결의 둘레 열여섯 점이 모두 그 웅덩이의 물 안이다(길쭉한 모양과 가장자리의 굴곡까지)
      for (let a = 0; a < 16; a++) assert.ok(inWater(water, Math.floor(i / 3), p.x + Math.cos(a * Math.PI / 8) * s.x, p.z + Math.sin(a * Math.PI / 8) * s.x), '물결이 물 밖으로 나가지 않는다');
    }
  }
  assert.ok(most >= 5 && most <= 14 && seen > 100, `물결 ${most}`); assert.ok(rings.visible);
  assert.ok(drops > 300 && widest > 0.12 && widest < 0.3, `물결이 보일 만큼 번진다 ${widest}`);
  assert.ok(rings.receiveShadow && water.receiveShadow, '그늘 안에서는 그늘진다');
  assert.equal(w.puddles.state.splashes, 0);
});
test('물웅덩이: 화면에 그려지는 윤곽이 모두 흙길 안이고, 숲길에서는 길쭉한 쪽이 길을 따른다', () => {
  const w = world(), { water } = w.puddles.meshes, spots = puddleSpots();
  spots.forEach((s, i) => {
    const edge = outlineOf(water, i);
    assert.ok(edge.length >= 20);
    // 윤곽의 크기: 긴 쪽과 짧은 쪽이 다르고, 가운데에서 가장 먼 점이 반지름의 1.25×1.18배를 넘지 않는다
    const far = Math.max(...edge.map((p) => Math.hypot(p.x - s.x, p.z - s.z))), near = Math.min(...edge.map((p) => Math.hypot(p.x - s.x, p.z - s.z)));
    assert.ok(far <= s.r * PUDDLE_LONG * 1.18 + 1e-6 && near >= s.r * PUDDLE_SHORT * 0.82 - 1e-6 && far > near * 1.3, `${far} ${near}`);
    for (const p of edge) {
      if (s.where === 'forest') assert.ok(FOREST_PATHS.some(([cx, cz, pw, pd]) => Math.abs(p.x - cx) <= pw / 2 && Math.abs(p.z - cz) <= pd / 2), `숲의 흙길 안이다 ${i}: ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
      else assert.ok(trailNearest(p.x, p.z).d < TRAIL.half, `숲길의 흙길 안이다 ${i}: ${trailNearest(p.x, p.z).d.toFixed(2)}`);
    }
    // 행렬의 X 축(길쭉한 쪽)
    const m = new THREE.Matrix4(); water.getMatrixAt(i, m);
    const ax = new THREE.Vector3().setFromMatrixColumn(m, 0), len = Math.hypot(ax.x, ax.z);
    assert.ok(Math.abs(ax.x / len - Math.cos(s.turn)) < 1e-6 && Math.abs(ax.z / len + Math.sin(s.turn)) < 1e-6, '웅덩이가 turn 만큼 돌아 있다');
    if (s.where === 'trail') {
      const at = trailNearest(s.x, s.z).s, a = trailPoint(at - 0.2), b = trailPoint(at + 0.2), tl = Math.hypot(b.x - a.x, b.z - a.z);
      const along = Math.abs((ax.x * (b.x - a.x) + ax.z * (b.z - a.z)) / (len * tl));
      assert.ok(along > 0.98, `길쭉한 쪽이 길을 따른다 ${along}`);
    }
  });
  assert.ok(new Set(spots.slice(0, 4).map((s) => s.turn)).size >= 3, '숲의 웅덩이는 저마다 다른 쪽으로 누워 있다');
});
test('물웅덩이: 날씨가 바뀌면 천천히 차오르고 마른다. 비 갠 뒤에는 물결 없이 남아 있다가 마른다', () => {
  const w = world({ when: '?weather=clear' });
  w.search = '?weather=rain';
  w.run(2.1); const early = w.puddles.state.level; assert.ok(early > 0 && early < 0.1, `갑자기 차지 않는다 ${early}`);
  const sizes = []; for (let t = 0; t < PUDDLE_FILL + 1; t += 0.5) { w.run(0.5); sizes.push(scaleOf(w.puddles.meshes.water, 0).s.x); }
  assert.equal(w.puddles.state.level, 1); assert.ok(sizes.every((v, i) => !i || v >= sizes[i - 1] - 1e-9) && sizes[0] < sizes[sizes.length - 1] * 0.75, '차오르며 넓어진다');
  w.search = '?weather=clear';
  w.run(2.1 + PUDDLE_DRY / 2); const mid = w.puddles.state; assert.ok(mid.level > 0.3 && mid.level < 0.7 && mid.visible && !mid.raining);
  w.run(1.5); assert.equal(w.puddles.state.rings, 0, '비가 그치면 빗방울 물결이 멈춘다');
  w.run(PUDDLE_DRY); assert.equal(w.puddles.state.level, 0); assert.equal(w.puddles.meshes.water.visible, false); assert.equal(w.puddles.meshes.rings.visible, false);
  // 확인용 날씨 없이: 비 갠 뒤 10분에는 3/4 쯤 남아 있고 물결은 없다. 시간이 지나면 마른다
  const after = world({ when: '', date: minutesInto(AFTER, 10) });
  assert.equal(after.puddles.state.level, 0.75); assert.equal(after.puddles.state.raining, false);
  after.run(4); assert.equal(after.puddles.state.rings, 0); assert.ok(after.puddles.state.visible);
  assert.ok(scaleOf(after.puddles.meshes.water, 0).s.x < puddleSpots()[0].r * 1.25, '덜 찬 웅덩이는 좁다');
  after.date = minutesInto(AFTER, 30); after.run(2.1 + PUDDLE_DRY); assert.equal(after.puddles.state.level, 0.25);
  after.date = minutesInto(AFTER, 45); after.run(2.1 + PUDDLE_DRY); assert.equal(after.puddles.state.visible, false);
  const raining = world({ when: '', date: minutesInto(RAIN, 30) }); raining.run(3);
  assert.equal(raining.puddles.state.level, 1); assert.ok(raining.puddles.state.raining && raining.puddles.state.rings > 0);
});
test('물웅덩이: 밟고 지나가면 발밑에 물결이 일고, 움직임 줄이기에서는 물결이 없다', () => {
  const spot = puddleSpots()[1];
  const w = world({ when: '', date: minutesInto(AFTER, 2) }); // 비 갠 뒤: 빗방울 물결이 없어 발밑 물결만 보인다
  const { water, rings } = w.puddles.meshes, at = puddleSpots().indexOf(spot);
  w.character.pos = { x: spot.x + 3, z: spot.z }; w.run(1); assert.equal(w.puddles.state.splashes, 0);
  // 웅덩이를 가로질러 걷는다. 물결은 발이 물 안에 있을 때만 일고, 물 밖으로 번지지 않는다
  let rippled = 0, count = 0;
  for (let x = spot.x + 1; x > spot.x - 1; x -= 0.03) {
    w.character.pos = { x, z: spot.z }; w.puddles.update(0.03);
    if (w.puddles.state.splashes > count) { count = w.puddles.state.splashes; assert.ok(inWater(water, at, x, spot.z), `발이 물 안일 때 인다 ${x - spot.x}`); }
    const { p, s } = scaleOf(rings, at * 3 + 2); if (s.x <= 1e-6) continue;
    rippled++; assert.ok(s.x > 0.03 && s.x < 0.4);
    for (let a = 0; a < 16; a++) assert.ok(inWater(water, at, p.x + Math.cos(a * Math.PI / 8) * s.x, p.z + Math.sin(a * Math.PI / 8) * s.x), '발밑 물결이 물 밖으로 나가지 않는다');
  }
  assert.ok(rippled > 10, `발밑 물결이 보인다 ${rippled}`);
  // 웅덩이 바로 옆(물 밖)을 스쳐 걸으면 일지 않는다: 짧은 쪽으로 반지름만큼 비껴 긴 쪽을 따라 걷는다
  const side = world({ when: '', date: minutesInto(AFTER, 2) }), cs = Math.cos(spot.turn), sn = Math.sin(spot.turn);
  for (let d = -1.2; d < 1.2; d += 0.03) {
    const x = spot.x + d * cs + spot.r * sn, z = spot.z - d * sn + spot.r * cs; // (긴 쪽 d, 짧은 쪽 r)
    assert.ok(!inWater(side.puddles.meshes.water, at, x, z)); side.character.pos = { x, z }; side.puddles.update(0.03);
  }
  assert.equal(side.puddles.state.splashes, 0, '물 밖을 걸으면 일지 않는다');
  // 가장자리 가까이에 한 발 들이고 멈춘다: 물결이 가운데 쪽으로 당겨져 끝까지 번져도 물 안이다(짧은 쪽과 긴 쪽 모두)
  for (const [along, across] of [[0, 0.7], [0, -0.7], [0.72, 0], [-0.5, 0.5]]) {
    const e = world({ when: '', date: minutesInto(AFTER, 2) }), lx = along * spot.r * PUDDLE_LONG, lz = across * spot.r * PUDDLE_SHORT;
    const x = spot.x + lx * cs + lz * sn, z = spot.z - lx * sn + lz * cs;
    e.character.pos = { x: x + 0.5 * sn, z: z + 0.5 * cs }; e.puddles.update(0.03);
    e.character.pos = { x, z }; e.puddles.update(0.03); assert.equal(e.puddles.state.splashes, 1, `가장자리 안쪽에서 인다 ${along},${across}`);
    let grown = 0;
    for (let t = 0; t < 0.7; t += 0.02) {
      e.puddles.update(0.02); const { p, s: sc } = scaleOf(e.puddles.meshes.rings, at * 3 + 2); if (sc.x <= 1e-6) continue;
      grown = Math.max(grown, sc.x);
      for (let a = 0; a < 16; a++) assert.ok(inWater(e.puddles.meshes.water, at, p.x + Math.cos(a * Math.PI / 8) * sc.x, p.z + Math.sin(a * Math.PI / 8) * sc.x), `가장자리에서 인 물결도 물 안이다 ${along},${across}`);
    }
    assert.ok(grown > 0.1, `물결이 보일 만큼 번진다 ${grown}`);
  }
  const walked = w.puddles.state; assert.ok(walked.splashes >= 2 && walked.splashes <= 6, `물결 ${walked.splashes}번`);
  // 웅덩이 안에 가만히 서 있으면 더 일지 않는다. 웅덩이 밖을 걸어도 일지 않는다
  w.character.pos = { x: spot.x, z: spot.z }; w.puddles.update(0.05); const n = w.puddles.state.splashes;
  w.run(3); assert.equal(w.puddles.state.splashes, n); assert.equal(w.puddles.state.rings, 0);
  for (let x = spot.x + 3; x > spot.x + 1.5; x -= 0.03) { w.character.pos = { x, z: spot.z + 2 }; w.puddles.update(0.03); }
  assert.equal(w.puddles.state.splashes, n);
  // 집 안에 있으면 일지 않는다
  w.character.place = 'main'; for (let x = spot.x + 0.3; x > spot.x - 0.3; x -= 0.03) { w.character.pos = { x, z: spot.z }; w.puddles.update(0.03); }
  assert.equal(w.puddles.state.splashes, n);
  const c = world({ calm: true });
  for (let x = spot.x + 1; x > spot.x - 1; x -= 0.03) { c.character.pos = { x, z: spot.z }; c.puddles.update(0.03); }
  c.run(4); assert.equal(c.puddles.state.splashes, 0); assert.equal(c.puddles.state.rings, 0); assert.equal(c.puddles.meshes.rings.visible, false); assert.ok(c.puddles.state.visible, '웅덩이는 보인다');
  const k = world(); for (const dt of [NaN, -1, Infinity, 0]) k.puddles.update(dt);
  k.character.pos = { x: NaN, z: NaN }; k.run(1); k.date = new Date(NaN); k.run(3);
  assert.ok(Number.isFinite(k.puddles.state.level) && k.puddles.state.level >= 0 && k.puddles.state.level <= 1);
  for (let i = 0; i < 7; i++) { const { p, s } = scaleOf(k.puddles.meshes.water, i); assert.ok([p.x, p.y, p.z, s.x, s.z].every(Number.isFinite)); }
});

test('물웅덩이: 겨울에는 비 대신 눈이 와서, 웅덩이는 차지만 빗방울 물결은 번지지 않는다', () => {
  globalThis.__when = { season: 'winter' };
  try {
    const w = world(); w.run(PUDDLE_FILL + 3);
    const s = w.puddles.state;
    assert.equal(s.raining, false, '눈이 오는 때에는 빗방울이 없다');
    assert.ok(s.visible && s.level > 0.9, '눈 녹은 물은 그대로 찬다');
    // 정해 둔 계절이 없으면 날짜의 계절을 따른다: 2026-12-23(겨울 주)에는 빗방울이 없고 2026-12-29(봄 주)에는 있다
    delete globalThis.__when;
    const at = (text) => { const v = world({ date: new Date(text + 'T12:00:00+09:00') }); v.run(3); return v.puddles.state.raining; };
    assert.equal(at('2026-12-23'), false); assert.equal(at('2026-12-29'), true);
  } finally { globalThis.__when = { season: 'summer' }; }
});
