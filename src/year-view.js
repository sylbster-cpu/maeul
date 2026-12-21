import * as T from './three.js';
import { sites } from './year-sites.js';
import { remaining } from './year-rules.js';

// 작은 부품은 색을 꼭짓점에 입혀 장소별로 한 번에 그린다.
export function yearView(view, calm, guest){
  const mat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const cube=new T.BoxGeometry(), ball=new T.IcosahedronGeometry(1,0);
  const shapes={}, stock={}, wood=0x975637, dark=0x493436, ivory=0xfff2ce, gold=0xffb526, red=0xde4b41, sea=0x329993;
  function build(draw){
    const pos=[],colors=[];
    function part(geo,color,x,y,z,w,h,d,tilt=0){
      const attr=geo.attributes.position,c=new T.Color(color),v=new T.Vector3();
      for(let i=0;i<(geo.index?.count??attr.count);i++){
        v.fromBufferAttribute(attr,geo.index?geo.index.getX(i):i);
        const a=v.x*w,b=v.y*h;
        pos.push(x+a*Math.cos(tilt)-b*Math.sin(tilt),y+a*Math.sin(tilt)+b*Math.cos(tilt),z+v.z*d);
        colors.push(c.r,c.g,c.b);
      }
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
          orb(0x5da452,a*.53,2,0,.94,.9,.94);
        }
        orb(0x94bd4d,0,2.65,0,1,1,1);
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
  const flags=build((box)=>{
    for(let j=-3;j<=3;j++)box([red,sea,gold][(j+3)%3],j*.38,2.51+.035*j*j,0,.26,.31,.12,j*.16);
  });
  const lights=build((box,orb)=>{
    for(const a of [-1,1])orb(gold,a*1.22,1.55,.34,.25,.38,.25);
  });
  shapes.fair.add(flags,lights);
  if(!guest)view.addLifeTargets(Object.values(shapes));
  cube.dispose();ball.dispose();
  let time=0;
  return {
    sync(s){
      flags.visible=s.held;lights.visible=!!(s.lit||s.played);
      for(const [id,parts] of Object.entries(stock))parts.forEach((part,index)=>{part.visible=index<remaining(s,id);});
    },
    update(dt){if(!calm){time+=dt;shapes.boat.position.y=.04*Math.sin(time*2);shapes.boat.rotation.z=.04*Math.cos(time*1.6);}},
  };
}
