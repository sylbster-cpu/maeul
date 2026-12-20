import assert from 'node:assert/strict';
export default async function year(page,{out,logs}){
  await page.tap('#menu-toggle');
  await page.tap('#year-open');
  await page.screenshot({path:out+'-menu.png'});
  const result=await page.evaluate(()=>{
    const {character:c,year:y,life,view,travel}=window.__game;
    const panel=document.querySelector('#year-panel');
    const click=sel=>panel.querySelector(sel).click();
    const route=[];
    for(const [id,actions] of Object.entries({orchard:['pick'],hive:['pick','pick'],ranch:['care','pick'],market:['sell-wool'],shop:['pie'],cave:['start','easy','end'],boat:['start','deep','end'],fair:['fair','note-0','note-2','note-3','note-2','next']})){
      if(!panel.open)return {route,error:'closed '+id};
      click('[data-site="'+id+'"]');
      for(let i=0;c.walking&&i<4000;i++)c.update(1/60);
      life.update(.016);y.update(.016);
      route.push([id,c.pos.x,c.pos.z,panel.open]);
      if(!panel.open)return {route,error:id};
      if(panel.scrollWidth>panel.clientWidth+1)return {route,error:'width'};
      for(const a of actions)click('[data-act="'+a+'"]');
      if(['hive','cave','boat'].includes(id)){
        if(panel.querySelector('[data-act]')||!panel.textContent.includes('다음 계절'))return {error:id+' 횟수 제한'};
      }
      click('footer button');
      const menuItem=panel.querySelector('[data-site="'+id+'"]');
      if(id==='fair'&&!panel.querySelector('[data-site="hive"]').textContent.includes('2회'))return {error:'계절 전환'};
      if(id==='hive'&&!menuItem.textContent.includes('이번 계절 완료'))return {error:'완료 표시'};
    }
    panel.close();
    travel.lifeAction('life:year:market');
    c.stop();life.update(.016);y.update(.016);
    view.snapFocus(c.pos.x,c.pos.z);
    return {route,turn:y.state.turn,open:panel.open,bag:y.state.bag};
  });
  logs.push(JSON.stringify(result));assert.ok(!result.error,result.error);assert.equal(result.bag.coin,17);assert.equal(result.turn,1);assert.equal(result.open,false);
  await page.screenshot({path:out+'-fair.png'});
  // 다음 계절의 동굴: 실제 탐험 단추를 터치해 경로·체력·회복을 검증한다.
  await page.evaluate(()=>{
    const {character:c,year:y,life}=window.__game;
    y.go('cave');
    for(let i=0;c.walking&&i<4000;i++)c.update(1/60);
    life.update(.016);y.update(.016);
  });
  const route=page.locator('#year-panel .route');
  await route.waitFor();
  assert.equal(await route.locator('strong').count(),3);
  assert.match(await route.textContent(),/좁은 갱도 −2/);
  await page.tap('#year-panel [data-act=start]');
  await page.tap('#year-panel [data-act=deep]');
  assert.equal(await page.locator('#year-panel .health .full').count(),1);
  await page.tap('#year-panel [data-act=rest]');
  assert.equal(await page.locator('#year-panel .health .full').count(),3);
  assert.equal(await route.locator('.done').count(),2);
  assert.equal(await page.locator('#year-panel [data-act=rest]').count(),0);
  await page.screenshot({path:out+'-expedition.png'});
  await page.tap('#year-panel [data-act=deep]');
  await page.tap('#year-panel [data-act=end]');
  assert.equal(await page.evaluate(()=>__game.year.state.bag.crystal),9);
  assert.equal(await page.evaluate(()=>__game.year.state.bag.coin),20);
  logs.push('동굴 경로 예고, 휴식, 두 번째 계절 귀환 터치 통과');
}
