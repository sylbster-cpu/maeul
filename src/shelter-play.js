// 조작 체험과 실제 쉼터에서 공통으로 사용하는 터치 화면.
import { loadAssets } from './assets.js';
import { createShelterView } from './shelter-view.js';
import { apply, validate, changedFriendPieces, memberMark, MARK_LABELS, SHELTER_KINDS, SHELTER_CRAFTED, SLOTS, validCell } from './shelter-state.js';
import { createShelterSession } from './shelter-session.js';
import { partOf } from './parts.js';
import { createTogether } from './shelter-together.js';
import { sayText, SEND_GAP_MS } from './shelter-presence.js';
import { createTrading } from './trade-ui.js';
import { createLead, leadStep } from './lead.js';
import { followTags } from './page-canvas.js';

const $=id=>document.getElementById(id);
const walkHint='누르거나 끌면 걷고, 두 손가락으로 둘러봅니다';
// 받침 없는 이름에는 '가'·'와', 받침 있는 이름에는 '이'·'과'를 붙인다
const hasFinal=word=>(word.charCodeAt(word.length-1)-0xAC00)%28!==0;
const subject=word=>word+(hasFinal(word)?'이':'가');
const withWord=word=>word+(hasFinal(word)?'과':'와');
// presence: 함께 걷기 통로를 주는 것 { source(id, mark) } (실제 서버는 shelter-presence-service.js, 체험은 흉내 친구). 없으면 혼자 걷는다
// trading: 친구와 물건을 주고받는 것 { service, bag, flow }(trade-service.js, trade-bag.js, trade-book.js). 없으면 거래 단추가 없다
// crafting: 주운 것으로 가구를 만드는 것(shelter-craft.js). 없으면 만든 가구는 놓지 못한다
export async function mountShelter({ uid, initial, previous = null, service = null, id = null, memory = null, invite = null, presence = null, crafting = null, trading = null }) {
const place=(m,slot,kind,cell,rot=0)=>({type:'place',mark:m,slot,piece:{kind,cell,rot}});
let state=initial,mark=memberMark(initial,uid);
if(!mark)throw new Error('쉼터에 먼저 참여해 주세요');
let view, session=null, mode='walk',tool=null,rot=0,selected=null,sheet=false,busy=false,connected=true,problem='';
let rememberFrame=0,slowTimer=0;
let together=null,startedAt=0;
// 함께 걷기가 꺼졌는가(자리 읽기·쓰기가 거절됨). 가구 연결과 따로 본다
let togetherOff=false;
// 말하기 입력 칸이 열려 있는가(9단계 말풍선). 걷기 화면에서만 쓴다
let talking=false;
const canEdit=()=>!!mark&&connected&&!busy;
// 걷기 안내만 떠 있을 때는 idle 표시를 한다. 말하기 입력 칸이 열려 있는 동안에는 그 안내를 감춰 말풍선 자리를 넓힌다
const message=text=>{$('message').textContent=text;$('notice').classList.toggle('idle',text===walkHint);};
// 친구 소식(왔다, 손을 흔든다, 자리를 비웠다)은 잠깐 보이고 걷기 안내로 돌아간다. 그사이 다른 글이 떴으면 건드리지 않는다
// (2026-12-04 GPT 의견으로 찍어 보니 끝난 손인사 알림이 계속 떠 있었다)
const NOTICE_MS=4000;
let noticeTimer=0;
const notice=text=>{
  message(text);clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{if(mode==='walk'&&$('message').textContent===text)message(walkHint);},NOTICE_MS);
};
const used=()=>Object.keys(state.items[mark]||{}).length;
const ownPiece=()=>selected&&state.items[mark]?.[selected.slot];
const label=kind=>partOf(kind).label;
// 조사: 받침 있는 말 뒤에는 "을"·"은", 없는 말 뒤에는 "를"·"는"(순무 바구니를, 모닥불을)
const closed=word=>(word.charCodeAt(word.length-1)-0xac00)%28!==0;
const eul=kind=>label(kind)+(closed(label(kind))?'을':'를'),eun=kind=>label(kind)+(closed(label(kind))?'은':'는');
// 만들어야 놓는 가구(주운 것으로 만드는 모닥불·버섯 등불, 밭에서 거둔 것으로 만드는 바구니·화병). 만든 수는 기기 안의 채집 기록과 농사 기록에 있다
const crafted=kind=>SHELTER_CRAFTED.includes(kind);
const placedMine=kind=>Object.values(state.items[mark]||{}).filter(p=>p.kind===kind).length;
// 만든 것 가운데 아직 이 쉼터에 놓지 않은 수
const spare=kind=>Math.max(0,(crafting?.made(kind)??0)-placedMine(kind));
// 다른 기기에서 만들어 놓은 것은 이 기기에 만든 수가 없어, 치우면 다시 놓지 못한다. 치우기 전에 한 번 더 묻는다(물어 둔 가구의 자리를 적어 둔다)
const lostIfRemoved=kind=>crafted(kind)&&(crafting?.made(kind)??0)<placedMine(kind);
let removeAsked=null;
let trades=null,held=''; // held: 꾸미는 동안 온 거래 소식. 걷기로 돌아오면 보인다
// 나눔 바구니(2026-12-16 사용자 결정): 친구가 놓은 바구니·화병을 걷기 화면에서 누르면 씨앗을 나눠 받는다.
// 받은 표시는 이 기기의 농사 기록에만 적는다(shelter-craft.js). 쉼터 서버에는 아무것도 보내지 않는다.
// 조작 체험에는 쉼터 번호가 없어 정한 값을 쓴다
const room=id||'0'.repeat(20);
const sharePiece=(m,slot,p)=>({room,mark:m,slot,kind:p.kind});
let sharing=false;
// 지금 씨앗을 나눠 받을 수 있는 친구 바구니들. 걷기 화면에서만 표시한다
function openShares(){
  if(mode!=='walk'||!mark||!crafting?.shareOpen)return [];
  const list=[];
  for(const [m,slots] of Object.entries(state.items)){
    if(m===mark)continue;
    for(const [slot,p] of Object.entries(slots))if(crafting.shares(p.kind))list.push(sharePiece(m,slot,p));
  }
  return list.length?crafting.shareOpen(list):[];
}
const syncShares=()=>{view?.setShareMarks?.(openShares());};
async function takeShare(item,p){
  const who=MARK_LABELS[item.mark]+'의 '+label(p.kind);
  if(sharing)return;
  sharing=true;
  let got;
  try{got=await crafting.takeShare(sharePiece(item.mark,item.slot,p));}catch{got={ok:false,reason:'받은 씨앗을 저장하지 못했습니다 · 다시 해 주세요'};}
  sharing=false;
  syncShares();
  if(mode!=='walk')return;
  if(got.ok)message(who+'에서 '+got.label+'을 나눠 받았습니다 · 초원의 밭에 심을 수 있습니다'+(crafting.trial?' (체험)':''));
  else message(got.again?who+' · '+got.reason:got.reason);
}
let ghostUntil=0; // 이 시각 전에 오는 첫 click 은 목록을 띄운 누름의 것이다(아래 start 의 click 듣기)
const button=(id,text,fn,{primary=false,disabled=false}={})=>{
  const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.disabled=disabled;
  if(primary)b.classList.add('primary');
  b.addEventListener('click',()=>{if(!busy)fn();});return b;
};
// 가구 목록. 만드는 가구에는 이름 아래에 놓을 수 있는 수나 드는 것을 적는다. 열 때마다 새로 그린다(다른 화면에서 주워 왔을 수 있다)
function renderChoices(){
  $('craft').hidden=true;$('choices').hidden=false;
  $('choices').replaceChildren(...SHELTER_KINDS.map(kind=>{
    if(!crafted(kind))return button('kind-'+kind,label(kind),()=>pickTool(kind));
    const left=spare(kind);
    const b=button('kind-'+kind,'',()=>{if(spare(kind)>0)pickTool(kind);else openCraft(kind);});
    const name=document.createElement('span'),more=document.createElement('small');
    name.textContent=label(kind);
    more.textContent=left>0?'만든 것 '+left+'개':crafting?'만들기 · '+crafting.costText(kind):'만들 수 없음';
    b.append(name,more);b.classList.add('craftable');
    return b;
  }));
}
// 만들기 확인. 주운 것이 줄어드는 일이라 한 번 더 묻는다. 모자라면 무엇이 얼마나 모자란지 적는다
function openCraft(kind){
  const can=crafting?crafting.check(kind):{ok:false,reason:'이 화면에서는 만들 수 없습니다'};
  $('choices').hidden=true;$('craft').hidden=false;
  $('craft-text').textContent=can.ok?crafting.costText(kind)+'를 써서 '+eul(kind)+' 만듭니다'+(crafting.trial?' (체험용 재료)':''):can.reason;
  $('craft-actions').replaceChildren(
    button('craft-back','돌아가기',renderChoices),
    ...(can.ok?[button('craft-make','만들기',async()=>{
      // 저장이 끝날 때까지 버튼을 막아 두 번 만들지 않는다. 그사이 목록을 닫았거나 다른 것을 열었으면 화면은 바꾸지 않는다
      const make=$('craft-make');
      if(!make||make.disabled)return;
      make.disabled=true;$('craft-back').disabled=true;
      let made;
      try{made=await crafting.craft(kind);}catch{made={ok:false,reason:'만든 것을 저장하지 못했습니다 · 다시 해 주세요'};}
      const here=make.isConnected&&sheet;
      if(!made.ok){if(here){$('craft-text').textContent=made.reason;make.remove();$('craft-back').disabled=false;}else message(made.reason);return;}
      if(here)pickTool(kind);
      message(eul(kind)+' 만들었습니다'+(here?' · 놓을 빈 칸을 누르세요':' · 가구 목록에서 골라 놓으세요'));
    },{primary:true})]:[]));
}
function showSheet(show){
  if(show)renderChoices();
  sheet=show;$('stage').classList.toggle('choosing',show);$('sheet').hidden=!show;$('sheet-backdrop').hidden=!show;
}
function setMode(next){
  mode=next;view.buildMode(next!=='walk');view.select(selected);renderBar();syncShares();
}
// 말하기 단추와 입력 칸. 입력 칸은 화면 위쪽에 둔다(아래쪽은 휴대폰 글자판이 가린다)
function syncTalk(){
  const can=mode==='walk'&&!!together;
  if(!can)talking=false;
  $('talk').hidden=!talking;$('stage').classList.toggle('talking',talking);
  $('talk-open').hidden=!can||talking;
  syncSocial();
}
// 무대 아래 왼쪽의 한 줄: 말하기, 손인사, 박수, 앉기. 걷기 화면에서만 보인다(2026-12-06 몸짓을 더하며 손인사를 아래 줄에서 옮김)
function syncSocial(){
  const walk=mode==='walk'&&!!view;
  $('social').hidden=!walk;$('stage').classList.toggle('social',walk);
  for(const id of ['wave','clap','sit'])$(id).disabled=busy;
  if(view)$('sit').textContent=view.character.sitting?'일어서기':'앉기';
}
// 내 캐릭터가 앉아 있는지와 친구에게 알린 것을 맞춘다. 걸으면 일어나고(진행기의 walk), 걷지 못했는데 일어났으면 따로 알린다
function syncPose(){
  const sitting=view.character.sitting,own=together?.own;
  if(own?.here&&own.sit!==sitting){if(sitting)together.sit();else together.stand();}
  syncSocial();
}
// 친구에게 닿지 않는 몸짓은 그렇다고 알린다(2026-12-04 GPT 검토)
const soloNote=what=>{if(togetherOff)message(what+' 내 화면에만 보입니다 · 친구 보기가 꺼져 있습니다');};
function mountSocial(){
  $('wave').addEventListener('click',()=>{view.wave();together?.wave();soloNote('손인사는');});
  $('clap').addEventListener('click',()=>{view.clap();together?.clap();soloNote('박수는');});
  $('sit').addEventListener('click',()=>{
    const c=view.character;
    if(c.sitting){c.stop();message(walkHint);}
    else{c.sitDown();message('앉았습니다 · 다른 곳을 누르면 일어나 걷습니다');}
    syncPose();
    if(c.sitting)soloNote('앉은 모습은');
  });
}
function openTalk(open){
  talking=open;syncTalk();
  if(talking)$('talk-text').focus();
}
// 내 말풍선. 무대가 너무 낮아 말풍선을 띄울 자리가 없으면 알림 칸에 적는다
const showOwnSay=text=>{if(!view.say(text))notice('나: '+text);};
// 보내기 단추. 앞의 말이 서버에 적히기 전에는 다음 말을 보내지 않는다(진행기가 받지 않는다). 그동안 "보내는 중"으로 보인다
let sayGapUntil=0,sayNagTimer=0;
function syncSend(){
  const waiting=!!together?.sayPending;
  $('talk-send').disabled=waiting||performance.now()<sayGapUntil;
  $('talk-send').textContent=waiting?'보내는 중':'보내기';
}
function sendTalk(event){
  event.preventDefault();
  const input=$('talk-text'),text=sayText(input.value);
  if(!text||!together||$('talk-send').disabled)return;
  if(togetherOff){
    showOwnSay(text);input.value='';input.focus();
    message('말은 내 화면에만 보입니다 · 친구 보기가 꺼져 있습니다');return;
  }
  // 받지 않으면 적은 글을 그대로 둔다
  if(!together.say(text)){message(together.sayPending?'앞의 말을 보내는 중입니다':'지금은 말을 보낼 수 없습니다');syncSend();return;}
  showOwnSay(text);
  input.value='';input.focus();
  sayGapUntil=performance.now()+SEND_GAP_MS;setTimeout(syncSend,SEND_GAP_MS+20);
  // 연결이 끊겨 있으면 쓰기가 끝나지 않는다. 몇 초 지나도 가지 않았으면 알린다
  clearTimeout(sayNagTimer);
  sayNagTimer=setTimeout(()=>{if(together?.sayPending&&mode==='walk')notice('말이 아직 가지 않았습니다 · 연결을 확인해 주세요');},3000);
  syncSend();
}
// 말이 서버에 적혔거나(ok) 가지 못했다. 가지 못한 말은 입력 칸이 비어 있으면 되돌려 놓는다
function onSaid(result){
  clearTimeout(sayNagTimer);syncSend();
  if(result.ok)return;
  const input=$('talk-text');
  if(!sayText(input.value))input.value=result.text;
  if(mode==='walk'&&!togetherOff)notice('말을 보내지 못했습니다 · 다시 보내 주세요');
}
function clearSelection(){selected=null;removeAsked=null;view.select(null);}
function finish(){
  showSheet(false);clearSelection();tool=null;setMode('walk');message(walkHint);if(held){notice(held);held='';}
}
function pickTool(kind){
  tool=kind;rot=0;clearSelection();showSheet(false);setMode('place');
  message(label(kind)+'을 놓을 빈 칸을 누르세요');
}
function openCatalog(){
  if(!canEdit())return;
  // 걷다가 꾸미기를 열면 멈춘다. 앉아 있었으면 일어나므로 친구에게도 일어난 것으로 알린다
  // (2026-12-07 GPT 검토: 알리지 않아 친구 화면에는 계속 앉아 있었다)
  const entering=mode==='walk';
  if(entering){view.character.stop();setMode('place');syncPose();}
  // 여섯 개를 다 놓았으면 골라도 놓지 못한다. 목록 대신 내 가구를 고르게 한다(목록은 아래 '가구 ▴'로 연다)
  if(entering&&used()>=SLOTS.length){message('여섯 개를 다 놓았습니다. 내 가구를 누르면 옮기거나 치웁니다');return;}
  showSheet(true);
}
function remember(){
  if(!memory||!id||document.hidden||view.hasUnseenChanges)return;
  cancelAnimationFrame(rememberFrame);
  // 실제 장면이 그려질 기회를 준 뒤, 보이는 동안의 판만 기억한다.
  rememberFrame=requestAnimationFrame(()=>{
    rememberFrame=requestAnimationFrame(()=>{
      if(!document.hidden&&!view.hasUnseenChanges)memory.remember(id,state);
    });
  });
}
function setState(next,origin){
  const old=ownPiece(),prev=state;
  state=next;mark=memberMark(state,uid);
  if(origin==='remote'&&selected){
    const fresh=ownPiece();
    if(!fresh||!old||fresh.cell!==old.cell||fresh.rot!==old.rot||fresh.kind!==old.kind){
      clearSelection();mode='place';message('내 가구가 다른 화면에서 바뀌었습니다. 다시 골라 주세요');
    }
  }
  if(!mark){showSheet(false);clearSelection();mode='walk';message('이 쉼터의 참여 정보가 바뀌었습니다. 다시 접속해 주세요');together?.close();}
  view.sync(state,{preserveWalk:origin==='remote'&&mode==='walk'});
  // 가구에 밀려 선 자리가 바뀌었으면 친구에게 알리고, 회원이 바뀌었으면 보이는 친구를 다시 살핀다
  together?.settle();together?.refresh();
  if(view)syncPose(); // 앉은 자리에 가구가 놓여 비켰으면 일어난 것으로 알린다
  // 보는 동안이나 숨겼다 돌아와 받은 친구의 변화도 표시한다. 내 저장 결과에 섞여 온 친구 변화도 같다.
  // 표시하지 않은 채 아래 remember()로 본 판이 되면 그 변화는 끝내 표시되지 않는다.
  const changed=changedFriendPieces(prev,state,uid);
  if(changed.length)view.addHighlights(changed);
  view.buildMode(mode!=='walk');renderBar();remember();syncShares();
}
async function command(cmd){
  if(!canEdit())return false;
  const check=validate(state,uid,cmd);
  if(!check.ok){message(check.reason);return false;}
  if(!session){setState(apply(state,uid,cmd),'own');return true;}
  try {
    await session.command(cmd);
    return true;
  }catch(error){
    message(error?.code==='permission-denied'?'저장 권한을 확인할 수 없습니다. 연결과 내 표식을 확인해 주세요':
      error?.code==='unavailable'?'연결이 끊겼습니다. 다시 읽은 뒤 꾸며 주세요':
      (error?.message||'쉼터 변경을 확인하지 못했습니다'));
    return false;
  }
}
function cancelMove(){
  setMode('edit');message('옮기기를 그만두었습니다');
}
function choose(item){
  const p=state.items[item.mark]?.[item.slot];if(!p)return;
  if(item.mark!==mark){
    clearSelection();
    if(mode==='edit')setMode('place');
    message(MARK_LABELS[item.mark]+'의 '+label(p.kind)+' · 친구 가구는 바꿀 수 없습니다');
    return;
  }
  selected=item;removeAsked=null;view.select(selected);setMode('edit');
  // 다른 기기에서 만들어 놓은 것은 이 기기에 만든 수가 없다. 치우면 다시 놓지 못하므로 먼저 알린다
  const lost=lostIfRemoved(p.kind);
  message('내 '+label(p.kind)+(lost?' · 이 기기에서 만든 것이 아니라 치우면 다시 놓지 못합니다':' · 옮기거나 돌릴 수 있습니다'));
}
// 머리말만 고친다. 친구 소식이 올 때는 이것만 부른다(아래 버튼 줄을 새로 만들면 그 순간 누르던 버튼이 먹지 않는다)
function renderHead(){
  $('owned').textContent=mark?MARK_LABELS[mark]+' · 가구 '+used()+'/6':'참여 미확인';
  const company=together?.present.map(m=>MARK_LABELS[m])??[];
  // 함께 있는 친구가 있으면 "연결됨" 자리에 이름을 적는다(좁은 화면에서 한 줄에 들어가게)
  const withFriends=company.length?company.slice(0,-1).map(name=>name+', ').join('')+withWord(company[company.length-1])+' 함께':'';
  $('sub').textContent=service?(busy?'저장 확인 중':connected?'공동 쉼터 · '+(withFriends||(togetherOff?'친구 보기 꺼짐':'연결됨')):problem?'공동 쉼터 · 새로 고침 필요':'공동 쉼터 · 연결 확인 필요')
    :'체험(저장 안 됨) · '+(withFriends?'흉내 친구 '+withFriends:'실제 서버 미연결');
}
function renderBar(){
  renderHead();syncTalk();
  const bar=$('actions');bar.replaceChildren();
  const add=(id,text,fn,opts={})=>bar.append(button(id,text,fn,{...opts,disabled:!!opts.disabled||busy}));
  if(mode==='walk'){
    if(service){
      add('refresh-room','다시 읽기',async()=>{try{trades?.again();await session.refresh();message('쉼터를 다시 읽었습니다');}catch{message(problem||'서버를 읽지 못했습니다. 연결을 확인해 주세요');}});
      add('invite','친구 초대',invite);
    }
    if(trades)add('trade','나눔 좌판',()=>{view.character.stop();syncPose();together?.settle();trades.open();},{disabled:!connected});
    add('build','꾸미기',openCatalog,{primary:true,disabled:!canEdit()});
  }else if(mode==='place'){
    add('catalog',tool?label(tool)+' ▴':'가구 ▴',openCatalog,{disabled:!canEdit()});
    add('rotate','돌리기',()=>{rot=(rot+1)%4;message('놓을 방향을 돌렸습니다');},{disabled:!tool});
    add('done','완료',finish,{primary:true});
  }else if(mode==='edit'){
    add('catalog','가구 ▴',openCatalog,{disabled:!canEdit()});
    add('move','옮기기',()=>{setMode('move');message('옮길 빈 칸을 누르세요');},{disabled:!canEdit()});
    add('rotate','돌리기',async()=>{
      const p=ownPiece();if(!p)return;
      if(await command({type:'rotate',mark,slot:selected.slot,expect:p,piece:{...p,rot:(p.rot+1)%4}}))message('가구를 돌렸습니다');
    },{disabled:!canEdit()});
    add('remove','치우기',async()=>{
      const p=ownPiece();if(!p)return;
      // 고를 때의 알림은 돌리거나 옮기면 지워진다. 다시 놓지 못할 것은 치우기 직전에 한 번 더 묻는다(2026-12-07 GPT 검토)
      if(lostIfRemoved(p.kind)&&removeAsked!==selected.slot){
        removeAsked=selected.slot;message('이 기기에서 만든 것이 아니라 치우면 다시 놓지 못합니다 · 치우려면 한 번 더 누르세요');return;
      }
      if(await command({type:'remove',mark,slot:selected.slot,expect:p})){
        clearSelection();setMode('place');
        message('내 가구를 치웠습니다'+(crafted(p.kind)&&spare(p.kind)>0?' · 만든 '+eun(p.kind)+' 다시 놓을 수 있습니다':''));
      }
    },{disabled:!canEdit()});
    add('done','완료',finish,{primary:true});
  }else if(mode==='move'){
    add('cancel-move','그만두기',cancelMove);
  }
}
// 누른 채 끌면 손가락을 따라 걷는다. 가는 곳은 자주 바뀌므로 친구에게는 2.5초에 한 번만 알린다(서버 쓰기가 늘지 않게)
const lead=createLead(),LEAD_TELL=2.5;
let leadTold=0,leadAim=null,leadNew=false; // leadNew: 바뀐 갈 곳을 아직 알리지 않았다
function endLead(){if(lead.cancel()&&!view.character.sitting){view.character.stop();together?.settle();}}
function follow(dt){
  if(lead.id===null)return;
  if(mode!=='walk'||sheet||busy||document.querySelector('dialog[open]')){endLead();return;}
  leadTold+=dt;
  const to=lead.step(dt),p=to&&view.groundPoint(to.x,to.y);if(!p)return;
  const c=view.character;
  const act=leadStep(c.pos,p,{walking:c.walking,dest:to.first?null:leadAim});
  if(act==='stop'&&!c.sitting){c.stop();leadNew=true;}
  if(act==='go'){leadAim={x:p.x,z:p.z};leadNew=true;view.walkTo(p.x,p.z);if(c.routeBlocked)lead.blocked();}
  // 손가락이 가만히 있거나 이미 다 왔어도 마지막에 바뀐 곳은 알린다
  if(leadNew&&(to.first||leadTold>=LEAD_TELL)){leadTold=0;leadNew=false;const at=c.destination;if(at)together?.walk(at);else if(!c.sitting)together?.settle();syncPose();}
}
async function handleHit(hit){
  if(!hit||busy)return;
  const cell=hit.cell;
  if(mode==='walk'){
    if(hit.item){
      const p=state.items[hit.item.mark]?.[hit.item.slot];if(!p)return;
      if(crafting?.shares?.(p.kind)){
        // 밭에서 거둔 것으로 만든 것: 내 것은 친구에게 씨앗을 나눠 주고, 친구 것에서는 내가 나눠 받는다
        if(hit.item.mark===mark)message('내 '+label(p.kind)+' · 친구가 누르면 씨앗을 나눠 받습니다');
        else await takeShare(hit.item,p);
      }else message((hit.item.mark===mark?'내 ':MARK_LABELS[hit.item.mark]+'의 ')+label(p.kind));
    }else if(cell){
      const [x,z]=cell.split('_').map(Number);view.walkTo(x+0.5,z+0.5);message(walkHint);
      // 실제로 걸어갈 끝 자리만 친구에게 알린다(막힌 칸을 눌렀으면 가장 가까운 빈 칸). 걷지 않게 됐으면 멈춘 자리를 알린다
      const to=view.character.destination;
      if(to)together?.walk(to);else together?.settle();
      syncPose();
    }
    return;
  }
  if(!canEdit()){message('연결을 확인한 뒤 꾸며 주세요');return;}
  if(mode==='move'){
    const p=ownPiece();if(!p){finish();return;}
    if(hit.item||!validCell(cell)||state.cells[cell]){message('옮길 수 있는 빈 칸을 골라 주세요');return;}
    const [x,z]=cell.split('_').map(Number);
    if(Math.floor(view.character.pos.x)===x&&Math.floor(view.character.pos.z)===z){
      message('내가 서 있는 칸에는 놓을 수 없습니다');return;
    }
    if(await command({type:'move',mark,slot:selected.slot,expect:p,piece:{...p,cell}})){
      if(selected&&canEdit())setMode('edit');message('내 가구를 옮겼습니다');
    }
    return;
  }
  if(hit.item||state.cells[cell]){choose(hit.item||state.cells[cell]);return;}
  if(mode==='edit'){clearSelection();setMode('place');}
  if(!tool){ghostUntil=performance.now()+600;showSheet(true);return;}
  if(!validCell(cell)){message('입구는 비워 둡니다');return;}
  const slot=SLOTS.find(s=>!state.items[mark][s]);
  if(slot===undefined){message('한 사람은 가구를 6개까지 놓을 수 있습니다');return;}
  const [x,z]=cell.split('_').map(Number);
  if(Math.floor(view.character.pos.x)===x&&Math.floor(view.character.pos.z)===z){
    message('내가 서 있는 칸에는 놓을 수 없습니다');return;
  }
  // 만든 가구는 만든 수만큼만 놓는다(이 기기의 채집 기록으로 센다)
  if(crafted(tool)&&spare(tool)<=0){
    const name=eul(tool);tool=null;renderBar();
    message('만든 '+name+' 모두 놓았습니다 · 가구 목록에서 더 만들 수 있습니다');return;
  }
  const placedKind=tool;
  if(await command(place(mark,slot,tool,cell,rot))){
    if(crafted(placedKind)&&spare(placedKind)<=0){
      if(tool===placedKind)tool=null;
      renderBar();message(eul(placedKind)+' 놓았습니다 · 완료하거나 다른 가구를 고르세요');
    }else message(eul(placedKind)+' 놓았습니다 · 이어 놓거나 완료하세요');
  }
}
async function start(){
  try {
    const assets=await loadAssets(), friendChange=$('friend-change');
    view=createShelterView({canvas:$('shelter-canvas'),assets,initial:state,tags:$('friend-tags'),
      // 말풍선이 위쪽 알림 칸(과 말하기 입력 칸)에 가리지 않게 그 아래로 내린다
      sayTop:()=>{
        const top=$('stage').getBoundingClientRect().top;
        return Math.max(0,...['notice','talk'].map(id=>{const r=$(id).getBoundingClientRect();return r.height?r.bottom-top:0;}));
      },
      onUnseenChanges(pending){
      friendChange.hidden=!pending;
      if(!pending)remember();
    },onWalkEnd(){if(lead.on)leadNew=true;else together?.settle();},onFrame:follow,onDrawn:followTags});
    friendChange.addEventListener('click',()=>view.revealFriendChange());
    view.setHighlights(changedFriendPieces(previous,state,uid));
    renderChoices();
    // 빈 칸을 눌러 목록이 뜨면, 그 누름에 뒤따르는 click 이 방금 뜬 목록에 떨어진다(손가락 자리에 단추가 있으면 그 가구가 골라진다.
    // 가구가 아홉으로 늘어 목록이 화면 가운데까지 올라오면서 드러났다. 2026-12-16). 목록을 띄운 누름의 click 하나만 삼킨다
    document.addEventListener('click',e=>{
      if(performance.now()>=ghostUntil)return;
      ghostUntil=0;
      if(e.target instanceof Element&&e.target.closest('#sheet,#sheet-backdrop')){e.stopPropagation();e.preventDefault();}
    },true);
    $('sheet-close').addEventListener('click',()=>showSheet(false));
    $('sheet-backdrop').addEventListener('click',()=>showSheet(false));
    // 걷기: 누른 채 끌면 손가락을 따라 걷고(src/lead.js), 두 손가락으로 밀면 둘러본다. 꾸미기: 한 손가락으로 밀면 둘러본다
    const canvas=$('shelter-canvas');let down=null,pair=null;
    const fingers=new Map(),middle=()=>{const [a,b]=[...fingers.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};};
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0||sheet)return;
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(fingers.size===2){endLead();if(view.character.walking&&!view.character.sitting){view.character.stop();together?.settle();}down=null;pair=middle();canvas.setPointerCapture(e.pointerId);return;}
      if(!e.isPrimary||fingers.size>1)return;
      if(mode==='walk')lead.down(e.pointerId,e.clientX,e.clientY,{ms: e.timeStamp, solid:!!view.hit(e.clientX,e.clientY)?.item});
      down={id:e.pointerId,x:e.clientX,y:e.clientY,dragging:false};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      if(fingers.has(e.pointerId))fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pair){if(fingers.size>=2&&!sheet){const to=middle();view.pan(pair.x,pair.y,to.x,to.y);pair=to;}return;}
      lead.move(e.pointerId,e.clientX,e.clientY);
      if(mode==='walk')return;
      if(down?.id!==e.pointerId||sheet)return;
      if(!down.dragging){
        if(Math.hypot(e.clientX-down.x,e.clientY-down.y)<=12)return;
        down.dragging=true;
      }
      view.pan(down.x,down.y,e.clientX,e.clientY);
      down.x=e.clientX;down.y=e.clientY;
    });
    // 두 손가락 가운데 하나를 떼면 남은 손가락은 아무 일도 하지 않는다
    function clearPointer(e){fingers.delete(e.pointerId);if(fingers.size<2)pair=null;if(down?.id===e.pointerId)down=null;if(lead.id===e.pointerId)endLead();}
    canvas.addEventListener('pointercancel',clearPointer);
    canvas.addEventListener('lostpointercapture',clearPointer);
    canvas.addEventListener('pointerup',e=>{
      const old=down,ended=lead.up(e.pointerId,e.clientX,e.clientY,e.timeStamp);
      fingers.delete(e.pointerId);if(fingers.size<2)pair=null;
      if(old?.id!==e.pointerId)return;
      down=null;
      if(mode==='walk'){
        if(!ended||sheet)return;
        if(ended.kind==='stop'){view.character.stop();syncPose();together?.settle();return;}
        const hit=view.hit(ended.x,ended.y);
        handleHit(ended.kind==='walk'&&hit?{cell:hit.cell}:hit);return;
      }
      if(old.dragging||Math.hypot(e.clientX-old.x,e.clientY-old.y)>12||sheet)return;
      handleHit(view.hit(e.clientX,e.clientY));
    });
    if(service){
      session=createShelterSession({service,id,initial:state,onState:setState,onStatus:status=>{
        if(status.busy&&!busy){slowTimer=setTimeout(()=>message('서버의 저장 응답을 기다리고 있습니다. 같은 조작을 다시 보내지 않습니다.'),8000);}
        if(!status.busy){clearTimeout(slowTimer);slowTimer=0;}
        // 새 판에서 늘어난 가구가 놓여 이 화면이 읽지 못하면 새로 고치라고 한 번 알린다
        const told=!!status.problem&&status.problem!==problem;
        busy=status.busy;connected=status.connected;problem=status.problem||'';
        if(!connected&&!busy){showSheet(false);clearSelection();mode='walk';view.buildMode(false);}
        renderBar();
        if(told)message(problem);
      }});
      document.addEventListener('visibilitychange',()=>{
        session.setActive(!document.hidden);
        if(!document.hidden)remember();
      });
      window.addEventListener('pagehide',()=>session.close(),{once:true});
      // 페이지가 브라우저 뒤로가기 캐시에 들어갔다 돌아오면 연결을 새로 만든다.
      window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
      session.start();
    }
    // 거래: 쉼터에 들어오면 열린 거래를 듣고, 지난번에 끝을 보지 못한 거래를 이어 한다
    // 거래를 시작하지 못해도 쉼터 꾸미기는 그대로 된다
    if(trading)try{
      trades=createTrading({uid,room,trial:!service,mark:()=>mark,members:()=>state.members,...trading,notice:text=>{if(mode==='walk')notice(text);else held=text;},connected:()=>connected&&!!mark});
      trades.start();window.addEventListener('pagehide',()=>trades?.end(),{once:true});
    }catch(error){console.warn('나눔 좌판을 열지 못했습니다',error);trades=null;}
    // 함께 걷기를 시작하지 못해도 쉼터 꾸미기는 그대로 된다
    if(presence&&mark)try{
      startedAt=performance.now();
      together=createTogether({uid,mark,source:presence.source(id,mark),members:()=>state.members,
        position:()=>({x:view.character.pos.x,z:view.character.pos.z}),walking:()=>view.character.walking,
        destination:()=>view.character.destination,
        friendPosition:m=>view.friendPosition(m),
        onSay:onSaid,
        onStatus(status){
          const off=!status.available;
          if(off&&!togetherOff&&mode==='walk')message('친구 보기를 켜지 못했습니다 · 쉼터 꾸미기는 그대로 됩니다');
          togetherOff=off;renderHead();
        },
        onFriend(m,step){
          const name=MARK_LABELS[m];
          if(step.action==='appear'){
            view.showFriend(m,step.at);view.sitFriend(m,step.sit);
            // 들어올 때 이미 와 있던 친구는 머리말에만 적는다. 나중에 온 친구는 알린다
            if(performance.now()-startedAt>4000&&mode==='walk')notice(subject(name)+' 쉼터에 왔습니다');
          }else if(step.action==='update'){
            view.moveFriend(m,step);
            if(step.wave){view.waveFriend(m);if(mode==='walk')notice(subject(name)+' 손을 흔듭니다');}
            if(step.clap){view.clapFriend(m);if(mode==='walk')notice(subject(name)+' 박수를 칩니다');}
            if(view.sitFriend(m,step.sit)&&step.sit&&mode==='walk')notice(subject(name)+' 앉았습니다');
            // 말은 머리 위 말풍선으로 보인다. 말한 친구가 화면 밖이면 알림 칸에 이름과 함께 잠깐 적는다
            if(step.say&&!view.sayFriend(m,step.say)&&mode==='walk')notice(name+': '+step.say);
          }else if(step.action==='leave'){
            view.hideFriend(m);
            if(mode==='walk')notice(subject(name)+' 자리를 비웠습니다');
          }
          renderHead();
        }});
      document.addEventListener('visibilitychange',()=>together.setVisible(!document.hidden));
      window.addEventListener('pagehide',()=>together.close(),{once:true});
      together.start();
    }catch(error){console.warn('함께 걷기를 시작하지 못했습니다',error);together=null;togetherOff=true;}
    $('talk-open').addEventListener('click',()=>openTalk(true));
    mountSocial();
    $('talk-close').addEventListener('click',()=>openTalk(false));
    $('talk').addEventListener('submit',sendTalk);
    $('lobby').hidden=true;$('owned').hidden=false;$('actions').hidden=false;
    renderBar();message(walkHint);$('loading').hidden=true;remember();
    // 나눠 받을 수 있는 친구 바구니가 있으면 표시하고 한 번 알린다. 다른 화면에서 돌아오면 다시 살핀다(날이 바뀌었거나 마을에서 받았을 수 있다)
    syncShares();
    if(view.shareMarks.length)notice('친구의 바구니를 누르면 씨앗을 나눠 받습니다');
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncShares();});
    const debug={get state(){return state;},get mode(){return mode;},get sheet(){return sheet;},get busy(){return busy;},view,
      get together(){return together;},get tool(){return tool;},crafting,trades};
    if(!service)window.__shelterPreview=debug;
    else window.__shelter=debug;
    window.__ready=true;
    return debug;
  }catch(error){$('loading').hidden=false;$('loading').textContent='쉼터를 불러오지 못했습니다. 새로고침하거나 마을로 돌아가 주세요.';console.error(error);throw error;}
}
return await start();
}

