// 마을: 동화풍 주민 디자인 1차. Three.js r170. 움직일 수 있는 3D 미술 원본.
// 게임의 이동, 충돌, 저장, 통신과 독립. THREE를 주입하며 외부 파일을 불러오지 않는다.
// 해를 등지고 서도 얼굴이 읽히게 제 빛깔을 조금 더한다(2026-12-24 사용자 화면: 연못 쪽을 보면 머리카락 그늘에 얼굴이 어두웠다)
export const FACE_FILL=.18;
function faceFill(material){
  material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*${FACE_FILL.toFixed(3)};`);};
  material.customProgramCacheKey=()=>'villager-fill';
}
// rodHands: 낚싯대를 감싸 쥐는 손을 함께 만들지. 평소에는 보이지 않게 줄여 두지만 늘 그려져 한 사람 삼각형의 30%(7,522 가운데 2,280)였다.
// look: 마을 주민의 머리와 눈매(2026-12-26 사용자가 올린 디자인). null 은 나와 친구의 뻗친 머리다.
//   braids 단이(양 갈래로 땋은 머리, 웃는 눈, 주근깨), short 해솔(짧게 뻗친 머리), curls 보름(풍성한 곱슬머리, 반쯤 감은 눈)
//   braids 와 short 는 모자를 쓴다. 모자를 뚫고 나올 윗머리를 만들지 않는다
// 낚시하지 않는 사람(친구, 주민, 쉼터·섬·그늘숲의 나)은 만들지 않는다(2026-12-26)
export function buildVillager(T, {coat=0xe5ad45,rodHands=true,look=null}={}) {
  const hat=look==='braids'||look==='short';
  const root=new T.Group(); root.name='VillagerArt';
  const bones=[], rest=[], ids={};
  function joint(name,x,y,z,parent=null){
    const b=new T.Bone(); b.name=name;
    const p=new T.Vector3(x,y,z); b.position.copy(parent===null?p:p.clone().sub(rest[parent]));
    if(parent!==null)bones[parent].add(b); bones.push(b);rest.push(p);ids[name]=bones.length-1;return bones.length-1;
  }
  const hip=joint('hips',0,.52,0),chest=joint('chest',0,.79,0,hip),head=joint('head',0,1.17,0,chest);
  const limb={};
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    const a=joint('arm'+n,s*.268,1.035,0,chest),e=joint('elbow'+n,s*.355,.79,.008,a),h=joint('hand'+n,s*.382,.625,.018,e);
    const l=joint('leg'+n,s*.123,.53,0,hip),k=joint('knee'+n,s*.128,.315,0,l),f=joint('foot'+n,s*.13,.14,.025,k);
    // 일반 손과 낚싯대 전용 손을 같은 스킨 메시 안에 보관한다.
    const open=joint('openHand'+n,s*.382,.625,.018,h),closed=joint('rodHand'+n,s*.382,.625,.018,h);
    limb[n]={a,e,h,l,k,f,open,closed};
  }
  const grip=joint('gripR',.382,.567,.076,limb.R.h),gripL=joint('gripL',-.382,.567,.076,limb.L.h);
  const tag=joint('nameAnchor',0,2.00,0,head);
  // 얼굴도 같은 스킨 메시 안에서 움직인다. 눈과 반짝임은 하나의 관절에 묶는다.
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    joint('eye'+n,s*.141,1.478,.337,head);
    joint('brow'+n,s*.139,1.559,.336,head);
  }
  const mouth=joint('mouth',0,1.337,.333,head);
  const pos=[],nor=[],col=[],ji=[],jw=[],idx=[[],[]];
  const rgb=h=>new T.Color(h);
  const PA={skin:0xf4c8a0,hair:0x81502f,pants:0x565844,shoe:0x795138,sole:0x44392e,cream:0xf7ebcf,eye:0x392a22,blush:0xe99a88,button:0xaf7433};
  function add(geo,b,color,mat=0,transform=null,paint=null,bend=null){
    if(transform)geo.applyMatrix4(transform);
    if(!geo.attributes.normal)geo.computeVertexNormals();
    const p=geo.attributes.position,n=geo.attributes.normal,c=rgb(color),base=pos.length/3;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);pos.push(x,y,z);nor.push(n.getX(i),n.getY(i),n.getZ(i));
      const v=paint?paint(x,y,z,c.clone()):c;col.push(v.r,v.g,v.b);
      const [other,share]=bend?bend(x,y,z):[0,0];ji.push(b,other,0,0);jw.push(1-share,share,0,0);
    }
    if(geo.index)for(const i of geo.index.array)idx[mat].push(base+i);else for(let i=0;i<p.count;i++)idx[mat].push(base+i);
    geo.dispose();
  }
  function matrix(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){return new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(sx,sy,sz));}
  function ell(b,c,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,mat=0,n=12,m=8){add(new T.SphereGeometry(1,Math.min(n,sx<.045&&sy<.065?8:10),Math.min(m,sx<.045&&sy<.065?5:6)),b,c,mat,matrix(x,y,z,sx,sy,sz,rx,ry,rz));}
  // 눈썹과 입은 가는 곡선 튜브로 만든다. 원본에서 빠진 도우미.
  function tube(b,color,points,radius,segments=5){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(new T.TubeGeometry(path,Math.max(6,points.length*3),radius,segments,false),b,color);
  }
  // y, 반너비, 반깊이, z 중심. 부드러운 윤곽을 가진 닫힌 단면 모델.
  function rings(rows,segments=16,cx=0){
    const p=[],ix=[];
    for(const [y,rx,rz,z=0] of rows)for(let i=0;i<segments;i++){
      const a=i*2*Math.PI/segments;p.push(cx+Math.sin(a)*rx,y,z+Math.cos(a)*rz);
    }
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<segments;i++){
      const a=j*segments+i,b=j*segments+(i+1)%segments,c=a+segments,d=b+segments;ix.push(a,b,c,b,d,c);
    }
    for(let i=1;i<segments-1;i++){ix.push(0,i+1,i);const a=(rows.length-1)*segments;ix.push(a,a+i,a+i+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g;
  }
  function between(b,c,a,d,ra,rb,mat=0,n=10){
    const u=new T.Vector3(...a),v=new T.Vector3(...d),dir=v.clone().sub(u),mid=u.clone().add(v).multiplyScalar(.5);
    const g=new T.CylinderGeometry(rb,ra,dir.length(),n,1,false),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
    add(g,b,c,mat,new T.Matrix4().compose(mid,q,new T.Vector3(1,1,1)));
  }
  // 둥근 단면을 팔다리 축에 맞춰 어깨와 관절의 거친 접합선을 줄인다.
  function roundedLimb(b,c,a,d,ra,rb,mat=0){
    const u=new T.Vector3(...a),v=new T.Vector3(...d),dir=v.clone().sub(u),len=dir.length(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
    const rows=[[-ra*.49,ra*.18,ra*.18],[-ra*.25,ra*.82,ra*.82],[.02,ra,ra],[len*.50,(ra+rb)*.51,(ra+rb)*.51],[len,rb,rb],[len+rb*.27,rb*.78,rb*.78],[len+rb*.43,rb*.12,rb*.12]];
    add(rings(rows,10),b,c,mat,new T.Matrix4().compose(u,q,new T.Vector3(1,1,1)));
  }
  // 팔과 다리는 하나로 이어진 관이다. 관절 가까이에서 두 뼈의 무게를 나눠 굽혀도 접합선이 없다(2026-12-26 새 디자인)
  // rows: [x, y, z, 반지름]. top 이 아래쪽 뼈로 넘어가는 높이의 위, low 가 아래다
  function sleeve(rows,upper,lower,top,low,color,mat,segments=12,paint=null){
    const p=[],ix=[],at=i=>new T.Vector3(...rows[i]);
    for(let j=0;j<rows.length;j++){
      const dir=at(Math.min(j+1,rows.length-1)).sub(at(Math.max(0,j-1))).normalize(),u=new T.Vector3(0,0,1).cross(dir).normalize(),v=dir.clone().cross(u),r=rows[j][3],c=at(j);
      for(let i=0;i<segments;i++){const q=i*2*Math.PI/segments;p.push(c.x+r*(u.x*Math.cos(q)+v.x*Math.sin(q)),c.y+r*(u.y*Math.cos(q)+v.y*Math.sin(q)),c.z+r*(u.z*Math.cos(q)+v.z*Math.sin(q)));}
    }
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<segments;i++){const a=j*segments+i,b=j*segments+(i+1)%segments;ix.push(a,b,a+segments,b,b+segments,a+segments);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    add(g,upper,color,mat,null,paint,(x,y)=>{const w=Math.max(0,Math.min(1,(top-y)/(top-low)));return [lower,w*w*(3-2*w)];});
  }
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    const {l,k,f,a,e,h,open,closed}=limb[n];
    sleeve([[s*.118,.60,0,.05],[s*.119,.585,0,.105],[s*.121,.52,0,.121],[s*.124,.42,0,.116],[s*.127,.33,.003,.108],[s*.129,.25,.010,.107],[s*.130,.190,.020,.112],[s*.130,.183,.020,.095]],l,k,.375,.255,PA.pants,0,12,(x,y,z,c)=>c.multiplyScalar(.90+.24*(y-.18)/.4));
    ell(f,0x47453a,s*.13,.172,.022,.091,.086,.093,0,0,0,0,8,5); // 발목. 무릎을 굽혀 바지 밑단이 들려도 속이 비지 않는다
    add(rings([[.002,.10,.144,.055],[.026,.121,.168,.062],[.062,.124,.173,.063],[.086,.117,.158,.058]],14,s*.13),f,PA.sole);
    add(rings([[.055,.121,.165,.061],[.095,.122,.170,.066],[.135,.112,.150,.056],[.170,.101,.119,.038],[.205,.092,.094,.024],[.215,.060,.064,.022]],14,s*.13),f,PA.shoe,0,null,(x,y,z,c)=>c.multiplyScalar(.86+.30*(y-.055)/.18));
    // 소매: 어깨에서 손목까지 하나로 이어지고, 끝을 접어 올렸다
    sleeve([[s*.134,1.084,0,.003],[s*.140,1.075,0,.030],[s*.165,1.040,0,.075],[s*.205,.985,.001,.102],[s*.252,.925,.003,.108],[s*.295,.865,.005,.105],[s*.327,.805,.008,.101],[s*.350,.745,.011,.096],[s*.356,.715,.013,.094]],a,e,.855,.735,0xf6f6f6,1,12,(x,y,z,c)=>c.multiplyScalar(.90+.12*(y-.7)/.38));
    sleeve([[s*.355,.735,.012,.084],[s*.355,.741,.012,.102],[s*.359,.722,.013,.109],[s*.367,.682,.015,.108],[s*.371,.662,.017,.101],[s*.371,.662,.017,.062]],e,e,2,1,0xefcb88,0,12);
    ell(open,PA.skin,s*.382,.591,.025,.071,.101,.065,0,0,s*.05,0,12,8);
    ell(open,PA.skin,s*.344,.607,.061,.036,.052,.037,0,0,0,0,10,6);
    if(!rodHands)continue;
    // 손잡이 축은 손의 로컬 +z. grip 관절을 중심으로 굽힌 손가락과 엄지를 둘러 놓는다.
    // 바깥 반지름 약 .080, 안쪽 약 .043: 지름 .09~.10인 손잡이를 감싼다.
    const gx=s*.382,gy=.567,gz=.076;
    ell(closed,PA.skin,gx,gy+.067,gz,.054,.026,.059);
    ell(closed,PA.skin,gx,.615,.035,.043,.033,.039);
    for(let i=0;i<3;i++){
      const points=[],z=gz+(i-1)*.036,radius=.062-(i===2?.003:0);
      for(let j=0;j<=7;j++){
        const angle=-.48+j*5.05/7;
        points.push([gx+s*radius*Math.sin(angle),gy+radius*Math.cos(angle),z]);
      }
      const color=i===1?PA.skin:0xefc19a;
      tube(closed,color,points,.019,5);
      const tip=points[points.length-1];ell(closed,color,...tip,.019,.019,.019);
    }
    // 엄지가 손가락 위를 덮어 C자 손이 벌어진 채로 보이지 않게 한다.
    ell(closed,0xf1c39e,gx-s*.053,gy+.035,gz+.036,.024,.028,.033,0,s*.35,0);
  }
  const TORSO=[[.51,.225,.150],[.525,.262,.181],[.548,.273,.190],[.64,.268,.190],[.79,.254,.179],[.92,.243,.169],[1.0,.236,.160],[1.055,.214,.149],[1.095,.170,.132],[1.135,.112,.105]];
  add(rings(TORSO,20),chest,0xffffff,1,null,(x,y,z,c)=>c.multiplyScalar(.84+.16*(y-.49)/.645+.045*z/.19));
  // 옷의 겉면. y 높이에서 앞을 0으로 본 각도의 자리
  function onTorso(y,angle,out=0){
    let j=1;while(j<TORSO.length-1&&TORSO[j][0]<y)j++;
    const [y0,x0,z0]=TORSO[j-1],[y1,x1,z1]=TORSO[j],k=Math.max(0,Math.min(1,(y-y0)/(y1-y0)));
    return [Math.sin(angle)*(x0+(x1-x0)*k+out),y,Math.cos(angle)*(z0+(z1-z0)*k+out)];
  }
  ell(chest,PA.skin,0,1.137,.005,.113,.123,.105,0,0,0,0,12,8);
  // 둥근 큰 깃. 앞은 두 갈래로 벌어지고 뒤로 한 바퀴 이어진다
  for(const s of [-1,1]){
    const p=[],ix=[],across=18,down=[0,.45,.85,1,1],lift=[.014,.024,.026,.012,-.012];
    for(let i=0;i<=across;i++){
      const u=i/across,angle=s*(.045+(Math.PI-.045)*u*u*(.55)+(Math.PI-.045)*u*.45),bow=Math.sin(Math.min(1,u*3.1)*Math.PI*.5),lobe=Math.exp(-(((u-.30)/.20)**2));
      for(let j=0;j<down.length;j++)p.push(...onTorso(1.142-(.012+.052*bow+.066*lobe)*down[j],angle*(1+.10*lobe*down[j]*(1-u)),lift[j]));
    }
    const w=down.length;for(let i=0;i<across;i++)for(let j=0;j<w-1;j++){const a=i*w+j,b=a+1,c=a+w,d=c+1;s>0?ix.push(a,b,c,b,d,c):ix.push(a,c,b,b,c,d);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();add(g,chest,PA.cream);
  }
  for(const y of [.985,.872]){const [,,z]=onTorso(y,0);ell(chest,PA.button,0,y,z+.010,.031,.031,.016,0,0,0,0,10,6);}
  // 앞주머니: 아래가 둥근 큰 주머니 하나
  {
    const p=[],ix=[],wide=10,rows=[[0,-.004],[.0,.016],[.10,.021],[.5,.021],[.75,.019],[.92,.016],[1,.012],[1,-.006]];
    for(const [v,out] of rows)for(let i=0;i<=wide;i++){
      const q=i/wide*2-1,half=.142*(v<.45?1:Math.sqrt(Math.max(.10,1-((v-.45)/.60)**2))),x=q*half,y=.808-.175*v,a=Math.asin(Math.max(-1,Math.min(1,x/.26)));
      p.push(...onTorso(y,a,out-(Math.abs(q)===1?.016:0)));
    }
    const w=wide+1;for(let j=0;j<rows.length-1;j++)for(let i=0;i<wide;i++){const a=j*w+i,c=a+w;ix.push(a,c,a+1,a+1,c,c+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    add(g,chest,0xffffff,1,null,(x,y,z,c)=>c.setScalar(y>.795?.80:.93));
  }
  const facePaint=(x,y,z,c)=>{
    c.multiplyScalar(.92+.10*(y-1.13)/.76);
    const blush=Math.exp(-((Math.abs(x)-.237)**2/.012+(y-1.41)**2/.005))*Math.max(0,z/.33);
    return c.lerp(rgb(PA.blush),Math.min(.35,blush*.36));
  };
  add(rings([[1.135,.10,.11,.025],[1.17,.218,.20,.025],[1.26,.315,.275,.015],[1.38,.385,.327,.005],[1.51,.403,.355,0],[1.64,.376,.337,-.015],[1.75,.286,.252,-.025],[1.84,.125,.126,-.028],[1.865,.018,.018,-.028]],28),head,PA.skin,0,null,facePaint);
  for(const s of [-1,1]){
    ell(head,PA.skin,s*.372,1.411,.017,.088,.112,.066,0,0,s*.15,0,12,8);
    ell(head,0xd89578,s*.406,1.416,.061,.035,.057,.015,0,0,s*.12,0,10,6);
    const n=s<0?'L':'R',eye=ids['eye'+n],brow=ids['brow'+n];
    if(look==='braids'){
      // 웃느라 감은 눈
      tube(eye,PA.eye,[[s*.141-.048,1.466,.340],[s*.141-.024,1.489,.349],[s*.141,1.497,.352],[s*.141+.024,1.489,.346],[s*.141+.048,1.466,.336]],.0105,5);
      tube(eye,PA.eye,[[s*.187,1.470,.336],[s*.207,1.480,.324]],.008,4);
      for(const [fx,fy,fz] of [[.098,1.436,.341],[.130,1.424,.336],[.122,1.449,.342]])ell(head,0xc98a63,s*fx,fy,fz,.0095,.0095,.007,0,0,0,0,6,4);
    }else{
      ell(eye,PA.eye,s*.141,1.478,.337,.040,.054,.023,0,0,s*-.075,0,12,8);
      ell(eye,0xfff7df,s*.141-.010,look==='curls'?1.476:1.494,.356,.010,.012,.006,0,0,0,0,8,5);
      if(look==='curls'){
        // 반쯤 내려온 눈꺼풀
        ell(eye,0xe9bb93,s*.139,1.514,.334,.050,.027,.025,0,0,s*-.10,0,12,8);
        tube(eye,PA.eye,[[s*.090,1.490,.349],[s*.139,1.495,.360],[s*.190,1.484,.337]],.0085,5);
      }
    }
    tube(brow,0x67402b,[[s*.098,1.559,.339],[s*.139,1.57,.342],[s*.185,1.555,.322]],.011,5);
    ell(head,PA.blush,s*.237,1.401,.276,.060,.026,.010,0,s*.47,0,0,12,6);
  }
  ell(head,0xf2b893,0,1.406,.341,.042,.035,.042,0,0,0,0,12,8);
  tube(mouth,0x8c5040,[[-.063,1.348,.311],[-.033,1.326,.326],[0,1.319,.333],[.033,1.326,.326],[.063,1.348,.311]],.010,6);
  // 머리카락: 바탕 하나에 큰 가닥을 얹는다. 멀리서도 뻗친 윤곽이 읽히게 가닥은 적고 굵게 한다(2026-12-26 새 디자인)
  const hairStart=pos.length/3;
  const strand=(x,y,z,c)=>c.multiplyScalar(.82+.34*Math.max(0,Math.min(1,(y-1.18)/.75))+.05*z+.075*Math.cos(Math.atan2(x,z+.02)*8+.6)*Math.max(0,Math.min(1,(1.90-y)/.2)));
  // 면의 방향을 머리 바깥쪽으로 섞어 가닥과 바탕이 한 덩어리로 부드럽게 이어져 보이게 한다
  const MID=new T.Vector3(0,1.50,-.02);
  function soften(g,share){
    const p=g.attributes.position,v=new T.Vector3(),o=new T.Vector3();
    // 모자를 쓰면 모자 안쪽(HATS 의 가장 작은 것보다 조금 작은 알)으로 눌러 넣는다
    if(hat)for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<=1.57)continue;const x=p.getX(i)/.405,h=(y-1.57)/.335,z=(p.getZ(i)+.03)/.405,d=Math.hypot(x,h,z);if(d>1)p.setXYZ(i,x/d*.405,1.57+h/d*.335,z/d*.405-.03);}
    g.computeVertexNormals();const n=g.attributes.normal;
    for(let i=0;i<p.count;i++){o.set(p.getX(i),p.getY(i),p.getZ(i)).sub(MID).normalize();v.set(n.getX(i),n.getY(i),n.getZ(i)).lerp(o,share).normalize();n.setXYZ(i,v.x,v.y,v.z);}
    return g;
  }
  // 바탕. jag 는 뒤쪽 끝이 삐죽한 만큼, back 은 뒤가 목으로 내려온 만큼, puff 는 부푼 만큼
  function cap({jag=1,back:drop=.50,puff=1,front=.68,nape=0}={}){
    const p=[],ix=[],seg=40,rows=9;
    for(let j=0;j<=rows;j++)for(let i=0;i<=seg;i++){
      const phi=i*2*Math.PI/seg,c=Math.cos(phi),down=Math.max(0,Math.min(1,-c*(nape?1.35:2.1))),back=nape?down*down*(3-2*down):down,t=j/rows;
      // 앞은 이마 위에서 멈추고, 옆은 귀 위, 뒤는 목까지 내려온다
      const point=1-Math.abs(((i+1)%4)-2)/2,edge=(c>0?1.68-front*c*c:1.68+drop*back)+.20*jag*back*point;
      const a=.02+edge*t,flare=jag*back*Math.max(0,t-.72)/.28,wave=1+.022*Math.cos(phi*8+.6)*Math.sin(Math.min(1.5,a))+.10*flare*(.4+point)+nape*back*Math.max(0,t-.6)/.4;
      p.push(.438*puff*wave*Math.sin(a)*Math.sin(phi),1.505+.418*puff*Math.cos(a),-.026+.412*puff*wave*Math.sin(a)*Math.cos(phi));
    }
    for(let j=0;j<rows;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+1,c=a+seg+1,d=c+1;ix.push(a,c,b,b,c,d);}
    for(let i=1;i<seg-1;i++)ix.push(0,i,i+1);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
    add(soften(g,.35),head,PA.hair,0,null,strand);
    // 뒤로 내려온 아래쪽은 안쪽 면도 있다. 비스듬히 보면 귀 뒤로 안쪽이 보인다
    const inner=[];for(let j=6;j<rows;j++)for(let i=8;i<seg-8;i++){const a=j*(seg+1)+i,b=a+1,c=a+seg+1,d=c+1;inner.push(a,b,c,b,d,c);}
    const lining=new T.BufferGeometry();lining.setAttribute('position',new T.Float32BufferAttribute(p,3));lining.setIndex(inner);add(soften(lining,0),head,PA.hair,0,null,(x,y,z,c)=>c.multiplyScalar(.62));
  }
  // 가닥 하나: 지나는 자리, 너비의 반, 두께의 비. 뿌리는 바탕 속에 묻고 끝만 솟는다
  const SHAPE=[[0,.72],[.22,1],[.45,1],[.66,.80],[.84,.46],[.95,.20],[1,.05]];
  const ROUND=[[0,.75],[.25,.95],[.50,1],[.70,.92],[.86,.66],[.95,.36],[1,.10]]; // 앞머리의 둥근 끝
  function lock(points,wide,thick=.55,soft=.45,shape=SHAPE,lit=1){
    const path=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q))),p=[],ix=[],around=7;let up=path.getPoint(0).sub(MID);
    for(const [t,r] of shape){
      const c=path.getPoint(t),dir=path.getTangent(t);up=up.clone().addScaledVector(dir,-up.dot(dir)).normalize();const side=dir.clone().cross(up);
      for(let i=0;i<around;i++){const q=i*2*Math.PI/around,u=Math.cos(q)*wide*r,v=Math.sin(q)*wide*thick*r;p.push(c.x+side.x*u+up.x*v,c.y+side.y*u+up.y*v,c.z+side.z*u+up.z*v);}
    }
    for(let j=0;j<shape.length-1;j++)for(let i=0;i<around;i++){const a=j*around+i,b=j*around+(i+1)%around;ix.push(a,a+around,b,b,a+around,b+around);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);add(soften(g,soft),head,PA.hair,0,null,(x,y,z,c)=>strand(x,y,z,c).multiplyScalar(lit));
  }
  // 동그란 머리 덩어리(땋은 마디, 곱슬)
  function knot(x,y,z,sx,sy,sz,rz=0,soft=.25,lit=1,n=9,m=6){
    const g=new T.SphereGeometry(1,n,m);g.applyMatrix4(matrix(x,y,z,sx,sy,sz,0,0,rz));
    const v=g.attributes.normal.clone();soften(g,soft);if(soft===0)g.setAttribute('normal',v);
    add(g,head,PA.hair,0,null,(px,py,pz,c)=>strand(px,py,pz,c).multiplyScalar(lit*(.90+.12*(py-y)/sy)));
  }
  if(look==='braids'){
    cap({jag:0,back:.92,front:.74,nape:.10});
    // 모자 아래로 나란한 앞머리
    for(const [x,z,w,y] of [[-.300,.205,.082,1.545],[-.185,.300,.082,1.562],[-.062,.345,.080,1.572],[.062,.345,.080,1.568],[.185,.300,.082,1.562],[.300,.205,.082,1.545]])
      lock([[x*.72,1.79,z*.62],[x*.96,1.72,z*.99],[x*1.04,1.64,z*1.06],[x*1.06,y,z*1.07]],w,.52,.22,ROUND,1.05);
    for(const s of [-1,1]){
      lock([[s*.350,1.64,.10],[s*.385,1.55,.13],[s*.392,1.47,.150],[s*.378,1.39,.165]],.062,.55);
      // 귀 뒤에서 땋아 바깥으로 내린 갈래
      lock([[s*.30,1.46,-.17],[s*.355,1.37,-.19],[s*.385,1.30,-.195],[s*.415,1.24,-.200]],.105,.80,.30,ROUND);
      const row=[[.425,1.262,.094],[.468,1.182,.090],[.506,1.100,.080]];
      row.forEach(([x,y,r],k)=>{for(const q of [-1,1])knot(s*x+q*.034,y+q*s*.022*(k%2?1:-1),-.215-k*.012+q*.012,r*.82,r*.70,r*.88,s*-.65,.12,k%2?.96:1.06);});
      ell(head,0x6b3a22,s*.538,1.036,-.246,.046,.024,.046,0,0,s*.70,0,8,5);
      for(const [dx,dy,dz] of [[.050,-.085,.0],[.085,-.055,.01],[.010,-.095,-.02]])lock([[s*.532,1.044,-.246],[s*(.538+dx*.4),1.036+dy*.45,-.246+dz],[s*(.538+dx),1.036+dy,-.248+dz]],.054,.80,.12,ROUND);
    }
  }else if(look==='short'){
    cap({jag:.8,back:.44,front:.60});
    // 모자 아래로 이마 끝만 조금 보인다
    for(const [x,z,y,lean] of [[-.250,.262,1.565,-.03],[-.120,.335,1.585,-.03],[.030,.352,1.580,.03],[.175,.315,1.585,.04],[.285,.235,1.560,.04]])
      lock([[x*.8,1.76,z*.7],[x,1.70,z*1.0],[x+lean*.6,1.64,z*1.06],[x+lean,y,z*1.06]],.078,.42,.20);
    for(const s of [-1,1]){
      lock([[s*.345,1.64,.09],[s*.388,1.55,.12],[s*.396,1.46,.140],[s*.372,1.36,.160]],.066,.55);
      lock([[s*.330,1.62,.01],[s*.405,1.565,.00],[s*.460,1.530,-.01],[s*.530,1.535,-.02]],.080,.75);
      lock([[s*.330,1.55,-.10],[s*.405,1.470,-.12],[s*.450,1.420,-.13],[s*.515,1.395,-.15]],.082,.75);
      lock([[s*.290,1.48,-.20],[s*.345,1.390,-.24],[s*.375,1.320,-.26],[s*.415,1.255,-.29]],.084,.70);
      lock([[s*.170,1.46,-.28],[s*.195,1.350,-.33],[s*.205,1.270,-.345],[s*.225,1.195,-.375]],.092,.60);
    }
    lock([[.02,1.50,-.310],[.01,1.36,-.365],[.00,1.27,-.375],[-.01,1.185,-.405]],.100,.60);
  }else if(look==='curls'){
    cap({jag:.6,back:.66,puff:1.10,front:.76});
    // 이마를 덮는 굵은 곱슬. 끝이 말린다
    lock([[-.03,1.87,.12],[-.075,1.82,.300],[-.150,1.71,.375],[-.105,1.575,.392]],.128,.60,.22,ROUND,1.06);
    lock([[.04,1.88,.12],[.070,1.83,.310],[.085,1.71,.392],[.030,1.590,.402]],.120,.60,.22,ROUND,1.10);
    lock([[.10,1.87,.12],[.180,1.80,.290],[.225,1.69,.345],[.185,1.570,.372]],.124,.60,.22,ROUND,1.04);
    lock([[-.13,1.84,.10],[-.250,1.78,.235],[-.295,1.67,.290],[-.250,1.555,.325]],.122,.60,.22,ROUND,1.00);
    lock([[.18,1.83,.08],[.310,1.75,.190],[.370,1.64,.215],[.330,1.525,.265]],.122,.60,.22,ROUND,1.03);
    lock([[-.21,1.80,.06],[-.350,1.71,.150],[-.405,1.60,.175],[-.365,1.485,.215]],.118,.62,.22,ROUND,1.05);
    for(const s of [-1,1]){
      // 귀를 반쯤 덮고 바깥으로 부푼 옆머리
      lock([[s*.340,1.70,.02],[s*.455,1.61,.05],[s*.485,1.50,.05],[s*.430,1.400,.085]],.112,.74,.35,ROUND);
      lock([[s*.360,1.56,-.08],[s*.465,1.48,-.09],[s*.485,1.39,-.10],[s*.425,1.310,-.080]],.112,.76,.35,ROUND,1.04);
      lock([[s*.310,1.46,-.20],[s*.385,1.37,-.24],[s*.380,1.29,-.255],[s*.315,1.215,-.250]],.105,.76,.35,ROUND,.98);
      knot(s*.225,1.830,.020,.205,.125,.200,s*-.45,.45,1.04);
      // 뒤: 부푼 바탕 위로 끝만 솟는 물결 가닥
      lock([[s*.170,1.78,-.300],[s*.235,1.67,-.385],[s*.215,1.56,-.425],[s*.245,1.465,-.475]],.105,.42,.55);
      lock([[s*.330,1.60,-.230],[s*.390,1.49,-.275],[s*.375,1.39,-.310],[s*.410,1.285,-.355]],.105,.46,.55);
      lock([[s*.200,1.46,-.340],[s*.240,1.35,-.385],[s*.215,1.26,-.395],[s*.240,1.165,-.415]],.100,.46,.55);
    }
    lock([[.030,1.70,-.360],[-.020,1.59,-.420],[.030,1.48,-.440],[.000,1.375,-.480]],.105,.42,.55);
    lock([[.00,1.42,-.370],[.030,1.32,-.410],[-.010,1.24,-.410],[.010,1.150,-.425]],.100,.46,.55);
    // 정수리에서 말린 한 가닥
    lock([[.02,1.89,-.02],[.070,1.925,.050],[.085,1.915,.120],[.045,1.885,.160]],.060,.60,.35,ROUND,1.06);
  }else{
    cap();
    // 앞머리: 왼쪽에서 갈라져 가운데와 오른쪽으로 쓸린다
    lock([[-.10,1.80,.10],[-.045,1.775,.275],[.010,1.68,.348],[.062,1.548,.372]],.125,.44,.18,ROUND,1.06);
    lock([[.02,1.82,.08],[.150,1.780,.260],[.265,1.70,.290],[.392,1.600,.245]],.125,.46,.18,ROUND,1.10);
    lock([[-.13,1.80,.10],[-.225,1.755,.235],[-.305,1.64,.250],[-.355,1.480,.215]],.125,.46,.18,ROUND,1.02);
    // 귀 앞
    lock([[-.365,1.60,.08],[-.385,1.50,.12],[-.385,1.41,.150],[-.368,1.32,.170]],.072,.55);
    lock([[.365,1.60,.08],[.385,1.50,.12],[.385,1.41,.150],[.368,1.33,.170]],.072,.55);
    // 옆과 뒤로 솟은 끝
    lock([[-.300,1.66,.00],[-.385,1.62,-.01],[-.445,1.565,-.02],[-.510,1.565,-.02]],.088,.80);
    lock([[.300,1.70,.03],[.385,1.66,.02],[.445,1.610,.01],[.510,1.620,.01]],.088,.80);
    lock([[.290,1.52,-.18],[.360,1.45,-.215],[.400,1.385,-.240],[.460,1.375,-.27]],.088,.75);
    lock([[-.290,1.50,-.18],[-.360,1.43,-.215],[-.400,1.365,-.240],[-.460,1.355,-.27]],.088,.75);
    lock([[.02,1.60,-.300],[.02,1.52,-.360],[.03,1.43,-.410],[.03,1.365,-.480]],.125,.55);
    lock([[-.200,1.80,.05],[-.290,1.785,.05],[-.360,1.750,.05],[-.430,1.785,.05]],.082,.80);
    lock([[.150,1.83,.08],[.235,1.835,.08],[.300,1.815,.08],[.370,1.855,.08]],.076,.80);
    lock([[-.13,1.70,-.250],[-.15,1.65,-.330],[-.16,1.585,-.390],[-.17,1.550,-.465]],.110,.60);
    lock([[.15,1.72,-.230],[.18,1.68,-.310],[.20,1.615,-.370],[.21,1.590,-.445]],.105,.60);
    // 정수리의 뻗친 가닥
    lock([[-.10,1.84,.00],[-.150,1.910,.00],[-.180,1.975,.00],[-.150,2.045,.00]],.062,.90,.25);
  }
  const hairEnd=pos.length/3;
  // 스킨 메시 하나와 두 재질. 재질 0은 고정 색, 재질 1은 표식별 상의.
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));geom.setAttribute('normal',new T.Float32BufferAttribute(nor,3));geom.setAttribute('color',new T.Float32BufferAttribute(col,3));geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(ji,4));geom.setAttribute('skinWeight',new T.Float32BufferAttribute(jw,4));
  // 낚싯대 쥔 손의 삼각형을 맨 뒤에 모아, 쥐지 않은 동안에는 그리지 않는다(전에는 작게 줄여 두고도 늘 그렸다)
  const gripped=new Set([ids.rodHandL,ids.rodHandR]),plain=[],fists=[];for(let i=0;i<idx[0].length;i+=3)(gripped.has(ji[idx[0][i]*4])?fists:plain).push(idx[0][i],idx[0][i+1],idx[0][i+2]);
  geom.setIndex([...idx[1],...plain,...fists]);geom.addGroup(idx[1].length,plain.length,0);geom.addGroup(0,idx[1].length,1);const fixed=geom.groups[0];geom.computeBoundingSphere();
  const mats=[new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.88}),new T.MeshStandardMaterial({color:coat,vertexColors:true,roughness:.93})];for(const m of mats)faceFill(m);mats[0].name='villager-fixed';mats[1].name='villager-coat';
  const mesh=new T.SkinnedMesh(geom,mats);mesh.name='VillagerMesh';mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.add(bones[hip]);root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
  const bind=bones.map(b=>b.position.clone());
  // 게임이 위치/방향을 관리하고 이 함수는 주민의 관절만 움직인다. 초 단위 t.
  function setRodGrip(side,on){
    if(!rodHands)on=false;
    // 0 스케일은 법선과 역행렬을 불안정하게 하므로 보이지 않을 만큼만 줄인다.
    bones[ids['openHand'+side]].scale.setScalar(on?.0001:1);
    bones[ids['rodHand'+side]].scale.setScalar(on?1:.0001);
    if(on)fixed.count=plain.length+fists.length;
  }
  function resetPose(){
    for(let i=0;i<bones.length;i++){bones[i].position.copy(bind[i]);bones[i].rotation.set(0,0,0);bones[i].scale.set(1,1,1);}
    setRodGrip('L',false);setRodGrip('R',false);fixed.count=plain.length;
  }
  resetPose();
  function pose(name='idle',t=0){
    resetPose();
    const B=n=>bones[ids[n]],sw=Math.sin(t*Math.PI*2/0.64);
    B('chest').rotation.z=.012*Math.sin(t*2.5);B('head').rotation.y=.025*Math.sin(t*1.5);
    if(name==='walk'){
      B('hips').position.y+=Math.abs(sw)*.031;
      for(const [s,n] of [[-1,'L'],[1,'R']]){const q=s*sw;B('leg'+n).rotation.x=q*.52;B('knee'+n).rotation.x=Math.max(0,-q)*.45;B('foot'+n).rotation.x=-q*.16;B('arm'+n).rotation.x=-q*.43;B('elbow'+n).rotation.x=-.08-Math.max(0,q)*.13;}
      B('chest').rotation.y=sw*.07;B('head').rotation.y=-sw*.045;
    }else if(name==='wave'){
      B('armR').rotation.z=1.38;B('elbowR').rotation.z=1.14+Math.sin(t*10)*.29;B('armR').rotation.x=-.22;B('head').rotation.z=-.08;
    }else if(name==='clap'){
      for(const [s,n] of [[-1,'L'],[1,'R']]){B('arm'+n).rotation.x=-1.02;B('arm'+n).rotation.y=-s*(.29+.21*(.5+.5*Math.cos(t*12)));B('elbow'+n).rotation.x=-.65;}
    }else if(name==='sit'){
      B('hips').position.y-=.26;for(const n of ['L','R']){B('leg'+n).rotation.x=-1.27;B('knee'+n).rotation.x=1.2;B('arm'+n).rotation.x=-.32;B('elbow'+n).rotation.x=-.50;}
    }else if(name==='bow'){
      B('chest').rotation.x=.47;B('head').rotation.x=.16;for(const n of ['L','R'])B('arm'+n).rotation.x=-.16;
    }else if(name==='hold'){
      B('armR').rotation.x=-.76;B('elbowR').rotation.x=-.86;B('armL').rotation.x=-.38;B('elbowL').rotation.x=-.70;
    }
    root.updateMatrixWorld(true);
  }
  function setCoat(c){mats[1].color.set(c);}
  const hairBase=geom.attributes.color.array.slice(hairStart*3,hairEnd*3);
  function setHair(tint){if(!Array.isArray(tint)||tint.length!==3||!tint.every(v=>Number.isFinite(v)&&v>0&&v<=2))return;
    const a=geom.attributes.color;for(let i=hairStart*3;i<hairEnd*3;i++)a.array[i]=Math.min(1,hairBase[i-hairStart*3]*tint[i%3]);a.needsUpdate=true;
  }
  function dispose(){geom.dispose();for(const m of mats)m.dispose();mesh.skeleton.dispose();root.removeFromParent();}
  return {root,mesh,bones,ids,smiling:look==='braids',pose,resetPose,setRodGrip,setCoat,setHair,dispose,grip:bones[grip],gripL:bones[gripL],nameAnchor:bones[tag],stats:{triangles:(idx[0].length+idx[1].length)/3,vertices:pos.length/3,materialGroups:2,bones:bones.length}};
}
