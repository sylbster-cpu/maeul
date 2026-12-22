import {errand,memories} from '../src/year-story.js';
import {createCharacter} from '../src/character.js';
import {createStore} from '../src/state.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startYear, calendar, sites, apply, inverseOf, motifs, choices, expedition, careActivity, remaining } from '../src/year-rules.js';
import { SITE_RADIUS } from '../src/year-sites.js';
import { COMMON_PATHS, COMMON_PATH_HALF, yearArrival, nearCommonSolid, inCommons } from '../src/commons.js';
import { SEED_SPOTS } from '../src/farming.js';
import { Group, OrthographicCamera, Raycaster, Vector3, Vector2 } from '../src/three.js';
import { yearView } from '../src/year-view.js';

const nativeClone=globalThis.structuredClone;
function run(){
  let s=startYear();
  return {
    get state(){return s;},
    act(site,id,records){
      const before=s, original=nativeClone(s);
      s=apply(s,{site,id},records);
      assert.notEqual(s,before,site+' '+id);
      assert.deepEqual(before,original);
      assert.equal(apply(s,inverseOf(before,s)),before);
      assert.ok(Object.values(s.bag).every(n=>n>=0));
    },
    refuse(site,id){assert.equal(apply(s,{site,id}),s);},
    tend(site){for(const tile of careActivity(s,site).tiles)if(tile.need&&!tile.done)this.act(site,tile.id);},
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
  g.tend('hive');g.refuse('hive','care-0');g.act('hive','pick');
  assert.equal(g.state.bag.honey,3);
  g.act('market','sell-honey');assert.equal(g.state.bag.coin,8);
  g.tend('ranch');g.act('ranch','pick');g.act('shop','basket');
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
  g.tend('ranch');g.act('ranch','pick');g.act('ranch','pick');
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

test('모든 시설이 길의 꼭짓점뿐 아니라 구간 전체에서 흙길과 몸 반지름을 비운다',()=>{
  for(const [id,[,x,z]] of Object.entries(sites)){
    for(const line of COMMON_PATHS)for(let j=1;j<line.length;j++){
      const [a,b]=line[j-1], dx=line[j][0]-a, dz=line[j][1]-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
      assert.ok(Math.hypot(x-a-t*dx,z-b-t*dz)>SITE_RADIUS+.34+COMMON_PATH_HALF,id);
    }
  }
});
test('사과 따기 100번을 눌러도 두 번만 팔 수 있고 장소별로 새 계절에 다시 열린다',()=>{
  const g=run();
  g.act('orchard','pick');g.act('orchard','pick');
  for(let i=2;i<100;i++)g.refuse('orchard','pick');
  g.refuse('orchard','care-0');g.act('market','sell-apple');g.act('market','sell-apple');
  g.refuse('market','sell-apple');assert.equal(g.state.bag.coin,8);
  g.act('hive','pick');g.act('ranch','pick');g.act('fair','next');
  g.tend('orchard');g.act('orchard','pick');assert.equal(g.state.bag.apple,2);
});
test('빈손 귀환은 다시 출발할 수 있고 탐험 보상은 장소마다 귀환 계절에 한 번이다',()=>{
  const g=run();
  for(const id of ['start','end','start','easy','easy','easy','end'])g.act('cave',id);
  for(let i=0;i<19;i++)g.refuse('cave','start');
  assert.equal(g.state.bag.coin,7);assert.equal(g.state.bag.crystal,3);
  g.act('boat','start');g.act('boat','easy');g.act('fair','next');
  g.act('boat','end');g.refuse('boat','start');g.refuse('boat','end');
  assert.equal(g.state.bag.pearl,1);g.act('cave','start');
});

test('동굴과 섬은 출발 전 세 갈림길을 보고, 두 번째 구간에서만 보물을 포기하고 쉬어 간다',()=>{
  const g=run();
  assert.deepEqual(expedition(g.state,'cave').steps.map(s=>s.risk),[3,2,3]);
  assert.deepEqual(expedition(g.state,'boat').steps.map(s=>s.risk),[2,3,2]);
  g.act('cave','start');g.refuse('cave','rest');
  g.act('cave','deep');
  assert.equal(g.state.trips.cave.hp,0);
  g.act('cave','rest');
  assert.deepEqual([g.state.trips.cave.n,g.state.trips.cave.hp,g.state.trips.cave.loot],[2,3,4]);
  g.refuse('cave','rest');g.act('cave','easy');g.act('cave','end');
  assert.equal(g.state.bag.crystal,5);assert.equal(g.state.bag.coin,7);
  g.refuse('cave','start');

  g.act('boat','start');g.act('boat','deep');g.act('boat','rest');g.act('boat','deep');g.act('boat','end');
  assert.equal(g.state.bag.pearl,8);assert.equal(g.state.bag.coin,10);
});
test('계절이 바뀌어도 출발할 때 본 길과 최대 체력을 유지한다',()=>{
  const g=run();g.act('cave','start');g.act('cave','easy');
  const before=expedition(g.state,'cave');
  g.act('fair','next');
  assert.deepEqual(expedition(g.state,'cave'),before);
  assert.equal(expedition(g.state,'boat').season,1);
  g.act('cave','rest');assert.equal(g.state.trips.cave.hp,3);
  g.act('cave','deep');g.act('cave','end');
  g.refuse('cave','start');
});
test('파이는 출발 최대 체력까지만 회복하고 구간과 보물은 바꾸지 않는다',()=>{
  const g=run();
  g.act('orchard','pick');g.act('hive','pick');g.act('shop','pie');
  g.act('cave','start');g.act('cave','easy');g.act('cave','eat');
  assert.deepEqual([g.state.trips.cave.hp,g.state.trips.cave.n,g.state.trips.cave.loot],[3,1,1]);
  assert.equal(g.state.bag.pie,0);g.refuse('cave','eat');
});

test('낮은 체력에서 휴식은 파이를 보존하고 최대 보물은 파이가 더 많이 얻는다',()=>{
  function explore(actions){
    const g=run();g.act('orchard','pick');g.act('hive','pick');g.act('shop','pie');
    g.act('cave','start');for(const a of actions)g.act('cave',a);
    return g.state.bag;
  }
  const rested=explore(['deep','rest','deep','end']);
  const fed=explore(['deep','eat','deep','easy','end']);
  assert.deepEqual([rested.crystal,rested.pie,fed.crystal,fed.pie],[8,1,9,0]);
  // 장터 판매가: 수정 4, 파이 7. 휴식은 보물 하나를 포기해도 꾸러미 가치를 높인다.
  assert.ok(rested.crystal*4+rested.pie*7>fed.crystal*4+fed.pie*7);
});


test('세 생산지의 돌봄 선택은 계절과 수확 차례마다 바뀌며 수확량 상한을 지킨다',()=>{
  for(const basket of [false,true]){
    const g=run();
    if(basket){g.act('ranch','pick');g.act('ranch','pick');g.act('hive','pick');g.act('market','sell-honey');g.act('shop','basket');g.act('fair','next');}
    for(let turn=0;turn<4;turn++){
      const peak=['hive','boat','orchard','ranch'][calendar(g.state).i];
      for(const [site,item] of Object.entries({orchard:'apple',hive:'honey',ranch:'wool'})){
        const first=careActivity(g.state,site);
        for(let round=0;round<2;round++){
          const activity=careActivity(g.state,site), before=g.state.bag[item]||0;
          assert.equal(activity.required,site==='ranch'?2:1);
          assert.equal(activity.completed,0);
          if(round)assert.notDeepEqual(activity.tiles.map(t=>t.kind),first.tiles.map(t=>t.kind));
          for(const tile of activity.tiles){
            if(!tile.need){g.refuse(site,tile.id);continue;}
            g.act(site,tile.id);g.refuse(site,tile.id);
            assert.equal(g.state.bag[item]||0,before);
          }
          assert.ok(careActivity(g.state,site).ready);
          for(const t of activity.tiles)g.refuse(site,t.id);
          g.act(site,'pick');
          assert.equal(g.state.bag[item]-before,2+Number(site===peak)+Number(basket));
          assert.equal(g.state.careWork[site],undefined);
        }
        assert.equal(remaining(g.state,site),0);assert.equal(careActivity(g.state,site),null);
        for(const id of ['pick','care-0','care-1','care-2'])g.refuse(site,id);
      }
      g.act('fair','next');
    }
  }
});
test('부분 돌봄을 그만둬도 수확 가능하고 미완료 돌봄은 계절을 넘기지 않는다',()=>{
  const g=run();
  g.act('ranch',careActivity(g.state,'ranch').tiles.find(t=>t.need).id);
  assert.equal(careActivity(g.state,'ranch').completed,1);
  g.act('ranch','pick');assert.equal(g.state.bag.wool,1);
  assert.equal(careActivity(g.state,'ranch').completed,0);
  g.act('ranch',careActivity(g.state,'ranch').tiles.find(t=>t.need).id);
  g.tend('orchard');g.act('fair','next');
  assert.deepEqual(g.state.careWork,{});assert.deepEqual(g.state.cared,[]);
  assert.equal(careActivity(g.state,'ranch').completed,0);
  g.act('orchard','pick');assert.equal(g.state.bag.apple,1);
});
test('사과와 꿀단지, 양털 묶음은 수확할 때 감소하고 새 계절에 회복한다',()=>{
  const outside=new Group(),g=run(), art=yearView({outside,addLifeTargets(){}},true,false);
  const count=site=>[0,1].filter(i=>outside.getObjectByName('Year-'+site+'-stock-'+i).visible).length;
  art.sync(g.state);
  for(const site of ['orchard','hive','ranch']){
    assert.equal(count(site),2);
    g.tend(site);art.sync(g.state);assert.equal(count(site),2);
    for(const left of [1,0]){
      g.act(site,'pick');art.sync(g.state);assert.equal(count(site),left);
      assert.ok(outside.getObjectByName('Year-'+site).visible);
    }
  }
  g.act('fair','next');art.sync(g.state);
  for(const site of ['orchard','hive','ranch'])assert.equal(count(site),2);
});


test('최신 복사·소유 확인 함수가 없는 브라우저의 사계절 시작과 활동, 되돌리기',()=>{
  const own=Object.hasOwn,clone=globalThis.structuredClone;
  delete Object.hasOwn;delete globalThis.structuredClone;
  try{
    const g=run(),outside=new Group();
    const art=yearView({outside,addLifeTargets(){}},true,false);
    art.sync(g.state);
    for(const site of ['orchard','hive','ranch']){
      assert.equal(remaining(g.state,site),2);
      g.tend(site);g.act(site,'pick');art.sync(g.state);
      assert.equal(remaining(g.state,site),1);
    }
    g.act('shop','pie');g.act('market','help');
    g.act('boat','start');g.act('boat','deep');g.act('boat','rest');g.act('boat','deep');g.act('boat','end');
    g.act('fair','next');art.sync(g.state);
    assert.equal(g.state.turn,1);
    assert.equal(remaining(g.state,'hive'),2);
    for(const id of ['__proto__','constructor','toString']){
      assert.deepEqual(choices(g.state,id),[]);
      g.refuse(id,'pick');assert.equal(careActivity(g.state,id),null);
    }
  }finally{
    Object.hasOwn=own;globalThis.structuredClone=clone;
  }
});


test('현장 3D 재료는 네 방향에서 각각 닿고 닫으면 판정이 사라진다',()=>{
  const outside=new Group(),g=run();let right={x:1,z:0},roots=[];
  const art=yearView({outside,addLifeTargets(list){roots=list;},screenRight:()=>right},true,false);
  art.sync(g.state);
  const field=outside.getObjectByName('Year-field');
  assert.equal(field.visible,false);
  const camera=new OrthographicCamera(-3,3,5,-5,.1,200),ray=new Raycaster();
  const targetOf=mesh=>{for(let o=mesh;o;o=o.parent)if(o.userData.special)return o.userData.special;};
  for(const site of ['orchard','hive','ranch']){
    assert.ok(art.openField(site,g.state));
    const activity=careActivity(g.state,site);
    for(const [w,h,side] of [[320,568,false],[360,640,false],[568,320,true],[640,360,true],[844,390,true],[1024,768,false]]){
      const frame=art.fieldFocus().framing(w,h),aspect=w/h;
      assert.equal(!!frame,side);
      const half=frame?.size??(aspect<1?4.6/Math.max(aspect,.45)*.62:4.6);
      const top=56,bottom=side?82:180;
      const shift=(frame?.right??0)*half/h,lift=(bottom-top)*half/h+(frame?.lift??0);
      Object.assign(camera,{left:-half*aspect+shift,right:half*aspect+shift,top:half-lift,bottom:-half-lift});
      camera.updateProjectionMatrix();
      for(let n=0;n<4;n++){
        const theta=Math.PI/4+n*Math.PI/2;
        right={x:Math.cos(theta),z:-Math.sin(theta)};
        const focus=art.fieldFocus(),center=new Vector3(focus.x,focus.y,focus.z);
        camera.position.copy(center).add(new Vector3(Math.sin(theta)*Math.cos(.419),Math.sin(.419),Math.cos(theta)*Math.cos(.419)).multiplyScalar(90));
        camera.lookAt(center);camera.updateMatrixWorld(true);outside.updateMatrixWorld(true);
        const points=[];
        for(const tile of activity.tiles){
          const obj=outside.getObjectByName('Year-field-care-'+tile.index);
          assert.equal(obj.userData.kind,tile.kind);
          const p=obj.getWorldPosition(new Vector3()).project(camera);
          points.push({x:(p.x+1)*w/2,y:(1-p.y)*h/2});
          // 가운데뿐 아니라 손가락 비껴 누름 20px까지 같은 물체가 선택된다.
          for(const dx of [-20,0,20]){
            ray.setFromCamera(new Vector2(p.x+2*dx/w,p.y),camera);
            const hits=ray.intersectObjects(roots.filter(o=>o.visible),true);
            assert.equal(targetOf(hits[0]?.object),'life:year:'+site+':'+tile.id,site+' '+w+' '+n+' '+dx);
          }
        }
        const edge=w-(frame?.right??0);
        assert.ok(points.every(p=>p.x>22&&p.x<edge-22&&p.y>top+22&&p.y<h-bottom-22));
        assert.ok(points.slice(1).every((p,i)=>Math.abs(p.x-points[i].x)>(side?80:44)));
        if(side)assert.ok(points.every(p=>Math.abs(p.y-(h+top-bottom)/2)<1));
      }
    }
    g.tend(site);art.sync(g.state);
    for(const tile of careActivity(g.state,site).tiles)assert.equal(outside.getObjectByName('Year-field-care-'+tile.index).userData.done,tile.done);
    art.closeField();assert.equal(field.visible,false);assert.equal(art.fieldFocus(),null);
    // Three.js는 숨겨진 자식도 검사하므로 부모를 직접 건네도 맞지 않아야 한다.
    assert.equal(ray.intersectObject(field,true).length,0);
  }
  const guestView=yearView({outside:new Group(),addLifeTargets(){assert.fail('손님은 현장을 누를 수 없음');}},true,true);
  assert.equal(guestView.openField('orchard',g.state),false);
});

test('네 계절 부탁 안내가 실제 재료·공방·전달과 이어지고 답례는 계절별로 한 번씩 남는다',()=>{
  const g=run(),outside=new Group(),art=yearView({outside,addLifeTargets(){}},false,false);
  const visible=name=>outside.getObjectByName('Year-'+name).visible;
  const follow=(site,act)=>{
    const route=errand(g.state);
    assert.equal(route.to,site);assert.equal(route.act,act);
    g.act(route.to,route.act);
  };
  for(let turn=0;turn<5;turn++){
    const i=turn%4;
    art.sync(g.state);
    for(let j=0;j<4;j++){
      for(const key of ['season-','shop-','market-'])assert.equal(visible(key+j),j===i);
      assert.equal(visible('flags-'+j),false);
    }
    if(i===1){
      for(const site of ['boat','cave']){
        follow(site,'start');follow(site,'easy');follow(site,'end');
      }
    }else if(i===3){
      assert.match(errand(g.state).detail,/빗고/);
      g.tend('ranch');follow('ranch','pick');
    }else{
      if(!g.state.bag.apple)follow('orchard','pick');
      if(!g.state.bag.honey)follow('hive','pick');
    }
    follow('shop',['pie','lamp','pie','cloth'][i]);
    const coin=g.state.bag.coin;
    follow('market','help');g.refuse('market','help');art.sync(g.state);
    assert.equal(g.state.bag.coin,coin+12);
    assert.equal(errand(g.state).to,'fair');
    const notes=memories(g.state);
    assert.equal(notes.length,Math.min(4,turn+1));assert.equal(notes[0].i,i);
    assert.equal(notes[0].year,1+Math.floor(turn/4));
    for(const m of notes)assert.ok(visible('gift-'+m.i));
    if(turn===0){
      g.act('hive','pick');g.act('fair','fair');art.sync(g.state);
      assert.equal(visible('flags-0'),true);
      for(const n of motifs[i])g.act('fair','note-'+n);
      art.sync(g.state);assert.equal(visible('lights'),true);
    }
    g.act('fair','next');art.sync(g.state);
    assert.equal(visible('lights'),false);assert.equal(visible('gift-'+i),true);
  }
  art.sync(startYear());
  for(let i=0;i<4;i++)assert.equal(visible('gift-'+i),false);
  assert.deepEqual(memories(startYear()),[]);
});

test('수확 소진 뒤 실제로 받을 수 있는 수첩 선물이나 구매만 안내한다',()=>{
  const g=run();
  for(let i=0;i<2;i++){g.act('orchard','pick');g.act('market','sell-apple');}
  assert.equal(errand(g.state).act,'buy-apple');
  assert.equal(errand(g.state,{farm:true}).act,'farm');
  g.act('market','farm',{farm:true});g.act('market','sell-apple');
  assert.equal(errand(g.state,{farm:true}).act,'buy-apple');
  g.act('market','buy-apple');assert.equal(errand(g.state).to,'hive');
  g.act('fair','next');
  for(const id of ['start','easy','end'])g.act('boat',id);
  g.act('market','sell-pearl');
  assert.equal(errand(g.state,{fish:true}).act,'fish');
  for(const id of ['start','easy','end'])g.act('cave',id);
  assert.equal(errand(g.state).to,undefined);
  assert.match(errand(g.state).detail,/기회를 다 썼어요/);
});

test('현장마다 다른 반응은 판정 위치와 무관하고 움직임 줄이기에서는 정지한다',()=>{
  for(const calm of [false,true]){
    const outside=new Group(),art=yearView({outside,addLifeTargets(){}},calm,false);
    for(const site of ['orchard','hive','ranch']){
      art.openField(site,startYear());art.pulse(0);art.update(.09);
      const slot=outside.getObjectByName('Year-field-care-0'),visual=slot.children[0];
      assert.equal(slot.position.x,-1.30);
      assert.equal(visual.rotation.z!==0,!calm&&site==='orchard');
      assert.equal(visual.position.x!==0,!calm&&site==='hive');
      assert.equal(visual.scale.x!==1,!calm&&site==='ranch');
      art.closeField();
      assert.equal(visual.rotation.z,0);assert.equal(visual.position.length(),0);assert.equal(visual.scale.x,1);
    }
  }
});

test('작업대와 주민은 네 방향에서 분리되고 재료를 올리거나 닫으면 이전 판정이 사라진다',()=>{
  const outside=new Group(),ray=new Raycaster(),camera=new OrthographicCamera(-3,3,5,-5,.1,200);
  let roots=[],right;
  const art=yearView({outside,addLifeTargets(t){roots.push(...t);},screenRight:()=>right},false,false);
  art.sync(startYear());
  const at=name=>outside.getObjectByName('Year-bench-'+name);
  const check=(name,id)=>{
    const point=at(name).getWorldPosition(new Vector3()).project(camera);
    for(const dx of [-.29,0,.29]){
      ray.setFromCamera(new Vector2(point.x+dx/3,point.y),camera);
      const first=ray.intersectObjects(roots.filter(o=>o.visible),true)[0];
      assert.equal(first?.object.userData.special,'life:year:'+id);
    }
  };
  for(const [site,id] of [['shop','pie'],['shop','lamp'],['shop','cloth'],['shop','basket'],['shop','rope'],['market','help']]){
    const action=choices(startYear(),site).find(a=>a.id===id);
    for(let n=0;n<4;n++){
      const theta=Math.PI/4+n*Math.PI/2;
      right={x:Math.cos(theta),z:-Math.sin(theta)};
      const parts=Object.keys(action.cost);
      for(let placed=0;placed<=parts.length;placed++){
        art.bench(site,action,parts.slice(0,placed),n);
        const focus=art.fieldFocus(),center=new Vector3(focus.x,focus.y,focus.z);
        camera.position.copy(center).add(new Vector3(Math.sin(theta)*Math.cos(.419),Math.sin(.419),Math.cos(theta)*Math.cos(.419)).multiplyScalar(90));
        camera.lookAt(center);camera.updateMatrixWorld(true);outside.updateMatrixWorld(true);
        for(const [i,key] of parts.entries()){
          const name=i?'right':'left';
          if(i<placed)assert.equal(at(name).visible,false);
          else check(name,site+':bench-'+key);
        }
        if(placed===parts.length)check(site==='market'?'right':'middle',site+':bench-finish');
      }
      art.closeField();assert.equal(art.fieldFocus(),null);
      assert.equal(ray.intersectObject(outside.getObjectByName('Year-bench'),true).length,0);
    }
  }
});

test('계절마다 사과밭 잎 색과 마당 장식이 바뀌고 수확량 표시와 판정은 유지된다',()=>{
 for(const calm of [false,true]){
  const outside=new Group(),art=yearView({outside,addLifeTargets(){}},calm,false);
  const tree=outside.getObjectByName('Year-orchard'),leaves=tree.geometry.attributes.color;
  const pos=tree.geometry.attributes.position.array.slice(),g=run(),seen=new Set();
  for(let i=0;i<5;i++){
   art.sync(g.state);
   const before=leaves.version,colors=leaves.array.join(',');
   art.sync(g.state);assert.equal(leaves.version,before);
   assert.deepEqual(tree.geometry.attributes.position.array,pos);
   if(i<4)assert.ok(!seen.has(colors));else assert.ok(seen.has(colors));
   seen.add(colors);
   const canopy=outside.getObjectByName('Year-season-'+i%4);
   assert.equal(canopy.visible,true);
   assert.equal(new Raycaster().intersectObject(canopy,true).length,0);
   assert.ok(outside.getObjectByName('Year-orchard-stock-1').visible);
   art.update(.21);
   if(i===1)assert.equal(outside.getObjectByName('Year-market-1').rotation.z===0,calm);
   g.act('fair','next');
  }
 }
});
