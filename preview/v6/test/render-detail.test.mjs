import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/three.js';
import {canopyGeometry,addGroundBlooms} from '../src/art-style.js';
import {lowDetail,shadowSize,triangles} from '../src/render-detail.js';
test('상세도는 가까운 나무와 경계에서의 깜빡임을 보호한다',()=>{
 assert.equal(lowDetail(18,false),false);assert.equal(lowDetail(20,false),true);
 assert.equal(lowDetail(17,true),true);assert.equal(lowDetail(16,true),false);
 assert.equal(lowDetail(10,false,'light'),false);assert.equal(lowDetail(12,false,'light'),true);
 assert.equal(lowDetail(8,true,'light'),false);
 assert.equal(shadowSize('standard'),2048);assert.equal(shadowSize('light'),1024);
});
test('먼 나무는 같은 세 잎 덩이와 색 자료로 삼각형을 75% 줄인다',()=>{
 for(const radius of [.85,1.5]){
  const near=canopyGeometry(radius),far=canopyGeometry(radius,{low:true});
  assert.equal(triangles(near),240);assert.equal(triangles(far),60);
  for(const g of [near,far])for(const attr of ['position','normal','color'])assert.ok(g.attributes[attr].array.every(Number.isFinite));
  assert.ok(Math.abs(near.boundingSphere.radius-far.boundingSphere.radius)<radius*.2);
  assert.equal(canopyGeometry(radius,{low:true}),far);
 }
 assert.equal(triangles(canopyGeometry(1.5,{dense:true})),40);
});
test('꽃을 공간별로 묶되 수와 위치를 유지하고 터치 판정에 참여하지 않는다',()=>{
 const parent=new T.Group(),group=addGroundBlooms(parent,[[2,2,.2,5],[42,42,.2,7]],{seed:11});
 assert.equal(group.children.length,2);assert.equal(group.children.reduce((n,m)=>n+m.count,0),12);
 for(const m of group.children){assert.ok(m.boundingSphere.radius<1);const hit=[];m.raycast(new T.Raycaster(),hit);assert.equal(hit.length,0);}
});
