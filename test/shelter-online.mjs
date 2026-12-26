// 모의 서버로 온라인 화면 흐름을 검증한다. 운영 Firebase를 호출하지 않는다.
import assert from 'node:assert/strict';
import { GATHER_VERSION } from '../src/gathering.js';
import { createFarmState, serializeFarm } from '../src/farming.js';
export default async function onlineShelter(page,{out,logs}){
  const ID='AbCdEf0123456789GhIj';
  const authMock=`
    const A='ownerAa123456789',B='guestBb987654321',C='otherCc555555555';
    const params=new URLSearchParams(location.search);
    const browser=params.has('friend')?'friend':params.has('isolated')?'isolated':params.has('clash')?'clash':'main';
    const key='test:shelter:auth:'+browser;
    const initial=localStorage.getItem(key);
    const calls=[];
    const listeners=new Set();
    function user(uid,google=false){
      return {uid,providerData:google?[{providerId:'google.com'}]:[],async getIdToken(force){calls.push(force?'refresh':'token');}};
    }
    const auth={currentUser:initial
      ?user(initial,true)
      :browser==='friend'?user(B):browser==='clash'?user(C):null};
    function google(uid){
      auth.currentUser=user(uid,true);
      localStorage.setItem(key,uid);
      listeners.forEach(callback=>callback(auth.currentUser));
      return {user:auth.currentUser};
    }
    let cancelNext=false;
    window.__mockAuth={calls,uid:()=>auth.currentUser?.uid,cancel(){cancelNext=true;}};
    const authSdk={
      GoogleAuthProvider:class {setCustomParameters(){}},
      async linkWithPopup(current){
        calls.push('link');
        if(browser==='clash')throw Object.assign(new Error('연결 충돌'),{code:'auth/credential-already-in-use'});
        return google(current.uid);
      },
      async signInWithPopup(){
        calls.push('sign-in');
        if(cancelNext){
          cancelNext=false;
          throw Object.assign(new Error('취소'),{code:'auth/popup-closed-by-user'});
        }
        return google(A);
      },
      onIdTokenChanged(_,callback){listeners.add(callback);callback(auth.currentUser);return()=>listeners.delete(callback);}
    };
    const accountApi={
      doc(_db,collection,uid){return 'test:shelter:account:'+collection+':'+uid;},
      async getDocFromServer(ref){
        if(localStorage.getItem('test:shelter:deny-recent-read'))throw new Error('최근 쉼터 읽기 실패');
        const value=JSON.parse(localStorage.getItem(ref));
        return {exists:()=>!!value,data:()=>value};
      },
      async runTransaction(_db,body){
        if(localStorage.getItem('test:shelter:deny-recent')){
          localStorage.setItem('test:shelter:recent-rejected','1');
          throw new Error('최근 쉼터 저장 실패');
        }
        return body({get:ref=>accountApi.getDocFromServer(ref),set:(ref,data)=>localStorage.setItem(ref,JSON.stringify(data))});
      },
      serverTimestamp(){return 1;}
    };
    export async function getOnlineConnection(){return {auth,authSdk,db:{},api:accountApi};}
  `;
  const serviceMock=`
    import {createShelter,apply,readShelter} from './shelter-state.js';
    const A='ownerAa123456789',B='guestBb987654321',ID='AbCdEf0123456789GhIj';
    const key='test:shelter:server';
    let receiver=null, status=null;
    const get=()=>{const value=localStorage.getItem(key);if(!value)throw new Error('쉼터를 찾을 수 없습니다');return JSON.parse(value);};
    const save=s=>{localStorage.setItem(key,JSON.stringify(s));receiver?.(s);return s;};
    window.__mockShelter={
      friendPlace(){const s=get();return save(apply(s,B,{type:'place',mark:'wind',slot:'1',piece:{kind:'plant',cell:'5_6',rot:0}}));},
      friendRemove(slot){const s=get(),p=s.items.wind[slot];return save(apply(s,B,{type:'remove',mark:'wind',slot,expect:p}));},
      friendMove(cell){const s=get(),p=s.items.wind['1'];return save(apply(s,B,{type:'move',mark:'wind',slot:'1',expect:p,piece:{...p,cell}}));},
      offline(){status?.(false);},online(){status?.(true);},
      // 새 판의 화면이 놓은, 이 화면이 모르는 가구가 든 문서가 온다. 실제 서비스처럼 읽다 난 오류를 상태로 넘긴다(shelter-service.js watch)
      newerDoc(){const s=get(),next={...s,revision:s.revision+1,items:{...s.items,wind:{...s.items.wind,'5':{kind:'honey_jar',cell:'9_9',rot:0}}},
        cells:{...s.cells,'9_9':{mark:'wind',slot:'5'}},change:{type:'place',mark:'wind',slot:'5',from:'',to:'9_9'}};
        try{readShelter(next);}catch(error){status?.(false,error);return error.code;}return 'read';},
      sameDoc(){receiver?.(get());status?.(true);}
    };
    export function createShelterService({uid}){return {
      uid,newId:()=>ID,async create(id){return {id,state:localStorage.getItem(key)?get():save(createShelter(A))};},
      async get(){return get();},async join(){const s=get();return Object.values(s.members).includes(uid)?s:save(apply(s,uid,{type:'join',mark:'wind'}));},
      async command(id,cmd){await new Promise(r=>setTimeout(r,30));return save(apply(get(),uid,cmd));},
      watch(id,cb,cs){receiver=cb;status=cs;cs(true);return()=>{receiver=null;status=null;};}
    };}
  `;
  // 함께 걷기(자리 문서)의 모의 서버. 쓴 것은 20ms 뒤 서버 시각과 함께 돌아온다
  const presenceMock=`
    const key='test:shelter:presence';
    const read=()=>JSON.parse(localStorage.getItem(key)||'{}');
    let receive=null,fail=null;
    const emit=()=>receive?.(Object.entries(read()).map(([mark,v])=>({mark,data:v.data,at:v.at})));
    const put=(mark,data,at=Date.now())=>{const all=read();all[mark]={data,at};localStorage.setItem(key,JSON.stringify(all));emit();};
    const base={version:1,uid:'guestBb987654321',session:'friendFRIEND',seq:0,here:true,from:{x:6.5,z:4.5},to:{x:6.5,z:4.5},wave:0};
    window.__mockPresence={writes:[],docs:read,
      friend(change,at){put('wind',{...base,...(read().wind?.data.session===base.session?read().wind.data:{}),...change},at);},
      fail(code){fail?.(Object.assign(new Error('거절'),{code}));}};
    export function createPresenceService({uid}){return {uid,source(id,mark){return {
      watch(onDocs,onError){receive=onDocs;fail=onError;emit();return()=>{receive=null;};},
      async write(doc){
        window.__mockPresence.writes.push(doc);
        if(localStorage.getItem('test:shelter:presence-deny'))throw Object.assign(new Error('거절'),{code:'permission-denied'});
        // 시험에서 쓰기를 붙잡아 두거나(gate) 한 번 실패시킨다(breakNext)
        if(window.__mockPresence.breakNext){window.__mockPresence.breakNext=false;throw new Error('쓰기 실패');}
        if(window.__mockPresence.gate)await window.__mockPresence.gate;
        await new Promise(r=>setTimeout(r,20));put(mark,doc);
      }
    };}};}
  `;
  // 거래(나눔 좌판)의 모의 서버. 응답이 끊기는 것(lost)과 규칙이 게시되지 않은 것(deny)을 흉내 낸다
  const tradeMock=`
    import {readTrade} from './trade.js';
    const key='test:shelter:trades',read=()=>JSON.parse(localStorage.getItem(key)||'{}');let tell=null,said=null,denied=null;
    const save=(id,doc)=>{const all=read();all[id]=doc;localStorage.setItem(key,JSON.stringify(all));tell?.();return readTrade(id,doc);};
    export const TRADE_OPEN=3;
    const id=()=>'Mock'+String(Date.now()).padStart(15,'0')+'A',base={version:1,to:'',state:'open',by:'',byMark:'',claim:''};
    const answer=v=>{if(window.__mockTrades.lost){throw Object.assign(new Error('응답 없음'),{code:'unavailable'});}return v;};
    window.__mockTrades={lost:false,docs:read,friendPosts(give,want){const i=id();save(i,{...base,uid:'guestBb987654321',mark:'wind',give,want});return i;},friendTakes(i){save(i,{...read()[i],state:'taken',by:'guestBb987654321',byMark:'wind',claim:'C'.repeat(20)});},refuse(){denied=Object.assign(new Error('거절'),{code:'permission-denied'});tell=null;said?.(false,denied);}};
    export function createTradeService({uid}){
      const get=async(_,i)=>answer(read()[i]?readTrade(i,read()[i]):null),offer=(o,state)=>({...base,uid,mark:o.mark,give:o.give,want:o.want,to:o.to||'',state});
      return {uid,newId:id,newClaim:id,get,look:get,
        async post(_,i,o){return answer(save(i,offer(o,'open')));},
        async cancel(_,i,o){const d=read()[i];return answer(!d?save(i,offer(o,'cancelled')):d.state==='open'?save(i,{...d,state:'cancelled'}):readTrade(i,d));},
        async take(_,i,mark,claim){const d=read()[i];return answer(d.state==='open'?save(i,{...d,state:'taken',by:uid,byMark:mark,claim}):readTrade(i,d));},
        watch(_,onTrades,onStatus){said=onStatus;if(denied){queueMicrotask(()=>onStatus(false,denied));return()=>{said=null;};}tell=()=>onTrades(Object.entries(read()).map(([i,d])=>readTrade(i,d)).filter(t=>t.state==='open'));tell();onStatus(true);return()=>{tell=null;said=null;};}};
    }
  `;
  async function mockServices(context){
    await context.route('**/src/trade-service.js',route=>route.fulfill({body:tradeMock,contentType:'text/javascript'}));
    await context.route('**/src/shelter-presence-service.js',route=>route.fulfill({body:presenceMock,contentType:'text/javascript'}));
    await context.route('**/src/online.js',async route=>{
      if(new URL(route.request().frame().url()).pathname.endsWith('/shelter.html')){
        await route.fulfill({body:authMock,contentType:'text/javascript'});
      }else await route.continue();
    });
    await context.route('**/src/shelter-service.js',route=>route.fulfill({body:serviceMock,contentType:'text/javascript'}));
  }
  await mockServices(page.context());
  const origin=new URL(page.url()).origin;
  const go=async path=>{await page.goto(origin+path);await page.waitForFunction(()=>window.__ready===true);};
  const waitGame=()=>page.waitForFunction(()=>window.__shelter&&!window.__shelter.busy);
  const say=(text,value,info='')=>{logs.push((value?'통과  ':'실패  ')+text+(info?' '+info:''));assert.ok(value,text);};
  await go('/');
  await page.evaluate(()=>window.__game.saveNow());
  await page.tap('#menu-toggle');
  await Promise.all([page.waitForURL('**/shelter.html'),page.tap('#shelter-action')]);
  await page.waitForFunction(()=>window.__ready===true);
  const originalHouse=await page.evaluate(()=>localStorage.getItem('house-lab-web:save'));
  say('마을 메뉴에서 내 집을 저장하고 쉼터 진입',!!originalHouse);
  await page.locator('#google-sign-in').waitFor({state:'visible'});
  say('구글 로그인 전 쉼터 개설 버튼 감춤',!(await page.locator('#create-room').isVisible()));
  await page.evaluate(()=>window.__mockAuth.cancel());
  await page.tap('#google-sign-in');
  await page.waitForFunction(()=>document.getElementById('lobby-status').textContent.includes('취소'));
  say('로그인 취소 뒤 제자리에서 다시 로그인 가능',await page.locator('#google-sign-in').isEnabled());
  await page.tap('#google-sign-in');
  await page.locator('#create-room').waitFor({state:'visible'});
  await page.tap('#create-room');await waitGame();
  say('새 쉼터 개설 및 주소 유지',page.url().endsWith('#room='+ID));
  await page.tap('#invite');
  say('친구에게 정식 초대 주소 표시',await page.inputValue('#invite-url')==='https://sylbster-cpu.github.io/maeul/shelter.html#room='+ID);
  await page.tap('#close-invite');
  await page.tap('#build');await page.tap('#kind-stool');
  async function place(cell){
    const p=await page.evaluate(c=>window.__shelter.view.projectCell(c),cell);await page.touchscreen.tap(p.x,p.y);
    await waitGame();
  }
  await place('0_0');await page.waitForFunction(()=>!!window.__shelter.state.items.tree['0']);
  await page.tap('#done');
  // 주운 것으로 만들기(2026-12-06 사용자 결정 "재료를 써서 만듦"). 이 기기의 채집 기록을 쓰고, 쉼터 서버에는 가구 종류만 간다
  const gatherBefore=await page.evaluate(()=>localStorage.getItem('maeul:gathering'));
  await page.evaluate(()=>localStorage.setItem('maeul:gathering',JSON.stringify({format:'gather-log',version:3,
    log:{pinecone:{best:5,first:'2026-12-01',count:5}},day:null,picked:[]})));
  await page.tap('#build');
  const craftList=await page.evaluate(()=>[...document.querySelectorAll('#choices button')].map(b=>[b.id,b.textContent,b.scrollWidth<=b.clientWidth+1,b.getBoundingClientRect().height>=44]));
  say('가구 목록에 만드는 가구 아홉이 드는 것과 함께 보이고 글자가 잘리지 않는다',craftList.length===13&&
    craftList.some(b=>b[0]==='kind-crucian_stew'&&b[1]==='붕어찜만들기 · 순무 2개, 붕어 1마리')&&
    craftList.some(b=>b[0]==='kind-medaka_bowl'&&b[1]==='송사리 어항만들기 · 송사리 3마리')&&
    craftList.some(b=>b[0]==='kind-mackerel_stew'&&b[1]==='고등어 조림만들기 · 순무 2개, 고등어 1마리')&&
    craftList.some(b=>b[0]==='kind-berry_basket'&&b[1]==='딸기 바구니만들기 · 딸기 2개')&&craftList.every(b=>b[2]&&b[3])&&
    craftList.some(b=>b[0]==='kind-campfire'&&b[1]==='모닥불만들기 · 솔방울 4개')&&
    craftList.some(b=>b[0]==='kind-mushroom_lamp'&&b[1]==='버섯 등불만들기 · 작은 버섯 3개'),JSON.stringify(craftList));
  await page.tap('#kind-mushroom_lamp');
  say('주운 것이 모자라면 무엇이 모자란지 알리고 만들기 버튼을 내지 않는다',await page.evaluate(()=>
    document.getElementById('craft-text').textContent==='작은 버섯이 3개 필요합니다 (쓸 수 있는 것 0개) · 숲에서 주울 수 있습니다'&&
    !document.getElementById('craft-make')&&document.getElementById('choices').hidden));
  await page.tap('#craft-back');
  // 집 저장이 있는데 읽지 못하면 놓아 둔 것을 셀 수 없으므로 만들지 않는다(2026-12-07 GPT 검토). 집 저장은 그대로 둔다
  const SAVE_KEY='house-lab-web:save';
  const houseWas=await page.evaluate(key=>{const was=localStorage.getItem(key);localStorage.setItem(key,'broken');return was;},SAVE_KEY);
  await page.tap('#kind-campfire');
  say('집 저장을 읽지 못하면 까닭을 알리고 만들기 버튼을 내지 않는다. 집 저장은 고치지 않는다',await page.evaluate(key=>
    document.getElementById('craft-text').textContent==='집 저장을 읽지 못해 만들 수 없습니다 · 집에 놓아 둔 것을 셀 수 없습니다'&&
    !document.getElementById('craft-make')&&localStorage.getItem(key)==='broken',SAVE_KEY));
  await page.evaluate(([key,was])=>{if(was===null)localStorage.removeItem(key);else localStorage.setItem(key,was);},[SAVE_KEY,houseWas]);
  await page.tap('#craft-back');
  await page.tap('#kind-campfire');
  say('만들기 전에 드는 것을 적고 한 번 더 묻는다',await page.evaluate(()=>
    document.getElementById('craft-text').textContent==='솔방울 4개를 써서 모닥불을 만듭니다'&&!!document.getElementById('craft-make')&&
    JSON.parse(localStorage.getItem('maeul:gathering')).version===3));
  await page.screenshot({path:out+'-craft-confirm.png'});
  // 저장이 끝날 때까지(줍기와 같은 웹 잠금을 기다린다) 버튼을 막아 두 번 만들지 않는다
  const pressed=await page.evaluate(()=>{const make=document.getElementById('craft-make');make.click();make.click();
    return make.disabled&&document.getElementById('craft-back').disabled;});
  await page.waitForFunction(()=>window.__shelter.tool==='campfire');
  say('만들기를 누르면 저장이 끝날 때까지 버튼이 막힌다',pressed);
  const crafted=await page.evaluate(()=>({record:JSON.parse(localStorage.getItem('maeul:gathering')),tool:window.__shelter.tool,sheet:window.__shelter.sheet,
    message:document.getElementById('message').textContent}));
  say('만들면 이 기기의 채집 기록에 쓴 수와 만든 수가 적히고 놓을 차례가 된다',crafted.record.version===GATHER_VERSION&&
    crafted.record.spent.pinecone===4&&crafted.record.made.campfire===1&&crafted.record.log.pinecone.count===5&&
    crafted.tool==='campfire'&&!crafted.sheet&&crafted.message==='모닥불을 만들었습니다 · 놓을 빈 칸을 누르세요',JSON.stringify(crafted));
  await place('6_6');await page.waitForFunction(()=>window.__shelter.state.items.tree['1']?.kind==='campfire');
  const fire=await page.evaluate(()=>({server:localStorage.getItem('test:shelter:server'),tool:window.__shelter.tool,drawn:window.__shelter.view.craftedCount,
    message:document.getElementById('message').textContent}));
  say('만든 모닥불을 놓으면 쉼터 서버에는 가구 종류만 가고 채집 기록의 수는 가지 않는다',JSON.parse(fire.server).items.tree['1'].kind==='campfire'&&
    !/spent|made|pinecone/.test(fire.server)&&fire.drawn===1,fire.server);
  say('만든 것을 다 놓으면 고른 가구가 풀린다',fire.tool===null&&fire.message==='모닥불을 놓았습니다 · 완료하거나 다른 가구를 고르세요',JSON.stringify(fire));
  await place('6_5');
  say('가구를 고르지 않고 빈 칸을 누르면 목록이 뜨고, 모닥불은 다시 만들어야 한다',await page.evaluate(()=>window.__shelter.sheet&&
    document.getElementById('kind-campfire').textContent==='모닥불만들기 · 솔방울 4개'&&Object.keys(window.__shelter.state.items.tree).length===2),
    await page.evaluate(()=>JSON.stringify({sheet:window.__shelter.sheet,text:document.getElementById('kind-campfire')?.textContent,items:window.__shelter.state.items.tree,message:document.getElementById('message').textContent})));
  await page.tap('#kind-campfire');
  say('남은 솔방울 하나로는 더 만들지 못한다',await page.evaluate(()=>
    document.getElementById('craft-text').textContent==='솔방울이 4개 필요합니다 (쓸 수 있는 것 1개) · 숲에서 주울 수 있습니다'&&!document.getElementById('craft-make')));
  await page.tap('#craft-back');await page.tap('#sheet-close');
  {const p=await page.evaluate(()=>window.__shelter.view.projectItem('tree','1'));await page.touchscreen.tap(p.x,p.y);}
  await page.waitForFunction(()=>window.__shelter.mode==='edit');
  say('내 모닥불을 고르면 옮기거나 돌릴 수 있다',await page.evaluate(()=>document.getElementById('message').textContent==='내 모닥불 · 옮기거나 돌릴 수 있습니다'));
  await page.tap('#remove');await page.waitForFunction(()=>!window.__shelter.state.items.tree['1']);
  say('치운 모닥불은 다시 놓을 수 있다고 알리고 목록에 만든 것으로 남는다',await page.evaluate(()=>
    document.getElementById('message').textContent==='내 가구를 치웠습니다 · 만든 모닥불은 다시 놓을 수 있습니다'&&window.__shelter.view.craftedCount===0));
  await page.tap('#catalog');
  say('치운 뒤 목록의 모닥불은 만든 것 1개다',await page.evaluate(()=>document.getElementById('kind-campfire').textContent==='모닥불만든 것 1개'));
  // 다른 기기에서 만들어 놓은 것처럼, 다시 놓은 뒤 이 기기의 만든 수를 비운다. 고를 때 알리고, 돌려서 알림이 지워진 뒤에도
  // 치우기 직전에 한 번 더 묻는다(2026-12-07 GPT 검토)
  await page.tap('#kind-campfire');
  await place('6_6');await page.waitForFunction(()=>Object.values(window.__shelter.state.items.tree).some(p=>p.kind==='campfire'));
  const fireSlot=await page.evaluate(()=>Object.entries(window.__shelter.state.items.tree).find(([,p])=>p.kind==='campfire')[0]);
  await page.evaluate(()=>{const data=JSON.parse(localStorage.getItem('maeul:gathering'));
    localStorage.setItem('maeul:gathering',JSON.stringify({...data,spent:{},made:{}}));});
  {const p=await page.evaluate(slot=>window.__shelter.view.projectItem('tree',slot),fireSlot);await page.touchscreen.tap(p.x,p.y);}
  await page.waitForFunction(()=>window.__shelter.mode==='edit');
  say('이 기기에서 만들지 않은 내 모닥불을 고르면 치우면 다시 놓지 못한다고 알린다',await page.evaluate(()=>
    document.getElementById('message').textContent==='내 모닥불 · 이 기기에서 만든 것이 아니라 치우면 다시 놓지 못합니다'));
  await page.tap('#rotate');await page.waitForFunction(()=>document.getElementById('message').textContent==='가구를 돌렸습니다');
  await page.tap('#remove');
  say('알림이 지워진 뒤에도 치우기를 누르면 바로 치우지 않고 한 번 더 묻는다',await page.evaluate(slot=>!!window.__shelter.state.items.tree[slot]&&
    document.getElementById('message').textContent==='이 기기에서 만든 것이 아니라 치우면 다시 놓지 못합니다 · 치우려면 한 번 더 누르세요',fireSlot));
  await page.tap('#remove');await page.waitForFunction(slot=>!window.__shelter.state.items.tree[slot],fireSlot);
  say('한 번 더 누르면 치우고, 다시 놓을 수 있다고 하지 않는다',await page.evaluate(()=>document.getElementById('message').textContent==='내 가구를 치웠습니다'));
  await page.tap('#catalog');
  await page.tap('#sheet-close');await page.tap('#done');
  await page.evaluate(text=>{if(text===null)localStorage.removeItem('maeul:gathering');else localStorage.setItem('maeul:gathering',text);},gatherBefore);
  // 나눔 좌판(15단계의 셋째 묶음): 내 농사 기록에서 빼고, 응답을 잃으면 결과를 모른 채 두었다가 다시 이어지거나 다시 들어왔을 때 한 번만 넣는다
  {
    const FARM='maeul:farming',before=await page.evaluate(k=>localStorage.getItem(k),FARM),left=()=>page.evaluate(()=>{const h=window.__shelter.trades.bag.have();return [h.turnip||0,h.strawberry||0];}),book=()=>page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('maeul:trades')||'{"lines":{}}').lines).length);
    const tapOn=async sel=>{await page.waitForTimeout(400);await page.tap(sel);},noted=text=>page.waitForFunction(t=>document.querySelector('#trade-note')?.textContent.includes(t),text);
    await page.evaluate(([k,text])=>localStorage.setItem(k,text),[FARM,serializeFarm({...createFarmState(),crops:{turnip:{count:6,first:'2026-12-24'}}})]);
    await page.evaluate(()=>window.__mockTrades.friendPosts({id:'strawberry',n:2},{id:'turnip',n:2}));
    await tapOn('#trade');await tapOn('[data-trade]');await page.evaluate(()=>{window.__mockTrades.lost=true;});await tapOn('[data-act=buy]');await noted('아직 확인하지 못했습니다');
    say('거래의 응답을 잃으면 준 것만 빠진 채 결과를 기다린다',JSON.stringify([await left(),await book()])==='[[4,0],1]',JSON.stringify([await left(),await book()]));
    await page.reload();await page.waitForFunction(()=>window.__ready===true);await waitGame();await page.waitForFunction(()=>window.__shelter.trades?.bag.have().strawberry===2);
    say('다시 들어오면 받은 것을 한 번만 넣고 장부를 비운다',JSON.stringify([await left(),await book()])==='[[4,2],0]',JSON.stringify([await left(),await book()]));
    // 올리다 응답을 잃음: 서버에는 올라갔다. 거두지 못했으므로 돌려놓지 않고 기다렸다가, 그사이 친구가 받았으면 바꾼 것을 넣는다
    await page.evaluate(()=>{window.__mockTrades.lost=true;});await page.evaluate(id=>window.__shelter.trades.flow.post(id,'tree',{id:'turnip',n:1},{id:'strawberry',n:1}),ID);
    say('내놓다 응답을 잃으면 돌려놓지 않고 기다린다',JSON.stringify([await left(),await book()])==='[[3,2],1]',JSON.stringify([await left(),await book()]));
    const lost=await page.evaluate(()=>{const [id,d]=Object.entries(window.__mockTrades.docs()).at(-1);if(d.state==='open')window.__mockTrades.friendTakes(id);return d.state;});
    await page.reload();await page.waitForFunction(()=>window.__ready===true);await waitGame();await page.waitForFunction(()=>!Object.keys(window.__shelter.trades.flow.lines()).length);
    say('그사이의 결과대로 한 번만 정리한다',JSON.stringify(await left())===(lost==='open'?'[3,3]':'[4,2]'),JSON.stringify([lost,await left()]));
    await page.evaluate(()=>window.__mockTrades.refuse());await tapOn('#trade');await page.waitForTimeout(300);
    say('서버가 거절하면 까닭을 적고 쉼터는 그대로 쓴다',await page.evaluate(()=>document.querySelector('#trade-board').textContent==='좌판을 열지 못했습니다.'&&!document.querySelector('[data-trade]')));
    await tapOn('#trade-panel .life-close');say('쉼터 서버 문서에 거래가 섞이지 않는다',!(await page.evaluate(()=>localStorage.getItem('test:shelter:server'))).includes('strawberry'));
    await page.evaluate(([k,text])=>{if(text===null)localStorage.removeItem(k);else localStorage.setItem(k,text);localStorage.removeItem('maeul:trades');localStorage.removeItem('test:shelter:trades');},[FARM,before]);
  }
  await go('/shelter.html?friend=1#room='+ID);
  await page.locator('#google-sign-in').waitFor({state:'visible'});
  say('초대 주소에서 로그인 전에 새 자리 버튼 감춤',!(await page.locator('#join-room').isVisible()));
  await page.tap('#google-sign-in');
  await page.locator('#join-room').waitFor({state:'visible'});
  say('기존 계정을 구글에 연결할 때 UID 유지 및 토큰 갱신',await page.evaluate(()=>window.__mockAuth.uid()==='guestBb987654321'&&window.__mockAuth.calls.join()==='link,refresh'));
  say('초대 주소만 열어서는 회원이 늘지 않는다',await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('test:shelter:server')).members).length===1));
  await page.tap('#join-room');await waitGame();
  say('친구 참여 시 별도 표식과 기존 배치 유지',await page.evaluate(()=>window.__shelter.state.members.wind==='guestBb987654321'&&!!window.__shelter.state.items.tree['0']));
  await page.tap('#build');await page.tap('#kind-lamp');await place('5_5');
  await page.waitForFunction(()=>!!window.__shelter.state.items.wind['0']);
  // 나눔 바구니(2026-12-16): 친구가 만들어 둔 순무 바구니를 쉼터에 놓는다. 이 시험의 두 브라우저는 저장소를 함께 쓰므로 농사 기록도 같다
  const farmBefore=await page.evaluate(()=>localStorage.getItem('maeul:farming'));
  await page.evaluate(()=>localStorage.setItem('maeul:farming',JSON.stringify({format:'farm-log',version:3,seeds:{},plots:[null,null,null,null,null,null],
    crops:{turnip:{count:3,first:'2026-12-16'}},day:null,picked:[],made:{turnip_basket:1},shareDay:null,shares:[]})));
  await page.tap('#catalog');await page.tap('#kind-turnip_basket');await place('7_5');
  await page.waitForFunction(()=>window.__shelter.state.items.wind['1']?.kind==='turnip_basket');await page.tap('#done');
  {const p=await page.evaluate(()=>window.__shelter.view.projectItem('wind','1'));await page.touchscreen.tap(p.x,p.y);}
  await page.waitForFunction(()=>document.getElementById('message').textContent.startsWith('내 순무 바구니'));
  say('내가 놓은 바구니에는 씨앗 표시가 뜨지 않고, 누르면 친구가 나눠 받는다고 알린다',await page.evaluate(()=>
    window.__shelter.view.shareMarks.length===0&&document.getElementById('message').textContent==='내 순무 바구니 · 친구가 누르면 씨앗을 나눠 받습니다'&&
    !JSON.parse(localStorage.getItem('maeul:farming')).seeds.turnip));
  // 이 시험에서만 별도 브라우저 저장소를 쓴다. 친구가 놓은 뒤의 쉼터 문서만 복사한다.
  // 운영 Firebase의 동시 동기화가 아니라 기기별 농사 기록과 재접속을 검증한다.
  const source=await page.evaluate(()=>({
    room:localStorage.getItem('test:shelter:server'),
    farm:localStorage.getItem('maeul:farming')
  }));
  const receiver=await page.context().browser().newContext({
    viewport:page.viewportSize(),isMobile:true,hasTouch:true
  });
  try {
    await mockServices(receiver);
    await receiver.route(/^https?:\/\//,route=>{
      if(new URL(route.request().url()).origin===origin)return route.fallback();
      return route.abort();
    });
    const other=await receiver.newPage();
    await other.goto(origin+'/shelter.html?preview=1');
    await other.evaluate(room=>{
      localStorage.setItem('test:shelter:server',room);
      localStorage.setItem('test:shelter:auth:main','ownerAa123456789');
    },source.room);
    await other.goto(origin+'/shelter.html#room='+ID);
    await other.waitForFunction(()=>window.__shelter?.view.shareMarks.join()==='wind-1');
    const readFarm=()=>other.evaluate(()=>JSON.parse(localStorage.getItem('maeul:farming')));
    say('받는 브라우저에 친구의 제작 기록이 복사되지 않는다',!(await readFarm())?.made?.turnip_basket);
    const tapBasket=async()=>{
      const p=await other.evaluate(()=>window.__shelter.view.projectItem('wind','1'));
      await other.touchscreen.tap(p.x,p.y);
    };
    await tapBasket();
    await other.waitForFunction(()=>window.__shelter.view.shareMarks.length===0);
    const received=await readFarm();
    say('받은 씨앗 한 개와 나눔 표시만 내 기록에 남는다',
      received?.seeds.turnip===1&&received.shares.join()===ID+':wind:1'&&
      !received.made.turnip_basket&&!received.crops.turnip);
    await other.reload();
    await other.waitForFunction(()=>window.__shelter&&!window.__shelter.busy);
    await tapBasket();
    await other.waitForFunction(()=>document.getElementById('message').textContent.includes('오늘은 여기서'));
    say('쉼터 재접속 후 같은 바구니를 눌러도 씨앗이 늘지 않는다',
      (await readFarm()).seeds.turnip===1&&await other.evaluate(()=>window.__shelter.view.shareMarks.length===0));
    await other.tap('a.back');
    await other.waitForFunction(()=>window.__game?.farm);
    await other.evaluate(async()=>{
      const {PLOTS}=await import('./src/farming.js');
      const {x,z}=PLOTS[1].stand;
      const game=window.__game;
      game.character.setPlace('yard',x,z,0);
      game.view.snapFocus(x,z);
      game.farm.action('life:plot:1');
    });
    await other.tap('.farm-actions [data-crop="turnip"]');
    await other.waitForFunction(()=>window.__game.farm.store.state.plots[1]?.crop==='turnip');
    const planted=await readFarm();
    await other.reload();
    await other.waitForFunction(()=>window.__game?.farm);
    const restored=await other.evaluate(()=>window.__game.farm.store.state);
    say('나눠 받은 씨앗을 심고 다시 열면 심은 시각과 수령 표시가 보존된다',
      !restored.seeds.turnip&&restored.plots[1]?.crop==='turnip'&&restored.plots[1].at===planted.plots[1].at&&
      restored.shares.join()===ID+':wind:1');
    say('받기와 심기로 친구 농사 기록이나 양쪽 쉼터 문서가 바뀌지 않는다',
      await page.evaluate(({room,farm})=>localStorage.getItem('maeul:farming')===farm&&
        localStorage.getItem('test:shelter:server')===room,source)&&
      await other.evaluate(room=>localStorage.getItem('test:shelter:server')===room,source.room));
  } finally {
    await receiver.close();
  }
  await page.waitForTimeout(250);
  await go('/shelter.html#room='+ID);await waitGame();
  say('개설자 재접속 시 친구 가구 유지',await page.evaluate(()=>!!window.__shelter.state.items.wind['0']));
  say('지난 방문 이후 변화 표시',await page.evaluate(()=>window.__shelter.view.highlighted>0));
  // 친구(바람)가 놓은 바구니에서 씨앗을 나눠 받는다. 쉼터 서버에는 아무것도 쓰지 않고 이 브라우저의 농사 기록에만 적는다
  await page.waitForFunction(()=>window.__shelter.view.shareMarks.join()==='wind-1');
  const shareBefore=await page.evaluate(()=>({server:localStorage.getItem('test:shelter:server'),message:document.getElementById('message').textContent,
    tag:document.querySelector('.share-tag')?.textContent,gather:localStorage.getItem('maeul:gathering'),house:localStorage.getItem('house-lab-web:save')}));
  say('친구가 놓은 바구니 위에 씨앗 표시가 뜬다',shareBefore.tag==='씨앗',JSON.stringify({tag:shareBefore.tag,message:shareBefore.message}));
  {const p=await page.evaluate(()=>window.__shelter.view.projectItem('wind','1'));await page.touchscreen.tap(p.x,p.y);}
  await page.waitForFunction(()=>window.__shelter.view.shareMarks.length===0);
  const shared=await page.evaluate(()=>({farm:JSON.parse(localStorage.getItem('maeul:farming')),server:localStorage.getItem('test:shelter:server'),
    message:document.getElementById('message').textContent,mode:window.__shelter.mode,busy:window.__shelter.busy,
    gather:localStorage.getItem('maeul:gathering'),house:localStorage.getItem('house-lab-web:save')}));
  say('친구 바구니를 누르면 씨앗을 나눠 받아 농사 기록에 적는다',shared.message==='바람의 순무 바구니에서 순무 씨앗을 나눠 받았습니다 · 초원의 밭에 심을 수 있습니다'&&
    shared.farm.seeds.turnip===1&&shared.farm.shares.length===1&&shared.farm.shares[0]===ID+':wind:1'&&shared.farm.made.turnip_basket===1&&shared.farm.crops.turnip.count===3&&
    shared.mode==='walk',JSON.stringify(shared.farm)+' '+shared.message);
  say('나눠 받아도 쉼터 서버 문서와 집·채집 기록은 바뀌지 않는다',shared.server===shareBefore.server&&shared.gather===shareBefore.gather&&shared.house===shareBefore.house&&!shared.busy);
  {const p=await page.evaluate(()=>window.__shelter.view.projectItem('wind','1'));await page.touchscreen.tap(p.x,p.y);}
  await page.waitForFunction(()=>document.getElementById('message').textContent.includes('내일'));
  say('같은 바구니에서는 그날 다시 받지 못한다',await page.evaluate(()=>document.getElementById('message').textContent==='바람의 순무 바구니 · 오늘은 여기서 씨앗을 받았습니다 · 내일 다시 받을 수 있습니다'&&
    JSON.parse(localStorage.getItem('maeul:farming')).seeds.turnip===1));
  // 친구의 등불처럼 씨앗을 나눠 주지 않는 가구는 전처럼 이름만 알린다
  {const p=await page.evaluate(()=>window.__shelter.view.projectItem('wind','0'));await page.touchscreen.tap(p.x,p.y);}
  await page.waitForFunction(()=>{const text=document.getElementById('message').textContent;return text.startsWith('바람의 ')&&!text.includes('바구니')&&!text.includes('씨앗');});
  await page.evaluate(text=>{if(text===null)localStorage.removeItem('maeul:farming');else localStorage.setItem('maeul:farming',text);},farmBefore);
  // 뒤의 시험이 친구의 둘째 칸을 쓰므로 친구가 바구니를 치운 것으로 한다
  await page.evaluate(()=>window.__mockShelter.friendRemove('1'));
  await page.waitForFunction(()=>!window.__shelter.state.items.wind['1']&&!window.__shelter.busy);
  // 함께 걷기와 손인사(8단계). 자리 문서는 가구 문서와 따로 오간다
  await page.waitForFunction(()=>window.__mockPresence.docs().tree?.data.session===window.__shelter.together.session);
  say('입장하면 내 자리를 서버에 알린다',await page.evaluate(()=>{
    const w=window.__mockPresence.writes;return w.length>=1&&w[0].uid==='ownerAa123456789'&&w[0].here&&w[0].seq===0;}));
  await page.evaluate(()=>window.__mockPresence.friend({seq:100,here:true,from:{x:6.5,z:4.5},to:{x:6.5,z:4.5}}));
  await page.waitForFunction(()=>window.__shelter.view.friends.length===1);
  say('친구의 자리 문서를 받으면 친구 캐릭터와 표식 이름이 보인다',await page.evaluate(()=>{
    const f=window.__shelter.view.friends[0],tag=document.querySelector('.friend-tag[data-mark=wind]');
    return f.mark==='wind'&&f.x===6.5&&f.z===4.5&&f.tag&&tag.textContent==='바람'&&!tag.hidden&&
      document.getElementById('sub').textContent.endsWith('바람과 함께');}));
  const setOff=await page.evaluate(()=>{
    window.__mockPresence.friend({seq:101,from:{x:6.5,z:4.5},to:{x:10.5,z:8.5}});
    return window.__shelter.view.friends[0].walking;});
  await page.waitForFunction(()=>{const f=window.__shelter.view.friends[0];return !f.walking&&Math.abs(f.x-10.5)<0.15&&Math.abs(f.z-8.5)<0.15;},null,{timeout:20000});
  say('친구가 알린 목적지까지 내 화면에서 걸어간다',setOff);
  say('멀리 걸어 도착한 친구는 생존 신호가 와도 출발 자리로 되돌아가지 않는다',await page.evaluate(()=>{
    window.__mockPresence.friend({seq:102});
    const f=window.__shelter.view.friends[0];return !f.walking&&Math.abs(f.x-10.5)<0.15&&Math.abs(f.z-8.5)<0.15;}));
  say('걷기 화면의 아래 줄 버튼 넷과 무대의 몸짓 줄이 들어가고 글자가 잘리지 않는다',await page.evaluate(()=>{
    const list=[...document.querySelectorAll('#actions button')],social=[...document.querySelectorAll('#social button')].filter(b=>!b.hidden);
    const stage=document.getElementById('stage').getBoundingClientRect(),row=document.getElementById('social').getBoundingClientRect();
    return list.map(b=>b.id).join()==='build,refresh-room,invite,trade'&&social.map(b=>b.id).join()==='talk-open,wave,clap,sit'&&
      row.right<=stage.right&&row.bottom<=stage.bottom&&
      [...list,...social].every(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().height>=44);}));
  // 친구가 내 곁으로 와서 인사한다. 화면 밖의 친구로는 손인사가 보이는지 알 수 없다(2026-12-04 GPT 의견: 전에는 그림에 친구가 없었다)
  await page.evaluate(()=>window.__mockPresence.friend({seq:103,from:{x:10.5,z:8.5},to:{x:5.5,z:2.5}}));
  await page.waitForFunction(()=>{const f=window.__shelter.view.friends[0];return !f.walking&&Math.abs(f.x-5.5)<0.15&&Math.abs(f.z-2.5)<0.15;},null,{timeout:20000});
  await page.evaluate(()=>window.__mockPresence.friend({seq:104,wave:1}));
  await page.waitForFunction(()=>window.__shelter.view.friends[0].wave>0.99||matchMedia('(prefers-reduced-motion: reduce)').matches&&window.__shelter.view.friends[0].wave>0);
  const greeted=await page.evaluate(()=>{
    const tag=document.querySelector('.friend-tag[data-mark=wind]').getBoundingClientRect(),stage=document.getElementById('stage').getBoundingClientRect();
    const feet=window.__shelter.view.projectCell('5_2');
    return {message:document.getElementById('message').textContent,
      inside:tag.left>=stage.left&&tag.right<=stage.right&&tag.top>=stage.top&&feet.y<=stage.bottom&&feet.x>=stage.left&&feet.x<=stage.right};});
  await page.screenshot({path:out+'-together.png'});
  say('친구의 손인사가 화면 안에서 보이고 알림이 뜬다',greeted.message==='바람이 손을 흔듭니다'&&greeted.inside,JSON.stringify(greeted));
  await page.waitForFunction(()=>document.getElementById('message').textContent==='누르거나 끌면 걷고, 두 손가락으로 둘러봅니다',null,{timeout:20000});
  say('손인사 알림은 잠깐 뒤 걷기 안내로 돌아간다',true);
  // 9단계 말풍선. 모의 친구는 말이 없던 판 1 문서로 보이다가 판 2 로 말한다
  await page.evaluate(()=>window.__mockPresence.friend({seq:105,version:2,say:'여기 앉아요',said:1}));
  await page.waitForFunction(()=>window.__shelter.view.friends[0].say==='여기 앉아요');
  say('판 1 로 보이던 친구가 판 2 로 말하면 말풍선이 뜬다(화면 안이라 알림 칸은 그대로)',await page.evaluate(()=>
    !document.getElementById('message').textContent.startsWith('바람:')&&window.__shelter.view.friends.length===1));
  await page.tap('#talk-open');
  await page.fill('#talk-text','좋아요');
  await page.tap('#talk-send');
  await page.waitForFunction(()=>{const w=window.__mockPresence.writes.at(-1);return w.say==='좋아요'&&w.said===1&&w.version===3;});
  say('말하기로 보낸 말이 내 말풍선에 뜨고 자리 문서에 실려 간다',await page.evaluate(()=>window.__shelter.view.ownSay==='좋아요'));
  await page.screenshot({path:out+'-say.png'});
  // 쓰기가 늦으면 앞의 말이 적힐 때까지 다음 말을 보내지 않고, 적어 둔 글은 그대로 둔다(2026-12-06 GPT 검토: 첫 말이 덮여 사라졌다)
  await page.waitForFunction(()=>!document.getElementById('talk-send').disabled);
  await page.evaluate(()=>{window.__mockPresence.gate=new Promise(r=>{window.__mockPresence.open=r;});});
  await page.fill('#talk-text','하나');
  await page.tap('#talk-send');
  await page.waitForTimeout(1300);
  await page.fill('#talk-text','둘');
  await page.press('#talk-text','Enter');
  const held=await page.evaluate(()=>{const b=document.getElementById('talk-send');
    return {disabled:b.disabled,label:b.textContent,input:document.getElementById('talk-text').value,said:window.__shelter.together.own.said,
      pending:window.__shelter.together.sayPending,fit:b.scrollWidth<=b.clientWidth+1};});
  say('앞의 말이 서버에 적히기 전에는 보내기가 "보내는 중"으로 막히고 적은 글이 남는다',held.disabled&&held.label==='보내는 중'&&held.input==='둘'&&held.said===2&&held.pending&&held.fit,JSON.stringify(held));
  await page.evaluate(()=>{window.__mockPresence.open();window.__mockPresence.gate=null;});
  await page.waitForFunction(()=>{const b=document.getElementById('talk-send');return !b.disabled&&b.textContent==='보내기';});
  await page.tap('#talk-send');
  await page.waitForFunction(()=>{const w=window.__mockPresence.writes.at(-1);return w.say==='둘'&&w.said===3;});
  say('앞의 말이 적힌 뒤에 다음 말이 가서 두 말이 모두 서버에 적힌다',await page.evaluate(()=>{
    const said=window.__mockPresence.writes.filter(w=>w.say).map(w=>w.say+w.said);return said.includes('하나2')&&said.includes('둘3');}));
  // 쓰기가 실패한 말은 알리고 입력 칸에 되돌려 놓는다
  await page.waitForFunction(()=>!document.getElementById('talk-send').disabled);
  await page.evaluate(()=>{window.__mockPresence.breakNext=true;});
  await page.fill('#talk-text','셋');
  await page.tap('#talk-send');
  await page.waitForFunction(()=>document.getElementById('message').textContent.startsWith('말을 보내지 못했습니다'));
  say('가지 못한 말은 알리고 입력 칸에 되돌려 놓는다',await page.evaluate(()=>document.getElementById('talk-text').value==='셋'&&
    !window.__shelter.together.sayPending&&window.__shelter.together.own.say===''));
  await page.fill('#talk-text','');
  await page.tap('#talk-close');
  // 화면 밖으로 걸어간 친구가 말하면 말풍선 대신 알림 칸에 이름과 함께 뜬다
  await page.evaluate(()=>window.__mockPresence.friend({seq:106,from:{x:5.5,z:2.5},to:{x:11.5,z:11.5}}));
  await page.waitForFunction(()=>{const f=window.__shelter.view.friends[0];return !f.walking&&Math.abs(f.x-11.5)<0.15&&Math.abs(f.z-11.5)<0.15;},null,{timeout:30000});
  await page.evaluate(()=>window.__mockPresence.friend({seq:107,say:'여기는 멀어요',said:2}));
  await page.waitForFunction(()=>document.getElementById('message').textContent==='바람: 여기는 멀어요');
  say('화면 밖 친구의 말은 알림 칸에 이름과 함께 뜬다',await page.evaluate(()=>window.__shelter.view.friends[0].say===null));
  await place('7_2');
  await page.waitForFunction(()=>{const w=window.__mockPresence.writes.at(-1);return w.to.x===7.5&&w.to.z===2.5&&w.seq>0;});
  say('빈 칸을 눌러 걸으면 출발 자리와 목적지를 알린다',await page.evaluate(()=>{
    const w=window.__mockPresence.writes.at(-1);return w.from.x===3.5&&w.from.z===0.5;}));
  await page.waitForFunction(()=>!window.__shelter.view.character.walking,null,{timeout:20000});
  const sent=await page.evaluate(()=>window.__mockPresence.writes.length);
  // 손을 든 것은 화면마다 지켜본다. 알리는 글은 1초 간격 제한으로 늦게 갈 수 있고, 그때는 손을 이미 내렸을 수 있다
  await page.evaluate(()=>{
    window.__waved=0;
    const watch=()=>{window.__waved=Math.max(window.__waved,window.__shelter.view.character.waveAmount);if(window.__waved<=0)requestAnimationFrame(watch);};
    requestAnimationFrame(watch);});
  await page.tap('#wave');
  await page.waitForFunction(n=>window.__mockPresence.writes.length>n&&window.__mockPresence.writes.at(-1).wave===1,sent);
  await page.waitForFunction(()=>window.__waved>0);
  say('손인사 버튼을 누르면 내 캐릭터가 손을 들고 친구에게 알린다',true);
  // 몸짓(2026-12-06). 내 박수와 앉기가 판 3 문서로 간다
  await page.tap('#clap');
  await page.waitForFunction(()=>{const w=window.__mockPresence.writes.at(-1);return w.clap===1&&w.version===3&&w.sit===false;});
  // 박수 모습은 다음 화면부터 그려진다. 바로 읽지 않고 기다린다(CI 에서 알림 글이 뜬 직후에 읽어 0 이 나왔다, 2026-12-07)
  const shows=fn=>page.waitForFunction(fn,null,{timeout:10000}).then(()=>true,()=>false);
  say('박수를 누르면 박수 횟수가 실려 간다',await shows(()=>window.__shelter.view.character.clapAmount>0||window.__shelter.view.character.claps>0));
  await page.tap('#sit');
  await page.waitForFunction(()=>{const w=window.__mockPresence.writes.at(-1),p=window.__shelter.view.character.pos;
    return w.sit===true&&Math.abs(w.to.x-p.x)<0.02&&Math.abs(w.to.z-p.z)<0.02&&w.from.x===w.to.x&&w.from.z===w.to.z;});
  say('앉기를 누르면 앉은 자리와 함께 실려 간다',await page.evaluate(()=>window.__shelter.view.character.sitting&&document.getElementById('sit').textContent==='일어서기'));
  await page.tap('#sit');
  await page.waitForFunction(()=>window.__mockPresence.writes.at(-1).sit===false);
  say('일어서기를 누르면 일어난 것으로 실려 간다',await page.evaluate(()=>!window.__shelter.view.character.sitting));
  // 말과 몸짓이 없던 판의 문서로 보이던 친구가 판 3 으로 박수 치고 앉는다
  await page.evaluate(()=>window.__mockPresence.friend({seq:108,version:3,clap:1,sit:false}));
  await page.waitForFunction(()=>document.getElementById('message').textContent==='바람이 박수를 칩니다');
  say('친구가 박수를 치면 알린다',await shows(()=>{const f=window.__shelter.view.friends[0];return f.clap>0||f.claps>0;}));
  await page.evaluate(()=>window.__mockPresence.friend({seq:109,sit:true}));
  await page.waitForFunction(()=>{const f=window.__shelter.view.friends[0];return f.sit&&f.sitAmount===1;},null,{timeout:20000});
  say('친구가 앉으면 앉은 모습으로 보이고 알린다',await page.evaluate(()=>document.getElementById('message').textContent==='바람이 앉았습니다'));
  await page.evaluate(()=>window.__mockPresence.friend({seq:110,sit:false,from:{x:11.5,z:11.5},to:{x:10.5,z:10.5}}));
  await page.waitForFunction(()=>!window.__shelter.view.friends[0].sit);
  say('앉아 있던 친구가 걷기 시작하면 일어난다',true);
  await page.evaluate(()=>window.__mockPresence.friend({seq:111,here:false}));
  await page.waitForFunction(()=>window.__shelter.view.friends.length===0);
  say('친구가 자리를 비우면 캐릭터가 사라지고 알린다',await page.evaluate(()=>
    document.getElementById('message').textContent==='바람이 자리를 비웠습니다'&&document.querySelector('.friend-tag[data-mark=wind]').hidden&&
    !document.getElementById('sub').textContent.includes('함께')));
  await page.evaluate(()=>window.__mockPresence.friend({seq:112,here:true},Date.now()-61000));
  await page.waitForTimeout(200);
  say('60초 넘게 묵은 자리 문서로는 친구를 보이지 않는다',await page.evaluate(()=>window.__shelter.view.friends.length===0));
  // 운영 규칙이 아직 없어 자리 쓰기가 거절돼도 쉼터는 그대로 쓸 수 있다
  // 같은 주소로는 새로 열리지 않으므로 다시 읽는다
  const reload=async()=>{await page.reload();await page.waitForFunction(()=>window.__ready===true);await waitGame();};
  await page.evaluate(()=>localStorage.setItem('test:shelter:presence-deny','1'));
  await reload();
  await page.waitForFunction(()=>window.__shelter.together.available===false);
  const denied=await page.evaluate(()=>{
    document.getElementById('wave').click();
    return {writes:window.__mockPresence.writes.length,build:!document.getElementById('build').disabled,
      friends:window.__shelter.view.friends.length,wave:window.__shelter.view.character.waveAmount};});
  await page.waitForFunction(()=>window.__shelter.view.character.waveAmount>0);
  say('자리 쓰기가 거절되면 함께 걷기만 꺼지고 걷기·꾸미기·손인사는 된다',denied.writes===1&&denied.build&&denied.friends===0,JSON.stringify(denied));
  say('함께 걷기가 꺼지면 머리말과 손인사 알림에 그렇게 적는다',await page.evaluate(()=>
    document.getElementById('sub').textContent==='공동 쉼터 · 친구 보기 꺼짐'&&
    document.getElementById('message').textContent.startsWith('손인사는 내 화면에만 보입니다')));
  say('함께 걷기가 꺼져도 박수와 앉기는 내 화면에서 되고 그렇다고 알린다',await page.evaluate(()=>{
    document.getElementById('clap').click();
    const clap=document.getElementById('message').textContent.startsWith('박수는 내 화면에만 보입니다');
    document.getElementById('sit').click();
    const sit=document.getElementById('message').textContent.startsWith('앉은 모습은 내 화면에만 보입니다')&&window.__shelter.view.character.sitting;
    document.getElementById('sit').click();
    return clap&&sit&&!window.__shelter.view.character.sitting&&window.__mockPresence.writes.length===1;}));
  await page.evaluate(()=>localStorage.removeItem('test:shelter:presence-deny'));
  await reload();
  await page.evaluate(()=>window.__mockShelter.offline());
  say('연결이 끊기면 꾸미기 차단',await page.locator('#build').isDisabled());
  await page.evaluate(()=>window.__mockShelter.online());
  say('다시 연결되면 꾸미기 가능',!(await page.locator('#build').isDisabled()));
  // 새 판에서 늘어난 가구가 놓인 문서를 옛 화면이 받으면 새로 고치라고 알린다(2026-12-19 GPT 지적의 뒤처리)
  const newerCode=await page.evaluate(()=>window.__mockShelter.newerDoc());
  const newerSeen=await page.evaluate(()=>({sub:document.getElementById('sub').textContent,message:document.getElementById('message').textContent,
    build:document.getElementById('build').disabled,pieces:Object.keys(window.__shelter.state.items.wind)}));
  say('모르는 새 가구가 든 문서를 받으면 새로 고치라고 알리고 꾸미기를 막는다',newerCode==='shelter-newer'&&newerSeen.sub==='공동 쉼터 · 새로 고침 필요'&&
    newerSeen.message==='이 화면이 모르는 새 가구가 쉼터에 있습니다. 화면을 새로 고쳐 주세요'&&newerSeen.build&&!newerSeen.pieces.includes('5'),{newerCode,...newerSeen});
  await page.evaluate(()=>window.__mockShelter.sameDoc());
  say('읽을 수 있는 문서가 다시 오면 안내가 걷히고 꾸미기 가능',await page.evaluate(()=>document.getElementById('sub').textContent.startsWith('공동 쉼터 · ')&&
    !document.getElementById('sub').textContent.includes('새로 고침')&&!document.getElementById('build').disabled));
  const received=await page.evaluate(()=>{
    window.__shelter.view.walkTo(7.5,0.5);
    window.__mockShelter.friendPlace();
    return {piece:!!window.__shelter.state.items.wind['1'],walking:window.__shelter.view.character.walking,
      keys:window.__shelter.view.highlightedKeys};
  });
  say('서버의 친구 배치 반영',received.piece);
  say('친구 배치가 바뀌어도 걷던 목적지로 다시 길 찾음',received.walking);
  say('보는 중 받은 친구 배치도 표시',received.keys.includes('wind-1'));
  // 앞의 표시가 사라진 뒤, 탭을 숨긴 사이 친구가 옮긴 것을 돌아와 받는다.
  await page.waitForFunction(()=>window.__shelter.view.highlighted===0,null,{timeout:20000});
  const hidden=await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    document.dispatchEvent(new Event('visibilitychange'));
    window.__mockShelter.friendMove('6_6');
    const before=window.__shelter.state.items.wind['1'].cell;
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return {before,after:window.__shelter.state.items.wind['1'].cell,keys:window.__shelter.view.highlightedKeys};
  });
  say('숨긴 동안 받은 친구 변경은 돌아온 뒤 반영',hidden.before==='5_6'&&hidden.after==='6_6');
  say('숨겼다 돌아와 받은 친구 변경도 표시',hidden.keys.includes('wind-1'));
  const seenKey='maeul:shelter:ownerAa123456789:seen:'+ID;
  const waitSeen=(cell)=>page.waitForFunction(({key,cell})=>JSON.parse(localStorage.getItem(key))?.items.wind['1']?.cell===cell,{key:seenKey,cell});
  await waitSeen('6_6');
  await page.evaluate(()=>window.__mockShelter.friendMove('11_11'));
  await page.locator('#friend-change').waitFor({state:'visible'});
  await go('/shelter.html#room='+ID);await waitGame();
  say('화면 밖의 친구 변경은 아직 본 것으로 저장하지 않는다',
    await page.locator('#friend-change').isVisible()&&
    await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).items.wind['1'].cell==='6_6',seenKey));
  await page.evaluate(()=>{
    const button=document.getElementById('friend-change'),view=window.__shelter.view;
    let before,start;
    button.addEventListener('click',()=>{
      before=view.projectCell('5_5');
      start={...view.character.pos};
    },{capture:true,once:true});
    button.addEventListener('click',()=>{
      window.__friendCameraStart={before,after:view.projectCell('5_5'),...start};
    },{once:true});
  });
  await page.tap('#friend-change');await waitSeen('11_11');
  say('친구 가구 보기로 먼 칸으로 이동해 고리를 표시하고 기억한다',
    !(await page.locator('#friend-change').isVisible())&&
    await page.evaluate(()=>window.__shelter.view.highlightedKeys.includes('wind-1')));
  const friendCamera=await page.evaluate(()=>{
    const {before,after,x,z}=window.__friendCameraStart,view=window.__shelter.view;
    const end=view.projectCell('5_5');
    return {jump:Math.hypot(after.x-before.x,after.y-before.y),
      travel:Math.hypot(end.x-before.x,end.y-before.y),stationary:view.character.pos.x===x&&view.character.pos.z===z};
  });
  say('캐릭터가 제자리에 있어도 화면이 튀지 않고 친구 가구를 찾아간다',
    friendCamera.jump<1&&friendCamera.travel>55&&friendCamera.stationary,JSON.stringify(friendCamera));
  await go('/shelter.html?clash=1#room='+ID);
  await page.locator('#google-sign-in').waitFor({state:'visible'});
  await page.tap('#google-sign-in');
  await page.locator('#switch-account').waitFor({state:'visible'});
  say('다른 계정과 연결 충돌 시 기존 계정을 자동 전환하지 않음',await page.evaluate(()=>window.__mockAuth.uid()==='otherCc555555555'&&window.__mockAuth.calls.join()==='link'));
  await page.tap('#switch-account');await waitGame();
  say('직접 전환하면 이미 참여한 계정의 자리를 열음',await page.evaluate(()=>window.__mockAuth.uid()==='ownerAa123456789'&&window.__mockAuth.calls.join()==='link,sign-in'&&Object.keys(window.__shelter.state.members).length===2));
  await go('/shelter.html?isolated=1#room='+ID);
  await page.locator('#google-sign-in').waitFor({state:'visible'});
  await page.tap('#google-sign-in');await waitGame();
  say('새 브라우저에서 같은 구글 계정으로 로그인하면 기존 자리 재입장',await page.evaluate(()=>window.__shelter.state.members.tree==='ownerAa123456789'&&Object.keys(window.__shelter.state.members).length===2));
  await page.tap('#build');await page.tap('#sheet-close');
  const piece=await page.evaluate(()=>window.__shelter.view.projectItem('tree','0'));
  await page.touchscreen.tap(piece.x,piece.y);
  await page.tap('#move');await place('0_1');
  say('같은 계정으로 재입장한 뒤 기존 가구 이동',await page.evaluate(()=>window.__shelter.state.items.tree['0'].cell==='0_1'));
  await page.waitForFunction(()=>localStorage.getItem('test:shelter:account:privateShelters:ownerAa123456789'));
  await page.evaluate(()=>localStorage.removeItem('maeul:shelter:ownerAa123456789:recent'));
  await go('/shelter.html?isolated=1');
  await page.locator('#resume-room').waitFor({state:'visible'});
  await page.tap('#resume-room');await waitGame();
  say('같은 구글 계정이면 초대 주소와 로컬 기억 없이 기존 표식으로 재입장',
    page.url().endsWith('#room='+ID)&&await page.evaluate(()=>window.__shelter.state.items.tree['0'].cell==='0_1'&&Object.keys(window.__shelter.state.members).length===2));

  const recentElsewhere='ZbCdEf0123456789GhIj';
  await page.evaluate(()=>localStorage.setItem('test:shelter:deny-recent','1'));
  await go('/shelter.html?isolated=1#room='+recentElsewhere);await waitGame();
  await page.waitForFunction(()=>localStorage.getItem('test:shelter:recent-rejected'));
  await go('/shelter.html?isolated=1');
  await page.locator('#resume-room').waitFor({state:'visible'});
  say('계정 기록 쓰기에 실패해 두 주소가 다르면 계정과 이 브라우저로 나누어 표시',
    await page.locator('#resume-room').textContent()==='계정의 지난 쉼터로'&&await page.locator('#resume-local-room').isVisible());
  await page.tap('#resume-local-room');await waitGame();
  say('계정 기록이 예전 주소여도 이 브라우저의 마지막 쉼터를 선택 가능',page.url().endsWith('#room='+recentElsewhere));
  await go('/shelter.html?isolated=1');
  await page.locator('#resume-room').waitFor({state:'visible'});
  await page.tap('#resume-room');await waitGame();
  say('두 기록이 달라도 계정의 마지막 쉼터를 선택 가능',page.url().endsWith('#room='+ID));

  // 숲길 끝의 쉼터 집으로 들어왔을 때(from=forest, 2026-12-01): 지난 쉼터가 하나로 정해질 때만 고르는 화면 없이 재입장한다.
  // 초대 주소로 바꾸거나 새로 만들거나 참여하지 않는다. 못 들어가면 입장 화면의 버튼이 남는다
  const recentKey='maeul:shelter:ownerAa123456789:recent',accountKey='test:shelter:account:privateShelters:ownerAa123456789';
  const fromForest=()=>go('/shelter.html?isolated=1&from=forest');
  const lobbyOnly=()=>page.evaluate(()=>!window.__shelter&&!location.hash&&!location.search.includes('from='));
  const memberCount=()=>page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('test:shelter:server')).members).length);
  await page.evaluate(()=>localStorage.removeItem('test:shelter:deny-recent'));
  await fromForest();await waitGame();
  say('쉼터 집으로 들어오면 계정과 브라우저가 같은 지난 쉼터로 바로 재입장하고 주소에서 표시를 지운다',
    page.url().endsWith('/shelter.html?isolated=1#room='+ID));
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem('test:shelter:account:privateShelters:ownerAa123456789')||'{}').roomId===id,ID);
  await page.evaluate(([key,id])=>localStorage.setItem(key,id),[recentKey,recentElsewhere]);
  await fromForest();
  await page.locator('#resume-local-room').waitFor({state:'visible'});
  await page.waitForTimeout(300);
  say('쉼터 집으로 들어와도 계정과 브라우저의 지난 쉼터가 다르면 고르는 화면을 둔다',
    await lobbyOnly()&&await page.locator('#resume-room').isVisible());
  // 계정 기록을 읽지 못하면 이 브라우저의 기록 하나뿐이어도 바로 들어가지 않는다. 계정 기록도 바뀌지 않는다(GPT 검토 PR #57)
  await page.evaluate(()=>localStorage.setItem('test:shelter:deny-recent-read','1'));
  await fromForest();
  await page.waitForFunction(()=>document.getElementById('lobby-status').textContent.includes('확인하지 못해'));
  await page.waitForTimeout(300);
  say('쉼터 집으로 들어왔는데 계정의 지난 쉼터를 읽지 못하면 바로 들어가지 않고 이 브라우저의 기록을 고르게 둔다',
    await lobbyOnly()&&await page.locator('#resume-room').isVisible()&&!(await page.locator('#resume-local-room').isVisible()));
  await page.evaluate(()=>localStorage.removeItem('test:shelter:deny-recent-read'));
  say('계정 기록을 읽지 못한 쉼터 집 입장은 계정의 지난 쉼터를 바꾸지 않는다',
    await page.evaluate(([key,id])=>JSON.parse(localStorage.getItem(key)).roomId===id,[accountKey,ID]));
  const server=await page.evaluate(()=>localStorage.getItem('test:shelter:server'));
  await page.evaluate(([key,id])=>{
    localStorage.setItem(key,id);
    const s=JSON.parse(localStorage.getItem('test:shelter:server'));delete s.members.tree;
    localStorage.setItem('test:shelter:server',JSON.stringify(s));
  },[recentKey,ID]);
  await fromForest();
  await page.waitForFunction(()=>document.getElementById('lobby-status').textContent.includes('자리가 없습니다'));
  say('쉼터 집으로 들어온 지난 쉼터에 내 자리가 없으면 참여하지 않고 입장 화면을 둔다',
    await lobbyOnly()&&await memberCount()===1&&await page.locator('#create-room').isVisible()&&await page.locator('#resume-room').isEnabled());
  await page.evaluate(()=>localStorage.removeItem('test:shelter:server'));
  await fromForest();
  await page.waitForFunction(()=>document.getElementById('lobby-status').textContent.includes('찾을 수 없습니다'));
  say('쉼터 집으로 들어왔는데 쉼터를 읽지 못하면 새로 만들지 않고 입장 화면의 버튼이 남는다',
    await lobbyOnly()&&!(await page.evaluate(()=>localStorage.getItem('test:shelter:server')))&&
    await page.locator('#create-room').isVisible()&&await page.locator('#resume-room').isVisible());
  await page.evaluate(s=>localStorage.setItem('test:shelter:server',s),server);
  await page.evaluate(([a,b])=>{localStorage.removeItem(a);localStorage.removeItem(b);},[recentKey,accountKey]);
  await fromForest();
  await page.locator('#create-room').waitFor({state:'visible'});
  await page.waitForTimeout(300);
  say('쉼터 집으로 들어왔는데 지난 쉼터 기록이 없으면 새로 만들지 않고 지금의 입장 화면을 보인다',
    await lobbyOnly()&&!(await page.locator('#resume-room').isVisible())&&await memberCount()===2);
  say('개인 집 저장 내용 유지',(await page.evaluate(()=>localStorage.getItem('house-lab-web:save')))===originalHouse);
  await page.screenshot({path:out+'-rejoin.png'});
}
