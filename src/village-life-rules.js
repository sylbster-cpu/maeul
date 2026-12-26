// 마을 생활(광장의 연주대·작업대, 초원의 곤충, 주민 외형, 화면 품질)의 규칙과 자료. three.js를 불러오지 않는다.
// 체험판 V6(preview/v6)에서 만들어 2026-12-16 운영으로 옮겼다. 곤충 기록은 집 저장, 낚시·채집 기록과 섞지 않는다.
import { skyWord, SEASON_LABELS } from './season.js';
export const FACILITIES=Object.freeze({
  stage:Object.freeze({x:8.5,z:-33.5,r:1.5,stand:Object.freeze({x:8.5,z:-30.5}),label:'광장 연주대'}),
  work:Object.freeze({x:16.5,z:-33.5,r:1.45,stand:Object.freeze({x:16.5,z:-30.5}),label:'광장 작업대'}),
  // 느티 장터(2026-12-24, 15단계). 광장 서쪽의 좌판. 규칙은 market.js
  market:Object.freeze({x:2.5,z:-26.5,r:1.4,stand:Object.freeze({x:2.5,z:-23.5}),label:'느티 장터'}),
});
// 광장의 무대, 작업대, 장터 곁인가. 앞의 서는 자리에서 멀지 않거나, 어느 쪽이든 바짝 붙어 섰을 때다
export const nearFacility=(id,p)=>{const f=FACILITIES[id];return Math.hypot(p.x-f.stand.x,p.z-f.stand.z)<2.1||Math.hypot(p.x-f.x,p.z-f.z)<f.r+1;};
export const DESTINATIONS=Object.freeze([
  {id:'plaza',label:'마을 광장',about:'분수, 장터, 음악 연주, 제작',x:12.5,z:-21.5},
  {id:'stage',label:'연주대',about:'연주하고, 계절마다 잔치 열기',...FACILITIES.stage.stand},
  {id:'work',label:'작업대',about:'주운 것과 밭에서 거둔 것으로 만들기',...FACILITIES.work.stand},
  {id:'meadow',label:'꽃과 풀의 초원',about:'곤충을 살금살금 따라가 잡고 놓아주기',x:31.5,z:-26.5},
  {id:'orchard',label:'농원',about:'사과나무와 벌통, 양 돌보기',x:12.5,z:-41},
  {id:'farm',label:'초원의 밭',about:'주운 씨앗을 심고 길러 거두기',x:46,z:-33.2},
  {id:'forest',label:'숲 공터',about:'솔방울, 버섯, 깃털과 오늘의 발견',x:-8.5,z:-3.5},
  {id:'wood',label:'숲 어귀',about:'어둑한 숲에서 그늘을 돌려보내기',x:-7,z:-14},
  {id:'deepwood',label:'깊은 숲 어귀',about:'산토끼와 사슴을 찾아 조용히 걷기',x:60.5,z:-39.5},
  {id:'shelter',label:'숲길과 공동 쉼터',about:'나무 사이 길을 걸어 친구를 만나러 가기',x:-52.8,z:-6.2},
  {id:'pond',label:'연못',about:'물가에서 낚시하기',x:24.5,z:18.5},
  {id:'beach',label:'바닷가',about:'파도를 보고 바다낚시하기',x:12.5,z:28.5},
  {id:'dock',label:'나루',about:'배를 타고 조개섬으로 가기',x:22.5,z:29.5},
].map(Object.freeze));
// 광장에 닿았을 때 고를 수 있는 곳(guide-walk.js). 장터는 안내 목록에 따로 넣지 않고 광장에서 고른다
export const PLAZA_STOPS=Object.freeze([...DESTINATIONS.filter(d=>d.id==='stage'||d.id==='work'),Object.freeze({id:'market',label:'장터',about:'가진 것을 팔고 물건 사기',...FACILITIES.market.stand})]);
export const INSECTS=Object.freeze([
  {id:'cabbage',label:'흰나비',habitat:'flowers',color:0xf9e5ac,kind:'fly',size:3.4},
  {id:'swallow',label:'호랑나비',habitat:'flowers',color:0xf2b746,kind:'fly',size:7.8,rare:true},
  {id:'hopper',label:'메뚜기',habitat:'grass',color:0x88b84d,kind:'hop',size:3.2},
  {id:'cricket',label:'귀뚜라미',habitat:'grass',color:0x9c7050,kind:'hop',size:2.1},
  {id:'ladybird',label:'무당벌레',habitat:'rocks',color:0xc94e41,kind:'crawl',size:0.7},
  {id:'beetle',label:'비단벌레',habitat:'rocks',color:0x39b994,kind:'crawl',size:3.0,rare:true},
  {id:'dragonfly',label:'잠자리',habitat:'grove',color:0x79c7d8,kind:'fly',size:5.3},
  {id:'stag',label:'사슴벌레',habitat:'grove',color:0x785541,kind:'crawl',size:4.8},
  // 철 따라 찾아오는 곤충(2026-12-24, 아래 GUEST_SHARE). season 이 적힌 종은 그 계절에만 보인다. 늘 있는 여덟 종의 차례를 바꾸지 않게 뒤에 둔다
  {id:'sulphur',label:'노랑나비',habitat:'flowers',color:0xf0d04f,kind:'fly',size:4.6,season:'spring'},
  {id:'peacock',label:'제비나비',habitat:'grove',color:0x2f5d6b,kind:'fly',size:9.4,season:'summer'},
  {id:'darter',label:'고추잠자리',habitat:'grass',color:0xd2452f,kind:'fly',size:4.1,season:'autumn'},
  {id:'comma',label:'네발나비',habitat:'rocks',color:0xcf7a32,kind:'fly',size:5.5,season:'winter'}, // 어른벌레로 겨울을 나는 나비다. 볕을 쬐러 바위에 앉는다(2026-12-26)
].map(Object.freeze));
// 서식처마다 곤충이 나타나는 자리 여럿(2026-12-13 Claude). 전에는 서식처마다 한 자리뿐이라 한 번 가 보면 자리를 다 알았다.
// 자리의 조건(초원 안, 서식처 안쪽, 돌아다니는 범위에 막힌 것 없음, 둘레에 설 곳, 걸어서 닿음, 서로 2.5칸 넘게 떨어짐,
// 흙길에서 2.9칸·초원 들머리에서 경계 범위 넘게 떨어짐)은
// test/village-life.test.mjs 가 지킨다. 자리를 더하거나 옮기면 그 시험을 돌린다.
// 꽃밭은 흙길 둘 사이의 좁은 땅이라 셋뿐이다. 처음(PR #93)에는 넷이었는데 둘이 흙길 바로 곁(1.2~1.6칸)이라
// 길을 그냥 걸어 지나가도 나비가 달아나며 알림이 떴다(test/commons.mjs 의 곳 이름 알림 항목이 이것으로 실패했다)
export const BUG_SPOTS=Object.freeze(Object.fromEntries(Object.entries({
  flowers:[[35.5,-24.5],[38.3,-25.1],[33.8,-22.3]],
  grass:[[51.6,-23.9],[57.5,-24],[56,-19.5],[52.5,-20]],
  rocks:[[35,-34],[38,-37],[39.5,-31.5],[36.2,-31.2]], // 넷째는 밭 곁(41,-34.5)이었다. 겨울 나비는 멀리서도 놀라므로 밭에서 일하는 동안 달아나지 않게 옮겼다(2026-12-26). 밭에 오가는 길에서는 달아날 수 있다
  grove:[[53.6,-30],[53.5,-34.2],[58,-36],[53.5,-37.5]],
}).map(([habitat,list])=>[habitat,Object.freeze(list.map(([x,z])=>Object.freeze({x,z})))])));
// 서식처 넷과 그 첫 자리. 곤충은 서식처마다 한 마리다
export const BUG_SITES=Object.freeze(Object.entries(BUG_SPOTS).map(([habitat,list])=>Object.freeze({habitat,...list[0]})));
export const CATCH_RADIUS=1.3;
// 멀리서 곤충을 눌렀을 때 걸어가 설 자리: 놀라지 않을 만큼 떨어진 곳을 온 쪽부터 찾는다(2026-12-25). open(x,z): 설 수 있는 초원인지. 없으면 null
export const WATCH_RADIUS=4.2;
export function watchSpot(bug,from,open){
  const a=Math.atan2(from.x-bug.x,from.z-bug.z);
  for(const turn of [0,.4,-.4,.8,-.8,1.2,-1.2,1.7,-1.7,2.3,-2.3,Math.PI]){const x=bug.x+Math.sin(a+turn)*WATCH_RADIUS,z=bug.z+Math.cos(a+turn)*WATCH_RADIUS;if(open(x,z))return {x,z};}
  return null;
}
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// 곤충이 돌아다니는 범위(자리에서 동서, 남북으로 이만큼). 나는 곤충이 가장 넓다
export const BUG_WANDER=Object.freeze({x:.62,z:.38});
// 다시 나타날 자리를 고른다. 방금 있던 자리(current)와 주인공 곁(SPOT_CLEAR 칸 안)은 피한다: 눈앞에서 갑자기 생기면
// 살금살금 다가가는 놀이가 무너진다. SPOT_CLEAR 는 가장 넓은 경계 범위(나는 곤충 3.6)보다 조금 크다.
// 남는 자리가 없으면 주인공에게서 가장 먼 자리. roll 은 0 이상 1 미만
export const SPOT_CLEAR=3.9;
export function pickBugSpot(habitat,player,roll,current=null){
  const spots=BUG_SPOTS[habitat];if(!spots)return null;
  const open=spots.filter(s=>s!==current&&!(current&&s.x===current.x&&s.z===current.z)&&(!player||distance(s,player)>=SPOT_CLEAR));
  if(open.length)return open[Math.min(open.length-1,Math.max(0,Math.floor(roll*open.length)))];
  return player?spots.reduce((far,s)=>distance(s,player)>distance(far,player)?s:far):spots[0];
}
// 시간대와 날씨에 따라 자주 보이는 종이 달라진다(2026-12-23, 14단계 "같은 길에서도 시간과 날씨에 따라 다른 생물을 발견한다").
// 값은 그 서식처의 둘째 종이 나올 몫이다. phase 는 daylight.js 의 시간대 이름(새벽 dawn, 낮 day, 저녁 dusk, 밤 night).
// 어느 때든 두 종 모두 나온다: 흔한 종은 20% 이상, 드문 종은 15% 이상(특정 시간에 접속하지 못해도 수첩을 채울 수 있다. 로드맵 14단계의 완료 기준).
// 철 따라 찾아온 곤충이 있는 주의 그 서식처에서는 이 몫이 0.7배가 된다(흔한 종 14% 이상, 드문 종 10.5% 이상. 겨울 바위의 비단벌레도 그렇다. 아래 GUEST_SHARE).
// 밤(한국 시각 저녁 6시 반쯤부터 새벽 5시 반쯤까지)이 가장 길고 접속도 많을 때라, 드문 종의 밤 몫을 너무 낮추지 않는다(독립 검토 2026-12-23).
// 시간대의 길이로 고르게 본 드문 종의 몫은 호랑나비 약 19%, 비단벌레 약 17%다(전에는 늘 20%). 게임 안의 규칙이다. 실제 생태를 옮긴 것이 아니다
export const BUG_PHASES=Object.freeze(['dawn','day','dusk','night']);
export const PHASE_LABELS=Object.freeze({dawn:'새벽',day:'낮',dusk:'저녁',night:'밤'});
export const BUG_TIMES=Object.freeze({
  flowers:Object.freeze({dawn:.18,day:.25,dusk:.15,night:.15}), // 호랑나비(드묾): 낮
  grass:Object.freeze({dawn:.35,day:.20,dusk:.65,night:.80}),   // 귀뚜라미: 저녁과 밤. 메뚜기: 새벽과 낮
  rocks:Object.freeze({dawn:.30,day:.15,dusk:.30,night:.15}),   // 비단벌레(드묾): 새벽과 저녁
  grove:Object.freeze({dawn:.50,day:.20,dusk:.50,night:.80}),   // 사슴벌레: 밤. 잠자리: 낮
});
// 비가 오면(weather.js) 둘째 종의 몫이 적어도 이만큼이 된다: 바위의 비단벌레와 나무 군락의 사슴벌레가 더 자주 나온다
export const BUG_RAIN=Object.freeze({rocks:.30,grove:.65});
const own=(object,key)=>typeof key==='string'&&Object.prototype.hasOwnProperty.call(object,key);
// 철 따라 찾아오는 곤충(2026-12-24, 14단계의 마지막 묶음). 봄에는 꽃밭에 노랑나비, 여름에는 나무 군락에 제비나비, 가을에는 풀밭에 고추잠자리, 겨울에는 바위에 네발나비가 온다.
// 그 계절(한 주, season.js)에만 보이고, 그 서식처에서 이만큼의 몫을 차지한다. 늘 있는 두 종은 나머지를 전과 같은 비율로 나눈다(계절을 타지 않는다).
// 한 계절을 놓치면 세 주 뒤에 다시 온다. 게임 안의 규칙이다. 실제 생태를 옮긴 것이 아니다
export const GUEST_SHARE=.30;
const residents=habitat=>INSECTS.filter(i=>i.habitat===habitat&&!i.season);
export const bugGuest=(habitat,season)=>(typeof season==='string'&&INSECTS.find(i=>i.habitat===habitat&&i.season===season))||null;
// 그 서식처의 둘째 종이 나올 몫. 시간대를 모르면 null
export function bugShare(habitat,phase,weather='clear'){
  if(!BUG_PHASES.includes(phase)||!own(BUG_TIMES,habitat))return null;
  const timed=BUG_TIMES[habitat][phase];
  return weather==='rain'&&own(BUG_RAIN,habitat)?Math.max(timed,BUG_RAIN[habitat]):timed;
}
// phase 를 주지 않으면 시간대를 가리지 않던 전의 고르기 그대로다(드문 종 20%, 나머지는 반반. 주사위와 종의 대응도 전과 같다)
// season 을 주면 그 계절에 찾아온 곤충이 주사위의 맨 위 GUEST_SHARE 를 차지하고, 나머지 주사위는 전의 몫 그대로 늘 있는 두 종에게 간다
export function bugSpecies(habitat,roll,phase,weather,season=null){
  const candidates=residents(habitat);if(candidates.length!==2)return null;
  const guest=bugGuest(habitat,season);
  if(guest){if(roll>=1-GUEST_SHARE)return guest;roll=roll/(1-GUEST_SHARE);}
  const second=bugShare(habitat,phase,weather);
  if(second==null)return candidates[1].rare?(roll<.20?candidates[1]:candidates[0]):candidates[roll<.5?0:1];
  return candidates[roll<second?1:0];
}
// 그 종이 그 시간대와 날씨(와 계절)에 나올 몫(0~1). 계절을 주지 않으면 찾아오는 곤충이 없는 때의 몫이다
export function bugChance(id,phase,weather='clear',season=null){
  const s=INSECTS.find(i=>i.id===id);if(!s)return 0;
  const second=bugShare(s.habitat,phase,weather);if(second==null)return 0;
  const guest=bugGuest(s.habitat,season);
  if(s.season)return guest===s?GUEST_SHARE:0;
  return (residents(s.habitat)[1]===s?second:1-second)*(guest?1-GUEST_SHARE:1);
}
// 그 종이 더 자주 보이는 시간대들(가장 큰 몫의 4분의 3 이상인 때). 가장 큰 몫이 가장 작은 몫의 1.5배가 안 되면 때를 가리지 않는 것으로 본다(빈 목록)
export function bugBestPhases(id){
  const chances=BUG_PHASES.map(p=>bugChance(id,p)),max=Math.max(...chances),min=Math.min(...chances);
  if(!(max>0)||max<min*1.5)return [];
  return BUG_PHASES.filter((p,i)=>chances[i]>=max*.75-1e-9);
}
// 비가 올 때 더 자주 보이는 종인가(BUG_RAIN 에 든 서식처의 둘째 종)
export function bugLikesRain(id){const s=INSECTS.find(i=>i.id===id);return !!s&&own(BUG_RAIN,s.habitat)&&residents(s.habitat)[1]===s;}
// 지금(그 시간대와 날씨에) 그 종이 더 자주 보이는가: 때를 가리는 종이고, 지금의 실제 몫이 맑은 날 가장 큰 몫의 4분의 3 이상일 때.
// 비 오는 낮의 잠자리처럼, 맑은 날에는 자주 보이는 때라도 비 때문에 짝(사슴벌레)에게 몫을 내준 종은 빠진다(독립 검토 2026-12-23)
// 찾아오는 곤충은 그 계절이면 늘 참이다(다른 계절에는 아예 없다). 늘 있는 종은 계절을 보지 않는다:
// 찾아온 곤충이 있는 주에는 늘 있는 종의 몫이 어느 때나 똑같이 0.7배가 되므로, 그 주 안에서 어느 때가 더 나은지는 달라지지 않는다.
// "더 자주"는 같은 주의 다른 때와 견준 말이다(봄 낮의 호랑나비는 17.5%로 다른 주의 낮 25%보다 적지만, 그 주에서는 낮이 가장 많다. 독립 검토 2026-12-24)
export function bugOftenNow(id,phase,weather='clear',season=null){
  const s=INSECTS.find(i=>i.id===id);
  if(s?.season)return BUG_PHASES.includes(phase)&&s.season===season;
  if(!bugBestPhases(id).length&&!bugLikesRain(id))return false;
  const max=Math.max(...BUG_PHASES.map(p=>bugChance(id,p)));
  return max>0&&bugChance(id,phase,weather)>=max*.75-1e-9;
}
// 곤충을 고른 때의 표시(시간대와 날씨, 계절). 이것이 달라지면 멀리 있는 곤충을 다시 고른다
export const bugStamp=(phase,weather,season=null)=>phase+'/'+weather+(season?'/'+season:'');
// 다시 고를 곤충의 자리 번호들: 고른 때(stamp)가 지금과 다른 곤충 가운데, 고른 곤충·떠나는 중이거나 쉬는 곤충·가까이(BUG_TURN_FAR 칸 안) 있는 곤충을 뺀 것.
// 가까이 있던 곤충은 주민이 멀어진 뒤의 확인 때 다시 골라진다. BUG_TURN_FAR 은 화면 가장자리보다 가까워, 멀리 보이는 곤충이 사라졌다
// 다른 자리에 나타나는 일은 있다(달아난 곤충이 다시 나타나는 것과 같은 모습이다). player 가 없으면(집 안 등) 거리를 보지 않는다
export const BUG_TURN_FAR=8;
export function bugsToTurn(bugs,selected,player,stamp){
  const out=[];
  bugs.forEach((b,i)=>{if(b&&b.stamp!==stamp&&b!==selected&&!b.leave&&!b.cooldown&&(!player||distance(b,player)>BUG_TURN_FAR))out.push(i);});
  return out;
}
// 수첩에 적는 글. 네 시간대 이름 모두 받침으로 끝나 '과'로 잇는다. 겨울에는 비 대신 눈이 오므로(season.js) "비나 눈"이라고 적는다
export function bugWhen(id){
  const s=INSECTS.find(i=>i.id===id);
  if(s?.season)return SEASON_LABELS[s.season]+'에만 보입니다';
  const best=bugBestPhases(id),rain=bugLikesRain(id);
  if(!best.length)return rain?'비나 눈이 올 때 더 자주 보입니다':'때를 가리지 않고 보입니다';
  return best.map(p=>PHASE_LABELS[p]).join('과 ')+(rain?', 그리고 비나 눈이 올 때':'에')+' 더 자주 보입니다';
}
// 지금(그 시간대와 날씨에) 더 자주 보이는 종을 알리는 글(수첩 곤충 칸의 머리). 아직 만나지 못한 종은 이름을 알리지 않고 수만 센다
// season: 지금의 계절(season.js). 겨울에 비가 올 토막이면 눈이 온다고 적는다(곤충의 몫은 비와 같다).
// 그 계절에 찾아온 곤충도 함께 적는다(없던 것이 생겼으니 "더 자주"가 맞다. 어느 계절에만 오는지는 만난 뒤 카드에서 알게 된다)
// life: 생물이 따르는 계절(season.js lifeSeasonNow). 주지 않으면 season 과 같다
export function bugNowNote(phase,book,weather='clear',season=null,life=season){
  if(!BUG_PHASES.includes(phase))return '';
  const head='지금은 '+skyWord(weather,season)+PHASE_LABELS[phase]+'입니다.';
  const now=INSECTS.filter(s=>bugOftenNow(s.id,phase,weather,life));if(!now.length)return head;
  const known=now.filter(s=>book?.entries?.[s.id]).map(s=>s.label),unknown=now.length-known.length;
  const parts=[...known];if(unknown)parts.push('아직 만나지 못한 곤충 '+unknown+'종');
  // 곤충 이름은 모두 받침 없이 끝나 '가', "몇 종"은 받침으로 끝나 '이'(단위 시험이 이름의 끝 글자를 본다)
  return head+' '+parts.join(', ')+(unknown?'이':'가')+' 더 자주 보입니다.';
}
// 종류마다 통하는 방법이 다르다(2026-12-11 Claude, 10단계 끝나는 조건 ② "다른 방법으로 도전하는가").
//   나는 곤충(fly): 움직임에 민감하다. 보통 걸음이면 달아나고, 살금살금이면 어느 쪽에서 가도 된다.
//   뛰는 곤충(hop): 정면에 민감하다. 살금살금이어도 정면이면 달아난다. 뒤나 옆에서 살금살금 간다.
//   기는 곤충(crawl): 둔하다. 보통 걸음으로 가도 되지만 바짝(1칸 안) 지나치면 달아난다.
// 어느 종류든 멈추면 경계가 가라앉으므로, 조금 가고 멈추기를 되풀이해도 다가갈 수 있다.
// radius 안에서만 경계가 오른다. fast 는 보통 걸음, slow 는 걷는 것 자체, front 는 정면 접근의 초당 증가량,
// frontSlow 는 살금살금일 때 정면 증가량에 곱하는 값, limit 아래여야 잡을 수 있다.
export const BUG_BEHAVIOR=Object.freeze({
  fly:Object.freeze({radius:3.6,fast:3.4,slow:.16,front:.85,frontSlow:.55,recover:1.25,limit:.68}),
  hop:Object.freeze({radius:3.4,fast:3.4,slow:.08,front:1.8,frontSlow:1,recover:1.55,limit:.72}),
  crawl:Object.freeze({radius:1.9,fast:.85,slow:.02,front:.18,frontSlow:.2,recover:1.90,limit:.80}),
});
// 보통 걸음(5.2칸/초)이면 1, 살금살금(2.6칸/초)이면 0
export const hurry=speed=>Math.max(0,Math.min(1,(speed-2.75)/2.1));
export function nextAlert(alert,dt,{distance:d,speed=0,sneak=false,front=false,kind='fly'}){
  const p=BUG_BEHAVIOR[kind]||BUG_BEHAVIOR.fly;
  const near=Math.max(0,Math.min(1,(p.radius-d)/.85));
  let rate=-p.recover;
  if(speed>.25&&near>0){
    const fast=hurry(speed);
    rate=(p.fast*fast+p.slow*(sneak?.65:1))*near;
    if(front)rate+=p.front*near*(p.frontSlow+(1-p.frontSlow)*fast);
    if(kind==='crawl'&&d<1&&fast>.1)rate+=7*fast;
  }
  return Math.max(0,Math.min(1,alert+dt*rate));
}
// 달아난 까닭을 안내에 쓴다: 'close'(기는 곤충 곁을 바짝 지나침), 'fast'(보통 걸음), 'front'(정면), 'near'(그 밖)
export function fleeReason({distance:d,speed=0,front=false,kind='fly'}){
  const fast=hurry(speed);
  if(kind==='crawl'&&d<1&&fast>.1)return 'close';
  if(fast>.1&&kind!=='crawl')return 'fast';
  return front?'front':'near';
}
// 잡히거나 달아난 곤충이 떠나는 짧은 몸짓과, 다시 나타나는 몸짓(2026-12-13 Claude). 그림에만 쓴다.
// 규칙은 그 순간 이미 끝나 있다(cooldown 이 걸려 고르거나 잡을 수 없고, 수첩 저장도 몸짓을 기다리지 않는다).
// 시간은 초. 다시 나타나기까지 가장 짧은 20초보다 훨씬 짧아야 한다
export const BUG_LEAVE=Object.freeze({release:.9,flee:.45}),BUG_APPEAR=.45;
// k 는 0(시작)~1(끝). along 은 주인공에게서 멀어지는 쪽으로 간 거리(칸), lift 는 떠오른 높이(칸), scale 은 크기 배율.
// 놓아주면(release) 날아오르고(뛰는 곤충은 두 번 뛰어 멀어진다), 달아날(flee) 때는 짧고 빠르게 멀어진다.
// 움직임 줄이기(calm)에서는 제자리에서 작아지기만 한다
export function leavePose(why,kind,k,calm=false){
  k=Math.max(0,Math.min(1,Number.isFinite(k)?k:1));
  if(calm)return {along:0,lift:0,scale:1-k};
  if(why==='release')return kind==='hop'?{along:1.8*k,lift:Math.abs(Math.sin(k*Math.PI*2))*.55,scale:1-k*k*k}:{along:.9*k,lift:1.6*k,scale:1-k*k};
  if(kind==='hop')return {along:2.2*k,lift:Math.sin(k*Math.PI)*.7,scale:1-k*k*k};
  return kind==='crawl'?{along:1.5*k,lift:0,scale:1-k*k*k}:{along:2.4*k,lift:.9*k,scale:1-k*k*k};
}
// 다시 나타날 때의 크기 배율. appear 는 0(막 나타남)~1(다 나타남)
export function appearScale(appear,calm=false){const k=Math.max(0,Math.min(1,Number.isFinite(appear)?appear:1));return calm?1:1-(1-k)*(1-k);}
// 잡은 것이 수첩에 어떤 일인지: 처음 만난 종인지(first), 그 종의 가장 큰 기록을 넘었는지(best). before 는 잡기 전의 수첩
export function catchNote(before,id,size){const old=before?.entries?.[id];return {first:!old,best:!!old&&size>old.best};}
export function canCatch(bug,player){return !!bug?.species&&!bug.cooldown&&bug.alert<(BUG_BEHAVIOR[bug.species.kind]||BUG_BEHAVIOR.fly).limit&&distance(bug,player)<=CATCH_RADIUS;}
// ---- 곤충 도감에 보일 것(2026-12-14 Claude). 수첩 기록을 읽기만 하고 저장 형식은 그대로다 ----
export const HABITAT_LABELS=Object.freeze({flowers:'꽃밭',grass:'키 큰 풀',rocks:'바위 주변',grove:'작은 나무 군락'});
// 다가가는 법 한 줄. BUG_BEHAVIOR 의 수치에서 나온 게임 안의 행동만 적는다(실제 생태를 지어내지 않는다):
// 나는 곤충은 가장 멀리서(3.6칸) 알아채고, 뛰는 곤충은 정면에 가장 민감하되(front 1.8) 보통 걸음에도 나는 곤충만큼 놀라고(fast 3.4), 기는 곤충은 가까이(1.9칸) 가도 되지만 곁을 빨리 지나가면 놀란다
export const KIND_HINT=Object.freeze({
  fly:'날아다닙니다. 멀리서도 알아채니 살금살금 다가가세요.',
  hop:'풀 사이를 뜁니다. 살금살금 옆이나 뒤로 다가가세요. 정면으로 오면 놀랍니다.',
  crawl:'바닥을 기어 다닙니다. 가까이 갈 수 있지만 곁을 빠르게 지나가면 놀랍니다.',
});
export const bookDay=first=>String(first).replaceAll('-','.');
// 서식처 넷 아래 그곳의 종. 만난 종은 이름과 기록을, 만나지 못한 종은 found:false 만 낸다(이름·종 번호·드문 정도를 화면 쪽에 넘기지 않는다).
// first 는 처음 잡은 날(한국 시각)이다. 처음 본 날이 아니다
export function bookPages(book){
  return Object.keys(HABITAT_LABELS).map(habitat=>({habitat,label:HABITAT_LABELS[habitat],cards:INSECTS.filter(s=>s.habitat===habitat).map(s=>{
    const e=book?.entries?.[s.id];
    return e?{found:true,id:s.id,label:s.label,hint:KIND_HINT[s.kind],when:bugWhen(s.id),count:e.count,best:e.best,first:bookDay(e.first)}:{found:false};
  })}));
}

export const emptyBook=()=>({version:1,entries:{}});
export function readBook(raw){
  if(raw==null)return {ok:true,state:emptyBook()};
  try{
    const d=JSON.parse(raw);if(d?.version!==1||!d.entries||typeof d.entries!=='object'||Array.isArray(d.entries))return {ok:false};
    const entries={};for(const [id,e] of Object.entries(d.entries)){
      const sp=INSECTS.find(s=>s.id===id);
      if(!sp||!e||!Number.isSafeInteger(e.count)||e.count<1||!Number.isFinite(e.best)||e.best<=0||e.best>sp.size*1.3||typeof e.first!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.first))return {ok:false};
      entries[id]={count:e.count,best:e.best,first:e.first};
    }return {ok:true,state:{version:1,entries}};
  }catch{return {ok:false};}
}
export function validateInsectCommand(state,cmd){
  const sp=INSECTS.find(i=>i.id===cmd?.id);
  if(!sp||state?.version!==1)return false;
  if(cmd.type==='restore')return cmd.entry===null||readBook(JSON.stringify({version:1,entries:{[cmd.id]:cmd.entry}})).ok;
  return cmd.type==='catch'&&Number.isFinite(cmd.size)&&cmd.size>0&&cmd.size<=sp.size*1.3&&typeof cmd.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(cmd.day)&&(state.entries[cmd.id]?.count??0)<Number.MAX_SAFE_INTEGER;
}
export function inverseInsect(state,cmd){return validateInsectCommand(state,cmd)?{type:'restore',id:cmd.id,entry:state.entries[cmd.id]??null}:null;}
export function applyInsect(state,cmd){
  if(!validateInsectCommand(state,cmd))return null;
  const entries={...state.entries};if(cmd.type==='restore'){if(cmd.entry===null)delete entries[cmd.id];else entries[cmd.id]={...cmd.entry};}
  else{const old=entries[cmd.id];entries[cmd.id]={count:(old?.count??0)+1,best:Math.max(old?.best??0,cmd.size),first:old?.first??cmd.day};}
  return {version:1,entries};
}
export const COATS=Object.freeze({amber:{label:'따뜻한 겨자',color:0xf0a030},sage:{label:'숲빛 초록',color:0x76996b},blue:{label:'바닷빛 파랑',color:0x638db4},rose:{label:'말린 장미',color:0xc97576},cream:{label:'오트밀',color:0xe2d0a4},plum:{label:'자두빛',color:0x9b82b7}});
export const HAIRS=Object.freeze({chestnut:{label:'밤색',tint:[1,1,1]},dark:{label:'짙은 갈색',tint:[.57,.63,.70]},honey:{label:'꿀빛 갈색',tint:[1.38,1.38,1.05]}});
export const DEFAULT_LOOK=Object.freeze({coat:'amber',hair:'chestnut'});
// 운영의 저장 열쇠(2026-12-16). 체험판은 'maeul:resident-look-preview-v1', 'maeul:insect-preview-v1', 'maeul:quality-preview'를
// 체험판 이름 공간('maeul-preview:v6:local:') 안에 썼다. 운영은 그 기록을 읽지 않고 빈 기록으로 시작한다
export const LOOK_KEY='maeul:resident-look',BOOK_KEY='maeul:insects',QUALITY_KEY='maeul:quality';
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
export function readLook(raw){try{const v=JSON.parse(raw);if(v?.version===1&&hasOwn(COATS,v.coat)&&hasOwn(HAIRS,v.hair))return {coat:v.coat,hair:v.hair};}catch{}return {...DEFAULT_LOOK};}
export function changeLook(old,cmd){if(cmd?.type!=='look'||!hasOwn(COATS,cmd.coat)||!hasOwn(HAIRS,cmd.hair))return null;return {look:{coat:cmd.coat,hair:cmd.hair},inverse:{type:'look',...old}};}
// 화면의 품질. standard(기본)는 기기 배율의 2배까지, sharp(선명, 2026-12-26)는 3배까지, light(가볍게)는 1배로 그린다.
// 3배는 그릴 점이 2.25배라 느려지거나 뜨거워질 수 있어 고른 사람만 쓴다. 나무의 단계와 그림자는 기본과 같다
export const QUALITY_CAPS=Object.freeze({light:1,standard:2,sharp:3}),QUALITY_NAMES=Object.freeze({light:'품질 가볍게',standard:'품질 기본',sharp:'품질 선명'});
export const qualityOf=(raw)=>hasOwn(QUALITY_CAPS,raw)?raw:'standard';
export function pixelRatio(deviceRatio,quality){return Math.min(Number.isFinite(deviceRatio)&&deviceRatio>0?deviceRatio:1,QUALITY_CAPS[qualityOf(quality)]);}
// 단추를 누를 때의 다음 단계: 기본 → 선명 → 가볍게 → 기본. 기기의 배율이 2 이하면 선명이 기본과 같으므로 건너뛴다
export function nextQuality(now,deviceRatio){
  const q=qualityOf(now);
  return q==='light'?'standard':q==='standard'&&pixelRatio(deviceRatio,'sharp')>pixelRatio(deviceRatio,'standard')?'sharp':'light';
}
// 「선명」으로 그리다 그래픽이 끊기면(메모리가 모자란 기기) 기본으로 되돌려 적는다. 다시 열면 기본으로 그린다. 고른 값이 남아 열 때마다 끊기는 것을 막는다
export function guardSharp(canvas){
  canvas.addEventListener('webglcontextlost',()=>{try{if(browserQuality()==='sharp')window.localStorage.setItem(QUALITY_KEY,'standard');}catch{}});
}
export function browserQuality(){try{return qualityOf(window.localStorage.getItem(QUALITY_KEY));}catch{return 'standard';}}

// ---- 연못가 개구리 (14단계 동물과 생태, 2026-12-23) ----
// 비가 오면 세 마리, 맑은 저녁과 밤에는 두 마리, 새벽에는 한 마리가 연못가에 나와 앉는다. 맑은 낮에는 없다.
// 가까이 가면 물로 뛰어들고, 멀어지면 조금 뒤에 다시 나온다. 기록하지 않고 저장하지 않는다(새와 반딧불이 같은 바탕의 생명이다).
// 누를 수 없고 걷기를 막지 않는다. 게임 안의 규칙이며 실제 생태를 옮긴 것이 아니다
export const FROG_MAX=3;
const FROG_CLEAR=Object.freeze({night:2,dusk:2,dawn:1});
// 겨울에는 개구리가 겨울잠을 자서 나오지 않는다(2026-12-24)
export const frogCount=(phase,weather='clear',season=null)=>season==='winter'?0:weather==='rain'?FROG_MAX:(own(FROG_CLEAR,phase)?FROG_CLEAR[phase]:0);
export const FROG_FLEE=1.7; // 이만큼(칸) 가까이 오면 뛰어든다
export const FROG_BACK=4.5; // 이만큼 멀어져야 다시 나온다
export const FROG_REST=10; // 뛰어든 뒤 다시 나오기까지(초)
export const FROG_JUMP=.55; // 뛰어드는 시간(초)
export const FROG_RISE=.4; // 나와 앉는 시간(초)
export const FROG_HEAR=11; // 연못에서 이만큼(칸) 안에 있어야 울음과 뛰어드는 소리가 들린다
export const FROG_STAGGER=.7; // 때가 바뀌어 여럿이 드나들 때 한 마리씩 이만큼(초) 어긋난다
// 연못 둘레의 앉는 자리. 물가에서 조금 바깥이고 얼굴은 바깥을 본다. a 는 연못 가운데에서 본 방향
// 셋 모두 연못의 서쪽 물가(남서, 북서, 서)다. 동쪽과 남쪽은 바위와 갈대, 나무에 가린다(화면으로 확인 2026-12-23)
export const FROG_ANGLES=Object.freeze([2.45,4.05,3.25]);
export function frogSpots(pond,out=.32){
  return FROG_ANGLES.map(a=>Object.freeze({x:pond.x+(pond.rx+out)*Math.cos(a),z:pond.z+(pond.rz+out)*Math.sin(a),a}));
}
export const newFrog=(sitting=false)=>({state:sitting?'sit':'away',t:sitting?FROG_RISE:FROG_REST});
// 개구리 한 마리의 한 화면. want: 지금 나와 있어야 하는가, dist: 주민까지의 거리(마당에 없으면 null).
// 상태를 고치고, 물에 닿은 화면에는 'plop'을, 나와 앉기 시작한 화면에는 'rise'를 돌려준다
export const frogStep=(frog,dt,want,dist)=>critterStep(frog,dt,want,dist,FROG_WAYS);
// 놀라면 달아났다가 돌아오는 작은 동물 한 마리의 한 화면(개구리와 다람쥐가 함께 쓴다).
// ways: { flee: 이만큼 가까이 오면 달아난다, back: 이만큼 멀어져야 돌아온다, rest: 달아난 뒤 쉬는 시간, jump: 달아나는 시간 }
export function critterStep(c,dt,want,dist,ways){
  const step=Number.isFinite(dt)&&dt>0?dt:0,far=dist===null||dist===undefined||!Number.isFinite(dist)?Infinity:dist;
  c.t+=step;
  if(c.state==='sit'){if(far<ways.flee||!want){c.state='jump';c.t=0;}return null;}
  if(c.state==='jump'){if(c.t>=ways.jump){c.state='away';c.t=0;return 'plop';}return null;}
  if(want&&far>ways.back&&c.t>=ways.rest){c.state='sit';c.t=0;return 'rise';}
  return null;
}
const FROG_WAYS=Object.freeze({flee:FROG_FLEE,back:FROG_BACK,rest:FROG_REST,jump:FROG_JUMP});

// ---- 숲의 다람쥐 (14단계 동물과 생태, 2026-12-23) ----
// 맑은 낮에는 두 마리, 맑은 새벽과 저녁에는 한 마리가 숲의 나무 밑에 나와 있다. 밤과 비 오는 때에는 없다(개구리와 반대다:
// 같은 마을에서도 때에 따라 만나는 동물이 다르다). 가까이 가면 나무로 달려가 줄기를 타고 올라가고, 멀어지면 조금 뒤에 나무 밑에 다시 나온다.
// 자리는 세 곳이고 날마다 그 가운데 다른 곳에 나온다(squirrelRank).
// 기록하지 않고 저장하지 않는다. 누를 수 없고 걷기를 막지 않는다. 소리를 내지 않는다. 게임 안의 규칙이다
export const SQUIRREL_MAX=3;
const SQUIRREL_CLEAR=Object.freeze({day:2,dawn:1,dusk:1});
// 겨울에는 다람쥐도 겨울잠을 잔다. 그때 숲에는 박새가 온다(flock.js, 2026-12-26)
export const squirrelCount=(phase,weather='clear',season=null)=>season==='winter'||weather==='rain'?0:(own(SQUIRREL_CLEAR,phase)?SQUIRREL_CLEAR[phase]:0);
// 달아나는 거리 2칸: 숲의 길 한가운데를 걸어 지나가는 것만으로는 놀라지 않고(자리마다 길 가운데선에서 2.2칸 넘게 떨어져 있다),
// 다람쥐 쪽으로 다가가야 달아난다(독립 검토 2026-12-23: 2.3칸에 길 곁 자리였을 때는 지나가기만 해도 늘 달아났다)
export const SQUIRREL_FLEE=2,SQUIRREL_BACK=5,SQUIRREL_REST=12,SQUIRREL_RUN=.8,SQUIRREL_RISE=.5;
export const SQUIRREL_WAYS=Object.freeze({flee:SQUIRREL_FLEE,back:SQUIRREL_BACK,rest:SQUIRREL_REST,jump:SQUIRREL_RUN});
// 앉는 자리와 올라가는 나무(parts.js TREES 의 줄기 자리). 줄기에서 1칸쯤, 주울 거리에서 1.5칸·오늘의 발견 자리에서 2칸 넘게,
// 숲 공터의 도착 자리와 쉼터로 가는 숲길에서 3칸 넘게, 숲의 길 가운데선에서 2.2칸 넘게 떨어져 있다(단위 시험이 본다).
// 기본 방향의 화면에서 제 나무에 가리지 않게 줄기의 동쪽·남쪽에 둔다(카메라를 돌리면 가릴 수 있다)
export const SQUIRREL_SPOTS=Object.freeze([
  {x:-5.8,z:-6,tree:[-7,-6]},{x:-11.2,z:-8.4,tree:[-12,-8]},{x:-2.5,z:-6.2,tree:[-3,-7]},
].map(s=>Object.freeze({...s,tree:Object.freeze(s.tree)})));
// 날마다(한국 날짜) 나오는 자리가 돌아간다. 차례(0 이 먼저)가 나와야 하는 수보다 작은 자리에 나온다
export const critterRank=(i,day,n)=>{const d=Number.isFinite(day)?Math.floor(day):0;return (((i-d)%n)+n)%n;};
export const squirrelRank=(i,day)=>critterRank(i,day,SQUIRREL_MAX);
export const newSquirrel=(sitting=false)=>({state:sitting?'sit':'away',t:sitting?SQUIRREL_RISE:SQUIRREL_REST});
export const squirrelStep=(c,dt,want,dist)=>critterStep(c,dt,want,dist,SQUIRREL_WAYS);

// ---- 숲길의 토끼와 달팽이 (14단계 동물과 생태, 2026-12-23) ----
// 쉼터로 가는 숲길 가장자리에서 때에 따라 다른 동물을 만난다. 맑은 새벽과 저녁에는 토끼 두 마리, 맑은 낮에는 한 마리가 길가에 앉아 있다.
// 비가 오면 토끼는 없고 달팽이 두 마리가 기어 나온다. 맑은 밤에는 둘 다 없다(밤의 숲길에는 반딧불이가 있다).
// 토끼는 가까이 가면 숲 속으로 뛰어 달아나고 멀어지면 조금 뒤에 다시 나온다. 자리 세 곳 가운데 날마다 다른 곳에 나온다(critterRank).
// 달팽이는 달아나지 않고, 밟힐 만큼 가까이 오면 작아져 숨었다가 다시 나온다. 기록하지 않고 저장하지 않는다. 누를 수 없고 걷기를 막지 않는다. 소리를 내지 않는다.
// 자리는 forest.js 의 trailRabbitSpots(), trailSnailSpots(). 게임 안의 규칙이다
export const RABBIT_MAX=3,SNAIL_MAX=2;
const RABBIT_CLEAR=Object.freeze({dawn:2,dusk:2,day:1});
// 눈이 올 때는 토끼가 그대로 나오고 달팽이는 나오지 않는다(2026-12-26. 전에는 눈 속에도 달팽이가 기어 다녔다)
export const rabbitCount=(phase,weather='clear',season=null)=>weather==='rain'&&season!=='winter'?0:(own(RABBIT_CLEAR,phase)?RABBIT_CLEAR[phase]:0);
export const snailCount=(phase,weather='clear',season=null)=>weather==='rain'&&season!=='winter'?SNAIL_MAX:0;
export const rabbitRank=(i,day)=>critterRank(i,day,RABBIT_MAX);
// 달아나는 거리 2.4칸: 길 한가운데를 걸으면 토끼가 옆으로 1.2칸에 있으므로, 2칸 앞까지 다가갔을 때 달아난다.
// 뒤따르는 카메라는 주민 가까이에 있어 몇 칸 앞의 토끼가 작게 보인다. 3.3칸이었을 때는 점처럼 보일 때 달아났다(화면으로 확인)
export const RABBIT_FLEE=2.4,RABBIT_BACK=9,RABBIT_REST=14,RABBIT_RUN=.9,RABBIT_RISE=.5,RABBIT_HOPS=3;
// 화면이 열릴 때는 주민이 이만큼 안에 있는 자리만 비워 둔다(열리자마자 달아나지 않게). 돌아오는 거리(9칸)를 쓰면 쉼터에서 돌아와 서는 자리에서
// 8.5칸인 토끼가 늘 숲 속에서 시작해, 귀갓길에 만나지 못한다(독립 검토 2026-12-23)
export const RABBIT_START=RABBIT_FLEE+1.5;
// 뛰는 높이(칸). 가운데 뜀은 꼭대기에서 길가 덤불(높이 0.55칸까지)보다 높다
export const RABBIT_HOP=.3,RABBIT_LEAP=.65;
export const RABBIT_WAYS=Object.freeze({flee:RABBIT_FLEE,back:RABBIT_BACK,rest:RABBIT_REST,jump:RABBIT_RUN});
export const newRabbit=(sitting=false)=>({state:sitting?'sit':'away',t:sitting?RABBIT_RISE:RABBIT_REST});
export const rabbitStep=(c,dt,want,dist)=>critterStep(c,dt,want,dist,RABBIT_WAYS);
// 달팽이는 주민이 SNAIL_FLEE 칸 안으로 올 때만 숨는다. 숨을 때와 비가 그칠 때는 SNAIL_HIDE 초에 걸쳐 작아져 사라지고, 조금 뒤에 다시 나온다
// 숨는 거리 0.9칸: 길 한가운데(1.35칸)를 지나가면 숨지 않고, 달팽이 쪽 풀 가장자리로 다가가면 숨는다(주민은 중심선에서 1.26칸까지 갈 수 있다).
// 다시 나오는 거리 1.2칸은 길 한가운데까지의 거리보다 짧다: 길로 물러나 지켜보면 다시 나온다
export const SNAIL_FLEE=.9,SNAIL_BACK=1.2,SNAIL_HIDE=.6,SNAIL_RISE=.8,SNAIL_REST=3;
export const SNAIL_WAYS=Object.freeze({flee:SNAIL_FLEE,back:SNAIL_BACK,rest:SNAIL_REST,jump:SNAIL_HIDE});
export const newSnail=(out=false)=>({state:out?'sit':'away',t:out?SNAIL_RISE:SNAIL_REST});
export const snailStep=(c,dt,want,dist)=>critterStep(c,dt,want,dist,SNAIL_WAYS);
