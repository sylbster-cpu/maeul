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
    const core=part(new THREE.SphereGeometry(.13,12,10),FOUND_COLORS.pinecone,.17);core.scale.set(1,1.32,1);
    // 비늘을 몸체 안에 겹쳐 솔방울의 윤곽을 읽기 쉽게 한다.
    for(let i=0;i<10;i++){const a=i*2.39996,y=.07+i*.023,r=.105*Math.sin(Math.PI*(i+2)/14);const scale=part(new THREE.SphereGeometry(.052,7,5),i%2?0xb17b4c:0x86502d,y);scale.position.x=Math.cos(a)*r;scale.position.z=Math.sin(a)*r;scale.scale.set(1,.68,1);}
  }
  else if (kind === 'mushroom') {
    part(new THREE.CylinderGeometry(0.05, 0.065, 0.16, 7), 0xf3e6cc, 0.08);
    part(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xd98c5f, 0.14);
  } else part(new THREE.ConeGeometry(0.06, 0.44, 5), FOUND_COLORS.feather, 0.07).rotation.z = Math.PI / 2;
  return kind === 'feather' ? g : bake(g); // 솔방울은 공 열한 개라, 숲에 넷 놓인 날에는 그리기 명령이 44개였다(그림자 빼고). 깃털은 한 조각이고 겨울에 빛깔을 바꾼다
}
