import { SIGN_FONT, whenFont } from './sign-font.js';
import * as THREE from './three.js';
import { FACILITIES,BUG_LEAVE,leavePose,appearScale } from './village-life-rules.js';
import { BENCH_SEATS } from './commons.js';
import { seasonMark } from './season.js';
import { buildStall } from './market-model.js';
import { bake } from './model-kit.js';
import { INSECT_MODEL_IDS,createInsectModelFactory } from './insect-model.js';

// 광장 시설은 실제 상호작용 대상이다. 곤충은 크기를 화면에 맞춰 다소 과장한다.
export function createLifeView(parent,calm=false){
  const root=new THREE.Group();root.name='VillageLifePreview';parent.add(root);
  const material=(c,extra={})=>new THREE.MeshStandardMaterial({color:c,roughness:.88,...extra});
  const wood=material(0xa8764b),dark=material(0x654b35),cream=material(0xf4dfb1),stone=material(0xc6bda6),green=material(0x65866a),cloth=material(0xbc7854);
  const box=new THREE.BoxGeometry(1,1,1),cyl=new THREE.CylinderGeometry(1,1,1,12),sphere=new THREE.SphereGeometry(1,8,6);
  function part(g,geo,m,x,y,z,sx=1,sy=1,sz=1,shadow=true){const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=shadow;mesh.receiveShadow=shadow;g.add(mesh);return mesh;}
  const facilities={};let stall=null;
  for(const [id,p] of Object.entries(FACILITIES)){
    const g=new THREE.Group();g.name=p.label;g.userData.special='life:'+id;g.position.set(p.x,0,p.z);root.add(g);facilities[id]=g;
    part(g,cyl,stone,0,.08,0,1.36,.16,1.36);
    if(id==='market'){/* 좌판은 아래에서 표지와 함께 짓는다(market-model.js) */}
    else if(id==='stage'){
      part(g,cyl,wood,0,.23,0,1.18,.24,1.18);
      part(g,box,dark,0,.6,-.77,1.35,.06,.48);
      for(const x of [-.62,.62])part(g,box,dark,x,.40,-.77,.10,.39,.1);
      for(let i=0;i<7;i++)part(g,box,i%2?cream:wood,-.48+i*.16,.78,-.77,.13,.12,.42-i*.03);
      for(const x of [-.86,.86])part(g,cyl,dark,x,.95,-.52,.055,1.42,.055);
      part(g,box,green,0,1.73,-.52,2.15,.12,.66);
      part(g,box,cream,0,1.60,-.15,2.15,.15,.08);
    }else{
      for(const x of [-.72,.72])for(const z of [-.43,.43])part(g,box,dark,x,.46,z,.12,.66,.12);
      part(g,box,wood,0,.86,0,1.78,.15,1.12);
      part(g,box,green,0,.92,.13,.96,.04,.58);
      part(g,box,cream,-.56,.99,-.2,.3,.12,.24);
      part(g,cyl,cloth,.52,1.05,-.22,.15,.24,.15);
      part(g,box,dark,.1,1,-.33,.45,.09,.1).rotation.y=.3;
      for(const x of [-.8,.8])part(g,cyl,dark,x,1.13,-.55,.06,1.85,.06);
      part(g,box,cloth,0,2.04,-.45,2.05,.12,.66);
    }
    // 움직이지 않는 조각을 한 덩이로 합친다(표지는 글이 있어 따로 둔다)
    if(id!=='market')for(const m of bake(g).children){m.material.roughness=.88;m.receiveShadow=true;}
    // 판은 말 그대로 용도를 드러내고, 장식만으로 끝내지 않는다.
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=80;
    const ctx=canvas.getContext('2d'),paint=()=>{ctx.fillStyle='#eee1bf';ctx.fillRect(0,0,256,80);ctx.strokeStyle='#795b3f';ctx.lineWidth=7;ctx.strokeRect(3,3,250,74);ctx.font=`44px ${SIGN_FONT}`;ctx.fillStyle='#4d392a';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(id==='stage'?'작은 연주':id==='market'?'느티 장터':'만들기',128,41);};
    paint();const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;whenFont(()=>{paint();tex.needsUpdate=true;});
    if(id==='market'){stall=buildStall(tex);g.add(stall.group);continue;}
    part(g,new THREE.PlaneGeometry(1.5,.47),material(0xffffff,{map:tex,side:THREE.DoubleSide}),0,id==='stage'?1.32:1.68,-.10,1,1,1,false);
  }
  // 고른 곤충을 알리는 고리의 빛깔: 경계가 낮을 때, 눈치챘을 때, 달아나기 직전. 눈 덮인 땅에서는 밝은 빛깔이 묻혀 짙은 세 빛깔로 바꾼다(setSeason)
  const insects=[],BUG_RING=0xf5da89,RINGS=[0xf5e6a2,0xf1bf56,0xd87052],RINGS_SNOW=[0xd08a1e,0xbf5f1a,0xa8362a];let rings=RINGS;
  const makeInsect=createInsectModelFactory(),hitMat=new THREE.MeshBasicMaterial({visible:false});
  const ringGeo=new THREE.RingGeometry(.37,.44,20);ringGeo.rotateX(-Math.PI/2);
  function buildBug(slot){
    const g=new THREE.Group();g.userData.special='life:bug:'+slot;root.add(g);
    const hit=part(g,sphere,hitMat,0,0,0,.60,.5,.60,false);
    const ring=part(g,ringGeo,new THREE.MeshBasicMaterial({color:BUG_RING,transparent:true,opacity:.9,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false}),0,-.01,0,1,1,1,false);
    ring.visible=false;insects.push({g,hit,ring,model:null,species:null,models:new Map()});
  }
  for(let i=0;i<4;i++)buildBug(i);
  const modelOf=(slot,id)=>{if(!slot.models.has(id))slot.models.set(id,makeInsect(id));return slot.models.get(id);};
  // 광장 벤치를 누르는 자리(보이지 않는 상자). 벤치 그림은 commons-view.js 가 그린다
  const benches=BENCH_SEATS.map((seat,i)=>{const g=new THREE.Group();g.name='BenchSeat';g.userData.special='life:bench:'+i;g.position.set(seat.x,0,seat.z);g.rotation.y=seat.face;root.add(g);part(g,box,hitMat,0,.5,-.02,1.6,.95,.62,false);return g;});
  return {
    // 계절(src/season.js): 곤충을 알리는 밝은 고리는 눈 덮인 땅에서 묻혀 짙은 빛깔로 바꾼다.
    // 2026-12-24: 고리의 빛깔은 update 가 화면마다 경계에 따라 다시 칠하므로, 여기서 칠한 것만으로는 보이는 곤충에서 곧 덮였다.
    // 세 단계의 빛깔을 계절에 맞춰 들고 있다가 update 가 쓴다. 보이지 않는 곤충의 고리도 같은 빛깔로 맞춰 둔다
    setSeason(season){const mark=seasonMark('bug',BUG_RING,season);rings=mark===BUG_RING?RINGS:RINGS_SNOW;for(const b of insects)b.ring.material.color.setHex(mark);},
    // 좌판 위에 그날 나온 물건을 올린다. 같은 물건이면 아무것도 하지 않는다
    setStall(items){stall?.setStall(items);},
    // 곤충은 종마다 처음 보일 때 몸과 날개 그림을 만들어, 걷다가 멈칫했다(2026-12-26). 화면마다 하나씩 미리 만들게 warm-up.js 에 넘긴다
    // 네 자리가 몸과 그림을 함께 쓰므로 한 자리의 것만 만들어도 된다
    warm:INSECT_MODEL_IDS.map(id=>()=>modelOf(insects[0],id).root),
    facilities,targets:[...Object.values(facilities),...insects.map(b=>b.g),...benches],
    update(bugs,t,show,selected=null){
      for(let i=0;i<insects.length;i++){
        const slot=insects[i],{g,ring}=slot,b=bugs[i];
        // 잡히거나 달아난 곤충은 쉬는 동안(cooldown) 보이지 않는다. 다만 떠나는 짧은 몸짓(leave) 동안은 보인다
        const leave=b?.leave||null;
        g.visible=!!show&&!!b&&(!b.cooldown||!!leave);
        if(!g.visible)continue;
        if(slot.species!==b.species.id){
          if(slot.model)g.remove(slot.model.root);
          slot.model=modelOf(slot,b.species.id);slot.species=b.species.id;g.add(slot.model.root);
        }
        const fly=b.species.kind==='fly',hop=b.species.kind==='hop';
        const pose=leave?leavePose(leave.why,b.species.kind,leave.t/BUG_LEAVE[leave.why],calm):null;
        const rest=fly?.70:hop?.32:.22,bob=leave?0:fly?(calm?0:Math.sin(t*2+i)*.10):hop?(calm?0:Math.max(0,Math.sin(t*3+i))*.20):0;
        g.position.set(b.x+(pose?leave.dx*pose.along:0),rest+bob+(pose?pose.lift:0),b.z+(pose?leave.dz*pose.along:0));
        g.rotation.y=pose&&!calm?Math.atan2(leave.dx,leave.dz):b.face;
        slot.model.animate(t+i*.1,calm,leave?.why==='release');
        g.scale.setScalar((fly?1.30:1.45)*Math.max(.001,pose?pose.scale:appearScale(b.appear,calm)));
        ring.visible=!leave&&(b===selected||b.alert>.35);ring.position.y=-g.position.y/g.scale.y+.015;ring.material.color.setHex(rings[b.alert>.65?2:b.alert>.35?1:0]);
      }
    }
  };
}
