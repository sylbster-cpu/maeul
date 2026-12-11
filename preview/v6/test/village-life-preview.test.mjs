import test from 'node:test';
import assert from 'node:assert/strict';
import {FACILITIES,DESTINATIONS,BUG_SITES,INSECTS,BUG_BEHAVIOR,CATCH_RADIUS,bugSpecies,nextAlert,fleeReason,canCatch,emptyBook,readBook,applyInsect,inverseInsect,readLook,changeLook,pixelRatio} from '../src/village-life-rules.js';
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
 assert.ok(nextAlert(0,.3,{distance:1.5,speed:5,sneak:false,kind:'fly'})>.45);
 assert.ok(nextAlert(.6,.4,{distance:1,speed:0,sneak:true,kind:'fly'})<.2);
 assert.ok(nextAlert(.6,.3,{distance:1.5,speed:2,sneak:true,front:true,kind:'hop'})>.6);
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

test('초원 안내는 곤충을 놀라게 하지 않는 안전한 자리로 간다',()=>{const p=DESTINATIONS.find(d=>d.id==='meadow');const reach=Math.max(...Object.values(BUG_BEHAVIOR).map(k=>k.radius))+.62;/* 가장 넓은 경계 범위 + 곤충이 서식처에서 벗어나는 거리 */for(const b of BUG_SITES)assert.ok(Math.hypot(p.x-b.x,p.z-b.z)>reach,JSON.stringify(b));});
test('곤충의 행동별 민감도가 다르고 희귀 출현률 평균은 10%다',()=>{const d={distance:1.5,speed:2.6,sneak:true,front:true};assert.ok(nextAlert(0,.4,{...d,kind:'hop'})>nextAlert(0,.4,{...d,kind:'fly'}));assert.ok(nextAlert(0,.4,{...d,kind:'fly'})>nextAlert(0,.4,{...d,kind:'crawl'}));let rare=0;for(const b of BUG_SITES)for(let i=0;i<100;i++)if(bugSpecies(b.habitat,(i+.5)/100).rare)rare++;assert.equal(rare,40);});
test('Object.hasOwn 없는 환경에서도 외형 저장과 변경이 된다',()=>{const old=Object.hasOwn;try{Object.hasOwn=undefined;assert.deepEqual(readLook('{"version":1,"coat":"blue","hair":"dark"}'),{coat:'blue',hair:'dark'});assert.ok(changeLook(readLook(null),{type:'look',coat:'blue',hair:'dark'}));assert.equal(changeLook(readLook(null),{type:'look',coat:'constructor',hair:'dark'}),null);}finally{Object.hasOwn=old;}});

// 종류마다 통하는 방법이 다르다(2026-12-11 Claude 검토: 지난 판은 살금살금 단추 하나로 갈렸고, 그다음 판은 어떻게 가도 잡혔다).
// 7칸 밖에서 곧게 걸어 잡는 거리 바로 안까지 간다. 화면 속도가 달라도(초당 60·30·20장) 결과가 같아야 한다
function approach(kind,speed,sneak,front,dt,stopAt=CATCH_RADIUS-.05){
  let alert=0,d=7;
  while(d>stopAt){d-=speed*dt;alert=nextAlert(alert,dt,{distance:d,speed,sneak,front,kind});if(alert>=1)return {fled:true,why:fleeReason({distance:d,speed,front,kind}),d};}
  return {fled:false,alert,catchable:alert<BUG_BEHAVIOR[kind].limit};
}
test('곤충마다 통하는 접근 방법이 다르다',()=>{
  const WALK=5.2,SNEAK=2.6;
  for(const dt of [1/60,1/30,.05]){
    // 나는 곤충: 보통 걸음이면 달아나고, 살금살금이면 어느 쪽에서든 잡는다
    for(const front of [false,true]){
      const walk=approach('fly',WALK,false,front,dt);assert.ok(walk.fled&&walk.why==='fast',JSON.stringify({dt,front,walk}));
      assert.ok(approach('fly',SNEAK,true,front,dt).catchable,'fly sneak '+front);
    }
    // 뛰는 곤충: 살금살금이어도 정면이면 달아난다
    assert.ok(approach('hop',WALK,false,false,dt).fled);
    const face=approach('hop',SNEAK,true,true,dt);assert.ok(face.fled&&face.why==='front',JSON.stringify(face));
    assert.ok(approach('hop',SNEAK,true,false,dt).catchable);
    // 기는 곤충: 보통 걸음으로 가도 잡지만, 바짝 지나치면 달아난다
    for(const front of [false,true])for(const [speed,sneak] of [[WALK,false],[SNEAK,true]])assert.ok(approach('crawl',speed,sneak,front,dt).catchable,'crawl '+speed+front);
    const over=approach('crawl',WALK,false,false,dt,.2);assert.ok(over.fled&&over.why==='close',JSON.stringify(over));
    assert.ok(!approach('crawl',SNEAK,true,false,dt,.2).fled);
  }
});
test('조금 가고 멈추기를 되풀이하면 보통 걸음으로도 나는 곤충에게 다가갈 수 있다',()=>{
  let alert=0,d=7,t=0;const dt=1/60;
  while(d>CATCH_RADIUS-.05){const walking=(t%.47)<.12;if(walking)d-=5.2*dt;alert=nextAlert(alert,dt,{distance:d,speed:walking?5.2:0,kind:'fly'});t+=dt;assert.ok(alert<1,'d='+d);}
  assert.ok(alert<BUG_BEHAVIOR.fly.limit);
});
test('멈추면 어느 종류든 경계가 가라앉는다',()=>{
  for(const kind of ['fly','hop','crawl'])assert.ok(nextAlert(.9,.6,{distance:1.2,speed:0,kind})<.3,kind);
});
