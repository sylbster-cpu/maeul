// 공개 체험판과 같은 파일을 Chromium에서 로딩한다. CDN을 시험 응답으로 바꾸지 않는다.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base=process.env.PREVIEW_URL||'http://localhost:5173/preview/v6/';
const out='shots/preview-v6';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
let failures=0;
try{
 for(const c of [{label:'portrait-new',width:390,height:844,villager:1},{label:'landscape-new',width:844,height:390,villager:1},{label:'portrait-old',width:360,height:640,villager:0},{label:'reduced-new',width:360,height:640,villager:1,calm:true}]){
  const context=await browser.newContext({viewport:{width:c.width,height:c.height},deviceScaleFactor:c.label==='portrait-new'?2:1,hasTouch:true,isMobile:true,reducedMotion:c.calm?'reduce':'no-preference'});
  await context.addInitScript(()=>{
    window.__originalStore=window.localStorage;
    window.__originalStore.setItem('house-lab-web:preview-smoke','production');
    window.sessionStorage.setItem('maeul-preview:20261210:local:preview-smoke-legacy','old-tab');
  });
  const page=await context.newPage(),errors=[],failed=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))failed.push(r.status()+' '+r.url());});
  await context.route('**/*',r=>r.request().url().startsWith(new URL(base).origin+'/')?r.continue():r.abort());
  try{
   await page.goto(base+'?villager='+c.villager+'&hour=12',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.__ready===true&&document.getElementById('loading')?.hidden,null,{timeout:60000});
   const a=await page.evaluate(()=>({villager:!!window.__game.character.figure.userData.villager,place:window.__game.character.place,scene:document.getElementById('scene').width,isolated:localStorage.getItem('house-lab-web:preview-smoke')===null,production:window.__originalStore.getItem('house-lab-web:preview-smoke'),three:!!window.__game.view.renderer}));
   assert.equal(a.villager,!!c.villager);assert.equal(a.place,'yard');assert.ok(a.scene>0&&a.three&&a.isolated);assert.equal(a.production,'production');
   if(c.villager){
    const face=await page.evaluate(async()=>{
      const {applyVillagerMotion}=await import('./src/villager-motion.js');
      const THREE=await import('./src/three.js');
      const art=window.__game.character.figure.userData.villager,b=n=>art.bones[art.ids[n]];
      applyVillagerMotion(THREE,art,{mood:'happy',time:4.62,calm:false});
      const blink=b('eyeL').scale.y,smile=b('mouth').scale.y;
      applyVillagerMotion(THREE,art,{mood:'idle',time:4.62,calm:true});
      return {blink,smile,calm:b('eyeL').scale.y,groups:art.mesh.geometry.groups.length};
    });
    assert.ok(face.blink<.1&&face.smile>1&&face.calm===1&&face.groups===2);
   }
   await page.screenshot({path:out+'/'+c.label+'-yard.png'});
   if(c.label==='portrait-new'){
    await page.evaluate(()=>{const g=window.__game;g.character.teleport(22.5,11.5);g.view.snapFocus(22.5,11.5);g.view.setQuality('standard');});
    const settle=()=>page.evaluate(()=>new Promise(resolve=>{let n=12;function tick(){if(--n===0)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick);}));
    await settle();
    const standard=await page.evaluate(()=>window.__game.view.renderBudget);
    await page.screenshot({path:out+'/portrait-standard-quality.png'});
    await page.evaluate(()=>window.__game.view.setQuality('light'));await settle();
    const light=await page.evaluate(()=>window.__game.view.renderBudget);
    assert.equal(standard.shadowSize,2048);assert.equal(light.shadowSize,1024);
    assert.ok(standard.pixelRatio>light.pixelRatio&&light.pixelRatio<=1,JSON.stringify({standard,light}));
    assert.ok(light.visibleTreeTriangles<standard.visibleTreeTriangles,JSON.stringify({standard,light}));
    assert.ok(light.treeTriangles<standard.treeTriangles,JSON.stringify({standard,light}));
    console.log('그리기 예산 '+JSON.stringify({standard,light}));
    await page.screenshot({path:out+'/portrait-light.png'});
    await page.evaluate(()=>window.__game.view.setQuality('standard'));await settle();
    const restored=await page.evaluate(()=>window.__game.view.renderBudget);
    assert.equal(restored.shadowSize,2048);assert.equal(restored.pixelRatio,standard.pixelRatio);
    assert.equal(restored.visibleTreeTriangles,standard.visibleTreeTriangles);
    assert.equal(restored.treeTriangles,standard.treeTriangles);
    // 실제 낚시 화면의 대기 자세에서 오른손이 손잡이에 닿는지 확인한다.
    await page.evaluate(()=>{
     const g=window.__game;g.character.teleport(24.5,18.5);g.view.snapFocus(24.5,18.5);
     g.fishing.setRandom(()=>.8);g.fishing.start({x:27.5,z:18});
    });
    await page.waitForFunction(()=>window.__game.fishing.phase==='wait'&&window.__game.fishing.fx.rodGrip?.[0]?.closed,null,{timeout:30000});
    const grip=await page.evaluate(()=>window.__game.fishing.fx.rodGrip);
    assert.ok(grip[0].closed&&grip[0].error<.025&&!grip[1].closed,JSON.stringify(grip));
    await page.screenshot({path:out+'/portrait-fishing-grip.png'});
    await page.evaluate(()=>window.__game.fishing.cancel());
   }
   await page.locator('#place-toggle').tap();await page.waitForFunction(()=>window.__game.character.place==='main',null,{timeout:20000});
   await page.screenshot({path:out+'/'+c.label+'-room.png'});
   await page.locator('#place-toggle').tap();await page.waitForFunction(()=>window.__game.character.place==='yard',null,{timeout:20000});
   // 곤충 도감: 메뉴에서 실제로 눌러 열고, 서식처 넷과 카드 여덟 장이 화면 안에 놓이는지 본다(2026-12-14 Claude)
   await page.locator('#menu-toggle').tap();await page.locator('#menu button',{hasText:'곤충 도감'}).tap();
   await page.waitForFunction(()=>document.getElementById('village-life-panel')?.open,null,{timeout:10000});
   const bookView=await page.evaluate(()=>{const d=document.getElementById('village-life-panel'),r=d.getBoundingClientRect();return {cards:d.querySelectorAll('.bug-card').length,groups:d.querySelectorAll('h3').length,inside:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,sideways:d.scrollWidth>d.clientWidth+1};});
   assert.deepEqual(bookView,{cards:8,groups:4,inside:true,sideways:false},JSON.stringify(bookView));
   await page.screenshot({path:out+'/'+c.label+'-insect-book.png'});
   await page.locator('#village-life-panel .life-close').tap();
   assert.equal(await page.evaluate(()=>document.getElementById('village-life-panel').open),false);
   const stored=await page.evaluate(()=>{
     const saved=window.__game.saveNow();
     localStorage.setItem('preview-smoke-durable','kept');
     sessionStorage.setItem('preview-smoke-transient','tab-only');
     return {saved,house:JSON.parse(localStorage.getItem('house-lab-web:save')).state,legacy:localStorage.getItem('preview-smoke-legacy'),native:window.__originalStore.getItem('maeul-preview:v6:local:preview-smoke-durable'),production:window.__originalStore.getItem('house-lab-web:preview-smoke')};
   });
   assert.ok(stored.saved&&stored.house);assert.equal(stored.legacy,'old-tab');assert.equal(stored.native,'kept');assert.equal(stored.production,'production');
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__ready===true&&document.getElementById('loading')?.hidden,null,{timeout:60000});
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('preview-smoke-transient')),'tab-only');
   if(c.label==='portrait-new'){
    // 같은 브라우저에서 탭을 닫고 새 탭을 열어 실제 집과 장기 기록을 읽는다.
    await page.close();
    const reopened=await context.newPage();
    reopened.on('pageerror',e=>errors.push(String(e)));reopened.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))failed.push(r.status()+' '+r.url());});
    await reopened.goto(base+'?villager=1&hour=12',{waitUntil:'domcontentloaded'});
    await reopened.waitForFunction(()=>window.__ready===true&&document.getElementById('loading')?.hidden,null,{timeout:60000});
    const loaded=await reopened.evaluate(()=>({house:window.__game.store.state,durable:localStorage.getItem('preview-smoke-durable'),transient:sessionStorage.getItem('preview-smoke-transient'),legacy:localStorage.getItem('preview-smoke-legacy'),production:window.__originalStore.getItem('house-lab-web:preview-smoke')}));
    assert.deepEqual(loaded.house,stored.house);assert.equal(loaded.durable,'kept');assert.equal(loaded.transient,null);assert.equal(loaded.legacy,'old-tab');assert.equal(loaded.production,'production');
    // 다른 탭의 실제 저장 이벤트가 체험판 집 키만 알아보는지 확인한다.
    await reopened.evaluate(()=>{window.__previewEvents=[];window.addEventListener('storage',e=>{const k=window.__maeulPreviewStorageKey(e);if(k!==undefined)window.__previewEvents.push(k);});});
    const other=await context.newPage();await other.goto(base+'?villager=1&hour=12',{waitUntil:'domcontentloaded'});
    await other.waitForFunction(()=>window.__ready===true,null,{timeout:60000});
    await other.evaluate(()=>{localStorage.setItem('preview-smoke-cross-tab','yes');window.__originalStore.setItem('house-lab-web:preview-smoke-other','production-only');});
    await reopened.waitForFunction(()=>window.__previewEvents.includes('preview-smoke-cross-tab'));
    assert.ok(!(await reopened.evaluate(()=>window.__previewEvents.includes('house-lab-web:preview-smoke-other'))));
    await other.close();await reopened.close();
    console.log('통과  새 탭 장기 저장·이전 탭 옮김·저장 알림 격리');
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);console.log('통과  '+c.label+' 시작·집 왕복·재시작·저장 격리');
  }catch(e){failures++;console.error('실패  '+c.label+' '+String(e)+' '+JSON.stringify({errors,failed}));await page.screenshot({path:out+'/'+c.label+'-failed.png'}).catch(()=>{});}
  finally{await context.close();}
 }
}finally{await browser.close();}
if(failures)process.exitCode=1;
