import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {POND} from '../src/parts.js';
import {lawnGeometry,pondWaterGeometry,pondBankGeometry,roundedRockGeometry,treeTrunkGeometry,reedClumpGeometry,natureBatches} from '../src/nature-art.js';
function inspect(g){
 const p=g.attributes.position;
 assert.ok(p.array.every(Number.isFinite));assert.ok(g.attributes.normal.array.every(Number.isFinite));
 if(g.attributes.color)assert.ok(g.attributes.color.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1.1));
 if(g.index)assert.ok(g.index.array.every(i=>i<p.count));
 return (g.index?g.index.count:p.count)/3;
}
test('연못 물 표면이 기존 타원 안에 있고 법선이 위를 향한다',()=>{
 const g=pondWaterGeometry(THREE,POND),p=g.attributes.position,n=g.attributes.normal;let max=0;
 for(let i=0;i<p.count;i++){const r=Math.hypot((p.getX(i)-POND.x)/POND.rx,(p.getZ(i)-POND.z)/POND.rz);max=Math.max(max,r);assert.ok(r<=1.00001);assert.ok(n.getY(i)>.99);}
 assert.ok(max>.9999);assert.ok(inspect(g)<=750);g.dispose();
});
test('흙 둔덕은 풀밭 방향으로 투명해지고 수면을 침범하지 않는다',()=>{
 const g=pondBankGeometry(THREE,POND),c=g.attributes.color;assert.equal(c.itemSize,4);assert.equal(c.getW(0),1);assert.equal(c.getW(c.count-1),0);
 assert.ok(inspect(g)<=520);g.dispose();
});
test('돌과 갈대는 작은 기하를 쓰며 줄기 외곽은 기존 충돌 반경 이내다',()=>{
 const rock=roundedRockGeometry(THREE),trunk=treeTrunkGeometry(THREE),reed=reedClumpGeometry(THREE),p=trunk.attributes.position;
 assert.ok(inspect(rock)<=80);assert.ok(inspect(trunk)<=120);assert.ok(inspect(reed)<=40);
 for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))<.5);
 for(const g of [rock,trunk,reed])g.dispose();
});
test('장식은 작은 묶음으로 가려지며 터치를 가로채지 않는다',()=>{
 const root=new THREE.Group(),geo=roundedRockGeometry(THREE),mat=new THREE.MeshStandardMaterial(),b=natureBatches(THREE,root,geo,[{x:1,z:1,s:.1},{x:2,z:2,s:.1},{x:25,z:1,s:.1}],mat);
 assert.equal(b.length,2);assert.equal(b.reduce((n,m)=>n+m.count,0),3);
 for(const m of b){assert.ok(Number.isFinite(m.boundingSphere.radius));const hits=[];m.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);m.dispose();}
 geo.dispose();mat.dispose();
});
test('마당 잔디는 집이 놓이는 칸을 모두 덮고 가장자리에서만 옅어지며 위를 본다',()=>{
 const w=25.2,g=lawnGeometry(THREE,w,w),p=g.attributes.position,c=g.attributes.color,n=g.attributes.normal,uv=g.attributes.uv;
 assert.ok(inspect(g)<=180);assert.equal(c.itemSize,4);assert.equal(c.getW(0),1);
 let solid=0,clear=0;
 for(let i=0;i<p.count;i++){
  assert.ok(n.getZ(i)>.99);assert.ok(Math.abs(uv.getX(i)-(p.getX(i)/w+.5))<1e-5); // 전의 네모와 무늬가 같은 자리에 온다
  const reach=Math.max(Math.abs(p.getX(i)),Math.abs(p.getY(i)));
  if(c.getW(i)===0)clear++;else{solid++;assert.ok(reach<w/2+.3);}
  assert.ok(reach<w/2+1.8);
 }
 assert.ok(clear>20&&solid>20);
 // 곧은 변에도 점이 있어 가장자리가 들쭉날쭉하다. 면은 모두 위를 본다
 const side=[];for(let i=0;i<p.count;i++)if(c.getW(i)===0&&Math.abs(p.getX(i))<9&&p.getY(i)>0)side.push(p.getY(i));
 assert.ok(side.length>=6);assert.ok(Math.max(...side)-Math.min(...side)>.3);
 for(let i=0;i<g.index.count;i+=3){const [a,b,k]=[0,1,2].map(j=>g.index.getX(i+j));assert.ok((p.getX(b)-p.getX(a))*(p.getY(k)-p.getY(a))-(p.getY(b)-p.getY(a))*(p.getX(k)-p.getX(a))>0);}
 g.dispose();
});
