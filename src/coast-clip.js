// 길게 이어진 해변의 띠를 화면에 걸친 열만 그린다(2026-12-20 GPT 초안 #115, 2026-12-23 옮김).
// 띠의 삼각형이 열 순서로 모여 있어야 한다(beach-view.js 의 ribbon).
import * as THREE from './three.js';

// 원래 정점과 재질은 그대로 둔다. 경계 상자를 실제 파도 위치로 옮긴 뒤
// 처음부터 마지막으로 보이는 구간까지 한 번에 그린다. 바깥쪽으로 여유를 둔다.
export function prepareStrip(mesh, columns) {
  const geo = mesh.geometry;
  geo.userData.coastStrip = true;
  geo.computeBoundingBox();
  const bounds = geo.boundingBox;
  const stride = geo.index.count / columns;
  const width = (bounds.max.x - bounds.min.x) / columns;
  const chunks = [];
  for (let start = 0; start < columns; start += 12) {
    const end = Math.min(start + 12, columns);
    const box = bounds.clone();
    box.min.x = bounds.min.x + start * width;
    box.max.x = bounds.min.x + end * width;
    chunks.push({box:box.expandByScalar(.01), start, end});
  }
  const world = new THREE.Box3();
  let warm = false;
  return frustum => {
    // 처음 한 번은 전처럼 모두 그린다. 해변에서 먼 곳에서 시작해도 재질과 무늬가 첫 화면에 준비되어,
    // 해변이 처음 화면에 들어올 때 멈칫하지 않게 한다
    if (!warm) { warm = true; return; }
    if (!frustum.intersectsBox(world.copy(bounds).applyMatrix4(mesh.matrixWorld).expandByScalar(.01))) {
      mesh.visible = false;
      return;
    }
    let first = columns, last = 0;
    for (const chunk of chunks) {
      if (!frustum.intersectsBox(world.copy(chunk.box).applyMatrix4(mesh.matrixWorld))) continue;
      first = Math.min(first, chunk.start);
      last = chunk.end;
    }
    mesh.visible = last > first;
    geo.setDrawRange(mesh.visible ? first * stride : 0, mesh.visible ? (last-first) * stride : 0);
  };
}
