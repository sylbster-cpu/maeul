// 화면 미술에만 쓰는 거리별 상세도와 그림자 예산. 이동·충돌·저장과 무관하다.
export function lowDetail(distance,wasLow,quality='standard'){
  const near=quality==='light'?8:16,far=near+3;
  return wasLow?distance>near:distance>far;
}
export function shadowSize(quality){return quality==='light'?1024:2048;}
export function triangles(geo){return (geo.index?geo.index.count:geo.attributes.position.count)/3;}
