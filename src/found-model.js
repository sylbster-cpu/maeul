// 숲에서 주운 것(솔방울, 작은 버섯, 새 깃털)의 모양. 모델 파일 없이 코드로 그린다.
// 숲에 놓인 주울 거리(forest-view.js)와 집에 놓은 것(view.js makeObject)이 같은 모양을 쓴다.
// 부를 때마다 새 기하와 재질을 만든다. 버리는 쪽이 dispose 한다
import * as THREE from './three.js';
import { bake } from './model-kit.js';

export const FOUND_COLORS = Object.freeze({ pinecone: 0x9b653b, mushroom: 0xe5b98a, feather: 0xe6e2cf });

// 크기 1 일 때 숲에서 보이는 크기다. 집에 놓을 때는 키워서 쓴다(view.js)
export function buildFound(kind) {
  const g = new THREE.Group();
  const part = (geo, color, y) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.position.y = y; m.castShadow = true; g.add(m);
    return m;
  };
  if (kind === 'pinecone') {
    // 비늘을 층층이 두른다. 위가 벌어진 얕은 고리 일곱을 겹치고 층마다 반 칸씩 돌려 비늘이 엇갈려 보이게 한다.
    // 전에는 공에 비늘 열 개만 붙어 있어 집에 크게 놓으면 눈 감은 얼굴처럼 보였다(2026-12-27)
    [.075, .115, .137, .138, .122, .094, .058].forEach((wide, i) => { part(new THREE.CylinderGeometry(wide, wide * .62, .052, 9), i % 2 ? 0xb17b4c : 0x86502d, .035 + i * .043).rotation.y = i * Math.PI / 9; });
    part(new THREE.SphereGeometry(.036, 7, 5), FOUND_COLORS.pinecone, .325);
  }
  else if (kind === 'mushroom') {
    part(new THREE.CylinderGeometry(0.05, 0.065, 0.16, 7), 0xf3e6cc, 0.08);
    part(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xd98c5f, 0.14);
  } else part(new THREE.ConeGeometry(0.06, 0.44, 5), FOUND_COLORS.feather, 0.07).rotation.z = Math.PI / 2;
  return kind === 'feather' ? g : bake(g); // 솔방울은 여러 조각이라, 숲에 넷 놓인 날에는 그리기 명령이 40개가 넘었다(그림자 빼고). 깃털은 한 조각이고 겨울에 빛깔을 바꾼다
}
