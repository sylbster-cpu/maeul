import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/three.js';
import {canopyGeometry,addGroundBlooms} from '../src/art-style.js';
import {lowDetail,shadowSize,triangles,treeDetail,projectedRadius,visibleTreeRadius} from '../src/render-detail.js';
test('상세도는 가까운 나무와 경계에서의 깜빡임을 보호한다',()=>{
 assert.equal(lowDetail(18,false),false);assert.equal(lowDetail(20,false),true);
 assert.equal(lowDetail(17,true),true);assert.equal(lowDetail(16,true),false);
 assert.equal(lowDetail(10,false,'light'),false);assert.equal(lowDetail(12,false,'light'),true);
 assert.equal(lowDetail(8,true,'light'),false);
 assert.equal(shadowSize('standard'),2048);assert.equal(shadowSize('light'),1024);
});
test('먼 나무는 같은 세 잎 덩이와 색 자료로 삼각형을 절반 넘게 줄인다',()=>{
 for(const radius of [.85,1.5]){
  const near=canopyGeometry(radius),far=canopyGeometry(radius,{low:true});
  assert.equal(triangles(near),170);assert.equal(triangles(far),78);
  for(const g of [near,far])for(const attr of ['position','normal','color','uv'])assert.ok(g.attributes[attr].array.every(Number.isFinite));
  assert.ok(Math.abs(near.boundingSphere.radius-far.boundingSphere.radius)<radius*.2);
  assert.equal(canopyGeometry(radius,{low:true}),far);
 }
 // 숲길 나무 한 그루의 잎(두 덩이와 한 덩이)은 전(40씩 둘)보다 크게 늘지 않는다
 assert.ok(triangles(canopyGeometry(1.5,{dense:true}))+triangles(canopyGeometry(1.5,{single:true}))<=92);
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

// 실제 Three.js 카메라의 화면 경계를 왕복한다. 이전 판의 방식과 같은 입력으로 비교한다.
test('화면 가장자리의 중간 상세도와 그림자 갱신 신호가 안정적이다',()=>{
 const camera=new T.OrthographicCamera(-5,5,5,-5,.1,100),frustum=new T.Frustum(),matrix=new T.Matrix4();
 const sphere=new T.Sphere(new T.Vector3(0,0,0),2);
 const aim=x=>{camera.position.set(x,0,10);camera.lookAt(x,0,0);camera.updateMatrixWorld();frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));};
 let old='low',next='low',oldChanges=0,nextChanges=0;
 for(const x of [6.9,...Array.from({length:80},(_,i)=>i%2?6.9:7.1),7.6,6.9]){
  aim(x);const oldPx=frustum.intersectsSphere(sphere)?projectedRadius(camera,sphere,390):0;
  const a=treeDetail(25,old,'standard',oldPx),b=treeDetail(25,next,'standard',visibleTreeRadius(frustum,camera,sphere,390,next));
  if(a!==old)oldChanges++;if(b!==next)nextChanges++;old=a;next=b;
  if(x===7.6)assert.equal(next,'low');
  if(x===6.9)assert.equal(next,'medium');
 }
 assert.equal(oldChanges,83);assert.equal(nextChanges,3);
 aim(7.1);
 assert.equal(visibleTreeRadius(frustum,camera,sphere,390,'low'),0);
 assert.ok(visibleTreeRadius(frustum,camera,sphere,390,'medium')>0);
 assert.equal(treeDetail(25,'medium','light',0),'low');
 assert.equal(treeDetail(7,'low','light',0),'high');
 assert.equal(treeDetail(25,'low','light',0,true),'high');
});
