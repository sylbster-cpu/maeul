// 낚은 물고기와 수첩에 같은 외형 자료를 쓴다. 확률·기록·크기 판정과 무관한 미술 자료.
// 주둥이가 +z, 꼬리가 -z. 모든 종의 표시용 길이는 비슷하고 실제 크기는 fishing-view에서 조절한다.
export const FISH_ART=Object.freeze({
  medaka:{body:0x9abeb1,back:0x526f68,belly:0xe8e9cd,fin:0xb4d0b2,depth:.145,width:.105,head:.64,tail:.15,fork:.055,dorsal:.13,style:'silver'},
  crucian:{body:0xb8a467,back:0x6d7149,belly:0xf4e5ae,fin:0x907849,depth:.265,width:.145,head:.84,tail:.24,fork:.065,dorsal:.18,style:'scales'},
  carp:{body:0xd99843,back:0x895633,belly:0xf9dd97,fin:0xb86b3d,depth:.205,width:.145,head:.78,tail:.23,fork:.105,dorsal:.17,style:'scales',barbels:1},
  catfish:{body:0x77726a,back:0x403f40,belly:0xd1c5a9,fin:0x605956,depth:.17,width:.18,head:1.12,tail:.18,fork:.035,dorsal:.105,style:'mottle',barbels:2},
  goby:{body:0xb0a185,back:0x78674f,belly:0xe8dcc0,fin:0x97866c,depth:.15,width:.13,head:1.1,tail:.17,fork:.005,dorsal:.17,style:'mottle'},
  mackerel:{body:0x82b5c1,back:0x346c83,belly:0xe7edf0,fin:0x7298a4,depth:.18,width:.115,head:.72,tail:.23,fork:.14,dorsal:.16,style:'mackerel'},
  porgy:{body:0x9da6b0,back:0x4e5e6e,belly:0xe5e9df,fin:0x586979,depth:.285,width:.15,head:.77,tail:.25,fork:.095,dorsal:.235,style:'bars'},
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const pick=id=>FISH_ART[id]||FISH_ART.medaka;
const colorHex=n=>'#'+n.toString(16).padStart(6,'0');
// 몸 단면: 꼬리 쪽이 가늘고, 어깨가 넓고, 주둥이로 좁아진다.
export function fishSections(id){
  const p=pick(id),out=[];
  const anchors=[[-.49,.20],[-.41,.38],[-.29,.75],[-.12,.98],[.07,1],[.22,.90],[.34,.65*p.head],[.45,.34*p.head],[.5,.13*p.head]];
  for(let i=0;i<anchors.length-1;i++)for(let j=0;j<3;j++){
    const k=j/3,[z,r]=anchors[i],[z2,r2]=anchors[i+1],s=r+(r2-r)*k;
    out.push({z:z+(z2-z)*k,rx:p.width*s,ry:p.depth*s});
  }
  out.push({z:.5,rx:p.width*.13*p.head,ry:p.depth*.13*p.head});
  return out;
}
function shade(T,p,x,y,z){
  const dorsal=clamp(y/p.depth),ventral=clamp(-y/p.depth);
  const c=new T.Color(p.body).lerp(new T.Color(p.back),Math.pow(dorsal,.75)*.94).lerp(new T.Color(p.belly),Math.pow(ventral,.67)*.95);
  let detail=0;
  if(p.style==='mackerel'&&y>p.depth*.22){
    const wave=Math.sin(z*64+y*19+Math.sin(z*19)*1.35);
    if(wave>.20)detail=.64*clamp((y/p.depth-.2)*2);
  }else if(p.style==='bars'){
    detail=.45*Math.pow(Math.max(0,Math.cos(z*37+y*5)),3)*clamp(1+y/p.depth);
  }else if(p.style==='mottle'){
    detail=.39*Math.pow(Math.max(0,Math.sin(z*45+Math.cos(y*39)*2)+.18),2);
  }else if(p.style==='scales'){
    const scales=Math.cos(z*73+Math.sin(y*50)*1.5)*Math.cos(y*70);
    if(scales>.40)c.multiplyScalar(1-.13*scales);
  }
  return c.lerp(new T.Color(p.back),clamp(detail));
}
// 한 몸 재질에 몸통·지느러미·눈·아가미·수염을 합친다. 꼬리만 따로 움직인다.
export function buildFishGeometry(T,id){
  const p=pick(id),body={pos:[],col:[],idx:[]},tail={pos:[],col:[],idx:[]};
  const vertex=(a,x,y,z,c)=>{const i=a.pos.length/3;a.pos.push(x,y,z);a.col.push(c.r,c.g,c.b);return i;};
  function merge(a,geo,c){
    const o=geo.attributes.position,offset=a.pos.length/3;
    for(let i=0;i<o.count;i++)vertex(a,o.getX(i),o.getY(i),o.getZ(i),c);
    if(geo.index)for(const n of geo.index.array)a.idx.push(offset+n);else for(let i=0;i<o.count;i++)a.idx.push(offset+i);
    geo.dispose();
  }
  const rings=fishSections(id),N=24;
  for(const r of rings)for(let j=0;j<N;j++){
    const angle=j*2*Math.PI/N,x=Math.sin(angle)*r.rx,y=Math.cos(angle)*r.ry;
    vertex(body,x,y,r.z,shade(T,p,x,y,r.z));
  }
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<N;j++){
    const a=i*N+j,b=i*N+(j+1)%N,c=a+N,d=b+N;
    body.idx.push(a,c,b,b,c,d);
  }
  const rear=vertex(body,0,0,rings[0].z,new T.Color(p.back)),front=vertex(body,0,0,.505,new T.Color(p.body));
  for(let j=0;j<N;j++){body.idx.push(rear,(j+1)%N,j);const a=(rings.length-1)*N+j,b=(rings.length-1)*N+(j+1)%N;body.idx.push(front,a,b);}
  // 얇은 지느러미: 중심과 바깥 윤곽을 다른 색으로 칠한다. 양면 재질을 사용한다.
  function fin(a,pts,center){
    const dark=new T.Color(p.fin).lerp(new T.Color(p.back),.3),light=new T.Color(p.fin).lerp(new T.Color(p.belly),.28);
    const m=vertex(a,...center,light),start=a.pos.length/3;
    pts.forEach((v,i)=>vertex(a,...v,i%2?dark:light));
    for(let i=0;i<pts.length;i++)a.idx.push(m,start+i,start+(i+1)%pts.length);
  }
  const D=p.depth,d=p.dorsal;
  const dorsal=id==='porgy'||id==='carp'?
    [[0,D*.72,.28],[0,D+d*.5,.16],[0,D+d*.95,.08],[0,D+d*.72,-.02],[0,D+d*.52,-.15],[0,D*.65,-.32]]:
    [[0,D*.72,.23],[0,D+d,.06],[0,D+d*.55,-.05],[0,D*.55,-.23]];
  fin(body,dorsal,[0,D*.96,.015]);
  if(id==='mackerel'||id==='goby')fin(body,[[0,D*.6,-.2],[0,D*.86,-.29],[0,D*.48,-.4]],[0,D*.6,-.3]);
  fin(body,[[0,-D*.6,-.08],[0,-D*.9-.08,-.19],[0,-D*.48,-.38]],[0,-D*.65,-.2]);
  for(const s of [-1,1]){
    fin(body,[[s*p.width*.8,-D*.05,.18],[s*p.width*1.65,-D*.72,-.12],[s*p.width*.70,-D*.53,-.17]],[s*p.width*1.08,-D*.26,.015]);
    fin(body,[[s*p.width*.45,-D*.73,.04],[s*p.width*.95,-D-.035,-.12],[s*p.width*.40,-D*.55,-.18]],[s*p.width*.6,-D*.75,-.08]);
  }
  const tf=p.tail,fork=p.fork;
  fin(tail,[[0,.035,0],[0,tf,-.27],[0,tf*.72,-.36],[0,0,-.36+fork],[0,-tf*.72,-.36],[0,-tf,-.27],[0,-.035,0]],[0,0,-.13]);
  // 눈, 반사광, 입과 아가미는 작은 돌출/곡선이 있어 역광에서도 읽힌다.
  const e=p.depth>.22?.041:.032,ey=p.depth*.23,ez=.31,ex=p.width*.66*p.head;
  function ball(c,x,y,z,sx,sy,sz){const g=new T.SphereGeometry(1,8,6);g.scale(sx,sy,sz);g.translate(x,y,z);merge(body,g,new T.Color(c));}
  function tube(c,pts,r){
    const curve=new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v)));
    merge(body,new T.TubeGeometry(curve,9,r,5,false),new T.Color(c));
  }
  for(const s of [-1,1]){
    ball(0xcdbb88,s*ex,ey,ez,e*.63,e,e);
    ball(0x282724,s*(ex+e*.28),ey+.001,ez+.005,e*.52,e*.67,e*.67);
    ball(0xfff9df,s*(ex+e*.76),ey+e*.25,ez+.016,e*.17,e*.18,e*.18);
    tube(p.back,[[s*p.width*.88,D*.44,.19],[s*p.width*.99,0,.15],[s*p.width*.87,-D*.48,.20]],.0065);
    tube(p.back,[[s*p.width*.13,-D*.03,.503],[s*p.width*.38,-D*.05,.462],[s*p.width*.5,-D*.08,.44]],.006);
    if(p.barbels)for(let j=0;j<p.barbels;j++){
      const long=id==='catfish'?.23:.105;
      tube(p.fin,[[s*p.width*.22,-D*.12,.465],[s*(p.width+.045),-D*.45-j*.038,.42],[s*(p.width+long),-D*.6-j*.046,.35-j*.065]],id==='catfish'?.009:.006);
    }
  }
  function finish(a){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a.pos,3));g.setAttribute('color',new T.Float32BufferAttribute(a.col,3));g.setIndex(a.idx);g.computeVertexNormals();g.computeBoundingSphere();return g;}
  return {body:finish(body),tail:finish(tail),tailZ:-.48};
}

// 결과 카드와 수첩의 물고기 도감 그림. 같은 몸·꼬리 비율과 색을 사용한다.
export function drawFishPortrait(canvas,id){
  const p=pick(id),g=canvas.getContext('2d');if(!g)return;
  const w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);g.save();
  g.translate(w*.56,h*.53);const scale=Math.min(w/1.55,h/.91);g.scale(scale,-scale);
  const sections=fishSections(id),D=p.depth,tf=p.tail;
  const line=pts=>{g.beginPath();pts.forEach((v,i)=>i?g.lineTo(...v):g.moveTo(...v));g.closePath();};
  const fill=(pts,c)=>{line(pts);g.fillStyle=colorHex(c);g.fill();g.strokeStyle=colorHex(p.back);g.lineWidth=.012;g.stroke();};
  g.shadowColor='#354b3f35';g.shadowBlur=4;g.shadowOffsetY=2;
  fill([[-.47,0],[-.75,tf],[-.84,tf*.68],[-.84+p.fork,0],[-.84,-tf*.68],[-.75,-tf]],p.fin);
  g.shadowBlur=0;g.shadowOffsetY=0;
  fill([[.29,D*.7],[.10,D+p.dorsal],[-.06,D+p.dorsal*.75],[-.32,D*.58]],p.fin);
  fill([[.0,-D*.62],[-.15,-D-.08],[-.36,-D*.5]],p.fin);
  const outline=[...sections.map(r=>[r.z,r.ry]),...sections.slice().reverse().map(r=>[r.z,-r.ry])];
  line(outline);const grad=g.createLinearGradient(0,-D,0,D);grad.addColorStop(0,colorHex(p.belly));grad.addColorStop(.46,colorHex(p.body));grad.addColorStop(1,colorHex(p.back));g.fillStyle=grad;g.fill();g.save();g.clip();
  g.strokeStyle=colorHex(p.back);g.lineWidth=.023;g.globalAlpha=.45;
  if(p.style==='mackerel')for(let z=-.45;z<.4;z+=.09){g.beginPath();g.moveTo(z,D);g.quadraticCurveTo(z+.07,D*.5,z+.014,D*.12);g.stroke();}
  else if(p.style==='bars')for(let z=-.34;z<.26;z+=.15){g.beginPath();g.moveTo(z,D);g.lineTo(z+.04,-D*.85);g.stroke();}
  else if(p.style==='mottle'||p.style==='scales'){
    g.lineWidth=.009;for(let j=-2;j<3;j++)for(let i=0;i<9;i++){
      const x=-.38+i*.076+(j%2)*.03,y=j*D*.28;
      g.beginPath();g.ellipse(x,y,p.style==='mottle'?.038:.027,p.style==='mottle'?.023:.038,0,0,p.style==='mottle'?Math.PI*2:Math.PI);p.style==='mottle'?(g.fillStyle=colorHex(p.back),g.fill()):g.stroke();
    }
  }
  g.restore();line(outline);g.strokeStyle=colorHex(p.back);g.lineWidth=.011;g.stroke();
  fill([[.16,-D*.02],[.01,-D*.72],[-.12,-D*.30]],p.fin);
  const circle=(x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=colorHex(c);g.fill();};
  circle(.31,D*.26,.045,0xdacb9c);circle(.316,D*.26,.029,0x272b2b);circle(.326,D*.26+.012,.009,0xffffff);
  g.strokeStyle=colorHex(p.back);g.lineWidth=.012;g.beginPath();g.moveTo(.21,D*.56);g.quadraticCurveTo(.11,0,.22,-D*.48);g.stroke();
  g.beginPath();g.moveTo(.496,-D*.05);g.lineTo(.41,-D*.06);g.stroke();
  if(p.barbels){for(let j=0;j<p.barbels;j++){g.beginPath();g.moveTo(.45,-D*.12);g.quadraticCurveTo(.56,-D*.4,.66,-D*.8-j*.045);g.stroke();}}
  g.restore();
}
