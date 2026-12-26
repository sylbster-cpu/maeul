import test from 'node:test';
import assert from 'node:assert/strict';
import {FACILITIES,DESTINATIONS,BUG_SITES,BUG_SPOTS,BUG_WANDER,SPOT_CLEAR,pickBugSpot,BUG_LEAVE,BUG_APPEAR,leavePose,appearScale,catchNote,INSECTS,BUG_BEHAVIOR,CATCH_RADIUS,bugSpecies,nextAlert,fleeReason,canCatch,WATCH_RADIUS,watchSpot,emptyBook,readBook,bookPages,KIND_HINT,HABITAT_LABELS,applyInsect,inverseInsect,readLook,changeLook,pixelRatio} from '../src/village-life-rules.js';
import {inCommons,nearCommonSolid,areaAt,HABITATS,COMMON_PATHS,LINKS,MEADOW,BENCHES,BENCH_SEATS,BENCH_SEAT_Y} from '../src/commons.js';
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
 // 늘 있는 여덟 종은 서식처마다 둘이다. 철 따라 찾아오는 세 종(season 이 적힌 것. test/season-life.test.mjs)은 그 뒤에 있다
 const always=INSECTS.filter(i=>!i.season);
 assert.equal(always.length,8);assert.deepEqual(INSECTS.slice(0,8),always);for(const s of BUG_SITES)assert.equal(always.filter(i=>i.habitat===s.habitat).length,2);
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

test('초원 안내는 곤충을 놀라게 하지 않는 안전한 자리로 간다',()=>{const p=DESTINATIONS.find(d=>d.id==='meadow');const reach=Math.max(...Object.values(BUG_BEHAVIOR).map(k=>k.radius))+.62;/* 가장 넓은 경계 범위 + 곤충이 서식처에서 벗어나는 거리 */for(const b of Object.values(BUG_SPOTS).flat())assert.ok(Math.hypot(p.x-b.x,p.z-b.z)>reach,JSON.stringify(b));});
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

// 곤충이 나타나는 자리 여럿(2026-12-13 Claude). 자리를 더하거나 옮길 때 아래 조건을 지킨다
const allSpots=Object.entries(BUG_SPOTS).flatMap(([habitat,list])=>list.map(s=>({habitat,...s})));
const standable=(x,z)=>inCommons(x,z)&&!nearCommonSolid(x,z,.34);
test('서식처마다 곤충 자리가 셋 넘게 있고 서로 2.5칸 넘게 떨어져 있다',()=>{
  assert.deepEqual(Object.keys(BUG_SPOTS).sort(),Object.keys(HABITATS).sort());
  assert.deepEqual(BUG_SITES.map(s=>s.habitat),Object.keys(BUG_SPOTS));
  for(const [habitat,list] of Object.entries(BUG_SPOTS)){
    assert.ok(list.length>=3,habitat);assert.deepEqual({x:BUG_SITES.find(s=>s.habitat===habitat).x,z:BUG_SITES.find(s=>s.habitat===habitat).z},list[0]);
    for(const a of list)for(const b of list)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=2.5,habitat+JSON.stringify([a,b]));
  }
});
test('곤충 자리는 서식처 안쪽이고, 돌아다니는 범위에 막힌 것이 없고, 둘레에 설 곳이 있다',()=>{
  for(const s of allSpots){
    const H=HABITATS[s.habitat],at=JSON.stringify(s);
    assert.ok(Math.hypot(s.x-H.x,s.z-H.z)<=H.r-BUG_WANDER.x,'서식처 밖 '+at);
    // 돌아다니는 길(가장 넓은 나는 곤충의 타원)이 초원 안이고 막힌 것에 닿지 않는다(village-life.js 가 쓰는 여유 0.28)
    for(let i=0;i<32;i++){const t=i*Math.PI/16,x=s.x+BUG_WANDER.x*Math.sin(t),z=s.z+BUG_WANDER.z*Math.cos(t);
      assert.equal(areaAt(x,z),'meadow','초원 밖 '+at);assert.ok(!nearCommonSolid(x,z,.28),'막힌 곳 '+at);}
    // 잡는 거리(1.3칸) 안의 여덟 방향 가운데 여섯 넘게 설 수 있다: 뒤나 옆으로 돌아갈 길이 있다
    let stand=0;for(let i=0;i<8;i++){const t=i*Math.PI/4;if(standable(s.x+1.1*Math.sin(t),s.z+1.1*Math.cos(t)))stand++;}
    assert.ok(stand>=6,'설 곳 '+stand+' '+at);
  }
});
// 흙길을 그냥 걸어 지나갈 때 곁의 곤충이 달아났다는 알림(2.2칸 안에서만 뜬다)이 뜨지 않게 한다.
// 들머리(잇는 길이 초원과 맞닿는 변)에서는 가장 넓은 경계 범위 밖이어야, 들어서자마자 달아나 곳 이름 알림을 덮지 않는다
test('곤충 자리는 흙길과 초원 들머리에서 떨어져 있다',()=>{
  const seg=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.z-a[1])*dz)/l)):0;return Math.hypot(p.x-a[0]-t*dx,p.z-a[1]-t*dz);};
  const mouths=LINKS.flatMap(l=>[...(l.x1===MEADOW.x0?[[[l.x1,l.z0],[l.x1,l.z1]]]:[]),...(l.z0===MEADOW.z1&&l.x0>=MEADOW.x0?[[[l.x0,l.z0],[l.x1,l.z0]]]:[])]);
  assert.equal(mouths.length,2);
  const reach=Math.max(...Object.values(BUG_BEHAVIOR).map(k=>k.radius))+BUG_WANDER.x,told=2.2;/* village-life.js 의 flee 가 알리는 거리 */
  for(const s of allSpots){
    const path=Math.min(...COMMON_PATHS.flatMap(line=>line.slice(1).map((b,i)=>seg(s,line[i],b))));
    assert.ok(path>=told+BUG_WANDER.x+.08,'흙길에서 '+path.toFixed(2)+' '+JSON.stringify(s));
    for(const [a,b] of mouths)assert.ok(seg(s,a,b)>reach,'들머리 '+JSON.stringify(s));
  }
});
test('곤충 자리는 초원 안내 자리에서 걸어서 닿는다',()=>{
  // 반 칸 격자로 초원과 그 둘레를 훑는다(길찾기와 같은 판정: 걷는 땅이고 막힌 것에서 0.34 떨어짐)
  const start=DESTINATIONS.find(d=>d.id==='meadow'),key=(x,z)=>Math.round(x*2)+','+Math.round(z*2),seen=new Set([key(start.x,start.z)]),queue=[[start.x,start.z]];
  assert.ok(standable(start.x,start.z));
  while(queue.length){const [x,z]=queue.pop();for(const [dx,dz] of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){const nx=x+dx,nz=z+dz;if(nx<26||nx>66||nz<-42||nz>-14||seen.has(key(nx,nz))||!standable(nx,nz))continue;seen.add(key(nx,nz));queue.push([nx,nz]);}}
  for(const s of allSpots){let near=false;for(const k of seen){const [a,b]=k.split(',').map(Number);if(Math.hypot(a/2-s.x,b/2-s.z)<=1.1){near=true;break;}}assert.ok(near,JSON.stringify(s));}
});
test('다시 나타날 자리는 방금 있던 자리와 주인공 곁을 피한다',()=>{
  for(const [habitat,list] of Object.entries(BUG_SPOTS)){
    // 주인공이 멀리 있으면 방금 있던 자리만 빼고 나머지가 모두 나온다
    for(const current of list){
      const got=new Set();for(let i=0;i<300;i++){const s=pickBugSpot(habitat,{x:12,z:12.6},(i+.5)/300,current);assert.notEqual(s,current);assert.ok(list.includes(s));got.add(s);}
      assert.equal(got.size,list.length-1,habitat);
    }
    // 처음(방금 있던 자리 없음)에는 모든 자리가 나온다. 주인공 자리를 몰라도 고른다
    const first=new Set();for(let i=0;i<300;i++)first.add(pickBugSpot(habitat,null,(i+.5)/300));assert.equal(first.size,list.length,habitat);
    // 주인공이 어느 자리에 서 있어도 그 곁(SPOT_CLEAR 칸 안)에는 나타나지 않는다. 남는 자리가 없을 때만 가장 먼 자리
    for(const here of list)for(const current of [null,...list])for(let i=0;i<40;i++){
      const s=pickBugSpot(habitat,here,(i+.5)/40,current),open=list.filter(o=>o!==current&&Math.hypot(o.x-here.x,o.z-here.z)>=SPOT_CLEAR);
      if(open.length)assert.ok(open.includes(s),habitat+JSON.stringify([here,current,s]));
      else assert.equal(Math.hypot(s.x-here.x,s.z-here.z),Math.max(...list.map(o=>Math.hypot(o.x-here.x,o.z-here.z))));
    }
  }
  // 가장자리 값과 모르는 서식처
  assert.ok(pickBugSpot('flowers',null,0));assert.ok(pickBugSpot('flowers',null,.999999));assert.ok(pickBugSpot('flowers',null,1));assert.equal(pickBugSpot('nowhere',null,.5),null);
  assert.ok(SPOT_CLEAR>Math.max(...Object.values(BUG_BEHAVIOR).map(k=>k.radius)));
});

// 잡히거나 달아난 곤충의 떠나는 몸짓과 다시 나타나는 몸짓(2026-12-13 Claude). 그림에만 쓰는 값이다
test('떠나는 몸짓은 제자리 제 크기에서 시작해 멀어지며 사라진다',()=>{
  for(const why of Object.keys(BUG_LEAVE))for(const kind of ['fly','hop','crawl']){
    const at=k=>leavePose(why,kind,k),name=why+' '+kind;
    assert.deepEqual(at(0),{along:0,lift:0,scale:1},name);
    assert.ok(Math.abs(at(1).scale)<1e-9&&at(1).along>=.9,name);
    let prev=at(0);
    for(let i=1;i<=20;i++){const now=at(i/20);assert.ok(now.along>prev.along&&now.scale<prev.scale&&now.lift>=0&&now.scale>=0,name+' '+i);prev=now;}
    // 범위 밖 값과 숫자 아닌 값은 끝 자세로 다룬다
    assert.deepEqual(at(-1),at(0));assert.deepEqual(at(2),at(1));assert.deepEqual(at(NaN),at(1));
    // 움직임 줄이기: 제자리에서 작아지기만 한다
    for(const k of [0,.3,.7,1]){const calm=leavePose(why,kind,k,true);assert.equal(calm.along,0);assert.equal(calm.lift,0);assert.ok(Math.abs(calm.scale-(1-k))<1e-9);}
  }
  // 놓아주면 날아오르고, 기는 곤충이 달아날 때는 땅을 떠나지 않는다
  assert.ok(leavePose('release','crawl',1).lift>1);assert.equal(leavePose('flee','crawl',.5).lift,0);
  // 몸짓은 다시 나타나기까지의 가장 짧은 시간(20초)보다 훨씬 짧다
  for(const t of [...Object.values(BUG_LEAVE),BUG_APPEAR])assert.ok(t>0&&t<=1);
});
test('다시 나타날 때는 작게 시작해 제 크기가 되고, 움직임 줄이기에서는 바로 제 크기다',()=>{
  assert.equal(appearScale(0),0);assert.equal(appearScale(1),1);assert.equal(appearScale(5),1);assert.equal(appearScale(NaN),1);
  let prev=0;for(let i=1;i<=10;i++){const now=appearScale(i/10);assert.ok(now>prev&&now<=1);prev=now;}
  for(const k of [0,.5,1])assert.equal(appearScale(k,true),1);
});
test('잡은 것이 처음 만난 종인지, 가장 큰 기록인지 가른다',()=>{
  const cmd={type:'catch',id:'cabbage',size:3.5,day:'2026-12-13'},empty=emptyBook(),one=applyInsect(empty,cmd);
  assert.deepEqual(catchNote(empty,'cabbage',3.5),{first:true,best:false});
  assert.deepEqual(catchNote(one,'cabbage',3.6),{first:false,best:true});
  assert.deepEqual(catchNote(one,'cabbage',3.5),{first:false,best:false});
  assert.deepEqual(catchNote(one,'cabbage',3.1),{first:false,best:false});
  assert.deepEqual(catchNote(one,'swallow',7),{first:true,best:false});
  assert.deepEqual(catchNote(null,'cabbage',3),{first:true,best:false});
});
test('광장 벤치마다 앉는 자리와 그 앞에 설 칸이 있다',()=>{
 assert.equal(BENCH_SEATS.length,BENCHES.length);
 assert.equal(new Set(BENCH_SEATS.map(s=>s.id)).size,BENCH_SEATS.length);
 BENCH_SEATS.forEach((s,i)=>{
  const [x,z,face]=BENCHES[i];
  assert.deepEqual([s.id,s.x,s.z,s.face,s.y],['bench:'+i,x,z,face,BENCH_SEAT_Y]);
  // 앉는 자리는 벤치의 막힌 둘레 안이다(걸어서는 못 들어가고 올라앉아야 한다)
  assert.ok(nearCommonSolid(s.x,s.z,.34));
  assert.ok(s.stands.length>=2,s.id+' 설 칸 '+s.stands.length);
  for(const p of s.stands){
   assert.equal(areaAt(p.x,p.z),'plaza');
   assert.ok(!nearCommonSolid(p.x,p.z,.34),s.id+' 설 칸이 막힘');
   // 칸의 가운데이고(길 찾기가 칸 가운데로 걷는다), 벤치 앞쪽이고, 한 걸음 거리다
   assert.equal(p.x%1,.5);assert.equal(Math.abs(p.z%1),.5);
   const d=Math.hypot(p.x-s.x,p.z-s.z),front=((p.x-s.x)*Math.sin(face)+(p.z-s.z)*Math.cos(face))/d;
   assert.ok(d>=1.05&&d<=1.3,s.id+' 거리 '+d);assert.ok(front>.3,s.id+' 앞쪽 '+front);
  }
 });
});
test('곤충 도감: 서식처 넷 아래 늘 있는 두 종과 찾아오는 종, 만난 종만 이름과 기록을 낸다',()=>{
 const empty=bookPages(emptyBook());
 assert.deepEqual(empty.map(p=>p.habitat),['flowers','grass','rocks','grove']);
 assert.deepEqual(empty.map(p=>p.label),['꽃밭','키 큰 풀','바위 주변','작은 나무 군락']);
 // 늘 있는 두 종이 앞에 있고, 찾아오는 종이 있는 서식처(꽃밭, 키 큰 풀, 작은 나무 군락)에는 카드가 하나 더 있다
 assert.deepEqual(empty.map(p=>p.cards.length),[3,3,3,3]);
 for(const p of empty)for(const c of p.cards)assert.deepEqual(c,{found:false});
 // 일부만 만난 수첩: 만나지 못한 종은 이름·종 번호·드문 정도가 어디에도 없다
 const book={version:1,entries:{swallow:{count:3,best:8.1,first:'2026-12-13'},stag:{count:1,best:4.4,first:'2026-12-01'}}};
 const raw=JSON.stringify(book),pages=bookPages(book);
 assert.equal(JSON.stringify(book),raw,'읽기만 한다');
 const flowers=pages[0].cards,grove=pages[3].cards;
 assert.deepEqual(flowers[0],{found:false});
 assert.deepEqual(flowers[1],{found:true,id:'swallow',label:'호랑나비',hint:KIND_HINT.fly,when:'낮에 더 자주 보입니다',count:3,best:8.1,first:'2026.12.13'});
 assert.deepEqual(grove[1],{found:true,id:'stag',label:'사슴벌레',hint:KIND_HINT.crawl,when:'밤, 그리고 비나 눈이 올 때 더 자주 보입니다',count:1,best:4.4,first:'2026.12.01'});
 const text=JSON.stringify(pages);
 for(const sp of INSECTS)if(!book.entries[sp.id]){assert.ok(!text.includes(sp.label),sp.label);assert.ok(!text.includes('"'+sp.id+'"'),sp.id);}
 assert.ok(!text.includes('rare'));
 // 모두 만난 수첩
 const full=emptyBook();for(const sp of INSECTS)full.entries[sp.id]={count:2,best:sp.size,first:'2026-12-14'};
 const all=bookPages(full).flatMap(p=>p.cards);
 assert.equal(all.length,INSECTS.length);assert.ok(all.every(c=>c.found));
 // 카드의 차례: 서식처마다 늘 있는 두 종이 먼저, 찾아오는 종이 그 뒤
 assert.deepEqual(all.map(c=>c.id),['cabbage','swallow','sulphur','hopper','cricket','darter','ladybird','beetle','comma','dragonfly','stag','peacock']);
 // 잡으면 도감에 반영된다: 횟수와 가장 큰 기록은 바뀌고 처음 잡은 날은 남는다
 const a=applyInsect(emptyBook(),{type:'catch',id:'hopper',size:3.0,day:'2026-12-13'}),b=applyInsect(a,{type:'catch',id:'hopper',size:3.6,day:'2026-12-14'});
 assert.deepEqual(bookPages(b)[1].cards[0],{found:true,id:'hopper',label:'메뚜기',hint:KIND_HINT.hop,when:'새벽과 낮에 더 자주 보입니다',count:2,best:3.6,first:'2026.12.13'});
 // 기록이 없거나 깨진 값을 받아도 던지지 않는다
 assert.ok(bookPages(null).every(p=>p.cards.every(c=>!c.found)));
});
test('곤충 도감: 움직임 종류마다 다가가는 법이 있고 그림은 모든 종에 있다',async()=>{
 for(const sp of INSECTS){assert.ok(KIND_HINT[sp.kind]?.length>8,sp.id);assert.ok(HABITAT_LABELS[sp.habitat],sp.id);}
 const {INSECT_ART_IDS,drawInsectPortrait}=await import('../src/insect-art.js');
 assert.deepEqual([...INSECT_ART_IDS].sort(),INSECTS.map(s=>s.id).sort());
 // 캔버스를 쓸 수 없거나 모르는 종이면 던지지 않고 false
 assert.equal(drawInsectPortrait({getContext:()=>null,width:10,height:10},'stag'),false);
 assert.equal(drawInsectPortrait(null,'stag'),false);
 // 그리는 호출이 던지지 않는다(그리는 명령을 받아 주기만 하는 가짜 캔버스)
 const g=new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
 for(const id of INSECT_ART_IDS)assert.equal(drawInsectPortrait({getContext:()=>g,width:300,height:225},id),true,id);
 assert.equal(drawInsectPortrait({getContext:()=>g,width:300,height:225},'nothing'),false);
});

// ---- 시간대와 날씨에 따라 달라지는 곤충(2026-12-23, 14단계) ----
import {BUG_TIMES,BUG_RAIN,BUG_PHASES,PHASE_LABELS,bugShare,bugChance,bugBestPhases,bugLikesRain,bugOftenNow,bugWhen,bugNowNote,bugsToTurn,bugStamp,BUG_TURN_FAR} from '../src/village-life-rules.js';
import {daylight,PHASE_NAMES,PHASE_LABELS as DAY_LABELS} from '../src/daylight.js';
import {WEATHERS} from '../src/weather.js';
const batchim=word=>{const c=word.charCodeAt(word.length-1)-0xac00;return c>=0&&c<=11171&&c%28!==0;};
test('때에 따른 곤충: 시간대 이름은 빛의 시간대와 같고, 서식처마다 네 시간대의 몫이 있다',()=>{
 assert.deepEqual([...BUG_PHASES],[...PHASE_NAMES]);assert.deepEqual({...PHASE_LABELS},{...DAY_LABELS});
 for(const h of [0,3,6,6.9,9,12,17,18,19,22,23.9])assert.ok(BUG_PHASES.includes(daylight(h).name),String(h));
 assert.deepEqual(Object.keys(BUG_TIMES).sort(),[...new Set(INSECTS.map(i=>i.habitat))].sort());
 for(const times of Object.values(BUG_TIMES))assert.deepEqual(Object.keys(times).sort(),[...BUG_PHASES].sort());
 for(const h of Object.keys(BUG_RAIN))assert.ok(BUG_TIMES[h],h);
 // 화면 글의 조사가 기대는 것: 곤충 이름은 받침 없이, 시간대 이름은 받침으로 끝난다
 for(const s of INSECTS)assert.equal(batchim(s.label),false,s.label);
 for(const l of Object.values(PHASE_LABELS))assert.equal(batchim(l),true,l);
});
test('때에 따른 곤충: 어느 때 어느 날씨에도 늘 있는 종이 모두 나온다. 흔한 종은 20% 이상, 드문 종은 15%~30%다',()=>{
 for(const weather of WEATHERS)for(const phase of BUG_PHASES)for(const habitat of Object.keys(BUG_TIMES)){
  const pair=INSECTS.filter(i=>i.habitat===habitat&&!i.season);
  assert.ok(Math.abs(bugChance(pair[0].id,phase,weather)+bugChance(pair[1].id,phase,weather)-1)<1e-9,habitat+phase);
  for(const s of pair){const c=bugChance(s.id,phase,weather);
   if(s.rare)assert.ok(c>=.15-1e-9&&c<=.30+1e-9,s.label+phase+weather+c);
   else assert.ok(c>=.20-1e-9,s.label+phase+weather+c);}
 }
 assert.equal(bugChance('nothing','day'),0);assert.equal(bugChance('cricket','noon'),0);
 for(const bad of ['toString','constructor','__proto__',undefined,null]){assert.equal(bugShare(bad,'day'),null);assert.equal(bugShare('grass',bad),null);assert.equal(bugChance(bad,'day'),0);}
 // 시간대의 길이로 고르게 본 드문 종의 몫이 전(20%)에서 크게 벗어나지 않는다
 for(const [id,habitat] of [['swallow','flowers'],['beetle','rocks']]){let sum=0,n=0;for(let h=0;h<24;h+=.05){sum+=BUG_TIMES[habitat][daylight(h).name];n++;}
  assert.ok(sum/n>=.15&&sum/n<=.22,id+(sum/n));}
});
test('때에 따른 곤충: 고르는 몫이 시간대를 따르고, 시간대를 주지 않으면 전과 같다',()=>{
 for(const phase of BUG_PHASES)for(const [habitat,times] of Object.entries(BUG_TIMES)){
  const pair=INSECTS.filter(i=>i.habitat===habitat&&!i.season),cut=times[phase];
  assert.equal(bugSpecies(habitat,cut-.001,phase),pair[1],habitat+phase);
  assert.equal(bugSpecies(habitat,cut,phase),pair[0],'주사위가 몫과 꼭 같으면 첫째 종 '+habitat+phase);
  assert.equal(bugSpecies(habitat,cut+.001,phase),pair[0],habitat+phase);
  assert.equal(bugSpecies(habitat,0,phase),pair[1]);assert.equal(bugSpecies(habitat,.999,phase),pair[0]);
  assert.equal(bugSpecies(habitat,cut-.001,phase,'clear'),pair[1]);
 }
 // 밤의 풀밭에는 귀뚜라미가, 낮의 풀밭에는 메뚜기가 더 자주 나온다
 assert.equal(bugSpecies('grass',.5,'night').id,'cricket');assert.equal(bugSpecies('grass',.5,'day').id,'hopper');
 assert.equal(bugSpecies('grove',.5,'night').id,'stag');assert.equal(bugSpecies('grove',.5,'day').id,'dragonfly');
 // 시간대가 없거나 모르는 이름이면 전의 고르기 그대로(드문 종 20%, 나머지 반반. 주사위와 종의 대응도 전과 같다)
 for(const phase of [undefined,null,'','noon','toString']){
  assert.equal(bugSpecies('flowers',.19,phase).id,'swallow');assert.equal(bugSpecies('flowers',.21,phase).id,'cabbage');
  assert.equal(bugSpecies('grass',.49,phase).id,'hopper');assert.equal(bugSpecies('grass',.51,phase).id,'cricket');
  assert.equal(bugSpecies('grove',.49,phase,'rain').id,'dragonfly');
 }
 assert.equal(bugSpecies('nowhere',.5,'day'),null);assert.equal(bugSpecies('toString',.5,'day'),null);
});
test('때에 따른 곤충: 비가 오면 바위의 비단벌레와 나무 군락의 사슴벌레가 더 자주 나온다',()=>{
 for(const phase of BUG_PHASES){
  assert.ok(Math.abs(bugShare('rocks',phase,'rain')-Math.max(BUG_TIMES.rocks[phase],.30))<1e-9);
  assert.ok(Math.abs(bugShare('grove',phase,'rain')-Math.max(BUG_TIMES.grove[phase],.65))<1e-9);
  assert.equal(bugShare('flowers',phase,'rain'),BUG_TIMES.flowers[phase]);assert.equal(bugShare('grass',phase,'rain'),BUG_TIMES.grass[phase]);
  for(const w of ['clear',undefined,'snow'])assert.equal(bugShare('rocks',phase,w),BUG_TIMES.rocks[phase]);
 }
 // 같은 주사위라도 낮에 비가 오면 사슴벌레와 비단벌레가 나온다
 assert.equal(bugSpecies('grove',.5,'day','clear').id,'dragonfly');assert.equal(bugSpecies('grove',.5,'day','rain').id,'stag');
 assert.equal(bugSpecies('rocks',.22,'day','clear').id,'ladybird');assert.equal(bugSpecies('rocks',.22,'day','rain').id,'beetle');
 assert.deepEqual(INSECTS.filter(s=>bugLikesRain(s.id)).map(s=>s.id),['beetle','stag']);assert.equal(bugLikesRain('nothing'),false);
});
test('때에 따른 곤충: 수첩에 적는 자주 보이는 때',()=>{
 assert.deepEqual(Object.fromEntries(INSECTS.map(s=>[s.id,bugWhen(s.id)])),{
  cabbage:'때를 가리지 않고 보입니다',swallow:'낮에 더 자주 보입니다',hopper:'새벽과 낮에 더 자주 보입니다',cricket:'저녁과 밤에 더 자주 보입니다',
  ladybird:'때를 가리지 않고 보입니다',beetle:'새벽과 저녁, 그리고 비나 눈이 올 때 더 자주 보입니다',dragonfly:'낮에 더 자주 보입니다',stag:'밤, 그리고 비나 눈이 올 때 더 자주 보입니다',
  sulphur:'봄에만 보입니다',peacock:'여름에만 보입니다',darter:'가을에만 보입니다',comma:'겨울에만 보입니다'});
 // 어느 시간대에도 더 자주 보이는 종이 있다(언제 와도 그때의 볼거리가 있다)
 for(const phase of BUG_PHASES)assert.ok(INSECTS.some(s=>bugBestPhases(s.id).includes(phase)),phase);
 assert.deepEqual(bugBestPhases('nothing'),[]);
});
test('때에 따른 곤충: 지금 자주 보이는 곤충을 알리되 만나지 못한 종의 이름은 알리지 않는다',()=>{
 const met=ids=>({version:1,entries:Object.fromEntries(ids.map(id=>[id,{count:1,best:1,first:'2026-12-23'}]))});
 assert.equal(bugNowNote('night',emptyBook()),'지금은 밤입니다. 아직 만나지 못한 곤충 2종이 더 자주 보입니다.');
 assert.equal(bugNowNote('night',met(['cricket'])),'지금은 밤입니다. 귀뚜라미, 아직 만나지 못한 곤충 1종이 더 자주 보입니다.');
 assert.equal(bugNowNote('night',met(['cricket','stag','hopper'])),'지금은 밤입니다. 귀뚜라미, 사슴벌레가 더 자주 보입니다.');
 assert.equal(bugNowNote('day',met(INSECTS.map(i=>i.id))),'지금은 낮입니다. 호랑나비, 메뚜기, 잠자리가 더 자주 보입니다.');
 assert.equal(bugNowNote('dawn',null),'지금은 새벽입니다. 아직 만나지 못한 곤충 2종이 더 자주 보입니다.');
 assert.equal(bugNowNote('day',met(INSECTS.map(i=>i.id)),'rain'),'지금은 비 오는 낮입니다. 호랑나비, 메뚜기, 비단벌레, 사슴벌레가 더 자주 보입니다.');
 assert.equal(bugNowNote('night',emptyBook(),'rain'),'지금은 비 오는 밤입니다. 아직 만나지 못한 곤충 3종이 더 자주 보입니다.');
 assert.equal(bugNowNote('night',met(['stag']),'clear'),bugNowNote('night',met(['stag'])));
 // 알리는 종은 지금의 실제 몫으로 고른다: 비 오는 낮에는 잠자리가 사슴벌레에게 몫을 내주므로 알리지 않는다
 assert.equal(bugOftenNow('dragonfly','day','clear'),true);assert.equal(bugOftenNow('dragonfly','day','rain'),false);
 assert.equal(bugOftenNow('stag','day','clear'),false);assert.equal(bugOftenNow('stag','day','rain'),true);assert.equal(bugOftenNow('stag','night'),true);
 assert.equal(bugOftenNow('beetle','night','clear'),false);assert.equal(bugOftenNow('beetle','night','rain'),true);
 assert.equal(bugOftenNow('cabbage','day','rain'),false);assert.equal(bugOftenNow('ladybird','day','rain'),false);assert.equal(bugOftenNow('nothing','day'),false);
 // 알리는 종마다 지금의 몫이 그 종의 하루 가운데 가장 작은 몫보다 크다(틀린 알림이 없다)
 for(const weather of WEATHERS)for(const phase of BUG_PHASES)for(const s of INSECTS)if(bugOftenNow(s.id,phase,weather))
  assert.ok(bugChance(s.id,phase,weather)>Math.min(...BUG_PHASES.map(p=>bugChance(s.id,p)))+1e-9,s.label+phase+weather);
 for(const weather of WEATHERS)for(const phase of BUG_PHASES){const text=bugNowNote(phase,emptyBook(),weather);for(const s of INSECTS)assert.ok(!text.includes(s.label),phase+s.label);}
 assert.equal(bugNowNote('noon',emptyBook()),'');assert.equal(bugNowNote(undefined,emptyBook()),'');
});
test('때에 따른 곤충: 고른 때가 지금과 다른 곤충 가운데 멀리 있는 것만 다시 고른다. 고른 곤충, 가까운 곤충, 떠나는 중이거나 쉬는 곤충은 그대로 둔다',()=>{
 const me={x:0,z:0},far=BUG_TURN_FAR+1,old=bugStamp('dusk','clear'),now=bugStamp('night','clear');
 assert.notEqual(old,now);assert.notEqual(bugStamp('night','rain'),now);
 const bugs=[{x:far,z:0,stamp:old},{x:2,z:0,stamp:old},{x:far,z:0,stamp:old,leave:{why:'flee',t:0}},{x:far,z:0,stamp:old,cooldown:12},{x:0,z:far,stamp:old},{x:BUG_TURN_FAR,z:0,stamp:old},{x:far,z:far,stamp:now}];
 assert.deepEqual(bugsToTurn(bugs,bugs[4],me,now),[0],'멀리 있고 고르지 않은 것만');
 assert.deepEqual(bugsToTurn(bugs,null,me,now),[0,4]);
 assert.deepEqual(bugsToTurn(bugs,null,null,now),[0,1,4,5],'집 안에 있을 때는 거리를 보지 않는다');
 // 가까이 있어 그대로 둔 곤충은 주민이 멀어진 뒤의 확인에서 다시 골라진다
 assert.deepEqual(bugsToTurn(bugs,null,{x:-20,z:0},now),[0,1,4,5]);
 // 이미 지금의 몫으로 고른 곤충은 다시 고르지 않는다
 assert.deepEqual(bugsToTurn(bugs.map(b=>({...b,stamp:now})),null,null,now),[]);
 assert.deepEqual(bugsToTurn([],null,me,now),[]);assert.deepEqual(bugsToTurn([null],null,me,now),[]);
});

// ---- 연못가 개구리 (14단계, 2026-12-23) ----
test('개구리: 비가 오면 셋, 맑은 저녁과 밤에는 둘, 새벽에는 하나, 맑은 낮에는 없다',async()=>{
 const {frogCount,frogSpots,FROG_MAX,FROG_ANGLES,FROG_FLEE,FROG_BACK}=await import('../src/village-life-rules.js');
 const {POND}=await import('../src/parts.js'),{waterAt}=await import('../src/fishing.js');
 assert.deepEqual(['dawn','day','dusk','night'].map(p=>frogCount(p,'clear')),[1,0,2,2]);
 for(const p of ['dawn','day','dusk','night',undefined,'nothing'])assert.equal(frogCount(p,'rain'),FROG_MAX);
 assert.equal(frogCount('day'),0);assert.equal(frogCount(undefined),0);assert.equal(frogCount('toString','clear'),0);
 const spots=frogSpots(POND);
 assert.equal(spots.length,FROG_MAX);assert.equal(FROG_ANGLES.length,FROG_MAX);
 for(const s of spots){
  const r=Math.hypot((s.x-POND.x)/POND.rx,(s.z-POND.z)/POND.rz);
  assert.ok(r>1.05&&r<1.25,`물 밖의 연못가 ${r}`);
  assert.equal(waterAt(s.x,s.z),null,'앉는 자리는 물이 아니다');
 }
 // 서로 한 마리씩 따로 놀라게 떨어져 있다. 달아나는 거리는 다시 나오는 거리보다 짧다
 for(let i=0;i<spots.length;i++)for(let j=i+1;j<spots.length;j++)assert.ok(Math.hypot(spots[i].x-spots[j].x,spots[i].z-spots[j].z)>FROG_FLEE,`${i} ${j}`);
 assert.ok(FROG_FLEE<FROG_BACK);
});
test('개구리: 가까이 가면 뛰어들고, 멀어진 뒤 쉬고 나서 다시 나온다',async()=>{
 const {frogStep,newFrog,FROG_FLEE,FROG_BACK,FROG_REST,FROG_JUMP,FROG_RISE}=await import('../src/village-life-rules.js');
 const f=newFrog(true);
 assert.equal(f.state,'sit');
 assert.equal(frogStep(f,.016,true,FROG_FLEE+.1),null);assert.equal(f.state,'sit');
 assert.equal(frogStep(f,.016,true,null),null);assert.equal(f.state,'sit','주민이 마당에 없으면 그대로 앉아 있다');
 assert.equal(frogStep(f,.016,true,FROG_FLEE-.1),null);assert.equal(f.state,'jump');assert.equal(f.t,0);
 // 뛰는 동안에는 다시 놀라지 않고, 물에 닿는 화면에 한 번만 'plop'을 알린다
 let events=[];for(let i=0;i<60;i++){const e=frogStep(f,.016,true,.2);if(e)events.push(e);}
 assert.deepEqual(events,['plop']);assert.equal(f.state,'away');
 // 곁에 서 있으면 아무리 기다려도 나오지 않는다
 for(let i=0;i<2000;i++)assert.equal(frogStep(f,.05,true,FROG_BACK-.1),null);
 assert.equal(f.state,'away');
 // 멀어지면 나온다(이미 충분히 쉬었다)
 assert.equal(frogStep(f,.05,true,FROG_BACK+.1),'rise');assert.equal(f.state,'sit');assert.equal(f.t,0);
 // 나와 있을 때가 아니게 되면 멀리 있어도 물로 들어가고, 다시 나오지 않는다
 frogStep(f,.05,false,20);assert.equal(f.state,'jump');
 events=[];for(let i=0;i<4000;i++){const e=frogStep(f,.05,false,20);if(e)events.push(e);}
 assert.deepEqual(events,['plop']);assert.equal(f.state,'away');
 // 다시 나올 때가 되어도 쉬는 시간(FROG_REST)을 채워야 나온다
 const g=newFrog(true);frogStep(g,.016,true,.1);while(g.state==='jump')frogStep(g,.05,true,.1);
 let waited=0;while(g.state==='away'&&waited<60){frogStep(g,.05,true,30);waited+=.05;}
 assert.ok(Math.abs(waited-FROG_REST)<.11,String(waited));
 // 처음에 나와 있지 않은 개구리는 때가 되면 바로 나올 수 있다
 const h=newFrog(false);assert.equal(h.state,'away');assert.equal(frogStep(h,.016,true,30),'rise');
 // 잘못된 시간과 거리에도 상태가 깨지지 않는다
 const k=newFrog(true);for(const dt of [NaN,-1,Infinity,0])frogStep(k,dt,true,NaN);
 assert.equal(k.state,'sit');assert.ok(Number.isFinite(k.t));
 assert.ok(FROG_JUMP>0&&FROG_RISE>0);
});

// ---- 숲의 다람쥐 (14단계, 2026-12-23) ----
test('다람쥐: 맑은 낮에는 둘, 맑은 새벽과 저녁에는 하나, 밤과 비 오는 때에는 없다(개구리와 반대다)',async()=>{
 const {squirrelCount,squirrelRank,frogCount,SQUIRREL_SPOTS,SQUIRREL_MAX,SQUIRREL_FLEE,SQUIRREL_BACK}=await import('../src/village-life-rules.js');
 const {TREES,TREE_RADIUS}=await import('../src/parts.js'),{GATHER_SPOTS,FOREST_SITES,FOREST_PATHS,inForest,trailNearest}=await import('../src/forest.js');
 assert.deepEqual(['dawn','day','dusk','night'].map(p=>squirrelCount(p,'clear')),[1,2,1,0]);
 for(const p of ['dawn','day','dusk','night',undefined,'toString'])assert.equal(squirrelCount(p,'rain'),0);
 assert.equal(squirrelCount('day'),2);assert.equal(squirrelCount(undefined),0);assert.equal(squirrelCount('toString','clear'),0);
 // 어느 때 어느 날씨에도 개구리나 다람쥐 가운데 하나는 나와 있고, 나오는 때가 서로 다르다
 for(const p of ['dawn','day','dusk','night'])for(const w of ['clear','rain'])assert.ok(squirrelCount(p,w)+frogCount(p,w)>0,p+w);
 assert.ok(squirrelCount('day','clear')>frogCount('day','clear'));assert.ok(frogCount('night','clear')>squirrelCount('night','clear'));
 assert.equal(SQUIRREL_SPOTS.length,SQUIRREL_MAX);
 for(const s of SQUIRREL_SPOTS){
  assert.ok(inForest(s),'숲 안이다');
  assert.ok(TREES.some(([x,z])=>x===s.tree[0]&&z===s.tree[1]),'올라가는 나무가 실제로 있다');
  const d=Math.hypot(s.x-s.tree[0],s.z-s.tree[1]);
  assert.ok(d>TREE_RADIUS+.3&&d<1.6,`줄기 곁 ${d}`);
  for(const [x,z] of TREES)assert.ok(Math.hypot(s.x-x,s.z-z)>TREE_RADIUS+.3,'줄기 속이 아니다');
  for(const g of GATHER_SPOTS)assert.ok(Math.hypot(s.x-g.x,s.z-g.z)>1.5,'주울 거리와 떨어져 있다');
  for(const g of FOREST_SITES)assert.ok(Math.hypot(s.x-g.x,s.z-g.z)>2,'오늘의 발견 자리와 떨어져 있다');
  // 지나가기만 해서는 놀라지 않는다: 숲의 길 가운데선, 숲 공터의 도착 자리, 쉼터로 가는 숲길이 달아나는 거리 밖이다
  const line=Math.min(...FOREST_PATHS.map(([cx,cz,w,d])=>w>d?Math.hypot(Math.max(0,Math.abs(s.x-cx)-w/2),s.z-cz):Math.hypot(s.x-cx,Math.max(0,Math.abs(s.z-cz)-d/2))));
  assert.ok(line>SQUIRREL_FLEE+.15,`길 가운데선에서 ${line.toFixed(2)}칸`);
  assert.ok(line<4,'길에서 보이는 거리다');
  assert.ok(Math.hypot(s.x+8.5,s.z+3.5)>3,'숲 공터의 도착 자리에서 멀다');
  assert.ok(trailNearest(s.x,s.z).d>3,'쉼터로 가는 숲길에서 멀다');
 }
 for(let i=0;i<SQUIRREL_SPOTS.length;i++)for(let j=i+1;j<SQUIRREL_SPOTS.length;j++)assert.ok(Math.hypot(SQUIRREL_SPOTS[i].x-SQUIRREL_SPOTS[j].x,SQUIRREL_SPOTS[i].z-SQUIRREL_SPOTS[j].z)>SQUIRREL_FLEE,`${i} ${j}`);
 assert.ok(SQUIRREL_FLEE<SQUIRREL_BACK);
 // 날마다 나오는 자리가 돌아간다: 어느 날에도 차례는 0·1·2 가 하나씩이고, 사흘이면 모든 자리가 첫째 차례를 한 번씩 맡는다
 for(const day of [0,1,2,20810,-1,-7]){assert.deepEqual([0,1,2].map(i=>squirrelRank(i,day)).sort(),[0,1,2],String(day));}
 assert.deepEqual([0,1,2].map(d=>[0,1,2].findIndex(i=>squirrelRank(i,d)===0)).sort(),[0,1,2]);
 assert.deepEqual([0,1,2].map(i=>squirrelRank(i,NaN)),[0,1,2]);assert.equal(squirrelRank(0,3.7),squirrelRank(0,3));
});
test('다람쥐와 개구리는 같은 걸음 규칙을 쓴다: 달아나고, 쉬고, 멀어지면 돌아온다',async()=>{
 const {critterStep,squirrelStep,newSquirrel,frogStep,newFrog,SQUIRREL_WAYS,SQUIRREL_FLEE,SQUIRREL_BACK,SQUIRREL_REST,SQUIRREL_RUN,FROG_FLEE}=await import('../src/village-life-rules.js');
 const s=newSquirrel(true);
 assert.equal(squirrelStep(s,.016,true,SQUIRREL_FLEE+.1),null);assert.equal(s.state,'sit');
 squirrelStep(s,.016,true,SQUIRREL_FLEE-.1);assert.equal(s.state,'jump');
 let events=[];for(let i=0;i<80;i++){const e=squirrelStep(s,.016,true,.5);if(e)events.push(e);}
 assert.deepEqual(events,['plop']);assert.equal(s.state,'away');
 for(let i=0;i<1000;i++)squirrelStep(s,.05,true,SQUIRREL_BACK-.1);assert.equal(s.state,'away');
 assert.equal(squirrelStep(s,.05,true,SQUIRREL_BACK+.1),'rise');
 squirrelStep(s,.05,false,30);assert.equal(s.state,'jump','나와 있을 때가 아니면 멀리 있어도 들어간다');
 // 다람쥐는 개구리보다 멀리서 놀란다. 개구리의 걸음은 전과 같다
 assert.ok(SQUIRREL_FLEE>FROG_FLEE);
 const f=newFrog(true),c=newFrog(true);
 for(const [dt,want,dist] of [[.016,true,3],[.016,true,1],[.3,true,1],[.3,true,1],[5,true,9],[6,true,9],[.1,false,9],[1,false,9]]){
  assert.equal(frogStep(f,dt,want,dist),critterStep(c,dt,want,dist,{flee:1.7,back:4.5,rest:10,jump:.55}));assert.deepEqual(f,c);
 }
 assert.equal(SQUIRREL_WAYS.jump,SQUIRREL_RUN);assert.equal(SQUIRREL_WAYS.rest,SQUIRREL_REST);
 assert.equal(newSquirrel(false).state,'away');
});
test('초원 밖에서 곤충을 누르면 놀라지 않을 만큼 떨어진 초원 안의 자리로 간다',()=>{
 const open=(x,z)=>areaAt(x,z)==='meadow'&&!nearCommonSolid(x,z,.34);
 for(const b of Object.values(BUG_SPOTS).flat())for(const from of [{x:26,z:-26},{x:46,z:-8},{x:12,z:-26},{x:34,z:-46}]){
  const to=watchSpot(b,from,open);assert.ok(to&&open(to.x,to.z),JSON.stringify(b));
  const d=Math.hypot(to.x-b.x,to.z-b.z);assert.ok(Math.abs(d-WATCH_RADIUS)<1e-9);assert.ok(d>BUG_BEHAVIOR.fly.radius&&d<6); // 「가까운 곤충 찾기」는 6칸까지 본다
 }
 assert.equal(watchSpot({x:0,z:0},{x:9,z:9},()=>false),null);
});
