import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {buildVillager} from '../src/villager-art.js';
import {applyVillagerMotion,expressionPose,gaitPose,ROD_GRIPS} from '../src/villager-motion.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
test('거리 보행: 반대쪽 발, 부드러운 정지, 움직임 줄이기',()=>{
 const l=gaitPose(Math.PI/2,1,-1),r=gaitPose(Math.PI/2,1,1);
 near(l.leg,-r.leg);near(l.arm,-r.arm);
 assert.ok(Math.abs(gaitPose(Math.PI/2,.25,1).leg)<Math.abs(r.leg));
 near(gaitPose(1,0,1).leg,0);near(gaitPose(1,1,1,true).bob,0);
 for(let i=0;i<128;i++)for(const s of [-1,1])assert.ok(Object.values(gaitPose(i/10,.9,s)).every(Number.isFinite));
});
test('표정: 눈 깜빡임, 표정 변화, 움직임 줄이기',()=>{
 assert.ok(expressionPose('idle',4.62).eye<.1);
 near(expressionPose('idle',4.62,true).eye,1);
 assert.ok(expressionPose('happy',0).smile>1);
 assert.ok(expressionPose('focus',0).smile<1);
 assert.ok(expressionPose('tired',0).smile<0);
 assert.ok(expressionPose('surprise',0).eye>1);
});
test('실제 주민 스킨 메시: 얼굴 관절과 초기화, 두 재질 유지',()=>{
 const art=buildVillager(T),b=n=>art.bones[art.ids[n]];
 applyVillagerMotion(T,art,{mood:'happy',time:4.62});
 assert.ok(b('eyeL').scale.y<.1);assert.ok(b('mouth').scale.y>1);
 applyVillagerMotion(T,art,{mood:'tired',time:0,calm:true});
 near(b('mouth').rotation.z,Math.PI);
 applyVillagerMotion(T,art,{mood:'idle',time:0});
 near(b('mouth').rotation.z,0);near(b('eyeR').scale.y,1);
 applyVillagerMotion(T,art,{moving:true,phase:1,walkBlend:1,seat:0});
 assert.ok(Math.abs(b('legL').rotation.x)>.1);
 applyVillagerMotion(T,art,{phase:1,walkBlend:0});
 near(b('legL').rotation.x,0);
 assert.equal(art.mesh.geometry.groups.length,2);
 assert.ok(art.mesh.geometry.attributes.skinIndex.count===art.mesh.geometry.attributes.position.count);
 art.root.updateMatrixWorld(true);
 for(const bone of art.bones)assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
 art.dispose();
});

import {reelPose,rodPose,receiveBlend,catchDisplayOffset} from '../src/fishing-motion.js';
import {fishHoldLayout,fishReceiveTargets,fishGripTargets} from '../src/fish-hold.js';
test('낚시 무게와 누름에 따른 버티기, 준비 및 움직임 줄이기',()=>{
 for(const w of [0,.25,.5,1]){
  const a=reelPose(w,true),b=reelPose(w,false),p=rodPose(a.brace);
  assert.ok(a.effort>b.effort&&a.brace>b.brace&&p.left>0&&p.left<=1);
 }
 assert.ok(reelPose(1,true).effort>reelPose(0,true).effort);
 near(rodPose(0).left,0);near(rodPose(1).left,1);
 near(receiveBlend(.79),0);near(receiveBlend(1),1);
 assert.ok(receiveBlend(.86)<receiveBlend(.95));
 assert.ok(catchDisplayOffset(1,0).y>catchDisplayOffset(1,1).y);
 near(catchDisplayOffset(1,1,true).y,0);
 near(catchDisplayOffset(0,0).z,0);
});
test('낚싯대 양손 자세, 물고기 받침점, 초기 자세 복원',()=>{
 const art=buildVillager(T),rod=new T.Group(),b=n=>art.bones[art.ids[n]],p=rodPose(1);
 rod.position.set(p.x,p.y,p.z);
 for(const a of [-.15,.4,1,1.5]){
  rod.rotation.x=a;
  applyVillagerMotion(T,art,{rod,rodBrace:p.left,rodEffort:1});
  art.root.updateMatrixWorld(true);
  for(const bone of art.bones)assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
 }
 assert.ok(b('kneeL').rotation.x>.1);
 for(const size of [10,40,65]){
  const layout=fishHoldLayout('carp',size),center=new T.Vector3(...layout.center),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2),fish=new T.Group();
  fish.position.copy(center);fish.quaternion.copy(q);fish.scale.setScalar(layout.scale);
  const prepared=fishReceiveTargets(T,art,center,q,layout,1),held=fishGripTargets(T,art,fish,layout,1);
  near(prepared.right.distanceTo(held.right),0);
  if(layout.two)near(prepared.left.distanceTo(held.left),0);
  else assert.equal(prepared.left,null);
  applyVillagerMotion(T,art,{carry:{...held,load:1}});
  art.root.updateMatrixWorld(true);
  for(const bone of art.bones)assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
 }
 applyVillagerMotion(T,art);near(b('kneeL').rotation.x,0);near(b('hips').position.y,.52);art.dispose();
});

test('손잡이 축을 손가락이 실제로 감싸며 오른손과 왼손이 떨어져 있다',()=>{
 const art=buildVillager(T),rod=new T.Group(),figure=new T.Group(),b=n=>art.bones[art.ids[n]];
 figure.add(art.root,rod);figure.position.set(4,0,3);figure.rotation.y=.7;
 assert.ok(ROD_GRIPS.L-ROD_GRIPS.R>.13);
 for(const k of [0,.5,.86,1])for(const angle of [-.15,.4,1,1.55])for(const effort of [0,1]){
  const p=rodPose(k);rod.position.set(p.x,p.y,p.z);rod.rotation.set(angle,0,-.07);
  applyVillagerMotion(T,art,{rod,rodBrace:p.left,rodEffort:effort});
  figure.updateMatrixWorld(true);
  for(const side of ['R','L']){
   const closed=side==='R'||p.left>=.985;
   assert.equal(b('rodHand'+side).scale.x>.5,closed);
   assert.equal(b('openHand'+side).scale.x>.5,!closed);
   if(!closed)continue;
   const target=rod.localToWorld(new T.Vector3(0,ROD_GRIPS[side],0));
   const actual=b('grip'+side).getWorldPosition(new T.Vector3());
   assert.ok(actual.distanceTo(target)<.015,side+' '+k+' '+angle+' '+actual.distanceTo(target));
   const axis=new T.Vector3(0,0,1).applyQuaternion(b('hand'+side).getWorldQuaternion(new T.Quaternion()));
   const shaft=new T.Vector3(0,1,0).applyQuaternion(rod.getWorldQuaternion(new T.Quaternion()));
   assert.ok(axis.dot(shaft)>.999);
  }
 }
 applyVillagerMotion(T,art);
 for(const side of ['R','L']){near(b('openHand'+side).scale.x,1);assert.ok(b('rodHand'+side).scale.x<.001);}
 // 손 모델 추가로 재질이나 그리기 횟수를 늘리지 않는다.
 assert.equal(art.mesh.geometry.groups.length,2);
 art.dispose();
});

test('보행 주기에서 지지하는 발은 바닥에 남고 반대 발은 앞으로 지나갈 때 든다',()=>{
 const art=buildVillager(T),b=n=>art.bones[art.ids[n]];
 try{
  for(let i=0;i<96;i++){
   const phase=i*Math.PI/48;
   applyVillagerMotion(T,art,{moving:true,phase});
   art.root.position.y=gaitPose(phase,1,1).bob;
   art.root.rotation.z=.022*Math.sin(phase);
   const feet=['L','R'].map(n=>Math.min(...[-.11,.18].map(z=>b('foot'+n).localToWorld(new T.Vector3(0,-.138,z)).y)));
   assert.ok(Math.min(...feet)>-.006&&Math.min(...feet)<.016,JSON.stringify({i,feet}));
   if(i===0)assert.ok(feet[0]>feet[1]+.018);
   if(i===48)assert.ok(feet[1]>feet[0]+.018);
  }
 }finally{art.dispose();}
});

test('사라진 손만 그리기에서 제외하고 낚싯대를 받거나 놓으면 즉시 되돌린다',()=>{
 const art=buildVillager(T),g=art.mesh.geometry,rod=new T.Group();
 try{
  for(const [visible,rodBrace,skip] of [[false,0,2],[true,0,1],[true,1,0],[true,0,1],[false,0,2]]){
   rod.visible=visible;
   applyVillagerMotion(T,art,{rod,rodBrace});
   const {start,count}=g.drawRange;
   assert.equal(count+start,g.index.count);
   const hidden=new Set();
   for(let j=0;j<start;j++){
    const bone=art.bones[g.attributes.skinIndex.getX(g.index.getX(j))];
    assert.match(bone.name,/^rodHand[LR]$/);assert.ok(bone.scale.x<.001);
    hidden.add(bone.name);
   }
   assert.equal(hidden.size,skip);
   if(skip===2)assert.ok(start>g.index.count*.25);
   assert.equal(g.groups.length,2);
  }
 }finally{art.dispose();}
});

test('숲에서 손을 가슴으로 당기고 미소를 지은 뒤 기본 표정으로 돌아간다',()=>{
 const art=buildVillager(T),b=n=>art.bones[art.ids[n]];
 try{
  const reach=pickTime=>{
   applyVillagerMotion(T,art,{pickTime,bow:pickTime<.2?1:0});
   return b('handR').getWorldPosition(new T.Vector3());
  };
  const down=reach(.12);assert.ok(b('mouth').scale.y<1);
  const up=reach(.32);assert.ok(up.y>down.y+.1);assert.ok(b('mouth').scale.y>1);
  const rest=reach(1);near(b('mouth').scale.y,1);
  applyVillagerMotion(T,art,{pickTime:.32,calm:true});
  near(b('handR').getWorldPosition(new T.Vector3()).distanceTo(rest),0);
  applyVillagerMotion(T,art,{carry:{hold:.32},calm:false});
  assert.ok(b('head').rotation.x>.15);
  applyVillagerMotion(T,art,{carry:{hold:.32},calm:true});
  near(b('head').rotation.z,0);
 }finally{art.dispose();}
});
