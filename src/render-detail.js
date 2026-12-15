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
// 중간 상세도인 나무는 화면 경계 밖의 좁은 여유 영역에서도 그대로 둔다.
// 새로 화면에 들어오는 나무의 기준은 기존과 같다. 충분히 멀어지면 낮은 단계로 돌아간다.
// 카메라 회전·작은 흔들림으로 그림자까지 반복해서 새로 그리는 일을 줄인다.
export function visibleTreeRadius(frustum,camera,sphere,height,previous){
  if(!frustum.intersectsSphere(sphere)){
    if(previous!=='medium')return 0;
    const margin=sphere.radius*0.25;
    for(const plane of frustum.planes)
      if(plane.distanceToPoint(sphere.center)<-sphere.radius-margin)return 0;
  }
  return projectedRadius(camera,sphere,height);
}
