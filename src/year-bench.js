// 작업대와 장터는 월드 카메라와 터치 판정을 사용한다. 거래와 소지품은 year-rules에서만 바뀐다.
import * as T from './three.js';
import {sites} from './year-sites.js';

const honey=0xeb9f32,cream=0xffefca,brown=0x814926,green=0x328474,red=0xd65943;
export function makeBench(build,calm){
  const root=new T.Group(),tray=new T.Group();
  tray.position.z=1.48;root.add(tray);
  root.name='Year-bench';root.visible=false;
  // 하나의 렌더러와 재질을 공유한다. 장식은 판정에 참여하지 않는다.
  function visual(draw){
    const mesh=build(draw);
    mesh.raycast=()=>{};mesh.visible=false;tray.add(mesh);return mesh;
  }
  const surface=visual((box,orb)=>{
    for(let i=-1;i<=1;i++){
      box(i===0?0xb87847:0xc88c56,0,-.49,i*.48,3.86,.16,.47);
      orb(i===0?green:cream,1.28*i,-.37,0,.55,.075,.50);
    }
    for(const d of [-1,1]){
      box(brown,d*1.55,-1.12,0,.20,1.16,.26);
      box(0xf3c46b,d*1.55,-.61,.59,.26,.10,.12);
    }
    box(brown,0,-.67,0,3.68,.21,1.25);
    box(green,0,-.66,.65,.81,.23,.06);
    orb(honey,0,-.66,.7,.07,.07,.05);
  });
  surface.visible=true;
  const props={
    apple:visual((box,orb)=>{
      for(const d of [-1,1])orb(red,.105*d,0,0,.32,.37,.34);
      box(brown,0,.40,0,.08,.26,.07,-.19);
      orb(0x75a74b,.17,.49,0,.18,.08,.1,.37);
    }),
    honey:visual((box,orb)=>{
      orb(honey,0,-.04,0,.39,.36,.36);
      box(cream,0,0,.33,.36,.21,.04);
      box(brown,0,.31,0,.49,.12,.47);box(cream,0,.40,0,.54,.07,.51);
    }),
    wool:visual((box,orb)=>{
      for(const x of [-.23,0,.23])orb(cream,x,x===0?.15:-.08,0,.27,.27,.27);
      box(red,0,0,.17,.15,.5,.34);
    }),
    crystal:visual((box,orb)=>{
      for(const d of [-1,0,1])orb(d===0?0x9ce6f1:0x469ab8,d*.24,0,0,.16,d===0?.56:.34,.21,-d*.32);
    }),
    pearl:visual((box,orb)=>{
      orb(0xe79473,0,-.23,0,.46,.15,.41);
      orb(0xfff9ed,0,.08,0,.33,.34,.33);
      orb(0xa8c6e0,.13,.01,.28,.095,.095,.05);
    }),
    pie:visual((box,orb)=>{
      orb(cream,0,-.28,0,.55,.09,.5);
      orb(brown,0,-.13,0,.47,.21,.44);
      orb(red,0,-.01,0,.44,.14,.4);
      for(const x of [-.21,0,.21]){
        box(honey,x,.12,0,.07,.05,.66);box(honey,0,.126,x,.66,.05,.07);
      }
    }),
    cloth:visual(box=>{
      for(let j=0;j<3;j++)box(j===1?cream:green,0,-.26+j*.18,0,.84,.17,.66);
      for(const x of [-.28,.28])box(honey,x,-.07,.04,.075,.56,.69);
    }),
    lamp:visual((box,orb)=>{
      orb(0xffd363,0,.01,0,.36,.39,.30);
      for(const d of [-1,1]){
        box(green,0,d*.35,0,.6,.1,.5);box(brown,d*.24,0,.21,.05,.62,.05);
      }
      orb(cream,0,.48,0,.11,.11,.11);
    }),
    basket:visual((box,orb)=>{
      for(let j=0;j<3;j++)box(j===1?brown:honey,0,-.3+j*.15,0,.74+j*.07,.14,.59);
      for(const d of [-1,1])box(brown,d*.32,.23,0,.09,.39,.09);
      box(brown,0,.42,0,.72,.09,.09);
    }),
    rope:visual((box,orb)=>{
      for(let j=0;j<12;j++)orb(j%2?brown:honey,.31*Math.cos(j*Math.PI/6),.31*Math.sin(j*Math.PI/6),0,.13,.13,.13);
      box(cream,.31,0,0,.25,.17,.26);
    }),
    coin:visual((box,orb)=>{
      for(let j=0;j<4;j++)orb(j%2?0xffcb53:0xe4932b,.04*(j%2),-.27+j*.15,0,.4,.15,.36);
    }),
  };
  const residents=[red,green,0x8955a2].map((coat,i)=>visual((box,orb)=>{
    const hair=[0x563e35,0x333438,0x875635][i];
    orb(coat,0,-.14,0,.43,.42,.35);
    orb(hair,0,.44,-.06,.52,.50,.42);
    orb(0xffc998,0,.41,.08,.45,.42,.39);
    for(const d of [-1,1]){
      orb(hair,.36*d,.64,.19,.16,.17,.17);
      orb(0x3d3026,.16*d,.48,.44,.046,.07,.043);
      orb(0xf18d78,.25*d,.34,.38,.066,.035,.04);
      orb(0xffc998,.34*d,-.04,.27,.12,.12,.12);
      box(brown,d*.046,.29,.46,.11,.03,.03,d*.30);
    }
    orb(coat,0,.84,0,.54,.21,.42);orb(honey,.30,.89,.31,.115,.11,.10);
    box(cream,0,.02,.34,.34,.07,.08);
  }));
  const highlight=visual((box,orb)=>{
    for(const d of [-1,1])orb(0xffcf5b,d*.48,.1,0,.06,.14,.06);
    box(0xfff2a9,0,.68,0,.36,.08,.07);box(0xfff2a9,0,.68,0,.08,.36,.07);
  });
  const pad=new T.SphereGeometry(.57,12,8),invisible=new T.MeshBasicMaterial({visible:false});
  const targets=['left','middle','right'].map((name,i)=>{
    const hit=new T.Mesh(pad,invisible);hit.name='Year-bench-'+name;
    hit.position.set((i-1)*1.28,0,0);
    hit.raycast=function(ray,hits){if(root.visible&&this.visible)T.Mesh.prototype.raycast.call(this,ray,hits);};
    tray.add(hit);return hit;
  });
  const all=[...Object.values(props),...residents,highlight];
  let active=[];
  function place(mesh,x,y=0,scale=1){
    mesh.visible=true;mesh.position.set(x,y,0);mesh.scale.setScalar(scale);mesh.rotation.z=0;
  }
  function sync(site,action,selected,season){
    const [ ,x,z]=sites[site],delivery=site==='market';
    root.position.set(x,2.75,z);root.visible=true;
    for(const mesh of all)mesh.visible=false;
    for(const hit of targets){hit.visible=false;delete hit.userData.special;}
    const enable=(index,key)=>{
      targets[index].visible=true;
      targets[index].userData.special='life:year:'+site+':bench-'+key;
    };
    const parts=Object.keys(action.cost);
    const ready=parts.every(key=>selected.includes(key));
    active=[];
    parts.forEach((key,i)=>{
      const mesh=props[key],side=i?1:-1;
      if(selected.includes(key)){
        if(!ready||delivery)place(mesh,delivery?0:side*.23,delivery?0:-.08,delivery?1:.72);
      }else{
        place(mesh,side*1.28);enable(i?2:0,key);active.push(mesh);
      }
    });
    if(delivery){
      const actor=residents[[0,1,2,0][season]];
      place(actor,1.28,.12);
      if(ready){enable(2,'finish');place(highlight,1.28,.74,.76);active.push(actor);}
    }else if(ready){
      const product=props[action.id];place(product,0,.05);
      enable(1,'finish');place(highlight,0);active.push(product);
    }
  }
  return {root,sync,close(){root.visible=false;active=[];},
    update(time){if(!calm)for(const mesh of active)mesh.rotation.z=.055*Math.sin(time*4);}};
}
