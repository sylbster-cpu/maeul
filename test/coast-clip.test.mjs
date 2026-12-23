import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/three.js';
import { prepareStrip } from '../src/coast-clip.js';

// 실제 해안과 같이 열마다 삼각형 두 개를 잇는다. 끝에는 12열이 못 되는 구간도 둔다.
function strip(){
  const g=new T.BufferGeometry(),points=[],indices=[];
  for(let x=0;x<=49;x++){
    points.push(x,0,0,x,0,1);
    const i=x*2;
    if(x<49)indices.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);
  const mesh=new T.Mesh(g);
  const clip=prepareStrip(mesh,49);
  clip(cameraAt(12,-10)); // 처음 한 번은 줄이지 않는다(아래 시험이 따로 본다)
  return {mesh,clip};
}
function cameraAt(x,z){
  const cam=new T.OrthographicCamera(-1,1,1,-1,.1,30);
  cam.up.set(0,0,-1);cam.position.set(x,10,z);cam.lookAt(x,0,z);cam.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
}
test('해안 밖에서는 숨기고 돌아오면 마지막 한 열까지 다시 그린다',()=>{
  const {mesh,clip}=strip();
  clip(cameraAt(12,-10));assert.equal(mesh.visible,false);
  clip(cameraAt(49.5,.5));assert.equal(mesh.visible,true);
  assert.deepEqual(mesh.geometry.drawRange,{start:48*6,count:6});
  clip(cameraAt(12,.5));
  assert.deepEqual(mesh.geometry.drawRange,{start:0,count:24*6});
});
test('파도가 움직이면 위치를 다시 계산하고 부모의 회전과 이동도 따른다',()=>{
  const {mesh,clip}=strip(),group=new T.Group();
  group.add(mesh);group.position.set(3,0,8);group.rotation.y=Math.PI/2;
  group.updateMatrixWorld();const f=cameraAt(3.5,2);
  clip(f);assert.ok(mesh.visible);
  mesh.position.z=3.2;group.updateMatrixWorld();clip(f);assert.equal(mesh.visible,false);
  mesh.position.z=.1;group.updateMatrixWorld();clip(f);assert.ok(mesh.visible);
  assert.deepEqual(mesh.geometry.drawRange,{start:0,count:72});
});
test('처음 한 번은 화면 밖이어도 숨기지 않고 모두 그린다(재질이 첫 화면에 준비되게)',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,1,1,0,0,1,0,1],3));
  g.setIndex([0,1,2,2,1,3]);
  const mesh=new T.Mesh(g),clip=prepareStrip(mesh,1);
  clip(cameraAt(12,-10));
  assert.equal(mesh.visible,true);
  assert.deepEqual(mesh.geometry.drawRange,{start:0,count:Infinity});
  clip(cameraAt(12,-10));
  assert.equal(mesh.visible,false);
});
