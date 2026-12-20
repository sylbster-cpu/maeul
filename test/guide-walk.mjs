import assert from 'node:assert/strict';
export default async function routes(p,{out,logs}){
  const g=fn=>p.evaluate(fn);
  const bar=p.locator('.guide-walk');
  const begin=async id=>{
    await p.tap('#menu-toggle');
    await p.getByRole('button',{name:'마을 안내',exact:true}).tap();
    await p.tap('[data-destination="'+id+'"]');
  };
  const finish=async()=>g(()=>{
    const {character:c,life}=window.__game;
    for(let n=0;c.walking&&n<3000;n++)c.update(1/60);
    life.update(1/60);
    window.__game.view.snapFocus(c.pos.x,c.pos.z);
  });
  await begin('shelter');
  assert.ok(await bar.isVisible());
  await p.screenshot({path:out+'-walk.png'});
  await bar.getByText('멈추기').tap();
  assert.ok(await bar.isHidden()&&!await g(()=>window.__game.character.walking));
  logs.push('쉼터 가는 길 중단 통과');
  await begin('farm');
  await g(()=>{const {character:c,life}=window.__game;c.goTo(12,12);life.update(.02)});
  assert.ok(await bar.isHidden());
  logs.push('다른 경로로 변경 통과');
  await g(async()=>{
    const {createFarmState}=await import('./src/farming.js');
    const state=createFarmState();state.seeds.turnip=1;
    window.__game.farm.store.replace(state);
  });
  await begin('farm');await finish();
  await bar.getByText('빈 칸으로').waitFor();
  assert.ok(await p.locator('.life-actions:not(.farm-actions)').isHidden());
  await p.screenshot({path:out+'-farm.png'});
  await bar.getByText('빈 칸으로').tap();
  await finish();
  await p.locator('.farm-actions [data-crop="turnip"]').waitFor();
  assert.equal(await g(()=>window.__game.farm.store.state.seeds.turnip),1);
  logs.push('밭에서 곤충 단추 없이 빈 칸으로 이동, 심기 전 씨앗 유지 통과');
  await g(async()=>{
    const {createFarmState,growMs}=await import('./src/farming.js');
    const state=createFarmState();
    state.plots[1]={crop:'turnip',at:Date.now()-growMs('turnip')-1000};
    window.__game.farm.store.replace(state);
  });
  await begin('farm');await finish();
  await bar.getByText('순무 거두기').waitFor();
  await g(()=>window.__game.travel.cancel());
  assert.ok(await bar.isHidden());
  assert.equal(await g(()=>window.__game.farm.store.state.plots[1]?.crop),'turnip');
  logs.push('거두기 제안 후 취소해도 작물 유지 통과');
  await begin('plaza');await finish();
  await p.screenshot({path:out+'-plaza.png'});
  await bar.getByText('작업대로').tap();
  await finish();
  assert.ok(await p.locator('.life-actions').getByText('만들기',{exact:true}).isVisible());
  assert.ok(await bar.isHidden());
  logs.push('광장과 작업대 연결 통과');
  for(const [id,water] of [['pond','pond'],['beach','sea']]){
    await begin(id);await finish();
    assert.equal(await g(()=>window.__game.fishing.phase),'idle');
    await bar.getByText(/낚시 시작/).tap();
    const step=await g(()=>{
      const {character:c,fishing:f}=window.__game;
      for(let n=0;n<500&&f.phase==='walk';n++){c.update(1/60);f.update(1/60)}
      const result=[f.water,f.phase];f.cancel();return result;
    });
    logs.push(JSON.stringify(step));assert.equal(step[0],water);assert.ok(['cast','wait'].includes(step[1]));
  }
  await begin('shelter');await finish();
  await bar.getByText('쉼터 들어가기').waitFor({timeout:15000});
  await bar.getByText('닫기').tap();
  await bar.waitFor({state:'hidden'});assert.equal(await g(()=>window.__game.travel.pending),null);
  logs.push('쉼터 도착 후 입장 취소 통과');
}