// 부탁의 다음 행동은 매번 실제 제작법, 수확 잔여량, 장터의 거래 조건에서 읽는다.
import {calendar, choices, names, remaining, request, seasons, sites} from './year-rules.js';

const source={apple:'orchard',honey:'hive',wool:'ranch',crystal:'cave',pearl:'boat'};
const mementos=[
  ['꽃무늬 파이 접시','나들이에서 나눠 먹은 파이예요. 내년 봄에도 같이 먹어요!'],
  ['뱃길을 비추는 조개등','밤배가 돌아올 때마다 마당에 이 등을 켜 둘게요.'],
  ['달맞이 파이 바구니','달 아래에서 한 조각씩 나눴어요. 빈 바구니는 다음 소풍에 또 쓸게요.'],
  ['양털 무릎담요','양을 돌보러 나온 이웃들도 따뜻하게 쉴 수 있어요.'],
];
export function memories(s){
  return Object.entries(s.deliveries).map(([key,year])=>{
    const i=Number(key),{neighbor}=calendar({turn:i});
    return {i,year,neighbor,season:seasons[i],item:request[i],title:mementos[i][0],letter:mementos[i][1]};
  }).sort((a,b)=>b.year-a.year||b.i-a.i);
}
export function errand(s,records={}){
  const {i,neighbor}=calendar(s),item=request[i],label=neighbor+'의 부탁 · '+names[item];
  if(s.helped)return {label,done:true,item,to:'fair',detail:mementos[i][0]+' · 마당에 도착했어요'};
  if(s.bag[item])return {label,item,to:'market',act:'help',detail:names[item]+' 준비 완료 · '+neighbor+'에게 전달'};
  const recipe=choices(s,'shop').find(a=>a.id===item);
  const needs=Object.entries(recipe.cost).map(([k,n])=>({k,n,have:s.bag[k]||0,site:source[k]}));
  const summary=needs.map(({k,n,have,site})=>names[k]+' '+have+'/'+n+
    (have<n&&remaining(s,site)?' ('+sites[site][0]+')':'')).join(' · ');
  const missing=needs.filter(x=>x.have<x.n);
  if(!missing.length)return {label,item,to:'shop',act:item,detail:summary+' · 만들기'};
  const market=choices(s,'market',records);
  const gift={apple:'farm',honey:'forest',pearl:'fish'};
  const blocked=missing.find(({k,site})=>!remaining(s,site)&&!market.some(a=>
    a.id===gift[k]||a.id==='buy-'+k&&!a.missing.length));
  if(blocked){
    const retry=['apple','honey','wool'].includes(blocked.k)?'잎전 5개를 모으면 장터에서 한 개 살 수 있어요.':'계절이 바뀌면 부탁도 바뀌어요.';
    return {label,item,detail:summary+' · '+sites[blocked.site][0]+' 기회를 다 썼어요. '+retry};
  }
  const {k,site,n,have}=missing[0];
  const left=remaining(s,site);
  if(left){
    const trip=s.trips[site];
    const act=trip?(trip.loot?'end':'easy'):['boat','cave'].includes(site)?'start':'pick';
    const pick=choices(s,site).find(a=>a.id==='pick');
    const hint=trip?.loot?'보물 챙겨 돌아오기':k==='wool'&&pick.gain.wool<n-have&&!s.cared.includes(site)?
      '양털을 빗고 수확하면 1개 더 받아요':names[k]+' '+(n-have)+'개 더 모으기';
    return {label,item,to:site,act,detail:summary+' · '+hint};
  }
  // 모두 거둔 재료만 대체 경로로 안내한다. 없는 물건을 사거나 보물을 다시 받으러 보내지 않는다.
  const present=market.find(a=>a.id===gift[k]);
  const buy=market.find(a=>a.id==='buy-'+k&&!a.missing.length);
  return {label,item,to:'market',act:(present||buy).id,detail:summary+' · '+(present?'수첩 선물 받기':names[k]+' 구입 가능')};
}
