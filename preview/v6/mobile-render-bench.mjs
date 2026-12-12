// 로컬 V6 원본과 후보를 동일한 조건에서 비교한다. 운영 서버와 저장 공간은 쓰지 않는다.
import {chromium} from 'playwright';
import fs from 'node:fs';
const bases={before:process.env.BASELINE_URL,after:process.env.CANDIDATE_URL};
if(Object.values(bases).some(s=>!s||!['localhost','127.0.0.1','[::1]'].includes(new URL(s).hostname)))throw new Error('Local preview servers only');
const out='shots/mobile-render-bench';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const results=[],scenes=[['yard-start',null],['yard-east',[22.5,11.5]],['plaza',[12,-26]],['meadow',[46,-28]]];
const views=[[390,844],[844,390]].filter(([w])=>!process.env.BENCH_WIDTH||w===Number(process.env.BENCH_WIDTH));
const qualities=['standard','light'].filter(q=>!process.env.BENCH_QUALITY||q===process.env.BENCH_QUALITY);
const n=Number(process.env.BENCH_FRAMES||60),warmup=Number(process.env.BENCH_WARMUP||20);
try{
 for(const [width,height] of views)for(const quality of qualities)for(const [label,base] of Object.entries(bases)){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{let s=123456789;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);});
  const origin=new URL(base).origin;
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
   const u=new URL(base);u.searchParams.set('villager','1');u.searchParams.set('hour','12');
   await page.goto(u.href,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__ready===true&&document.getElementById('loading')?.hidden,null,{timeout:60000});
   await page.evaluate(q=>{const g=window.__game;g.view.setQuality(q);const r=g.view.renderer;
    const originalShadow=r.shadowMap.render.bind(r.shadowMap),originalRender=r.render.bind(r);let shadow=null;
    r.shadowMap.render=(...args)=>{const a={...r.info.render};try{return originalShadow(...args);}finally{const b=r.info.render;shadow={calls:b.calls-a.calls,triangles:b.triangles-a.triangles};}};
    window.__mobileFrames=[];
    r.render=(...args)=>{shadow=null;const t=performance.now();try{return originalRender(...args);}finally{window.__mobileFrames.push({mainCalls:r.info.render.calls,mainTriangles:r.info.render.triangles,shadowCalls:shadow?.calls??0,shadowTriangles:shadow?.triangles??0,submitMs:performance.now()-t,at:performance.now()});if(window.__mobileFrames.length>180)window.__mobileFrames.shift();}};
   },quality);
   for(const [scene,pos] of scenes){
    if(pos)await page.evaluate(([x,z])=>{const g=window.__game;g.character.teleport(x,z);g.view.snapFocus(x,z);},pos);
    const m=await page.evaluate(async({n,warmup})=>{const frames=n=>new Promise(resolve=>{function tick(){if(--n<=0)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick);});await frames(warmup);window.__mobileFrames.length=0;await frames(n);return {budget:window.__game.view.renderBudget,data:window.__mobileFrames.slice(),canvas:{width:document.getElementById('scene').width,height:document.getElementById('scene').height},position:{...window.__game.character.pos}};},{n,warmup});
    if(errors.length)throw new Error(errors.join('\n'));if(m.data.length<Math.floor(n*.8))throw new Error('Insufficient rendered frames');
    const name=[label,width,height,quality,scene].join('-');await page.screenshot({path:out+'/'+name+'.png'});
    const pct=(v,p)=>v[Math.floor((v.length-1)*p)],stats={};
    for(const k of ['mainCalls','mainTriangles','shadowCalls','shadowTriangles','submitMs']){const v=m.data.map(f=>f[k]).sort((a,b)=>a-b);stats[k]={min:v[0],median:pct(v,.5),p95:pct(v,.95),max:v.at(-1)};}
    const timings=m.data.slice(1).map((f,i)=>f.at-m.data[i].at).sort((a,b)=>a-b),frameIntervalMs={median:pct(timings,.5),p95:pct(timings,.95)};
    const row={name,stats,frameIntervalMs,shadowFrames:m.data.filter(f=>f.shadowCalls>0).length,budget:m.budget,canvas:m.canvas,position:m.position,frames:m.data.length};
    results.push({...row,data:m.data});console.log('BENCH '+JSON.stringify(row));
   }
  }finally{await context.close();}
 }
}finally{await browser.close();fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));}
