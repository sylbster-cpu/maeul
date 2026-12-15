// 따뜻한 빛 번짐: 원형의 가장자리 알파를 낮추어 갑작스러운 테두리를 없앤다.
// 실제 광원은 늘리지 않으며, 가구 선택·이동·그림자 계산에도 참여하지 않는다.
export function glowGeometry(T,radius){
 const n=24,pos=[0,0,0],color=[1,1,1,1],idx=[];
 const rows=[[.28,.84],[.58,.35],[.83,.09],[1,0]];
 for(let r=0;r<rows.length;r++)for(let j=0;j<n;j++){
   const [d,a]=rows[r],t=j*Math.PI*2/n;pos.push(Math.cos(t)*d*radius,0,Math.sin(t)*d*radius);color.push(1,1,1,a);
   if(!r)idx.push(0,1+(j+1)%n,1+j);
   else{const i=1+(r-1)*n+j,k=1+(r-1)*n+(j+1)%n;idx.push(i,k,i+n,k,k+n,i+n);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(color,4));g.setIndex(idx);g.computeBoundingSphere();return g;
}
export function glowPool(T,radius,color,opacity){
 const m=new T.Mesh(glowGeometry(T,radius),new T.MeshBasicMaterial({color,vertexColors:true,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}));
 m.position.y=.022;m.renderOrder=1;m.raycast=()=>{};m.castShadow=false;m.receiveShadow=false;return m;
}
export function lampPoolOpacity(glow){return .075+.13*Math.max(0,Math.min(1,Number.isFinite(glow)?glow:0));}
