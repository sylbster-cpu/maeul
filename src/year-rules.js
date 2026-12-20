// 사계절 체험. 기존 수첩에서 읽어 온 발견 여부 외에는 다른 활동의 상태에 접근하지 않는다.
import { sites } from './year-sites.js';
export { sites };
const yields={orchard:'apple',hive:'honey',ranch:'wool'};
export function remaining(s,site){
  if(Object.hasOwn(yields,site))return 2-(s.picked[site]||0);
  if(site==='boat'||site==='cave')return s.returned.includes(site)?0:1;
  return null;
}
export const names = {apple:'사과', honey:'꿀', wool:'양털', crystal:'수정', pearl:'진주', pie:'꿀사과 파이', cloth:'담요', lamp:'조개등', coin:'잎전'};
export const seasons = ['봄','여름','가을','겨울'];
export const fairs = ['꽃나들이','바다 음악회','달맞이 잔치','첫눈 등불제'];
const crops = ['apple','honey','wool'];
const peak = ['honey','pearl','apple','wool'];
const villagers = [
  ['단이','꽃길에 놓을 간식이 필요해요.','파이 덕에 나들이가 즐거웠어요.'],
  ['해솔','밤배에 불을 밝히고 싶어요.','조개등을 따라 무사히 돌아왔어요.'],
  ['보름','달맞이 소풍에 파이를 가져갈래요.','언덕에서 같이 달을 봐요.'],
  ['단이','어린 양이 추워해요.','이젠 따뜻하게 잠들겠어요.'],
];
export const motifs = [[0,2,3,2],[3,1,2,3,0],[2,1,0,1,3,2],[0,3,2,1,2,3,0]];
export const request = ['pie','lamp','pie','cloth'];
export const inventory = bag => Object.entries(bag).filter(([,v])=>v).map(([k,v])=>names[k]+' '+v).join(' · ');
export function startYear(){
  return {turn:0, bag:{coin:4}, cared:[], picked:{}, returned:[], friends:{}, stamps:[], tools:[], trips:{}, finds:[], held:false, helped:false, last:''};
}
export function calendar(s){
  const i=s.turn%4;
  return {i,year:1+Math.floor(s.turn/4), title:seasons[i]+' '+fairs[i],wanted:peak[i],
    neighbor:villagers[i][0], message:villagers[i][s.helped?2:1]};
}
export function choices(s,site,records={}){
  const {i,neighbor,year}=calendar(s), out=[];
  function add(id,label,cost,gain,change=()=>{},note=''){
    const missing=Object.keys(cost).filter(k=>(s.bag[k]||0)<cost[k]);
    out.push({id,label,cost,gain,change,note,missing});
  }
  if(remaining(s,site)===0)return out;
  const crop=yields[site];
  if(crop){
    const ready=s.cared.includes(site);
    const n=1+Number(ready)+Number(crop===peak[i])+Number(s.tools.includes('basket'));
    add('pick',sites[site][3],{},{[crop]:n},t=>{t.picked[site]=(t.picked[site]||0)+1;t.cared=t.cared.filter(k=>k!==site);});
    if(!ready)add('care',{orchard:'가지 다듬기',hive:'밀원 꽃 심기',ranch:'양털 빗기'}[site],{},{},
      t=>t.cared.push(site),'다음에 한 개 더 얻어요');
  }
  if(site==='market'){
    const item=request[i];
    if(!s.helped)add('help',neighbor+'의 부탁',{[item]:1},{coin:12},t=>{
      t.helped=true;t.friends[neighbor]=(t.friends[neighbor]||0)+1;
    },'친밀도 +1');
    for(const [k,n] of Object.entries({apple:2,honey:2,wool:2,crystal:4,pearl:4,pie:7,cloth:8,lamp:11})){
      if(s.bag[k])add('sell-'+k,names[k]+' 팔기',{[k]:1},{coin:n+(peak[i]===k?2:0)});
    }
    for(const k of crops)add('buy-'+k,names[k]+' 사기',{coin:5},{[k]:1});
    for(const [id,label,k] of [['farm','첫 수확','apple'],['fish','첫 낚시','pearl'],['forest','첫 채집','honey']]){
      if(records[id]&&!s.finds.includes(id))add(id,label+' 축하 선물',{},{[k]:1},t=>t.finds.push(id),'수첩 기록은 그대로 남아요');
    }
  }
  if(site==='shop'){
    add('pie','파이 굽기',{apple:1,honey:1},{pie:1});
    add('cloth','담요 짜기',{wool:3},{cloth:1});
    add('lamp','조개등 엮기',{pearl:1,crystal:1},{lamp:1});
    for(const [id,label,cost,note] of [
      ['basket','채집 바구니',{wool:2,coin:6},'사과밭과 목장, 양봉장에서 수확량 +1'],
      ['rope','탐험 밧줄',{cloth:1,coin:4},'탐험마다 체력 +2'],
    ])if(!s.tools.includes(id))add(id,label,cost,{},t=>t.tools.push(id),note);
  }
  if(site==='cave'||site==='boat'){
    const sea=site==='boat', gem=sea?'pearl':'crystal', trip=s.trips[site];
    // 빈손으로 출발을 취소하면 기회를 잃지 않는다. 보물을 받은 계절에만 횟수를 센다.
    const end=t=>{
      if(trip.loot)t.returned.push(site);
      delete t.trips[site];
    };
    if(!trip){
      const hp=s.tools.includes('rope')?5:3;
      add('start',sea?'돛 올리기':'등불 켜기',{},{},t=>{t.trips[site]={hp,n:0,loot:0};},'체력 '+hp+'로 출발');
    }else{
      const {hp,n,loot}=trip;
      const rough=(n+i+Number(sea))%2===0;
      const step=(risk,reward)=>t=>{t.trips[site]={hp:hp-risk,n:n+1,loot:loot+reward};};
      if(n<3){
        if(hp>=1)add('easy',sea?'여울을 따라가기':'바위틈 살피기',{},{},step(1,1),'체력 −1 · '+names[gem]+' +1');
        const risk=rough?3:2;
        if(hp>=risk)add('deep',sea?'깊은 물에 잠수':'아래 굴로 내려가기',{},{},step(risk,4),'체력 −'+risk+' · '+names[gem]+' +4');
        if(hp<=2)add('eat','파이 먹기',{pie:1},{},t=>{t.trips[site].hp+=3;},'체력 +3');
      }
      add('end',n===3?'탐험 마치기':'돌아오기',{},loot?{[gem]:loot,...(n===3?{coin:3}:{})}:{},end);
    }
  }
  if(site==='fair'){
    if(!s.held){
      const celebrate=t=>{t.held=true;t.stamps.push(i);};
      add('fair',fairs[i]+' 열기',{[peak[i]]:2},{coin:6},celebrate,'마당에 축제 깃발이 걸려요');
      add('light','등불로 마당 밝히기',{lamp:1},{coin:15},t=>{celebrate(t);t.lit=true;},'축제 깃발과 등불을 달아요');
    }
    if(s.held&&!s.played){
      const tune=motifs[i], n=s.note||0;
      for(let j=0;j<4;j++){
        const right=tune[n]===j, last=right&&n===tune.length-1;
        add('note-'+j,['도','레','미','솔'][j],{},last?{coin:5}:{},t=>{
          t.note=right?n+1:0;t.played=last;
        });
      }
    }
    add('next',i===3?'새해 맞이':'다음 계절로',{},s.held&&s.stamps.length===4?{coin:20}:{},t=>{
      if(i===3){
        t.last=year+'년 차 · 축제 '+t.stamps.length+'회 · '+(t.stamps.map(k=>fairs[k]).join(', ')||'조용한 한 해');
        t.stamps=[];
      }
      t.picked={};t.returned=[];t.turn++;t.note=0;t.played=false;t.lit=false;t.held=false;t.helped=false;
    },s.held?'물건과 친밀도는 유지돼요':'이번 축제를 건너뛰어요');
  }
  return out;
}
export function validate(s,cmd,records){
  if(typeof cmd?.site!=='string'||!Object.hasOwn(sites,cmd.site))return null;
  return choices(s,cmd.site,records).find(a=>a.id===cmd.id&&!a.missing.length)||null;
}
const undo=new WeakMap();
export function inverseOf(before,after){
  const cmd={};undo.set(cmd,{before,after});return cmd;
}
export function apply(s,cmd,records){
  const back=undo.get(cmd);
  if(back&&back.after===s)return back.before;
  const a=validate(s,cmd,records);
  if(!a)return s;
  const t=structuredClone(s);
  for(const [k,n] of Object.entries(a.cost))t.bag[k]-=n;
  for(const [k,n] of Object.entries(a.gain))t.bag[k]=(t.bag[k]||0)+n;
  a.change(t);
  return t;
}
