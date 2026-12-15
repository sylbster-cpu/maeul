import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FISH } from '../src/fishing.js';
import { buildVillager } from '../src/villager-art.js';
import { applyVillagerMotion } from '../src/villager-motion.js';
import { fishHoldLayout,fishGripTargets } from '../src/fish-hold.js';
test('물고기 크기에 따라 한 손/두 손 받침점을 정하며 표시 크기에 상한을 둔다',()=>{
 for(const [id,s] of Object.entries(FISH))for(const size of [s.min,s.max]){
 const l=fishHoldLayout(id,size);assert.equal(l.two,size>=25);assert.equal(l.left!==null,l.two);assert.ok(l.scale>=.48&&l.scale<=.88);assert.ok(l.center[1]<1.1);}
});
test('7종의 실제 표면에 손바닥이 닿는다: 네 방향, 찌그러짐, 퍼덕임',()=>{
 const root=new THREE.Group(),art=buildVillager(THREE),fish=new THREE.Group();root.add(art.root);
 try{for(const [id,s] of Object.entries(FISH))for(const size of [s.min,s.max])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const sy of [1,.96,1.04])for(const flap of [-.06,0,.06]){
 const l=fishHoldLayout(id,size);root.position.set(12,0,-3);root.rotation.y=yaw;root.scale.set(1/Math.sqrt(sy),sy,1/Math.sqrt(sy));root.updateMatrixWorld(true);
 fish.position.copy(root.localToWorld(new THREE.Vector3(...l.center)));fish.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2));fish.rotateX(flap);fish.scale.set(l.scale/Math.sqrt(sy),l.scale*sy,l.scale/Math.sqrt(sy));
 applyVillagerMotion(THREE,art,{carry:fishGripTargets(THREE,art,fish,l)});
 for(const n of ['left','right'])if(l[n]){const d=art.bones[art.ids[n==='left'?'gripL':'gripR']].getWorldPosition(new THREE.Vector3()).distanceTo(fish.localToWorld(new THREE.Vector3(...l[n])));assert.ok(d<.035,id+' '+size+' '+n+' '+d);}
 }applyVillagerMotion(THREE,art);assert.equal(art.bones[art.ids.handR].rotation.x,0);
 }finally{art.dispose();}
});
