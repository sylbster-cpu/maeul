import assert from 'node:assert/strict';
import {sites} from '../src/year-sites.js';
export default async function year(page,{out,logs}){
  // 같은 카메라와 같은 애니메이션 시점에서 숨긴 손의 삼각형만 다시 넣어 비교한다.
  const compareHands=async scene=>{
    const samples=await page.evaluate(()=>{
      const {view:v,character:c}=__game,r=v.renderer,gl=r.getContext();
      const geom=c.figure.userData.villager.mesh.geometry;
      const {start,count}=geom.drawRange,original=v.renderBudget.quality;
      const read=()=>{
        r.render(v.scene,v.camera);
        const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('주민 화면을 읽지 못했습니다');
        return {pixels,tri:r.info.render.triangles,calls:r.info.render.calls};
      };
      try{
        return ['standard','light'].map(quality=>{
          v.setQuality(quality);v.update(0,c.pos);
          geom.setDrawRange(0,geom.index.count);
          const before=read();
          geom.setDrawRange(start,count);
          const after=read();
          let changed=0;
          for(let i=0;i<after.pixels.length;i+=4){
            if(before.pixels[i]!==after.pixels[i]||before.pixels[i+1]!==after.pixels[i+1]||before.pixels[i+2]!==after.pixels[i+2])changed++;
          }
          return {quality,changed,before:before.tri,after:after.tri,calls:[before.calls,after.calls]};
        });
      }finally{geom.setDrawRange(start,count);v.setQuality(original);v.update(0,c.pos);}
    });
    logs.push(JSON.stringify({scene,samples}));
    for(const s of samples){
      assert.equal(s.changed,0);assert.ok(s.after<s.before);assert.equal(s.calls[0],s.calls[1]);
    }
  };
  await compareHands('시작 마당');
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
      for(const a of actions){
        if(a==='care'){
          for(let n=0;n<2;n++)click('[data-care][data-needed="true"]:not([disabled])');
        }else click('[data-act="'+a+'"]');
      }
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

  // 가을 동굴: 세로 작은 화면 두 종류와 가로 화면에서 자동 스크롤 없이 모든 단추가 온전히 보인다.
  const original=page.viewportSize();
  const go=async(id,x,z)=>{
    await page.evaluate(([id,x,z])=>{
      const {character,year,view}=window.__game;
      const panel=document.querySelector('#year-panel');if(panel.open)panel.close();
      character.setPlace('yard',x,z,0);view.snapFocus(x,z);year.go(id);
    },[id,x,z]);
  };
  await go('fair',8,-18);
  await page.tap('#year-panel [data-act=next]');
  await go('cave',35,-36);
  const sizes=[[320,568],[360,640],[844,390]];
  const visibleActions=async(width,height,expected)=>{
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const result=await page.evaluate(()=>{
      const body=document.querySelector('#year-panel section'), r=body.getBoundingClientRect();
      const buttons=[...body.querySelectorAll('[data-act], [data-care]')].map(b=>{
        const q=b.getBoundingClientRect();
        return {id:b.dataset.act||b.dataset.care,h:q.height,inside:q.top>=Math.max(0,r.top)-1&&q.bottom<=Math.min(innerHeight,r.bottom)+1&&q.left>=Math.max(0,r.left)-1&&q.right<=Math.min(innerWidth,r.right)+1};
      });
      return {scroll:body.scrollTop,buttons};
    });
    logs.push(JSON.stringify({width,height,...result}));
    assert.equal(result.scroll,0);
    assert.equal(result.buttons.length,expected);
    assert.ok(result.buttons.every(b=>b.inside&&b.h>=44),JSON.stringify(result));
  };
  for(const [w,h] of sizes)await visibleActions(w,h,1);
  await page.tap('#year-panel [data-act=start]');
  await page.tap('#year-panel [data-act=easy]');
  for(const [w,h] of sizes){
    await visibleActions(w,h,5);
    await page.screenshot({path:out+'-actions-'+w+'x'+h+'.png'});
  }
  await page.tap('#year-panel [data-act=rest]');
  assert.equal(await page.locator('#year-panel .health .full').count(),3);
  await page.tap('#year-panel [data-act=deep]');
  await page.tap('#year-panel [data-act=end]');
  // 세 생산지에서 관찰 단추와 기본 수확이 작은 화면에서도 동시에 보인다.
  for(const id of ['orchard','hive','ranch']){
    const [,x,z]=sites[id];
    await go(id,x,z+2);
    for(const [w,h] of sizes)await visibleActions(w,h,4);
    await page.screenshot({path:out+'-care-'+id+'-before.png'});
    assert.equal(await page.locator('#year-panel [data-care] .care-art[data-kind]').count(),3);
    assert.equal(await page.locator('#year-panel [data-care][aria-label]').count(),3);
    const wrong=page.locator('#year-panel [data-care][data-needed=false]');
    const before=await page.evaluate(()=>JSON.stringify(__game.year.state));
    const wrongCount=await wrong.count();
    assert.equal(wrongCount,id==='ranch'?1:2);
    for(let n=0;n<wrongCount;n++){
      await wrong.nth(n).tap();
      assert.equal(await page.evaluate(()=>JSON.stringify(__game.year.state)),before);
    }
    for(let n=0;n<(id==='ranch'?2:1);n++)await page.locator('#year-panel [data-care][data-needed=true]:not([disabled])').first().tap();
    assert.ok(await page.evaluate(id=>__game.year.state.cared.includes(id),id));
    for(const [w,h] of sizes)await visibleActions(w,h,4);
    await page.screenshot({path:out+'-care-'+id+'.png'});
    await page.tap('#year-panel [data-act=pick]');
    assert.equal(await page.evaluate(id=>__game.year.state.picked[id],id),1);
    assert.equal(await page.locator('#year-panel [data-care][disabled]').count(),0);
    // 두 번째 수확은 화면 속 실제 3D 물체를 누른다.
    await page.tap('#year-panel [data-field=open]');
    await page.waitForFunction(()=>__game.year.fieldActive&&__game.view.closeAmount>.97,null,{timeout:30000});
    assert.equal(await page.locator('#year-panel[open]').count(),0);
    const points=()=>page.evaluate(()=>{
      const {view}=__game;
      const hud=document.querySelector('#year-field').getBoundingClientRect(),top=document.querySelector('.top').getBoundingClientRect();
      const dock=document.querySelector('.dock').getBoundingClientRect();
      return [0,1,2].map(i=>{
        const o=view.outside.getObjectByName('Year-field-care-'+i),p=o.getWorldPosition(o.position.clone()),q=view.screenPoint(p.x,p.z,p.y);
        return {...q,kind:o.userData.kind,done:o.userData.done,hit:view.pickFront(q.x,q.y)?.special,
          usable:q.x>20&&q.x<innerWidth-20&&q.y>top.bottom+20&&q.y<dock.top-20&&(q.y<hud.top-20||q.x<hud.left-20)&&document.elementFromPoint(q.x,q.y)?.id==='scene'};
      });
    });
    for(const [w,h] of [[568,320],[640,360],...sizes]){
      await page.setViewportSize({width:w,height:h});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const p=await points();
      logs.push(JSON.stringify({site:id,size:[w,h],field:p}));
      assert.ok(p.every((q,i)=>q.usable&&q.hit==='life:year:'+id+':care-'+i),JSON.stringify(p));
      assert.ok(p.slice(1).every((q,i)=>Math.abs(q.x-p[i].x)>(w>h?78:44)));
      assert.ok(await page.evaluate(()=>{
        const hud=document.querySelector('#year-field'),r=hud.getBoundingClientRect();
        return getComputedStyle(document.querySelector('#hint')).display==='none'&&
          r.top>=document.querySelector('.top').getBoundingClientRect().bottom&&r.left>=0&&r.right<=innerWidth&&
          r.bottom<=document.querySelector('.dock').getBoundingClientRect().top&&
          [...hud.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);
      }),id+' '+w+'×'+h);
      if(w===568)await page.screenshot({path:out+'-field-'+id+'-small.png'});
    }
    // 빈 땅을 잘못 눌러도 걷거나 현장 돌봄이 끝나지 않는다.
    const miss=await page.evaluate(()=>{
      const {character,view,year}=__game;
      for(let y=100;y<innerHeight-100;y+=28)for(let x=60;x<innerWidth/2;x+=30){
        if(document.elementFromPoint(x,y)?.id!=='scene'||view.pickFront(x,y))continue;
        const pt=view.groundPoint(x,y);
        if(pt&&Math.hypot(pt.x-character.pos.x,pt.z-character.pos.z)>2)
          return {x,y,pos:[character.pos.x,character.pos.z],state:JSON.stringify(year.state)};
      }
    });
    assert.ok(miss);
    await page.touchscreen.tap(miss.x,miss.y);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.deepEqual(await page.evaluate(()=>{
      const {year,character}=__game;
      return [year.fieldActive,character.walking,[character.pos.x,character.pos.z],JSON.stringify(year.state)];
    }),[true,false,miss.pos,miss.state]);
    // 카메라를 돌려도 재료가 보이고 각각의 닿는 곳이 바뀐다.
    await page.tap('#cam-right');
    await page.waitForTimeout(1100);
    let p=await points();assert.ok(p.every((q,i)=>q.usable&&q.hit==='life:year:'+id+':care-'+i),JSON.stringify(p));
    await page.screenshot({path:out+'-field-'+id+'-before.png'});
    const need=id==='orchard'?['ripe']:id==='hive'?['bee']:['tangle'];
    const wrongPoint=p.find(q=>!need.includes(q.kind)),beforeField=await page.evaluate(()=>JSON.stringify(__game.year.state));
    await page.touchscreen.tap(wrongPoint.x,wrongPoint.y);
    assert.equal(await page.evaluate(()=>JSON.stringify(__game.year.state)),beforeField);
    for(let n=0;n<(id==='ranch'?2:1);n++){
      p=await points();const q=p.find(q=>need.includes(q.kind)&&!q.done);
      assert.ok(q);await page.touchscreen.tap(q.x,q.y);
    }
    assert.ok(await page.evaluate(id=>__game.year.state.cared.includes(id),id));
    await page.screenshot({path:out+'-field-'+id+'-done.png'});
    await page.tap('#year-field [data-field=pick]');
    assert.equal(await page.evaluate(id=>__game.year.state.picked[id],id),2);
    assert.equal(await page.locator('#year-panel [data-work="'+id+'"] img').count(),2);
    assert.equal(await page.evaluate(()=>__game.year.fieldActive),false);
    assert.equal(await page.locator('#year-field:not([hidden])').count(),0);
    assert.equal(await page.locator('body[data-year-field]').count(),0);
  }
  logs.push('세 생산지 돌봄, 잘못 고르기, 수확 초기화, 다섯 화면 크기 및 3D 터치와 빗나감 확인');

  // 현장을 그만둔 뒤에는 같은 손의 끝을 흘려보내되, 다음 손가락부터 걷기와 낚시를 다시 쓸 수 있어야 한다.
  await go('fair',8,-18);
  await page.tap('#year-panel [data-act=next]');
  await go('orchard',60,-22);
  await page.tap('#year-panel [data-field=open]');
  await page.waitForFunction(()=>__game.year.fieldActive&&__game.view.closeAmount>.97,null,{timeout:30000});
  await page.tap('#year-field [data-field=close]');
  assert.equal(await page.evaluate(()=>__game.year.fieldActive),false);
  await page.waitForFunction(()=>__game.view.closeAmount<.03,null,{timeout:30000});
  const walk=await page.evaluate(()=>{
    const {character,view}=__game;
    const before=[character.pos.x,character.pos.z];
    for(let y=100;y<innerHeight-100;y+=24)for(let x=50;x<innerWidth-50;x+=24){
      if(document.elementFromPoint(x,y)?.id!=='scene'||view.pickFront(x,y))continue;
      const pt=view.groundPoint(x,y);
      if(pt&&Math.hypot(pt.x-before[0],pt.z-before[1])>3)return {x,y,before};
    }
  });
  assert.ok(walk);
  await page.touchscreen.tap(walk.x,walk.y);
  assert.equal(await page.evaluate(()=>__game.character.walking),true);
  await page.evaluate(()=>{
    const c=__game.character;
    for(let i=0;c.walking&&i<4000;i++)c.update(1/60);
  });
  assert.ok(await page.evaluate(before=>Math.hypot(__game.character.pos.x-before[0],__game.character.pos.z-before[1])>1,walk.before));
  await page.evaluate(()=>{
    const {character,view}=__game;
    character.setPlace('yard',24.5,18.5,0);view.snapFocus(24.5,18.5);
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const water=await page.evaluate(()=>__game.view.screenPoint(27.5,18));
  assert.ok(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.id==='scene'&&__game.fishing.isWater(__game.view.groundPoint(p.x,p.y)),water));
  await page.touchscreen.tap(water.x,water.y);
  assert.notEqual(await page.evaluate(()=>__game.fishing.phase),'idle');
  await page.evaluate(()=>__game.fishing.cancel());
  logs.push('현장 종료 뒤 일반 걷기와 연못 낚시 터치 복귀 확인');
  // 겨울에 이미 모은 양털로 담요를 만들고, 실제 안내 단추를 따라 주민에게 전달한다.
  await go('fair',8,-18);
  const guide=async id=>{
    const button=page.locator('#year-panel [data-guide="'+id+'"]');
    await button.tap({timeout:15000});
    await page.evaluate(()=>{
      const {character:c,life,year}=__game;
      for(let i=0;c.walking&&i<4000;i++)c.update(1/60);
      life.update(.016);year.update(.016);
    });
    if(id==='fair')assert.equal(await page.locator('#year-title').textContent(),sites[id][0]);
    else assert.equal(await page.evaluate(()=>document.body.dataset.yearField),id);
  };
  // 카메라가 새 장소까지 따라온 뒤 3D 물체가 실제 캔버스에 보이고 해당 판정이 앞에 있는지 확인한다.
  const benchTap=async (name,key)=>{
    const p=await page.evaluate(async ([name,key])=>{
      const {view,year}=__game,deadline=performance.now()+30000;
      const hit=view.outside.getObjectByName('Year-bench-'+name);
      let previous=null,stable=0,actual=null;
      while(performance.now()<deadline){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(!year.fieldActive||view.closeAmount<.99||!hit.visible){
          previous=null;stable=0;continue;
        }
        const world=hit.getWorldPosition(hit.position.clone());
        const {x,y}=view.screenPoint(world.x,world.z,world.y);
        actual=document.elementFromPoint(x,y)?.id==='scene'?view.pickFront(x,y)?.special:null;
        if(actual!=='life:year:'+key){previous=null;stable=0;continue;}
        stable=previous&&Math.hypot(x-previous.x,y-previous.y)<=1?stable+1:0;
        previous={x,y};
        if(stable>=2)return previous;
      }
      throw new Error(JSON.stringify({name,key,actual,previous,active:year.fieldActive,zoom:view.closeAmount}));
    },[name,key]);
    assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y),JSON.stringify({name,key,p}));
    logs.push(JSON.stringify({bench:key,tap:p}));
    await page.touchscreen.tap(p.x,p.y);
  };
  await page.setViewportSize({width:320,height:568});
  await guide('shop');
  const beforeWool=await page.evaluate(()=>__game.year.state.bag.wool);
  await benchTap('left','shop:bench-wool');
  assert.equal(await page.evaluate(()=>__game.year.state.bag.wool),beforeWool);
  await page.screenshot({path:out+'-bench-small.png'});
  await page.tap('#year-field [data-bench=list]');
  assert.equal(await page.evaluate(()=>__game.year.state.bag.wool),beforeWool);

  // 재료가 두 벌 있어도 3D 완성품 한 번 터치가 결과 창의 같은 자리 단추까지 누르지 않아야 한다.
  const pieBefore=await page.evaluate(()=>({
    apple:__game.year.state.bag.apple,honey:__game.year.state.bag.honey,pie:__game.year.state.bag.pie
  }));
  assert.ok(pieBefore.apple>=2&&pieBefore.honey>=2,JSON.stringify(pieBefore));
  await page.tap('#year-panel [data-workbench=pie]');
  await benchTap('left','shop:bench-apple');
  await benchTap('right','shop:bench-honey');
  await benchTap('middle','shop:bench-finish');
  assert.deepEqual(await page.evaluate(()=>({
    apple:__game.year.state.bag.apple,honey:__game.year.state.bag.honey,pie:__game.year.state.bag.pie,
    panel:document.querySelector('#year-panel').open
  })),{apple:pieBefore.apple-1,honey:pieBefore.honey-1,pie:pieBefore.pie+1,panel:true});
  assert.equal(await page.locator('#year-panel [data-work=pie] img').count(),3);
  logs.push('완성품 한 번 터치에서 파이 하나만 제작하고 결과 창 유지 확인');

  for(const [width,height] of [[320,568],[844,390]]){
    await page.setViewportSize({width,height});
    const result=await page.locator('#year-panel').evaluate(async panel=>{
      const images=[...panel.querySelectorAll('img')];
      await Promise.all(images.map(img=>img.decode()));
      const body=panel.querySelector('section');
      return {fit:body.scrollWidth<=body.clientWidth+1,drawn:images.length>5&&images.every(img=>img.naturalWidth>0)};
    });
    assert.deepEqual(result,{fit:true,drawn:true});
    await page.screenshot({path:out+'-workshop-'+width+'.png'});
  }
  await page.tap('#year-panel [data-workbench=cloth]');
  await page.tap('#cam-right');await page.waitForTimeout(1100);
  await benchTap('left','shop:bench-wool');
  await benchTap('middle','shop:bench-finish');
  assert.equal(await page.evaluate(()=>__game.year.state.bag.wool),beforeWool-3);
  assert.equal(await page.locator('#year-panel [data-work=cloth] img').count(),2);
  await guide('market');
  const beforeCoins=await page.evaluate(()=>__game.year.state.bag.coin);
  await benchTap('left','market:bench-cloth');
  await page.screenshot({path:out+'-handover.png'});
  await benchTap('right','market:bench-finish');
  logs.push('작업대 세로 취소·가로 회전·완성품 확정과 주민 직접 전달 확인');
  assert.equal(await page.evaluate(()=>__game.year.state.bag.coin),beforeCoins+12);
  assert.equal(await page.locator('#year-panel [data-act=help]').count(),0);
  await guide('fair');
  assert.match(await page.locator('#year-panel .letter').textContent(),/양털 무릎담요/);
  await page.screenshot({path:out+'-letter.png'});
  await page.tap('#year-panel [data-act=next]');
  assert.ok(await page.evaluate(()=>{
    const scene=__game.view.outside;
    return scene.getObjectByName('Year-gift-3').visible&&scene.getObjectByName('Year-season-0').visible&&
      !scene.getObjectByName('Year-season-3').visible&&__game.year.state.deliveries[3]===1;
  }));
  assert.equal(await page.locator('#year-panel .letter').count(),1);
  await page.tap('#year-panel header button');
  await page.evaluate(()=>__game.view.snapFocus(8,-20));
  await page.waitForTimeout(400);
  await page.screenshot({path:out+'-spring-gifts.png'});
  await compareHands('봄 축제 마당');
  logs.push('공방 두 화면 삽화·길안내·겨울 담요 전달과 봄 답장·마당 장식 유지 확인');
  // 주민을 누른 바로 그 위치에 다음 길안내가 나타나도 새 터치 전에는 떠나지 않는다.
  await page.setViewportSize({width:360,height:800});
  await go('fair',8,-18);
  await guide('market');
  await benchTap('left','market:bench-pie');
  const beforeGift=await page.evaluate(()=>{
    const s=__game.year.state;
    return {coin:s.bag.coin,pie:s.bag.pie,friend:s.friends['단이']||0};
  });
  await benchTap('right','market:bench-finish');
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(()=>{
    const s=__game.year.state;
    return {coin:s.bag.coin,pie:s.bag.pie,friend:s.friends['단이'],
      open:document.querySelector('#year-panel').open,walking:__game.character.walking};
  }),{coin:beforeGift.coin+12,pie:beforeGift.pie-1,friend:beforeGift.friend+1,open:true,walking:false});
  await guide('fair');
  assert.match(await page.locator('#year-panel .letter[data-season="0"]').textContent(),/꽃무늬 파이 접시/);
  await page.tap('#year-panel header button');
  logs.push('360×800 주민 한 번 터치로 파이 하나 전달, 보상 한 번, 다음 터치에만 마당으로 이동 확인');
  await page.setViewportSize(original);
  logs.push('320×568·360×640·844×390 출발 및 둘째 구간 다섯 단추 전체 표시 검증');
}

