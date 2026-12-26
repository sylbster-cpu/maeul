// 별도 주소에서 쉼터를 시작한다. 링크를 열었다는 이유만으로 회원 자리를 차지하지 않는다.
import { mountShelter } from './shelter-play.js';
import { startPreview } from './shelter-preview.js';
import { createCrafting } from './shelter-craft.js';
import { getShelterConnection } from './shelter-online.js';
import { createShelterMemory, shelterRoomId, shelterLink } from './shelter-memory.js';
import { memberMark } from './shelter-state.js';
import { withOnlineTimeout } from './online-data.js';
import { mountCanvas } from './page-canvas.js';
import { useHand } from './hand.js';
import { useWindows } from './windows.js';
import { createTradeBag } from './trade-bag.js';
import { createTradeFlow, createTradeSaver, TRADES_KEY } from './trade-book.js';
const $=id=>document.getElementById(id);
useWindows(); // 뒤로 가기는 열린 창을 먼저 닫는다
useHand();
mountCanvas({top:()=>[document.querySelector('#app > header'),$('notice')],roots:()=>[$('actions'),$('stage'),$('trade-panel')].filter(Boolean),skip:'#shelter-canvas, #friend-tags, #notice',tags:()=>$('friend-tags')});
const controls=['google-sign-in','switch-account','create-room','resume-room','resume-local-room','join-room','retry-room'];
let connection,service,memory,accountShelter,busy=false,pending=null;
let watchedAccount,watching=false,signingIn=false;
// 숲길 끝의 쉼터 집으로 걸어 들어왔는가(main.js toShelter('forest')). 지난 쉼터가 하나로 정해지면 고르는 화면 없이 그리로 간다.
// 초대 주소(#room=)로 바꾸지 않고 '지난 쉼터로'와 같은 재입장(resume)만 쓴다. 새로 만들기와 참여는 사람이 누를 때만 한다
let fromForest=false;
const status=text=>{$('lobby-status').textContent=text;};
const accountKey=({uid,google})=>[uid,google].join(':');
function buttons(...ids){ for(const id of controls){$(id).hidden=!ids.includes(id);$(id).disabled=busy;} }
function errorText(error){
  if(error?.code==='permission-denied')return '쉼터를 열 권한이 없습니다. 서버 보안 규칙이 아직 적용되지 않았거나 주소가 맞지 않을 수 있습니다.';
  if(error?.code==='unavailable'||error?.code==='auth/network-request-failed')return '인터넷 연결을 확인하고 다시 시도해 주세요.';
  if(error?.code==='auth/unauthorized-domain'||error?.code==='auth/operation-not-allowed')return '이 주소에서 구글 로그인을 사용하려면 서버 설정이 필요합니다.';
  if(error?.code==='auth/popup-blocked'||error?.code==='auth/operation-not-supported-in-this-environment'||error?.code==='auth/web-storage-unsupported')return '로그인 창을 열 수 없습니다. 카카오톡에서 열었다면 메뉴에서 다른 브라우저로 열어 주세요.';
  if(error?.code==='auth/popup-closed-by-user'||error?.code==='auth/cancelled-popup-request')return '로그인이 취소되었습니다. 다시 시도할 수 있습니다.';
  if(error?.code?.startsWith('auth/'))return '구글 로그인을 마치지 못했습니다. 다시 시도해 주세요.';
  return error?.message||'쉼터 연결을 확인하지 못했습니다.';
}
function browserStorage(){try{return window.localStorage;}catch{return null;}}
function invite(id){
  const url=$('invite-url');url.value=shelterLink(id);
  $('invite-status').textContent='';$('invite-layer').hidden=false;url.focus();url.select();
}
$('copy-invite').addEventListener('click',async()=>{
  const url=$('invite-url');
  try{await navigator.clipboard.writeText(url.value);$('invite-status').textContent='주소를 복사했습니다';}
  catch{url.focus();url.select();$('invite-status').textContent='선택된 주소를 길게 눌러 복사해 주세요';}
});
$('close-invite').addEventListener('click',()=>{$('invite-layer').hidden=true;$('invite')?.focus();});
window.addEventListener('hashchange',()=>location.reload());
function address(id){history.replaceState(null,'',location.pathname+location.search+'#room='+id);}
// 거래. 기록을 둘 곳이 없는 브라우저에서는 물건을 뺀 것이 남지 않으므로 열지 않는다
function trading(){
  const storage=browserStorage();if(!storage)return null;
  // 응답이 없으면 기다리기를 그만두고 잠금을 푼다. 늦게 도착한 쓰기는 장부가 다음에 확인한다(trade-service.js)
  const goods=createTradeBag({storage}),real=connection.trades(),exchange={...real},locks=navigator.locks;
  for(const name of ['get','look','post','cancel','take'])exchange[name]=(...args)=>withOnlineTimeout(real[name](...args),20000);
  const lock=work=>locks?.request?locks.request(TRADES_KEY,work):work();
  return {service:exchange,bag:goods,flow:createTradeFlow({saver:createTradeSaver(storage),ledger:goods,service:exchange,lock})};
}
async function enter(id,state){
  if(!memberMark(state,service.uid))throw new Error('쉼터에 먼저 참여해 주세요');
  const previous=memory.seen(id);
  address(id);
  const kept=memory.complete(id);
  $('loading').textContent='쉼터 풍경을 불러오는 중입니다';$('loading').hidden=false;
  const game=await mountShelter({uid:service.uid,initial:state,previous,service,id,memory,invite:()=>invite(id),presence:connection.presence(),
    crafting:createCrafting({storage:browserStorage()}),trading:trading()});
  // 새 규칙이 게시되기 전이나 연결이 끊겨도 기존 브라우저의 재방문은 쓸 수 있다.
  void accountShelter.remember(id).catch(()=>{});
  if(!kept)$('message').textContent='주소를 기억하지 못했습니다. 초대 주소를 따로 보관해 주세요.';
  return game;
}
async function run(action){
  if(busy)return;
  busy=true;for(const id of controls)$(id).disabled=true;
  // 쓰기를 임의로 타임아웃 처리하지 않는다. 늦게 성공하는 요청을 두 번 만들지 않게 한다.
  const slow=setTimeout(()=>status('서버 응답을 기다리고 있습니다.'),8000);
  try{await action();}
  catch(error){
    $('loading').hidden=true;$('lobby').hidden=false;status(errorText(error));
    if(pending){$('create-room').textContent='쉼터 만들기 이어서';buttons('create-room','switch-account','retry-room');}
    else buttons('retry-room');
  }finally{clearTimeout(slow);busy=false;for(const id of controls)$(id).disabled=false;}
}
async function readRoom(id,{resume=false}={}){
  status('쉼터를 확인하는 중입니다');
  const state=await withOnlineTimeout(service.get(id),20000);
  if(memberMark(state,service.uid))return enter(id,state);
  if(resume){
    status('선택한 쉼터에 이 계정의 자리가 없습니다. 다른 쉼터나 새 초대 주소를 확인해 주세요.');
    return;
  }
  const count=Object.keys(state.members).length;
  if(count>=4){status('이 쉼터에는 네 사람이 모두 참여하고 있습니다.');buttons('switch-account','retry-room');return;}
  status('현재 '+count+'명이 함께합니다. 참여하면 내 표식을 받습니다.');
  buttons('join-room','switch-account','retry-room');
  $('join-room').onclick=()=>run(async()=>{
    status('쉼터에 참여하는 중입니다');
    await enter(id,await service.join(id));
  });
}
async function connect(){
  $('loading').hidden=true;$('lobby').hidden=false;buttons();status('온라인 연결을 확인하는 중입니다');
  service=null;memory=null;pending=null;
  const requested=shelterRoomId(location.hash);
  connection=await getShelterConnection();
  const account=connection.account();
  watchedAccount=accountKey(account);
  if(!watching){
    watching=true;
    connection.watchAccount(()=>{
      // 다른 탭에서 계정이 바뀌면 이전 계정의 편집·구독을 계속하지 않는다.
      if(!signingIn&&accountKey(connection.account())!==watchedAccount)location.reload();
    });
  }
  if(!account.google){
    $('google-sign-in').textContent=account.uid?'구글 계정 연결':'구글로 로그인';
    status(account.uid
      ? '구글 계정을 연결하면 지금 쉼터 자리와 온라인 집을 이어 씁니다.'
      : '구글 계정으로 로그인해 주세요. 로그인하지 않고 만든 자리는 그 브라우저에서 먼저 구글 계정을 연결해야 합니다.');
    buttons('google-sign-in');
    return;
  }
  $('switch-account').textContent='다른 구글 계정으로 로그인';
  service=connection.service();memory=createShelterMemory(browserStorage(),service.uid);
  accountShelter=connection.accountShelter();
  pending=memory.pending();
  if(requested){
    if(pending===requested){
      $('create-room').textContent='쉼터 만들기 이어서';status('만들던 쉼터가 있습니다. 같은 주소로 이어서 만듭니다.');
      buttons('create-room','switch-account','retry-room');
    }else{pending=null;await readRoom(requested);}
    return;
  }
  // 계정 기록이 없음(null)과 읽지 못함을 나눈다. 읽지 못했으면 계정이 다른 쉼터를 기억하는지 모른다
  let syncedKnown=true;
  const synced=await withOnlineTimeout(accountShelter.recent(),4000).catch(()=>{syncedKnown=false;return null;});
  const local=memory.recent();
  const recent=synced||local;
  const distinct=!!(local&&synced&&local!==synced);
  $('create-room').textContent=pending?'쉼터 만들기 이어서':'새 쉼터 만들기';
  status(pending?'만들던 쉼터가 있습니다. 이어서 확인할 수 있습니다.':'새 쉼터를 만들거나 지난 쉼터로 돌아갈 수 있습니다.');
  $('resume-room').textContent=distinct?'계정의 지난 쉼터로':'지난 쉼터로';
  buttons('create-room',...(recent?['resume-room']:[]),...(distinct?['resume-local-room']:[]),'switch-account');
  const resume=id=>run(async()=>{pending=null;await readRoom(id,{resume:true});});
  $('resume-room').onclick=()=>resume(recent);
  $('resume-local-room').onclick=()=>resume(local);
  // 쉼터 집으로 들어왔으면 한 번만 바로 들어가 본다. 만들던 쉼터가 있거나, 계정과 이 브라우저의 기억이 다르거나,
  // 계정 기록을 읽지 못했으면 고르는 화면을 그대로 둔다(읽지 못한 채 들어가면 계정이 기억하던 다른 쉼터를 고를 기회가 없다. GPT 검토 PR #57).
  // 들어가지 못해도(자리가 없음, 서버 오류) 위의 버튼들은 남아 다시 고를 수 있다
  if(fromForest){
    fromForest=false;
    if(!syncedKnown&&local&&!pending)status('계정의 지난 쉼터를 확인하지 못해 바로 들어가지 않았습니다. 이 브라우저의 지난 쉼터를 고를 수 있습니다.');
    else if(recent&&!distinct&&!pending){
      try{await readRoom(recent,{resume:true});}
      catch(error){$('loading').hidden=true;$('lobby').hidden=false;status(errorText(error));}
    }
  }
}
function signIn(useAnotherAccount){
  return run(async()=>{
    signingIn=true;
    status('구글 로그인을 확인하는 중입니다');
    try{
      try{await connection.signIn({useAnotherAccount});}
      catch(error){
        if(error?.code==='auth/credential-already-in-use'||error?.code==='auth/email-already-in-use'){
          status('이 구글 계정은 다른 마을 계정에 연결되어 있습니다. 그 계정으로 전환하면 이 브라우저에서 쓰던 익명 자리와 온라인 집에는 더 이상 접근하지 못할 수 있습니다.');
          $('switch-account').textContent='이미 연결한 구글 계정으로 전환';
          buttons('google-sign-in','switch-account');
        }else status(errorText(error));
        return;
      }
      await connect();
    }finally{
      signingIn=false;
      if(accountKey(connection.account())!==watchedAccount)location.reload();
    }
  });
}
$('google-sign-in').addEventListener('click',()=>signIn(false));
$('switch-account').addEventListener('click',()=>signIn(true));
$('create-room').addEventListener('click',()=>run(async()=>{
  if(!service||!memory)throw new Error('온라인 연결을 먼저 확인해 주세요');
  pending=pending||service.newId();
  memory.reserve(pending);address(pending);
  status('새 쉼터를 만드는 중입니다');
  const created=await service.create(pending);
  pending=null;
  await enter(created.id,created.state);
}));
$('retry-room').addEventListener('click',()=>run(connect));
async function start(){
  const params=new URLSearchParams(location.search);
  if(params.get('preview')==='1'){
    await startPreview();return;
  }
  if(params.get('from')==='forest'){
    // 한 번 쓰고 주소에서 지운다. 새로 고치거나 '다시 확인'해도 저절로 다시 들어가지 않는다
    fromForest=true;params.delete('from');
    const rest=params.toString();
    history.replaceState(null,'',location.pathname+(rest?'?'+rest:'')+location.hash);
  }
  window.__ready=true;
  await run(connect);
}
start().catch(error=>{console.error(error);$('loading').textContent='쉼터를 열지 못했습니다';});
