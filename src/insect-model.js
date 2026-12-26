// 종별 곤충의 실제 3D 몸통. 판정용 메시는 village-life-view.js에 그대로 둔다.
// 작은 화면에서는 다리·더듬이·등 무늬가 읽히도록 크기만 조금 과장한다.
// 몸, 다리, 무늬를 정점 색상 한 묶음으로 합쳐 곤충마다 몸통 그리기 한 번만 사용한다.
import * as THREE from './three.js';
import { drawInsectWing } from './insect-art.js';

const ball=new THREE.SphereGeometry(1,12,8).toNonIndexed();
const smallBall=new THREE.SphereGeometry(1,6,4).toNonIndexed();
const limb=new THREE.CylinderGeometry(.72,1,1,6,1).toNonIndexed();
const up=new THREE.Vector3(0,1,0);
const dark=0x332d24;

// 정점 색상 한 묶음으로 합치는 도우미. 연못가 개구리(pond-frogs.js)도 쓴다
export function builder(){
  const positions=[],normals=[],colors=[];
  const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3();
  const v=new THREE.Vector3(),n=new THREE.Vector3(),color=new THREE.Color();
  const q=new THREE.Quaternion(),p=new THREE.Vector3(),s=new THREE.Vector3();
  function add(geo,point,scale,tint,rotation=null){
    p.set(...point);s.set(...scale);q.copy(rotation||new THREE.Quaternion());
    matrix.compose(p,q,s);normalMatrix.getNormalMatrix(matrix);color.setHex(tint);
    const a=geo.getAttribute('position'),b=geo.getAttribute('normal');
    for(let i=0;i<a.count;i++){
      v.fromBufferAttribute(a,i).applyMatrix4(matrix);n.fromBufferAttribute(b,i).applyMatrix3(normalMatrix).normalize();
      positions.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);colors.push(color.r,color.g,color.b);
    }
  }
  function oval(point,scale,tint,angle=0){
    const r=new THREE.Quaternion().setFromAxisAngle(up,angle);add(Math.min(...scale)<.025||Math.max(...scale)<.052?smallBall:ball,point,scale,tint,r);
  }
  function rod(a,b,r,tint){
    const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A);
    const len=d.length();if(len<.0001)return;
    const rot=new THREE.Quaternion().setFromUnitVectors(up,d.normalize());
    add(limb,A.add(B).multiplyScalar(.5).toArray(),[r,len,r],tint,rot);
  }
  const chain=(pts,r,tint)=>{for(let i=1;i<pts.length;i++)rod(pts[i-1],pts[i],r,tint);};
  function finish(){
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeBoundingSphere();return geo;
  }
  return {oval,rod,chain,finish};
}
// +Z는 머리 쪽(게임의 face/정면 접근과 일치).
// 철 따라 오는 나비(노랑나비, 제비나비, 네발나비)는 몸의 빛깔만 다르다. 날개의 무늬는 insect-art.js 가 그린다
const BUTTERFLY_BODY={cabbage:[0x8a826a,0x655748],swallow:[0x453a2b,0x655748],sulphur:[0x8f8450,0x6d6238],peacock:[0x23292c,0x2f3a3e],comma:[0x6b4a2c,0x573d27]};
function butterfly(b,id){
  const [c,head]=BUTTERFLY_BODY[id];
  b.oval([0,0,-.10],[.037,.039,.15],c);
  b.oval([0,.01,.053],[.058,.057,.095],c);
  b.oval([0,.016,.157],[.042,.045,.043],head);
  for(const k of [-1,1]){
    b.oval([k*.031,.027,.178],[.015,.017,.015],dark);
    const a=[[k*.016,.035,.183],[k*.052,.055,.248],[k*.087,.055,.30]];
    b.chain(a,.008,dark);b.oval(a[2],[.011,.011,.018],dark);
    for(let i=0;i<3;i++)b.chain([[k*.028,-.015,.04-i*.043],[k*.079,-.075,.06-i*.043],[k*.105,-.085,.092-i*.051]],.007,dark);
  }
}
// 배의 두 빛깔(마디마다 번갈아), 가슴, 머리, 눈. 고추잠자리는 배가 붉고 가슴과 머리가 붉은 갈색이다
const DRAGONFLY_BODY={dragonfly:[0x62999e,0x3d6970,0x567e70,0x657b65,0x536e62],darter:[0xc9452f,0x9d3023,0x9a5a36,0x8c4f33,0x7a3527]};
function dragonfly(b,id){
  const [tailA,tailB,chest,head,eye]=DRAGONFLY_BODY[id];
  for(let i=0;i<8;i++){
    const r=.032-i*.0022;b.oval([0,0,-.06-i*.045],[r,r,.030],i%2?tailA:tailB);
  }
  b.oval([0,.014,.060],[.065,.06,.092],chest);b.oval([0,.02,.158],[.055,.04,.041],head);
  for(const k of [-1,1]){
    b.oval([k*.047,.032,.181],[.040,.038,.038],eye);
    for(let i=0;i<3;i++)b.chain([[k*.030,-.025,.092-i*.05],[k*.071,-.060,.12-i*.05],[k*.095,-.073,.16-i*.05]],.008,dark);
  }
}
function hopper(b,id){
  const cricket=id==='cricket',c=cricket?0x72523a:0x758f3e,shade=cricket?0x4b3428:0x495d2c;
  b.oval([0,.017,-.09],[.085,.075,cricket?.17:.22],c);
  b.oval([0,.032,.08],[.092,.082,.095],c);b.oval([0,.036,.19],[.071,.078,.070],c);
  // 길쭉한 접은 앞날개와 그 위에 드러난 좁은 결.
  for(const k of [-1,1]){
    b.oval([k*.032,.067,-.10],[.048,.022,cricket?.165:.225],shade,k*.075);
    b.chain([[k*.020,.089,.035],[k*.040,.088,-.10],[k*.045,.066,-.25]],.006,cricket?0x997459:0xa7ad67);
    b.oval([k*.055,.068,.207],[.022,.027,.025],dark);
    b.chain([[k*.027,.066,.239],[k*.077,.112,.29],[k*(cricket?.16:.105),.123,cricket?.49:.365]],.007,shade);
    // 두 쌍의 가는 앞다리, 각진 뒷다리의 굵은 넓적다리와 긴 종아리.
    for(let i=0;i<2;i++)b.chain([[k*.066,-.02,.10-i*.09],[k*.116,-.077,.13-i*.12],[k*.145,-.144,.16-i*.12]],.012,shade);
    const hip=[k*.053,-.005,-.08],knee=[k*.138,.067,-.23],ankle=[k*.166,-.133,-.075];
    b.rod(hip,knee,.036,c);b.rod(knee,ankle,.013,shade);b.rod(ankle,[k*.205,-.142,-.011],.008,dark);
    for(let j=1;j<4;j++){const t=j/4,x=k*(.138+.028*t),y=.067-.20*t,z=-.23+.155*t;
      b.rod([x,y,z],[x+k*.018,y+.02,z-.014],.005,shade);}
    if(cricket)b.chain([[k*.025,0,-.245],[k*.055,.011,-.33],[k*.076,.02,-.39]],.007,shade);
  }
}
function beetle(b,id){
  const lady=id==='ladybird',jewel=id==='beetle';
  const c=lady?0xba4730:jewel?0x387b66:0x4e3428;
  const rx=lady?.16:jewel?.092:.122,rz=lady?.19:jewel?.25:.205;
  const cy=.025,cz=-.055,ry=lady?.112:jewel?.067:.082;
  const front=cz+rz;
  b.oval([0,cy,cz],[rx,ry,rz],c);
  b.oval([0,.008,front-.005],[rx*.81,ry*.72,lady?.064:.08],lady?dark:jewel?0x39705e:0x563a2b);
  b.oval([0,.003,front+.074],[rx*.48,ry*.54,lady?.038:.06],lady?dark:jewel?0x315248:0x3a2a24);
  // 등껍질의 접합선과 표면 높이. 검은 반점, 구릿빛 줄은 색뿐 아니라 실제 몸에 붙은 형태다.
  const shellY=(x,z)=>cy+ry*Math.sqrt(Math.max(.01,1-(x/rx)**2-((z-cz)/rz)**2));
  const surface=(x,z)=>[x,shellY(x,z)+.003,z];
  b.chain([-.90,-.6,-.25,.1,.5,.85].map(t=>surface(0,cz+rz*t)),.006,lady?0x663024:0x2b342d);
  for(const k of [-1,1]){
    for(let i=0;i<3;i++){
      const z=cz+.12-i*.12;
      b.chain([[k*rx*.72,-.012,z],[k*(rx+.045),-.075,z+.045-i*.03],[k*(rx+.074),-.126,z+.08-i*.08]],.010,dark);
    }
    b.oval([k*rx*.32,.026,front+.105],[.014,.017,.014],dark);
    b.chain([[k*rx*.2,.015,front+.09],[k*rx*.47,.033,front+.145],[k*rx*.68,.018,front+.16]],.007,dark);
    if(lady){
      for(const [x,z,r] of [[.074,.038,.028],[.09,-.081,.03],[.041,-.173,.021]]){
        const sx=k*x,sy=shellY(sx,z);
        b.oval([sx,sy-.004,z],[r,.011,r],0x332a22);
      }
      b.oval([k*.069,.068,front+.005],[.019,.009,.021],0xd9c7a8);
    }else if(jewel){
      b.chain([-.85,-.5,-.1,.3,.65,.88].map(t=>surface(k*rx*.48*Math.sqrt(1-t*t),cz+rz*t)),.013,0xb57844);
      b.chain([-.65,-.2,.28,.65].map(t=>surface(k*rx*.72*Math.sqrt(1-t*t),cz+rz*t)),.005,0x72ab8e);
    }else{
      // 수컷 사슴벌레의 안쪽으로 휜 큰턱과 가지.
      const jaw=[[k*.036,.018,front+.105],[k*.094,.026,front+.16],[k*.103,.034,front+.23],[k*.071,.04,front+.30],[k*.04,.039,front+.33]];
      b.chain(jaw,.018,0x4b3025);b.rod(jaw[2],[k*.052,.036,front+.22],.011,0x4b3025);
      b.rod(jaw[3],[k*.037,.037,front+.27],.009,0x4b3025);
    }
  }
  if(lady)b.oval([0,shellY(0,.065)+.002,.065],[.025,.01,.025],dark);
}
export const INSECT_MODEL_IDS=Object.freeze(['cabbage','swallow','hopper','cricket','ladybird','beetle','dragonfly','stag','sulphur','peacock','darter','comma']);
const isButterfly=id=>Object.prototype.hasOwnProperty.call(BUTTERFLY_BODY,id),isDragonfly=id=>Object.prototype.hasOwnProperty.call(DRAGONFLY_BODY,id);
// 날개 한 쪽의 너비와 길이
const WING_SIZE={dragonfly:[.52,.65],darter:[.48,.60],swallow:[.45,.69],peacock:[.50,.74],cabbage:[.39,.60],sulphur:[.42,.62],comma:[.43,.61]};
export function buildInsectBody(id){
  if(!INSECT_MODEL_IDS.includes(id))return null;
  const b=builder();
  if(isButterfly(id))butterfly(b,id);
  else if(isDragonfly(id))dragonfly(b,id);
  else if(id==='hopper'||id==='cricket')hopper(b,id);
  else beetle(b,id);
  return b.finish();
}
// 종마다 처음 보일 때 한 번만 그림과 버퍼를 만들고, 이후 슬롯/개체가 재사용.
export function createInsectModelFactory(makeCanvas=()=>document.createElement('canvas')){
  const cache=new Map(),bodyMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72});
  const wingGeo=new THREE.PlaneGeometry(1,1);wingGeo.rotateX(Math.PI/2);
  function wingMaterial(id){
    const key='wing:'+id;if(cache.has(key))return cache.get(key);
    const canvas=makeCanvas();canvas.width=128;canvas.height=228;drawInsectWing(canvas,id);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    const mat=new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,alphaTest:.12,roughness:.75});
    cache.set(key,mat);return mat;
  }
  return function makeInsect(id){
    if(!INSECT_MODEL_IDS.includes(id))return null;
    if(!cache.has(id))cache.set(id,buildInsectBody(id));
    const root=new THREE.Group();root.name='insect:'+id;
    const body=new THREE.Mesh(cache.get(id),bodyMat);body.name='insect-body';body.raycast=()=>{};root.add(body);
    const dragon=isDragonfly(id),fly=isButterfly(id)||dragon,hop=id==='hopper'||id==='cricket';
    const wings=[];
    // 기는 곤충은 놓아 주었을 때만 뒷날개를 펼친다(기존 방생 연출 보존).
    if(!hop){
      const mat=wingMaterial(fly?id:'flight');
      const [width,height]=WING_SIZE[id]||[.28,.48];
      for(const side of [-1,1]){
        const pivot=new THREE.Group();pivot.position.set(side*.022,fly?.012:.07,fly?0:-.02);root.add(pivot);
        const mesh=new THREE.Mesh(wingGeo,mat);mesh.name='insect-wing';mesh.position.set(side*width/2,0,.016);mesh.scale.set(side*width,1,height);
        mesh.raycast=()=>{};pivot.add(mesh);pivot.visible=fly;wings.push({pivot,side});
      }
    }
    function animate(t,calm,release=false){
      for(const {pivot,side} of wings){
        pivot.visible=fly||release;
        pivot.rotation.z=(calm?.18:Math.sin(t*(dragon?23:16))*(dragon?.24:.76)+.12)*side;
      }
    }
    return {root,animate};
  };
}
