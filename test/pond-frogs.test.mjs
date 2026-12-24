// 연못가 개구리(src/pond-frogs.js)의 단위 시험 (2026-12-23, 14단계). 브라우저 없이 three.js 와 가짜 장면으로 본다.
// 소리를 내는 때(낚시로 기다리는 동안에는 조용하다, 멀면 들리지 않는다)와 뛰는 자세를 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { POND } from '../src/parts.js';
import { createPondFrogs } from '../src/pond-frogs.js';
import { frogSpots, FROG_REST, FROG_JUMP, FROG_HEAR, FROG_STAGGER } from '../src/village-life-rules.js';

const seeded = () => { let s = 4242; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const FAR = { x: POND.x - 9, z: POND.z }; // 연못에서 9칸: 소리는 들리고(11칸 안) 개구리는 나와 앉는다(자리마다 4.5칸 넘게 떨어져 있다)
function world({ when = '?hour=13&weather=rain', pos = FAR, place = 'yard', phase = 'idle', calm = false } = {}) {
  // 개구리는 겨울에 나오지 않으므로 계절을 여름으로 정해 둔다(정하지 않으면 시험을 돌린 날의 계절을 따른다)
  const w = { search: when + '&season=summer', sounds: [], character: { place, pos: { ...pos } }, fishing: { phase }, view: { outside: new THREE.Group() } };
  w.frogs = createPondFrogs({ view: w.view, character: w.character, fishing: w.fishing, calm, sound: (name, options) => w.sounds.push({ name, ...options }), random: seeded(), search: () => w.search });
  w.run = (seconds, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) w.frogs.update(dt); };
  w.sitting = () => w.frogs.state.frogs.filter((f) => f.state === 'sit').length;
  w.count = (name) => w.sounds.filter((s) => s.name === name).length;
  return w;
}
const spots = frogSpots(POND);

test('개구리: 처음부터 나와 있어야 하는 만큼 앉아 있고, 주민이 곁에서 시작한 자리는 비워 둔다', () => {
  const rain = world();
  assert.equal(rain.view.outside.children.length, 3);
  assert.equal(rain.sitting(), 3);
  assert.ok(rain.frogs.meshes.every((m) => m.visible && !m.castShadow));
  assert.equal(world({ when: '?hour=13&weather=clear' }).sitting(), 0);
  assert.equal(world({ when: '?hour=22&weather=clear' }).sitting(), 2);
  assert.equal(world({ when: '?hour=6&weather=clear' }).sitting(), 1);
  // 첫째 자리 바로 곁에서 시작하면 그 개구리는 처음부터 물속이다(발밑에서 뛰지 않는다)
  const near = world({ pos: { x: spots[0].x - 1, z: spots[0].z + 2.5 } }); // 첫째 자리에서 2.7칸, 다른 두 자리에서는 5칸 넘게 떨어진 곳
  assert.deepEqual(near.frogs.state.frogs.map((f) => f.state), ['away', 'sit', 'sit']);
  near.run(1);
  assert.equal(near.count('plop'), 0);
  // 집 안에서 시작하면 모두 앉아 있고 소리는 없다
  const inside = world({ place: 'main' });
  inside.frogs.croakSoon(); inside.run(30);
  assert.equal(inside.sitting(), 3); assert.equal(inside.sounds.length, 0);
});
test('개구리: 울음은 연못 가까이에서, 낚시로 기다리지 않을 때만 난다', () => {
  const w = world();
  w.run(40);
  const n = w.count('croak');
  assert.ok(n >= 2 && n <= 7, `40초에 ${n}번`);
  assert.ok(w.sounds.every((s) => s.name === 'croak' && s.gain >= 0.35 && s.gain <= 1 && s.pitch > 0.9 && s.pitch < 1.13));
  assert.equal(w.frogs.state.croaks, n);
  // 낚시로 던지고, 기다리고, 끌어올리는 동안에는 울지 않는다(입질 소리와 헷갈리지 않게)
  for (const phase of ['cast', 'wait', 'bite', 'reel', 'result']) {
    const q = world({ phase });
    q.run(60);
    assert.equal(q.sounds.length, 0, phase);
  }
  // 물가로 걸어가는 동안(walk)에는 운다
  const walk = world({ phase: 'walk' }); walk.run(40); assert.ok(walk.count('croak') >= 1);
  // 연못에서 멀면(숲, 바닷가) 울음이 들리지 않는다
  const far = world({ pos: { x: POND.x - FROG_HEAR - 2, z: POND.z } }); far.run(60);
  assert.equal(far.sounds.length, 0);
  // 가까울수록 크다
  const close = world({ pos: { x: POND.x - 5.2, z: POND.z - 4 } }); close.frogs.croakSoon(); close.run(0.1);
  const mid = world({ pos: { x: POND.x - 10, z: POND.z } }); mid.frogs.croakSoon(); mid.run(0.1);
  assert.ok(close.sounds[0].gain > mid.sounds[0].gain);
});
test('개구리: 놀라서 뛰어든 때에만 퐁 소리가 나고, 때가 바뀌어 들어갈 때와 먼 곳에서는 조용하다', () => {
  const w = world();
  w.character.pos = { x: spots[0].x - 0.6, z: spots[0].z + 0.2 };
  w.run(FROG_JUMP + 0.2);
  assert.deepEqual(w.frogs.state.frogs.map((f) => f.state), ['away', 'sit', 'sit']);
  assert.equal(w.count('plop'), 1);
  assert.equal(w.frogs.state.splashes, 1);
  // 곁에 있는 동안에는 돌아오지 않고, 멀어진 뒤 쉬는 시간이 지나면 다시 나온다
  w.run(FROG_REST + 2); assert.equal(w.frogs.state.frogs[0].state, 'away');
  w.character.pos = { ...FAR }; w.run(0.2);
  assert.equal(w.sitting(), 3);
  // 때가 바뀌면(비가 그치고 낮) 한 마리씩 어긋나게 물로 들어가고, 퐁 소리는 내지 않는다
  w.sounds.length = 0; w.search = '?hour=13&weather=clear&season=summer';
  const gone = [];
  for (let t = 0; t < 8; t += 0.05) { w.frogs.update(0.05); w.frogs.state.frogs.forEach((f, i) => { if (f.state !== 'sit' && gone[i] === undefined) gone[i] = t; }); }
  assert.equal(w.sitting(), 0); assert.equal(w.count('plop'), 0);
  assert.ok(gone[1] - gone[0] > FROG_STAGGER - 0.11 && gone[2] - gone[1] > FROG_STAGGER - 0.11, JSON.stringify(gone));
  // 다시 나올 때도 한꺼번에 나오지 않는다
  w.search = '?hour=22&weather=rain&season=summer';
  const back = [];
  for (let t = 0; t < FROG_REST + 8; t += 0.05) { w.frogs.update(0.05); w.frogs.state.frogs.forEach((f, i) => { if (f.state === 'sit' && back[i] === undefined) back[i] = t; }); }
  assert.equal(w.sitting(), 3);
  assert.ok(back[1] > back[0] && back[2] > back[1], JSON.stringify(back));
  // 낚시로 기다리는 동안 곁을 지나는 일은 없지만, 그때 뛰어들어도 소리는 내지 않는다
  const q = world({ phase: 'wait' });
  q.character.pos = { x: spots[1].x - 0.5, z: spots[1].z }; q.run(1.5);
  assert.equal(q.frogs.state.frogs[1].state, 'away'); assert.equal(q.sounds.length, 0);
});
test('개구리: 앉아서는 연못 바깥을 보고, 뛰어들 때는 연못 쪽으로 머리를 숙이며 포물선을 그린다', () => {
  const w = world();
  const head = (m) => new THREE.Vector3(0, 0, 1).applyEuler(m.rotation); // 모형은 +Z 가 머리
  w.frogs.meshes.forEach((m, i) => {
    const out = new THREE.Vector3(spots[i].x - POND.x, 0, spots[i].z - POND.z).normalize();
    assert.ok(head(m).dot(out) > 0.85, `${i}번은 바깥을 본다(${head(m).dot(out).toFixed(2)})`);
    assert.ok(Math.abs(m.position.x - spots[i].x) < 1e-9 && Math.abs(m.position.z - spots[i].z) < 1e-9);
  });
  for (let i = 0; i < 3; i++) {
    const j = world();
    j.character.pos = { x: spots[i].x + (spots[i].x - POND.x) * 0.2, z: spots[i].z + (spots[i].z - POND.z) * 0.2 };
    const m = j.frogs.meshes[i], toPond = new THREE.Vector3(POND.x - spots[i].x, 0, POND.z - spots[i].z).normalize(), track = [];
    for (let t = 0; t < FROG_JUMP + 0.1; t += 0.02) { j.frogs.update(0.02); if (j.frogs.state.frogs[i].state === 'jump') track.push({ y: m.position.y, h: head(m), side: new THREE.Vector3(1, 0, 0).applyEuler(m.rotation), go: (m.position.x - spots[i].x) * toPond.x + (m.position.z - spots[i].z) * toPond.z }); }
    assert.ok(track.length > 10);
    assert.ok(Math.max(...track.map((p) => p.y)) > 0.25, '뜬다');
    assert.ok(track[track.length - 1].go > 0.8 && track.every((p, k) => !k || p.go >= track[k - 1].go), '연못 쪽으로 나아간다');
    // 처음에는 머리를 들고 끝에는 숙인다. 옆으로 구르지 않는다(제 옆 축으로만 돈다)
    assert.ok(track[0].h.y > 0.3 && track[track.length - 1].h.y < -0.4, `${i}: ${track[0].h.y.toFixed(2)} → ${track[track.length - 1].h.y.toFixed(2)}`);
    for (const p of track) { assert.ok(Math.abs(p.side.y) < 1e-6, '옆 기울기 없음'); assert.ok(new THREE.Vector3(p.h.x, 0, p.h.z).normalize().dot(toPond) > 0.99); }
    assert.equal(m.visible, false, '물에 닿으면 보이지 않는다');
  }
  // 움직임 줄이기: 뛰는 모습 없이 바로 사라지고, 울 때 몸을 부풀리지 않는다
  const c = world({ calm: true });
  c.character.pos = { x: spots[0].x - 0.5, z: spots[0].z }; c.frogs.update(0.02);
  assert.equal(c.frogs.meshes[0].visible, false);
  // 잘못된 시간에도 자리가 깨지지 않는다
  const k = world(); for (const dt of [NaN, -1, Infinity, 0]) k.frogs.update(dt);
  assert.ok(k.frogs.meshes.every((m) => [m.position.x, m.position.y, m.position.z, m.scale.x, m.scale.y].every(Number.isFinite)));
});
