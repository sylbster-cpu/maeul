// 작은 화면을 위한 수확·공방 삽화. 고정된 도형만 이미지로 그린다.
const drawings={
  apple:'<path fill="#dd5840" d="M32 19C7 4 3 41 21 54Q26 57 32 54Q40 58 45 53C62 36 55 7 32 19Z"/><path d="M32 21Q33 10 27 6"/><path fill="#78a34b" d="M32 16Q34 3 49 6Q43 18 32 16"/><path stroke="#ffd7a2" stroke-width="5" d="M18 33Q17 27 22 25"/>',
  honey:'<path fill="#faad34" d="M19 16H45V22Q53 25 52 37L49 52Q48 56 40 56H24Q15 56 14 51L12 35Q12 26 19 22Z"/><rect fill="#ba7442" x="16" y="9" width="32" height="10" rx="3"/><path fill="#fff0bb" d="M13 32H51L50 46H14Z"/><path fill="#ef9024" d="M32 29Q20 42 32 44Q44 42 32 29Z"/>',
  wool:'<path fill="#fff4da" d="M15 49Q3 47 8 33Q2 18 17 17Q23 5 34 12Q50 6 51 23Q63 26 55 39Q57 53 43 51Q32 61 24 52Z"/><path stroke="#bd9966" d="M21 26Q22 19 30 21M38 42Q44 44 44 37"/><path fill="#cc645a" d="M27 12L36 11L39 54L30 55Z"/>',
  crystal:'<path fill="#61bfc1" d="M7 29L13 17L30 32L35 52L16 51Z"/><path fill="#9edee6" d="M21 20L35 4L49 21L40 55L25 55Z"/><path d="M21 20L35 26L49 21M35 26L32 55"/><path fill="#59a5bd" d="M39 41L52 28L57 38L49 53L38 55Z"/>',
  pearl:'<path fill="#f2b7a1" d="M7 32L16 48L31 56L47 49L57 32Q50 26 42 33Q32 26 22 33Q12 26 7 32Z"/><circle fill="#fff8e6" cx="32" cy="25" r="16"/><path stroke="#c6cad9" stroke-width="4" d="M40 28Q39 34 32 34"/><path d="M22 42L27 48M42 42L37 48"/>',
  pie:'<path fill="#a7502e" d="M6 31H58L50 48Q32 57 14 48Z"/><ellipse fill="#be5031" cx="32" cy="30" rx="26" ry="13"/><path stroke="#ffca64" stroke-width="5" d="M13 28L34 40M23 21L47 36M37 20L52 29M12 32L31 21M22 38L46 24M34 40L53 30"/><ellipse stroke="#e6993a" stroke-width="4" cx="32" cy="30" rx="25" ry="12"/><path d="M23 13Q18 9 24 5M36 12Q31 8 37 4"/>',
  cloth:'<path fill="#348c83" d="M9 19L39 9L56 22L52 48L20 56L8 43Z"/><path fill="#79c1a8" d="M9 19L29 33L56 22L52 43L23 53Z"/><path stroke="#ffdda0" stroke-width="5" d="M14 30L25 41L53 31"/><path d="M18 51L17 56M25 54L24 59M33 52L33 57M41 50L42 55"/>',
  lamp:'<path fill="#ffe48b" d="M19 20Q1 38 19 49L45 49Q62 38 45 20Z"/><path fill="#458c89" d="M15 20L24 12H40L49 20ZM15 54L21 48H43L49 54Z"/><path d="M26 12Q32 -3 38 12M22 22Q13 35 23 46M42 22Q51 35 41 46"/><path fill="#fffbe3" d="M32 24L36 32L41 35L35 38L32 44L29 38L23 35L28 32Z"/>',
  basket:'<path d="M16 32C16 0 48 0 48 32" stroke-width="6"/><path fill="#d99647" d="M6 26H58L49 52H15Z"/><path d="M12 35H52M15 44H49M22 28L25 51M42 28L39 51"/><rect fill="#ffe197" x="5" y="23" width="54" height="8" rx="3"/>',
  rope:'<path stroke="#b6793b" stroke-width="8" d="M49 51C24 43 5 15 29 12C57 5 64 52 30 49C-1 48 7 9 37 23Q46 28 34 42L17 55"/><path stroke="#ffe09a" d="M18 18L24 20M36 9L36 14M51 27L56 26M24 45L26 51M10 31L16 32"/>',
  shears:'<path fill="#d1e1d9" d="M26 35L57 8Q57 19 32 39L52 54Q42 56 21 41Z"/><circle fill="#d7624c" cx="16" cy="26" r="9"/><circle fill="#d7624c" cx="14" cy="46" r="9"/><circle fill="#ffca64" cx="28" cy="36" r="3"/>',
  dipper:'<path stroke="#a26638" stroke-width="6" d="M10 54L41 22"/><path fill="#ec9e2d" d="M27 18L44 6L58 20L46 36Z"/><path d="M32 15L49 31M38 11L54 26"/><path fill="#ffba39" d="M48 38Q38 51 48 52Q58 51 48 38Z"/>',
};
const urls={};
export function icon(key){
  if(!urls[key]){
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="#61422e" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+drawings[key]+'</svg>';
    urls[key]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  }
  const img=document.createElement('img');img.alt='';img.src=urls[key];img.dataset.icon=key;
  return img;
}

export const storyStyle=`
#year-panel .errand{border-radius:13px;background:#e8f0df;border:1px solid #bfd0af;padding:8px;margin:0 0 9px;display:grid;grid-template-columns:42px 1fr;align-items:center;gap:4px 7px;font-size:14px}
#year-panel .errand img,#year-panel .letter img{width:42px;height:42px}
#year-panel .errand button{grid-column:1/-1;background:#285b4c;color:white;box-shadow:none;text-align:center;padding:5px}
#year-panel .errand button:enabled:hover{background:#396e56}
#year-panel .errand small{color:#43523a}
#year-panel .tiles .requested{background:#fff1c8;border:2px solid #937037}
#year-panel .recipes{grid-template-columns:1fr}
#year-panel .recipes button{display:grid;grid-template-columns:1fr 52px;gap:0 6px;align-items:center}
#year-panel .recipes button>small{grid-column:1}
#year-panel .recipes button>img{grid-column:2;grid-row:1/5;width:48px;height:48px}
#year-panel .ingredients{display:flex;gap:4px;align-items:center;flex-wrap:wrap;font-size:12px;margin-top:4px}
#year-panel .ingredients span{display:inline-flex;align-items:center;background:#f4ecd7;border-radius:8px;padding:2px 5px;gap:3px}
#year-panel .ingredients img{width:23px;height:23px}
#year-panel .result{display:flex;gap:8px;align-items:center;background:#fcf0ca;border:1px solid #e2c689;border-radius:14px;margin-bottom:9px;padding:7px;font-size:14px}
#year-panel .sequence{display:flex;align-items:center;flex:none;position:relative;isolation:isolate;border-radius:10px;background:#fffaf0;padding:4px}
#year-panel .sequence img{width:28px;height:28px}
#year-panel .sequence img:last-child{width:40px;height:40px}
#year-panel .mix img:last-child{border-radius:50%;background:radial-gradient(#fff9d8 45%,#ffdd8a 67%,transparent 70%)}
#year-panel .mix span{color:#865728;font-weight:800}
#year-panel .sequence.gather{width:58px;height:44px}
#year-panel .gather img{position:absolute;left:3px;top:1px}
#year-panel .gather img:last-child{left:21px;top:8px}
#year-panel .gathered{display:flex;align-items:center;justify-content:space-between;gap:4px}
#year-panel .gathered .care-heading{display:block}
#year-panel .gathered .result{padding:1px 3px;font-size:12px;margin:0 0 3px;gap:3px}
#year-panel .gathered .result small{display:none}
#year-panel .gathered .sequence{zoom:.65}
#year-panel .letter{background:#fff5dc;border:1px solid #e1c995;border-radius:12px;padding:8px;margin:7px 0;display:grid;grid-template-columns:42px 1fr;align-items:center;gap:8px;font-size:14px}
#year-panel .letter p{margin:3px 0 0}
#year-panel .letter small{color:#725430}
#year-panel .festival{position:relative;border-radius:12px;background:var(--sky);padding:8px 10px;margin-bottom:8px;overflow:hidden}
#year-panel .festival strong{display:block;font-size:17px}
#year-panel .festival small{color:#34473f}
#year-panel .festival.lit{box-shadow:inset 0 0 0 2px #c38124}
#year-panel .festival.lit:before{content:"";display:block;height:9px;background:repeating-linear-gradient(90deg,#bd4b43 0 9px,transparent 9px 15px,#287862 15px 24px,transparent 24px 30px,#dd9d31 30px 39px,transparent 39px 45px);margin:0 0 5px}
@keyframes year-pluck{0%{transform:translate(0,-8px) rotate(-25deg)}65%{transform:translate(21px,14px) rotate(30deg)}100%{transform:translate(12px,6px)}}
@keyframes year-pour{0%{transform:rotate(-30deg)}50%{transform:translate(9px,-3px) rotate(25deg)}100%{transform:rotate(0)}}
@keyframes year-snip{0%,60%{transform:translateX(-3px) rotate(-15deg)}30%,85%{transform:translateX(12px) rotate(15deg)}}
@keyframes year-combine{0%{transform:translateY(-5px)}70%{opacity:.2;transform:translate(22px,3px) scale(.6)}}
@keyframes year-unfold{0%,35%{transform:scale(.55) rotate(-9deg);opacity:.45}80%{transform:scale(1.12) rotate(5deg)}}
@keyframes year-steam{from{opacity:0;transform:translateY(6px)}35%{opacity:1}to{opacity:0;transform:translateY(-6px)}}
@keyframes year-weave{0%,30%{clip-path:inset(0 0 80%);opacity:.5}85%,100%{clip-path:inset(0)}}
@keyframes year-glow{0%,35%{filter:brightness(.8)}68%{filter:brightness(1.35) drop-shadow(0 0 4px #ffba36)}100%{filter:none}}
@keyframes year-coil{0%,30%{transform:rotate(-100deg) scale(.45)}80%{transform:rotate(8deg) scale(1.1)}}
@media(prefers-reduced-motion:no-preference){
 #year-panel .motion .sequence[data-work=orchard] img:first-child{animation:year-pluck .7s ease-out both}
 #year-panel .motion .sequence[data-work=hive] img:first-child{animation:year-pour .85s ease-in-out}
 #year-panel .motion .sequence[data-work=ranch] img:first-child{animation:year-snip .7s ease-out}
 #year-panel .motion .mix img:not(:last-child){animation:year-combine .8s ease-in-out}
 #year-panel .motion .sequence img:last-child{animation:year-unfold .9s ease-out}
 #year-panel .motion [data-work=pie]::after{content:"";pointer-events:none;position:absolute;right:20px;top:4px;width:7px;height:10px;border:solid #b56c35;border-width:0 2px;border-radius:45%;animation:year-steam .75s .42s ease-out both}
 #year-panel .motion .sequence:is([data-work=cloth],[data-work=basket]) img:last-child{animation-name:year-weave}
 #year-panel .motion .sequence[data-work=lamp] img:last-child{animation-name:year-glow}
 #year-panel .motion .sequence[data-work=rope] img:last-child{animation-name:year-coil}
}
@media(min-width:560px) and (max-height:470px){
 #year-panel .errand{grid-template-columns:40px 1fr minmax(120px,32%)}
 #year-panel .errand button{grid-column:3}
 #year-panel .recipes{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;
