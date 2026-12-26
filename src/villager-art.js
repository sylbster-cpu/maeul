// 마을: 동화풍 주민 디자인 1차. Three.js r170. 움직일 수 있는 3D 미술 원본.
// 게임의 이동, 충돌, 저장, 통신과 독립. THREE를 주입하며 외부 파일을 불러오지 않는다.
// 해를 등지고 서도 얼굴이 읽히게 제 빛깔을 조금 더한다(2026-12-24 사용자 화면: 연못 쪽을 보면 머리카락 그늘에 얼굴이 어두웠다)
export const FACE_FILL=.18;
function faceFill(material){
  material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*${FACE_FILL.toFixed(3)};`);};
  material.customProgramCacheKey=()=>'villager-fill';
}
// rodHands: 낚싯대를 감싸 쥐는 손을 함께 만들지. 평소에는 보이지 않게 줄여 두지만 늘 그려져 한 사람 삼각형의 30%(7,522 가운데 2,280)였다.
// 낚시하지 않는 사람(친구, 주민, 쉼터·섬·그늘숲의 나)은 만들지 않는다(2026-12-26)
export function buildVillager(T, {coat=0xe5ad45,rodHands=true}={}) {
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
  const PA={skin:0xf4c8a0,hair:0x67402b,pants:0x565844,shoe:0x795138,sole:0x44392e,cream:0xf7ebcf,eye:0x392a22,blush:0xe99a88,button:0xaf7433};
  function add(geo,b,color,mat=0,transform=null,paint=null){
    if(transform)geo.applyMatrix4(transform);
    if(!geo.attributes.normal)geo.computeVertexNormals();
    const p=geo.attributes.position,n=geo.attributes.normal,c=rgb(color),base=pos.length/3;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);pos.push(x,y,z);nor.push(n.getX(i),n.getY(i),n.getZ(i));
      const v=paint?paint(x,y,z,c.clone()):c;col.push(v.r,v.g,v.b);ji.push(b,0,0,0);jw.push(1,0,0,0);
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
  // 두 다리와 갈색 가죽 신발. 관절이 서로 포개져 움직일 때 틈이 생기지 않는다.
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    const {l,k,f,a,e,h,open,closed}=limb[n];
    roundedLimb(l,PA.pants,[s*.123,.54,0],[s*.128,.31,0],.118,.100);
    roundedLimb(k,PA.pants,[s*.128,.313,0],[s*.13,.135,.025],.100,.085);
    add(rings([[.002,.10,.144,.055],[.026,.12,.166,.062],[.062,.122,.17,.063],[.088,.115,.155,.058]],12,s*.13),f,PA.sole);
    add(rings([[.055,.119,.162,.061],[.10,.118,.164,.064],[.16,.098,.126,.045],[.213,.084,.087,.025],[.225,.079,.080,.025]],12,s*.13),f,PA.shoe,0,null,(x,y,z,c)=>c.multiplyScalar(.83+.28*(y-.055)/.17));
    ell(f,0xa77a49,s*.13,.114,.156,.071,.016,.031,0,0,0,0,10,5);
    roundedLimb(a,0xf2f2f2,[s*.269,1.041,0],[s*.355,.79,.008],.110,.087,1);
    roundedLimb(e,0xf2f2f2,[s*.355,.79,.008],[s*.382,.65,.018],.087,.070,1);
    between(e,0xe5e5e5,[s*.377,.679,.015],[s*.382,.635,.018],.079,.075,1);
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
  add(rings([[.49,.228,.147],[.53,.264,.18],[.64,.265,.189],[.79,.251,.175],[.94,.264,.169],[1.035,.282,.159],[1.09,.224,.142],[1.135,.112,.105]],20),chest,0xffffff,1,null,(x,y,z,c)=>c.multiplyScalar(.81+.19*(y-.49)/.645+.045*z/.19));
  add(rings([[.49,.231,.150],[.525,.266,.182],[.548,.266,.183]],18),chest,0xdcdcdc,1);
  ell(chest,PA.skin,0,1.137,.005,.113,.123,.105,0,0,0,0,12,8);
  for(const s of [-1,1])ell(chest,PA.cream,s*.073,1.072,.119,.078,.038,.044,.34,0,-s*.34,0,12,6);
  for(const [y,z] of [[.995,.169],[.898,.184]])ell(chest,PA.button,0,y,z+.008,.023,.023,.013,0,0,0,0,10,6);
  const pocket=new T.Shape();pocket.moveTo(-.056,.058);pocket.lineTo(.056,.058);pocket.lineTo(.056,-.025);pocket.quadraticCurveTo(.052,-.052,.02,-.054);pocket.lineTo(-.02,-.054);pocket.quadraticCurveTo(-.056,-.052,-.056,-.025);pocket.closePath();
  const pg=new T.ShapeGeometry(pocket,3),pp=pg.attributes.position;
  for(let i=0;i<pp.count;i++){const x=pp.getX(i)+.125,y=pp.getY(i)+.766;pp.setXYZ(i,x,y,.188*Math.sqrt(Math.max(0,1-(x/.268)**2))+.007);}
  pg.computeVertexNormals();add(pg,chest,0xd9d9d9,1);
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
    ell(eye,PA.eye,s*.141,1.478,.337,.040,.054,.023,0,0,s*-.075,0,12,8);
    ell(eye,0xfff7df,s*.141-.010,1.494,.356,.010,.012,.006,0,0,0,0,8,5);
    tube(brow,PA.hair,[[s*.098,1.559,.339],[s*.139,1.57,.342],[s*.185,1.555,.322]],.011,5);
    ell(head,PA.blush,s*.237,1.401,.276,.060,.026,.010,0,s*.47,0,0,12,6);
  }
  ell(head,0xf2b893,0,1.406,.341,.042,.035,.042,0,0,0,0,12,8);
  tube(mouth,0x8c5040,[[-.063,1.348,.311],[-.033,1.326,.326],[0,1.319,.333],[.033,1.326,.326],[.063,1.348,.311]],.010,6);
  // 머리카락: 뒷머리, 귀 주변까지 덮는 곡면. 끝선에 가르마와 비대칭 앞머리.
  const hp=[],hc=[],hi=[],seg=32,rows=9;
  const hairA=rgb(0x4c2e20),hairB=rgb(0xac7546);
  for(let j=0;j<=rows;j++)for(let i=0;i<=seg;i++){
    const phi=i*2*Math.PI/seg,front=Math.max(0,Math.cos(phi)),side=Math.abs(Math.sin(phi));
    const edge=1.98-.70*front+.12*side+front*(.14*Math.sin(phi*3-.75)+.072*Math.sin(phi*8+1.3));
    const a=.018+edge*(j/rows),flow=phi+.48*Math.sin(a);
    const ridge=1+.035*Math.sin(flow*7)+.012*Math.cos(flow*14);
    const x=.429*ridge*Math.sin(a)*Math.sin(phi)-.035*Math.cos(a),y=1.51+.414*Math.cos(a)+.025*Math.sin(a)*Math.sin(phi-.7),z=-.021+.406*ridge*Math.sin(a)*Math.cos(phi);
    hp.push(x,y,z);
    const streak=.5+.5*Math.cos(flow*7),light=.25+.24*Math.max(0,Math.cos(a))+.22*streak+.065*Math.sin(phi);
    const c=hairA.clone().lerp(hairB,light);hc.push(c.r,c.g,c.b);
  }
  for(let j=0;j<rows;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+1,c=a+seg+1,d=c+1;hi.push(a,c,b,b,c,d);}
  for(let i=1;i<seg-1;i++)hi.push(0,i,i+1);
  const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(hp,3));hg.setIndex(hi);hg.computeVertexNormals();
  const hairStart=pos.length/3;
  let hci=0;add(hg,head,PA.hair,0,null,()=>new T.Color().setRGB(hc[hci++],hc[hci++],hc[hci++]));
  const hairEnd=pos.length/3;
  // 스킨 메시 하나와 두 재질. 재질 0은 고정 색, 재질 1은 표식별 상의.
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));geom.setAttribute('normal',new T.Float32BufferAttribute(nor,3));geom.setAttribute('color',new T.Float32BufferAttribute(col,3));geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(ji,4));geom.setAttribute('skinWeight',new T.Float32BufferAttribute(jw,4));geom.setIndex(idx.flat());geom.addGroup(0,idx[0].length,0);geom.addGroup(idx[0].length,idx[1].length,1);geom.computeBoundingSphere();
  const mats=[new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.88}),new T.MeshStandardMaterial({color:coat,vertexColors:true,roughness:.93})];for(const m of mats)faceFill(m);mats[0].name='villager-fixed';mats[1].name='villager-coat';
  const mesh=new T.SkinnedMesh(geom,mats);mesh.name='VillagerMesh';mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.add(bones[hip]);root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
  const bind=bones.map(b=>b.position.clone());
  // 게임이 위치/방향을 관리하고 이 함수는 주민의 관절만 움직인다. 초 단위 t.
  function setRodGrip(side,on){
    if(!rodHands)on=false;
    // 0 스케일은 법선과 역행렬을 불안정하게 하므로 보이지 않을 만큼만 줄인다.
    bones[ids['openHand'+side]].scale.setScalar(on?.0001:1);
    bones[ids['rodHand'+side]].scale.setScalar(on?1:.0001);
  }
  function resetPose(){
    for(let i=0;i<bones.length;i++){bones[i].position.copy(bind[i]);bones[i].rotation.set(0,0,0);bones[i].scale.set(1,1,1);}
    setRodGrip('L',false);setRodGrip('R',false);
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
  return {root,mesh,bones,ids,pose,resetPose,setRodGrip,setCoat,setHair,dispose,grip:bones[grip],gripL:bones[gripL],nameAnchor:bones[tag],stats:{triangles:(idx[0].length+idx[1].length)/3,vertices:pos.length/3,materialGroups:2,bones:bones.length}};
}
