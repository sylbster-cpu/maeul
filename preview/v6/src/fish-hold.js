// 물고기를 들어 보이는 위치와 실제 몸 표면의 받침점. 낚시 규칙과 기록에는 관여하지 않는다.
import { FISH_ART, fishSections } from './fish-art.js';
export function fishHoldLayout(id,size){
 const p=FISH_ART[id]||FISH_ART.medaka,two=size>=25;
 const scale=Math.max(.48,Math.min(size/45,two?Math.min(.88,.40/(p.depth+p.dorsal)):.63));
 const center=[two?0:.23,.94,.35];
 const sections=fishSections(id);
 function support(z){
  const r=sections.reduce((a,b)=>Math.abs(a.z-z)<Math.abs(b.z-z)?a:b);
  return [r.rx*.72,-r.ry*Math.sqrt(1-.72*.72),r.z];
 }
 return {two,scale,center,left:two?support(-.25):null,right:support(two?.25:.015)};
}
export function fishGripTargets(T,art,fish,layout,weight=1){
 const point=p=>art.root.worldToLocal(fish.localToWorld(new T.Vector3(...p)));
 return {weight,left:layout.left?point(layout.left):null,right:point(layout.right)};
}

// 날아오는 물고기를 쫓지 않고 마지막 받침 자리로 팔을 먼저 뻗는다.
export function fishReceiveTargets(T,art,center,orientation,layout,weight=1){
 const point=p=>art.root.worldToLocal(new T.Vector3(...p).multiplyScalar(layout.scale).applyQuaternion(orientation).add(center));
 return {weight,left:layout.left?point(layout.left):null,right:point(layout.right)};
}
