import { createShelter, apply } from './shelter-state.js';
import { createPresence, apply as act } from './shelter-presence.js';
import { mountShelter } from './shelter-play.js';
import { createCrafting } from './shelter-craft.js';
import { createTradeBag } from './trade-bag.js';
import { createTradeFlow, createTradeSaver } from './trade-book.js';
import { readTrade } from './trade.js';
import { createFarmState, serializeFarm, FARM_KEY } from './farming.js';

// 체험 화면의 흉내 친구(바람). 서버 없이 정해진 길을 돌고, 내가 손을 흔들거나 박수를 치면 따라 하고, 내가 앉으면 따라 앉는다.
// 실제 서버와 같은 통로 모양(shelter-together.js 의 source)이라 화면 쪽 코드는 같다
const ROUTE=[[7.5,3.5],[9.5,6.5],[6.5,8.5],[3.5,7.5],[4.5,3.5],[8.5,9.5]];
const ROAM_MS=7000; // 이만큼마다 다음 자리로 걷는다
const BEAT_MS=20000; // 실제 화면처럼 20초마다 생존 신호를 낸다
const REPLIES=['안녕하세요','반가워요','좋아요','여기 좋네요']; // 내가 말하면 차례로 대답한다
function previewPresence(friend){
  let cells=()=>({});
  return {
    attach(read){cells=read;},
    source(_id,mark){
      let receive=null,mine=null,theirs=createPresence(friend,'previewFRND1',{x:6.5,z:3.5}),leg=0,roam=0,beat=0,reply=0;
      const emit=()=>receive?.([...(mine?[{mark,data:mine,at:Date.now()}]:[]),{mark:'wind',data:theirs,at:Date.now()}]);
      const send=cmd=>{theirs=act(theirs,cmd);emit();};
      const walk=(x,z)=>send({type:'walk',from:theirs.to,to:{x,z}});
      function next(){
        // 가구가 놓인 칸은 건너뛴다
        for(let i=0;i<ROUTE.length;i++){
          const [x,z]=ROUTE[leg++%ROUTE.length];
          if(!cells()[Math.floor(x)+'_'+Math.floor(z)]){walk(x,z);return;}
        }
      }
      const friendControl={walk,settle:(x,z)=>send({type:'settle',at:{x,z}}),say:text=>send({type:'say',text}),beat:()=>send({type:'beat'}),wave:()=>send({type:'wave'}),clap:()=>send({type:'clap'}),sit:()=>send({type:'sit',at:theirs.to}),stand:()=>send({type:'stand'}),away:()=>send({type:'away'}),back:()=>send({type:'back',at:theirs.to}),
        stop(){clearInterval(roam);roam=0;},get at(){return theirs.to;}};
      return {
        watch(onDocs){
          receive=onDocs;roam=setInterval(()=>{if(theirs.here&&!theirs.sit)next();},ROAM_MS);
          beat=setInterval(()=>{if(theirs.here)send({type:'beat'});},BEAT_MS);
          window.__previewFriend=friendControl; // 자동 시험이 친구를 움직인다
          return()=>{clearInterval(roam);clearInterval(beat);receive=null;};
        },
        async write(doc){
          const waved=mine&&doc.wave>mine.wave,spoke=mine&&doc.said>mine.said,clapped=mine&&doc.clap>mine.clap;
          const sat=mine&&doc.sit&&!mine.sit,stood=mine&&!doc.sit&&mine.sit;
          mine=doc;emit();
          if(clapped&&theirs.here)setTimeout(()=>{if(theirs.here)send({type:'clap'});},900);
          if(sat&&theirs.here)setTimeout(()=>{if(theirs.here&&!theirs.sit&&mine.sit)send({type:'sit',at:theirs.to});},1000);
          if(stood&&theirs.here)setTimeout(()=>{if(theirs.here&&theirs.sit&&!mine.sit)send({type:'stand'});},1000);
          if(waved&&theirs.here)setTimeout(()=>{if(theirs.here)send({type:'wave'});},900);
          if(spoke&&theirs.here)setTimeout(()=>{if(theirs.here)send({type:'say',text:REPLIES[reply++%REPLIES.length]});},1300);
        },
      };
    },
  };
}
// 체험 화면의 흉내 거래. 서버도 내 기록도 쓰지 않는다(이 화면을 닫으면 사라지는 저장소). 바람이 딸기를 내놓았고, 내가 내놓은 것은 잠시 뒤 받아 간다
const TAKE_MS=4000;
function previewTrading(uid,friend){
  const kept=new Map(),storage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>{kept.set(k,v);},removeItem:k=>{kept.delete(k);}};
  storage.setItem(FARM_KEY,serializeFarm({...createFarmState(),crops:{turnip:{count:6,first:'2026-12-24'},sunflower:{count:2,first:'2026-12-24'}}}));
  const docs=new Map();let next=1,tell=null,takes=true;
  const newId=()=>'previewTrade'+String(next++).padStart(8,'0');
  const put=(id,doc)=>{docs.set(id,doc);queueMicrotask(()=>tell?.());return readTrade(id,doc);};
  const offer=(who,o,state)=>({version:1,uid:who,mark:o.mark,give:o.give,want:o.want,to:o.to||'',state,by:'',byMark:'',claim:''});
  const take=(id,who,mark,claim)=>{const d=docs.get(id);if(!d)throw new Error('거래를 찾을 수 없습니다');return d.state==='open'?put(id,{...d,state:'taken',by:who,byMark:mark,claim}):readTrade(id,d);};
  // lab: 자동 시험이 응답을 늦추고(late 밀리초) 잃게 한다(lose 번)
  const lab={late:0,lose:0,gets:0},slow=async work=>{const made=work();if(lab.late)await new Promise(done=>setTimeout(done,lab.late));if(lab.lose>0){lab.lose--;throw new Error('응답을 잃었습니다');}return made;};
  const get=(_room,id)=>{lab.gets++;return slow(()=>docs.has(id)?readTrade(id,docs.get(id)):null);};
  put(newId(),offer(friend,{mark:'wind',give:{id:'strawberry',n:2},want:{id:'turnip',n:3}},'open'));
  put(newId(),offer(friend,{mark:'wind',give:{id:'pinecone',n:1},want:null},'open'));
  const service={uid,newId,newClaim:newId,get,look:get,
    async post(_room,id,o){return slow(()=>{const made=put(id,offer(uid,o,'open'));if(takes)setTimeout(()=>take(id,friend,'wind',newId()),TAKE_MS);return made;});},
    async cancel(_room,id,o){return slow(()=>{const d=docs.get(id);return !d?put(id,offer(uid,o,'cancelled')):d.state==='open'?put(id,{...d,state:'cancelled'}):readTrade(id,d);});},
    async take(_room,id,mark,claim){return slow(()=>take(id,uid,mark,claim));},
    watch(_room,onTrades,onStatus){
      tell=()=>onTrades([...docs].map(([id,d])=>readTrade(id,d)).filter(t=>t.state==='open'));
      lab.fail=code=>{tell=null;onStatus(false,{code});};lab.watches=(lab.watches||0)+1;
      queueMicrotask(()=>{tell?.();onStatus(true);});return()=>{tell=null;};
    }};
  const bag=createTradeBag({storage});
  window.__previewTrades={docs,storage,lab,keep(){takes=false;},friendTakes:id=>take(id,friend,'wind',newId()),friendPosts:o=>put(newId(),offer(friend,{mark:'wind',...o},'open')).id}; // 자동 시험이 친구를 움직인다
  return {service,bag,flow:createTradeFlow({saver:createTradeSaver(storage),ledger:bag,service})};
}
export async function startPreview(){
  const uid='previewOwner01',friend='previewFriend01';
  const place=(slot,kind,cell)=>({type:'place',mark:'wind',slot,piece:{kind,cell,rot:0}});
  let state=apply(createShelter(uid),friend,{type:'join',mark:'wind'});
  state=apply(state,friend,place('0','stool','2_5'));
  state=apply(state,friend,place('1','lamp','5_5'));
  // 흉내 친구가 놓아 둔 순무 바구니. 걷기 화면에서 누르면 씨앗을 나눠 받는 것을 해 볼 수 있다(2026-12-16 나눔 바구니)
  state=apply(state,friend,place('3','turnip_basket','7_5'));
  const previous=state;
  state=apply(state,friend,place('2','plant','5_6'));
  const presence=previewPresence(friend);
  // 체험 화면에서는 내 채집 기록과 농사 기록을 쓰지 않는다. 체험용 재료로 만들어 본다(모닥불 하나와 버섯 등불 하나, 순무 바구니 하나와 해바라기 화병 하나를 만들 만큼)
  const crafting=createCrafting({trial:{pinecone:5,mushroom:3},trialCrops:{turnip:5,strawberry:1,sunflower:1},trialFish:{mackerel:1,medaka:3}});
  const game=await mountShelter({uid,initial:state,previous,presence,crafting,trading:previewTrading(uid,friend)});
  presence.attach(()=>game.state.cells);
  return game;
}
