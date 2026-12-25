// 마을 공통 미술 자료. 화면만 바꾸고 지도·충돌·저장·온라인 규칙과 분리한다.
// 작은 반복 무늬와 묶어 그리는 장식으로 휴대폰의 그리기 부담을 줄인다.
import * as THREE from './three.js';
import { natureBatches, compactVisibleDecoration } from './nature-art.js';
const SIZE=256;
const UNIT={grass:8,roof:2.4,stone:3,sand:6,water:6,wood:2,fabric:1.4};
const bases=new Map(),maps=new Map(),canopies=new Map(),blossoms=new Map(),roofs=new WeakMap();
function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function rounded(g,x,y,w,h,r){
  r=Math.min(r,w/2,h/2);g.beginPath();g.moveTo(x+r,y);g.lineTo(x+w-r,y);
  g.quadraticCurveTo(x+w,y,x+w,y+r);g.lineTo(x+w,y+h-r);g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);g.lineTo(x+r,y+h);
  g.quadraticCurveTo(x,y+h,x,y+h-r);g.lineTo(x,y+r);g.quadraticCurveTo(x,y,x+r,y);g.closePath();
}
function softNoise(g,r,kind){
  const grid=n=>({n,v:Array.from({length:n*n},r)}),a=grid(5),b=grid(13),ease=t=>t*t*(3-2*t);
  const sample=({n,v},u,w)=>{
    const x=u*n,y=w*n,i=Math.floor(x),j=Math.floor(y),s=ease(x-i),t=ease(y-j),at=(p,q)=>v[((q+n)%n)*n+(p+n)%n];
    return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t;
  };
  const img=g.createImageData(SIZE,SIZE);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const n=.72*sample(a,x/SIZE,y/SIZE)+.28*sample(b,x/SIZE,y/SIZE);
    const k=Math.round((kind==='grass'?205:226)+n*(kind==='grass'?48:26)+r()*3),i=(y*SIZE+x)*4;
    img.data[i]=img.data[i+1]=img.data[i+2]=k;img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
}
function baseCanvas(kind){
  const c=document.createElement('canvas');c.width=c.height=SIZE;
  const g=c.getContext('2d'),r=rng(20261209+Object.keys(UNIT).indexOf(kind)*91);
  g.fillStyle='#f4f4f4';g.fillRect(0,0,SIZE,SIZE);
  if(kind==='grass'||kind==='sand'){
    softNoise(g,r,kind);
    for(let i=0;i<(kind==='grass'?1250:850);i++){
      const x=r()*SIZE,y=r()*SIZE;g.strokeStyle=r()<.48?'rgba(255,255,255,.22)':'rgba(64,64,64,.11)';g.lineWidth=.8;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+(r()-.5)*3,y-(kind==='grass'?1+r()*4:1+r()*1.1));g.stroke();
    }
    if(kind==='grass')for(let i=0;i<65;i++){
      const x=r()*SIZE,y=r()*SIZE;g.fillStyle='rgba(255,255,255,.18)';
      for(let j=0;j<3;j++){const a=j*Math.PI*2/3;g.beginPath();g.ellipse(x+Math.cos(a)*2.4,y+Math.sin(a)*2.4,2.5,1.7,a,0,Math.PI*2);g.fill();}
    }
  }else if(kind==='roof'||kind==='stone'){
    g.fillStyle=kind==='roof'?'#a2a2a2':'#c2c2c2';g.fillRect(0,0,SIZE,SIZE);
    const step=SIZE/4;
    for(let j=0;j<4;j++)for(let i=-1;i<=4;i++){
      const x=(i+(j%2)*.5)*step,y=j*step,top=Math.round(238+r()*17),bottom=Math.round((kind==='roof'?184:216)+r()*18);
      const grad=g.createLinearGradient(x,y,x,y+step);grad.addColorStop(0,'rgb('+top+','+top+','+top+')');grad.addColorStop(.75,'rgb('+bottom+','+bottom+','+bottom+')');grad.addColorStop(1,kind==='roof'?'#c0c0c0':'#d5d5d5');
      rounded(g,x+1.8,y+1.8,step-3.6,step-3.6,kind==='roof'?6:3);g.fillStyle=grad;g.fill();
      g.strokeStyle='rgba(255,255,255,.27)';g.lineWidth=1.2;g.beginPath();g.moveTo(x+5,y+5);g.lineTo(x+step-7,y+5);g.stroke();
    }
  }else if(kind==='water'){
    g.fillStyle='#eeeeee';g.fillRect(0,0,SIZE,SIZE);
    for(let i=0;i<46;i++){
      const x=r()*SIZE,y=r()*SIZE,w=9+r()*30,h=1.5+r()*3;g.strokeStyle=i%3?'rgba(255,255,255,.38)':'rgba(100,100,100,.10)';g.lineWidth=.9+r()*.8;
      for(const dx of [-SIZE,0,SIZE]){g.beginPath();g.moveTo(x+dx-w/2,y);g.quadraticCurveTo(x+dx,y+h,x+dx+w/2,y);g.stroke();}
    }
  }else if(kind==='wood'){
    softNoise(g,r,'sand');
    for(let i=0;i<95;i++){const y=r()*SIZE;g.strokeStyle='rgba(60,60,60,.10)';g.lineWidth=.8;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(75,y+3,180,y-3,SIZE,y);g.stroke();}
  }else{
    for(let i=0;i<SIZE;i+=5){g.fillStyle='rgba(80,80,80,.08)';g.fillRect(i,0,1,SIZE);g.fillRect(0,i,SIZE,1);}
  }
  return c;
}
// 무채색 무늬를 재질의 색 위에 곱하므로 테마와 사용자가 고른 지붕 색은 보존된다.
export function surfaceMap(kind,w=UNIT[kind],d=UNIT[kind]){
  if(!UNIT[kind])throw new Error('알 수 없는 미술 무늬: '+kind);
  const key=kind+':'+w+':'+d;if(maps.has(key))return maps.get(key);
  if(!bases.has(kind))bases.set(kind,baseCanvas(kind));
  const tex=new THREE.CanvasTexture(bases.get(kind));tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(w/UNIT[kind],d/UNIT[kind]);
  maps.set(key,tex);return tex;
}
export function worldUV(geo,unit=6){
  const p=geo.attributes.position,uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/unit;uv[i*2+1]=p.getZ(i)/unit;}
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));return geo;
}
export function roofFaces(base,w,d){
  let cache=roofs.get(base);if(!cache){cache=new Map();roofs.set(base,cache);}
  const key=w+':'+d;if(!cache.has(key)){const m=base.clone();m.map=surfaceMap('roof',w,d);m.roughness=.82;m.needsUpdate=true;cache.set(key,m);}
  return [base,base,cache.get(key),base,base,base];
}
// 지붕 한 쪽의 기하: 재질이 같은 이웃한 면을 한 번에 그리게 묶는다. 상자 그대로면 여섯 면이 그리기 명령 여섯이다
export function roofSlab(geo){
  const g=geo.clone(),[a,,top,c]=geo.groups;g.clearGroups();g.userData={}; // clone 은 userData 를 함께 쓴다. 그대로 두면 여기에 단 표시가 본래 기하에도 붙는다
  g.addGroup(0,top.start,a.materialIndex);g.addGroup(top.start,top.count,top.materialIndex);g.addGroup(c.start,g.index.count-c.start,c.materialIndex);
  return g;
}
// 잎 덩어리 여러 개를 한 기하로 합쳐 투명도와 바람 처리를 그대로 쓴다.
// 위치·법선·색이 Float32에서 정확히 같은 꼭짓점만 공유한다. 면과 색을 바꾸지 않는다.
function indexedArt(pos,nor,col){
 const p=new Float32Array(pos),n=new Float32Array(nor),c=new Float32Array(col);
 const map=new Map(),vp=[],vn=[],vc=[],indices=[];
 for(let i=0;i<p.length;i+=3){
  const key=[p[i],p[i+1],p[i+2],n[i],n[i+1],n[i+2],c[i],c[i+1],c[i+2]].join(',');
  let j=map.get(key);
  if(j===undefined){j=vp.length/3;map.set(key,j);vp.push(p[i],p[i+1],p[i+2]);vn.push(n[i],n[i+1],n[i+2]);vc.push(c[i],c[i+1],c[i+2]);}
  indices.push(j);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(vp,3));
 g.setAttribute('normal',new THREE.Float32BufferAttribute(vn,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(vc,3));
 if(indices.length!==vp.length/3)g.setIndex(indices);
 g.computeBoundingSphere();return g;
}
// dense: 기존 40삼각형. 마당 잎: high 240 / medium 96 / low 60삼각형.
export function canopyGeometry(radius,{dense=false,low=false,medium=false}={}){
  const key=radius+':'+dense+':'+low+':'+medium;if(canopies.has(key))return canopies.get(key);
  const unit=medium&&!dense&&!low?new THREE.OctahedronGeometry(1,1):new THREE.IcosahedronGeometry(1,dense||low?0:1),p=unit.attributes.position,n=unit.attributes.normal,verts=[],normals=[],colors=[];
  const lobes=dense?[[-.17,-.07,.07,.80,.76,.78],[.24,.19,-.10,.64,.63,.63]]
    :[[-.27,-.05,.14,.73,.71,.70],[.29,-.04,.04,.71,.68,.72],[0,.25,-.18,.74,.73,.69]];
  for(const [x,y,z,sx,sy,sz] of lobes)for(let i=0;i<p.count;i++){
    verts.push(radius*(x+p.getX(i)*sx),radius*(y+p.getY(i)*sy),radius*(z+p.getZ(i)*sz));
    const a=n.getX(i)/sx,b=n.getY(i)/sy,c=n.getZ(i)/sz,len=Math.hypot(a,b,c)||1;normals.push(a/len,b/len,c/len);
    const k=dense?1:.82+.17*Math.max(0,Math.min(1,(y+p.getY(i)*sy+.9)/1.8));colors.push(k,k,k*.975);
  }
  unit.dispose();const geo=indexedArt(verts,normals,colors);geo.name='canopy';canopies.set(key,geo);return geo;
}
export function blossomGeometry(radius){
  if(blossoms.has(radius))return blossoms.get(radius);
  const pos=[],nor=[],cols=[],white=new THREE.Color(0xfff8dc),gold=new THREE.Color(0xdba648);
  // 꽃 한 송이는 화면에서 몇 점 크기다. 꽃잎은 오각, 가운데는 육각으로 그리고 첫 꼭짓점에서 부채꼴로 잘라
  // 한 송이를 삼각형 45 → 19로 줄였다(초원·마당·숲에 수백 송이가 놓인다. 2026-12-09 Claude)
  function disc(cx,cz,rx,rz,angle,y,color,steps){
    const point=t=>[cx+Math.cos(t)*rx*Math.cos(angle)-Math.sin(t)*rz*Math.sin(angle),cz+Math.cos(t)*rx*Math.sin(angle)+Math.sin(t)*rz*Math.cos(angle)];
    const o=point(0);
    for(let i=1;i<steps-1;i++){
      const p=point(2*Math.PI*i/steps),q=point(2*Math.PI*(i+1)/steps);pos.push(o[0],y,o[1],q[0],y,q[1],p[0],y,p[1]);
      for(let j=0;j<3;j++){nor.push(0,1,0);cols.push(color.r,color.g,color.b);}
    }
  }
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;disc(Math.cos(a)*radius*.52,Math.sin(a)*radius*.52,radius*.48,radius*.30,a,0,white,5);}
  disc(0,0,radius*.27,radius*.27,0,.006,gold,6);
  const g=indexedArt(pos,nor,cols);blossoms.set(radius,g);return g;
}
// 바닥에 납작하게 놓인 꽃은 누름·충돌·채집에 참여하지 않는다.
export function addGroundBlooms(parent,patches,{seed=891,y=-.023}={}){
  const r=rng(seed),items=[];
  for(const [x,z,rad,count] of patches)for(let i=0;i<count;i++){const a=r()*Math.PI*2,d=Math.sqrt(r())*rad;items.push({x:x+Math.cos(a)*d,z:z+Math.sin(a)*d,s:.7+r()*.7,a:r()*6,color:[0xffffff,0xffe3ae,0xf0d5f2][Math.floor(r()*3)]});}
  // 마당 전체의 꽃을 한 묶음으로 두면 한 송이만 보여도 모든 꽃을 그린다.
  // 같은 위치·색·크기·회전을 보존하면서 가까운 공간끼리 묶는다.
  const group=new THREE.Group();group.name='GroundBlooms';parent.add(group);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  natureBatches(THREE,group,blossomGeometry(.14),items.map(p=>({...p,y})),material,{chunk:10});
  // 꽃의 재질을 함께 내준다(계절에 따라 빛깔을 바꾼다, view.js)
  const out=compactVisibleDecoration(THREE,group);out.userData.bloomMaterial=material;return out;
}
let planterKit=null;
export function windowPlanter(width){
  if(!planterKit){const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.92});planterKit={box:new THREE.BoxGeometry(1,1,1),leaf:new THREE.IcosahedronGeometry(1,1),flower:new THREE.SphereGeometry(1,8,6),wood:mat(0xa16b43),rim:mat(0xd6aa72),leaves:mat(0xffffff),petals:mat(0xffffff)};}
  const k=planterKit,g=new THREE.Group(),box=(mat,sx,sy,sz,y)=>{const m=new THREE.Mesh(k.box,mat);m.scale.set(sx,sy,sz);m.position.y=y;m.castShadow=true;m.receiveShadow=true;g.add(m);};
  box(k.wood,width,.19,.25,0);box(k.rim,width+.05,.06,.28,.09);
  const n=Math.max(4,Math.round(width*5)),leaf=new THREE.InstancedMesh(k.leaf,k.leaves,n),flower=new THREE.InstancedMesh(k.flower,k.petals,n),o=new THREE.Object3D(),c=new THREE.Color();
  for(let i=0;i<n;i++){
    const x=(i/(n-1)-.5)*(width-.13);
    o.position.set(x,.14+(i%2)*.025,0);o.scale.set(.13,.11,.13);o.rotation.set(0,i*2.1,0);o.updateMatrix();leaf.setMatrixAt(i,o.matrix);leaf.setColorAt(i,c.setHex([0x5b974e,0x83b967,0x6da75c][i%3]));
    o.position.set(x,.25+(i%3)*.018,.055);o.scale.set(.056,.051,.056);o.updateMatrix();flower.setMatrixAt(i,o.matrix);flower.setColorAt(i,c.setHex([0xffefd0,0xf2d06b,0xf5d7df][i%3]));
  }
  for(const m of [leaf,flower]){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;m.userData.artDispose=true;g.add(m);}
  return g;
}
