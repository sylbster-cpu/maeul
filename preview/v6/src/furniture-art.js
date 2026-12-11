// 기존 가구 ID, 원래 모델의 경계 및 앉는 높이/올려놓는 높이를 보존하는 미술 교체.
// 여러 재질과 부품을 한 vertex-color 기하로 합쳐 가구 한 개는 여전히 한 번 그린다.
export const FURNITURE_ART_NAMES=Object.freeze(['chair_A','chair_stool','table_medium','table_small','table_low','bed_single_A','bed_double_A','couch_pillows','armchair_pillows','cabinet_medium','cabinet_small','lamp_standing','lamp_table','cactus_medium_A','cactus_small_A','rug_rectangle_A','rug_oval_A','book_set'].map(s=>'furniture/'+s));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// 운영판과 체험판의 같은 원본 models.json 및 tex_furniture.png에서
// 각 원본 삼각형 UV 중앙의 색을 면적 가중으로 조사했다(2026-12-11).
// 색은 원본에서 실제로 쓰인 견본이다. 부드러운 새 형상은 유지하되 가구별 색을 통일하지 않는다.
const wood=Object.freeze({wood:0x9d5c46,woodLight:0xad6b4f,edge:0x90503c});
const chair=Object.freeze({...wood,edge:0x8b4a37,seat:0x4f86c2,seatTop:0x68a8d4,back:0xa26149});
const bed=Object.freeze({wood:0x975642,woodLight:0x9e5d47,edge:0x8e4e3a,cream:0xf3f5f6,blanket:0x76bade,trim:0x65a3d1,fold:0x497ebe});
const sofa=Object.freeze({wood:0xf79644,edge:0xf58a3d,seat:0xfab454,back:0xf9ae51,accent:0xfcc15b,pillow:0xf9ad50});
const cabinet=Object.freeze({wood:0x9e5d47,woodLight:0xad6b4f,edge:0x8f4e3b,drawer:0xd19d6a,drawerTop:0xdbaf7f,handle:0xd6a775});
const shade=Object.freeze({cream:0xdbcfc2,trim:0xcdbba5,top:0xe0d7cd});
const colors=Object.freeze({
 chair_A:chair,chair_stool:chair,table_medium:wood,table_small:wood,
 table_low:Object.freeze({wood:0x9d5c46,woodLight:0xaa684d,edge:0x965541}),
 bed_single_A:bed,bed_double_A:bed,couch_pillows:sofa,armchair_pillows:sofa,
 cabinet_medium:cabinet,cabinet_small:cabinet,
 lamp_standing:Object.freeze({...shade,edge:0x596064,pole:0x8a959b,accent:0x7e888d}),
 lamp_table:Object.freeze({...shade,edge:0x4d83c1,pole:0x64a1d1,accent:0x6babd6}),
 cactus_medium_A:Object.freeze({pot:0xaf562e,rim:0xd97034,soil:0xa16048,green:0x56ac47,side:0x2d9a4e,tip:0x5bb869}),
 cactus_small_A:Object.freeze({pot:0xa64f2c,rim:0xce6a33,soil:0x985742,green:0x3da14b,side:0x2c9a4e,tip:0x6db643}),
 rug_rectangle_A:Object.freeze({edge:0xf89d47,trim:0xf8a44b,border:0xfab052,center:0xfbb856,thread:0xfab152}),
 rug_oval_A:Object.freeze({edge:0xf79945,trim:0xf8a149,border:0xfab454,center:0xfbbb58,thread:0xfab554}),
 book_set:Object.freeze({covers:Object.freeze([0x5891c8,0xaf562e,0xf9aa4e,0x619ecf]),pages:0xd0d7db,band:0xdae0e2,thin:0xbbc6cb}),
});
export function buildFurnitureGeometry(T,name,min,max){
 if(!FURNITURE_ART_NAMES.includes(name))return null;
 const id=name.split('/')[1],W=max[0]-min[0],H=max[1]-min[1],D=max[2]-min[2],X=(min[0]+max[0])/2,Z=(min[2]+max[2])/2,Y=min[1];
 const P=colors[id];
 const pos=[],normal=[],vertexColors=[],idx=[];
 // 원래 모델의 상자 내부에서 부품을 조립한다. 위쪽은 밝고 아래는 부드러운 접촉 음영을 넣는다.
 function merge(g,color,x,y,z,rz=0,ry=0){
   g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z);
   const p=g.attributes.position,n=g.attributes.normal,c=new T.Color(color),offset=pos.length/3;
   for(let i=0;i<p.count;i++){
     const a=p.getX(i),b=p.getY(i),d=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
     pos.push(a,b,d);normal.push(nx,ny,nz);
     const k=clamp(.91+.07*ny+.035*Math.sin(a*17+b*5+d*11)+.035*clamp((b-Y)/H,0,1),.78,1.035);vertexColors.push(Math.min(1,c.r*k),Math.min(1,c.g*k),Math.min(1,c.b*k));
   }
   if(g.index)for(const i of g.index.array)idx.push(i+offset);else for(let i=0;i<p.count;i++)idx.push(i+offset);
   g.dispose();
 }
 function box(x,y,z,w,h,d,color,r=.018,rz=0){
   const radius=Math.min(r,w*.24,h*.24,d*.24);
   const g=new T.BoxGeometry(w,h,d,radius>0?3:1,radius>0?3:1,radius>0?3:1);
   if(radius>0){
     const p=g.attributes.position,n=g.attributes.normal,hs=[w/2,h/2,d/2];
     // 삼등분 꼭짓점을 모서리 가까이로 옮겨 평평한 면과 부드러운 둥근 모서리를 얻는다.
     for(let i=0;i<p.count;i++){
       const v=[p.getX(i),p.getY(i),p.getZ(i)].map((a,j)=>Math.abs(a)<hs[j]*.8?Math.sign(a)*(hs[j]-radius):a);
       const b=v.map((a,j)=>clamp(a,-hs[j]+radius,hs[j]-radius)),q=new T.Vector3(v[0]-b[0],v[1]-b[1],v[2]-b[2]).normalize();
       p.setXYZ(i,b[0]+q.x*radius,b[1]+q.y*radius,b[2]+q.z*radius);n.setXYZ(i,q.x,q.y,q.z);
     }
   }
   merge(g,color,x,y,z,rz);
 }
 const rect=(x,y,z,w,h,d,c,r=0)=>box(x,y,z,w,h,d,c,r);
 function cyl(x,y,z,rt,rb,h,c,sx=1,sz=1){const g=new T.CylinderGeometry(rt,rb,h,12,1,false);g.scale(sx,1,sz);merge(g,c,x,y,z);}
 function ball(x,y,z,rx,ry,rz,c){const g=new T.SphereGeometry(1,12,8);g.scale(rx,ry,rz);merge(g,c,x,y,z);}
 function legs(yTop,w=W,d=D,z=Z){
   const t=Math.min(.12,w*.13,d*.13);
   for(const sx of [-1,1])for(const sz of [-1,1])rect(X+sx*(w/2-t*.85),Y+yTop/2,z+sz*(d/2-t*.85),t,yTop,t,P.edge);
 }
 if(id==='chair_A'||id==='chair_stool'){
   const back=id==='chair_A',seatZ=back?.005:Z,seatD=back?.73:D;
   legs(.40,W*.92,seatD*.94,seatZ);
   box(X,Y+.445,seatZ,W,.11,seatD,P.seat,.028);
   // 좌면의 최고 높이 0.50은 기존 seat.h와 동일하다.
   box(X,Y+.475,seatZ,W*.88,.05,seatD*.88,P.seatTop,.019);
   for(const s of [-1,1])rect(X+s*(W*.37),Y+.20,seatZ,.055,.055,seatD*.75,P.wood);
   if(back){
     for(const s of [-1,1])box(X+s*W*.36,Y+(.46+H)/2,min[2]+.065,.085,H-.46,.12,P.edge,.014);
     box(X,Y+H-.155,min[2]+.065,W*.94,.31,.13,P.woodLight,.045);
     box(X,Y+H-.155,min[2]+.142,W*.80,.22,.034,P.back,.01);
   }
 }else if(id.startsWith('table_')){
   const top=H,thick=Math.min(.13,H*.23);
   legs(top-thick,W*.94,D*.94);
   for(const s of [-1,1]){
     rect(X,Y+top-thick-.04,Z+s*D*.38,W*.80,.08,.072,P.wood);
     rect(X+s*W*.38,Y+top-thick-.04,Z,.072,.08,D*.76,P.wood);
   }
   box(X,Y+top-thick/2,Z,W,thick,D,P.woodLight,.045);
   // 나무 이음선은 옆면에만 놓아 실제 윗면의 높이를 올리지 않는다.
   for(const s of [-1,1])rect(X,Y+top-thick*.78,Z+s*(D/2-.008),W*.89,.018,.014,P.edge);
 }else if(id.startsWith('bed_')){
   legs(.16,W*.93,D*.94);
   box(X,Y+.23,Z,W,.18,D*.98,P.wood,.045);
   box(X,Y+.445,Z,W*.92,.25,D*.89,P.cream,.065);
   box(X,Y+.62,Z+D*.16,W*.92,.10,D*.56,P.blanket,.04);
   box(X,Y+.659,Z+D*.075,W*.89,.022,D*.065,P.trim,.008);
   box(X,Y+.63,Z+D*.38,W*.89,.075,D*.10,P.fold,.022);
   const n=id==='bed_double_A'?2:1;
   for(let j=0;j<n;j++)box(X+(j-(n-1)/2)*W*.44,Y+.645,Z-D*.31,W*(n===2?.40:.70),.15,D*.21,P.cream,.06);
   box(X,Y+.53,min[2]+.095,W,.94,.19,P.wood,.055);
   box(X,Y+.80,min[2]+.20,W*.79,.24,.045,P.woodLight,.018);
   box(X,Y+.26,max[2]-.075,W,.40,.15,P.wood,.035);
 }else if(id==='couch_pillows'||id==='armchair_pillows'){
   const n=id==='couch_pillows'?3:1,arm=Math.min(.27,W*.17),usable=W-2*arm;
   legs(.15,W*.93,D*.94);
   box(X,Y+.26,Z,W,.22,D,P.wood,.045);
   // 좌면은 정확히 0.50. 팔걸이·쿠션은 앉는 자리보다 바깥/뒤쪽에 둔다.
   for(let j=0;j<n;j++)box(X+(j-(n-1)/2)*usable/n,Y+.41,Z+D*.13,usable/n-.025,.18,D*.71,P.seat,.055);
   box(X,Y+.77,min[2]+D*.145,W,.77,D*.29,P.back,.07);
   for(let j=0;j<n;j++)box(X+(j-(n-1)/2)*usable/n,Y+.91,min[2]+D*.27,usable/n-.045,H-.91+.09,D*.17,P.seat,.06);
   for(const s of [-1,1]){
     box(X+s*(W/2-arm/2),Y+.55,Z+D*.035,arm,.49,D*.91,P.back,.045);
     box(X+s*(W/2-arm/2),Y+.805,Z+D*.035,arm*.91,.095,D*.78,P.seat,.03);
   }
   box(X-(n===1?1:0.5)*usable*.27,Y+.70,min[2]+D*.34,Math.min(.34,usable*.32),.32,.16,P.accent,.038);
   if(n===3)box(X+usable*.36,Y+.68,min[2]+D*.33,.29,.26,.16,P.pillow,.04);
 }else if(id.startsWith('cabinet_')){
   legs(.12,W*.92,D*.92);
   box(X,Y+.54,Z,W*.95,.88,D*.94,P.wood,.025);
   box(X,Y+H-.065,Z,W,.13,D,P.woodLight,.03);
   const n=id==='cabinet_medium'?2:1,depth=.055,front=max[2]-.055;
   for(let j=0;j<n;j++)for(let row=0;row<3;row++){
     const x=X+(j-(n-1)/2)*W*.91/n,y=Y+.245+row*.235;
     box(x,y,front,W*.88/n,.205,depth,row===2?P.drawerTop:P.drawer,.015);
     box(x,y,front+depth*.5+.009,.11,.036,.018,P.handle,.007);
   }
 }else if(id.startsWith('lamp_')){
   const r=Math.min(W,D)/2,shadeH=H*(id==='lamp_table'?.39:.25),bottom=Y+H-shadeH;
   cyl(X,Y+.055,Z,r*.68,r*.76,.11,P.edge);
   cyl(X,Y+.125,Z,r*.59,r*.61,.035,P.accent);
   cyl(X,(bottom+Y+.11)/2,Z,r*.075,r*.09,bottom-Y-.11,P.pole);
   cyl(X,bottom+.025,Z,r*.42,r*.40,.05,P.trim);
   cyl(X,bottom+shadeH/2,Z,r*.57,r,shadeH,P.cream);
   cyl(X,bottom+.018,Z,r*.97,r,.036,P.trim);
   cyl(X,Y+H-.02,Z,r*.57,r*.60,.04,P.top);
 }else if(id.startsWith('cactus_')){
   const r=Math.min(W,D)/2,pot=H*.43;
   cyl(X,Y+pot/2,Z,r*.90,r*.65,pot,P.pot);
   cyl(X,Y+pot-.045,Z,r,r*.95,.09,P.rim);
   cyl(X,Y+pot+.004,Z,r*.78,r*.78,.018,P.soil);
   const h=H-pot;
   ball(X,Y+pot+h*.49,Z,r*.37,h*.49,r*.36,P.green);
   ball(X-r*.34,Y+pot+h*.36,Z+r*.10,r*.24,h*.27,r*.23,P.side);
   ball(X+r*.32,Y+pot+h*.46,Z-r*.09,r*.23,h*.32,r*.22,P.green);
   ball(X,Y+H-.042,Z,.047,.042,.047,P.tip);
 }else if(id.startsWith('rug_')){
   const oval=id==='rug_oval_A';
   const layer=(w,d,top,thick,c)=>oval?cyl(X,Y+top-thick/2,Z,1,1,thick,c,w/2,d/2):box(X,Y+top-thick/2,Z,w,thick,d,c,.013);
   layer(W,D,.056,.056,P.edge);
   layer(W*.982,D*.974,.071,.016,P.trim);
   layer(W*.92,D*.88,.084,.015,P.border);
   layer(W*.83,D*.73,H,.018,P.center);
   // 중앙의 가는 직조 무늬는 윗면을 넘지 않는 작은 면으로 만든다.
   for(const s of [-1,1])rect(X+s*W*.25,Y+H-.003,Z,.024,.005,D*.49,P.thread);
 }else if(id==='book_set'){
   const n=4,covers=P.covers;
   for(let i=0;i<n;i++){const w=W/n*.93,h=H*(i===1?1:.78+.05*i),x=min[0]+W*(i+.5)/n,d=D*(.88+.025*i),z=Z;
     box(x,Y+h/2,z,w,h,d,covers[i],.009);
     rect(x,Y+h-.023,z,w*.78,.032,d*.83,P.pages);
     rect(x,Y+h*.73,max[2]-.027,w*.83,.024,.008,P.band);
     rect(x,Y+h*.17,max[2]-.027,w*.83,.014,.008,P.thin);
   }
 }
 if(!pos.length)return null;
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(vertexColors,3));g.setIndex(idx);g.computeBoundingBox();g.computeBoundingSphere();
 // 잘못 그린 대체 모델은 운영 원본을 대신하지 않는다. 앉기/배치 충돌 경계를 늘리지 않는다.
 for(let j=0;j<3;j++)if(g.boundingBox.min.getComponent(j)<min[j]-.001||g.boundingBox.max.getComponent(j)>max[j]+.001){g.dispose();throw Error('가구 외형이 기존 범위를 벗어남: '+name);}
 return g;
}
