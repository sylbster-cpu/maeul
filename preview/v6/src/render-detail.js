// 화면 미술에만 쓰는 거리별 상세도와 그림자 예산. 이동·충돌·저장과 무관하다.
export function lowDetail(distance,wasLow,quality='standard'){
  const near=quality==='light'?8:16,far=near+3;
  return wasLow?distance>near:distance>far;
}
export function shadowSize(quality){return quality==='light'?1024:2048;}
export function triangles(geo){return (geo.index?geo.index.count:geo.attributes.position.count)/3;}
// 가까운 잎은 그대로. 화면에서 크게 보이는 먼 잎은 기본 품질에서 중간 단계로 그린다.
export function treeDetail(distance,previous,quality,visibleRadiusPx,protectedTree=false){
  const near=quality==='light'?8:16;
  if(protectedTree||distance<=(previous==='high'?near+3:near))return 'high';
  return quality!=='light'&&visibleRadiusPx>=(previous==='medium'?12:18)?'medium':'low';
}
// CSS 픽셀 기준. 직교 카메라는 거리로 나누지 않는다.
export function projectedRadius(camera,sphere,height){
  const r=sphere.radius,m=camera.projectionMatrix.elements;
  if(camera.isOrthographicCamera)return r*Math.abs(m[5])*height*.5;
  const e=camera.matrixWorldInverse.elements,p=sphere.center;
  const depth=-(e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14]);
  return r*Math.abs(m[5])*height*.5/Math.max(camera.near,depth-r);
}
