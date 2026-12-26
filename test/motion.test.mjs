import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {buildVillager} from '../src/villager-art.js';
import {applyVillagerMotion,expressionPose,gaitPose,GAIT_RATE,ROD_GRIPS} from '../src/villager-motion.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
test('거리 보행: 반대쪽 발, 부드러운 정지, 움직임 줄이기',()=>{
 const l=gaitPose(Math.PI/2,1,-1),r=gaitPose(Math.PI/2,1,1);
 near(l.leg,-r.leg);near(l.arm,-r.arm);
 assert.ok(Math.abs(gaitPose(Math.PI/2,.25,1).leg)<Math.abs(r.leg));
 near(gaitPose(1,0,1).leg,0);near(gaitPose(1,1,1,true).bob,0);
 for(let i=0;i<128;i++)for(const s of [-1,1])assert.ok(Object.values(gaitPose(i/10,.9,s)).every(Number.isFinite));
});
// 2026-12-26: 전에는 발을 드는 때가 거꾸로라 디딘 발이 한 바퀴의 87%를 미끄러졌다(사용자 "걷기나 움직임 등도 부탁하고 싶어요")
test('걸을 때 디딘 발은 땅에 붙고, 든 발이 앞으로 나간다',()=>{
 const art=buildVillager(T,{rodHands:false}),P=art.mesh.geometry.attributes.position,J=art.mesh.geometry.attributes.skinIndex,v=new T.Vector3(),N=48,body=new T.Group();body.add(art.root);
 const ids=[...Array(P.count).keys()].filter(i=>(J.getX(i)===art.ids.footL||J.getX(i)===art.ids.footR)&&P.getY(i)<.03);
 for(const tilt of [0,.09,.25]){ // 걸을 때 몸 전체가 앞으로 기운다(character.js 의 LEAN, 살금살금 걷기)
 let was=null,slide=0,clear=0;
 for(let f=0;f<=N;f++){
  const phase=f/N*Math.PI*2;body.rotation.x=tilt;applyVillagerMotion(T,art,{moving:true,walkBlend:1,phase,time:0});body.updateMatrixWorld(true);
  const now=ids.map(i=>{art.mesh.getVertexPosition(i,v);art.mesh.localToWorld(v);return [v.y,v.z+phase/GAIT_RATE,J.getX(i)];}),low=now.reduce((a,b,i)=>b[0]<now[a][0]?i:a,0);
  assert.ok(Math.abs(now[low][0])<.012,`땅과의 틈 ${now[low][0]}`);
  if(was)slide+=Math.abs(now[low][1]-was[low][1]);
  clear=Math.max(clear,Math.min(...now.filter(q=>q[2]!==now[low][2]).map(q=>q[0])));was=now;
 }
 assert.ok(slide<Math.PI*2/GAIT_RATE*.4,`미끄러짐 ${slide}`);assert.ok(clear>.04,`든 발 ${clear}`);
 }
 // 왼발이 뜬 때(위상 0) 왼 무릎이 굽고 앞으로 나간다
 const a=gaitPose(-.2,1,-1),b=gaitPose(.2,1,-1);assert.ok(a.knee>.8&&b.leg<a.leg);assert.ok(gaitPose(0,1,1).knee<.15);
 art.dispose();
});
test('웃느라 감은 눈은 깜빡이지 않는다',()=>{
 const art=buildVillager(T,{look:'braids',rodHands:false});applyVillagerMotion(T,art,{time:4.62});near(art.bones[art.ids.eyeL].scale.y,1);art.dispose();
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
