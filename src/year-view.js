import * as T from './three.js';
import {makeBench} from './year-bench.js';
import { sites } from './year-sites.js';
import { careActivity, remaining } from './year-rules.js';

// 가로로 짧은 화면에서만 오른쪽 돌봄 창과 여백을 비워 둔다.
// 1칸을 63px로 그리면 재료 간격은 약 82px. 카메라 쪽으로 나온 재료의 높이도 맞춘다.
function fieldFrame(w,h){
  if(w<540||h<310||h>500||w/h<4/3)return null;
  return {size:h/126,right:Math.min(210,Math.max(156,w*.25))+24,lift:1.48*Math.sin(Math.PI*24/180)};
}

// 작은 부품은 색을 꼭짓점에 입혀 장소별로 한 번에 그린다.
export function yearView(view, calm, guest){
  const mat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const cube=new T.BoxGeometry(), ball=new T.IcosahedronGeometry(1,0);
  const shapes={}, stock={}, wood=0x975637, dark=0x493436, ivory=0xfff2ce, gold=0xffb526, red=0xde4b41, sea=0x329993;
  const foliage=[];
  function build(draw){
    const pos=[],colors=[];
    function part(geo,color,x,y,z,w,h,d,tilt=0){
      const attr=geo.attributes.position,c=new T.Color(color),v=new T.Vector3();
      const start=pos.length/3;
      for(let i=0;i<(geo.index?.count??attr.count);i++){
        v.fromBufferAttribute(attr,geo.index?geo.index.getX(i):i);
        const a=v.x*w,b=v.y*h;
        pos.push(x+a*Math.cos(tilt)-b*Math.sin(tilt),y+a*Math.sin(tilt)+b*Math.cos(tilt),z+v.z*d);
        colors.push(c.r,c.g,c.b);
      }
      return [start,pos.length/3];
    }
    draw(part.bind(null,cube),part.bind(null,ball));
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    return new T.Mesh(g,mat);
  }
  for(const [id,[,x,z]] of Object.entries(sites)){
    const mesh=build((box,orb)=>{
      if(id==='orchard'){
        box(wood,0,1,0,.36,2,.36);
        for(const a of [-1,1]){
          box(wood,a*.34,1.45,0,.18,1,.18,-a*.7);
          foliage.push(orb(0x5da452,a*.53,2,0,.94,.9,.94));
        }
        foliage.push(orb(0x94bd4d,0,2.65,0,1,1,1));
      }else if(id==='hive'){
        for(const a of [-1,1])box(wood,a*.46,.28,0,.15,.56,.72);
        for(let j=0;j<4;j++)box(j%2?gold:ivory,0,.58+.26*j,0,1.25,.24,.96);
        box(dark,0,.63,.49,.54,.1,.04);
        box(sea,0,1.54,0,1.53,.17,1.19);
        // 꿀단지는 통과 겹치지 않는 앞쪽 선반에 놓인다.
        box(wood,0,.48,.68,1.24,.14,.58);
        for(const a of [-1,1]){
          orb(gold,a*.74,1.91+a*.15,0,.2,.16,.15);
          box(dark,a*.74,1.91+a*.15,0,.07,.29,.28);
          orb(ivory,a*.74,2.1+a*.15,0,.11,.15,.24);
        }
      }else if(id==='ranch'){
        for(const a of [-1,1]){
          for(const b of [-1,1])box(dark,a*.43,.3,b*.28,.17,.6,.18);
          orb(dark,.53+a*.34,1.07,.59,.19,.1,.12,a*.3);
        }
        for(let j=0;j<7;j++)orb(ivory,.48*Math.cos(j),.85,.32*Math.sin(j),.53,.62,.51);
        orb(wood,.5,.91,.59,.43,.42,.4);
        orb(ivory,.53,1.29,.62,.41,.27,.37);
        for(const a of [-1,1])orb(dark,.5+a*.16,.96,.91,.055,.075,.06);
        orb(gold,.48,.5,.73,.13,.15,.13);
        // 양의 몸과 묻히지 않는 청록색 수확 바구니. 비어도 자리는 남긴다.
        box(wood,-.35,.16,.78,1.08,.30,.5);
        box(sea,-.35,.33,.78,1.13,.09,.55);
      }else if(id==='cave'){
        orb(0x67677a,0,.33,0,1.7,1.95,1.14);
        box(dark,0,.75,.68,1.39,1.49,.48);
        for(const a of [-1,1]){
          box(wood,a*.71,.78,.97,.21,1.58,.25);
          orb(0x7cdadd,a*1.08,.48,.78,.24,.62,.23,-a*.25);
        }
        box(wood,0,1.53,.97,1.82,.22,.29);
      }else if(id==='boat'){
        orb(wood,0,.05,0,1.74,.52,.84);
        box(ivory,0,.27,0,2.35,.15,1);
        box(wood,0,1.36,0,.1,2.36,.1);
        for(let j=0;j<9;j++)box(j%3?ivory:red,.065*(9-j),.8+.17*j,0,.13*(9-j),.18,.08);
        box(sea,-.3,2.36,0,.61,.29,.08);
      }else{
        const color=id==='shop'?sea:id==='market'?red:0x8565ba;
        for(const a of [-1,1])box(wood,a*.99,1,0,.13,2,.14);
        for(let j=-3;j<=3;j++)box(j%2?color:ivory,j*.34,2.21-.07*Math.abs(j),0,.35,.22,1.46);
        box(wood,0,.41,.39,2,.82,.55);
        box(gold,0,.82,.39,2.18,.09,.66);
        box(color,0,1,0,.54,.71,.42);
        orb(dark,0,1.48,0,.46,.46,.39);
        orb(0xffc08d,0,1.41,.15,.39,.38,.35);
        for(const a of [-1,1])orb(dark,a*.14,1.45,.44,.05,.07,.06);
        orb(color,0,1.79,.04,.49,.23,.45);
        for(let j=0;j<3;j++)orb([red,gold,sea][j],-.79+.29*j,.99,.5,.16,.17,.15);
      }
    });
    mesh.name='Year-'+id;
    mesh.position.set(x,0,z);
    mesh.rotation.y=id==='boat'?Math.PI+.35:.47;
    mesh.userData.special='life:year:'+id;
    // 두 수확 묶음은 각각 하나의 메시여서 남은 수확량만큼만 표시한다.
    if(['orchard','hive','ranch'].includes(id)){
      stock[id]=[0,1].map(group=>{
        const part=build((box,orb)=>{
          if(id==='orchard'){
            for(let j=group;j<12;j+=2)orb(red,Math.cos(j*2.4)*(j<8?1.18:.8),j<8?1.94:2.77,Math.sin(j*2.4)*.84,.2,.2,.2);
          }else if(id==='hive'){
            const x=group===0?-.32:.32;
            orb(0xe89d27,x,.76,.78,.24,.24,.23);
            box(dark,x,.95,.78,.23,.13,.23);
            box(ivory,x,1.03,.78,.31,.09,.31);
            box(0xffe1a0,x,.76,.997,.20,.16,.038);
          }else{
            const x=group===0?-.6:-.10;
            orb(ivory,x,.55,.85,.24,.23,.25);
            // 매듭이 있는 밝은 양털 꾸러미를 어두운 리본으로 둘러 구별한다.
            orb(0xfffbeb,x-.07,.63,.85,.16,.17,.17);
            box(0xa96359,x+.02,.56,.85,.095,.43,.46,-.13);
          }
        });
        part.name='Year-'+id+'-stock-'+group;
        // Raycaster는 보이지 않는 자식도 검사하므로 수확한 묶음은 직접 맞지 않게 한다.
        part.raycast=function(raycaster,hits){if(this.visible)T.Mesh.prototype.raycast.call(this,raycaster,hits);};
        mesh.add(part);return part;
      });
    }
    view.outside.add(mesh);shapes[id]=mesh;
  }
  // 4계절 장식을 미리 묶어 두고, 계절마다 한 벌씩만 그린다. 이동과 터치 판정에는 참여하지 않는다.
  function decorate(parent,name,mesh){
    mesh.name='Year-'+name;
    mesh.raycast=()=>{};
    parent.add(mesh);return mesh;
  }
  const colors=[0xf68faa,0x309cae,0xe27b32,0x96c7e3];
  // 사과와 가지는 건드리지 않고 계절이 바뀔 때만 세 잎 덩이의 색을 바꾼다.
  const leafColors=[[0x89b85c,0xffb6b4,0xffd4cf],[0x418958,0x61a94e,0x9cc64a],
    [0xd07135,0xd89932,0xf4bb4e],[0x609392,0x92bcb8,0xe4f5ff]];
  let current=-1;
  function changeLeaves(i){
    const attr=shapes.orchard.geometry.attributes.color;
    foliage.forEach(([start,end],j)=>{
      const c=new T.Color(leafColors[i][j]);
      for(let n=start;n<end;n++)attr.setXYZ(n,c.r,c.g,c.b);
    });
    attr.needsUpdate=true;
  }
  function blossom(orb,x,y,z,r){
    for(let j=0;j<5;j++){
      const a=j*2*Math.PI/5;
      orb(0xffb5bf,x+r*Math.cos(a),y+r*Math.sin(a),z,r*.82,r*.82,r*.59);
    }
    orb(gold,x,y,z+.05,r*.65,r*.65,r*.65);
  }
  const seasons=colors.map((tint,i)=>{
    const canopy=build((box,orb)=>{
      // 마당 입구 양옆에 한 계절의 풍경을 같은 그리기 묶음 안에 넣는다.
      for(const sign of [-1,1]){
        const x=sign*1.38,z=.34;
        if(i===0){
          box(wood,x,.21,z,.58,.42,.51);
          orb(0x69aa67,x,.48,z,.38,.25,.34);
          blossom(orb,x,.67,z+.16,.14);
        }else if(i===1){
          box(wood,x,.54,z,.06,1.08,.06);
          for(let j=-2;j<=2;j++)box(j%2?ivory:sea,x+j*.18,1.07-.04*Math.abs(j),z,.2,.1,.76,-.21*j);
          box(tint,x,.32,z+.05,.55,.12,.48);
        }else if(i===2){
          for(let j=-1;j<=1;j++)orb(j?0xe38025:0xffb436,x+j*.17,.31,z,.24,.32,.35);
          box(0x537643,x,.67,z,.09,.21,.1,sign*.29);
        }else{
          orb(ivory,x,.37,z,.42,.44,.41);orb(0xfffefa,x,.93,z,.32,.31,.31);
          box(red,x,.71,z,.61,.13,.55);
          for(const s of [-1,1])orb(dark,x+.11*s,.99,z+.29,.04,.04,.04);
          orb(0xf59435,x,.89,z+.35,.055,.05,.14);
        }
      }
      for(const a of [-1,1]){
        const x=a*.91;
        if(i===0){
          box(wood,x,2.49,0,.12,.89,.14,a*.4);
          blossom(orb,x,2.78,.03,.23);blossom(orb,x-a*.28,2.57,.14,.14);
        }else if(i===1){
          for(let j=0;j<3;j++)orb(j%2?ivory:tint,x-a*j*.29,2.57+.09*(j%2),.18,.22,.15,.13);
          box(wood,x,2.96,0,.055,.65,.06);
          box(tint,x,2.78,.05,.63,.14,.23);
          for(let j=0;j<4;j++)box(ivory,x+a*.14,2.91+j*.1,0,.3-j*.06,.11,.08);
        }else if(i===2){
          for(let j=0;j<4;j++)orb(j%2?tint:red,x-a*.17*j,2.41+j*.12,.04,.27,.13,.14,a*(j%2?-.5:.53));
        }else{
          for(let j=0;j<4;j++)orb(0xfffefa,x-a*.27*j,2.19+.06*j,.05,.35,.17,.73);
          box(wood,x,2.56,0,.065,.45,.09);
          orb(0xffc05c,x,2.79,.02,.22,.29,.2);
          box(red,x,3.06,0,.36,.09,.31);
        }
      }
      if(i===2)orb(0xffda78,0,2.92,-.04,.49,.49,.17);
    });
    const trim=build((box,orb)=>{
      for(const a of [-1,1]){
        if(i===0)blossom(orb,a*.97,1.72,.57,.14);
        if(i===1){
          box(wood,a*.97,1.72,.55,.04,.46,.04);
          orb(tint,a*.97,1.69,.55,.15,.16,.15);
          box(ivory,a*.97,1.39,.55,.13,.29,.04,a*.25);
        }
        if(i===2)for(const b of [-1,1])orb(b===1?red:tint,a*.97+.07*b,1.74+.1*b,.55,.12,.22,.11,-.4*b);
        if(i===3)orb(0xf7fcff,a*.69,2.24,.1,.58,.21,.76,-.2*a);
      }
    });
    const banner=build((box,orb)=>{
      for(let j=-3;j<=3;j++){
        const y=2.33+.034*j*j;
        box(wood,j*.37,y,.8,.40,.043,.04,j*.17);
        box(j%2?tint:ivory,j*.37,y-.18,.81,.28,.33,.07,j*.17);
        orb(j%2?gold:tint,j*.37,y-.18,.86,.073,.073,.035);
      }
    });
    return [decorate(shapes.fair,'season-'+i,canopy),decorate(shapes.market,'market-'+i,trim),
      decorate(shapes.shop,'shop-'+i,new T.Mesh(trim.geometry,mat)),decorate(shapes.fair,'flags-'+i,banner)];
  });
  const lights=decorate(shapes.fair,'lights',build((box,orb)=>{
    for(const a of [-1,1]){
      box(wood,a*1.17,1.88,.44,.05,.51,.06);
      orb(gold,a*1.17,1.55,.44,.23,.34,.23);
      for(const y of [1.26,1.84])box(red,a*1.17,y,.44,.29,.09,.27);
    }
  }));
  // 사계절 마당에 주민이 들고 온 물건을 올려 둔다. 같은 계절에 다시 도와도 장식은 늘어나지 않는다.
  const gifts=colors.map((tint,i)=>decorate(shapes.fair,'gift-'+i,build((box,orb)=>{
    const x=[-.74,.74,-.26,.26][i],z=.83;
    if(i===1){
      box(sea,x,.97,z,.38,.11,.28);
      orb(0xffcc5b,x,1.24,z,.21,.29,.19);
      box(sea,x,1.51,z,.37,.08,.27);orb(ivory,x,1.61,z,.075,.085,.07);
    }else if(i===3){
      box(sea,x,.92,z,.44,.09,.47);
      box(sea,x,.55,z+.2,.44,.82,.08);
      for(const y of [.24,.34])box(ivory,x,y,z+.25,.44,.045,.03);
      for(let j=-2;j<=2;j++)box(gold,x+j*.085,.12,z+.2,.046,.13,.05);
    }else{
      orb(tint,x,.97,z,.25,i===0?.06:.16,.22);
      orb(0xf8b04d,x,i===0?1.05:1.14,z,.21,.10,.19);
      for(const a of [-1,1])box(red,x+a*.06,i===0?1.13:1.22,z,.03,.06,.21,.1);
    }
  })));
  // 현장 관찰용 가까운 가지·꽃·털실. 평소 경치와 수확 묶음은 그대로 남긴다.
  // 재료 세 개를 현재 카메라 쪽에서 나란히 보여 주고 각 물체에 직접 닿는 판정을 둔다.
  const field=new T.Group(),slots=[],stages={};
  field.name='Year-field';field.visible=false;
  let fieldSite='';
  const bench=guest?null:makeBench(build,calm);
  const tools={};
  const heights={orchard:2.35,hive:1.92,ranch:2.10};
  if(!guest){
    const kinds=['ripe','green','golden','bee','bud','flower','tangle','smooth'];
    const models={};
    for(const kind of kinds)models[kind]=build((box,orb)=>{
      if(['ripe','green','golden'].includes(kind)){
        const r=kind==='ripe'?.39:kind==='golden'?.31:.23;
        const color=kind==='ripe'?red:kind==='golden'?0xe6b541:0x83ad4c;
        orb(color,-r*.17,0,0,r*.85,r,r);orb(color,r*.17,0,0,r*.85,r,r);
        box(wood,0,r+.09,0,.075,.21,.075,-.16);
        orb(0x54884b,.14,r+.14,0,.19,.075,.095,.30);
      }else if(['bee','bud','flower'].includes(kind)){
        box(0x54884b,0,-.25,0,.07,.55,.07);
        orb(0x70a959,-.12,-.19,0,.19,.07,.10,-.40);
        if(kind==='bud')orb(0x88a94c,0,.07,0,.20,.25,.19);
        else {
          for(let j=0;j<5;j++)orb(0xeeb6ba,.25*Math.cos(j*Math.PI*2/5),.10+.25*Math.sin(j*Math.PI*2/5),0,.18,.17,.13);
          orb(gold,0,.10,.09,.145,.145,.10);
          if(kind==='bee'){
            orb(gold,.25,.37,.18,.22,.13,.13);
            box(dark,.19,.37,.18,.065,.23,.23,-.15);
            box(dark,.31,.37,.18,.065,.22,.20,-.15);
            orb(ivory,.15,.52,.18,.125,.10,.16,.35);
            orb(ivory,.33,.52,.18,.125,.10,.16,-.35);
          }
        }
      }else{
        orb(0xf6dfac,0,-.04,0,.43,.29,.30);
        for(const x of [-.19,0,.19])box(0xb38b64,x,-.02,.27,.06,.35,.065);
        if(kind==='tangle'){
          box(0x946448,0,.02,.32,.07,.70,.07,.83);
          box(0x946448,0,.02,.33,.07,.70,.07,-.83);
        }
      }
    });
    const check=build((box)=>{
      box(0x48834c,-.09,.53,0,.095,.23,.075,.80);
      box(0x48834c,.09,.61,0,.095,.40,.075,-.80);
    });
    // 각 현장에 어울리는 받침을 한 메시로 그린다. 눌러야 하는 곳은 재료뿐이다.
    stages.orchard=build((box,orb)=>{
      box(wood,0,.57,-.16,3.12,.15,.17);
      box(wood,0,.57,-.57,.18,.17,.82);
      for(const x of [-1.38,1.38])orb(0x6a9b52,x,.56,-.16,.36,.17,.19);
    });
    stages.hive=build((box)=>{
      box(wood,0,-.48,0,3.54,.19,.73);
      box(0x537948,0,-.36,0,3.40,.07,.61);
      for(const x of [-1.48,1.48])box(wood,x,-1.25,0,.18,1.34,.18);
    });
    stages.ranch=build((box)=>{
      box(wood,0,-.38,0,3.54,.18,.76);
      box(sea,0,-.26,0,3.43,.07,.66);
      for(const x of [-1.48,1.48])box(wood,x,-1.28,0,.19,1.64,.19);
    });
    for(const mesh of Object.values(stages)){mesh.position.z=1.48;mesh.visible=false;mesh.raycast=()=>{};field.add(mesh);}
    // 화면에서 작은 열매도 손가락으로 고를 수 있게 그려지지 않는 둥근 판정을 공유한다.
    // 세 판정의 중심 간격은 1.30, 지름 1.12라 겹치지 않는다.
    const hitGeo=new T.SphereGeometry(.56,12,8),hitMat=new T.MeshBasicMaterial({visible:false});
    for(let index=0;index<3;index++){
      const slot=new T.Group(),visual=new T.Group(),variants={};
      slot.name='Year-field-care-'+index;
      slot.position.set((index-1)*1.30,0,1.48);
      for(const kind of kinds){
        const mesh=new T.Mesh(models[kind].geometry,mat);mesh.visible=false;mesh.raycast=()=>{};
        visual.add(mesh);variants[kind]=mesh;
      }
      const mark=new T.Mesh(check.geometry,mat);mark.visible=false;mark.raycast=()=>{};visual.add(mark);
      const hit=new T.Mesh(hitGeo,hitMat);
      hit.raycast=function(raycaster,hits){if(field.visible)T.Mesh.prototype.raycast.call(this,raycaster,hits);};
      slot.add(visual,hit);field.add(slot);slots.push({slot,visual,variants,mark,age:0});
    }
    tools.orchard=build((box,orb)=>{
      for(let j=0;j<3;j++)box(j===1?wood:gold,0,-.12+j*.1,0,.55+.07*j,.1,.29);
      for(const a of [-1,1])box(wood,a*.21,.19,0,.05,.22,.06);
      box(wood,0,.30,0,.46,.05,.06);
    });
    tools.hive=build((box,orb)=>{
      box(wood,.14,.14,0,.10,.73,.1,-.76);
      for(let j=0;j<3;j++)orb(j%2?wood:gold,-.14+j*.07,-.15+j*.07,0,.16,.12,.12);
      orb(gold,-.18,-.42,0,.06,.1,.06);
    });
    tools.ranch=build(box=>{
      box(wood,0,0,0,.64,.13,.12);
      for(let j=-2;j<=2;j++)box(ivory,j*.13,-.16,0,.052,.25,.06);
    });
    for(const tool of Object.values(tools)){tool.visible=false;tool.raycast=()=>{};field.add(tool);}
    view.outside.add(field);view.outside.add(bench.root);
    view.addLifeTargets([...Object.values(shapes),field,bench.root]);
  }
  cube.dispose();ball.dispose();
  function endField(){
    fieldSite='';field.visible=false;bench?.close();
    for(const tool of Object.values(tools))tool.visible=false;
    for(const slot of slots){slot.age=0;slot.visual.scale.setScalar(1);slot.visual.rotation.z=0;slot.visual.position.set(0,0,0);}
  }
  function syncField(s){
    if(!fieldSite)return;
    const activity=careActivity(s,fieldSite);
    if(!activity){endField();return;}
    for(const tile of activity.tiles){
      const {slot,variants,mark}=slots[tile.index];
      const kind=tile.done&&tile.kind==='tangle'?'smooth':tile.kind;
      for(const [name,mesh] of Object.entries(variants))mesh.visible=name===kind;
      mark.visible=tile.done;
      slot.userData.special='life:year:'+fieldSite+':'+tile.id;
      slot.userData.kind=kind;slot.userData.done=tile.done;
    }
  }
  function orientField(){
    const right=view.screenRight?.();
    if(right){
      field.rotation.y=Math.atan2(-right.z,right.x);
      if(bench)bench.root.rotation.y=field.rotation.y;
    }
  }
  let time=0;
  return {
    sync(s){
      const season=s.turn%4;
      if(season!==current){current=season;changeLeaves(season);}
      seasons.forEach(([canopy,market,shop,flags],i)=>{
        canopy.visible=market.visible=shop.visible=i===season;
        flags.visible=i===season&&s.held;
        gifts[i].visible=!!s.deliveries[i];
      });
      lights.visible=!!(s.lit||s.played);
      for(const [id,parts] of Object.entries(stock))parts.forEach((part,index)=>{part.visible=index<remaining(s,id);});
      syncField(s);
    },
    openField(site,s){
      if(guest||!Object.prototype.hasOwnProperty.call(heights,site)||!careActivity(s,site))return false;
      endField();
      fieldSite=site;const [,x,z]=sites[site];
      field.position.set(x,heights[site],z);
      for(const [id,mesh] of Object.entries(stages))mesh.visible=id===site;
      orientField();syncField(s);field.visible=true;return true;
    },
    bench(site,action,selected,season){
      if(!bench)return;
      bench.sync(site,action,selected,season);orientField();
    },
    closeField:endField,
    fieldFocus(){
      const target=bench?.root.visible?bench.root:field;
      if(!target.visible)return null;
      orientField();
      const {x,y,z}=target.position;
      return {x,y,z,framing:fieldFrame};
    },
    pulse(index){
      if(!fieldSite||calm||!slots[index])return;
      slots[index].age=.28;
      const tool=tools[fieldSite];
      tool.visible=true;tool.userData.age=.52;tool.userData.x=slots[index].slot.position.x;
      tool.position.set(tool.userData.x,0,1.96);
    },
    update(dt){
      if(!calm){time+=dt;shapes.boat.position.y=.04*Math.sin(time*2);shapes.boat.rotation.z=.04*Math.cos(time*1.6);}
      if(!calm&&current>=0){
        const [,market,shop,flags]=seasons[current];
        if(flags.visible)flags.rotation.x=.035*Math.sin(time*2.2);
        if(current===1){
          market.rotation.z=.028*Math.sin(time*2.7);
          shop.rotation.z=.028*Math.sin(time*2.7+.8);
        }
      }
      if(bench?.root.visible){orientField();bench.update(time);}
      if(fieldSite){
        orientField();
        const tool=tools[fieldSite];
        if(tool.visible){
          const t=1-(tool.userData.age=Math.max(0,tool.userData.age-dt))/.52;
          const x=tool.userData.x;
          tool.visible=t<1;
          if(fieldSite==='orchard')tool.position.set(x,-.69+.32*Math.sin(t*Math.PI),2);
          else if(fieldSite==='hive')tool.position.set(x+.38-.4*t,.46+.2*Math.sin(t*Math.PI),2);
          else tool.position.set(x-.32+.64*t,.25,2);
        }
        for(const item of slots)if(item.age>0){
          item.age=Math.max(0,item.age-dt);
          // 사과는 흔들리고, 벌과 꽃은 위로 솟고, 빗질한 타래가 옆으로 펴진다. 판정은 고정한다.
          const p=item.age/.28,bounce=Math.sin(Math.PI*p),sway=Math.sin(2*Math.PI*p)*bounce;
          if(fieldSite==='orchard'){
            item.visual.rotation.z=.4*sway;item.visual.position.y=-.19*bounce;
          }else if(fieldSite==='hive'){
            item.visual.position.set(.16*sway,.22*bounce,0);
          }else item.visual.scale.set(1+.22*bounce,1-.17*bounce,1);
        }
      }
    },
  };
}
