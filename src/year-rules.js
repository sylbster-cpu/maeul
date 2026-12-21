// 사계절 체험. 기존 수첩에서 읽어 온 발견 여부 외에는 다른 활동의 상태에 접근하지 않는다.
import { sites } from './year-sites.js';
import { hasOwn } from './state.js';
export { sites };
const yields={orchard:'apple',hive:'honey',ranch:'wool'};
// 집 규칙과 같은 순수 자료 복사. structuredClone이 없는 브라우저에서도 동작한다.
const cloneData=v=>Array.isArray(v)?v.map(cloneData)
  :v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,cloneData(x)])):v;
// 돌봄은 수확마다 한 번의 보너스다. 시간 제한이나 실패 벌점 없이 관찰하고 누른다.
const careThemes={
  orchard:{title:'사과 살펴보기',guide:'크고 둥근 붉은 사과를 골라요.',wrong:'아직 익지 않은 사과는 나무에 남겨 주세요.',done:'잘 익은 사과를 찾았어요.',tiles:[
    {kind:'ripe',label:'크고 둥근 붉은 사과',need:true},{kind:'green',label:'작은 초록 사과',need:false},{kind:'golden',label:'중간 크기 노란 사과',need:false}]},
  hive:{title:'벌의 꽃길 살피기',guide:'꽃잎 위에 줄무늬 꿀벌이 있는 꽃을 찾아요.',wrong:'벌이 찾아온 꽃을 살펴보세요.',done:'벌이 찾아온 꽃을 돌봤어요.',tiles:[
    {kind:'bee',label:'줄무늬 꿀벌과 꽃잎',need:true},{kind:'bud',label:'꽃봉오리',need:false},{kind:'flower',label:'벌 없는 펼쳐진 꽃',need:false}]},
  ranch:{title:'양털 빗어 주기',guide:'실이 서로 교차하는 두 곳을 빗어 주세요.',wrong:'이미 가지런한 양털이에요. 엉킨 곳을 빗어 주세요.',done:'양털을 가지런히 빗었어요.',tiles:[
    {kind:'tangle',label:'교차한 털실',need:true},{kind:'smooth',label:'나란한 털실',need:false},{kind:'tangle',label:'교차한 털실',need:true}]},
};
export function careActivity(s,site){
  if(!hasOwn(careThemes,site)||remaining(s,site)===0)return null;
  const theme=careThemes[site],ready=s.cared.includes(site),work=s.careWork[site]||[];
  const round=s.picked[site]||0,shift=(s.turn+round+Object.keys(careThemes).indexOf(site))%3;
  const tiles=theme.tiles.map((_,index)=>{
    const tile=theme.tiles[(index+shift)%3];
    return {...tile,id:'care-'+index,done:tile.need&&(ready||work.includes(index)),index};
  });
  const required=tiles.filter(tile=>tile.need).length;
  return {title:theme.title,guide:theme.guide,wrong:theme.wrong,done:theme.done,ready,tiles,required,
    completed:tiles.filter(tile=>tile.done).length};
}
export function remaining(s,site){
  if(hasOwn(yields,site))return 2-(s.picked[site]||0);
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
  return {turn:0, bag:{coin:4}, cared:[], careWork:{}, picked:{}, returned:[], friends:{}, deliveries:{}, stamps:[], tools:[], trips:{}, finds:[], held:false, helped:false, last:''};
}
export function calendar(s){
  const i=s.turn%4;
  return {i,year:1+Math.floor(s.turn/4), title:seasons[i]+' '+fairs[i],wanted:peak[i],
    neighbor:villagers[i][0], message:villagers[i][s.helped?2:1]};
}
// 출발한 계절의 물길과 지형을 기억한다. 계절을 넘겨도 탐험 도중 경로가 바뀌지 않는다.
const routes = {
  cave: [['이끼 길','좁은 갱도'],['지하 샘','수정 벼랑'],['빛나는 출구','깊은 수정굴']],
  boat: [['잔잔한 여울','바깥 물살'],['조개 해변','깊은 암초'],['바닷길','푸른 잠수굴']],
};
export function expedition(s,site){
  if(!hasOwn(routes,site))return null;
  const trip=s.trips[site], season=trip?.season??calendar(s).i;
  const maxHp=trip?.maxHp??(s.tools.includes('rope')?5:3);
  const steps=routes[site].map(([safe,deep],n)=>({safe,deep,risk:(n+season+Number(site==='boat'))%2===0?3:2}));
  return {maxHp,season,steps};
}
export function choices(s,site,records={}){
  const {i,neighbor,year}=calendar(s), out=[];
  function add(id,label,cost,gain,change=()=>{},note=''){
    const missing=Object.keys(cost).filter(k=>(s.bag[k]||0)<cost[k]);
    out.push({id,label,cost,gain,change,note,missing});
  }
  if(!hasOwn(sites,site)||remaining(s,site)===0)return out;
  const crop=yields[site];
  if(crop){
    const activity=careActivity(s,site);
    const n=1+Number(activity.ready)+Number(crop===peak[i])+Number(s.tools.includes('basket'));
    add('pick',sites[site][3],{},{[crop]:n},t=>{
      t.picked[site]=(t.picked[site]||0)+1;t.cared=t.cared.filter(k=>k!==site);delete t.careWork[site];
    },activity.ready?'돌봄으로 수확량 +1':'원하면 먼저 돌볼 수 있어요');
    if(!activity.ready)for(const tile of activity.tiles){
      if(!tile.need||tile.done)continue;
      add(tile.id,tile.label,{},{},t=>{
        const done=[...(t.careWork[site]||[]),tile.index];
        if(done.length===activity.required){t.cared.push(site);delete t.careWork[site];}
        else t.careWork[site]=done;
      });
    }
  }
  if(site==='market'){
    const item=request[i];
    if(!s.helped)add('help',neighbor+'의 부탁',{[item]:1},{coin:12},t=>{
      // 이번 접속에 계절별로 마지막으로 도운 해만 남긴다. 다음 해에도 장식은 하나씩만 둔다.
      t.deliveries[i]=year;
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
    const sea=site==='boat', gem=sea?'pearl':'crystal', trip=s.trips[site], plan=expedition(s,site);
    // 빈손으로 출발을 취소하면 기회를 잃지 않는다. 보물을 받은 계절에만 횟수를 센다.
    const end=t=>{
      if(trip.loot)t.returned.push(site);
      delete t.trips[site];
    };
    if(!trip){
      const hp=plan.maxHp;
      add('start',sea?'돛 올리기':'등불 켜기',{},{},t=>{t.trips[site]={hp,n:0,loot:0,maxHp:hp,season:plan.season};},'체력 '+hp+'로 출발');
    }else{
      const {hp,n,loot}=trip;
      const step=(risk,reward)=>t=>{t.trips[site]={...trip,hp:hp-risk,n:n+1,loot:loot+reward};};
      if(n<3){
        const {safe,deep,risk}=plan.steps[n];
        if(hp>=1)add('easy',safe+' 살피기',{},{},step(1,1),'체력 −1 · '+names[gem]+' +1');
        if(hp>=risk)add('deep',deep+' 탐색',{},{},step(risk,4),'체력 −'+risk+' · '+names[gem]+' +4');
        // 두 번째 구간을 쉬어 가면 보물 하나를 포기하고 마지막 길을 선택할 여력을 얻는다.
        if(n===1&&hp<plan.maxHp){
          const recovered=Math.min(3,plan.maxHp-hp);
          add('rest',sea?'해변에서 쉬기':'지하 샘에서 쉬기',{},{},step(-recovered,0),'체력 +'+recovered+' · 보물 0');
        }
        if(hp<=2&&hp<plan.maxHp){
          const recovered=Math.min(3,plan.maxHp-hp);
          add('eat','파이 먹기',{pie:1},{},t=>{t.trips[site].hp+=recovered;},'체력 +'+recovered+' · 구간 유지');
        }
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
      t.picked={};t.cared=[];t.careWork={};t.returned=[];t.turn++;t.note=0;t.played=false;t.lit=false;t.held=false;t.helped=false;
    },s.held?'물건과 친밀도는 유지돼요':'이번 축제를 건너뛰어요');
  }
  return out;
}
export function validate(s,cmd,records){
  if(typeof cmd?.site!=='string'||!hasOwn(sites,cmd.site))return null;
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
  const t=cloneData(s);
  for(const [k,n] of Object.entries(a.cost))t.bag[k]-=n;
  for(const [k,n] of Object.entries(a.gain))t.bag[k]=(t.bag[k]||0)+n;
  a.change(t);
  return t;
}
