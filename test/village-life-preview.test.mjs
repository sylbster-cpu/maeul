import test from 'node:test';
import assert from 'node:assert/strict';
import {FACILITIES,DESTINATIONS,BUG_SITES,INSECTS,bugSpecies,nextAlert,canCatch,emptyBook,readBook,applyInsect,inverseInsect,readLook,changeLook,pixelRatio} from '../src/village-life-rules.js';
import {inCommons,nearCommonSolid,areaAt} from '../src/commons.js';
import {inWater} from '../src/fishing.js';
import {OUTDOOR,TREES,TREE_RADIUS} from '../src/parts.js';
import {onTrail,inShelterHouse} from '../src/forest.js';
test('시설은 광장에 있고 진입 자리는 막히지 않는다',()=>{
 for(const p of Object.values(FACILITIES)){assert.equal(areaAt(p.x,p.z),'plaza');assert.ok(nearCommonSolid(p.x,p.z,.34));assert.ok(!nearCommonSolid(p.stand.x,p.stand.z,.34));}
});
test('안내 목적지와 곤충 서식처는 걸을 수 있는 땅 위에 있다',()=>{
 for(const p of [...DESTINATIONS,...BUG_SITES]){
   const old=p.x>=OUTDOOR.x0&&p.x<=OUTDOOR.x1&&p.z>=OUTDOOR.z0&&p.z<=OUTDOOR.z1;
   assert.ok(old||inCommons(p.x,p.z)||onTrail(p.x,p.z,.34),JSON.stringify(p));
   assert.ok(!inWater(p.x,p.z,.34)&&!inShelterHouse(p.x,p.z,.34)&&!nearCommonSolid(p.x,p.z,.34),JSON.stringify(p));
   assert.ok(!TREES.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<TREE_RADIUS+.34),JSON.stringify(p));
 }
 for(const p of BUG_SITES)assert.equal(areaAt(p.x,p.z),'meadow');
});
test('곤충 여덟 종과 네 서식처, 희귀 곤충 및 빠른 접근 경계',()=>{
 assert.equal(INSECTS.length,8);for(const s of BUG_SITES)assert.equal(INSECTS.filter(i=>i.habitat===s.habitat).length,2);
 assert.equal(bugSpecies('flowers',.01).rare,true);assert.equal(!!bugSpecies('flowers',.9).rare,false);
 assert.ok(nextAlert(0,.3,{distance:1.5,speed:5,sneak:false})>.7);
 assert.ok(nextAlert(.6,.3,{distance:1,speed:0,sneak:true})<.2);
 assert.ok(nextAlert(.6,.3,{distance:1.5,speed:2,sneak:true,front:true})>.6);
 const b={x:0,z:0,species:INSECTS[0],alert:0,cooldown:0};assert.ok(canCatch(b,{x:1,z:0}));assert.ok(!canCatch({...b,alert:1},{x:1,z:0}));assert.ok(!canCatch(b,{x:2,z:0}));
});
test('곤충 기록은 유효한 명령만 적용하며 역명령으로 원상복구된다',()=>{
 const before=emptyBook(),cmd={type:'catch',id:'cabbage',size:3.5,day:'2026-12-10'},undo=inverseInsect(before,cmd);
 const a=applyInsect(before,cmd);assert.equal(a.entries.cabbage.count,1);
 const b=applyInsect(a,{...cmd,size:3.2});assert.deepEqual(b.entries.cabbage,{count:2,best:3.5,first:'2026-12-10'});
 assert.deepEqual(applyInsect(a,undo),before);assert.equal(applyInsect(a,{...cmd,id:'unknown'}),null);assert.ok(readBook(JSON.stringify(b)).ok);assert.equal(readBook('{"version":2,"entries":{}}').ok,false);
});
test('외형은 정해진 색만 고르고 품질은 기기 배율 상한을 넘지 않는다',()=>{
 const before=readLook(null),res=changeLook(before,{type:'look',coat:'blue',hair:'dark'});
 assert.deepEqual(res.look,{coat:'blue',hair:'dark'});assert.deepEqual(changeLook(res.look,res.inverse).look,before);assert.equal(changeLook(before,{type:'look',coat:'x',hair:'dark'}),null);assert.equal(pixelRatio(3,'light'),1);assert.equal(pixelRatio(3,'standard'),2);assert.equal(pixelRatio(.8,'light'),.8);
});
