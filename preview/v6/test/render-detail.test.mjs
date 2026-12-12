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
 const camera=new T.OrthographicCamera(-3,3,3,-3,1,100),frustum=new T.Frustum(),projection=new T.Matrix4();
 const aim=(x,z)=>{camera.position.set(x,20,z);camera.up.set(0,0,-1);camera.lookAt(x,0,z);camera.updateMatrixWorld();
  parent.updateMatrixWorld(true);frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  group.userData.updateVisibleDecoration(frustum);};
 assert.equal(group.children.length,1);
 const mesh=group.children[0],matrix=new T.Matrix4(),p=new T.Vector3();
 aim(2,2);assert.equal(mesh.count,5);assert.ok(mesh.visible);
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);assert.ok(Math.hypot(p.x-2,p.z-2)<.21);}
 const version=mesh.instanceMatrix.version;aim(2,2);assert.equal(mesh.instanceMatrix.version,version);
 aim(42,42);assert.equal(mesh.count,7);
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);assert.ok(Math.hypot(p.x-42,p.z-42)<.21);}
 aim(22,22);assert.equal(mesh.count,0);assert.equal(mesh.visible,false);
 const hit=[];mesh.raycast(new T.Raycaster(),hit);assert.equal(hit.length,0);
});
// #89에서 꽃 묶음이 화면 범위를 받아야만 보이게 바뀌어, 범위를 알려 주지 않는 음악 화면과 쉼터에서 꽃이 사라졌다.
test('화면 범위를 한 번도 알려 주지 않은 장면에서도 꽃이 모두 보인다',()=>{
 const parent=new T.Group(),group=addGroundBlooms(parent,[[2,2,.2,5],[42,42,.2,7]],{seed:11});
 const mesh=group.children[0],matrix=new T.Matrix4(),p=new T.Vector3(),color=new T.Color();
 assert.equal(mesh.count,12);assert.ok(mesh.visible);
 let near=0,far=0;
 for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);if(Math.hypot(p.x-2,p.z-2)<.21)near++;if(Math.hypot(p.x-42,p.z-42)<.21)far++;mesh.getColorAt(i,color);assert.ok(color.r>0);}
 assert.equal(near,5);assert.equal(far,7);
});
