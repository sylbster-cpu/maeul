import assert from 'node:assert/strict';
export default async function check(p,{logs}){
  const before=await p.evaluate(async()=>{
    const {character,view,store,saveNow}=window.__game;
    const {createFarmState,serializeFarm,FARM_KEY}=await import('./src/farming.js');
    const f=createFarmState();f.crops.turnip={count:5,first:'2026-12-16'};
    const raw=serializeFarm(f);localStorage.setItem(FARM_KEY,raw);
    character.setPlace('yard',60,-22,0);view.snapFocus(60,-22);saveNow();
    return {house:JSON.stringify(store.state),raw};
  });
  await p.waitForTimeout(2500);
  const pt=await p.evaluate(()=>{
    const {view}=window.__game;const q=view.screenPoint(60,-24,1.95);
    return {...q,hit:view.pickFront(q.x,q.y)?.special};
  });
  logs.push(JSON.stringify(pt));assert.equal(pt.hit,'life:year:orchard');
  await p.touchscreen.tap(pt.x,pt.y);
  await p.tap('#year-panel [data-act=pick]',{timeout:45000});
  assert.equal(await p.evaluate(()=>__game.year.state.bag.apple),1);
  logs.push('3D 사과밭 직접 터치와 수확 성공');
  // 다시 시작할 때부터 구형 브라우저의 두 함수가 없다고 가정한다.
  await p.addInitScript(()=>{delete Object.hasOwn;delete window.structuredClone;});
  await p.reload({timeout:90000});await p.waitForFunction(()=>window.__ready===true,null,{timeout:90000});
  const after=await p.evaluate(()=>({raw:localStorage.getItem('maeul:farming'),house:JSON.stringify(__game.store.state),apple:__game.year.state.bag.apple,turnip:__game.farm.store.state.crops.turnip.count,keys:Object.keys(localStorage).filter(k=>k.includes('year'))}));
  logs.push(JSON.stringify({houseStringOrderEqual:before.house===after.house,farm:before.raw===after.raw,apple:after.apple||0,turnip:after.turnip,keys:after.keys}));
  assert.deepEqual(JSON.parse(before.house),JSON.parse(after.house));logs.push("집 배치와 상태 값 보존 확인");assert.equal(before.raw,after.raw);assert.equal(after.turnip,5);assert.equal(after.apple,undefined);assert.deepEqual(after.keys,[]);
  assert.ok(await p.evaluate(()=>typeof Object.hasOwn==='undefined'&&typeof structuredClone==='undefined'));
  await p.evaluate(()=>{const {character,year}=__game;character.setPlace('yard',60,-22,0);year.go('orchard');});
  await p.locator('#year-panel [data-care][data-needed=true]').tap();
  await p.tap('#year-panel [data-act=pick]');
  assert.equal(await p.evaluate(()=>__game.year.state.bag.apple),2);
  logs.push('구형 브라우저 흉내에서 사계절 돌봄과 수확 성공');
}
