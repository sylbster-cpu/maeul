// 초기화 회귀: WebGL 브라우저로 일반/새 주민, 움직임 줄이기 및 세로/가로 첫 화면을 열어 로딩 종료를 확인한다.
// tools/shot.mjs에서 불러 사용할 수 있는 시나리오. 실제 WebGL과 CDN 연결이 필요하다.
export default async function startupPreview(page,{logs}){
 const errors=[];const onError=e=>errors.push(String(e));page.on('pageerror',onError);
 try{
  for(const reducedMotion of ['no-preference','reduce'])for(const [width,height] of [[390,844],[844,390]])for(const villager of ['0','1']){
   await page.emulateMedia({reducedMotion});await page.setViewportSize({width,height});
   const url=new URL(page.url());url.searchParams.set('villager',villager);errors.length=0;
   try{await page.goto(url.href);await page.waitForFunction(()=>window.__ready===true&&document.getElementById('loading')?.hidden,{},{timeout:30000});
    await page.waitForTimeout(500);if(errors.length)throw Error(errors.join('; '));
    logs.push('통과 초기화 '+villager+' '+reducedMotion+' '+width+'x'+height);
   }catch(error){logs.push('실패 초기화 '+villager+' '+reducedMotion+' '+width+'x'+height+' '+String(error)+' '+errors.join('; '));}
  }
 }finally{page.off('pageerror',onError);}
}
