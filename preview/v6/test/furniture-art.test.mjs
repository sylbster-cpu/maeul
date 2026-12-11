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
