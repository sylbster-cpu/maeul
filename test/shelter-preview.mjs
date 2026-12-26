// 실제 서버를 사용하지 않는 독립 조작 체험. 기존 집 저장을 건드리지 않는지 확인한다.
// TOUCH=1 node tools/shot.mjs /shelter.html?preview=1 shots/shelter-preview 360 640 test/shelter-preview.mjs
import assert from 'node:assert/strict';
export default async function shelterPreview(page,{out,logs}){
  const g=fn=>page.evaluate(fn);
  const say=(text,condition,info='')=>{logs.push((condition?'통과  ':'실패  ')+text+' '+info);assert.ok(condition,text);};
  const tap=async cell=>{
    const p=await page.evaluate(c=>window.__shelterPreview.view.projectCell(c),cell);
    await page.touchscreen.tap(p.x,p.y);
  };
  const item=async (mark,slot)=>{
    const p=await page.evaluate(([m,s])=>window.__shelterPreview.view.projectItem(m,s),[mark,slot]);
    assert.ok(p);await page.touchscreen.tap(p.x,p.y);
  };
  const read=()=>g(()=>({mode:window.__shelterPreview.mode,state:window.__shelterPreview.state,sheet:window.__shelterPreview.sheet}));
  const before=await g(()=>{
    localStorage.setItem('house-lab-web:save','test-house');
    localStorage.setItem('house-lab-web:fishing','test-fishing');
    localStorage.setItem('maeul:gathering','test-gathering');
    return {saved:Object.entries(localStorage).sort(),width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,stage:document.getElementById('stage').getBoundingClientRect().height};});
  const viewport=page.viewportSize(), portrait=viewport.height>viewport.width;
  say('한 화면에 걷는 장면이 넓게 보인다',before.width<=viewport.width&&before.height<=viewport.height&&
    before.stage/viewport.height>=(portrait?0.75:0.70),JSON.stringify(before));
  const initial=await read();say('친구 가구와 내 빈 슬롯이 보인다',Object.keys(initial.state.items.wind).length===4&&Object.keys(initial.state.items.tree).length===0);
  // 나눔 바구니(2026-12-16): 흉내 친구가 놓은 순무 바구니 위에 씨앗 표시가 뜨고, 걷기 화면에서 누르면 씨앗을 나눠 받는다
  await page.waitForFunction(()=>window.__shelterPreview.view.shareMarks.length===1);
  const shareTag=await g(()=>{
    const tag=document.querySelector('.share-tag').getBoundingClientRect(),stage=document.getElementById('stage').getBoundingClientRect(),at=window.__shelterPreview.view.projectItem('wind','3');
    return {marks:window.__shelterPreview.view.shareMarks,text:document.querySelector('.share-tag').textContent,message:document.getElementById('message').textContent,
      inside:tag.left>=stage.left&&tag.right<=stage.right&&tag.top>=stage.top&&tag.bottom<=stage.bottom,above:tag.bottom<=at.y+2&&Math.abs((tag.left+tag.right)/2-at.x)<12};});
  say('나눠 받을 수 있는 친구 바구니 위에 씨앗 표시가 뜨고 들어올 때 알린다',shareTag.marks.join()==='wind-3'&&shareTag.text==='씨앗'&&shareTag.inside&&shareTag.above&&
    shareTag.message==='친구의 바구니를 누르면 씨앗을 나눠 받습니다',JSON.stringify(shareTag));
  await page.screenshot({path:out+'-0-share.png'});
  // 함께 걷기와 손인사(8단계): 흉내 친구 '바람'이 표식 색 옷과 이름표로 보이고, 걷고, 인사를 받아 준다
  await page.waitForFunction(()=>window.__shelterPreview.view.friends.length===1);
  await g(()=>window.__previewFriend.stop());
  const company=await g(()=>({friend:window.__shelterPreview.view.friends[0],sub:document.getElementById('sub').textContent,
    subFits:document.getElementById('sub').scrollWidth<=document.getElementById('sub').clientWidth,
    message:document.getElementById('message').textContent,
    buttons:[...document.querySelectorAll('#actions button, #social button')].filter(b=>!b.hidden).map(b=>[b.id,b.scrollWidth<=b.clientWidth+1,b.getBoundingClientRect().height>=44])}));
  say('흉내 친구가 처음부터 와 있고 머리말에 적힌다',company.friend.mark==='wind'&&company.friend.tag&&company.sub==='체험(저장 안 됨) · 흉내 친구 바람과 함께'&&company.subFits&&
    !company.message.includes('바람'),JSON.stringify(company));
  say('걷기 화면에 손인사·박수·앉기 버튼이 있고 글자가 잘리지 않는다',['wave','clap','sit'].every(id=>company.buttons.some(b=>b[0]===id))&&company.buttons.every(b=>b[1]&&b[2]),JSON.stringify(company.buttons));
  await item('wind','3');
  await page.waitForFunction(()=>window.__shelterPreview.view.shareMarks.length===0);
  say('친구 바구니를 누르면 씨앗을 나눠 받고 표시가 사라진다',await g(()=>document.getElementById('message').textContent==='바람의 순무 바구니에서 순무 씨앗을 나눠 받았습니다 · 초원의 밭에 심을 수 있습니다 (체험)'&&
    !document.querySelector('.share-tag')&&window.__shelterPreview.mode==='walk'&&Object.keys(window.__shelterPreview.state.items.wind).length===4));
  await item('wind','3');
  await page.waitForFunction(()=>document.getElementById('message').textContent.includes('내일'));
  say('같은 바구니에서는 그날 다시 받지 못한다',await g(()=>document.getElementById('message').textContent==='바람의 순무 바구니 · 오늘은 여기서 씨앗을 받았습니다 · 내일 다시 받을 수 있습니다'));
  await item('wind','0');
  say('씨앗을 나눠 주지 않는 친구 가구는 이름만 알린다',await g(()=>document.getElementById('message').textContent==='바람의 스툴'),await g(()=>document.getElementById('message').textContent));
  // 걷기 시작은 소식을 받은 그 자리에서 읽는다(짧은 걸음은 다음 확인 전에 끝날 수 있다)
  const setOff=await g(()=>{
    window.__keptWave=document.getElementById('wave');
    window.__previewFriend.walk(8.5,2.5);return window.__shelterPreview.view.friends[0].walking;});
  // 캐릭터는 목적지에서 0.1칸 안쪽에 멈출 수 있다(character.js 의 걸음 끝 처리)
  await page.waitForFunction(()=>{const f=window.__shelterPreview.view.friends[0];return !f.walking&&Math.abs(f.x-8.5)<0.15&&Math.abs(f.z-2.5)<0.15;},null,{timeout:20000});
  const tagged=await g(()=>{
    const tag=document.querySelector('.friend-tag[data-mark=wind]').getBoundingClientRect(),feet=window.__shelterPreview.view.projectCell('8_2');
    const stage=document.getElementById('stage').getBoundingClientRect();
    return {dx:Math.abs((tag.left+tag.right)/2-feet.x),above:feet.y-tag.bottom,inside:tag.top>=stage.top&&tag.bottom<=stage.bottom};});
  say('친구가 알린 자리까지 걸어가고 이름표가 머리 위를 따라간다',setOff&&tagged.dx<6&&tagged.above>20&&tagged.above<90&&tagged.inside,JSON.stringify(tagged));
  await page.tap('#wave');
  await page.waitForFunction(()=>window.__shelterPreview.view.character.waveAmount>0);
  say('친구 소식이 와도 누르던 버튼을 새로 만들지 않는다',await g(()=>window.__keptWave===document.getElementById('wave')));
  say('손인사를 누르면 내 캐릭터가 손을 든다',await g(()=>window.__shelterPreview.together.own.wave===1));
  await page.waitForFunction(()=>window.__shelterPreview.view.friends[0].wave>0,null,{timeout:20000});
  say('내가 손을 흔들면 친구가 마주 흔들고 알림이 뜬다',await g(()=>document.getElementById('message').textContent==='바람이 손을 흔듭니다'));
  await page.waitForFunction(()=>window.__shelterPreview.view.friends[0].wave>0.99||matchMedia('(prefers-reduced-motion: reduce)').matches);
  // 손을 드는 동안 이름표가 올라가 든 손을 가리지 않는다(2026-12-04 GPT 의견으로 찍어 보고 고침)
  const lifted=await g(()=>{
    const tag=document.querySelector('.friend-tag[data-mark=wind]').getBoundingClientRect(),feet=window.__shelterPreview.view.projectCell('8_2');
    return feet.y-tag.bottom;});
  say('친구가 손을 드는 동안 이름표가 올라간다',lifted>tagged.above+8,JSON.stringify({rest:tagged.above,lifted}));
  await page.screenshot({path:out+'-1b-wave.png'});
  await g(()=>window.__previewFriend.away());
  await page.waitForFunction(()=>window.__shelterPreview.view.friends.length===0);
  say('친구가 자리를 비우면 사라지고 머리말에서 빠진다',await g(()=>!document.getElementById('sub').textContent.includes('함께')&&
    document.getElementById('message').textContent==='바람이 자리를 비웠습니다'));
  await g(()=>window.__previewFriend.back());
  await page.waitForFunction(()=>window.__shelterPreview.view.friends.length===1);
  say('친구가 돌아오면 다시 보인다',await g(()=>document.getElementById('sub').textContent.endsWith('바람과 함께')));
  // 멀리(8칸쯤) 걸어 도착한 뒤의 생존 신호와 손인사가 친구를 출발 자리로 되돌리지 않는다(2026-12-04 GPT 검토 PR #67)
  await g(()=>window.__previewFriend.walk(2.5,8.5));
  await page.waitForFunction(()=>{const f=window.__shelterPreview.view.friends[0];return !f.walking&&Math.abs(f.x-2.5)<0.15&&Math.abs(f.z-8.5)<0.15;},null,{timeout:20000});
  const stayed=await g(()=>{
    const at=()=>{const f=window.__shelterPreview.view.friends[0];return {walking:f.walking,x:f.x,z:f.z};};
    window.__previewFriend.beat();const beat=at();
    window.__previewFriend.wave();const wave=at();
    return {beat,wave};});
  const still=p=>!p.walking&&Math.abs(p.x-2.5)<0.15&&Math.abs(p.z-8.5)<0.15;
  say('멀리 걸어 도착한 친구는 생존 신호와 손인사가 와도 제자리에 있다',still(stayed.beat)&&still(stayed.wave),JSON.stringify(stayed));
  await page.waitForFunction(()=>window.__shelterPreview.view.friends[0].wave>0);
  await page.waitForFunction(()=>window.__shelterPreview.view.character.waveAmount===0&&window.__shelterPreview.view.friends[0].wave===0,null,{timeout:20000});
  say('손인사를 마친 뒤에도 친구가 도착한 자리에 있다',still(await g(()=>{const f=window.__shelterPreview.view.friends[0];return {walking:f.walking,x:f.x,z:f.z};})));
  // 걷던 친구가 지금 선 바로 그 자리에 멈췄다고 알리면 가던 옛 길을 버리고 선다(2026-12-04 GPT 재검토 PR #67)
  await g(()=>window.__previewFriend.walk(9.5,8.5));
  await page.waitForFunction(()=>{const f=window.__shelterPreview.view.friends[0];return f.walking&&Math.hypot(f.x-2.5,f.z-8.5)>2;},null,{timeout:20000});
  const halted=await g(()=>{
    const f=window.__shelterPreview.view.friends[0],at={x:f.x,z:f.z};
    window.__previewFriend.settle(at.x,at.z);
    return {at,walking:window.__shelterPreview.view.friends[0].walking};});
  await page.waitForTimeout(1200);
  const rested=await g(()=>{const f=window.__shelterPreview.view.friends[0];return {walking:f.walking,x:f.x,z:f.z};});
  say('걷던 친구가 그 자리에 멈췄다고 알리면 옛 길을 버리고 선다',!halted.walking&&!rested.walking&&Math.hypot(rested.x-halted.at.x,rested.z-halted.at.z)<0.25,
    JSON.stringify({halted,rested}));
  await g(()=>window.__previewFriend.walk(2.5,8.5));
  await page.waitForFunction(()=>{const f=window.__shelterPreview.view.friends[0];return !f.walking&&Math.abs(f.x-2.5)<0.15&&Math.abs(f.z-8.5)<0.15;},null,{timeout:20000});
  // 끝난 손인사 알림이 계속 떠 있지 않고 걷기 안내로 돌아간다(2026-12-04 GPT 의견: 걷는 그림에 지난 인사 알림이 남았다)
  await page.waitForFunction(()=>document.getElementById('message').textContent==='누르거나 끌면 걷고, 두 손가락으로 둘러봅니다',null,{timeout:20000});
  say('친구 소식 알림은 잠깐 뒤 걷기 안내로 돌아간다',true);
  await page.screenshot({path:out+'-1-walk.png'});
  // 9단계 말풍선: 말하기 단추 → 화면 위쪽 입력 칸 → 내 머리 위 말풍선, 흉내 친구의 대답
  say('걷기 화면에 말하기 단추가 보이고 입력 칸은 닫혀 있다',await g(()=>{
    const open=document.getElementById('talk-open'),r=open.getBoundingClientRect();
    return !open.hidden&&document.getElementById('talk').hidden&&r.height>=44&&open.scrollWidth<=open.clientWidth+1;}));
  await page.tap('#talk-open');
  const opened=await g(()=>{
    const form=document.getElementById('talk').getBoundingClientRect(),stage=document.getElementById('stage').getBoundingClientRect();
    const note=document.getElementById('message').getBoundingClientRect();
    return {shown:!document.getElementById('talk').hidden,button:document.getElementById('talk-open').hidden,
      focus:document.activeElement===document.getElementById('talk-text'),top:form.top-stage.top,inside:form.left>=0&&form.right<=innerWidth,
      hint:getComputedStyle(document.getElementById('notice')).display,note:note.height,heights:[...document.querySelectorAll('#talk input,#talk button')].every(e=>e.getBoundingClientRect().height>=44),
      fit:[...document.querySelectorAll('#talk button')].every(b=>b.scrollWidth<=b.clientWidth+1)};});
  // 입력 칸이 열려 있는 동안 걷기 안내는 감춘다(말풍선 자리를 넓힌다). 친구 소식 같은 다른 알림은 입력 칸 아래에 뜬다
  say('말하기를 누르면 화면 위쪽에 입력 칸이 열리고 걷기 안내는 감춰진다',opened.shown&&opened.button&&opened.focus&&opened.top<12&&opened.inside&&opened.hint==='none'&&opened.heights&&opened.fit,JSON.stringify(opened));
  await page.fill('#talk-text','  안녕하세요   반가워요  ');
  await page.tap('#talk-send');
  const spoke=await g(()=>{
    const v=window.__shelterPreview.view,own=window.__shelterPreview.together.own;
    const bubble=[...document.querySelectorAll('.say-bubble')].find(e=>!e.hidden&&e.textContent==='안녕하세요 반가워요')?.getBoundingClientRect();
    const feet=v.projectCell(Math.floor(v.character.pos.x)+'_'+Math.floor(v.character.pos.z)),stage=document.getElementById('stage').getBoundingClientRect();
    return {own:v.ownSay,say:own.say,said:own.said,input:document.getElementById('talk-text').value,wait:document.getElementById('talk-send').disabled,
      above:bubble?feet.y-bubble.bottom:null,dx:bubble?Math.abs((bubble.left+bubble.right)/2-feet.x):null,
      inside:!!bubble&&bubble.left>=stage.left&&bubble.right<=stage.right&&bubble.top>=stage.top};});
  say('보내면 다듬은 말이 내 머리 위 말풍선에 뜨고 자리 글에 실린다',spoke.own==='안녕하세요 반가워요'&&spoke.say==='안녕하세요 반가워요'&&spoke.said===1&&
    spoke.input===''&&spoke.wait&&spoke.above>20&&spoke.dx<40&&spoke.inside,JSON.stringify(spoke));
  await page.waitForFunction(()=>window.__shelterPreview.view.friends[0].say==='안녕하세요',null,{timeout:20000});
  const heard=await g(()=>{
    const rect=e=>e.getBoundingClientRect(),hit=(a,b)=>a.width>0&&b.width>0&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const bubbles=[...document.querySelectorAll('.say-bubble')].filter(e=>!e.hidden);
    const el=bubbles.find(e=>e.textContent==='안녕하세요'),bubble=rect(el),mine=bubbles.find(e=>e!==el);
    const tag=rect(document.querySelector('.friend-tag[data-mark=wind]')),stage=rect(document.getElementById('stage'));
    return {message:document.getElementById('message').textContent,below:el.classList.contains('below'),overTag:tag.top-bubble.bottom,
      dx:Math.abs((bubble.left+bubble.right)/2-(tag.left+tag.right)/2),hitsTag:hit(bubble,tag),hitsForm:hit(bubble,rect(document.getElementById('talk'))),
      hitsNote:hit(bubble,rect(document.getElementById('message'))),hitsMine:!!mine&&hit(bubble,rect(mine)),
      inside:bubble.left>=stage.left&&bubble.right<=stage.right&&bubble.top>=stage.top&&bubble.bottom<=stage.bottom};});
  // 화면 안의 친구는 말풍선만 뜨고 알림 칸은 그대로다. 말풍선은 이름표 바로 위에 오고, 위에 자리가 없으면 발 아래에 온다(2026-12-06 GPT 검토:
  // 전에는 알림 칸 아래로 밀려 이름표와 얼굴을 덮었다)
  say('화면 안에 있는 친구의 말은 말풍선으로 뜨고 이름표·입력 칸·내 말풍선을 가리지 않는다',!heard.message.startsWith('바람:')&&heard.dx<40&&heard.inside&&
    !heard.hitsTag&&!heard.hitsForm&&!heard.hitsNote&&!heard.hitsMine&&(heard.below||(heard.overTag>=0&&heard.overTag<30)),JSON.stringify(heard));
  await page.screenshot({path:out+'-1c-say.png'});
  await page.waitForFunction(()=>!document.getElementById('talk-send').disabled);
  await page.fill('#talk-text','    ');
  await page.tap('#talk-send');
  say('빈 말은 보내지 않는다',await g(()=>window.__shelterPreview.together.own.said===1));
  // 화면 끝까지 긴 말도 말풍선이 화면 안에 들어온다
  await page.fill('#talk-text','가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라마바사아자차카타');
  await page.tap('#talk-send');
  const long=await g(()=>{
    const el=[...document.querySelectorAll('.say-bubble')].find(e=>!e.hidden&&e.textContent.length===40),r=el?.getBoundingClientRect();
    const stage=document.getElementById('stage').getBoundingClientRect();
    return {said:window.__shelterPreview.together.own.said,width:r?.width,inside:!!r&&r.left>=stage.left&&r.right<=stage.right&&r.top>=stage.top};});
  say('40자 말도 여러 줄 말풍선으로 화면 안에 뜬다',long.said===2&&long.width<=200&&long.inside,JSON.stringify(long));
  await page.waitForFunction(()=>window.__shelterPreview.view.ownSay===null&&window.__shelterPreview.view.friends[0].say===null,null,{timeout:30000});
  say('말풍선은 몇 초 뒤 사라진다',await g(()=>[...document.querySelectorAll('.say-bubble')].every(e=>e.hidden)));
  // 바로 곁에 선 두 사람이 함께 말해도 말풍선이 서로 겹치지 않는다(화면에 친구 하나를 직접 세워 본다)
  const stacked=await g(async()=>{
    const v=window.__shelterPreview.view,at=v.character.pos;
    v.showFriend('moon',{x:at.x-0.7,z:at.z-0.3});
    v.say('여기서 만나요 우리');v.sayFriend('moon','좋아요 지금 갈게요');
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const rects=[...document.querySelectorAll('.say-bubble')].filter(e=>!e.hidden).map(e=>e.getBoundingClientRect());
    const stage=document.getElementById('stage').getBoundingClientRect(),form=document.getElementById('talk').getBoundingClientRect();
    const hit=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const tag=document.querySelector('.friend-tag[data-mark=moon]').getBoundingClientRect();
    return {count:rects.length,overlap:rects.length===2&&hit(rects[0],rects[1]),form:rects.some(r=>hit(r,form)),tag:rects.some(r=>hit(r,tag)),
      inside:rects.every(r=>r.left>=stage.left&&r.right<=stage.right&&r.top>=stage.top&&r.bottom<=stage.bottom)};});
  await page.screenshot({path:out+'-1d-say-near.png'});
  await g(()=>window.__shelterPreview.view.hideFriend('moon'));
  say('곁에 선 두 사람의 말풍선은 서로도, 이름표와도 겹치지 않는다',stacked.count===2&&!stacked.overlap&&!stacked.form&&!stacked.tag&&stacked.inside,JSON.stringify(stacked));
  await page.tap('#talk-close');
  say('닫기를 누르면 입력 칸이 닫히고 말하기 단추와 걷기 안내가 돌아온다',await g(()=>document.getElementById('talk').hidden&&!document.getElementById('talk-open').hidden&&
    getComputedStyle(document.getElementById('notice')).display!=='none'));
  await page.tap('#talk-open');
  await page.tap('#build');
  say('꾸미기 목록 열림',(await read()).sheet);
  say('꾸미는 동안에는 말하기 단추와 입력 칸이 감춰진다',await g(()=>document.getElementById('talk').hidden&&document.getElementById('talk-open').hidden));
  await page.tap('#sheet-backdrop',{position:{x:12,y:15}});
  say('목록 바깥은 접기만 한다',!(await read()).sheet&&Object.keys((await read()).state.items.tree).length===0);
  await page.tap('#catalog');await page.tap('#kind-stool');
  await tap('0_0');await tap('6_0');await tap('7_1');
  const placed=await read();
  say('가구 3개 이어 놓기',Object.keys(placed.state.items.tree).length===3,JSON.stringify(placed.state.items.tree));
  await page.screenshot({path:out+'-2-build.png'});
  await item('wind','1');
  say('친구 가구는 변경하지 않고 표식을 알린다',JSON.stringify((await read()).state.items.wind)===JSON.stringify(initial.state.items.wind)&&await g(()=>document.getElementById('message').textContent.includes('친구 가구')));
  await item('tree','0');
  say('내 가구 편집 버튼이 보인다',(await read()).mode==='edit');
  await page.tap('#rotate');say('회전 성공',(await read()).state.items.tree['0'].rot===1);
  await page.tap('#move');await tap('0_1');
  say('이동 성공',(await read()).state.items.tree['0'].cell==='0_1');
  await page.tap('#move');await page.tap('#cancel-move');
  say('옮기기 그만두면 원래 자리 유지',(await read()).state.items.tree['0'].cell==='0_1');
  await page.tap('#remove');
  say('내 가구만 치우기',!(await read()).state.items.tree['0']&&Object.keys((await read()).state.items.wind).length===4);
  await page.tap('#done');
  say('완료하면 걷기',(await read()).mode==='walk');
  await tap('4_1');
  await page.waitForTimeout(1600);
  const pos=await g(()=>({...window.__shelterPreview.view.character.pos}));
  say('캐릭터가 빈 칸으로 이동',Math.hypot(pos.x-4.5,pos.z-1.5)<0.3,JSON.stringify(pos));
  const project=cell=>page.evaluate(c=>window.__shelterPreview.view.projectCell(c),cell);
  const walk=cell=>page.waitForFunction(c=>{
    const {x,z}=window.__shelterPreview.view.character.pos;
    const [a,b]=c.split('_').map(Number);
    return Math.hypot(x-a-0.5,z-b-0.5)<0.3;
  },cell);
  // 카메라는 걸음이 끝난 뒤에도 잠시 따라 움직인다. 화면 자리가 멈춘 뒤에 잰다(멈추기 전에 재면 느린 CI 에서 25px 문턱을
  // 0.4px 차이로 넘지 못하거나 한 칸 크기가 바뀌는 중에 재어 흔들렸다. PR #58 CI, 2026-12-02 Claude)
  const settle=async(cell)=>{
    let p=await project(cell);
    for(let i=0;i<60;i++){
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const q=await project(cell);
      if(Math.hypot(q.x-p.x,q.y-p.y)<0.3)return q;
      p=q;
    }
    return p;
  };
  const from=await settle('8_6');
  await tap('8_6');await walk('8_6');
  const followed=await settle('8_6');
  const centerX=viewport.width/2;
  say('걸어서 기존 8칸을 넘어가면 카메라가 따라온다',
    Math.abs(followed.x-centerX)<Math.abs(from.x-centerX)-25,JSON.stringify({from,followed}));
  const distance=async(a,b)=>{
    const [p,q]=await Promise.all([project(a),project(b)]);
    return Math.hypot(p.x-q.x,p.y-q.y);
  };
  await settle('6_6');
  const oldScale=await distance('6_6','7_6');
  await page.tap('#build');await page.tap('#kind-lamp');
  const cdp=await page.context().newCDPSession(page);
  const bounds=await page.locator('#shelter-canvas').boundingBox();
  const y=Math.round(bounds.y+bounds.height/2), width=bounds.width;
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x:Math.round(x),y,id:1}]});
  const drag=async(from,middle,to)=>{
    await touch('touchStart',width*from);
    await touch('touchMove',width*middle);
    await touch('touchMove',width*to);
    await touch('touchEnd');
  };
  // 걷는 동안에는 두 손가락으로 밀어 둘러본다(한 손가락은 따라 걷기. 2026-12-26)
  const pan=async(from,middle,to)=>{
    const both=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[0,1].map(id=>({x:Math.round(width*x),y:y-30+id*60,id:id+1}))});
    await both('touchStart',from);await both('touchMove',middle);await both('touchMove',to);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await drag(0.18,0.44,0.82);
  say('꾸미기 중 화면을 밀 때 가구가 놓이지 않는다',Object.keys((await read()).state.items.tree).length===2);
  await settle('10_11');
  const newScale=await distance('10_11','11_11');
  say('먼 쪽도 한 칸 크기가 유지된다',oldScale>=(portrait?24:20)&&Math.abs(newScale-oldScale)<0.1,
    JSON.stringify({oldScale,newScale}));
  await tap('11_11');
  say('확장된 모서리 칸에 가구를 놓을 수 있다',(await read()).state.items.tree['0'].cell==='11_11');
  await page.screenshot({path:out+'-4-expanded.png'});
  await page.tap('#done');await tap('10_11');await walk('10_11');
  say('확장된 가장자리까지 걸어간다',!(await g(()=>window.__shelterPreview.view.character.routeBlocked)));
  await page.waitForFunction(()=>!window.__shelterPreview.view.character.walking);
  await pan(0.82,0.44,0.18);
  await g(()=>{
    const view=window.__shelterPreview.view;
    const frames=[];
    let frame;
    function record(){
      frames.push(view.projectCell('5_5'));
      frame=requestAnimationFrame(record);
    }
    record();
    window.__readCameraFrames=()=>{
      cancelAnimationFrame(frame);
      delete window.__readCameraFrames;
      return frames;
    };
  });
  await tap('4_2');await walk('4_2');
  const frames=await g(()=>window.__readCameraFrames());
  const moved=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const excursion=Math.max(...frames.map(point=>moved(point,frames[0])));
  const biggestStep=Math.max(...frames.slice(1).map((point,i)=>moved(point,frames[i])));
  say('화면을 밀고 걷기 시작해도 카메라가 한 프레임에 튀지 않는다',
    excursion>55&&biggestStep<48,JSON.stringify({excursion,biggestStep}));
  // 주운 것으로 만들기(2026-12-06 사용자 결정 "재료를 써서 만듦"). 체험 화면은 내 채집 기록 대신 체험용 재료(솔방울 5, 작은 버섯 3)를 쓴다.
  // 밭에서 거둔 것으로 만드는 셋(2026-12-16)도 목록에 있다. 체험용으로 거둔 것은 순무 3, 딸기 1, 해바라기 1
  const slotsBefore=Object.keys((await read()).state.items.tree).length;
  await page.tap('#build');
  const craftList=await g(()=>({buttons:[...document.querySelectorAll('#choices button')].map(b=>[b.id,b.textContent,b.scrollWidth<=b.clientWidth+1,b.getBoundingClientRect().height>=44]),
    small:[...document.querySelectorAll('#choices button small')].map(s=>[s.textContent,s.scrollWidth<=s.clientWidth+1]), // 드는 것 줄이 말줄임표로 잘리지 않는지
    sheet:document.getElementById('sheet').getBoundingClientRect().toJSON(),stage:document.getElementById('stage').getBoundingClientRect().toJSON()}));
  say('가구 목록에 만드는 가구 아홉이 드는 것과 함께 보이고, 목록이 무대 안에 들어가며 글자가 잘리지 않는다',craftList.buttons.length===13&&
    craftList.buttons.some(b=>b[0]==='kind-crucian_stew'&&b[1]==='붕어찜만들기 · 순무 2개, 붕어 1마리')&&
    craftList.buttons.some(b=>b[0]==='kind-porgy_grill'&&b[1]==='감성돔 구이만들기 · 감성돔 1마리')&&
    craftList.buttons.some(b=>b[0]==='kind-medaka_bowl'&&b[1]==='송사리 어항만들기 · 송사리 3마리')&&
    craftList.buttons.some(b=>b[0]==='kind-mackerel_stew'&&b[1]==='고등어 조림만들기 · 순무 2개, 고등어 1마리')&&craftList.buttons.every(b=>b[2]&&b[3])&&
    craftList.buttons.some(b=>b[0]==='kind-turnip_basket'&&b[1]==='순무 바구니만들기 · 순무 3개')&&
    craftList.buttons.some(b=>b[0]==='kind-sunflower_vase'&&b[1]==='해바라기 화병만들기 · 해바라기 1송이')&&craftList.small.every(s=>s[1])&&
    craftList.buttons.some(b=>b[0]==='kind-campfire'&&b[1]==='모닥불만들기 · 솔방울 4개')&&
    craftList.buttons.some(b=>b[0]==='kind-mushroom_lamp'&&b[1]==='버섯 등불만들기 · 작은 버섯 3개')&&
    craftList.sheet.top>=craftList.stage.top&&craftList.sheet.bottom<=craftList.stage.bottom+1,JSON.stringify(craftList));
  await page.screenshot({path:out+'-5-craft-list.png'});
  await page.tap('#kind-campfire');
  const confirm=await g(()=>({text:document.getElementById('craft-text').textContent,choices:document.getElementById('choices').hidden,
    buttons:[...document.querySelectorAll('#craft-actions button')].map(b=>[b.id,b.getBoundingClientRect().height>=44,b.scrollWidth<=b.clientWidth+1]),
    sheet:document.getElementById('sheet').getBoundingClientRect().toJSON(),stage:document.getElementById('stage').getBoundingClientRect().toJSON()}));
  say('만들기 전에 드는 것을 적고 한 번 더 묻는다. 체험 화면은 체험용 재료라고 적는다',confirm.text==='솔방울 4개를 써서 모닥불을 만듭니다 (체험용 재료)'&&confirm.choices&&
    confirm.buttons.map(b=>b[0]).join()==='craft-back,craft-make'&&confirm.buttons.every(b=>b[1]&&b[2])&&confirm.sheet.top>=confirm.stage.top,JSON.stringify(confirm));
  await page.tap('#craft-back');
  say('돌아가기를 누르면 만들지 않고 목록으로 돌아간다',await g(()=>!document.getElementById('choices').hidden&&document.getElementById('craft').hidden&&
    window.__shelterPreview.crafting.made('campfire')===0));
  await page.tap('#kind-campfire');await page.tap('#craft-make');
  await page.waitForFunction(()=>window.__shelterPreview.tool==='campfire');
  say('만들면 목록이 닫히고 놓을 차례가 된다',await g(()=>!window.__shelterPreview.sheet&&window.__shelterPreview.tool==='campfire'&&
    window.__shelterPreview.crafting.made('campfire')===1&&document.getElementById('message').textContent==='모닥불을 만들었습니다 · 놓을 빈 칸을 누르세요'));
  await settle('8_2');await tap('8_2');
  await page.waitForFunction(n=>Object.keys(window.__shelterPreview.state.items.tree).length===n+1,slotsBefore);
  say('만든 모닥불이 놓이고, 다 놓았으니 고른 가구가 풀린다',await g(()=>Object.values(window.__shelterPreview.state.items.tree).some(p=>p.kind==='campfire'&&p.cell==='8_2')&&
    window.__shelterPreview.view.craftedCount===1&&window.__shelterPreview.tool===null&&
    document.getElementById('message').textContent==='모닥불을 놓았습니다 · 완료하거나 다른 가구를 고르세요'));
  await page.tap('#catalog');
  say('남은 체험용 솔방울로는 모닥불을 더 만들지 못하고, 만든 것을 다 놓아 목록은 만들기로 돌아간다',await g(()=>
    document.getElementById('kind-campfire').textContent==='모닥불만들기 · 솔방울 4개'&&!window.__shelterPreview.crafting.check('campfire').ok));
  await page.tap('#kind-mushroom_lamp');await page.tap('#craft-make');
  await page.waitForFunction(()=>window.__shelterPreview.tool==='mushroom_lamp');await tap('7_4');
  await page.waitForFunction(n=>Object.keys(window.__shelterPreview.state.items.tree).length===n+2,slotsBefore);
  await page.tap('#done');
  const pulse0=await g(()=>window.__shelterPreview.view.craftedPulse);
  await page.evaluate(()=>new Promise(r=>setTimeout(r,350)));
  const pulse1=await g(()=>window.__shelterPreview.view.craftedPulse);
  const craftStill=await g(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  say('모닥불과 버섯 등불이 살아 움직이고, 움직임 줄이기에서는 멈춰 있다',pulse0.length===2&&
    (craftStill?pulse0.every((v,i)=>v===pulse1[i]):pulse0.some((v,i)=>v!==pulse1[i])),JSON.stringify({craftStill,pulse0,pulse1}));
  await item('tree',await g(()=>Object.entries(window.__shelterPreview.state.items.tree).find(([,p])=>p.kind==='campfire')[0]));
  say('걷기 화면에서 만든 가구를 누르면 누구의 무엇인지 알린다',await g(()=>document.getElementById('message').textContent==='내 모닥불'));
  await tap('8_3');await walk('8_3');
  await tap('8_1');
  await page.waitForFunction(()=>{const c=window.__shelterPreview.view.character;return !c.walking&&Math.hypot(c.pos.x-8.5,c.pos.z-1.5)<0.3;},null,{timeout:20000});
  say('모닥불 칸은 지나가지 않고 돌아서 걷는다',await g(()=>!window.__shelterPreview.view.character.routeBlocked));
  // 밭에서 거둔 것으로 만든 것(2026-12-16 사용자 결정 "집과 공동 쉼터 둘 다에 놓기"). 조사가 이름에 맞는지도 본다
  const treeBefore=Object.keys((await read()).state.items.tree).length;
  await page.tap('#build');
  await page.tap('#kind-berry_basket');
  say('거둔 것이 모자라면 무엇이 모자란지 알리고 만들기 버튼을 내지 않는다',await g(()=>
    document.getElementById('craft-text').textContent==='딸기 2개가 필요합니다 (가진 것 1개) · 밭에서 거둘 수 있습니다'&&!document.getElementById('craft-make')));
  await page.tap('#craft-back');
  await page.tap('#kind-turnip_basket');
  say('순무 바구니를 만들기 전에 드는 것을 적는다',await g(()=>document.getElementById('craft-text').textContent==='순무 3개를 써서 순무 바구니를 만듭니다 (체험용 재료)'));
  await page.tap('#craft-make');
  await page.waitForFunction(()=>window.__shelterPreview.tool==='turnip_basket');
  say('순무 바구니를 만들면 놓을 차례가 된다',await g(()=>window.__shelterPreview.crafting.made('turnip_basket')===1&&
    document.getElementById('message').textContent==='순무 바구니를 만들었습니다 · 놓을 빈 칸을 누르세요'));
  await settle('9_4');await tap('9_4');
  await page.waitForFunction(n=>Object.keys(window.__shelterPreview.state.items.tree).length===n+1,treeBefore);
  say('만든 순무 바구니가 놓이고 그려진다',await g(()=>Object.values(window.__shelterPreview.state.items.tree).some(p=>p.kind==='turnip_basket'&&p.cell==='9_4')&&
    window.__shelterPreview.view.madeCount===2&&window.__shelterPreview.view.craftedCount===2&&window.__shelterPreview.tool===null&&
    document.getElementById('message').textContent==='순무 바구니를 놓았습니다 · 완료하거나 다른 가구를 고르세요'));
  await page.tap('#catalog');
  say('만든 것을 다 놓으면 목록은 만들기로 돌아가고, 체험용 순무가 모자라 더 만들지 못한다',await g(()=>
    document.getElementById('kind-turnip_basket').textContent==='순무 바구니만들기 · 순무 3개'&&!window.__shelterPreview.crafting.check('turnip_basket').ok));
  // 고등어 조림(2026-12-19 사용자 결정 "조림 보완"): 남은 순무 2개와 체험용 고등어 1마리로 만들어 쉼터에 놓는다. 씨앗은 나눠 주지 않는다
  // 한 사람이 놓는 가구는 여섯까지라 스툴 하나를 치우고 놓는다
  await page.tap('#sheet-close');
  await item('tree','2');await page.tap('#remove');
  await page.waitForFunction(()=>!window.__shelterPreview.state.items.tree['2']);
  await page.tap('#catalog');
  await page.tap('#kind-mackerel_stew');
  say('고등어 조림을 만들기 전에 드는 순무와 고등어를 적는다',await g(()=>document.getElementById('craft-text').textContent==='순무 2개, 고등어 1마리를 써서 고등어 조림을 만듭니다 (체험용 재료)'),
    await g(()=>document.getElementById('craft-text').textContent));
  await page.tap('#craft-make');
  await page.waitForFunction(()=>window.__shelterPreview.tool==='mackerel_stew');
  // 빈 칸 가운데 화면에서 단추에 가리지 않은 칸을 고른다(세로와 가로에서 가리는 자리가 다르다)
  await settle('9_4');
  const stewCell=await g(()=>['8_4','9_5','8_5','10_4','9_3','8_3','10_5','7_4'].find(c=>{
    if(window.__shelterPreview.state.cells[c])return false;
    const p=window.__shelterPreview.view.projectCell(c),el=p&&document.elementFromPoint(p.x,p.y);
    return !!el&&el.tagName==='CANVAS';
  }));
  const stewBefore=await g(()=>Object.keys(window.__shelterPreview.state.items.tree).length);
  await settle(stewCell);await tap(stewCell);
  await page.waitForFunction(n=>Object.keys(window.__shelterPreview.state.items.tree).length===n+1,stewBefore);
  say('만든 고등어 조림이 쉼터에 놓이고 그려진다',await page.evaluate(c=>Object.values(window.__shelterPreview.state.items.tree).some(p=>p.kind==='mackerel_stew'&&p.cell===c)&&
    window.__shelterPreview.view.madeCount===3&&window.__shelterPreview.crafting.made('mackerel_stew')===1&&
    document.getElementById('message').textContent==='고등어 조림을 놓았습니다 · 완료하거나 다른 가구를 고르세요',stewCell),
    await g(()=>[window.__shelterPreview.view.madeCount,document.getElementById('message').textContent]));
  await page.tap('#catalog');
  await page.tap('#kind-mackerel_stew');
  say('체험용 재료를 다 쓰면 모자란 것을 알리고 만들기 버튼을 내지 않는다',await g(()=>
    document.getElementById('craft-text').textContent==='순무 2개, 고등어 1마리가 필요합니다 · 밭과 바다에서 얻습니다'&&!document.getElementById('craft-make')),
    await g(()=>document.getElementById('craft-text').textContent));
  await page.tap('#craft-back');
  await page.tap('#sheet-close');await page.tap('#done');
  await page.screenshot({path:out+'-5-crafted.png'});
  // 내가 놓은 바구니는 친구에게 나눠 주는 것이다. 눌러도 내 씨앗은 늘지 않고 표시도 뜨지 않는다
  const ownSlot=await g(()=>Object.entries(window.__shelterPreview.state.items.tree).find(([,p])=>p.kind==='turnip_basket')[0]);
  await item('tree',ownSlot);
  say('내가 놓은 바구니를 누르면 친구가 나눠 받는다고 알린다',await g(()=>document.getElementById('message').textContent==='내 순무 바구니 · 친구가 누르면 씨앗을 나눠 받습니다'&&
    window.__shelterPreview.view.shareMarks.length===0&&window.__shelterPreview.mode==='walk'));
  const stewSlot=await g(()=>Object.entries(window.__shelterPreview.state.items.tree).find(([,p])=>p.kind==='mackerel_stew')[0]);
  await item('tree',stewSlot);
  say('조림은 씨앗을 나눠 주는 것이 아니라 다른 가구처럼 이름만 알린다',await g(()=>document.getElementById('message').textContent.endsWith('의 고등어 조림')&&
    !document.getElementById('message').textContent.includes('씨앗')&&!window.__shelterPreview.crafting.shares('mackerel_stew')),await g(()=>document.getElementById('message').textContent));
  // 송사리 어항(2026-12-22 사용자 결정): 작물 없이 체험용 송사리 3마리로 만들어 쉼터에 놓는다. 가구 하나를 치우고 놓는다
  // 여섯 개를 다 놓았으므로 꾸미기는 목록을 펼치지 않고 내 가구를 고르라고 알린다(2026-12-25). 목록은 아래 단추로 연다
  await page.tap('#build');
  say('여섯 개를 다 놓았으면 꾸미기가 목록을 펼치지 않는다',await g(()=>document.getElementById('sheet').hidden&&document.getElementById('message').textContent.includes('다 놓았')));
  await page.tap('#catalog');
  const listLast=await g(()=>{const sheet=document.getElementById('sheet'),last=document.getElementById('kind-medaka_bowl');
    last.scrollIntoView({block:'nearest'});const r=last.getBoundingClientRect(),s=sheet.getBoundingClientRect();
    return {scrolls:sheet.scrollHeight>sheet.clientHeight+1,inside:r.top>=s.top-1&&r.bottom<=s.bottom+1,h:r.height};});
  say('목록이 길어져도 마지막 가구까지 내려 누를 수 있다',listLast.inside&&listLast.h>=44,JSON.stringify(listLast));
  await page.screenshot({path:out+'-5-list-end.png'});
  await page.tap('#sheet-close');
  // 뒤에서 다시 누르는 바구니와 조림은 두고, 화면에서 단추에 가리지 않은 가구를 치운다(세로와 가로에서 보이는 자리가 다르다)
  await settle('9_4');
  const spareSlot=await g(()=>Object.entries(window.__shelterPreview.state.items.tree).find(([slot,p])=>{
    if(['turnip_basket','mackerel_stew'].includes(p.kind))return false;
    const at=window.__shelterPreview.view.projectItem('tree',slot),el=at&&document.elementFromPoint(at.x,at.y);
    return !!el&&el.tagName==='CANVAS';
  })?.[0]);
  say('치울 내 가구가 화면에 보인다',!!spareSlot,JSON.stringify(await g(()=>window.__shelterPreview.state.items.tree)));
  await item('tree',spareSlot);await page.tap('#remove');
  await page.waitForFunction(slot=>!window.__shelterPreview.state.items.tree[slot],spareSlot);
  await page.tap('#catalog');
  await page.tap('#kind-porgy_grill');
  say('체험에 없는 감성돔은 바다에서 낚는다고 알리고 만들기 버튼을 내지 않는다',await g(()=>
    document.getElementById('craft-text').textContent==='감성돔 1마리가 필요합니다 (가진 것 0마리) · 바다에서 낚습니다'&&!document.getElementById('craft-make')),
    await g(()=>document.getElementById('craft-text').textContent));
  await page.tap('#craft-back');
  await page.tap('#kind-medaka_bowl');
  say('송사리 어항을 만들기 전에 드는 송사리를 적는다',await g(()=>document.getElementById('craft-text').textContent==='송사리 3마리를 써서 송사리 어항을 만듭니다 (체험용 재료)'),
    await g(()=>document.getElementById('craft-text').textContent));
  await page.tap('#craft-make');
  await page.waitForFunction(()=>window.__shelterPreview.tool==='medaka_bowl');
  await settle('9_4');
  const bowlCell=await g(()=>['8_4','9_5','8_5','10_4','9_3','8_3','10_5','7_4','7_5','10_3'].find(c=>{
    if(window.__shelterPreview.state.cells[c])return false;
    const p=window.__shelterPreview.view.projectCell(c),el=p&&document.elementFromPoint(p.x,p.y);
    return !!el&&el.tagName==='CANVAS';
  }));
  const bowlBefore=await g(()=>[Object.keys(window.__shelterPreview.state.items.tree).length,window.__shelterPreview.view.madeCount]);
  await settle(bowlCell);await tap(bowlCell);
  await page.waitForFunction(n=>Object.keys(window.__shelterPreview.state.items.tree).length===n+1,bowlBefore[0]);
  say('만든 송사리 어항이 쉼터에 놓이고 그려진다',await page.evaluate(([c,n])=>Object.values(window.__shelterPreview.state.items.tree).some(p=>p.kind==='medaka_bowl'&&p.cell===c)&&
    window.__shelterPreview.view.madeCount===n+1&&window.__shelterPreview.crafting.made('medaka_bowl')===1&&!window.__shelterPreview.crafting.shares('medaka_bowl')&&
    document.getElementById('message').textContent==='송사리 어항을 놓았습니다 · 완료하거나 다른 가구를 고르세요',[bowlCell,bowlBefore[1]]),
    await g(()=>[window.__shelterPreview.view.madeCount,document.getElementById('message').textContent]));
  await page.tap('#done');
  await page.screenshot({path:out+'-5-bowl.png'});
  const after=await g(()=>Object.entries(localStorage).sort());
  say('기존 집과 채집·낚시 저장의 키와 값 모두 미변경',JSON.stringify(after)===JSON.stringify(before.saved));
  await page.screenshot({path:out+'-3-complete.png'});
  // 몸짓(2026-12-06): 박수와 앉기. 흉내 친구는 박수를 따라 치고, 내가 앉으면 따라 앉고, 일어나면 따라 일어난다
  await g(()=>{try{window.__previewFriend.back();}catch{}});
  await page.waitForFunction(()=>window.__shelterPreview.view.friends.some(f=>f.mark==='wind'),null,{timeout:20000});
  const row=await g(()=>{
    const stage=document.getElementById('stage').getBoundingClientRect(),list=[...document.querySelectorAll('#social button')].filter(b=>!b.hidden);
    const change=document.getElementById('friend-change'),was=change.hidden;change.hidden=false;
    const c=change.getBoundingClientRect(),r=document.getElementById('social').getBoundingClientRect();change.hidden=was;
    return {ids:list.map(b=>b.id).join(),fit:list.every(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().height>=44),
      inside:r.left>=stage.left&&r.right<=stage.right&&r.bottom<=stage.bottom,
      clear:!(r.left<c.right&&r.right>c.left&&r.top<c.bottom&&r.bottom>c.top)&&c.top>=stage.top};});
  say('무대 아래 한 줄에 말하기·손인사·박수·앉기가 들어가고 친구 가구 보기 버튼과 겹치지 않는다',
    row.ids==='talk-open,wave,clap,sit'&&row.fit&&row.inside&&row.clear,JSON.stringify(row));
  const calmNow=await g(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const clap0=await g(()=>({own:window.__shelterPreview.together.own.clap,mine:window.__shelterPreview.view.character.claps}));
  await page.tap('#clap');
  await page.waitForFunction(()=>window.__shelterPreview.view.character.clapAmount>0);
  say('박수를 누르면 내 캐릭터가 두 손을 올리고 친구에게 알린다',await page.evaluate(n=>window.__shelterPreview.together.own.clap===n+1,clap0.own));
  await page.waitForFunction(()=>window.__shelterPreview.view.friends.find(f=>f.mark==='wind').clap>0,null,{timeout:20000});
  say('내가 박수를 치면 친구가 따라 치고 알림이 뜬다',await g(()=>document.getElementById('message').textContent==='바람이 박수를 칩니다'));
  await page.screenshot({path:out+'-3b-clap.png'});
  await page.waitForFunction(()=>window.__shelterPreview.view.character.clapAmount===0&&window.__shelterPreview.view.friends.find(f=>f.mark==='wind').clap===0,null,{timeout:20000});
  const clapped=await g(()=>window.__shelterPreview.view.character.claps);
  say('박수는 손을 마주치고 나서 내린다',clapped-clap0.mine>=(calmNow?1:2),JSON.stringify({claps:clapped-clap0.mine,calm:calmNow}));
  await page.tap('#sit');
  await page.waitForFunction(()=>window.__shelterPreview.view.character.sitAmount===1);
  const sat=await g(()=>{const v=window.__shelterPreview.view;
    return {own:window.__shelterPreview.together.own.sit,sitting:v.character.sitting,label:document.getElementById('sit').textContent,y:v.character.figure.position.y,
      fit:document.getElementById('sit').scrollWidth<=document.getElementById('sit').clientWidth+1,
      at:window.__shelterPreview.together.own.to,pos:{x:v.character.pos.x,z:v.character.pos.z}};});
  say('앉기를 누르면 그 자리에 앉고 버튼이 일어서기로 바뀐다',sat.own&&sat.sitting&&sat.label==='일어서기'&&sat.fit&&sat.y<-0.1&&
    Math.abs(sat.at.x-sat.pos.x)<0.02&&Math.abs(sat.at.z-sat.pos.z)<0.02,JSON.stringify(sat));
  await page.waitForFunction(()=>{const f=window.__shelterPreview.view.friends.find(x=>x.mark==='wind');return f.sit&&f.sitAmount===1;},null,{timeout:20000});
  say('내가 앉으면 친구가 따라 앉고 알림이 뜬다',await g(()=>document.getElementById('message').textContent==='바람이 앉았습니다'));
  await page.screenshot({path:out+'-3c-sit.png'});
  say('가구 판을 다시 그려도 나와 친구가 앉은 채로 있다',await g(()=>{const p=window.__shelterPreview;p.view.sync(p.state);
    const f=p.view.friends.find(x=>x.mark==='wind');return p.view.character.sitting&&p.view.character.sitAmount===1&&f.sit&&f.sitAmount===1;}));
  await tap('6_2');
  const up=await g(()=>({own:window.__shelterPreview.together.own.sit,sitting:window.__shelterPreview.view.character.sitting,
    label:document.getElementById('sit').textContent,to:window.__shelterPreview.together.own.to}));
  say('앉은 채 다른 곳을 누르면 일어나 걷고 친구에게도 일어난 것으로 알린다',!up.own&&!up.sitting&&up.label==='앉기'&&up.to.x===6.5&&up.to.z===2.5,JSON.stringify(up));
  await walk('6_2');
  await page.waitForFunction(()=>!window.__shelterPreview.view.friends.find(f=>f.mark==='wind').sit,null,{timeout:20000});
  say('내가 일어나면 친구도 일어난다',true);
  await page.tap('#sit');
  await page.waitForFunction(()=>window.__shelterPreview.view.character.sitAmount===1);
  await page.tap('#sit');
  await page.waitForFunction(()=>!window.__shelterPreview.view.character.sitting&&window.__shelterPreview.view.character.sitAmount===0);
  say('일어서기를 누르면 일어나고 버튼이 앉기로 돌아간다',await g(()=>!window.__shelterPreview.together.own.sit&&document.getElementById('sit').textContent==='앉기'));
  await page.waitForTimeout(1300);
  await page.waitForFunction(()=>!window.__shelterPreview.view.friends.find(f=>f.mark==='wind').sit,null,{timeout:20000});
  // 앉은 자세와 친구에게 알린 것이 어긋나지 않는다(2026-12-07 GPT 검토: 화면을 밀거나 꾸미기를 열면 내 화면에서만 일어났다)
  const pose=()=>g(()=>({own:window.__shelterPreview.together.own.sit,sitting:window.__shelterPreview.view.character.sitting,
    label:document.getElementById('sit')?.textContent,social:document.getElementById('social').hidden}));
  await page.tap('#sit');
  await page.waitForFunction(()=>window.__shelterPreview.view.character.sitAmount===1);
  await pan(0.3,0.45,0.6);
  const panned=await pose();
  say('앉은 채 화면을 밀어도 앉아 있고 친구에게 알린 것과 같다',panned.own&&panned.sitting&&panned.label==='일어서기',JSON.stringify(panned));
  const hide=hidden=>page.evaluate(h=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});
    document.dispatchEvent(new Event('visibilitychange'));return window.__shelterPreview.together.own.here;},hidden);
  const awayHere=await hide(true),backHere=await hide(false);
  await page.evaluate(()=>{delete document.hidden;});
  const kept=await pose();
  say('화면을 숨겼다 돌아와도 앉은 자세와 알린 것이 같다',awayHere===false&&backHere===true&&kept.own&&kept.sitting&&kept.label==='일어서기',
    JSON.stringify({awayHere,backHere,...kept}));
  await page.tap('#build');
  const stoodUp=await pose();
  say('앉은 채 꾸미기를 열면 일어나고 친구에게도 일어난 것으로 알린다',!stoodUp.own&&!stoodUp.sitting,JSON.stringify(stoodUp));
  await page.tap('#done'); // 여섯 개를 다 놓아 목록은 펼쳐지지 않았다
  const doneNow=await pose();
  say('꾸미기를 마치면 앉기 버튼이 앉기로 보인다',!doneNow.own&&!doneNow.sitting&&doneNow.label==='앉기'&&!doneNow.social,JSON.stringify(doneNow));
  await page.waitForFunction(()=>!window.__shelterPreview.view.friends.find(f=>f.mark==='wind').sit,null,{timeout:20000});
  // 낮은 무대(글자판이 올라온 때를 흉내)에서 40자 말풍선: 무대 밖으로 넘쳐 잘리지 않는다. 띄울 높이가 없으면 띄우지 않고 그렇다고 돌려준다
  // (2026-12-06 GPT 재검토: 발 아래에 둘 때 무대 아래로 넘칠 수 있었다)
  const LONG='가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라마바사아자차카타';
  const low=async height=>{
    // 화면 높이를 줄여 무대 높이를 맞춘다. 낮은 화면에서는 머리말과 버튼 줄의 높이도 바뀌므로 몇 번 다시 맞춘다
    for(let turn=0;turn<4;turn++){
      const stage=await g(()=>document.getElementById('stage').getBoundingClientRect().height),size=page.viewportSize();
      if(Math.abs(stage-height)<2)break;
      await page.setViewportSize({width:size.width,height:Math.round(size.height-(stage-height))});
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(400);
    return page.evaluate(async text=>{
      const v=window.__shelterPreview.view,at=v.character.pos;
      v.showFriend('moon',{x:at.x-0.7,z:at.z-0.3});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const own=v.say(text),friend=v.sayFriend('moon',text);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const stage=document.getElementById('stage').getBoundingClientRect(),note=document.getElementById('message').getBoundingClientRect();
      const rects=[...document.querySelectorAll('.say-bubble')].filter(e=>!e.hidden).map(e=>e.getBoundingClientRect());
      const hit=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      return {own,friend,count:rects.length,stage:stage.height,tall:rects[0]?.height??null,note:rects.some(r=>note.height>0&&hit(r,note)),
        inside:rects.every(r=>r.top>=stage.top-0.5&&r.bottom<=stage.bottom+0.5&&r.left>=stage.left-0.5&&r.right<=stage.right+0.5)};},LONG);
  };
  const lowStage=await low(170);
  await page.screenshot({path:out+'-5-say-low.png'});
  say('낮은 무대에서도 40자 말풍선 둘이 무대 안에 모두 들어온다',lowStage.own&&lowStage.friend&&lowStage.count===2&&lowStage.inside&&!lowStage.note,JSON.stringify(lowStage));
  const tooLow=await low(96);
  say('말풍선이 들어갈 높이가 없으면 띄우지 않고 그렇다고 알린다',!tooLow.own&&!tooLow.friend&&tooLow.count===0,JSON.stringify(tooLow));
  await g(()=>window.__shelterPreview.view.hideFriend('moon'));
  await page.setViewportSize(viewport);
  // 시간대 빛: 정오는 낮의 빛 그대로, 저녁은 붉은 쪽, 밤은 푸른 쪽이고 밝기는 낮의 60%를 넘는다(확인용 주소 ?hour=)
  const base=page.url().split('&hour=')[0];
  const at=async hour=>{
    await page.goto(base+'&hour='+hour);
    await page.waitForFunction(()=>window.__ready===true&&!!window.__shelterPreview,null,{timeout:30000});
    return g(()=>window.__shelterPreview.view.daylight);
  };
  const linear=c=>{const v=c/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};
  const luma=hex=>0.2126*linear(hex>>16&255)+0.7152*linear(hex>>8&255)+0.0722*linear(hex&255);
  const power=d=>luma(d.sunColor)*d.sun+luma(d.skyColor)*d.sky;
  const red=hex=>hex>>16&255, blue=hex=>hex&255;
  const noon=await at(12);
  say('정오의 쉼터는 낮의 빛 그대로다',noon.name==='day'&&noon.sunColor===0xffefd7&&noon.skyColor===0xfff8e9&&
    Math.abs(noon.sun-2.2)<1e-9&&Math.abs(noon.sky-1.45)<1e-9&&noon.back===0xd9e8bd,JSON.stringify(noon));
  const dusk=await at(18.3);
  await page.screenshot({path:out+'-6-dusk.png'});
  say('저녁의 쉼터는 붉은 쪽 빛이다',dusk.name==='dusk'&&red(dusk.sunColor)-blue(dusk.sunColor)>red(noon.sunColor)-blue(noon.sunColor)+20&&
    power(dusk)/power(noon)>0.6,JSON.stringify(dusk));
  const night=await at(22);
  await page.screenshot({path:out+'-7-night.png'});
  say('밤의 쉼터는 푸른 쪽 빛이고 밝기는 낮의 60%를 넘는다',night.name==='night'&&blue(night.sunColor)>red(night.sunColor)&&
    blue(night.back)>red(night.back)&&power(night)/power(noon)>0.6&&power(night)<power(noon),JSON.stringify({...night,ratio:power(night)/power(noon)}));
  const nightCompany=await page.waitForFunction(()=>window.__shelterPreview.view.friends.length===1,null,{timeout:20000}).then(()=>true).catch(()=>false);
  say('밤에도 흉내 친구와 함께 걷는 화면이 그대로 열린다',nightCompany);
}
