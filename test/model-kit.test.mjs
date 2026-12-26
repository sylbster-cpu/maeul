// 조각을 잇는 함수(src/model-kit.js 의 fuse, src/art-style.js 의 roofSlab)와 줍는 것의 그리기 명령 수(2026-12-25, 22단계 「그리는 양 줄이기」)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three.js';
import { fuse, tint } from '../src/model-kit.js';
import { buildMade, MADE_MODELS } from '../src/farm-model.js';
import { buildCrafted } from '../src/craft-model.js';
import { roofSlab } from '../src/art-style.js';
import { buildFound } from '../src/found-model.js';
import { buildWreath } from '../src/wreath-model.js';

const meshes = (g) => { const list = []; g.traverse((o) => { if (o.isMesh) list.push(o); }); return list; };
// 삼각형마다 세 점의 자리(그룹 안의 좌표), 음영의 방향, 무늬의 자리, 그림자를 드리우고 받는지. 이은 앞뒤를 견준다. 감는 차례가 뒤집히면 다른 글이 되게 가장 작은 점부터 돌려 적는다
function faces(group) {
  group.updateMatrixWorld(true); const inverse = group.matrixWorld.clone().invert(), out = [], v = new THREE.Vector3();
  for (const o of meshes(group)) {
    const m = inverse.clone().multiply(o.matrixWorld), { position: P, normal: N, uv: U } = o.geometry.attributes, turn = new THREE.Matrix3().getNormalMatrix(m), I = o.geometry.index, n = I ? I.count : P.count, flip = m.determinant() < 0;
    for (let i = 0; i < n; i += 3) {
      const p = [0, 1, 2].map((k) => { const j = I ? I.getX(i + k) : i + k, near = (...list) => list.map((x) => (Math.round(x * 100) / 100 + 0).toFixed(2)).join(' '); v.fromBufferAttribute(P, j).applyMatrix4(m); const at = near(v.x, v.y, v.z); v.fromBufferAttribute(N, j).applyMatrix3(turn).normalize(); return `${at} / ${near(v.x, v.y, v.z)} / ${near(U.getX(j), U.getY(j))}`; });
      if (flip) p.reverse(); const at = p.indexOf([...p].sort()[0]); out.push(`${o.material.name}${o.castShadow}${o.receiveShadow}|${[p[at], p[(at + 1) % 3], p[(at + 2) % 3]].join('|')}`);
    }
  }
  return out.sort();
}
function sample() {
  const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(0.4, 6, 5), a = new THREE.MeshStandardMaterial(), b = new THREE.MeshStandardMaterial(); a.name = 'a'; b.name = 'b';
  const root = new THREE.Group(), inner = new THREE.Group(); root.position.set(3, 1, -2); root.rotation.y = 0.7; inner.position.x = 2; inner.rotation.z = 0.4; root.add(inner);
  const put = (to, geo, m, x, sx, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.x = x; o.scale.set(sx, 0.5, 1.2); o.castShadow = shadow; o.receiveShadow = true; to.add(o); };
  put(root, box, a, 0, 1); put(root, ball, a, 1, -1); put(inner, box, a, 0.5, 2); put(root, box, b, -1, 1); put(root, box, a, 4, 1, false); root.children.at(-1).receiveShadow = false;
  return root;
}

test('이은 뒤에도 면의 자리와 앞뒤, 재질이 같다(뒤집힌 조각과 안쪽 묶음까지)', () => {
  const g = sample(), before = faces(g); fuse(g); const list = meshes(g);
  assert.deepEqual(faces(g), before);
  // 재질 a 의 그림자 있는 셋이 하나로. 재질 b 와 그림자 없는 a 는 그대로
  assert.equal(list.length, 3); assert.equal(list.filter((o) => o.material.name === 'a').length, 2); assert.equal(list.filter((o) => !o.castShadow).length, 1);
});
test('이으면서 만든 기하를 부르는 쪽이 받고, 여러 재질을 쓰는 조각은 건드리지 않는다', () => {
  const g = sample(), many = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [1, 2, 3, 4, 5, 6].map(() => new THREE.MeshStandardMaterial())); g.add(many);
  const kept = []; fuse(g, (geo) => { kept.push(geo); return geo; });
  assert.equal(kept.length, 1); assert.equal(many.parent, g);
});
test('지붕 한 쪽은 세 번에 그리고, 면마다 재질이 전과 같다', () => {
  const box = new THREE.BoxGeometry(1, 1, 1), slab = roofSlab(box), at = (geo) => { const out = []; for (const { start, count, materialIndex } of geo.groups) for (let i = start; i < start + count; i++) out[i] = materialIndex === 2 ? 'roof' : 'plain'; return out; };
  assert.equal(slab.groups.length, 3); assert.equal(box.groups.length, 6); assert.deepEqual(at(slab), at(box)); assert.equal(at(slab).length, box.index.count);
  slab.userData.temp = true; assert.equal(box.userData.temp, undefined); // 단 표시가 본래 기하로 새면 집의 상자를 하나도 묶지 못한다
});
test('줍는 것은 하나에 그리기 명령 하나다', () => { for (const kind of ['pinecone', 'mushroom', 'feather']) assert.equal(meshes(buildFound(kind)).length, 1, kind); });
test('꼭짓점 색(셋짜리)은 옮겨 잇고, 색이 없거나 비침이 든 넷짜리는 그대로 둔다', () => {
  const make = (size) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true }), g = new THREE.Group();
    for (const x of [0, 2]) { const geo = new THREE.BoxGeometry(1, 1, 1); if (size) geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count * size }, () => 0.25 + x / 4), size)); const o = new THREE.Mesh(geo, m); o.position.x = x; g.add(o); }
    return fuse(g); };
  const [one, ...rest] = meshes(make(3)), P = one.geometry.attributes.position, C = one.geometry.attributes.color; assert.equal(rest.length, 0); assert.equal(C.count, P.count);
  for (let i = 0; i < P.count; i++) for (const k of [0, 1, 2]) assert.equal(C.getComponent(i, k), P.getX(i) < 1 ? 0.25 : 0.75);
  assert.equal(meshes(make(4)).length, 2); assert.equal(meshes(make(0)).length, 2);
});
test('화환은 고리, 잎 두 빛깔, 리본, 누름 원판에 꽂은 것을 더한 만큼만 그린다', () => {
  const g = buildWreath({ slots: ['pinecone', 'mushroom', 'feather', null, null, null], ribbon: 'red' }), list = meshes(g);
  assert.equal(list.length, 5 + 3); assert.equal(list.filter((o) => o.userData.pickOnly).length, 1); // 원판은 이어지면 안 된다(미리 보기에서 감춘다)
});
test('빛깔만 다른 조각은 꼭짓점 색으로 잇고, 윤기나 비침이 다르거나 움직이는 조각은 그대로 둔다', () => {
  const g = new THREE.Group(); g.position.set(1, 2, 3); g.rotation.y = 0.5;
  const put = (color, x, more = {}, sx = 1) => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more })); o.position.x = x; o.scale.x = sx; o.castShadow = true; g.add(o); return o; };
  put(0xff0000, 0); put(0x00ff00, 2, {}, -1); put(0x0000ff, 4, { roughness: 0.4 }); put(0xffffff, 6, { transparent: true, opacity: 0.3 }); const moving = put(0x123456, 8);
  // 면마다 자리와 앞뒤, 빛깔. 재질의 빛깔과 꼭짓점 색을 곱한 것이 화면의 빛깔이다
  const look = () => { const out = []; g.updateMatrixWorld(true); const inverse = g.matrixWorld.clone().invert(), v = new THREE.Vector3();
    for (const o of meshes(g)) { const m = inverse.clone().multiply(o.matrixWorld), P = o.geometry.attributes.position, C = o.material.vertexColors ? o.geometry.attributes.color : null, I = o.geometry.index, flip = m.determinant() < 0, base = o.material.color.toArray();
      for (let i = 0; i < I.count; i += 3) { const p = [0, 1, 2].map((k) => { const j = I.getX(i + k); v.fromBufferAttribute(P, j).applyMatrix4(m); const tone = base.map((c, n) => c * (C ? C.getComponent(j, n) : 1)); return [...v.toArray(), ...tone].map((x) => (x + 0).toFixed(2).replace('-0.00', '0.00')).join(' '); });
        if (flip) p.reverse(); const at = p.indexOf([...p].sort()[0]); out.push(`${o.material.roughness}${o.material.opacity}${o.castShadow}|${[0, 1, 2].map((k) => p[(at + k) % 3]).join('|')}`); } }
    return out.sort(); };
  const before = look(); assert.equal(tint(g, [moving]), g);
  assert.deepEqual(look(), before); assert.equal(meshes(g).length, 4); assert.equal(moving.parent, g);
});
test('만든 가구는 그리기 명령 몇 번에 그리고, 흔들리고 숨 쉬는 조각은 이은 뒤에도 움직인다', () => {
  for (const item of MADE_MODELS) assert.ok(meshes(buildMade(item)).length <= (item === 'medaka_bowl' ? 9 : 7), `${item} ${meshes(buildMade(item)).length}`);
  for (const [kind, most] of [['campfire', 5], ['mushroom_lamp', 5]]) { const g = buildCrafted(kind); assert.ok(meshes(g).length <= most, `${kind} ${meshes(g).length}`); g.userData.tick(0); const was = g.userData.pulse(); g.userData.tick(0.2); assert.notEqual(g.userData.pulse(), was); }
});
