// 코드로 그리는 모델의 작은 도구(2026-12-25, market-model.js 에서 떼어 냄). 장터, 농원, 섬, 그늘숲의 물건이 함께 쓴다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다
import * as THREE from './three.js';

export const solid = (geo, color, opts = {}) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts }));
  m.castShadow = true;
  return m;
};
export const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };
export const box = (w, h, d, color, opts) => solid(new THREE.BoxGeometry(w, h, d), color, opts);
export const cyl = (a, b, h, n, color, opts) => solid(new THREE.CylinderGeometry(a, b, h, n), color, opts);
export const ball = (r, color, opts, w = 10, h = 8) => solid(new THREE.SphereGeometry(r, w, h), color, opts);

// 묶음 안의 조각을 합친다. 윤이 나는 것과 스스로 빛나는 것만 따로 남는다. 양면 조각은 뒤집은 면을 하나 더 넣는다
const color = new THREE.Color(), normalMatrix = new THREE.Matrix3(), v = new THREE.Vector3();
export function bake(group) {
  const kinds = new Map(); group.updateMatrixWorld(true); const inverse = group.matrixWorld.clone().invert();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, glow = m.emissiveIntensity > 0 && m.emissive.getHex() !== 0, key = glow ? `glow:${m.emissive.getHex()}:${m.emissiveIntensity}` : m.roughness < 0.5 ? 'gloss' : 'plain';
    if (!kinds.has(key)) kinds.set(key, { position: [], normal: [], color: [], glow: glow ? m : null, gloss: key === 'gloss' });
    const out = kinds.get(key), geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); if (m.flatShading) geo.computeVertexNormals();
    const matrix = inverse.clone().multiply(o.matrixWorld), P = geo.attributes.position, N = geo.attributes.normal, C = m.vertexColors ? geo.attributes.color : null, flip = matrix.determinant() < 0; normalMatrix.getNormalMatrix(matrix); color.copy(m.color);
    const add = (back) => { for (let i = 0; i < P.count; i += 3) for (const k of back !== flip ? [0, 2, 1] : [0, 1, 2]) {
      v.fromBufferAttribute(P, i + k).applyMatrix4(matrix); out.position.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i + k).applyMatrix3(normalMatrix).normalize(); const s = back ? -1 : 1; out.normal.push(v.x * s, v.y * s, v.z * s); if (C) out.color.push(C.getX(i + k) * color.r, C.getY(i + k) * color.g, C.getZ(i + k) * color.b); else out.color.push(color.r, color.g, color.b); // 한 번 합친 것을 다시 합쳐도 빛깔이 남는다
    } };
    add(false); if (m.side === THREE.DoubleSide) add(true);
    geo.dispose(); o.geometry.dispose();
  });
  group.traverse((o) => o.material?.dispose()); group.clear();
  for (const { position, normal, color: tones, glow, gloss } of kinds.values()) {
    const geo = new THREE.BufferGeometry(); for (const [name, list] of [['position', position], ['normal', normal], ['color', tones]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: gloss ? 0.4 : 0.85, ...(glow ? { emissive: glow.emissive.clone(), emissiveIntensity: glow.emissiveIntensity } : {}) })); mesh.castShadow = true; group.add(mesh);
  }
  return group;
}

// 같은 재질을 쓰는 조각끼리 하나로 잇는다(2026-12-25). 재질은 그대로 두어 무늬와 빛깔이 바뀌지 않는다. 움직이지 않는 조각에만 쓴다.
// 꼭짓점 색(셋짜리)도 함께 옮긴다(2026-12-26). 옮기지 않는 것: 이름과 userData, 비침이 든 꼭짓점 색(그런 조각은 그대로 둔다). 감춘 묶음 안의 조각도 이으면 보인다
// 조각 하나가 그리기 명령 하나이고, 그림자를 드리우면 그림자를 그릴 때 하나가 더 든다. keep(기하): 만든 기하를 부르는 쪽이 버릴 수 있게 받는다
export function fuse(group, keep = (geo) => geo) {
  group.updateMatrixWorld(true); const inverse = group.matrixWorld.clone().invert(), sets = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o === group || o.isInstancedMesh || o.children.length || Array.isArray(o.material) || (o.material.vertexColors && o.geometry.attributes.color?.itemSize !== 3) || !o.visible) return;
    const key = `${o.material.uuid}:${o.castShadow}:${o.receiveShadow}`; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(o);
  });
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const position = [], normal = [], uv = [], index = [], tones = list[0].material.vertexColors ? [] : null;
    for (const o of list) {
      const matrix = inverse.clone().multiply(o.matrixWorld), { position: P, normal: N, uv: U } = o.geometry.attributes, from = position.length / 3, flip = matrix.determinant() < 0, I = o.geometry.index; normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(matrix); position.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(normalMatrix).normalize(); normal.push(v.x, v.y, v.z); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
        if (tones) { const C = o.geometry.attributes.color; tones.push(C.getX(i), C.getY(i), C.getZ(i)); }
      }
      const n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) index.push(from + (I ? I.getX(i + k) : i + k));
    }
    const geo = keep(new THREE.BufferGeometry()); for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ...(tones ? [['color', tones, 3]] : [])]) geo.setAttribute(name, new THREE.Float32BufferAttribute(values, size)); geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, list[0].material); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; for (const o of list) o.removeFromParent(); group.add(mesh);
  }
  return group;
}

// 빛깔만 다르고 나머지가 같은 조각을 꼭짓점 색으로 잇는다(2026-12-25). bake 와 달리 윤기, 빛남, 양면, 그림자가 다르면 따로 두어 모양이 바뀌지 않는다.
// 부를 때마다 새 기하와 재질을 만드는 모델에만 쓴다(이은 조각의 것은 버린다). 그대로 두는 것: 비치는 조각, 무늬가 있는 조각, still 에 적은 움직이는 조각과 그 안
export function tint(group, still = []) {
  group.updateMatrixWorld(true); const inverse = group.matrixWorld.clone().invert(), sets = new Map(), apart = new Set();
  for (const root of still) root.traverse((o) => apart.add(o));
  group.traverse((o) => {
    const m = o.material; if (!o.isMesh || o === group || o.isInstancedMesh || o.children.length || !o.visible || apart.has(o) || !m.isMeshStandardMaterial || m.transparent || m.vertexColors || m.map) return;
    const key = [m.roughness, m.metalness, m.emissive.getHex(), m.emissiveIntensity, m.side, m.flatShading, o.castShadow, o.receiveShadow, o.renderOrder].join(); if (!sets.has(key)) sets.set(key, []); sets.get(key).push(o);
  });
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const position = [], normal = [], tones = [], index = [];
    for (const o of list) {
      const matrix = inverse.clone().multiply(o.matrixWorld), { position: P, normal: N } = o.geometry.attributes, from = position.length / 3, flip = matrix.determinant() < 0, I = o.geometry.index, { r, g, b } = o.material.color; normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(matrix); position.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(normalMatrix).normalize(); normal.push(v.x, v.y, v.z); tones.push(r, g, b); }
      const n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) index.push(from + (I ? I.getX(i + k) : i + k));
    }
    const geo = new THREE.BufferGeometry(); for (const [name, values] of [['position', position], ['normal', normal], ['color', tones]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(values, 3)); geo.setIndex(index);
    const material = list[0].material.clone(); material.color.set(0xffffff); material.vertexColors = true;
    const mesh = new THREE.Mesh(geo, material); mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.renderOrder = list[0].renderOrder;
    for (const o of list) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } group.add(mesh);
  }
  return group;
}
