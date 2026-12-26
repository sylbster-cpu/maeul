// 독립 쉼터 장면. 집을 읽거나 쓰지 않고 기존 캐릭터와 가구 모델을 재사용한다.
import * as THREE from './three.js';
import { surfaceMap, canopyGeometry, addGroundBlooms } from './art-style.js';
import { roundedRockGeometry } from './nature-art.js';
import { partOf } from './parts.js';
import { buildCrafted } from './craft-model.js';
import { buildMade } from './farm-model.js';
import { createCharacter } from './character.js';
import { fuse } from './model-kit.js';
import { createShadowPace } from './shadow-pace.js';
import { pixelRatio, browserQuality, guardSharp } from './village-life-rules.js';
import { ENTRANCE, SHELTER_SIZE, MARKS, MARK_LABELS } from './shelter-state.js';
import { shelterProjection, freeShelterCell } from './shelter-projection.js';
import { daylight, kstHours, hourOverride, mixHex } from './daylight.js';

// 친구의 옷 색(표식마다 하나). 내 캐릭터는 어디서나 주황이고, 친구는 표식 색으로 가려 본다(2026-12-04 8단계)
const FRIEND_COATS={tree:0x6fae5c,wind:0x5fb4dc,star:0xf2cf4a,moon:0x9a8fd8};
const POP_TIME=0.22; // 친구가 나타나고 사라지는 데 걸리는 시간(초)

// tags: 친구 머리 위 표식 이름을 둘 요소(없으면 이름을 달지 않는다). onWalkEnd: 내 걸음이 멈춘 화면에 한 번 부른다
export function createShelterView({ canvas, assets, initial, onUnseenChanges, tags = null, sayTop = () => 0, onWalkEnd = () => {}, onFrame = () => {}, onDrawn = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  guardSharp(canvas);
  renderer.setPixelRatio(pixelRatio(window.devicePixelRatio,browserQuality()));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const shadow = createShadowPace(renderer, scene); // 누가 움직이거나 가구가 바뀔 때만 그림자를 매 화면 다시 그린다
  scene.background = new THREE.Color(0xd9e8bd);
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,0.1,90);
  const center = SHELTER_SIZE / 2;
  // 한 번에 기존 8칸 너비만큼을 보여 주고, 가장자리까지 같은 배율로 살펴본다.
  const cameraMargin = 4;
  const cameraFocus = new THREE.Vector2(cameraMargin, cameraMargin);
  const cameraTarget = cameraFocus.clone();
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sky = new THREE.HemisphereLight(0xfff8e9,0x9bbd88,1.45);
  const sun = new THREE.DirectionalLight(0xffefd7,2.2);
  sun.position.set(center-9,18,center-13); sun.target.position.set(center,0,center); sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:45});
  sun.shadow.mapSize.set(1024,1024); sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.035;
  scene.add(sky,sun,sun.target);
  // 시간대 빛 (2026-12-06 사용자 결정): 마을처럼 한국 시각에 따라 새벽·낮·저녁·밤의 빛깔이 된다(src/daylight.js).
  // 낮의 빛을 바탕으로 두고 그 위에 배율과 빛깔을 덧입힌다. 해의 방향은 바꾸지 않는다. 쉼터 둘레의 바탕색은 그 시각의 하늘빛과 섞는다.
  // 밤에도 어두워 안 보이지 않게 하는 것은 daylight.js 가 맡는다. 확인용 주소 shelter.html?preview=1&hour=22
  const DAY={sun:0xffefd7,sunPower:2.2,sky:0xfff8e9,skyPower:1.45,back:0xd9e8bd,backMix:0.85};
  const hourOf=()=>hourOverride(window.location.search)??kstHours(new Date());
  const tint=new THREE.Color();
  let light=null,lightWait=0;
  function applyDaylight(){
    light=daylight(hourOf());
    // 쉼터는 화면 가득 옅은 풀밭이라 새벽·저녁의 붉은 빛을 그대로 입히면 풀이 흙빛으로 탁해진다(2026-12-06 화면으로 견줌).
    // 붉은 쪽 빛깔만 60%까지 덜어 쓰고, 밤의 푸른 빛은 그대로 둔다. 사이는 끊기지 않게 잇는다
    const warm=((light.sunTint>>16&255)-(light.sunTint&255))/255;
    const soft=Math.min(1,Math.max(0.6,1-2.2*warm));
    sun.color.set(DAY.sun).multiply(tint.set(mixHex(0xffffff,light.sunTint,soft)));
    sun.intensity=DAY.sunPower*light.sunK;
    sky.color.set(DAY.sky).multiply(tint.set(mixHex(0xffffff,light.skyTint,soft)));
    sky.intensity=DAY.skyPower*light.skyK;
    scene.background.set(mixHex(DAY.back,light.skyBottom,light.skyMix*DAY.backMix));
  }
  applyDaylight();
  const cube=new THREE.BoxGeometry(1,1,1);
  const mat=(color)=>new THREE.MeshStandardMaterial({color,roughness:0.9});
  const grass=mat(0x9fbd80), earth=mat(0x917e57), path=mat(0xdcc79e);
  grass.map=surfaceMap('grass',40,40);path.map=surfaceMap('stone',1,1);
  const tileTones=[0xa9cb86,0xaccd88,0xb0d08b,0xa5c781].map(c=>new THREE.Color(c)),tile=mat(0xffffff);
  function box(parent,material,sx,sy,sz,x,y,z) {
    const node=new THREE.Mesh(cube,material);
    node.scale.set(sx,sy,sz); node.position.set(x,y,z);
    node.receiveShadow=true; node.castShadow=true; parent.add(node); return node;
  }
  // 위에 놓인 것부터 그린다(물건 0, 바닥 1, 흙 2, 풀밭 3). 가려질 곳을 칠하지 않아 화면을 칠하는 양이 준다(2026-12-26)
  box(scene,grass,40,0.22,40,center,-0.44,center).renderOrder=3;
  box(scene,earth,SHELTER_SIZE+0.26,0.27,SHELTER_SIZE+0.26,center,-0.17,center).renderOrder=2;
  // 넓어진 바닥은 같은 재질끼리 묶어서 휴대폰의 그리기 호출을 줄인다.
  const tileMaterials=[tile,path];
  const tilePositions=tileMaterials.map(()=>[]);
  for(let z=0;z<SHELTER_SIZE;z++) for(let x=0;x<SHELTER_SIZE;x++) {
    const key=x+'_'+z;
    tilePositions[ENTRANCE.includes(key)?1:0].push([x+0.5,z+0.5,tileTones[(x*7+z*3)%tileTones.length]]);
  }
  const tileMatrix=new THREE.Matrix4().makeScale(1,0.06,1);
  tilePositions.forEach((positions,index)=>{
    const floor=new THREE.InstancedMesh(cube,tileMaterials[index],positions.length);
    positions.forEach(([x,z,tone],slot)=>{floor.setMatrixAt(slot,tileMatrix.setPosition(x,-0.03,z));if(!index)floor.setColorAt(slot,tone);});
    floor.receiveShadow=true;floor.renderOrder=1;scene.add(floor);
  });
  const [entryX, entryZ] = ENTRANCE[0].split('_').map(Number);
  box(scene,path,2,0.07,1.55,entryX+1,-0.07,-0.78);
  const trunk=mat(0x96714b), leaves=[0x548c59,0x6da261,0x86b86c].map(mat); for(const m of leaves){m.vertexColors=true;m.map=surfaceMap('leaf');}
  const trunkGeo=new THREE.CylinderGeometry(0.18,0.28,1.65,7), leafGeo=canopyGeometry(1,{dense:true});
  const trees=new THREE.Group();scene.add(trees);
  function tree(x,z,scale) {
    const group=new THREE.Group();
    const stem=new THREE.Mesh(trunkGeo,trunk); stem.position.y=0.8;
    group.add(stem);
    for (let i=0;i<3;i++) {
      const crown=new THREE.Mesh(leafGeo,leaves[i]); crown.position.set((i-1)*0.35,1.8+i*0.48,(i%2-0.5)*0.22);
      crown.scale.set(0.92-i*0.16,0.88-i*0.09,0.86-i*0.14); group.add(crown);
    }
    group.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;}});
    group.position.set(x,0,z); group.scale.setScalar(scale);trees.add(group);
  }
  // 숲 풍경은 배치 칸 밖에만 놓는다. 입구와 화면 앞쪽을 가리지 않는다.
  for(const [x,z,s] of [[-1.05,6.8,1.05],[-0.5,SHELTER_SIZE+1.15,1.25],[2.1,SHELTER_SIZE+1.5,0.8],
    [6.5,SHELTER_SIZE+1.5,1],[10.1,SHELTER_SIZE+1.7,0.85],[SHELTER_SIZE+1.1,SHELTER_SIZE+0.5,1.1]])tree(x,z,s);
  fuse(trees); // 나무 여섯을 재질마다 하나로(줄기 하나, 잎 셋)
  const rock=mat(0xb6b5a0,{vertexColors:true}),stoneGeo=roundedRockGeometry(THREE,.26);
  const stones=[[-0.6,3.1,1],[SHELTER_SIZE+0.65,2.5,0.8],[SHELTER_SIZE+0.8,3.2,1.2],[0.4,-0.45,0.7],[SHELTER_SIZE-0.5,-0.55,0.75]];
  const stoneSet=new THREE.InstancedMesh(stoneGeo,rock,stones.length),stoneAt=new THREE.Object3D();stoneSet.castShadow=true;
  stones.forEach(([x,z,s],i)=>{stoneAt.position.set(x,0.09,z);stoneAt.scale.set(s,s*0.65,s);stoneAt.updateMatrix();stoneSet.setMatrixAt(i,stoneAt.matrix);});
  scene.add(stoneSet);
  addGroundBlooms(scene,[[-1,2,.6,11],[-1,9,.65,13],[SHELTER_SIZE+1,5,.6,11],[3,SHELTER_SIZE+1,.8,12],[9,SHELTER_SIZE+1,.8,12]],{y:-.322});
  const gridPoints=[];
  for(let i=0;i<=SHELTER_SIZE;i++)gridPoints.push(i,0.012,0,i,0.012,SHELTER_SIZE,0,0.012,i,SHELTER_SIZE,0.012,i);
  const gridGeo=new THREE.BufferGeometry();gridGeo.setAttribute('position',new THREE.Float32BufferAttribute(gridPoints,3));
  const grid=new THREE.LineSegments(gridGeo,new THREE.LineBasicMaterial({color:0x52734f,transparent:true,opacity:0.35}));grid.visible=false;scene.add(grid);
  const objects=new THREE.Group();scene.add(objects);
  let built=0; // 지금까지 지은 가구 수(자동 시험이 읽는다)
  const craftedNodes=[],madeNodes=[]; // 코드로 그린 가구. 다시 그릴 때 버린다
  const rings=new THREE.Group();scene.add(rings);
  const ringGeo=new THREE.RingGeometry(0.36,0.43,32);
  // 새로 놓인 물건은 바닥의 넓은 고리와 위쪽의 작은 빛으로 잠깐 알아볼 수 있게 한다.
  const highlightGeo=new THREE.RingGeometry(0.44,0.58,32);
  const glintGeo=new THREE.OctahedronGeometry(0.13,0);
  const highlightMat=new THREE.MeshBasicMaterial({color:0xffcf78,transparent:true,opacity:0.78,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const glintMat=new THREE.MeshBasicMaterial({color:0xffe2a2,transparent:true,opacity:0.92,depthWrite:false});
  const selectedMat=new THREE.MeshBasicMaterial({color:0xfff8da,transparent:true,opacity:0.9,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const selectedRing=new THREE.Mesh(ringGeo,selectedMat);selectedRing.rotation.x=-Math.PI/2;selectedRing.visible=false;scene.add(selectedRing);
  let projection=shelterProjection(initial),current=initial;
  const listeners=new Set();
  const collisionStore={get state(){return projection.state;},get derived(){return projection.derived;},
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
  const character=createCharacter({view:{scene,trackShadow:shadow.track},store:collisionStore,assets,
    start:{x:entryX+0.5,z:entryZ+0.5},place:'main',roomDimensions:[SHELTER_SIZE,SHELTER_SIZE],rodHands:false});
  let highlighted=[],highlightUntil=0,selection=null,walkTarget=null;
  // 함께 있는 친구들. 같은 캐릭터와 길 찾기를 쓰고, 서로 지나갈 수 있다(캐릭터끼리는 충돌하지 않는다).
  // 한 번 만든 캐릭터는 떠나도 감춰 두었다가 다시 쓴다(표식은 넷뿐이다)
  const friends=new Map();
  let viewW=1,viewH=1,wasWalking=false;
  // 말풍선(9단계). 내 것과 친구 것 모두 머리 위에 몇 초 띄운다. 말이 길수록 조금 더 오래 띄운다
  const SAY_BASE_MS=4000,SAY_PER_CHAR_MS=60;
  const me={character,bubble:null,sayUntil:0};
  function speak(holder,text){
    if(!tags||!text)return;
    if(!holder.bubble){
      holder.bubble=document.createElement('span');holder.bubble.className='say-bubble';holder.bubble.hidden=true;tags.append(holder.bubble);
    }
    // 방금 말한 사람의 말풍선을 맨 위에 그린다(아주 낮은 무대에서 긴 말풍선끼리 비킬 자리가 없으면 겹친다)
    if(tags.lastChild!==holder.bubble)tags.append(holder.bubble);
    holder.bubble.textContent=text;
    holder.sayUntil=performance.now()+SAY_BASE_MS+SAY_PER_CHAR_MS*text.length;
  }
  // gap: 머리 위로 띄울 화면 거리(친구는 이름표 위에 놓는다). 화면 가장자리에서는 안쪽으로 당긴다.
  // 위쪽 알림 칸·입력 칸 때문에 머리 위에 둘 자리가 없으면 발 아래에 둔다. 전에는 아래로 밀어 이름표와 얼굴을 덮었다
  // (2026-12-06 GPT 검토). placed: 이번 화면에서 먼저 놓은 말풍선과 다른 친구의 이름표. 겹치면 가장 조금 움직여 비킨다
  // (옆, 위, 아래 가운데. 제 머리 쪽으로는 가지 않는다). 옆으로 비켜도 꼬리는 말한 사람을 가리킨다.
  // 위에도 아래에도 자리가 없으면 옆에 두고, 옆도 안 되면 무대 안으로 당겨 말한 사람을 덮는다. 어느 때든 말풍선 전체가
  // 무대 안에 들어온다(2026-12-06 GPT 재검토: 발 아래에 둘 때 무대 아래로 넘쳐 잘릴 수 있었다).
  // 말한 사람이 화면 밖이거나 무대가 말풍선보다 낮으면 띄우지 않는다(그때는 알림 칸에 이름과 함께 적는다). 화면에 떠 있으면 true
  function placeBubble(holder,shown,gap,placed=null){
    const el=holder.bubble;if(!el)return false;
    const c=holder.character;
    let on=shown&&holder.sayUntil>performance.now(),px=0,py=0;
    if(on){
      const v=new THREE.Vector3(c.pos.x,c.figure.position.y+2.3+0.7*c.waveAmount,c.pos.z).project(camera);
      px=(v.x+1)*viewW/2;py=(1-v.y)*viewH/2;
      on=px>=0&&px<=viewW&&py>=0&&py<=viewH+40;
    }
    el.hidden=!on;
    if(!on)return false;
    const w=el.offsetWidth,h=el.offsetHeight,top=sayTop()+4,floor=viewH-4;
    if(floor-top<h){el.hidden=true;return false;}
    let x=Math.max(w/2+4,Math.min(viewW-w/2-4,px));
    // y 는 말풍선의 아래쪽 끝. 위아래를 오갈 때 떨리지 않도록, 아래에 있던 것은 자리가 넉넉해져야 위로 올린다
    let y=py-gap,below=false,side=false;
    if(y-h<top+(el.classList.contains('below')?12:0)){
      const foot=new THREE.Vector3(c.pos.x,c.figure.position.y,c.pos.z).project(camera),footY=(1-foot.y)*viewH/2;
      if(footY+12+h<=floor){y=footY+12+h;below=true;}
      else{
        side=true;
        y=Math.max(top+h,Math.min(floor,(py+footY)/2+h/2));
        if(px+26+w<=viewW-4)x=px+26+w/2;
        else if(px-26-w>=4)x=px-26-w/2;
      }
    }
    if(placed){
      for(let turn=0;turn<4;turn++){
        const hit=placed.find(r=>r.owner!==holder&&x-w/2<r.right&&x+w/2>r.left&&y-h<r.bottom&&y>r.top);
        if(!hit)break;
        const moves=[],left=hit.left-6-w/2,right=hit.right+6+w/2,up=hit.top-6,down=hit.bottom+6+h;
        // 꼬리가 닿지 않을 만큼 옆으로 가는 것과, 말한 사람 쪽으로 넘어가는 것은 뒤로 미룬다
        if(left-w/2>=4)moves.push({x:left,y,cost:x-left+(px-left>w/2-10?500:0)});
        if(right+w/2<=viewW-4)moves.push({x:right,y,cost:right-x+(right-px>w/2-10?500:0)});
        if(up-h>=top)moves.push({x,y:up,cost:y-up+(below?1000:0)});
        if(down<=floor)moves.push({x,y:down,cost:down-y+(below||side?0:1000)});
        if(!moves.length)break;
        const best=moves.reduce((a,b)=>b.cost<a.cost?b:a);
        x=best.x;y=best.y;
      }
      placed.push({owner:null,left:x-w/2,right:x+w/2,top:y-h,bottom:y});
    }
    el.classList.toggle('below',below);el.classList.toggle('side',side);
    el.style.setProperty('--tail',Math.max(-(w/2-10),Math.min(w/2-10,px-x)).toFixed(1)+'px');
    el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)';
    return true;
  }
  function friendOf(mark){
    let f=friends.get(mark);
    if(!f&&MARKS.includes(mark)){
      const c=createCharacter({view:{scene,trackShadow:shadow.track},store:collisionStore,assets,start:{x:entryX+0.5,z:entryZ+0.5},place:'main',
        roomDimensions:[SHELTER_SIZE,SHELTER_SIZE],coat:FRIEND_COATS[mark],rodHands:false});
      c.figure.visible=false;
      let tag=null;
      if(tags){
        tag=document.createElement('span');tag.className='friend-tag';tag.dataset.mark=mark;
        tag.textContent=MARK_LABELS[mark];tag.hidden=true;tags.append(tag);
      }
      f={character:c,tag,shown:false,target:null,pop:0,bubble:null,sayUntil:0,sit:false};friends.set(mark,f);
    }
    return f;
  }
  const apart=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // 이름표를 친구 머리 위에 둔다. 보이고 감추는 것은 다음 화면을 기다리지 않고 바로 한다
  function placeTag(f){
    if(!f.tag)return;
    f.tag.hidden=!f.shown;
    if(!f.shown)return;
    // 손을 드는 동안에는 이름표를 올린다. 보는 방향에 따라 든 손이 이름표에 가렸다(2026-12-04 GPT 의견으로 찍어 보고 고침)
    const c=f.character,v=new THREE.Vector3(c.pos.x,c.figure.position.y+2.3+0.7*c.waveAmount,c.pos.z).project(camera);
    f.tagX=(v.x+1)*viewW/2;f.tagY=(1-v.y)*viewH/2;
    f.tag.style.transform='translate('+f.tagX.toFixed(1)+'px,'+f.tagY.toFixed(1)+'px) translate(-50%,-100%)';
  }
  function showFriend(mark,at){
    const f=friendOf(mark);if(!f)return;
    f.character.teleport(at.x,at.z);f.target={x:at.x,z:at.z};
    if(!f.shown)f.pop=calm?1:0;
    f.shown=true;f.character.figure.visible=true;
    placeTag(f);
  }
  // 친구가 알린 목적지까지 내 화면에서 길을 다시 찾아 걷게 한다. snap 이 있으면 먼저 그 자리로 옮겨 놓는다.
  // 걸음이 바뀌지 않은 소식(moved 가 false: 생존 신호, 손인사)은 가던 길을 그대로 둔다. 서 있는데 자리가 다를 때만 걸어간다.
  // 걸음이 바뀌었는데 새 목적지가 바로 지금 선 자리면(친구가 걷다 멈춤) 가던 옛 길을 버리고 선다(2026-12-04 GPT 재검토)
  function moveFriend(mark,{snap=null,to,moved=true}){
    const f=friends.get(mark);if(!f?.shown)return;
    const c=f.character;
    if(snap)c.teleport(snap.x,snap.z);
    f.target={x:to.x,z:to.z};
    if(!moved&&c.walking)return;
    if(apart(c.pos,to)>0.2){if(!c.goTo(to.x,to.z))c.teleport(to.x,to.z);}
    else if(c.walking)c.stop();
  }
  function hideFriend(mark){
    const f=friends.get(mark);if(!f?.shown)return;
    f.shown=false;f.target=null;f.sit=false;f.character.stop();f.sayUntil=0;placeBubble(f,false,0);
    if(calm)f.pop=0;
    placeTag(f);
  }
  // 손인사할 때 서 있으면 가장 가까운 사람을 본다. 아무도 없으면 화면 쪽을 본다
  function turnToNearest(self){
    if(self.walking)return;
    let best=null,near=Infinity;
    for(const other of [character,...[...friends.values()].filter(f=>f.shown).map(f=>f.character)]){
      if(other===self)continue;
      const d=apart(self.pos,other.pos);
      if(d>0.05&&d<near){near=d;best=other.pos;}
    }
    if(best)self.face(best.x,best.z);
    else self.face(self.pos.x+13,self.pos.z-16);
  }
  function wave(){turnToNearest(character);character.wave();}
  function waveFriend(mark){
    const f=friends.get(mark);if(!f?.shown)return;
    turnToNearest(f.character);f.character.wave();
  }
  // 박수도 손인사처럼 서 있으면 가장 가까운 사람을 보고 친다
  function clap(){turnToNearest(character);character.clap();}
  function clapFriend(mark){
    const f=friends.get(mark);if(!f?.shown)return;
    turnToNearest(f.character);f.character.clap();
  }
  // 친구가 앉아 있는가. 걷는 중이면 알린 자리에 닿은 뒤에 앉힌다(drawFriends). 달라졌으면 true
  function sitFriend(mark,value){
    const f=friends.get(mark);if(!f?.shown||f.sit===!!value)return false;
    f.sit=!!value;return true;
  }
  function sayFriend(mark,text){
    const f=friends.get(mark);if(!f?.shown)return false;
    speak(f,text);return placeBubble(f,true,30);
  }
  // 씨앗을 나눠 받을 수 있는 친구 바구니 위의 작은 표시(2026-12-16 나눔 바구니). 어느 것에 띄울지는 진행기(shelter-play.js)가 정한다
  const shareTags=new Map(); // '표식-칸' → { el, top(가구의 윗면 높이. 가구를 다시 그리면 다시 잰다) }
  function setShareMarks(entries){
    const want=new Set(entries.map(e=>e.mark+'-'+e.slot));
    for(const [key,t] of shareTags)if(!want.has(key)){t.el.remove();shareTags.delete(key);}
    if(!tags)return;
    for(const key of want){
      if(shareTags.has(key))continue;
      const el=document.createElement('span');el.className='share-tag';el.dataset.item=key;el.textContent='씨앗';el.hidden=true;
      tags.prepend(el); // 이름표와 말풍선 아래에 깔리게 맨 앞에 둔다
      shareTags.set(key,{el,top:null});
    }
    placeShareTags();
  }
  function placeShareTags(){
    for(const [key,t] of shareTags){
      const node=nodes.get(key);
      if(!node){t.el.hidden=true;continue;}
      if(t.top===null)t.top=new THREE.Box3().setFromObject(node).max.y;
      const v=new THREE.Vector3(node.position.x,t.top+0.18,node.position.z).project(camera);
      t.el.hidden=false;
      t.el.style.transform='translate('+((v.x+1)*viewW/2).toFixed(1)+'px,'+((1-v.y)*viewH/2).toFixed(1)+'px) translate(-50%,-100%)';
    }
  }
  function say(text){speak(me,text);return placeBubble(me,true,6);}
  function drawFriends(dt){
    for(const f of friends.values()){
      const c=f.character;
      if(!f.shown&&f.pop<=0){
        c.figure.visible=false;
        continue;
      }
      c.update(dt,null);
      // 내 화면에서는 길이 막혀 목적지에 닿지 못했으면 옮겨 놓는다(가구 판이 서로 잠깐 다를 수 있다)
      if(f.shown&&f.target&&!c.walking&&apart(c.pos,f.target)>0.3)c.teleport(f.target.x,f.target.z);
      if(f.sit&&!c.sitting&&!c.walking)c.sitDown();
      else if(!f.sit&&c.sitting)c.stop();
      f.pop=Math.max(0,Math.min(1,f.pop+(f.shown?dt:-dt)/POP_TIME));
      c.figure.scale.setScalar(Math.max(0.001,f.pop*f.pop*(3-2*f.pop)));
      placeTag(f);
    }
    // 누가 말하는 동안에는 말풍선이 다른 친구의 이름표를 덮지 않게 한다. 내 말풍선을 먼저 놓고 친구들 것이 비킨다
    const placed=[],at=performance.now();
    if(me.sayUntil>at||[...friends.values()].some(f=>f.sayUntil>at)){
      for(const f of friends.values()){
        if(!f.shown||!f.tag)continue;
        const w=f.tag.offsetWidth,h=f.tag.offsetHeight;
        placed.push({owner:f,left:f.tagX-w/2,right:f.tagX+w/2,top:f.tagY-h,bottom:f.tagY});
      }
    }
    placeBubble(me,true,6,placed);
    for(const f of friends.values())placeBubble(f,f.shown,30,placed);
    placeShareTags();
  }
  const unseen=new Map();
  let reportedUnseen=false;
  const nodes=new Map();
  function markChange(entry,piece){
    const [x,z]=piece.cell.split('_').map(Number);
    const group=new THREE.Group();group.userData.key=entry.mark+'-'+entry.slot;
    const ring=new THREE.Mesh(highlightGeo,highlightMat);
    ring.rotation.x=-Math.PI/2;ring.position.set(x+0.5,0.026,z+0.5);group.add(ring);
    const node=nodes.get(entry.mark+'-'+entry.slot);
    const top=node?new THREE.Box3().setFromObject(node).max.y:0.7;
    const glint=new THREE.Mesh(glintGeo,glintMat);
    glint.position.set(x+0.5,top+0.24,z+0.5);
    glint.userData.baseY=glint.position.y;group.add(glint);
    return group;
  }
  function rebuildHighlights(){
    rings.clear();
    if(performance.now()>=highlightUntil)return;
    for(const entry of highlighted){
      const piece=current.items[entry.mark]?.[entry.slot];
      if(piece)rings.add(markChange(entry,piece));
    }
  }
  function walkTo(x,z){
    walkTarget={x,z};
    return character.goTo(x,z);
  }
  function refreshSelection(){
    const p=selection&&current.items[selection.mark]?.[selection.slot];
    selectedRing.visible=!!p;
    if(p){const [x,z]=p.cell.split('_').map(Number);selectedRing.position.set(x+0.5,0.027,z+0.5);}
  }
  function sync(state,{preserveWalk=false}={}) {
    const target=preserveWalk&&character.walking?walkTarget:null;
    current=state;projection=shelterProjection(state);
    // 바뀐 가구만 다시 짓는다(2026-12-26). 전에는 친구가 하나만 옮겨도 스물넷을 모두 버리고 다시 지었다
    const old=new Map(nodes);
    craftedNodes.length=madeNodes.length=0;
    objects.clear();rings.clear();nodes.clear();
    for(const [mark,slots] of Object.entries(state.items))for(const [slot,p] of Object.entries(slots)){
      const [x,z]=p.cell.split('_').map(Number),part=partOf(p.kind);
      // 만든 가구는 코드로 그린다: 주운 것으로 만든 것(craft-model.js)과 밭에서 거둔 것으로 만든 것(farm-model.js)
      const key=mark+'-'+slot;let group=old.get(key);
      if(group?.userData.kind===p.kind)old.delete(key);
      else{
        built++;group=new THREE.Group();const made=part.crafted?buildCrafted(p.kind):part.made?buildMade(part.made):assets.mesh(part.model);
        if(part.crafted&&calm)made.userData.tick?.(0);
        made.scale.setScalar(part.scale||1);made.position.set(...(part.offset||[0,0,0]));group.add(made);
      }
      const model=group.children[0];
      if(part.made)madeNodes.push(model);
      if(part.crafted)craftedNodes.push(model);
      group.position.set(x+0.5,0,z+0.5);group.rotation.y=p.rot*Math.PI/2;group.userData={mark,slot,kind:p.kind};
      objects.add(group);nodes.set(key,group);
    }
    // 치운 가구. 코드로 그린 것은 기하와 재질을 버린다(그 밖의 것은 모델을 함께 쓰므로 버리지 않는다)
    for(const group of old.values()){const part=partOf(group.userData.kind);if(part.crafted||part.made)group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}
    shadow.force();
    refreshSelection();
    scene.updateMatrixWorld(true);
    for(const t of shareTags.values())t.top=null;
    rebuildHighlights();
    showVisibleChanges();
    // 가구가 바뀌어도 앉아 있던 사람은 그대로 앉아 있는다. 그 자리에 가구가 놓여 비켜야 할 때만 일어난다
    const seated=character.sitting;
    character.stop();
    for(const fn of listeners)fn();
    const safe=freeShelterCell(state,character.pos.x,character.pos.z);
    if(safe)character.teleport(...safe);
    else if(seated)character.sitDown();
    // 서버에서 친구가 바꾼 물건을 받아도 지금 가던 빈 자리까지 다시 길을 찾는다.
    if(target)walkTo(target.x,target.z);
    else walkTarget=null;
    // 친구들도 바뀐 가구에 맞춰 선 자리를 비키고, 가던 곳까지 길을 다시 찾는다
    for(const f of friends.values()){
      if(!f.shown)continue;
      const c=f.character,to=f.target,sat=c.sitting;
      c.stop();
      const free=freeShelterCell(state,c.pos.x,c.pos.z);
      if(free){c.teleport(...free);f.target={x:free[0],z:free[1]};}
      else if(to&&apart(c.pos,to)>0.2)c.goTo(to.x,to.z);
      else if(sat&&f.sit)c.sitDown();
    }
  }
  function setHighlights(entries) {
    unseen.clear();highlighted=[];highlightUntil=0;
    rebuildHighlights();
    addHighlights(entries);
  }
  function addHighlights(entries) {
    for(const entry of entries)unseen.set(entry.mark+'-'+entry.slot,entry);
    showVisibleChanges();
  }
  function showVisibleChanges() {
    const visible=new Map();
    // 화면 밖에서 바뀐 가구는 화면에 들어온 뒤부터 고리를 보여 준다.
    for(const [key,entry] of unseen){
      const piece=current.items[entry.mark]?.[entry.slot];
      if(!piece){unseen.delete(key);continue;}
      const [x,z]=piece.cell.split('_').map(Number);
      const point=new THREE.Vector3(x+0.5,0,z+0.5).project(camera);
      if(Math.abs(point.x)>0.98||Math.abs(point.y)>0.94)continue;
      visible.set(key,entry);unseen.delete(key);
    }
    if(visible.size){
      const keep=performance.now()<highlightUntil?highlighted:[];
      highlighted=[...keep.filter(e=>!visible.has(e.mark+'-'+e.slot)),...visible.values()];
      highlightUntil=performance.now()+7500;
      rebuildHighlights();
    }
    const pending=unseen.size>0;
    if(pending!==reportedUnseen){
      reportedUnseen=pending;onUnseenChanges(pending);
    }
  }
  function revealFriendChange() {
    const entry=unseen.values().next().value;
    if(!entry)return;
    const [x,z]=current.items[entry.mark][entry.slot].cell.split('_').map(Number);
    if(character.walking)character.stop(); // 앉아 있으면 앉은 채로 둘러본다
    targetCamera(x+0.5,z+0.5);
  }
  function aimCamera() {
    const {x,y:z}=cameraFocus;
    camera.position.set(x+13,19,z-16);
    camera.lookAt(x,0.6,z);
    camera.updateMatrixWorld();
  }
  function targetCamera(x,z) {
    cameraTarget.set(
      THREE.MathUtils.clamp(x,cameraMargin,SHELTER_SIZE-cameraMargin),
      THREE.MathUtils.clamp(z,cameraMargin,SHELTER_SIZE-cameraMargin)
    );
  }
  function updateCamera(amount) {
    if(cameraFocus.equals(cameraTarget))return;
    cameraFocus.lerp(cameraTarget,amount);
    if(cameraFocus.distanceToSquared(cameraTarget)<0.0001)cameraFocus.copy(cameraTarget);
    aimCamera();
    if(unseen.size)showVisibleChanges();
  }
  function followCharacter() {
    // 걷는 동안 캐릭터가 화면 가운데 근처를 벗어날 때만 카메라를 옮긴다.
    const {x,z}=character.pos, gap=2.5;
    targetCamera(THREE.MathUtils.clamp(cameraTarget.x,x-gap,x+gap),
      THREE.MathUtils.clamp(cameraTarget.y,z-gap,z+gap));
  }
  function resize() {
    const rect=canvas.getBoundingClientRect();
    const w=Math.max(1,rect.width),h=Math.max(1,rect.height),aspect=w/h;
    renderer.setSize(w,h,false);viewW=w;viewH=h;
    const halfW=Math.max(6.35,5.5*aspect),halfH=halfW/aspect;
    Object.assign(camera,{left:-halfW,right:halfW,top:halfH,bottom:-halfH});
    camera.updateProjectionMatrix();
    aimCamera();
    if(unseen.size)showVisibleChanges();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  resize();sync(initial);
  function point(x,y,z){
    const v=new THREE.Vector3(x,y,z).project(camera),r=canvas.getBoundingClientRect();
    return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2};
  }
  function aimRay(clientX,clientY) {
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return false;
    pointer.set((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);
    ray.setFromCamera(pointer,camera);
    return true;
  }
  function groundPoint(x,y) {
    return aimRay(x,y) && ray.ray.intersectPlane(plane,new THREE.Vector3());
  }
  function pan(fromX,fromY,toX,toY) {
    const from=groundPoint(fromX,fromY), to=groundPoint(toX,toY);
    if(!from||!to)return;
    targetCamera(cameraFocus.x+from.x-to.x,cameraFocus.y+from.z-to.z);
    // 화면을 미는 동안에는 손가락의 움직임을 바로 따라간다.
    updateCamera(1);
  }
  function hit(clientX,clientY) {
    if(!aimRay(clientX,clientY))return null;
    const found=ray.intersectObjects(objects.children,true)[0];
    if(found){let node=found.object;while(node.parent!==objects&&node.parent)node=node.parent;
      if(node.parent===objects)return {item:{mark:node.userData.mark,slot:node.userData.slot},cell:current.items[node.userData.mark]?.[node.userData.slot]?.cell};
    }
    const ground=ray.ray.intersectPlane(plane,new THREE.Vector3());
    if(!ground||ground.x<0||ground.x>=SHELTER_SIZE||ground.z<0||ground.z>=SHELTER_SIZE)return null;
    return {cell:Math.floor(ground.x)+'_'+Math.floor(ground.z)};
  }
  let frame=0,last=performance.now();
  function draw(now){
    const dt=Math.min(0.04,Math.max(0,(now-last)/1000));last=now;
    // 시간대 빛은 5초쯤마다 다시 셈한다(화면을 켜 둔 채 저녁이 되어도 따라간다)
    lightWait-=dt;if(lightWait<=0){lightWait=5;applyDaylight();}
    onFrame(dt);
    if(character.update(dt,null))followCharacter();
    // 걷기가 끝났거나 친구 가구를 찾아볼 때도 카메라는 자기 목표까지 이동한다.
    updateCamera(1-Math.exp(-6*dt));
    if(!character.walking)walkTarget=null;
    if(wasWalking&&!character.walking)onWalkEnd();
    wasWalking=character.walking;
    drawFriends(dt);
    // 모닥불과 버섯 등불이 살아 있게 한다. 움직임 줄이기에서는 멈춘 모습 그대로다
    if(!calm)for(const node of craftedNodes)node.userData.tick?.(now/1000);
    if(rings.children.length){
      const remaining=highlightUntil-now;
      if(remaining<=0)rings.clear();
      else {
        const fade=Math.min(1,remaining/1800);
        highlightMat.opacity=(calm?0.78:0.75+0.07*Math.sin(now/500))*fade;
        glintMat.opacity=0.92*fade;
        if(!calm)for(const group of rings.children){
          const glint=group.children[1];
          glint.position.y=glint.userData.baseY+Math.sin(now/550)*0.035;
        }
      }
    }
    scene.updateMatrixWorld();shadow.frame(dt);
    renderer.render(scene,camera);onDrawn();frame=requestAnimationFrame(draw);
  }
  frame=requestAnimationFrame(draw);
  return { sync, hit, pan, groundPoint, setHighlights, addHighlights, revealFriendChange, character, walkTo, setShareMarks,
    // 씨앗 표시가 떠 있는 가구들 (자동 시험이 읽는다)
    get shareMarks(){return [...shareTags].filter(([,t])=>!t.el.hidden).map(([key])=>key);},
    showFriend, moveFriend, hideFriend, waveFriend, wave, clap, clapFriend, sitFriend, say, sayFriend,
    // 지금의 시간대 빛 (자동 시험이 읽는다)
    get daylight(){return {name:light.name,sun:sun.intensity,sunColor:sun.color.getHex(),sky:sky.intensity,skyColor:sky.color.getHex(),back:scene.background.getHex()};},
    // 그림자를 그린 횟수와 화면 수 (자동 시험이 읽는다)
    get shadows(){return shadow.counts;},
    get built(){return built;},
    get geometries(){return renderer.info.memory.geometries;},
    get bodies(){return [character,...[...friends.values()].map(f=>f.character)].map(c=>c.figure.userData.villager?.stats.triangles??0);},
    // 지금 떠 있는 내 말풍선의 글(없으면 null. 자동 시험이 읽는다)
    get ownSay(){return me.bubble&&!me.bubble.hidden?me.bubble.textContent:null;},
    friendPosition(mark){const f=friends.get(mark);return f?.shown?{x:f.character.pos.x,z:f.character.pos.z}:null;},
    // 지금 보이는 친구들 (자동 시험이 읽는다)
    get friends(){return [...friends].filter(([,f])=>f.shown).map(([mark,f])=>({mark,x:f.character.pos.x,z:f.character.pos.z,
      walking:f.character.walking,wave:f.character.waveAmount,clap:f.character.clapAmount,claps:f.character.claps,
      sit:f.character.sitting,sitAmount:f.character.sitAmount,target:f.target,tag:f.tag?!f.tag.hidden:false,
      say:f.bubble&&!f.bubble.hidden?f.bubble.textContent:null}));},
    // 코드로 그린 가구의 수 (자동 시험이 읽는다)
    get craftedCount(){return craftedNodes.length;},get madeCount(){return madeNodes.length;},
    get craftedPulse(){return craftedNodes.map(node=>node.userData.pulse?.()??0);},
    select(value){selection=value;refreshSelection();},
    buildMode(value){grid.visible=value;},
    projectCell(cell){const [x,z]=cell.split('_').map(Number);return point(x+0.5,0,z+0.5);},
    projectItem(mark,slot){const node=nodes.get(mark+'-'+slot);if(!node)return null;
      const p=new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());return point(p.x,p.y,p.z);},
    get highlighted(){return rings.children.length;},
    get highlightedKeys(){return rings.children.map(g=>g.userData.key);},
    get hasUnseenChanges(){return unseen.size>0;},
    dispose(){cancelAnimationFrame(frame);observer.disconnect();renderer.dispose();}
  };
}
