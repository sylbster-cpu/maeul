import assert from 'node:assert/strict';
export default async function guide(page,{out,logs}){
  const open=async()=>{
    await page.tap('#menu-toggle');
    await page.getByRole('button',{name:'마을 안내',exact:true}).tap();
    await page.locator('.guide-places').waitFor();
  };
  await open();
  for(const [width,height] of [[320,568],[360,800],[844,390],[568,320]]){
    await page.setViewportSize({width,height});
    const size=await page.evaluate(()=>{
      const d=document.querySelector('dialog[open]'),buttons=[...d.querySelectorAll('button')];
      return [d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight,buttons.length,Math.min(...buttons.map(b=>b.offsetHeight))];
    });
    logs.push(JSON.stringify({width,size}));
    await page.screenshot({path:out+width+'.png'});
    assert.deepEqual(size.slice(0,3),[0,0,10]);assert.ok(size[3]>=44);
  }
  await page.setViewportSize({width:360,height:800});
  await page.tap('[data-destination=farm]');
  await page.waitForFunction(()=>window.__game.character.walking);
  // 그림을 기다리지 않고 이동 시간만 진행한다.
  const walked=await page.evaluate(async()=>{
    const {DESTINATIONS}=await import('./src/village-life-rules.js');
    const c=window.__game.character;
    const finish=d=>{
      let n=0;while(c.walking&&n++<2400)c.update(1/60);
      return !c.routeBlocked&&Math.hypot(c.pos.x-d.x,c.pos.z-d.z)<2.1;
    };
    const farm=DESTINATIONS.find(d=>d.id==='farm');
    const results=[finish(farm)];
    for(const d of DESTINATIONS){
      c.setPlace('yard',12,12.6,0);c.goTo(d.x,d.z);results.push([d.id,finish(d)]);
    }
    c.setPlace('yard',farm.x,farm.z,0);
    return results;
  });
  logs.push(JSON.stringify(walked));assert.ok(walked[0]&&walked.slice(1).every(([,v])=>v));
  await open();
  assert.equal(await page.locator('[aria-current=location]').getAttribute('data-destination'),'farm');
  await page.screenshot({path:out+'here.png'});
  await page.tap('.life-close');assert.equal(await page.locator('dialog[open]').count(),0);
  logs.push('마을 안내 통과');
}