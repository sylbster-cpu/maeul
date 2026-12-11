// 낚시의 그림만 제어하는 값. 입질, 판정, 기록에 관여하지 않는다.
function clamp(v,a=0,b=1){return Math.max(a,Math.min(b,v));}
function smooth(v){const x=clamp(v);return x*x*(3-2*x);}
export function reelPose(weight,holding){const w=clamp(weight);return {brace:.72+.16*w+(holding?.12:0),effort:(.35+.65*w)*(holding?1:.55)};}
export function rodPose(brace){const k=clamp(brace);return {x:.36-.34*k,y:.80+.025*k,z:.24-.14*k,left:smooth((k-.43)/.43)};}
export function receiveBlend(k){return smooth((k-.79)/.20);}
export function catchDisplayOffset(hold,weight,calm=false){const w=clamp(weight);if(calm||hold<=0)return {y:0,z:0};const settle=smooth(hold/.32),pride=smooth((hold-.23)/.35);return {y:-(.015+.035*w)*settle+(.065-.04*w)*pride,z:.022*pride};}
