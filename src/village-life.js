import { STALL_STYLE } from './stall-style.js';
import { createGuideWalk } from './guide-walk.js';
import { FACILITIES,nearFacility,DESTINATIONS,PLAZA_STOPS,INSECTS,BUG_SITES,BUG_WANDER,BUG_LEAVE,BUG_APPEAR,pickBugSpot,catchNote,bugSpecies,bugNowNote,bugsToTurn,bugStamp,nextAlert,fleeReason,canCatch,CATCH_RADIUS,watchSpot,distance,emptyBook,readBook,bookPages,applyInsect,COATS,HAIRS,LOOK_KEY,BOOK_KEY,QUALITY_KEY,browserQuality,nextQuality,QUALITY_NAMES } from './village-life-rules.js';
import { areaAt, nearCommonSolid, BENCH_SEATS } from './commons.js';
import { showInsectBook } from './insect-book-ui.js';
import { CRAFT, kstSlot } from './gathering.js';
import { stallOn } from './market.js';
import { createCrafting } from './shelter-craft.js';
import { createLifeView } from './village-life-view.js';
import { COOK, cooked } from './cooking.js';
import { phaseNow } from './daylight.js';
import { weatherNow } from './weather.js';
import { seasonNow, lifeSeasonNow } from './season.js';
import { openCook } from './cook-ui.js';
import { createShelf } from './shelf-ui.js';
import { drawBench } from './bench-play.js';

// 요리 손질에서 작업대로 돌아온 뒤 만들기 단추를 받지 않는 시간(밀리초)
const BENCH_SETTLE=400;
export function createVillageLife({character,view,input,ui,travel,fishing,gathering,storage,saveNow,canUse,guest,calm,goMusic,sound,haptics,farmGuide=()=>null,farmStill=()=>true,farmFocus=()=>false,ripe=()=>0,farmGoods=()=>null,careGoods=()=>null,isleGoods=()=>null,woodGoods=()=>null,neighbor=()=>null,market=()=>null,keepsake=()=>null,festival=()=>null,thumb=()=>''}){
  const art=createLifeView(view.outside,calm);
  view.onSeason?.((season)=>art.setSeason(season)); // 눈 위에서도 곤충의 고리가 보이게(src/season.js seasonMark)
  // 지금의 시간대와 날씨, 생물이 따르는 계절(한국 시각. 확인용 주소 ?hour=, ?weather=, ?season= 을 따른다. 계절은 season.js lifeSeasonNow). 곤충은 때에 따라 자주 보이는 종이 다르다(village-life-rules.js BUG_TIMES, BUG_RAIN)
  const phase=()=>phaseNow(globalThis.location?.search||''),weather=()=>weatherNow(globalThis.location?.search||''),season=()=>lifeSeasonNow(globalThis.location?.search||''),stamp=()=>bugStamp(phase(),weather(),season());
  // 곤충의 주사위. 자동 시험이 setRandom 으로 바꾼다(Math.random 을 통째로 바꾸면 three.js 의 재질 번호까지 같아진다. 독립 검토 2026-12-23)
  let random=Math.random;
  // 곤충은 서식처마다 한 마리. 나타나는 자리(home)는 서식처의 여러 자리 가운데 고르고, 달아나거나 잡힌 뒤에는 다른 자리로 옮긴다
  const bugs=BUG_SITES.map((s,i)=>{const home=pickBugSpot(s.habitat,character.place==='yard'?character.pos:null,random());return {habitat:s.habitat,x:home.x,z:home.z,home,species:bugSpecies(s.habitat,random(),phase(),weather(),season()),stamp:stamp(),face:i*1.7,alert:0,cooldown:0,leave:null,appear:1};});
  let phaseClock=0;
  let time=0,sneak=false,selected=null,last={...character.pos},quality=browserQuality(),book=emptyBook(),bookWritable=true,bookBusy=false;
  try{const r=readBook(storage?.getItem(BOOK_KEY));if(r.ok)book=r.state;else bookWritable=false;}catch{bookWritable=false;}
  // 친구 집을 구경하는 동안에도 수첩의 곤충 칸은 내 기록을 읽어 보여 준다(bookTab 은 읽기만 한다. GPT 검토 2026-12-16: 빠뜨려서 곤충 칸에서 예외가 났다)
  if(guest){art.update(bugs,0,false);art.setStall(stallOn(kstSlot(new Date()).day));return {update(){},action(){},cancel(){},bookTab,get sneak(){return false;}};}
  view.setLifeTargets(art.targets);
  const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
  const btn=(text,action)=>{const b=el('button',text);b.type='button';b.addEventListener('click',action);return b;};
  const css=el('style');css.textContent=`
  .life-panel,.life-actions{--tile:#fffaec;--tile-edge:#dfc79b;--ink:#4a2f1b;--ink-soft:#76583c;--accent:#f4b740;--accent-ink:#4a2f1b;--panel-edge:#5a3820}
  .life-panel{color:#4a2f1b;background:#fff4d9;border:2px solid #5a3820;border-radius:18px;padding:var(--pad);box-sizing:border-box;width:min(94vw,484px);max-height:86dvh;overflow:auto;box-shadow:0 12px 36px #0004;font:inherit}
  .life-panel::backdrop{background:#2b1a0c66}.life-panel h2{font-size:21px;margin:0 0 8px}.life-panel p{font-size:14px;margin:7px 0 12px}.life-panel button{min-height:44px;width:100%;margin:3px 0;text-align:left;white-space:normal}.life-panel .life-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}.life-panel .life-grid button{text-align:center}.life-panel button[aria-pressed=true]{outline:2px solid #5a3820;background:#f4b740}.life-panel small{display:block;font-size:12px;line-height:1.4;font-weight:normal}.life-panel .life-close{text-align:center;margin-top:12px}
  .life-actions{pointer-events:auto;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:100%}.life-actions[hidden]{display:none}.life-actions button{min-height:44px;padding:7px 16px;border-radius:13px;background:#fffaec;color:#4a2f1b;border:1px solid #aa8659;font-size:13px}.life-actions button[aria-pressed=true]{background:#f4b740}.life-actions button:disabled{opacity:.55}
  /* 안내를 따라 걷는 동안의 막대와 도착한 곳의 단추(guide-walk.js). 글 자리는 누름을 막지 않는다(뒤의 땅을 눌러 걸을 수 있다). 단추만 받는다 */
  .guide-walk:not([hidden]){display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid #5a3820;background:#fff4d9;color:#4a2f1b;border-radius:17px;pointer-events:none;max-width:100%;box-sizing:border-box}
  .guide-walk>div{padding:0 8px;font-size:14px}
  .guide-meter{height:7px;margin-top:4px;border-radius:4px;background:#5a3820;overflow:hidden}
  .guide-meter i{display:block;width:0;height:100%;border-radius:4px;background:#f4b740}
  .guide-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .guide-walk button{pointer-events:auto;white-space:nowrap;min-height:44px;min-width:48px;padding:5px 10px;font-size:14px;border:0;border-radius:12px;background:#f4b740;color:#4a2f1b}
  .guide-walk button:last-child{background:#fffaec;color:#4a2f1b}
  .float:has(.guide-walk:not([hidden])) .hint{display:none}
  @media(max-width:340px){.guide-walk button{padding:5px 7px;font-size:13px}}
  /* 낮은 가로 화면: 숲길의 뒤따르는 카메라는 주인공을 화면 아래 가운데에 크게 그려, 쟁반 위 가운데에 두면 주인공을 절반 넘게 가린다(독립 검토 2026-12-23).
     왼쪽 아래의 막대(꾸미기, 안내, 수첩) 위에 세로로 쌓는다(오른쪽 아래는 할 일 단추와 낚은 카드 자리). 왼손이면 반대쪽이다 */
  @media(max-height:530px) and (orientation:landscape){
    .guide-walk:not([hidden]){position:fixed;left:calc(env(safe-area-inset-left,0px) + 8px);bottom:calc(env(safe-area-inset-bottom,0px) + 92px);z-index:4;flex-direction:column;align-items:stretch;max-width:min(34vw,220px)}
    /* 도착한 곳의 단추 넷은 두 줄로 놓아 위쪽 단추에 닿지 않게 한다 */
    .guide-walk:not([hidden]):not(:has(.guide-meter)){display:grid;grid-template-columns:auto auto;max-width:min(40vw,240px)}
    html[data-hand=left] .guide-walk:not([hidden]){left:auto;right:calc(env(safe-area-inset-right,0px) + 8px)}
    html[data-hand=left] .float:has(.guide-walk:not([hidden])) .toast{margin-left:0;margin-right:calc(min(34vw,220px) + env(safe-area-inset-right,0px))}
    .guide-walk>div{padding:4px 8px 0}
    /* 알림은 구석의 막대 오른쪽에 뜨게 민다(겹치면 알림의 왼쪽 글이 가린다) */
    .float:has(.guide-walk:not([hidden])) .toast{margin-left:calc(min(34vw,220px) + env(safe-area-inset-left,0px))}
  }
  .life-panel[data-panel=guide]{width:min(96vw,500px);max-height:98dvh;color:#4a2f1b;border-color:#5a3820;background:#fff4d9}
  .guide-places{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
  .guide-places button{position:relative;display:grid;justify-items:center;align-content:center;gap:3px;margin:0;padding:9px 1px;border:1px solid #dfc79b;color:#4a2f1b;background:#fffaec;text-align:center}
  .guide-places svg{width:36px;height:36px;padding:6px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;border-radius:50%}
  .guide-places strong{font-size:clamp(12px,3.65vw,15px);line-height:1.4;word-break:keep-all}
  .guide-places small{color:#76583c}.guide-places small.guide-ripe{color:#a5480c}
  .guide-places [aria-current]{background:#f4b740;border-color:#5a3820}.guide-places [aria-current] small{color:#4a2f1b}
  .guide-places span{display:block;color:#4a2f1b;font-size:12px}
  .life-panel[data-panel=guide] .life-close{background:#f4b740;color:#4a2f1b;border:0}
  /* 마지막 줄에 하나만 남으면(열째 곳) 한 줄을 다 쓰고 그림 옆에 글을 둔다 */
  @media not all and (max-height:530px) and (orientation:landscape){
    .guide-places button:last-child:nth-child(3n+1){grid-column:1/-1;grid-template-columns:auto auto auto;justify-content:center;align-items:center;gap:2px 10px;padding:5px;min-height:44px}
  }
  /* 작은 세로 화면에서도 넘기지 않고 다 보이게 줄인다 */
  @media(max-height:680px) and (orientation:portrait){
    .life-panel[data-panel=guide]{padding:var(--pad)}.life-panel[data-panel=guide] h2{font-size:18px;margin:0 0 2px}.life-panel[data-panel=guide] p{margin:0 0 6px}
    .guide-places{gap:5px}.guide-places button{padding:3px 1px;gap:1px}.guide-places svg{width:29px;height:29px;padding:5px}.life-panel[data-panel=guide] .life-close{margin-top:7px}
  }
  @media(max-height:580px) and (orientation:portrait){.guide-places{gap:4px}.guide-places svg{width:27px;height:27px}.life-panel[data-panel=guide] .life-close{margin-top:5px}}
  /* 낮은 가로 화면에서는 그림 옆에 글을 둔다. 낮은 세로 화면(주소창이 높이를 줄인 작은 휴대폰)에는 걸지 않는다. 좁은 칸에서 글이 한두 글자씩 끊긴다 */
  .life-panel[data-panel=neighbor]{width:min(96vw,560px);max-height:calc(96dvh - 24px);margin-bottom:calc(env(safe-area-inset-bottom,0px) + 12px);padding:0;border:0;background:none;box-shadow:none;overflow:visible}
  .life-panel[data-panel=neighbor][open]{display:flex;flex-direction:column}
  .life-panel[data-panel=neighbor]::backdrop{background:#2b1a0c26}
  .talk-box{position:relative;flex-shrink:0;box-sizing:border-box;min-height:104px;margin-top:20px;padding:24px 40px 14px 22px;border-radius:18px;background:#fff7e0;border:2px solid #a8733f}
  .life-panel .talk-box h2{position:absolute;z-index:1;left:14px;top:-17px;margin:0;padding:4px 16px 6px;font-size:16px;line-height:1.4;border-radius:10px;background:#8a5a2e;color:#fff8e4}
  .life-panel #neighbor-line{font-size:17px;line-height:1.55;margin:0;word-break:keep-all;white-space:pre-line}
  .life-panel #neighbor-status{font-size:13px;color:#6a5745;margin:6px 0 0;word-break:keep-all}
  .life-panel .talk-next{position:absolute;inset:0;margin:0;min-height:44px;border:0;background:none;box-shadow:none}
  .life-panel .talk-next::after{content:'▼';position:absolute;right:16px;bottom:10px;color:#a8733f}
  .life-panel:not([data-speaking]) .talk-next,.life-panel[data-speaking] :is(.talk-choices,#neighbor-status){display:none}
  body:has(.life-panel[data-panel=neighbor][open]) :is(.hint,.life-actions){visibility:hidden}
  ${STALL_STYLE}
  /* 낮은 세로 화면: 고를 것을 두 칸으로 넓게 펴서 주민을 가리지 않는다 */
  @media(max-height:640px) and (orientation:portrait){.life-panel .talk-choices{width:100%}.life-panel #neighbor-choices{display:grid;grid-template-columns:1fr 1fr;gap:6px}.life-panel #neighbor-line{font-size:16px}.life-panel .talk-box{padding-right:26px}}
  .talk-choices{align-self:flex-end;box-sizing:border-box;width:min(250px,72vw);max-height:min(52dvh,340px);overflow:auto;padding:16px;border-radius:18px;background:#fff7e0;border:2px solid #a8733f}
  @media(max-height:530px) and (orientation:landscape){
    .talk-box{min-height:88px}.talk-choices{width:min(250px,34vw)}
    .life-panel[data-panel=guide]{width:min(96vw,692px);max-height:98dvh;padding:var(--pad)}
    .life-panel[data-panel=guide] h2{font-size:17px;margin:0}
    .life-panel[data-panel=guide] p{margin:0 0 4px;font-size:13px}
    .guide-places{grid-template-columns:repeat(4,minmax(0,1fr))}
    .guide-places button{grid-template-columns:auto auto;gap:0 6px;justify-content:center;align-items:center;padding:2px 4px;min-height:44px}
    .guide-places svg{grid-row:1/3;width:27px;height:27px;padding:5px}
    .guide-places strong{font-size:14px}
    .guide-places [aria-current] small{display:none}
    .life-panel[data-panel=guide] .life-close{margin:6px 0 0}
  }
  @media(max-height:340px) and (orientation:landscape){.guide-places{gap:3px 5px}.guide-places strong{font-size:12.5px;letter-spacing:-.4px}.guide-places button{padding:1px 2px;gap:0 4px}.life-panel[data-panel=guide] p{position:absolute;right:var(--pad);top:var(--pad);margin:0}.life-panel[data-panel=guide] h2{margin-bottom:4px}}
  `;document.head.append(css);
  const menu=document.getElementById('menu'),menuToggle=document.getElementById('menu-toggle');
  const dialog=el('dialog');dialog.className='life-panel';dialog.id='village-life-panel';dialog.setAttribute('aria-labelledby','life-heading');document.body.append(dialog);
  const actions=el('div');actions.className='life-actions';actions.hidden=true;
  document.getElementById('deeds').append(actions);
  const shelf=createShelf(thumb);
  const ROAM=2.5; // 곤충이 제자리에서 노니는 폭(나비 1.24칸)과 바위를 돌아가는 걸음보다 넉넉하게
  let reach=9; // 고른 곤충을 놓는 거리. 멀리서 골랐으면 그만큼 넉넉하고, 다가갈수록 줄어 9칸이 된다(2026-12-27)
  let actionSignature='',panelType='',craftBusy=false,openOrigin=null,returnAct=null,cooking=null,benchOrder=null,benchGuard=0,benchPick='';
  function close(){if(craftBusy)return;if(dialog.open)dialog.close();}
  dialog.addEventListener('cancel',e=>{if(craftBusy)e.preventDefault();});
  dialog.addEventListener('close',()=>{cooking?.stop();cooking=null;panelType='';if(openOrigin?.isConnected)openOrigin.focus();else if(openOrigin?.dataset?.act)returnAct={act:openOrigin.dataset.act,until:performance.now()+4000};openOrigin=null;});
  function panel(title,description,type,closeText='닫기'){
    if(!canUse())return null;
    if(!dialog.open){openOrigin=document.activeElement;if(!menu.hidden){menuToggle.click();openOrigin=menuToggle;}travel.cancel();fishing.cancel();character.stop();dialog.showModal();}
    panelType=type;dialog.dataset.panel=type;dialog.removeAttribute('data-speaking');dialog.replaceChildren();dialog.scrollTop=0;
    const heading=el('h2',title);heading.id='life-heading';dialog.append(heading,el('p',description));
    const body=el('div');dialog.append(body);
    const end=btn(closeText,close);end.className='life-close';dialog.append(end);return body;
  }
  // 안내를 쓸 수 있는 때인지 보고, 하던 걷기와 낚시를 그만두고 걷기 방식으로 돌린다
  function ready(){
    if(!canUse()||character.place!=='yard'){ui.toast(character.place==='yard'?'잠시 뒤에 다시 눌러 주세요':'집 밖으로 나와 마을 안내를 이용해 주세요');return false;}
    travel.cancel();fishing.cancel();input.setMode('walk');character.stop();return true;
  }
  function walk(p){
    if(!ready())return false;
    const moved=character.goTo(p.x,p.z);
    if(character.routeBlocked){ui.toast('그곳까지 이어진 길을 찾지 못했습니다','error');return false;}
    if(moved)view.showMarker(p.x,p.z);return moved||distance(character.pos,p)<.8;
  }
  const guideWalk=createGuideWalk({character,travel,fishing,ui,canUse,farmGuide,farmStill,farmFocus,go:walk,destinations:DESTINATIONS,stops:PLAZA_STOPS});
  // 표시용 그림과 설명만 둔다. 길과 도착점은 기존 DESTINATIONS를 따른다.
  const signs={
    plaza:['장터와 벤치','#ffe3a6','M3 13h18q-1 5-9 5t-9-5Z M12 18v3m-4 0h8M12 13V4m0 6Q7 1 4 8m8 2q5-9 8-2'],
    stage:['악기와 잔치','#ffe3a6','M8 17V6l12-3v12M8 9l12-3M8 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0M20 15a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0'],
    work:['요리와 제작','#ffe3a6','M3 7h18v4H3zM6 11v9m12-9v9M6 16h12M8 4h8'],
    meadow:['곤충 관찰','#ffe3a6','M12 12C0-6-1 14 7 13c-8 8 4 9 5 0 1 9 13 8 5 0 8 1 7-19-5-1Zm0 0V8m0 0L9 4m3 4 3-4'],
    orchard:['사과, 꿀, 양털','#ffe3a6','M12 8q-9-5-9 4 0 8 6 9 2 0 3-1 1 1 3 1 6-1 6-9 0-9-9-4ZM12 8q0-4 3-5M12 6Q8 6 7 3q4-1 5 3'],
    farm:['심기와 수확','#ffe3a6','M12 20v-7Q2 13 3 5q9 0 9 8 0-10 9-10 1 8-9 10M4 21q8-5 16 0'],
    forest:['버섯과 솔방울','#ffe3a6','M2 13a10 10 0 0 1 20 0ZM9 13l-1 7q4 2 8 0l-1-7M8 9h.2M13 6h.2M16 10h.2'],
    shelter:['친구와 나눔','#ffe3a6','M2 11l10-8 10 8M5 10v11h14V10M10 21v-7h4v7'],
    pond:['민물낚시','#ffe3a6','M3 12q6-10 14 0l5-4v8l-5-4q-8 10-14 0ZM8 11h.2'],
    deepwood:['산토끼와 사슴','#ffe3a6','M8 20c0-3 1.5-5 4-5s4 2 4 5M12 15V11M12 11C8 11 5.5 9 5.5 4M12 11c4 0 6.5-2 6.5-7M7 9.2C5 9.2 3.5 8.5 3 6.5M17 9.2c2 0 3.5-.7 4-2.7M10.3 18h.2M13.5 18h.2'],
    wood:['그늘 만나기','#ffe3a6','M12 2a7 7 0 0 0-7 7v11l3-2 2 2 2-2 2 2 2-2 3 2V9a7 7 0 0 0-7-7ZM9.4 9.6h.2M14.4 9.6h.2'],
    dock:['조개섬 가는 배','#ffe3a6','M3 15h18l-3 5H6z M12 15V3 M12 4l6 8h-6 M10 6 5 12h5'],
    beach:['바다낚시','#ffe3a6','M2 15q4 3 7 0t7 0 6 0M2 20q4 3 7 0t7 0 6 0M6 11a6 6 0 0 1 12 0M12 1v1M3 5l1 1m17-1-1 1']
  };
  function guide(){
    const outside=character.place==='yard';
    const nearPlace=outside&&DESTINATIONS.find(d=>distance(character.pos,d)<2.1);
    const body=panel('마을 안내','갈 곳을 누르면 그곳까지 걸어갑니다.','guide');if(!body)return;
    body.className='guide-places';
    for(const d of DESTINATIONS){
      // 목적지를 더하고 그림을 아직 안 넣었어도 안내가 멈추지 않게 한다(그림 없이 설명만 보인다)
      const [note,tint,path]=signs[d.id]||[d.about,'#eee9da','M12 4v16M4 12h16'];
      const b=btn('',()=>{
        // 집 안에서 골랐으면 밖으로 나간 뒤 걸어간다
        if(!canUse())return;
        close();
        if(character.place!=='yard'){travel.outThen(()=>guideWalk.begin(d));return;}
        // 창을 연 뒤로 걷지 않았으니 표시는 그대로 맞다. 이미 그곳이면 걷지 않고, 거기서 할 수 있는 일을 바로 보인다(없으면 이미 그곳이라고만 알린다)
        if(d===nearPlace){if(ready()&&!guideWalk.here(d))ui.toast('이미 '+d.label+' 앞에 있습니다');return;}
        guideWalk.begin(d);
      });
      b.dataset.destination=d.id;
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
      const line=document.createElementNS(icon.namespaceURI,'path');
      line.setAttribute('d',path);icon.append(line);icon.style.background=tint;
      const title=el('strong',d.label);
      // 지금 거둘 것이 있으면 그것을 적는다. 며칠 만에 돌아와도 어디부터 갈지 보인다(2026-12-27)
      const n=ripe(d.id),about=el('small',n?`거둘 것 ${n}곳`:note);if(n)about.className='guide-ripe';
      b.append(icon,title,about);
      if(d===nearPlace){b.setAttribute('aria-current','location');title.append(el('span','현재 위치'));}
      body.append(b);
    }
  }
  function outfit(){
    const body=panel('내 모습 꾸미기','옷과 머리 색을 고릅니다.','outfit');if(!body)return;
    const current=character.look;
    const apply=(field,value)=>{const next={...character.look,[field]:value};if(!character.setLook(next))return;
      try{storage?.setItem(LOOK_KEY,JSON.stringify({version:1,...next}));}catch{ui.toast('이번 접속에서만 외형이 유지됩니다');}
      outfit();};
    body.append(el('p','상의 색'));const coats=el('div');coats.className='life-grid';
    for(const [id,c] of Object.entries(COATS)){const b=btn(c.label,()=>apply('coat',id));b.setAttribute('aria-pressed',String(current.coat===id));const sw=el('span','● ');sw.className='coat-dot';sw.style.color='#'+c.color.toString(16).padStart(6,'0');b.prepend(sw);coats.append(b);}body.append(coats);
    body.append(el('p',character.figure.userData.villager?'머리 색':'머리 색은 새 모습에서 고릅니다'));const hairs=el('div');hairs.className='life-grid';
    for(const [id,c] of Object.entries(HAIRS)){const b=btn(c.label,()=>apply('hair',id));b.disabled=!character.figure.userData.villager;b.setAttribute('aria-pressed',String(current.hair===id));hairs.append(b);}body.append(hairs);
    // 옛 모습은 주소의 ?villager=0 으로만 연다. 그 길로 들어온 사람이 돌아올 단추만 둔다(2026-12-27)
    if(!character.figure.userData.villager)body.append(btn('새 모습으로',()=>{const u=new URL(window.location.href);u.searchParams.set('villager','1');if(!saveNow()){ui.toast('집을 저장하지 못해 외형을 바꾸지 않았습니다','error');return;}try{window.sessionStorage.setItem('maeul:villager',u.searchParams.get('villager'));}catch{}window.location.assign(u.href);}));
  }
  // 곤충 도감(2026-12-14): 서식처 넷 아래 그림 카드, 만난 종을 누르면 상세. 읽기만 한다.
  // 2026-12-16 사용자 결정으로 메뉴의 따로 된 창에서 수첩의 곤충 칸으로 옮겼다. body 는 수첩이 건네는 칸이다(fishing-ui.js)
  function bookTab(body){
    // 다른 탭에서 잡은 것이 있으면 보이게 저장된 기록을 다시 읽는다. 읽지 못하면(깨진 원문, 읽기 거부) 들고 있던 기록을 그대로 보이되
    // 그렇다고 알린다(GPT 검토 2026-12-15: 알리지 않으면 옛 기록을 지금 기록처럼 보인다). 저장은 건드리지 않고 bookWritable 도 바꾸지 않는다:
    // 쓸 수 있는지는 잡을 때 잠금 안에서 다시 읽어 정한다. 이번 접속의 기록만 들고 있을 때(bookWritable=false)는 읽지 않는다(덮지 않는다)
    let stale=false;
    try{if(bookWritable&&storage){const latest=readBook(storage.getItem(BOOK_KEY));if(latest.ok)book=latest.state;else stale=true;}}catch{stale=true;}
    showInsectBook(body,bookPages(book),bugNowNote(phase(),book,weather(),seasonNow(globalThis.location?.search||''),season()),!bookWritable?'저장된 기록을 읽지 못했습니다. 이번 접속의 기록만 보여 줍니다.':stale?'저장된 기록을 지금 읽지 못했습니다. 이 화면을 열기 전까지의 기록을 보여 줍니다.':null);
  }
  // settle: 하나를 만들었거나 요리 손질에서 돌아온 때다. 이어 누른 손가락이 하나를 더 만들거나, 젓기나 그만두기를 이어 누르던 손가락이 같은 자리의 만들기 단추에 닿아 다른 것이 만들어지지 않게 잠깐 받지 않는다(farming-play.js 의 guardUntil 과 같은 까닭)
  // note: 방금 만든 것이 어디에 있는지(창 안에 적는다. 알림은 창 뒤에서 사라져 놓칠 수 있다)
  function craftPanel(settle=false,note=''){
    if(settle)benchGuard=performance.now()+BENCH_SETTLE;
    const back=panelType==='craft'||panelType==='cook'?benchPick:'';benchPick='';
    const top=panelType==='craft'?dialog.querySelector('.bench-list')?.scrollTop||0:0;
    const body=panel('광장 작업대','','craft','나가기');if(!body)return;
    if(!saveNow()){body.className='market-body';const p=el('p','집을 저장하지 못해 지금은 만들 수 없습니다.');p.className='market-board';body.append(p);return;}
    const crafting=createCrafting({storage}),sets=[farmGoods(),careGoods(),isleGoods(),woodGoods()].filter(Boolean),away=()=>craftBusy||performance.now()<benchGuard||!canUse()||!nearFacility('work',character.pos);
    // 읽어 주는 글: 이름, 드는 것, 만들 수 있는지(없으면 까닭), 놓는 곳
    const say=(name,cost,check,made,extra,where)=>name+' · '+cost+', '+(check.ok?'만든 것 '+made+'개'+extra:check.reason)+'. '+where;
    const items=crafting.items.map(id=>{const check=crafting.check(id),made=crafting.made(id);return{id,name:CRAFT[id].label,needs:crafting.needs(id),made,ok:check.ok,reason:check.reason,only:'쉼터에만',say:say(CRAFT[id].label,crafting.costText(id),check,made,'','쉼터에 놓습니다'),make:async()=>{
      if(away())return;
      if(!saveNow()){const n=document.getElementById('bench-note');if(n)n.textContent='집을 저장하지 못해 지금은 만들 수 없습니다.';return;}
      craftBusy=true;for(const n of dialog.querySelectorAll('button'))n.disabled=true;
      let result;try{result=await crafting.craft(id);}catch{result={ok:false,reason:'제작 기록을 저장하지 못했습니다'};}
      craftBusy=false;
      const done=result.ok?CRAFT[id].label+'을 만들었습니다. 쉼터에서 놓을 수 있습니다':'';if(result.ok)gathering.refreshFromStorage();
      const why=result.ok?'':result.reason||'지금은 만들 수 없습니다';
      if(dialog.open)craftPanel(true,done||why);else ui.toast(done||why,why?'error':undefined);
    }};});
    // 밭에서 거둔 것으로 만들기(2026-12-16, farming-play.js 의 goods). 농사 기록에만 적는다. 요리(조림, 찜, 구이)는 만들기 전에 손으로 한 번 다룬다(cooking.js)
    // 농원에서 거둔 것(care-play.js 의 goods)과 조개섬에서 찾은 것(dock-play.js 의 goods)으로 만들기도 같은 길이다. 저마다의 기록에만 적는다
    for(const goods of sets)for(const id of goods.items){const check=goods.check(id),made=goods.made(id);items.push({id,name:goods.label(id),needs:goods.needs(id),made,ok:check.ok,reason:check.reason,attr:true,
      say:say(goods.label(id),goods.costText(id),check,made,cooked(id)?' · 손질해서 만듭니다':'',goods.homeOnlyNote?.includes(goods.label(id))?'집에 놓습니다':'집과 쉼터에 놓습니다'),
      make:()=>{if(away())return;if(cooked(id))cookPanel(goods,id);else makeGoods(goods,id);}});}
    // 공동 쉼터에만 놓는 것은 뒤에 둔다. 집에 놓을 것을 찾는 사람이 첫 재료를 거기에 쓰지 않게 한다(2026-12-25)
    // 지금 만들 수 있는 것을 앞에 둔다. 만드는 동안에는 차례를 바꾸지 않는다(이어 누른 손가락이 다른 것에 닿지 않게)
    if(settle!==true||!benchOrder)benchOrder=Object.fromEntries(items.map(i=>[i.id,i.only?2:i.ok?0:1]));
    items.sort((a,b)=>(benchOrder[a.id]??1)-(benchOrder[b.id]??1));
    // 같은 재료를 두고 겨루는 것이 있으면 알린다. 둘 다 누를 수 있다(farming.js makePlan)
    const choice=sets[0]?.choice?.();
    drawBench({body,items,choice:choice?choice+' 만들 것을 골라 보세요.':'',artOf:shelf.artOf,note:typeof note==='string'?note:'',onPick:id=>{benchPick=id;}}).list.scrollTop=top;
    if(back)body.querySelector('[data-make="'+back+'"],[data-craft="'+back+'"]')?.focus({preventScroll:true}); // 만든 뒤에도 초점이 그 자리에 남는다
  }
  async function makeGoods(goods,id){
    if(craftBusy||!canUse()||!nearFacility('work',character.pos))return;
    craftBusy=true;for(const n of dialog.querySelectorAll('button'))n.disabled=true;
    let result;try{result=await goods.make(id);}catch{result={ok:false,reason:'만든 것을 저장하지 못했습니다'};}
    craftBusy=false;
    // 창이 열려 있으면 창 안에만 적는다. 알림은 창에 가려 잘리고 같은 글이 두 번 보였다(2026-12-27)
    const text=result.ok?result.text:result.reason||'지금은 만들 수 없습니다';
    if(dialog.open)craftPanel(true,text);else ui.toast(text,result.ok?undefined:'error');
  }
  // 요리 손질. 재료는 손질을 마친 뒤 makeGoods 에서만 줄어든다. 그만두거나 창을 닫으면 그대로다
  function cookPanel(goods,id){
    const body=panel(COOK[id].title,'','cook','나가기');if(!body)return;
    const how=el('p',COOK[id].guide);how.className='market-board';body.className='market-body cook-body';body.append(how);
    cooking?.stop();
    cooking=openCook({body,item:id,calm,sound,haptics,
      onDone:()=>{cooking=null;if(dialog.open&&panelType==='cook')makeGoods(goods,id);},
      onCancel:()=>{cooking=null;if(dialog.open)craftPanel(true);}});
  }
  function stage(){if(!canUse())return;goMusic();}
  function qualityToggle(){quality=nextQuality(quality,window.devicePixelRatio);view.setQuality(quality);try{storage?.setItem(QUALITY_KEY,quality);}catch{}qualityButton.textContent=QUALITY_NAMES[quality];}
  const guideButton=btn('마을 안내',guide),lookButton=btn('내 모습 꾸미기',outfit),qualityButton=btn(QUALITY_NAMES[quality],qualityToggle);
  guideButton.dataset.art='guide';lookButton.dataset.art='look';qualityButton.dataset.art='quality';
  // 마을 안내는 아래 쟁반의 단추로 연다(2026-12-25). 쟁반에 그 단추가 없는 옛 쪽(page.html)에서는 전처럼 메뉴에 둔다
  const dockGuide=document.getElementById('open-guide');dockGuide?.addEventListener('click',()=>{if(fishing.phase!=='idle')ui.toast('낚시가 끝나면 안내를 볼 수 있습니다');else guide();}); // 수첩과 같다(fishing-ui.js)
  for(const b of dockGuide?[lookButton,qualityButton]:[guideButton,lookButton,qualityButton])menu.insertBefore(b,menu.querySelector('.menu-row'));
  const near=id=>nearFacility(id,character.pos);
  function resetBug(b){const home=pickBugSpot(b.habitat,character.place==='yard'?character.pos:null,random(),b.home);Object.assign(b,{x:home.x,z:home.z,home,species:bugSpecies(b.habitat,random(),phase(),weather(),season()),stamp:stamp(),face:random()*Math.PI*2,alert:0,cooldown:0,leave:null,appear:0});}
  // 떠나는 몸짓을 시작한다(그림만. village-life-rules.js 의 leavePose). 주인공에게서 멀어지는 쪽으로 간다
  function leave(b,why){const p=character.pos,dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);b.leave={why,t:0,dx:d>.05?dx/d:Math.sin(b.face),dz:d>.05?dz/d:Math.cos(b.face)};}
  // 달아난 까닭에 맞는 다음 방법을 알려 준다(종류마다 통하는 방법이 다르다. village-life-rules.js 의 BUG_BEHAVIOR)
  const FLEE_HINT={fast:'다음에는 살금살금 다가가 보세요',front:'정면으로 가면 놀라요. 뒤나 옆으로 돌아가 보세요',close:'너무 바짝 지나갔어요. 조금 떨어져 멈춰 보세요',near:'잠깐 멈춰 경계가 풀리기를 기다려 보세요'};
  // 고른 곤충이거나 가까이(2.2칸 안) 있던 곤충일 때만 알린다. 지나가다 멀리서 놀란 곤충까지 알리면 초원을 걷는 내내 알림이 뜬다
  // 안내 막대(가는 길과 도착한 뒤의 단추)가 떠 있는 동안 스친 곤충도 알리지 않는다(독립 검토 2026-12-26: 광장에서 밭까지 바위 곁을 지나는 동안 고르지 않은 나비의 알림이 떴다)
  let coming=null; // 멀리서 누른 곤충에게 가는 길. 가는 길에 놀란 다른 곤충은 알리지 않는다(누른 곤충이 달아난 것으로 읽힌다)
  function flee(b,why='near',d=0){const label=b.species.label,tell=selected===b||(d<2.2&&!guideWalk.visible&&!(coming&&coming()>0));b.cooldown=20+random()*25;b.alert=0;leave(b,'flee');if(selected===b)selected=null;if(tell)ui.toast(label+'가 달아났어요. '+FLEE_HINT[why]);}
  async function catchBug(){
    if(bookBusy||!canUse()||character.place!=='yard'||areaAt(character.pos.x,character.pos.z)!=='meadow'||!selected||!canCatch(selected,character.pos)||character.walking)return;
    const b=selected;bookBusy=true;
    const record=()=>{
    // 잠금을 기다리는 동안 곤충이 달아났거나 다른 곳으로 이동했으면 잡지 않는다.
    if(selected!==b||!canUse()||character.place!=='yard'||areaAt(character.pos.x,character.pos.z)!=='meadow'||!canCatch(b,character.pos)||character.walking)return;
    const sp=b.species,size=+(sp.size*(.85+random()*.30)).toFixed(1),day=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    let saved=false;
    try{if(bookWritable&&storage){const latest=readBook(storage.getItem(BOOK_KEY));if(!latest.ok)bookWritable=false;else book=latest.state;}}catch{bookWritable=false;}
    const note=catchNote(book,sp.id,size),next=applyInsect(book,{type:'catch',id:sp.id,size,day});if(!next)return;
    book=next;
    try{if(bookWritable&&storage){storage.setItem(BOOK_KEY,JSON.stringify(book));saved=true;}}catch{bookWritable=false;}
    character.bow();b.cooldown=20+random()*25;selected=null;leave(b,'release');
    // 처음 만난 종이면 숲의 오늘의 발견과 같은 소리, 아니면 주울 때의 짧은 소리(있던 소리를 쓴다)
    sound?.(note.first?'find':'pick');
    ui.toast(sp.label+' '+size+'cm · 관찰하고 놓아주었습니다'+(note.first?'. 처음 만난 '+sp.label+'입니다':note.best?'. 지금까지 가장 큰 '+sp.label+'입니다':'')+(saved?'':' (이번 접속 기록)'));
    };
    try{
      const locks=window.navigator?.locks;
      if(locks?.request)await locks.request(BOOK_KEY,record);else record();
    }catch{ui.toast('곤충 기록을 저장하지 못했습니다. 다시 잡아 보세요');}
    finally{bookBusy=false;actionSignature='';}
  }
  function action(key){
    if(!canUse()||character.place!=='yard')return;
    if(key==='life:stage'||key==='life:work'||key==='life:market'){
      selected=null;const id=key.slice(5);if(near(id)&&!character.walking){if(id==='stage')stage();else if(id==='market')market()?.open();else craftPanel();}
      else if(walk(FACILITIES[id].stand))ui.toast(FACILITIES[id].label+' 앞까지 걸어갑니다');return;
    }
    // 광장 벤치: 누르면 앞까지 걸어가 앉는다. 앉은 벤치를 다시 누르면 일어난다(집의 의자와 같다). 다른 곳을 눌러 걸어도 일어난다
    if(key.startsWith('life:bench:')){
      selected=null;const seat=BENCH_SEATS[Number(key.split(':')[2])];if(!seat)return;
      if(character.seated?.id===seat.id)character.stop();
      else if(!character.sitAt(seat))ui.toast('벤치 앞에 설 자리가 없습니다');
      return;
    }
    if(key.startsWith('life:bug:')){
      const i=Number(key.split(':')[2]),b=bugs[i];if(!b||b.cooldown)return;
      // 초원 밖에서 누르면 곤충이 놀라지 않을 자리까지 걸어간다(전에는 아무 일도 없었다. 2026-12-25)
      if(areaAt(character.pos.x,character.pos.z)!=='meadow'){
        const to=watchSpot(b,character.pos,(x,z)=>areaAt(x,z)==='meadow'&&!nearCommonSolid(x,z,.34));if(guideWalk.visible)guideWalk.clear();
        if(to&&walk(to)){coming=character.trackWalk();ui.toast('곤충 가까이 걸어갑니다');}return;
      }
      // 안내를 따라 걷던 중이면 안내를 끝내고 선다: 곤충을 고른 것은 잡겠다는 뜻이고, 그대로 걸으면 곤충 단추가 숨은 채 곤충이 달아난다(독립 검토 2026-12-23)
      if(guideWalk.visible){guideWalk.clear();character.stop();}
      selected=b;reach=Math.max(9,distance(b,character.pos)+ROAM);ui.toast(b.species.label+' 발견! 놀라지 않게 다가가 멈춘 뒤 잡아 보세요');
    }
  }
  // 다가가기: 살금살금 걸어 잡을 수 있는 곳까지 간다(전에는 알림만 떴다. 2026-12-25)
  // 뛰는 곤충은 정면에 놀라지만 가만히 서 있으면 놀라지 않고 이따금 몸을 돌린다. 이쪽을 보는 동안에는 걷지 않고, 돌아설 때를 사람이 고르게 한다
  const WARY=.45,REACH=1.1;let crept=false,creep=null;
  const facing=(b,p,at=.55)=>{const d=distance(b,p);return d>.01&&((p.x-b.x)*Math.sin(b.face)+(p.z-b.z)*Math.cos(b.face))/d>at;};
  const watching=b=>b.species.kind==='hop'&&distance(b,character.pos)>1.7&&facing(b,character.pos);
  const calmDown=()=>{if(crept){sneak=crept=false;character.setPace(1);actionSignature='';}creep=null;};
  function approach(b){
    if(b.alert>WARY){ui.toast('잠깐 기다리면 진정합니다.');return;}
    if(watching(b)){ui.toast('이쪽을 보고 있습니다. 돌아설 때 다가가세요.');return;}
    const p=character.pos,a=Math.atan2(p.x-b.x,p.z-b.z);
    travel.cancel();selected=b; // 하던 걷기를 내려놓되 고른 곤충은 그대로 둔다
    // 바위 틈처럼 곧장 설 자리가 없으면 곁의 다른 쪽에 선다
    for(const turn of [0,.6,-.6,1.2,-1.2,1.9,-1.9,2.5,-2.5]){
      const to={x:b.x+Math.sin(a+turn)*REACH,z:b.z+Math.cos(a+turn)*REACH};if(turn&&b.species.kind==='hop'&&facing(b,to))continue;
      character.goTo(to.x,to.z);creep=character.trackWalk();
      if(character.walking&&creep.end&&distance(b,creep.end)<=CATCH_RADIUS){if(!sneak){sneak=crept=true;character.setPace(.5);}actionSignature='';return;}
    }
    character.stop();creep=null;ui.toast('곁에 설 자리가 없습니다. 자리를 옮길 때까지 기다려 보세요.');
  }
  function drawActions(area,active){
    // 밭 칸 앞에서 심거나 거두는 동안에는 곤충 단추를 숨긴다(단추 줄이 두 줄이 되지 않게. farming-play.js)
    const visitor=active?neighbor():null,lamp=active&&!visitor?keepsake():null,feast=active&&near('stage')?festival()?.choice()||null:null;
    const stageNear=active&&near('stage'),workNear=active&&near('work'),marketNear=active&&near('market'),meadow=active&&area==='meadow'&&!farmFocus();
    const valid=meadow&&selected&&!selected.cooldown;
    const can=!!valid&&!bookBusy&&canCatch(selected,character.pos)&&!character.walking;
    const label=!valid?'가까운 곤충 찾기':can?'잡기':character.walking?'멈추기':selected.alert>WARY?'경계하는 중':watching(selected)?'이쪽을 보는 중':'다가가기';
    const sig=[visitor?.label||'',lamp?.label||'',stageNear,feast?.label||'',workNear,marketNear,meadow,sneak,valid?selected.species.id:'',can,label].join('|');
    if(sig===actionSignature)return;actionSignature=sig;actions.replaceChildren();actions.hidden=!visitor&&!lamp&&!stageNear&&!workNear&&!marketNear&&!meadow;
    // 줄의 끝이 오른쪽 아래의 노란 단추다(page.html 의 .deeds). 지금 할 일에 가까운 것을 뒤에 둔다
    if(lamp){const b=btn(lamp.label,()=>keepsake()?.run());b.dataset.act='year';actions.append(b);} // 광장의 돌등(year-play.js)
    if(feast){const b=btn(feast.label,()=>festival()?.choice()?.run());b.dataset.act='fest';actions.append(b);}
    if(stageNear)actions.append(btn('연주하기',stage));
    if(workNear)actions.append(btn('만들기',craftPanel));
    if(marketNear)actions.append(btn('장터 보기',()=>market()?.open()));
    if(meadow){const slow=btn(sneak?'살금살금 켜짐':'살금살금',()=>{sneak=!sneak;crept=false;character.setPace(sneak?.5:1);actionSignature='';});slow.setAttribute('aria-pressed',String(sneak));actions.append(slow);
      const choose=btn(label,()=>{if(valid){if(can)catchBug();else if(character.walking)character.stop();else approach(selected);}else{const near=bugs.filter(b=>!b.cooldown&&distance(b,character.pos)<6).sort((a,b)=>distance(a,character.pos)-distance(b,character.pos))[0];if(near){selected=near;reach=9;ui.toast(near.species.label+' 발견! '+(near.species.kind==='hop'?'옆이나 뒤에서 다가가세요':near.species.kind==='crawl'?'가까이에서 천천히 걸어 보세요':'움직임을 줄이며 다가가세요'));}else ui.toast(bugs.some(b=>!b.cooldown&&distance(b,character.pos)<16)?'조금 떨어진 곳에서 무언가 움직입니다. 더 걸어가 보세요':'꽃밭, 키 큰 풀, 바위, 작은 나무 주변을 살펴보세요');}});actions.append(choose);}
    // 곤충을 노리거나 작업대, 장터, 연주대에 닿아 있으면 그 일이 줄의 끝에 남는다. 곁의 주민은 그 앞이다(주민을 눌러 다가가면 바로 이야기가 열린다)
    if(visitor){const b=btn(visitor.label,()=>neighbor()?.run());b.dataset.act='neighbor';if((meadow&&valid)||workNear||marketNear||stageNear)actions.prepend(b);else actions.append(b);}
    // 창을 닫았는데 열었던 단추가 다시 만들어졌으면 새 단추로 초점을 돌린다
    if(returnAct){const b=performance.now()<returnAct.until?actions.querySelector(`[data-act="${returnAct.act}"]`):null;if(b&&(!document.activeElement||document.activeElement===document.body))b.focus({preventScroll:true});if(b||performance.now()>=returnAct.until)returnAct=null;}
  }
  let stallClock=9;
  function update(dt){
    // 좌판에 그날의 물건을 올린다(market.js). 바뀌었는지만 이따금 본다
    stallClock+=dt;if(stallClock>=5){stallClock=0;const goods=market()?.stall();if(goods)art.setStall(goods);}
    guideWalk.update(input.state.mode==='walk'&&!dialog.open);
    time+=dt;const p=character.pos,area=character.place==='yard'?areaAt(p.x,p.z):null;
    // 15초마다: 고른 때(시간대와 날씨, 계절)가 지금과 다른 곤충 가운데 멀리 있는 것을 지금의 몫으로 다시 고른다. 고른 곤충과 가까운 곤충은 멀어진 뒤에 바뀐다(bugsToTurn)
    phaseClock+=dt;if(phaseClock>=15){phaseClock=0;for(const i of bugsToTurn(bugs,selected,character.place==='yard'?p:null,stamp()))resetBug(bugs[i]);}
    const active=canUse()&&character.place==='yard'&&input.state.mode==='walk'&&fishing.phase==='idle'&&!dialog.open;
    if(area!=='meadow'||!active){if(sneak){sneak=crept=false;character.setPace(1);}creep=null;selected=null;}
    // 다가가기가 켠 살금살금은 잡거나 놓치면, 또는 곤충 곁이 아닌 곳을 눌러 떠나면 끈다
    if(crept&&!selected)calmDown();else if(crept&&character.walking&&creep?.()<0){const end=character.trackWalk().end;if(!end||distance(selected,end)>2.5)calmDown();}
    // 고른 곤충에게서 멀리(찾는 거리 6칸보다 넉넉히) 떠나면 고른 것을 푼다. 풀지 않으면 다른 서식처에 가서도 `가까운 곤충 찾기`가 나오지 않는다
    if(selected){const far=distance(selected,p);if(far>reach)selected=null;else reach=Math.max(9,Math.min(reach,far+ROAM));}
    const speed=dt>0?distance(p,last)/dt:0;last={...p};
    for(let i=0;i<bugs.length;i++){
      const b=bugs[i],site=b.home;
      if(b.leave){b.leave.t+=dt;if(b.leave.t>=BUG_LEAVE[b.leave.why])b.leave=null;}
      if(b.cooldown>0){b.cooldown=Math.max(0,b.cooldown-dt);if(!b.cooldown)resetBug(b);continue;}
      if(b.appear<1)b.appear=Math.min(1,b.appear+dt/BUG_APPEAR);
      // 작고 느린 움직임: 지금 자리(home)에서 멀리 벗어나지 않는다.
      if(distance(b,p)>1.55){
        const kind=b.species.kind,age=time+i*1.3;
        // 나비는 작은 원을, 뛰는 곤충은 간헐적인 짧은 이동을, 기는 곤충은 느린 지그재그를 보인다.
        // 움직임 줄이기에서도 위치 규칙은 동일하며 날갯짓과 뛰는 높이만 줄인다.
        const step=kind==='hop'?Math.floor(age/1.6)*1.6:age;
        const speed=kind==='fly'?.85:kind==='hop'?.7:.30;
        const nx=site.x+(kind==='fly'?BUG_WANDER.x:.42)*Math.sin(step*speed+i),nz=site.z+BUG_WANDER.z*Math.cos(step*speed*.84+i);
        if(!nearCommonSolid(nx,nz,.28)){const dx=nx-b.x,dz=nz-b.z;if(Math.hypot(dx,dz)>.002)b.face=Math.atan2(dx,dz);b.x=nx;b.z=nz;}}
      if(active&&area==='meadow'){const d=distance(b,p),front=d>.01&&((p.x-b.x)*Math.sin(b.face)+(p.z-b.z)*Math.cos(b.face))/d>.55;
        b.alert=nextAlert(b.alert,dt,{distance:d,speed,sneak,front,kind:b.species.kind});if(b.alert>=1)flee(b,fleeReason({distance:d,speed,front,kind:b.species.kind}),d);}
    }
    art.update(bugs,time,character.place==='yard'&&distance(p,{x:46,z:-28})<36,selected);
    drawActions(area,active&&!guideWalk.visible);
  }
  let huntNear=false; // 고른 곤충이 가까운가. 6칸 언저리에서 단추가 바뀌었다 돌아왔다 하지 않게 나갈 때는 7.5칸에서 푼다
  return {warm:art.warm,update,action,bookTab,panel,closePanel:close,get panelType(){return dialog.open?panelType:'';},cancelGuide:guideWalk.cancel,walkTo:guideWalk.begin,cancel(){selected=null;},get hunting(){return huntNear=!!selected&&distance(selected,character.pos)<(huntNear?7.5:6);},get sneak(){return sneak;},get insects(){return bugs.map(b=>({...b}));},get phase(){return phase();},get weather(){return weather();},get season(){return season();},
    // 자동 시험용: 곤충의 주사위를 바꾸고, 모든 곤충을 지금의 몫으로 다시 고른다
    setRandom(fn){random=typeof fn==='function'?fn:Math.random;},respawn(){for(const b of bugs)resetBug(b);},get book(){return book;}};
}
