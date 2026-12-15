// 화면에서 얼굴 원과 물고기 등줄기의 최소 거리를 계산한다. three.js에 의존하지 않는다.
export function segmentDistance(head,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((head.x-a.x)*dx+(head.y-a.y)*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(a.x+t*dx-head.x,a.y+t*dy-head.y);
}
// 이동 방향에 따른 최소 가로 밀어내기. 위험할 때만 작동하며 손에 닿은 뒤에는 적용하지 않는다.
export function faceClearanceShift(head,a,b,radius,side){
 if(!(radius>0)||segmentDistance(head,a,b)>=radius)return 0;
 const sign=side<0?-1:1;
 let hi=radius+Math.max(Math.abs(a.x-head.x),Math.abs(b.x-head.x))+1,lo=0;
 // 선분이 얼굴 원 밖으로 완전히 빠져나가는 지점을 찾는다.
 for(let i=0;i<18;i++){const m=(lo+hi)/2;
   const d=segmentDistance(head,{x:a.x+sign*m,y:a.y},{x:b.x+sign*m,y:b.y});
   if(d>=radius)hi=m;else lo=m;
 }
 return sign*(hi+.015*radius);
}
// 마지막 구간에는 더 이상 위로 솟지 않고 가슴 높이에서 손 쪽으로 미끄러져 온다.
export function catchArc(k,height){return k>=.76?0:Math.sin(Math.PI*k/.76)*height*.78;}
export function catchSide(k){return Math.sin(Math.PI*Math.pow(k,1.7));}
