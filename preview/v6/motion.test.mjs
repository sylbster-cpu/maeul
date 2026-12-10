import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from './vendor/three.module.min.js';
import {buildVillager} from './src/villager-art.js';
import {applyVillagerMotion,expressionPose,gaitPose} from './src/villager-motion.js';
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
