// 자연 관찰 도감풍의 곤충 미술. 로컬 그림판(assets/insect-plates.webp)을 한 번만 불러온다.
// 읽는 중이거나 그림 파일이 실패하면 캔버스 삽화를 즉시 보여 준다.
// 날개 텍스처 또한 여기에서 만든다. 확률·기록·크기 판정과 무관하다.
import { INSECTS } from './village-life-rules.js';

const INK = '#38352c';
const PALETTE = {cabbage:0xeae5cd,swallow:0xd2b158,hopper:0x758a41,cricket:0x76533d,ladybird:0xba4730,beetle:0x387b66,dragonfly:0x5c969b,stag:0x49362b,
  sulphur:0xecd25c,peacock:0x24566a,darter:0xc74a34,comma:0xd07a34};
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// 색을 밝히거나(양수) 어둡게(음수) 한다
function tone(n, k) {
  const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
const E = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
const L = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
const fill = (g, c) => { g.fillStyle = c; g.fill(); };
const stroke = (g, c = INK, w = 1.15) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
// 수채 물감의 옅고 짙은 면과 세밀한 펜 선. 바깥선은 얇게, 넓은 색 면은 단색으로 채우지 않는다.
function wash(g, c, x, y, radius, depth = .40) {
  const grad = g.createRadialGradient(x-radius*.30,y-radius*.35,radius*.02,x,y,radius);
  if (!grad?.addColorStop) { fill(g, hex(c)); return; }
  grad.addColorStop(0,tone(c,.46)); grad.addColorStop(.42,tone(c,.12));
  grad.addColorStop(.75,hex(c));grad.addColorStop(1,tone(c,-depth));fill(g,grad);
}
function noise(seed) { let v=seed>>>0; return () => {v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296;}; }
function grain(g,path,x,y,w,h,n,seed=1) {
  const rand=noise(seed);g.save();path();g.clip();
  for(let i=0;i<n;i++){const a=rand();g.fillStyle=a>.58?'rgba(255,251,225,.21)':'rgba(65,46,25,.10)';
    const r=.22+rand()*.58;E(g,x+rand()*w,y+rand()*h,r,r*.65,rand()*3);g.fill();}
  g.restore();
}
function ellipseWash(g,x,y,rx,ry,c,rot=0,depth=.4){E(g,x,y,rx,ry,rot);wash(g,c,x,y,Math.max(rx,ry),depth);}
function pen(g,pts,c='rgba(67,58,43,.45)',w=.65){L(g,pts);stroke(g,c,w);}
function wingVeins(g,path,root,tips,light=false){
  g.save();path();g.clip();
  const ink=light?'rgba(119,109,84,.52)':'rgba(66,53,29,.66)';
  for(const [x,y] of tips){
    const mx=root[0]+(x-root[0])*.58,my=root[1]+(y-root[1])*.64;
    g.beginPath();g.moveTo(...root);g.quadraticCurveTo(mx,my+2,x,y);stroke(g,ink,.62);
    const dx=x-root[0],dy=y-root[1],branch=[mx+dx*.24-dy*.08,my+dy*.24+dx*.08];
    pen(g,[[mx,my],branch],ink,.45);
  }g.restore();
}
// 왼쪽과 오른쪽에 같은 것을 그린다
const both = (g, draw) => { draw(); g.save(); g.scale(-1, 1); draw(); g.restore(); };
// 길을 따라 안쪽에만 띠를 칠한다(길을 잘라 낸 뒤 굵게 긋는다)
const band = (g, path, c, w) => { g.save(); path(); g.clip(); path(); stroke(g, c, w * 2); g.restore(); };

// ---- 나비: 위에서 본 모습, 머리가 위 ----
function forewing(g) { g.beginPath();g.moveTo(2,-12);g.bezierCurveTo(13,-42,49,-63,77,-52);g.bezierCurveTo(82,-47,70,-22,59,-13);g.bezierCurveTo(43,-2,18,5,3,4);g.closePath(); }
function hindwing(g,tail) {
  g.beginPath();g.moveTo(3,-2);g.bezierCurveTo(26,-8,58,1,61,24);
  g.bezierCurveTo(62,35,55,43,49,43);
  if(tail){g.bezierCurveTo(50,53,47,63,42,69);g.bezierCurveTo(37,65,40,49,33,47);}
  else g.bezierCurveTo(43,49,39,50,33,46);
  g.bezierCurveTo(23,49,13,36,7,23);g.lineTo(3,12);g.closePath();
}
function flyBody(g,c){
  ellipseWash(g,0,12,3.8,20,c);ellipseWash(g,0,-10,5.6,13,c);ellipseWash(g,0,-24,4.5,5,c);
  for(let y=2;y<29;y+=4)pen(g,[[-3,y],[3,y]],'rgba(34,29,21,.48)',.65);
  both(g,()=>{g.beginPath();g.moveTo(2,-28);g.quadraticCurveTo(9,-44,21,-50);stroke(g,hex(c),1);
    ellipseWash(g,21,-50,1.7,2.1,c,-.7);
    for(let i=0;i<11;i++)pen(g,[[4,-20+i*1.7],[6.5,-21+i*1.7]],'rgba(79,65,40,.54)',.5);
    for(let i=0;i<3;i++)pen(g,[[2,-12+i*5],[8,-8+i*6],[11,-4+i*8]],'#695e49',.8);
  });
}
// 흰나비와 노랑나비는 민무늬에 앞날개 끝이 짙고, 호랑나비와 제비나비는 띠와 꼬리가 있다. 제비나비는 바탕이 짙은 청록이다
function butterflyWing(g,id) {
  if(id==='comma')return commaWing(g);
  const white=id==='cabbage'||id==='sulphur',night=id==='peacock',c=PALETTE[id],dark=white?'#665e4e':night?'#16242b':'#3e3628';
  const edge=id==='sulphur'?'#9a8a45':'#968b6c',tip=id==='sulphur'?'#5c4b2a':'#675f51',dot=night?'#7fb4c2':'#d8c080';
  const hind=()=>hindwing(g,!white),fore=()=>forewing(g);
  hind();wash(g,c,24,18,48,.35);if(!white)band(g,hind,dark,6.3);
  else {hind();stroke(g,edge,.85);}
  wingVeins(g,hind,[4,2],[[32,47],[48,43],[60,27],[54,12],[35,3]],white);
  grain(g,hind,0,-5,66,75,280,8);
  if(!white){
    for(const [x,y,r] of [[54,26,3],[49,37,2.8],[34,40,2.8],[22,35,2.7]]){E(g,x,y,r,r*.48,-.65);fill(g,'#799aa3');}
    E(g,12,27,3.3,2.5,-.3);fill(g,'#b4553a');
  }
  fore();wash(g,c,25,-26,59,.31);
  g.save();fore();g.clip();
  if(white){g.beginPath();g.moveTo(55,-65);g.bezierCurveTo(66,-51,64,-35,77,-28);g.lineTo(90,-60);g.closePath();fill(g,tip);
    E(g,45,-27,3.4,3,.3);fill(g,id==='sulphur'?'#5c4b2a':'#6e6250');}
  else{
    // 호랑나비의 짙은 줄무늬와 바깥 띠. 단순한 방사선 대신 폭과 끝이 다른 띠.
    for(const pts of [[[9,-12],[28,-49],[34,-54],[22,-23],[15,-11]],[[18,-10],[46,-59],[54,-60],[37,-32],[27,-13]],[[31,-4],[64,-58],[69,-55],[57,-35],[43,-11]]]){
      L(g,pts);g.closePath();fill(g,dark);
    }
  }g.restore();
  if(!white){band(g,fore,dark,5.8);for(const [x,y] of [[70,-47],[67,-37],[60,-25],[50,-16]]){E(g,x,y,2.5,1.25,-.63);fill(g,dot);}}
  else{fore();stroke(g,edge,.85);}
  wingVeins(g,fore,[4,-7],[[27,-49],[48,-59],[69,-55],[74,-37],[59,-15],[36,-2]],white);
  grain(g,fore,0,-65,84,72,400,43);
}
// 네발나비: 주황 바탕에 짙은 점이 흩어지고, 바깥 테가 넓고 짙다. 들쭉날쭉한 가장자리는 도감 그림판에만 있다(모형은 흰나비의 윤곽을 쓴다)
function commaWing(g){
  const c=PALETTE.comma,dark='#4a3222',hind=()=>hindwing(g,false),fore=()=>forewing(g);
  const spots=(list)=>{for(const [x,y,a,b,t] of list){E(g,x,y,a,b,t);fill(g,dark);}};
  hind();wash(g,c,24,18,48,.35);band(g,hind,'#7a4a28',6.6);wingVeins(g,hind,[4,2],[[32,47],[48,43],[60,27],[54,12],[35,3]],false);
  spots([[22,10,3,2.2,.2],[33,17,2.8,2,-.3],[27,27,2.6,2,.2],[42,24,2.4,1.8,-.5]]);grain(g,hind,0,-5,66,75,280,8);
  fore();wash(g,c,25,-26,59,.31);band(g,fore,'#6a4227',6.6);wingVeins(g,fore,[4,-7],[[27,-49],[48,-59],[69,-55],[74,-37],[59,-15],[36,-2]],false);
  spots([[22,-24,3,4.2,-.6],[33,-33,3.2,4.6,-.6],[47,-46,4.4,5.4,-.7],[40,-20,3,2.6,0],[52,-28,3,2.6,0],[30,-12,2.6,2.2,0]]);grain(g,fore,0,-65,84,72,400,43);
}
function comma(g){g.translate(0,2);g.scale(.94,.94);both(g,()=>butterflyWing(g,'comma'));flyBody(g,0x5e4128);}
function cabbage(g){g.translate(0,2);g.scale(.89,.89);both(g,()=>butterflyWing(g,'cabbage'));flyBody(g,0x756d55);}
function swallow(g){g.translate(0,-2);both(g,()=>butterflyWing(g,'swallow'));flyBody(g,0x3b3329);}
function sulphur(g){g.translate(0,2);g.scale(.92,.92);both(g,()=>butterflyWing(g,'sulphur'));flyBody(g,0x7d7343);}
function peacock(g){g.translate(0,-2);both(g,()=>butterflyWing(g,'peacock'));flyBody(g,0x20282b);}

// ---- 뛰는 곤충: 옆에서 본 모습, 머리가 오른쪽 ----
function legs(g,c,list){for(const pts of list){L(g,pts);stroke(g,c,1.9);for(const [x,y] of pts.slice(1,-1)){E(g,x,y,1.25,1.1);fill(g,c);}const [x,y]=pts.at(-1),[px,py]=pts.at(-2);pen(g,[[x,y],[x+(x-px)*.14,y+(y-py)*.14]],c,.75);}}
function hopper(g, c) {
  g.translate(4, 6);
  const body = hex(c), deep = tone(c, -0.55), light = tone(c, 0.21);
  E(g, -4, 34, 64, 6); fill(g, 'rgba(74,56,43,.055)');
  legs(g, deep, [[[24, 8], [30, 24], [40, 27]], [[10, 10], [8, 26], [18, 29]]]);
  g.beginPath(); g.moveTo(-74, 2); g.quadraticCurveTo(-30, -17, 12, -14); g.lineTo(12, 12); g.quadraticCurveTo(-30, 15, -74, 2); g.closePath(); wash(g,c,0,0,65); stroke(g, deep, 1);
  for (const x of [-52, -38, -24, -10]) { L(g, [[x, -7 - (x + 60) * 0.06], [x - 2, 9]]); stroke(g, deep, 1.4); }
  g.beginPath(); g.moveTo(10, -15); g.quadraticCurveTo(-34, -30, -84, -7); g.quadraticCurveTo(-34, -9, 10, -5); g.closePath(); wash(g,c,-36,-17,54); stroke(g, deep, .9);
  for(let i=0;i<8;i++){let x=-70+i*9;pen(g,[[x,-12],[x+20,-15],[Math.min(8,x+38),-9]],'rgba(57,62,29,.32)',.65);}
  E(g,22,-2,17,15);wash(g,c,22,-2,18);stroke(g,deep,1);
  E(g,44,-3,13,15.5);wash(g,c,44,-3,16);stroke(g,deep,1);
  ellipseWash(g,48,-10,3.1,3.8,0x383b27);
  both2(g, [[49, -18], [70, -40]], [[46, -18], [60, -46]], deep);
  // 뒷다리: 굵은 넓적다리와 가는 종아리
  E(g,-15,-18,28,8.5,.82);wash(g,c,-15,-18,30);stroke(g,deep,1);
  pen(g,[[-33,-35],[-18,-18],[1,2]],light,1);
  L(g, [[-34, -39], [-55, 24], [-68, 27]]); stroke(g, deep, 3.4);
}
function both2(g, a, b, c) { L(g, a); stroke(g, c, 1.8); L(g, b); stroke(g, c, 1.8); }
function cricket(g, c) {
  g.translate(0, 8);
  const body = hex(c), deep = tone(c, -0.58), light = tone(c, 0.22);
  E(g, -2, 30, 60, 6); fill(g, 'rgba(74,56,43,.055)');
  legs(g, deep, [[[22, 8], [28, 22], [38, 25]], [[6, 10], [4, 24], [14, 27]]]);
  // 꼬리의 두 가닥
  both2(g, [[-48, 0], [-80, -10]], [[-48, 4], [-80, 12]], deep);
  E(g, -10, 1, 42, 14.5); wash(g,c,0,0,65); stroke(g, deep, 1);
  g.save(); E(g, -10, 1, 42, 14.5); g.clip(); E(g, -18, -10, 36, 11); fill(g, deep); for (const x of [-40, -28, -16, -4]) { L(g, [[x, -16], [x + 8, 0]]); stroke(g, light, 1.3); } g.restore();
  E(g, 34, 0, 15, 15); fill(g, tone(c, -0.18)); stroke(g, deep, 2);
  ellipseWash(g,39,-6,3.0,3.7,0x302b25);
  // 몸보다 긴 더듬이
  g.beginPath(); g.moveTo(42, -13); g.quadraticCurveTo(64, -40, 88, -34); stroke(g, deep, 1.7);
  g.beginPath(); g.moveTo(38, -14); g.quadraticCurveTo(10, -52, -52, -44); stroke(g, deep, 1.7);
  E(g,-20,-9,25,8,.66);wash(g,c,-20,-9,25);stroke(g,deep,1);
  pen(g,[[-38,-23],[-19,-9],[-1,6]],light,.8);
  L(g, [[-39, -25], [-46, 22], [-58, 25]]); stroke(g, deep, 3.2);
}

// ---- 기는 곤충과 잠자리: 위에서 본 모습, 머리가 위 ----
function ladybird(g, c) {
  g.translate(0, -1);
  const dark = '#302d25';
  E(g, 3, 12, 46, 46); fill(g, 'rgba(74,56,43,.055)');
  both(g, () => legs(g, dark, [[[28,-14],[48,-24]],[[33,8],[54,10]],[[24,32],[46,44]]]));
  E(g, 0, -45, 12, 8); fill(g, dark);
  both(g, () => { L(g, [[5, -51], [12, -60]]); stroke(g, dark, 1.8); });
  E(g, 0, -33, 27, 14); fill(g, dark);
  both(g, () => { E(g, 15, -36, 5.4, 4.2, -0.3); fill(g, '#f7f1e2'); });
  E(g,0,7,36,42);wash(g,c,0,7,43,.53);stroke(g,tone(c,-.47),1);
  g.save(); E(g,0,7,36,42);g.clip();
  L(g, [[0, -40], [0, 54]]); stroke(g, tone(c, -0.45), 2);
  E(g, 0, -22, 7.5, 7.5); fill(g, dark);
  both(g, () => { for (const [x, y, r] of [[17,-8,6.7],[21,17,6.4],[9,34,5.4]]) { E(g, x, y, r, r); fill(g, dark); } });
  E(g,-15,-11,6,15,.4);fill(g,'rgba(255,250,218,.12)');
  g.restore();
}
function beetle(g, c) {
  g.translate(0, 1); g.scale(0.88, 0.88);
  const dark = '#273e35', warm = '#ae6336';
  const shell = () => { g.beginPath(); g.moveTo(0, -38); g.bezierCurveTo(27, -40, 29, -8, 25, 14); g.bezierCurveTo(21, 44, 8, 62, 0, 68); g.bezierCurveTo(-8, 62, -21, 44, -25, 14); g.bezierCurveTo(-29, -8, -27, -40, 0, -38); g.closePath(); };
  const neck = () => { g.beginPath(); g.moveTo(-17, -56); g.quadraticCurveTo(0, -61, 17, -56); g.quadraticCurveTo(27, -46, 25, -37); g.lineTo(-25, -37); g.quadraticCurveTo(-27, -46, -17, -56); g.closePath(); };
  E(g, 3, 10, 30, 58); fill(g, 'rgba(74,56,43,.055)');
  both(g, () => legs(g, dark, [[[22, -42], [40, -54], [46, -48]], [[26, -4], [46, -6], [52, 6]], [[22, 26], [40, 36], [42, 52]]]));
  E(g, 0, -60, 13, 8); fill(g, tone(c, -0.25)); both(g, () => { E(g, 11, -61, 4.2, 4.6); fill(g, INK); L(g, [[6, -66], [15, -76]]); stroke(g, dark, 1.8); });
  neck();wash(g,c,0,-43,28,.52);shell();wash(g,c,0,5,55,.60);
  // 등을 따라 내려가는 붉은 줄 둘
  g.save(); shell(); g.clip(); both(g, () => { g.beginPath(); g.moveTo(11, -38); g.bezierCurveTo(15, -6, 13, 30, 4, 60); stroke(g,warm,4); }); E(g,-11,-8,4,26,.12);fill(g,'rgba(194,232,187,.14)'); g.restore();
  g.save(); neck(); g.clip(); both(g, () => { L(g, [[10, -60], [11, -36]]); stroke(g,warm,4); }); g.restore();
  L(g, [[0, -37], [0, 66]]); stroke(g, tone(c, -0.45), 1.8);
  neck(); stroke(g, tone(c, -0.45), 2); shell(); stroke(g, tone(c, -0.45), 2);
}
function dragonWing(g){
  for(const [root,tip,bulge] of [[[3,-14],[88,-30],-13],[[3,-3],[82,17],16]]){
    const [rx,ry]=root,[tx,ty]=tip;
    const path=()=>{g.beginPath();g.moveTo(rx,ry);g.bezierCurveTo(23,ry+bulge,tx-13,ty-10,tx,ty);g.bezierCurveTo(tx+2,ty+8,32,ry+13,rx,ry);g.closePath();};
    path();fill(g,'rgba(231,239,229,.78)');stroke(g,'#8d9d94',.65);
    g.save();path();g.clip();pen(g,[root,[tx*.56,(ry+ty)*.5],tip],'#778b82',.8);
    for(let i=0;i<14;i++){const k=(i+1)/15,x=rx+(tx-rx)*k,y=ry+(ty-ry)*k;
      pen(g,[[x-4,y-11],[x,y],[x+4,y+11]],'rgba(104,126,114,.52)',.45);
      pen(g,[[x-4,y-5],[x+5,y-5]],'rgba(104,126,114,.4)',.38);
    }g.restore();
    E(g,tx-9,ty-2,4,1.7,bulge<0?-.2:.25);fill(g,'#525a4d');
  }
}
function dragonfly(g,c,head=0x54675b,eye=0x556c63){
  g.translate(0,-8);both(g,()=>dragonWing(g));
  g.beginPath();g.moveTo(-4,-2);g.lineTo(4,-2);g.lineTo(2.1,72);g.quadraticCurveTo(0,78,-2.1,72);g.closePath();wash(g,c,0,30,42,.55);stroke(g,tone(c,-.6),.85);
  for(let y=5;y<73;y+=8){pen(g,[[-3,y],[3,y]],tone(c,-.49),.95);pen(g,[[-1.5,y+1],[1,y+5]],tone(c,.36),.65);}
  ellipseWash(g,0,-13,8,14,c);ellipseWash(g,0,-29,7,5,head);
  both(g,()=>{for(let i=0;i<3;i++)pen(g,[[4,-19+i*5],[10,-13+i*7],[12,-7+i*7]],'#4e5441',.85);
    ellipseWash(g,5.8,-30.5,5.2,6,eye);E(g,7,-32,1.4,1.5);fill(g,'rgba(240,243,212,.34)');});
}
function stag(g, c) {
  g.translate(0, 5); g.scale(0.9, 0.9);
  const deep = tone(c, -0.5), dark = tone(c, -0.3);
  E(g, 3, 20, 36, 50); fill(g, 'rgba(74,56,43,.055)');
  both(g, () => legs(g, deep, [[[28, -14], [50, -26], [58, -14]], [[30, 16], [54, 14], [62, 28]], [[25, 44], [44, 55], [48, 70]]]));
  // 큰 턱: 안으로 굽고 안쪽에 작은 가지가 있다
  both(g, () => { g.beginPath(); g.moveTo(11, -40); g.quadraticCurveTo(38, -58, 15, -79); stroke(g, deep, 7.5); L(g, [[26, -60], [15, -61]]); stroke(g, deep, 5); });
  both(g, () => { L(g, [[17, -38], [28, -47], [35, -44]]); stroke(g, deep, 1.8); });
  E(g, 0, -33, 22, 11.5); fill(g, dark); stroke(g, deep, 2);
  both(g, () => { E(g, 17, -36, 3, 3.4); fill(g, INK); });
  E(g, 0, -14, 32, 13.5); wash(g,c,0,0,43,.6);stroke(g,deep,1);
  E(g, 0, 27, 30, 39); wash(g,c,0,0,43,.6);stroke(g,deep,1);
  g.save(); E(g, 0, 27, 30, 39); g.clip(); L(g, [[0, -14], [0, 68]]); stroke(g, deep, 2); E(g,-13,12,4,22,.14);fill(g,'rgba(244,209,150,.14)'); g.restore();
}

const darter = (g, c) => dragonfly(g, c, 0x8c4f33, 0x7a3527);
const DRAW = { cabbage, swallow, hopper, cricket, ladybird, beetle, dragonfly, stag, sulphur, peacock, darter, comma };
export const INSECT_ART_IDS = Object.freeze(Object.keys(DRAW));
// 그림 파일은 둘이다. 한 칸은 512×384 픽셀이고, 칸의 차례는 ids 와 같다.
// 첫 파일(4열×2행)은 늘 있는 여덟 종, 둘째 파일(4열×1행)은 철 따라 오는 네 종이다(2026-12-24, 네발나비 2026-12-26).
// 둘째 파일은 첫 파일의 세 칸(흰나비, 호랑나비, 잠자리)에서 빛깔을 바꿔 만들었다(네발나비는 흰나비에 점을 더했다. tools/insect-guest-plates.mjs)
export const INSECT_PLATE_URL = new URL('../assets/insect-plates.webp', import.meta.url).href;
export const INSECT_GUEST_PLATE_URL = new URL('../assets/insect-guest-plates.webp', import.meta.url).href;
const PLATES = [
  { url: INSECT_PLATE_URL, cols: 4, width: 2048, height: 768, ids: INSECT_ART_IDS.slice(0, 8), image: null, promise: null },
  { url: INSECT_GUEST_PLATE_URL, cols: 4, width: 2048, height: 384, ids: ['sulphur', 'peacock', 'darter', 'comma'], image: null, promise: null }, // 칸 차례대로 적는다. 종을 더하면 그림판에 칸을 더한 뒤 여기에 적는다(적지 않은 종은 캔버스 삽화로 남는다)
];
const plateOf = (id) => PLATES.find((p) => p.ids.includes(id)) || null;
const portraitIds=new WeakMap();
function loadPlate(plate){
  if(plate.promise)return plate.promise;
  if(typeof Image==='undefined')return null;
  plate.promise=new Promise(resolve=>{
    const img=new Image();img.onload=()=>{if(img.naturalWidth===plate.width&&img.naturalHeight===plate.height)plate.image=img;resolve(plate.image);};
    // 읽지 못했으면 다음에 그릴 때 다시 받아 본다(그림판이 둘이라 한쪽만 실패하면 도감 그림과 캔버스 삽화가 섞여 보인다. 독립 검토 2026-12-24)
    img.onerror=()=>{plate.promise=null;resolve(null);};img.src=plate.url;
  });
  return plate.promise;
}
function paintPlate(canvas,id,plate){
  const img=plate.image;
  if(!img||portraitIds.get(canvas)!==id)return;
  const idx=plate.ids.indexOf(id),g=canvas.getContext('2d');
  if(!g||idx<0)return;
  const w=canvas.width,h=canvas.height,r=Math.min(w,h)*.12;
  g.clearRect(0,0,w,h);g.save();g.beginPath();g.moveTo(r,0);g.arcTo(w,0,w,h,r);g.arcTo(w,h,0,h,r);g.arcTo(0,h,0,0,r);g.arcTo(0,0,w,0,r);g.closePath();g.clip();
  g.drawImage(img,idx%plate.cols*512,Math.floor(idx/plate.cols)*384,512,384,0,0,w,h);g.restore();
  if(canvas.dataset)canvas.dataset.portraitArt='naturalist';
}

// 캔버스에 그 종의 그림을 그린다. 모르는 종이거나 캔버스를 쓸 수 없으면 아무것도 그리지 않고 false
export function drawInsectPortrait(canvas, id) {
  const sp = INSECTS.find((s) => s.id === id), draw = DRAW[id];
  const g = canvas?.getContext?.('2d');
  if (!sp || !draw || !g) return false;
  portraitIds.set(canvas,id);
  const plate=plateOf(id);
  if(plate?.image){paintPlate(canvas,id,plate);return true;}
  if(canvas.dataset)canvas.dataset.portraitArt='fallback';
  const w = canvas.width, h = canvas.height, r = Math.min(w, h) * 0.12;
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.closePath();
  g.clip();
  const paper=g.createLinearGradient(0,0,w,h);
  if(paper?.addColorStop){paper.addColorStop(0,'#fbf7eb');paper.addColorStop(.5,'#f6f1e3');paper.addColorStop(1,'#eee7d4');fill(g,paper);}else fill(g,'#f6f1e3');
  // 작은 종이가 오래된 자연 관찰 스케치북처럼 느껴지되, 카드의 그림을 압도하지 않는다.
  const rand=noise(721);
  for(let i=0;i<Math.min(1200,w*h/22);i++){g.fillStyle=rand()>.55?'rgba(156,136,97,.10)':'rgba(255,255,255,.32)';g.fillRect(rand()*w,rand()*h,.5+rand(),.5+rand());}
  g.translate(w / 2, h / 2);
  const s = Math.min(w / 200, h / 170);
  g.scale(s, s);
  g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g, PALETTE[id]);
  g.restore();
  if(plate)loadPlate(plate)?.then(()=>paintPlate(canvas,id,plate));
  return true;
}

// 오른쪽 한 쪽 날개의 투명 질감. 월드 모형과 도감의 색·무늬가 일치한다.
// 좌우 뒤집기는 3D 모형에서 하며, 곤충 종류 외의 저장 데이터는 받지 않는다.
export function drawInsectWing(canvas,id){
  const g=canvas?.getContext?.('2d');if(!g||!['cabbage','swallow','dragonfly','flight','sulphur','peacock','darter','comma'].includes(id))return false;
  const w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);g.save();
  g.scale(w/92,h/164);g.translate(0,82);g.lineCap='round';g.lineJoin='round';
  if(id==='dragonfly'||id==='darter')dragonWing(g);
  else if(id==='flight'){
    g.beginPath();g.moveTo(1,0);g.bezierCurveTo(19,-25,71,-23,83,-2);g.bezierCurveTo(81,16,22,45,1,0);g.closePath();fill(g,'rgba(228,223,185,.72)');stroke(g,'#949176',.8);
    for(const [x,y] of [[28,-12],[50,-15],[80,-2],[69,13],[43,25]])pen(g,[[1,0],[x*.5,y*.55],[x,y]],'#a39a75',.8);
  } else butterflyWing(g,id);
  g.restore();return true;
}
