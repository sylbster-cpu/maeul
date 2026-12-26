// 지형의 그림만 담당한다. 물의 위치, 이동 가능 범위, 낚시 판정과 저장에는 관여하지 않는다.
// T를 주입해 실제 게임과 자동 시험에서 같은 Three.js 기하를 사용한다.
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function geometry(T,pos,idx,colors=null,uv=null){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,colors.length/(pos.length/3)));
  if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// 물가의 외곽은 기존 타원과 정확히 일치한다. 색만 안쪽부터 얕은 물까지 연속으로 변한다.
export function pondWaterGeometry(T,pond){
 const count=64,pos=[pond.x,0,pond.z],idx=[],uv=[pond.x/6,pond.z/6],deep=new T.Color(0x398b99),col=deep.toArray();
 const rows=[[.24,0x408e9c],[.52,0x4b9ca4],[.73,0x62afaf],[.88,0x80c7bc],[.96,0xa1d5c3],[1,0xb2dcc6]];
 for(let r=0;r<rows.length;r++){
   const [radius,hex]=rows[r];
   for(let j=0;j<count;j++){
     const a=TAU*j/count,x=pond.x+Math.cos(a)*pond.rx*radius,z=pond.z+Math.sin(a)*pond.rz*radius;
     pos.push(x,0,z);uv.push(x/6,z/6);
     const c=new T.Color(hex).multiplyScalar(1+.035*Math.sin(a*5+radius*8)+.025*Math.cos(a*9-radius*12));col.push(c.r,c.g,c.b);
     if(r===0){idx.push(0,1+(j+1)%count,1+j);}
     else{const i=1+(r-1)*count+j,n=1+(r-1)*count+(j+1)%count;idx.push(i,n,i+count,n,n+count,i+count);}
   }
 }
 return geometry(T,pos,idx,col,uv);
}
// 흙 둔덕: 가장 바깥에서 투명해져 풀밭과 자연스럽게 이어진다. 높이는 걷기 판정에 영향 없는 평면이다.
export function pondBankGeometry(T,pond){
 const n=64,pos=[],idx=[],col=[],uv=[];
 // 물에 닿는 자리는 젖어 짙고(2026-12-23), 바깥으로 갈수록 마른 모래가 되어 잔디로 사라진다
 const rows=[[-.12,0x9c8d66,1],[.07,0xa3916a,1],[.26,0xcbb587,1],[.48,0xd0ba8f,.8],[.72,0xc8b38b,0]];
 rows.forEach(([d,hex,alpha],r)=>{for(let j=0;j<n;j++){
   const a=TAU*j/n,rough=r===0?0:(.05*Math.sin(a*7)+.06*Math.cos(a*11))*(r/4);
   const x=pond.x+Math.cos(a)*(pond.rx+d+rough),z=pond.z+Math.sin(a)*(pond.rz+d+rough);
   pos.push(x,0,z);uv.push(x/6,z/6);const c=new T.Color(hex).multiplyScalar(1+.055*Math.sin(a*4+.7));col.push(c.r,c.g,c.b,alpha);
   if(r){const i=(r-1)*n+j,k=(r-1)*n+(j+1)%n;idx.push(i,k,i+n,k,k+n,i+n);}
 }});
 return geometry(T,pos,idx,col,uv);
}
// 마당의 잔디: 모서리가 둥글고 가장자리가 들쭉날쭉하게 옅어져 둘레의 풀밭과 이어진다(2026-12-26. 전에는 칼로 자른 네모였다).
// w, d: 옅어지기 시작하는 네모의 크기. 바닥에 놓을 때 x축으로 눕힌다(PlaneGeometry 와 같은 방향과 무늬 좌표)
export function lawnGeometry(T,w,d,{round=3,fade=1.1}={}){
 const pos=[0,0,0],uv=[.5,.5],col=[1,1,1,1],idx=[],arc=8,per=arc+7,n=per*4; // 한 모서리에 여덟 점, 그다음 곧은 변에 일곱 점
 const edge=(j,grow)=>{
   const q=Math.floor(j/per),i=j%per,a=TAU/4*(q+Math.min(1,i/(arc-1))),sx=q===0||q===3?1:-1,sy=q<2?1:-1,r=round+grow;
   if(i>=arc){ // 곧은 변: 이 모서리의 끝에서 다음 모서리의 처음까지
     const t=1-2*(i-arc+1)/(per-arc+1);
     return q%2?[sx*(w/2+grow),sy*(d/2-round)*t]:[sx*(w/2-round)*t,sy*(d/2+grow)];
   }
   return [sx*(w/2-round)+Math.cos(a)*r,sy*(d/2-round)+Math.sin(a)*r];
 };
 for(const [ring,alpha] of [[0,1],[1,0]])for(let j=0;j<n;j++){
   const rough=.22*Math.sin(j*2.4)+.16*Math.cos(j*5.1),[x,y]=edge(j,ring?fade+rough:rough*.7);
   pos.push(x,y,0);uv.push(x/w+.5,y/d+.5);col.push(1,1,1,alpha);
   const i=1+ring*n+j,k=1+ring*n+(j+1)%n;if(ring)idx.push(i-n,i,k-n,k-n,i,k);else idx.push(0,i,k);
 }
 return geometry(T,pos,idx,col,uv);
}
// 흙길과 숲 바닥의 띠. 가운데는 또렷하고 양옆과 두 끝이 옅어진다(2026-12-26. 전에는 칼로 자른 띠였다).
// line: [{x,z,tx,tz}] 가운데 선의 점과 나아가는 방향(길이 1). 위를 보게 감는다. 비치는 재질에 vertexColors 와 depthWrite:false 로 쓴다
export function softRibbon(T,line,half,{fade=.3,wild=.12,ends=.9}={}){
 const pos=[],col=[],idx=[],first=line[0],last=line.at(-1),rows=line.map((p,i)=>({...p,k:1,a:1,i}));
 // 두 끝: 조금 더 나아가며 좁아지고 사라진다
 const cap=(p,way,i)=>[[.45,.86,.62],[1,.5,0]].map(([d,k,a],n)=>({...p,x:p.x+p.tx*way*ends*d,z:p.z+p.tz*way*ends*d,k,a,i:i+way*(n+1)}));
 const all=[...cap(first,-1,0).reverse(),...rows,...cap(last,1,rows.length-1)];
 all.forEach(({x,z,tx,tz,k,a,i},row)=>{
   for(const [side,out] of [[1,1],[1,0],[-1,0],[-1,1]]){
     const rough=wild*(Math.sin(i*1.7+side*2)+.7*Math.cos(i*4.1+side)),w=side*k*(half+(out?fade+rough:rough*.5));
     pos.push(x-tz*w,0,z+tx*w);col.push(1,1,1,out?0:a);
   }
   if(row)for(let c=0;c<3;c++){const q=(row-1)*4+c;idx.push(q,q+4,q+1,q+1,q+4,q+5);}
 });
 // 넓은 띠는 굽은 안쪽에서 접힌다. 접힌 면도 위를 보게 법선을 못박는다(그대로 셈하면 짙은 줄이 생긴다)
 const g=geometry(T,pos,idx,col);g.attributes.normal.array.forEach((_,i,n)=>{n[i]=i%3===1?1:0;});return g;
}
// 둘레 점([x,y], 반시계 방향)을 따라 가장자리가 옅어지는 땅(2026-12-26). 둘레 안쪽은 또렷하고 바깥으로 fade 만큼 나가며 사라진다.
// 무늬 좌표는 점의 자리 그대로다(ShapeGeometry 와 같다)
export function softPatch(T,line,{fade=.9,wild=.25}={}){
 const n=line.length,pos=[],uv=[],col=[],idx=[],put=(x,y,a)=>{pos.push(x,y,0);uv.push(x,y);col.push(1,1,1,a);};
 for(const out of [0,1])line.forEach(([x,y],i)=>{
   const [ax,ay]=line[(i+n-1)%n],[bx,by]=line[(i+1)%n],l=Math.hypot(bx-ax,by-ay)||1,w=out*(fade+wild*(Math.sin(i*1.7)+.7*Math.cos(i*4.1)));
   put(x+(by-ay)/l*w,y-(bx-ax)/l*w,out?0:1);
 });
 for(const f of T.ShapeUtils.triangulateShape(line.map(([x,y])=>new T.Vector2(x,y)),[]))idx.push(...f);
 for(let i=0;i<n;i++){const k=(i+1)%n;idx.push(i,n+i,k,k,n+i,n+k);}
 return geometry(T,pos,idx,col,uv);
}
// 네모(가운데 x, z 와 크기 w, d)를 긴 쪽으로 지나는 곧은 흙길
export function straightPath(T,x,z,w,d,soft){
 const along=w>=d,len=along?w:d,n=Math.max(2,Math.ceil(len/.9));
 return softRibbon(T,Array.from({length:n+1},(_,i)=>{const k=len*(i/n-.5);return along?{x:x+k,z,tx:1,tz:0}:{x,z:z+k,tx:0,tz:1};}),Math.min(w,d)/2,soft);
}
// 강돌과 바위는 같은 낮은 기하를 쓰되 표면의 둥근 윤곽과 아래쪽 음영을 만든다.
export function roundedRockGeometry(T,radius=1){
 const g=new T.IcosahedronGeometry(radius,1),p=g.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){
   const x=p.getX(i)/radius,y=p.getY(i)/radius,z=p.getZ(i)/radius;
   const s=1+.065*Math.sin(x*5+z*4)+.035*Math.cos(y*7-z*5);
   p.setXYZ(i,x*radius*s,y*radius*s,z*radius*s);
   const k=clamp(.84+.13*y+.05*Math.sin(x*8+z*6),.64,1);
   colors.push(k,k*.994,k*.975);
 }
 // IcosahedronGeometry(detail=1)는 구면 법선을 이미 갖는다. 변형량이 작아 그 법선을 보존한다.
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));p.needsUpdate=true;g.computeBoundingSphere();return g;
}
// 줄기와 뿌리의 이행을 한 메시로 만든다. 최대 반경은 충돌 반경 안에서 유지한다.
export function treeTrunkGeometry(T,bottom=.36,top=.22,height=1.6){
 const sides=10,rows=[[0,1],[.09,.92],[.25,.73],[.52,.70],[.78,.62],[1,top/bottom]],pos=[],col=[],uv=[],idx=[];
 for(let r=0;r<rows.length;r++)for(let j=0;j<=sides;j++){
   const [h,s]=rows[r],a=TAU*j/sides,flute=1+.10*Math.cos(a*5)*(1-h);
   const cx=Math.sin(h*2.7)*.035,cz=Math.sin(h*3.1)*.02;
   pos.push(cx+bottom*s*flute*Math.cos(a),h*height-height/2,cz+bottom*s*flute*Math.sin(a));
   const k=.86+.12*Math.cos(a*3+.8)+.035*Math.sin(a*5+h*5);col.push(k,k,k);
   uv.push(j/sides,h);
   if(r&&j){const a0=(r-1)*(sides+1)+j-1,b=a0+1,c=a0+sides+1,d=c+1;idx.push(a0,c,b,b,c,d);}
 }
 // 위/아래 단면. 위로 열린 줄기가 가까이 보이지 않도록 막는다.
 const lower=pos.length/3;pos.push(0,-height/2,0);col.push(.75,.75,.75);uv.push(.5,0);
 const upper=pos.length/3;pos.push(Math.sin(2.7)*.035,height/2,Math.sin(3.1)*.02);col.push(.9,.9,.9);uv.push(.5,1);
 for(let j=0;j<sides;j++){const a=(rows.length-1)*(sides+1)+j;idx.push(lower,j,j+1,upper,a+1,a);}
 // 바깥 방향의 법선을 유지한다.
 const g=geometry(T,pos,idx,col,uv);const p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<n.count;i++){if(i===lower||i===upper)continue;const x=p.getX(i),z=p.getZ(i);if(n.getX(i)*x+n.getZ(i)*z<0)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));}
 return g;
}
// 키 낮은 풀과 길게 휘는 갈대. 다섯 잎을 한 메시로 묶어 가까이 보이는 해안만 장식한다.
export function reedClumpGeometry(T){
 const pos=[],idx=[],colors=[];
 for(let blade=0;blade<5;blade++){
  const a=blade*2.399,dx=Math.cos(a),dz=Math.sin(a),h=.60+.15*(blade%3),bend=.18+.07*(blade%2),start=pos.length/3;
  for(let j=0;j<=4;j++){
   const t=j/4,w=.046*Math.sin(Math.PI*(.14+.86*t)),r=.065+t*t*bend;
   for(const sign of [-1,1]){pos.push(dx*r-dz*w*sign,h*t,dz*r+dx*w*sign);const c=new T.Color(0x65974c).lerp(new T.Color(0xb1c67a),t*.72);colors.push(c.r,c.g,c.b);}
   if(j){const b=start+(j-1)*2;idx.push(b,b+1,b+2,b+1,b+3,b+2);}
  }
 }
 return geometry(T,pos,idx,colors);
}
// 장식은 터치 대상이 아니다. 최대 12칸의 작은 묶음으로 묶어 먼 곳을 그리지 않는다.
export function natureBatches(T,parent,geo,items,material,{chunk=12,cast=false,receive=true}={}){
 const groups=new Map(),meshes=[],o=new T.Object3D(),c=new T.Color();
 for(const p of items){const key=Math.floor(p.x/chunk)+':'+Math.floor(p.z/chunk);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
 for(const list of groups.values()){
  const m=new T.InstancedMesh(geo,material,list.length);
  list.forEach((p,i)=>{o.position.set(p.x,p.y??0,p.z);o.rotation.set(0,p.a??0,0);o.scale.set(p.sx??p.s??1,p.sy??p.s??1,p.sz??p.s??1);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,c.setHex(p.color??0xffffff));});
  m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
  m.castShadow=cast;m.receiveShadow=receive;m.computeBoundingSphere();m.raycast=()=>{};m.name='NatureDecoration';parent.add(m);meshes.push(m);
 }
 return meshes;
}
// 그림자를 드리우지 않는 장식만 가시 인스턴스 한 묶음으로 합친다.
export function compactVisibleDecoration(T,group,padding=0){
 const chunks=group.children.filter(o=>o.isInstancedMesh);
 if(!chunks.length||chunks.some(m=>m.castShadow||m.geometry!==chunks[0].geometry||m.material!==chunks[0].material))return group;
 const geo=chunks[0].geometry,material=chunks[0].material;
 if(!geo.boundingSphere)geo.computeBoundingSphere();
 const count=chunks.reduce((n,m)=>n+m.count,0),data=[];
 const matrix=new T.Matrix4(),color=new T.Color(),world=new T.Sphere();
 let offset=0;
 const matrices=new Float32Array(count*16),colors=new Float32Array(count*3);
 for(const m of chunks){
  const entries=[];m.updateMatrix();
  const bound=m.boundingSphere.clone().applyMatrix4(m.matrix);
  for(let i=0;i<m.count;i++){
   m.getMatrixAt(i,matrix);matrix.premultiply(m.matrix);matrix.toArray(matrices,offset*16);
   if(m.instanceColor)m.getColorAt(i,color);else color.setRGB(1,1,1);
   color.toArray(colors,offset*3);
   const sphere=geo.boundingSphere.clone().applyMatrix4(matrix);sphere.radius+=padding;
   entries.push({index:offset++,sphere});
  }
  data.push({bound,entries});
 }
 const merged=new T.InstancedMesh(geo,material,count);
 merged.name='VisibleDecoration';merged.castShadow=false;merged.receiveShadow=chunks[0].receiveShadow;
 merged.frustumCulled=false;merged.raycast=()=>{};
 merged.instanceMatrix.setUsage(T.DynamicDrawUsage);
 merged.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
 for(const m of chunks){group.remove(m);m.dispose();}
 // 처음에는 모두 보이게 둔다. 화면 범위를 알려 주지 않는 장면(음악 화면, 쉼터)에서도 장식이 사라지지 않는다(2026-12-13 Claude)
 merged.instanceMatrix.array.set(matrices);merged.instanceColor.array.set(colors);
 group.add(merged);merged.count=count;merged.visible=count>0;
 let previous=null,lastPlanes=null,lastWorld=null;
 const planes=new Float64Array(24);
 group.userData.updateVisibleDecoration=frustum=>{
  for(let i=0;i<6;i++){const p=frustum.planes[i];planes.set([p.normal.x,p.normal.y,p.normal.z,p.constant],i*4);}
  const mw=group.matrixWorld.elements;
  if(lastPlanes&&planes.every((v,i)=>v===lastPlanes[i])&&mw.every((v,i)=>v===lastWorld[i]))return;
  lastPlanes=planes.slice();lastWorld=mw.slice();
  const selected=[];
  for(const c of data){
   if(!frustum.intersectsSphere(world.copy(c.bound).applyMatrix4(group.matrixWorld)))continue;
   for(const e of c.entries)if(frustum.intersectsSphere(world.copy(e.sphere).applyMatrix4(group.matrixWorld)))selected.push(e.index);
  }
  if(previous&&selected.length===previous.length&&selected.every((v,i)=>v===previous[i]))return;
  selected.forEach((j,i)=>{
   merged.instanceMatrix.array.set(matrices.subarray(j*16,j*16+16),i*16);
   merged.instanceColor.array.set(colors.subarray(j*3,j*3+3),i*3);
  });
  merged.count=selected.length;merged.visible=merged.count>0;
  merged.instanceMatrix.needsUpdate=true;merged.instanceColor.needsUpdate=true;previous=selected;
 };
 return group;
}
// 고정 상자 부품만 묶는다. 기존 광선 판정은 원본으로 유지하고 움직이는 문은 제외한다.
export function instanceStaticBoxes(T,root,geometry,skip){
 const sets=new Map();
 function visit(o,parent){
  if(o===skip||!o.visible)return;
  if(o.matrixAutoUpdate)o.updateMatrix();
  const matrix=new T.Matrix4().multiplyMatrices(parent,o.matrix);
  if(o.isMesh&&!o.isInstancedMesh&&!o.children.length&&o.geometry===geometry&&!Array.isArray(o.material)&&!o.material.transparent&&!o.material.userData.temp&&!geometry.userData.temp&&matrix.determinant()>0){
   const key=[o.material.uuid,o.castShadow,o.receiveShadow,o.layers.mask,o.renderOrder].join(':');
   if(!sets.has(key))sets.set(key,[]);
   sets.get(key).push({o,matrix});
  }
  for(const child of o.children)visit(child,matrix);
 }
 for(const child of root.children)visit(child,new T.Matrix4());
 for(const list of sets.values()){
  if(list.length<2)continue;
  const first=list[0].o,mesh=new T.InstancedMesh(geometry,first.material,list.length);
  list.forEach(({o,matrix},i)=>{mesh.setMatrixAt(i,matrix);o.visible=false;});
  mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
  mesh.layers.mask=first.layers.mask;mesh.renderOrder=first.renderOrder;
  mesh.raycast=()=>{};mesh.userData.artDispose=true;mesh.name='StaticHouseBoxes';mesh.computeBoundingSphere();root.add(mesh);
 }
}
export function seeded(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
