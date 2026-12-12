// V6 전용 페이지에서 실제 렌더러가 꽃을 그렸는지 검사한다.
// 시험용 응답에서 렌더 호출 앞뒤에 관측기만 삽입한다. 게임의 기하, 카메라, 렌더링은 변경하지 않는다.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base=process.env.PREVIEW_URL||'http://localhost:5173/preview/v6/';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname),'로컬 시험 서버만 사용');
const out='shots/preview-v6';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
 for(const [width,height] of [[390,844],[844,390]]){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[],failed=[];
  await context.addInitScript(()=>{
   window.__flowerProbe={frames:0,drawn:0,expected:0,calls:0,ids:0};let draws=new Set(),meshes=[];
   window.__flowerBefore=scene=>{
    draws=new Set();meshes=[];
    scene.traverse(o=>{
     if(o.isInstancedMesh&&o.name==='VisibleDecoration'){
      meshes.push(o);
      o.onAfterRender=()=>{draws.add(o);};
     }
    });
   };
   window.__flowerAfter=renderer=>{
    const p=window.__flowerProbe;
    p.frames++;p.expected=meshes.reduce((n,o)=>n+o.count,0);
    p.drawn=[...draws].reduce((n,o)=>n+o.count,0);p.ids=meshes.length;p.calls=renderer.info.render.calls;
   };
  });
  const origin=new URL(base).origin;
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(!url.startsWith(origin+'/'))return route.abort();
   if(!/\/src\/(music-view|shelter-view)\.js(?:\?|$)/.test(url))return route.continue();
   const response=await route.fetch(),source=await response.text(),anchor='renderer.render(scene,camera);';
   assert.equal(source.split(anchor).length,2,'렌더 관측 지점 확인');
   return route.fulfill({response,body:source.replace(anchor,'window.__flowerBefore(scene);'+anchor+'window.__flowerAfter(renderer);')});
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))failed.push(r.status()+' '+r.url());});
  try{
   for(const c of [{path:'music.html',canvas:'#music-canvas',count:34,name:'music'},{path:'shelter.html?preview=1',canvas:'#shelter-canvas',count:59,name:'shelter'}]){
    await page.goto(new URL(c.path,base).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__ready===true&&window.__flowerProbe?.frames>=2,null,{timeout:60000});
    const p=await page.evaluate(()=>window.__flowerProbe);
    assert.ok(await page.locator(c.canvas).isVisible());assert.equal(p.ids,1);assert.equal(p.expected,c.count);
    assert.equal(p.drawn,c.count,'꽃이 실제 장면 렌더 호출에 제출됨');assert.ok(p.calls>0);
    await page.screenshot({path:out+'/scene-'+c.name+'-'+width+'.png'});
    console.log('SCENE '+JSON.stringify({name:c.name,width,height,...p}));
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  }finally{await context.close();}
 }
 // 브라우저 이동·회전·품질 전환 내구 시험. 실제 휴대폰의 FPS 또는 발열 검사가 아니다.
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const origin=new URL(base).origin,errors=[],failed=[];
 await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))failed.push(r.status()+' '+r.url());});
 try{
  await page.goto(base+'?villager=1&hour=12&fps=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__ready===true&&document.getElementById('loading')?.hidden,null,{timeout:60000});
  const report=await page.evaluate(async()=>{
   const g=window.__game,v=g.view,r=v.renderer;
   const trees=v.outside.children.filter(o=>o.children.filter(c=>c.geometry?.name==='canopy').length===2&&v.trees.some(t=>t.x===o.position.x&&t.z===o.position.z));
   const signature=()=>trees.map(t=>{const m=t.children.find(c=>c.geometry?.name==='canopy');return (m.geometry.index?.count??m.geometry.attributes.position.count)/3;});
   if(trees.length!==20)throw new Error('마당 나무 20그루를 찾지 못함: '+trees.length);
   const frames=[],render=r.render.bind(r);let previous=null;
   r.render=(...args)=>{const sig=signature(),changed=previous?sig.filter((n,i)=>n!==previous[i]).length:0,shadow=r.shadowMap.needsUpdate;previous=sig;
    const result=render(...args);frames.push({at:performance.now(),changed,shadow,info:{...r.info.render},quality:v.renderBudget.quality});
    return result;};
   const wait=n=>new Promise(resolve=>{function tick(){if(--n<=0)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick);});
   const checkpoints=[];
   try{
    for(const q of ['light','standard']){
     v.setQuality(q);
     const first=frames.length;
     for(const [i,[x,z]] of [[12,12.6],[22.5,11.5],[12,-26],[46,-28],[22.5,11.5],[12,12.6]].entries()){
      g.character.teleport(x,z);v.snapFocus(x,z);if(i%2)v.rotateCamera(1);
      if(i===2)v.zoomBy(.9);if(i===4)v.zoomBy(1/.9);
      await wait(15);
      checkpoints.push({q,x,z,budget:v.renderBudget,fps:g.fpsMeter.shown});
     }
     const part=frames.slice(first);if(part.length<80)throw new Error('프레임 부족 '+part.length);
    }
   }finally{r.render=render;}
   const deltas=frames.slice(1).map((f,i)=>f.at-frames[i].at).sort((a,b)=>a-b);
   return {checkpoints,frames:frames.length,changes:frames.reduce((n,f)=>n+f.changed,0),shadowFrames:frames.filter(f=>f.shadow).length,
    missedShadow:frames.filter(f=>f.changed&&!f.shadow).length,intervalMs:{median:deltas[Math.floor(deltas.length*.5)],p95:deltas[Math.floor(deltas.length*.95)]}};
  });
  assert.ok(report.frames>=160);assert.ok(report.changes>0);assert.equal(report.missedShadow,0);
  assert.ok(report.checkpoints.every(c=>c.budget.calls>0&&c.budget.trees===20));
  assert.ok(report.checkpoints.every(c=>c.q==='light'?c.budget.mediumTrees===0&&c.budget.shadowSize===1024:c.budget.shadowSize===2048));
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  fs.writeFileSync(out+'/scene-movement.json',JSON.stringify(report,null,2));
  await page.screenshot({path:out+'/scene-movement.png'});
  console.log('MOVEMENT '+JSON.stringify(report));
 }finally{await context.close();}
}finally{await browser.close();}
