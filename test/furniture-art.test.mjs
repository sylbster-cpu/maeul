import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { PARTS } from '../src/parts.js';
import { FURNITURE_ART_NAMES,buildFurnitureGeometry } from '../src/furniture-art.js';
import { glowPool,lampPoolOpacity } from '../src/lighting-art.js';
const raw=JSON.parse(fs.readFileSync(new URL('../assets/models.json',import.meta.url),'utf8'));
test('18종 가구는 기존 경계와 단일 메시 예산을 지킨다',()=>{
 for(const name of FURNITURE_ART_NAMES){const m=raw[name],g=buildFurnitureGeometry(THREE,name,m.min,m.max),p=g.attributes.position;
 assert.ok(p.array.every(Number.isFinite),name);assert.ok(g.attributes.normal.array.every(Number.isFinite),name);assert.ok(g.attributes.color.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1),name);
 assert.ok(g.index.array.every(i=>i<p.count)&&g.index.count/3<=3000,name);for(let j=0;j<3;j++){assert.ok(g.boundingBox.min.getComponent(j)>=m.min[j]-.001,name);assert.ok(g.boundingBox.max.getComponent(j)<=m.max[j]+.001,name);}
 g.dispose();}
 assert.equal(buildFurnitureGeometry(THREE,'unknown',[],[]),null);
});
test('앉는 면과 소품을 놓는 높이가 기존 규칙에 맞는다',()=>{
 for(const p of Object.values(PARTS)){if(!FURNITURE_ART_NAMES.includes(p.model)||!p.seat&&!p.surface)continue;const m=raw[p.model],g=buildFurnitureGeometry(THREE,p.model,m.min,m.max);
 if(p.surface)assert.ok(Math.abs(g.boundingBox.max.y-p.surface)<.001,p.model);
 if(p.seat){const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld();for(const x of p.seat.x||[0]){
 const ray=new THREE.Raycaster(new THREE.Vector3(x,p.seat.h+.075,p.seat.z||0),new THREE.Vector3(0,-1,0),0,.15),hits=ray.intersectObject(mesh);
 assert.ok(hits.length&&Math.abs(hits[0].point.y-p.seat.h)<.004,p.model+' '+x);}
 mesh.material.dispose();}
 g.dispose();}
});
test('빛 번짐의 가장자리는 투명하고 선택·그림자·깊이 쓰기에 관여하지 않는다',()=>{
 const m=glowPool(THREE,1,0xffc77d,.2),c=m.geometry.attributes.color;assert.equal(c.itemSize,4);assert.equal(c.getW(0),1);assert.equal(c.getW(c.count-1),0);assert.equal(m.material.depthWrite,false);assert.equal(m.castShadow,false);const hits=[];m.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);assert.ok(lampPoolOpacity(1)>lampPoolOpacity(0));m.geometry.dispose();m.material.dispose();
});

// 색 견본은 원본 텍스처에서 조사한 값이며 새 모델의 실제 vertex color가
// 그 색에 접촉 음영(.78~1.035)만 곱한 범위 안인지 확인한다.
test('18종 모두 원본의 주요 색을 유지하며 서로 다른 재질의 색을 보존한다',()=>{
 const expected={
  chair_A:[0x68a8d4,0x8b4a37],chair_stool:[0x68a8d4,0x4f86c2,0x8b4a37],
  table_medium:[0xad6b4f,0x90503c],table_small:[0xad6b4f,0x90503c],table_low:[0xaa684d,0x965541],
  bed_single_A:[0x76bade,0xf3f5f6,0x975642],bed_double_A:[0x76bade,0xf3f5f6,0x975642],
  couch_pillows:[0xfab454,0xf79644,0xfcc15b],armchair_pillows:[0xfab454,0xf79644,0xfcc15b],
  cabinet_medium:[0xad6b4f,0xd19d6a],cabinet_small:[0xad6b4f,0xd19d6a],
  lamp_standing:[0xdbcfc2,0x8a959b,0x596064],lamp_table:[0xdbcfc2,0x64a1d1,0x4d83c1],
  cactus_medium_A:[0xaf562e,0x56ac47],cactus_small_A:[0xa64f2c,0x3da14b],
  rug_rectangle_A:[0xfbb856,0xf89d47],rug_oval_A:[0xfbbb58,0xf79945],
  book_set:[0x5891c8,0xaf562e,0xf9aa4e,0xd0d7db],
 };
 assert.equal(Object.keys(expected).length,FURNITURE_ART_NAMES.length);
 for(const name of FURNITURE_ART_NAMES){
  const m=raw[name],g=buildFurnitureGeometry(THREE,name,m.min,m.max),c=g.attributes.color;
  for(const hex of expected[name.split('/')[1]]){
   const target=new THREE.Color(hex),den=target.r**2+target.g**2+target.b**2;let n=0;
   for(let i=0;i<c.count;i++){
    const r=c.getX(i),g=c.getY(i),b=c.getZ(i),k=(r*target.r+g*target.g+b*target.b)/den;
    if(k>=.775&&k<=1.04&&Math.hypot(r-k*target.r,g-k*target.g,b-k*target.b)<.003)n++;
   }
   assert.ok(n>=12,name+' 원래 색 '+hex.toString(16)+' 꼭짓점 '+n);
  }
  g.dispose();
 }
});
