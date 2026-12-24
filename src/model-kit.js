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
