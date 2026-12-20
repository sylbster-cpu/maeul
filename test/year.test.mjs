import {createCharacter} from '../src/character.js';
import {createStore} from '../src/state.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startYear, calendar, sites, apply, inverseOf, motifs, choices } from '../src/year-rules.js';
import { yearArrival, nearCommonSolid, inCommons } from '../src/commons.js';
import { SEED_SPOTS } from '../src/farming.js';

function run(){
  let s=startYear();
  return {
    get state(){return s;},
    act(site,id,records){
      const before=s, original=structuredClone(s);
      s=apply(s,{site,id},records);
      assert.notEqual(s,before,site+' '+id);
      assert.deepEqual(before,original);
      assert.equal(apply(s,inverseOf(before,s)),before);
      assert.ok(Object.values(s.bag).every(n=>n>=0));
    },
    refuse(site,id){assert.equal(apply(s,{site,id}),s);},
  };
}
test('사계절 장소는 씨앗을 가리지 않고 앞에 설 수 있다',()=>{
  for(const [id,[,x,z]] of Object.entries(sites)){
    if(id==='boat')continue;
    assert.deepEqual(yearArrival({x,z}),{x,z:z+2});
    assert.deepEqual(yearArrival({x,z:z+2}),{x,z:z+2});
    assert.ok(inCommons(x,z+2)&&!nearCommonSolid(x,z+2,.34),id);
    assert.ok(SEED_SPOTS.every(p=>Math.hypot(p.x-x,p.z-z)>1.92),id);
  }
});
test('수첩 선물은 한 번만 받고 없는 물품은 팔지 않는다',()=>{
  const g=run();
  g.refuse('market','farm');g.refuse('market','buy-wool');
  g.refuse('market','sell-honey');g.refuse('__proto__','pick');
  for(const id of ['farm','fish','forest']){
    const records={[id]:true};
    g.act('market',id,records);
    assert.equal(apply(g.state,{site:'market',id},records),g.state);
  }
  g.act('shop','pie');g.act('market','help');g.refuse('market','help');
  assert.equal(g.state.friends.단이,1);
  assert.equal(g.state.bag.coin,16);
});
test('돌보기와 바구니 효과, 시세와 제작 비용',()=>{
  const g=run();
  g.act('hive','care');g.refuse('hive','care');g.act('hive','pick');
  assert.equal(g.state.bag.honey,3);
  g.act('market','sell-honey');assert.equal(g.state.bag.coin,8);
  g.act('ranch','care');g.act('ranch','pick');g.act('shop','basket');
  g.refuse('shop','basket');g.act('ranch','pick');
  assert.equal(g.state.bag.wool,2);assert.equal(g.state.bag.coin,2);
});
test('동굴과 섬의 체력과 전리품은 독립적이며 귀환할 때 한 번만 받는다',()=>{
  const g=run();g.act('cave','start');g.act('boat','start');g.act('cave','deep');
  g.refuse('cave','easy');g.refuse('cave','eat');g.act('boat','deep');
  assert.equal(g.state.trips.boat.hp,1);assert.equal(g.state.bag.pearl,undefined);
  g.act('cave','end');g.refuse('cave','end');g.act('boat','end');
  g.act('shop','lamp');g.act('fair','light');g.refuse('fair','light');
  assert.equal(g.state.bag.crystal,3);assert.ok(g.state.lit);
});
test('밧줄과 간식을 이용한 탐험도 세 구간에서 끝난다',()=>{
  const g=run();
  for(let i=0;i<3;i++)g.act('ranch','pick');
  g.act('shop','cloth');g.act('shop','rope');g.act('hive','pick');g.act('orchard','pick');g.act('shop','pie');
  g.act('cave','start');assert.equal(g.state.trips.cave.hp,5);
  for(const a of ['deep','eat','deep','easy'])g.act('cave',a);
  assert.deepEqual(choices(g.state,'cave').map(a=>a.id),['end']);
  g.act('cave','end');assert.equal(g.state.bag.crystal,9);assert.equal(g.state.bag.coin,3);
});
test('네 축제와 가락을 모두 마치면 연말 보상과 기록을 남기고 새해로 간다',()=>{
  const g=run();
  for(const [i,site] of ['hive','boat','orchard','ranch'].entries()){
    if(i===1)for(const a of ['start','deep','end'])g.act(site,a);
    else g.act(site,'pick');
    g.refuse('fair','note-0');g.act('fair','fair');g.refuse('fair','fair');
    g.act('fair','note-'+((motifs[i][0]+1)%4));assert.equal(g.state.note,0);
    for(const n of motifs[i])g.act('fair','note-'+n);
    g.refuse('fair','note-1');g.act('fair','next');
  }
  assert.equal(calendar(g.state).year,2);assert.equal(g.state.bag.coin,68);
  assert.match(g.state.last,/축제 4회/);assert.deepEqual(g.state.stamps,[]);
  g.act('fair','next');assert.equal(g.state.bag.coin,68);
});

test('동굴과 나루에서 출발할 때 분수, 나무와 팻말에 걸리지 않는다',t=>{
  const old=globalThis.window;
  globalThis.window={location:{search:'?villager=0'},matchMedia:()=>({matches:true})};
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old;});
  const c=createCharacter({view:{scene:{add(){}}},store:createStore(),start:{x:12,z:12.6}});
  // 목적지와 실제 멈춘 칸의 중심이 다를 수 있다. 세 번째는 공방에서 동굴을 들른 뒤의 자리다.
  const routes=[[35,-36,'market'],[18,29.8,'fair'],[34.5,-35.5,'boat']];
  for(const [x,z,to] of routes){
    const [,tx,tz]=sites[to], target=to==='boat'?29.8:tz+2;
    c.setPlace('yard',x,z,0);
    assert.ok(c.goTo(tx,target));
    const left=c.trackWalk();
    for(let i=0;c.walking&&i<2400;i++)c.update(1/60);
    assert.equal(left(),0,to);
    assert.ok(Math.hypot(c.pos.x-tx,c.pos.z-target)<.85,to);
  }
});
