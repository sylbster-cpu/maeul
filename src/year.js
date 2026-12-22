import { createKalimbaAudio } from './music-audio.js';
import { NOTES } from './music-state.js';
import {careActivity, expedition, remaining, motifs, sites, names, inventory, calendar, seasons, request, choices, apply, startYear} from './year-rules.js';
import {icon,storyStyle} from './year-art.js';
import {errand,memories} from './year-story.js';
import {yearView} from './year-view.js';
import {hasOwn} from './state.js';

function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(label,fn){
  const b=el('button',label);b.type='button';b.onclick=fn;return b;
}
const style=`
#year-panel{box-sizing:border-box;padding:0;border:2px solid #725838;background:#fff9e9;color:#483920;
 width:min(440px,94vw);max-height:88vh;max-height:88dvh;border-radius:22px;box-shadow:0 14px 40px #253b3644;font:600 15px/1.5 system-ui,sans-serif;word-break:keep-all}
#year-panel::backdrop{background:#1c333c66}
#year-panel[open]{display:flex;flex-direction:column}
#year-panel header,#year-panel footer{flex:none;display:flex;align-items:center;justify-content:space-between;padding:9px 14px;gap:6px}
#year-panel header{background:var(--sky);color:#283f39}
#year-panel h2{font-size:21px;margin:0;color:inherit}
#year-panel section{overflow:auto;overscroll-behavior:contain;padding:12px 14px;min-height:0}
#year-panel p{font-size:14px;margin:0 0 9px;color:inherit}
#year-panel small{display:block;font-size:13px;line-height:1.45;font-weight:600;color:#62553e;white-space:normal}
#year-panel .tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
#year-panel button{min-height:44px;height:auto;padding:8px;border:1px solid #d5c3a2;border-radius:13px;color:#403420;background:#fffefa;
 font:700 15px/1.4 system-ui,sans-serif;display:block;text-align:left;white-space:normal;box-shadow:0 2px 0 #d7c9ac;touch-action:manipulation}
#year-panel button:enabled:hover{background:#ffefb9}
#year-panel button:disabled{opacity:1;background:#eeeadd;color:#6c6557;box-shadow:none}
#year-panel .news{background:#f6e8bc;border-radius:12px;padding:9px 12px}
#year-panel footer{border-top:1px solid #e1d5b9}
#year-panel footer button{flex-shrink:0;text-align:center;background:#285b4c;color:white}
#year-panel footer button:enabled:hover{background:#376455}
#year-panel header button{min-width:46px;text-align:center}
#year-panel .expedition{background:#e1eed7;border-radius:12px;padding:10px;margin-bottom:10px}
#year-panel .expedition h3{font-size:15px;margin:0 0 7px}
#year-panel .expedition-summary{background:#e1eed7;border-radius:10px;padding:6px 9px;margin-bottom:8px}
#year-panel .expedition-summary small{font-size:12px}
#year-panel .expedition-summary .health{margin:4px 0 0}
#year-panel .expedition-actions{margin-bottom:9px}
#year-panel .expedition-actions button{font-size:14px;padding:6px 8px;line-height:1.25}
#year-panel .expedition-actions small{font-size:12px;line-height:1.25}
#year-panel .expedition-actions [data-act=end]{background:#e7f0df;border-color:#b6c9a8}
#year-panel .expedition-actions [data-act=start]{grid-column:1/-1;background:#e7f0df;border-color:#b6c9a8}
#year-panel .expedition-more{margin:0 0 6px}
@media(min-width:560px) and (max-height:470px){
  #year-panel .expedition-actions{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
  #year-panel .expedition-actions button{min-height:44px;padding:5px 8px}
}
#year-panel .health{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin:5px 0 10px}
#year-panel .health span{height:9px;border-radius:4px;background:#c6ccba}
#year-panel .health .full{background:#39795a}
#year-panel .route{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:0 0 6px}
#year-panel .route>div{border:1px solid #bccab2;border-radius:9px;padding:6px;background:#f8fbef;min-width:0}
#year-panel .route .active{border:2px solid #39795a;padding:5px;background:#fff9dc}
#year-panel .route .done{background:#d4e6ca}
#year-panel .route strong{font-size:12px;display:block}
#year-panel .route small{font-size:11px;line-height:1.4}
#year-panel .care-board{background:#e5eedb;border-radius:12px;padding:8px;margin-bottom:8px}
#year-panel .care-heading{display:flex;align-items:center;justify-content:space-between;gap:4px;margin:0 0 3px}
#year-panel .care-heading strong{font-size:14px;color:#285b4c}
#year-panel .care-board p{margin:0 0 5px;font-size:12px;line-height:1.3}
#year-panel .care-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
#year-panel .care-tiles button{text-align:center;font-size:12px;line-height:1.2;padding:5px 2px;min-height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
#year-panel .care-tiles [data-done=true]{background:#cde3c5;color:#245a42;border-color:#83a97a}
/* 모든 기기에서 같은 모양: 색뿐 아니라 크기·꽃 모양·실 방향으로 구별한다. */
#year-panel .care-art{position:relative;display:block;width:48px;height:36px;flex:none}
#year-panel .care-art span,#year-panel .care-art::before,#year-panel .care-art::after{position:absolute;display:block;box-sizing:border-box}
#year-panel .care-art::before,#year-panel .care-art::after{content:''}
#year-panel .care-art[data-kind=ripe] span,#year-panel .care-art[data-kind=green] span,#year-panel .care-art[data-kind=golden] span{
 left:50%;bottom:2px;transform:translateX(-50%);border:1px solid #884f3a;border-radius:44% 44% 48% 48%;
 box-shadow:inset 3px 3px 0 #ffffff38,inset -2px -3px 0 #4f311925}
#year-panel .care-art[data-kind=ripe] span{width:30px;height:27px;background:#e05a47}
#year-panel .care-art[data-kind=green] span{width:16px;height:16px;background:#80af58}
#year-panel .care-art[data-kind=golden] span{width:23px;height:21px;background:#e9ba52}
#year-panel .care-art[data-kind=ripe]::before,#year-panel .care-art[data-kind=green]::before,#year-panel .care-art[data-kind=golden]::before{
 left:23px;bottom:25px;width:3px;height:8px;border-radius:2px;background:#795034;transform:rotate(18deg)}
#year-panel .care-art[data-kind=ripe]::after,#year-panel .care-art[data-kind=green]::after,#year-panel .care-art[data-kind=golden]::after{
 left:25px;bottom:29px;width:11px;height:5px;border-radius:90% 0;background:#56894d;transform:rotate(-20deg)}
#year-panel .care-art[data-kind=green]::before{bottom:15px}
#year-panel .care-art[data-kind=green]::after{bottom:19px}
#year-panel .care-art[data-kind=golden]::before{bottom:21px}
#year-panel .care-art[data-kind=golden]::after{bottom:25px}
#year-panel .care-art[data-kind=flower]::before,#year-panel .care-art[data-kind=bee]::before,#year-panel .care-art[data-kind=bud]::before{
 left:23px;bottom:0;width:3px;height:23px;border-radius:3px;background:#548950}
#year-panel .care-art[data-kind=flower]::after,#year-panel .care-art[data-kind=bee]::after{
 left:19px;top:10px;width:11px;height:11px;border-radius:50%;background:#cc8c33;
 box-shadow:0 -7px 0 1px #edb4b8,7px 0 0 1px #edb4b8,0 7px 0 1px #edb4b8,-7px 0 0 1px #edb4b8}
#year-panel .care-art[data-kind=bud]::after{
 left:18px;top:8px;width:13px;height:14px;border-radius:70% 20% 65% 65%;background:#a3bf68;border:2px solid #5e9054;transform:rotate(-13deg)}
#year-panel .care-art[data-kind=bee] span{
 z-index:1;right:2px;top:5px;width:17px;height:12px;border:1px solid #73512e;border-radius:50%;
 background:repeating-linear-gradient(95deg,#f2bd45 0 4px,#765031 4px 7px);transform:rotate(-17deg)}
#year-panel .care-art[data-kind=bee] span::before,#year-panel .care-art[data-kind=bee] span::after{
 content:'';position:absolute;top:-6px;width:9px;height:8px;border-radius:80%;background:#fff9eb;border:1px solid #987f66}
#year-panel .care-art[data-kind=bee] span::before{left:0;transform:rotate(25deg)}
#year-panel .care-art[data-kind=bee] span::after{left:8px;transform:rotate(-25deg)}
#year-panel .care-art[data-kind=tangle] span,#year-panel .care-art[data-kind=smooth] span{
 left:5px;top:5px;width:38px;height:26px;border:2px solid #997d5e;border-radius:12px;
 background:repeating-linear-gradient(0deg,#f7e4be 0 4px,#c29c75 4px 6px)}
#year-panel .care-art[data-kind=tangle] span{border-radius:48% 38% 46% 37%;transform:rotate(-8deg)}
#year-panel .care-art[data-kind=tangle]::before,#year-panel .care-art[data-kind=tangle]::after{
 z-index:1;left:13px;top:9px;width:23px;height:20px;border:2px solid #997453;border-radius:45%;transform:rotate(32deg)}
#year-panel .care-art[data-kind=tangle]::after{transform:rotate(-43deg);left:11px;top:7px}

#year-panel .care-pick{grid-template-columns:1fr;margin-bottom:6px}
#year-panel .care-pick button{text-align:center;padding:5px 8px;font-size:14px}
#year-panel .road{background:#e1eed7;border-radius:12px;padding:10px;margin-bottom:10px}
#year-panel footer [data-field=open]{background:#fff4d1;color:#275846;border:1px solid #a49d6b}
#year-field{pointer-events:auto;width:min(420px,94vw);margin:0 auto 4px;padding:6px 8px;box-sizing:border-box;
 display:grid;gap:5px;border:1px solid #b59a70;border-radius:14px;background:#fff9e9;color:#3f4930;
 box-shadow:0 3px 10px #373b3133;font:600 13px/1.35 system-ui,sans-serif}
#year-field[hidden],body[data-year-field] #hint{display:none}
#year-field p{margin:0;text-align:center;min-height:17px;word-break:keep-all}
#year-field .field-actions{display:grid;grid-template-columns:1fr 1.5fr .7fr;gap:5px}
#year-field button{min-height:44px;padding:4px;font:700 13px/1.2 system-ui,sans-serif;border:1px solid #c5b491;border-radius:10px;background:#fffefa;color:#493b27;touch-action:manipulation}
#year-panel .bench-choice{display:flex;flex-direction:column;gap:4px}
#year-panel .bench-choice>button:first-child{flex:1}
#year-panel .bench-choice [data-workbench]{display:block;text-align:center;background:#285b4c;color:#fff9e9;padding:6px 3px;font-size:14px}
#year-field .bench-actions{grid-template-columns:repeat(2,minmax(0,1fr)) .78fr .78fr}
#year-field [data-bench=finish],#year-field [data-bench]:first-child:nth-last-child(3){grid-column:1/3}
#year-field [data-bench=finish]{background:#2e654f;color:white}
#year-field [data-field=pick]{background:#2e654f;color:white;border-color:#2e654f}

/* year-view.js의 fieldFrame과 같은 범위에서 아래 막대 위 오른쪽에 붙인다. */
@media(min-width:540px) and (min-height:310px) and (max-height:500px) and (min-aspect-ratio:4/3){
 #year-field{position:absolute;right:0;bottom:calc(100% + 8px);width:clamp(156px,25vw,210px);margin:0;font-size:12px}
 #year-field .field-actions,#year-field .bench-actions{grid-template-columns:1fr 1fr}
 #year-field [data-field=pick]{grid-column:1/-1;grid-row:1}
}
@media(max-height:470px){#year-panel{max-height:96vh;max-height:96dvh;width:min(600px,96vw)}#year-panel header,#year-panel footer{padding:4px 10px}}
`;
export function createYear({life,audio,view,character,travel,input,ui,fishing,gathering,farm,calm,guest,canUse}){
  const art=yearView(view,calm,guest);
  let state=startYear();
  art.sync(state);
  if(guest)return {update:art.update};
  const instrument=createKalimbaAudio();
  const menu=document.getElementById('menu'),toggle=document.getElementById('menu-toggle');
  const dialog=el('dialog');dialog.id='year-panel';dialog.setAttribute('aria-labelledby','year-title');
  dialog.addEventListener('close',()=>instrument.stop());
  document.head.append(el('style',style+storyStyle));document.body.append(dialog);
  const fieldHUD=el('section');fieldHUD.id='year-field';fieldHUD.hidden=true;
  fieldHUD.setAttribute('aria-label','현장 돌봄');
  const dock=document.querySelector('.bottom .dock');
  if(dock)dock.before(fieldHUD);else document.body.append(fieldHUD);
  let fieldSite='',bench=null;
  function records(){
    const any=log=>Object.values(log||{}).some(row=>row.count>0);
    return {farm:any(farm.store.state.crops),fish:any(fishing.store.state.log),forest:any(gathering.store.state.log)};
  }
  const usable=()=>canUse()&&character.place==='yard';
  const closeEnough=id=>{
    const [,x,z]=sites[id];return Math.hypot(character.pos.x-x,character.pos.z-z-2)<1.1;
  };
  function endField(){
    if(!fieldSite)return;
    fieldSite='';bench=null;delete document.body.dataset.yearField;art.closeField();fieldHUD.hidden=true;fieldHUD.replaceChildren();
  }
  function fieldValid(){
    return !!fieldSite&&usable()&&menu.hidden&&input.state.mode==='walk'&&fishing.phase==='idle'&&
      !character.walking&&!character.seated&&!document.querySelector('dialog[open]')&&closeEnough(fieldSite);
  }
  function focus(){
    if(!fieldSite)return null;
    if(!fieldValid()){endField();return null;}
    return art.fieldFocus();
  }
  function drawField(notice=''){
    const id=fieldSite,s=state,activity=careActivity(s,id);
    if(!activity||!fieldValid()){endField();return;}
    const status=el('p',notice||(activity.ready?'돌봄 완료! 수확하면 +1':activity.guide+' ('+activity.completed+'/'+activity.required+')'));
    status.setAttribute('role','status');
    const row=el('div',null,'field-actions');
    const pick=choices(s,id,records()).find(a=>a.id==='pick');
    const valid=b=>fieldSite===id&&fieldValid()&&state===s&&b.isConnected;
    const fallback=button('그림 창',()=>{if(valid(fallback)){endField();show(id);}});fallback.dataset.field='cards';
    const collect=button(pick.label+' +'+Object.values(pick.gain)[0],()=>{
      if(!valid(collect))return;
      const next=apply(s,{site:id,id:'pick'},records());if(next===s)return;
      state=next;art.sync(next);endField();show(id,pick.label+' 완료 · +'+inventory(pick.gain),{id});
    });collect.dataset.field='pick';
    const exit=button('그만',()=>{if(valid(exit))endField();});exit.dataset.field='close';
    row.append(fallback,collect,exit);fieldHUD.replaceChildren(status,row);fieldHUD.hidden=false;
  }
  function startField(id){
    if(!usable()||!dialog.open||!closeEnough(id)||!careActivity(state,id))return;
    dialog.close();stop();input.setMode('walk');
    if(!art.openField(id,state))return;
    fieldHUD.setAttribute('aria-label','현장 돌봄');
    fieldSite=id;document.body.dataset.yearField=id;drawField();
  }
  // 작업대에 올려 둔 재료는 미리 보기다. 마지막 누르기에서만 기존 명령 하나를 실행한다.
  function openBench(site,action){
    if(!usable()||!closeEnough(site)||action.missing.length||!art.bench)return false;
    if(site!=='shop'&&!(site==='market'&&action.id==='help'))return false;
    if(dialog.open)dialog.close();
    stop();input.setMode('walk');
    fieldSite=site;document.body.dataset.yearField=site;
    bench={action,selected:[],before:state};
    drawBench();
    return true;
  }
  function drawBench(){
    if(!bench||!fieldValid()||bench.before!==state){endField();return;}
    const {action,selected}=bench,site=fieldSite,delivery=site==='market';
    const {i,neighbor}=calendar(state);
    const left=Object.keys(action.cost).filter(k=>!selected.includes(k));
    art.bench(site,action,selected,i);
    const prompt=delivery?(left.length?'건넬 물건을 눌러요':'오른쪽 주민을 눌러요'):
      (left.length?'재료를 눌러 작업대에 올려요':'가운데 완성품을 눌러 마쳐요');
    const heading=delivery?neighbor+'의 부탁':action.label;
    fieldHUD.setAttribute('aria-label',heading);
    const status=el('p',heading+' · '+(left.length?'':inventory(action.cost)+' · ')+prompt);status.setAttribute('role','status');
    const row=el('div',null,'field-actions bench-actions');
    const control=(label,part,fn)=>{
      const b=button(label,e=>{
        if(!b.isConnected||!bench||fieldSite!==site||!fieldValid())return;
        fn();
        if(bench&&e?.detail===0)fieldHUD.querySelector('button')?.focus();
      });
      b.dataset.bench=part;row.append(b);
    };
    for(const k of left)control(names[k]+' '+action.cost[k],k,()=>benchTap(k));
    if(!left.length)control(delivery?'전달하기':action.label,'finish',()=>benchTap('finish'));
    control('목록','list',()=>{endField();show(site);});
    control('그만','close',endField);
    fieldHUD.replaceChildren(status,row);fieldHUD.hidden=false;
  }
  function benchTap(key){
    if(!bench||!fieldValid()||state!==bench.before){endField();return;}
    const {action,selected}=bench,site=fieldSite;
    const keys=Object.keys(action.cost);
    if(keys.includes(key)&&!selected.includes(key)){
      selected.push(key);drawBench();return;
    }
    if(key!=='finish'||selected.length!==keys.length)return;
    const next=apply(state,{site,id:action.id},records());
    endField();
    if(next===state){show(site,'재료를 다시 확인해 주세요.');return;}
    state=next;art.sync(next);
    const gain=inventory(action.gain);
    show(site,action.label+' 완료'+(gain?' · +'+gain:''),site==='shop'?action:null);
  }
  function fieldTap(key){
    if(!fieldSite)return false;
    const prefix='life:year:'+fieldSite+':';
    if(typeof key==='string'&&key.startsWith(prefix)){
      const part=key.slice(prefix.length);
      if(bench){if(part.startsWith('bench-'))benchTap(part.slice(6));}
      else fieldCare(fieldSite,part);
    }
    return true;
  }
  function fieldCare(id,action){
    if(!fieldValid()){endField();return;}
    if(id!==fieldSite)return;
    const s=state,care=careActivity(s,id),tile=care?.tiles.find(t=>t.id===action);
    if(!tile||tile.done||care.ready)return;
    const next=apply(s,{site:id,id:action},records());
    if(next===s){drawField(care.wrong);return;}
    state=next;art.sync(next);art.pulse(tile.index);
    const updated=careActivity(next,id);
    drawField(updated.ready?care.done+' 수확량 +1':'좋아요! 남은 곳도 돌봐요.');
  }
  function stop(){
    if(!menu.hidden)toggle.click();
    travel.cancel();fishing.cancel();character.stop();
  }
  const entry=button('마을 사계절',()=>{
    if(!usable()){ui.toast('집 밖에서 마을 사계절을 열어 주세요');return;}
    stop();input.setMode('walk');show();
  });
  entry.id='year-open';
  menu.insertBefore(entry,document.getElementById('menu-build'));
  function go(id,direct=false){
    if(typeof id!=='string')return;
    const hit=/^([a-z]+):(care-[0-2])$/.exec(id);
    if(hit){if(fieldSite)fieldCare(hit[1],hit[2]);return;}
    if(!usable()||!hasOwn(sites,id))return;
    if(fieldSite===id&&fieldValid()){if(bench)drawBench();else drawField();return;}
    endField();
    if(dialog.open)dialog.close();
    stop();input.setMode('walk');
    const [label,x,z]=sites[id], target=id==='boat'?29.8:z+2;
    function enter(){
      if(direct&&(id==='shop'||id==='market')){
        const next=errand(state,records());
        const action=choices(state,id,records()).find(a=>a.id===next.act);
        if(next.to===id&&action&&openBench(id,action))return;
      }
      show(id);
    }
    if(Math.hypot(character.pos.x-x,character.pos.z-target)<.85){enter();return;}
    life.guideTo({id:'year-'+id,label,x,z:target,arrive(){
      if(usable()&&!document.querySelector('dialog[open]')&&menu.hidden)enter();
    }});
  }
  function showRoute(s,here,route){
    const card=el('div',null,'errand'),copy=el('div');
    card.dataset.errand=route.item;
    copy.append(el('strong',route.label+(route.done?' 완료':'')),el('small',route.detail));
    card.append(icon(route.item),copy);
    if(route.to&&route.to!==here){
      const dest=route.to;
      const walk=button((route.done?'답장 읽으러 ':'')+sites[dest][0]+' 가기 →',()=>{
        if(dialog.open&&walk.isConnected&&state===s)go(dest,true);
      });
      walk.dataset.guide=dest;card.append(walk);
    }
    return card;
  }
  function recipeButton(b,a,s){
    const line=el('div',null,'ingredients');
    for(const [k,n] of Object.entries(a.cost)){
      const chip=el('span');
      if(k!=='coin')chip.append(icon(k));
      chip.append(el('span',names[k]+' '+(s.bag[k]||0)+'/'+n));line.append(chip);
    }
    b.append(icon(a.id),line,el('small','보유량 / 필요한 양'));
  }
  function resultCard(work,notice){
    const card=el('div',null,calm?'result':'result motion');
    const harvest={orchard:['apple','basket','사과를 따서 바구니에 담았어요.'],
      hive:['dipper','honey','벌집에서 꿀을 내려 단지에 담았어요.'],
      ranch:['shears','wool','양털을 깎아 한데 묶었어요.']};
    const making={pie:'꿀을 바른 사과를 노릇하게 구웠어요.',cloth:'양털을 실로 잣고 담요를 짰어요.',
      lamp:'수정에 진주를 달아 불을 밝혔어요.',basket:'양털 끈을 엮어 손잡이를 달았어요.',rope:'담요를 길게 찢어 단단히 꼬았어요.'};
    const strip=el('div'),caption=el('div');
    strip.dataset.work=work.id;strip.setAttribute('aria-hidden','true');
    let description;
    if(harvest[work.id]){
      const [from,to,text]=harvest[work.id];
      strip.className='sequence gather';strip.append(icon(from),icon(to));description=text;
    }else{
      strip.className='sequence mix';
      for(const k of Object.keys(work.cost))if(k!=='coin')strip.append(icon(k));
      strip.append(el('span','→'),icon(work.id));description=making[work.id];
    }
    caption.append(el('strong',notice),el('small',description));card.append(strip,caption);
    card.setAttribute('role','status');return card;
  }
  function letters(s,body,latest=false){
    const keeps=memories(s).filter(m=>latest?m.i===s.turn%4:!s.helped||m.i!==s.turn%4);
    if(!keeps.length)return;
    if(!latest)body.append(el('strong','마당에 남은 선물'),el('small','이번 접속 동안 계절마다 가장 최근에 받은 답장을 간직해요.'));
    for(const m of keeps){
      const card=el('article',null,'letter'),copy=el('div');
      card.dataset.season=String(m.i);
      copy.append(el('small',m.year+'년 차 '+m.season+' · '+m.neighbor),el('strong',m.title),el('p','“'+m.letter+'”'));
      card.append(icon(m.item),copy);body.append(card);
    }
  }
  function show(id='',notice='',work=null){
    if(!usable())return;
    endField();
    const s=state,{year,i,neighbor,message,wanted}=calendar(s);
    const head=el('header'),title=el('div'),body=el('section'),foot=el('footer');
    const heading=el('h2',id?sites[id][0]:'마을 사계절');heading.id='year-title';
    title.append(el('small',year+'년 차  /  '+seasons[i]+'  ·  잎전 '+s.bag.coin),heading);
    head.append(title,button('닫기',()=>dialog.close()));
    dialog.style.setProperty('--sky',['#f8d9d6','#bee7df','#f9d6a1','#d1e6f6'][i]);
    const plan=expedition(s,id), exploring=plan&&remaining(s,id)!==0, care=careActivity(s,id);
    const route=errand(s,records());
    const status=notice&&!work?el('p',notice,'news'):null;
    if(work&&!care)body.append(resultCard(work,notice));
    if(status){status.setAttribute('role','status');if(!exploring&&!care)body.append(status);}
    if(!id||id==='market'){
      body.append(el('p',neighbor+'  “'+message+'”'+(s.helped?'':'  부탁 물품은 '+names[request[i]]+'예요.')));
      body.append(el('p',names[wanted]+' 값이 올랐어요. '+(s.held?'축제를 마쳤어요.':'축제에도 두 개가 필요해요.')));
    }
    const showGuideFirst=!id||id==='market'||id==='shop'||(work&&!route.done&&!care);
    if(showGuideFirst)body.append(showRoute(s,id,route));
    const grid=el('div',null,id==='shop'?'tiles recipes':'tiles');
    if(!id){
      for(const [key,[label,,,about]] of Object.entries(sites)){
        const b=button(label,()=>go(key));b.dataset.site=key;
        const left=remaining(s,key);
        const detail=left===0?'이번 계절 완료':s.trips[key]?'탐험 이어가기':left===null?about:about+' · '+left+'회';
        b.append(el('small',detail));grid.append(b);
      }
      body.append(grid,el('p','장소를 고르면 그곳까지 걸어가요. 사계절 마당에서 계절을 바꿀 수 있어요.'));
      if(s.last)body.append(el('p',s.last,'news'));
    }else{
      if(id==='fair'){
        const sign=el('div',null,s.held?'festival lit':'festival');
        sign.append(el('strong',calendar(s).title+(s.held?' · 개막':'')),
          el('small',['벚꽃 아래 나들이','파도와 돛단배','단풍 위 보름달','눈 덮인 지붕과 등불'][i]+' · 올해 축제 '+s.stamps.length+'/4회'));
        body.append(sign);
        if(s.helped)letters(s,body,true);
      }
      if(id==='market')body.append(el('p',neighbor+'와 친밀도 '+(s.friends[neighbor]||0)+' · 수확, 낚시, 채집 기록이 있으면 첫 선물을 받아요.'));
      if(id==='shop'&&s.tools.length)body.append(el('p','사용 중  '+s.tools.map(k=>k==='rope'?'밧줄':'바구니').join(' · ')));
      const left=remaining(s,id);
      if(left===0){
        body.append(el('p','이번 계절에는 여기서 할 일을 마쳤어요. 다음 계절에 다시 만나요.','road'));
        grid.append(button('사계절 마당으로 걷기',()=>go('fair')),button('장터로 걷기',()=>go('market')));
      }else if(care){
        const board=el('div',null,'care-board'), heading=el('div',null,'care-heading');
        heading.append(el('strong',care.title),el('small',care.completed+'/'+care.required+' · 수확 '+left+'회'));
        const feedback=notice&&!work?notice:(care.ready?'돌봄 완료! 이번 수확량 +1':care.guide);
        const instruction=el('p',feedback);instruction.setAttribute('role','status');
        if(work){
          const strip=el('div',null,'gathered');
          strip.append(heading,resultCard(work,notice));board.append(strip);
        }else board.append(heading);
        board.append(instruction);
        const tiles=el('div',null,'care-tiles');
        const placeName=id==='orchard'?'가지':id==='hive'?'꽃':'양털';
        for(const tile of care.tiles){
          const position=placeName+' '+(tile.index+1);
          const b=button(position,()=>{
            if(!usable()||!dialog.open||state!==s||!b.isConnected||b.disabled)return;
            const next=apply(s,{site:id,id:tile.id},records());
            if(next===s){instruction.textContent=care.wrong;return;}
            state=next;art.sync(next);
            const updated=careActivity(next,id);
            show(id,updated.ready?care.done+' 수확량 +1':'좋아요! 남은 곳도 돌봐요.');
          });
          b.dataset.care=tile.id;b.dataset.needed=String(tile.need);b.dataset.done=String(tile.done);
          b.disabled=tile.done||care.ready;
          const icon=el('span',null,'care-art');icon.setAttribute('aria-hidden','true');
          icon.dataset.kind=tile.done&&tile.kind==='tangle'?'smooth':tile.kind;
          icon.append(el('span'));
          // 시각 관찰이 기본이지만 보조기술에도 모양과 완료 상태를 전달한다.
          b.setAttribute('aria-label',position+': '+(tile.done?'돌봄 완료, ':'')+(tile.done&&tile.kind==='tangle'?'나란해진 털실':tile.label));
          b.replaceChildren(icon,el('span',tile.done?'✓ '+position:position));
          tiles.append(b);
        }
        board.append(tiles);body.append(board);grid.className='tiles care-pick';
      }
      const trip=s.trips[id];
      let details=null;
      if(plan&&left!==0){
        const hp=trip?.hp??plan.maxHp,n=trip?.n??0,loot=trip?.loot??0;
        const block=el('div',null,'expedition');
        const summary=el('div',null,'expedition-summary');
        block.append(el('h3',seasons[plan.season]+'의 '+(id==='boat'?'섬 물길':'동굴 길')));
        const health=el('div',null,'health');health.style.gridTemplateColumns='repeat('+plan.maxHp+',minmax(0,1fr))';
        health.setAttribute('aria-hidden','true');
        for(let j=0;j<plan.maxHp;j++)health.append(el('span',null,j<hp?'full':''));
        summary.append(el('small',(trip?'구간 '+n+'/3':'출발 준비')+' · 체력 '+hp+'/'+plan.maxHp+' · '+(id==='boat'?'진주 ':'수정 ')+loot),health);
        body.append(summary);
        grid.className='tiles expedition-actions';
        const road=el('div',null,'route');
        plan.steps.forEach((step,index)=>{
          const item=el('div',null,index<n?'done':index===n?'active':'');
          if(index===n)item.setAttribute('aria-current','step');
          item.append(el('strong',index<n?'✓ 통과':index===n&&trip?'현재 구간':(index+1)+'번째 구간'),
            el('small',step.safe+' −1'),el('small',step.deep+' −'+step.risk));
          road.append(item);
        });
        block.append(road,el('small','안전한 길은 보물 1개, 깊은 길은 4개. 두 번째 구간에서 쉬면 파이를 남기고 체력을 최대 3 회복해요.'));
        details=block;
        block.append(el('p',trip?(n===3?'세 구간을 모두 지났어요. 돌아가면 보물과 잎전 3개를 받아요.':'돌아오면 찾은 보물을 챙겨요. 세 구간을 모두 지나면 잎전 3개를 더 받아요.'):'한 계절에 보물을 한 번 가져올 수 있어요. 빈손으로 돌아오면 다시 출발할 수 있어요.'));
      }
      if(id==='fair'&&s.held&&!s.played){
        const score=motifs[i].map((n,j)=>j<(s.note||0)?'✓':NOTES[n].label).join('  ');
        body.append(el('p','순서대로 연주하면 잎전 5개를 받아요. 틀리면 처음부터 다시 연주해요.'),el('div',score,'road'));
        if(!audio.muted)body.append(button('가락 듣기',()=>instrument.play(motifs[i].map((n,j)=>[j*400,n]))));
      }
      if(id==='fair'&&s.played)body.append(el('p','연주를 마쳤어요. 마당에 등불이 켜졌어요.'));
      const actions=choices(s,id,records());
      if(route.to===id&&route.act&&(id==='shop'||id==='market'))actions.sort((a,b)=>Number(b.id===route.act)-Number(a.id===route.act));
      for(const a of actions){
        if(a.id.startsWith('care-'))continue;
        const b=button(a.label,()=>{
          if(!usable()||!dialog.open||state!==s||!b.isConnected)return;
          const next=apply(s,{site:id,id:a.id},records());
          if(next===s)return;
          state=next;art.sync(next);
          const gain=inventory(a.gain);
          if(a.id.startsWith('note-')){
            instrument.stop();
            if(!audio.muted)instrument.note(Number(a.id.slice(-1)));
            show(id,next.played?'연주 성공 · 잎전 +5':next.note?'좋아요!':'다시 첫 음부터 시작해요');
            return;
          }
          instrument.stop();
          show(id,a.id==='next'?(calendar(next).i===0?next.last+' · ':'')+seasons[calendar(next).i]+'이 왔어요'+(gain?' · +'+gain:''):a.label+' 완료'+(gain?' · +'+gain:''),
            id==='shop'?a:a.id==='pick'?{id}:null);
        });
        b.dataset.act=a.id;
        const cost=inventory(a.cost),gain=inventory(a.gain);
        if(route.to===id&&route.act===a.id&&!care&&!exploring){
          b.className='requested';b.append(el('small',neighbor+'의 부탁'));
        }
        if(id==='shop')recipeButton(b,a,s);
        else if(cost||gain)b.append(el('small',(cost?'−'+cost:'')+(cost&&gain?' → ':'')+(gain?'+'+gain:'')));
        if(a.note)b.append(el('small',a.note));
        if(a.missing.length){b.disabled=true;b.append(el('small',a.missing.map(k=>names[k]).join(', ')+' 부족'));}
        if(!a.missing.length&&(id==='shop'||(id==='market'&&a.id==='help'))){
          const group=el('div',null,'bench-choice');
          const start=button(id==='shop'?'작업대에서 만들기':'직접 건네기',()=>{
            if(dialog.open&&start.isConnected&&state===s)openBench(id,a);
          });
          start.dataset.workbench=a.id;
          start.setAttribute('aria-label',a.label+' · '+start.textContent);
          group.append(b,start);grid.append(group);
        }else grid.append(b);
      }
      body.append(grid);
      if(id==='fair'){
        body.append(el('p','네 번 모두 열면 새해에 잎전 20개를 받아요. 계절이 바뀌면 수확과 탐험 기회가 새로 생겨요. 진행 중인 탐험은 이어갈 수 있어요.'));
        letters(s,body);
      }
      if(exploring){
        body.append(el('small','↓ 전체 경로와 탐험 안내','expedition-more'));
        if(status)body.append(status);
        body.append(details);
      }
      if(!showGuideFirst&&!route.done)body.append(showRoute(s,id,route));
    }
    const bag=el('small',inventory({...s.bag,coin:0})||'꾸러미가 비었어요');
    if(exploring){body.append(bag);foot.append(el('small','탐험 중 · 파이 '+(s.bag.pie||0)+'개'));}
    else if(care){body.append(bag);}
    else foot.append(bag);
    if(id){
      foot.append(button('장소 목록',()=>show()));
      if(care){
        const fieldButton=button('현장에서 돌보기',()=>{if(state===s&&fieldButton.isConnected)startField(id);});
        fieldButton.dataset.field='open';foot.append(fieldButton);
      }
    }else foot.append(el('small','이 화면을 떠나면 사계절 기록이 사라져요'));
    dialog.replaceChildren(head,body,foot);
    if(!dialog.open)dialog.showModal();
    body.scrollTop=0;
  }
  function update(dt){
    if(fieldSite&&!fieldValid())endField();
    art.update(dt);
    if(dialog.open&&!usable())dialog.close();
  }
  return {go,update,focus,endField,fieldTap,get fieldActive(){return !!fieldSite;},get state(){return state;}};
}
