// 연못과 낚시 장면을 그린다. 규칙 판정은 하지 않고, fishing-play.js 가 부르는 대로 움직인다.
// 연못은 마당 장면(outside)에 넣어 방 안에서는 보이지 않는다.
// 연출의 기준은 docs/GAME_PRINCIPLES.md(PR #22)의 "지금 단계 후보" 여섯 가지다(2026-11-22 사용자 결정):
// 낚아챈 순간 신호 몰아 주기, 물기 직전 잠잠함, 몸과 물고기의 찌그러짐, 줄어드는 퍼덕임,
// 무게감에 따른 연출 차이, 빛과 움직임으로 연못 안내.
import { SIGN_FONT } from './sign-font.js';
import * as THREE from './three.js';
import { surfaceMap, blossomGeometry } from './art-style.js';
import { pondWaterGeometry,pondBankGeometry,roundedRockGeometry,reedClumpGeometry,natureBatches,seeded } from './nature-art.js';
import { POND } from './parts.js';
import { pondShorePlants, grassTuftGeometry, shoreFlowerGeometry } from './pond-shore.js';
import { FISH, inWater, waterAt } from './fishing.js';
import { wobble } from './fx.js';
import { PRESETS } from './particles.js';
import { buildFishGeometry } from './fish-art.js';
import { fishHoldLayout, fishGripTargets, fishReceiveTargets } from './fish-hold.js';
import { reelPose, rodPose, receiveBlend, catchDisplayOffset } from './fishing-motion.js';
import { faceClearanceShift,catchArc,catchSide } from './fish-flight.js';
import { applyVillagerMotion, ROD_GRIPS } from './villager-motion.js';
import { seasonColor, seasonTint } from './season.js';
import { addVeil, paintSeason } from './season-veil.js';

const WATER_Y = -0.035; // 물 표면의 높이. 땅(-0.05, -0.07)보다 조금 위다
const CAST_TIME = 0.7; // fishing-play.js 와 같다
// 던지기: 뒤로 젖히는 예비동작(0.26초) 뒤에 2프레임 만에 휙 내던진다 (준비는 느리게, 실행은 빠르게)
const WIND = 0.26;
const FLICK = 0.06;
const HUSH_BACK = 0.22; // 물기 직전 물고기 그림자가 찌에서 물러나는 거리 (예비동작)
const LEVEL_FROM = 0.55; // 솟은 물고기가 이때(나는 시간의 비율)부터 든 모습으로 눕기 시작한다
const FIREWORK_Y = 4.1; // 작은 불꽃이 터지는 높이. 머리 위에 든 물고기(2.35)보다 위
const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const ease = (k) => k * k * (3 - 2 * k);

export function createPondView({ view, figure }) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const group = new THREE.Group();
  view.outside.add(group);

  // ---- 연못: 흙과 물의 연속적인 깊이 변화, 돌과 갈대, 수련 ----
  const bank=new THREE.Mesh(pondBankGeometry(THREE,POND),flat(0xffffff,{vertexColors:true,map:surfaceMap('sand'),transparent:true,depthWrite:false,roughness:1}));
  bank.position.y=-.043;bank.receiveShadow=true;bank.raycast=()=>{};group.add(bank);
  const pond=new THREE.Mesh(pondWaterGeometry(THREE,POND),flat(0xffffff,{vertexColors:true,map:surfaceMap('water'),roughness:.40,metalness:.02}));
  pond.position.y=WATER_Y;pond.receiveShadow=true;group.add(pond);
  const rng=seeded(1210),stones=[],reeds=[],underwater=[];
  function rim(a,out){return {x:POND.x+(POND.rx+out)*Math.cos(a),z:POND.z+(POND.rz+out)*Math.sin(a)};}
  // 서쪽은 접근·낚시 자리라 작은 잔돌만 둔다. 동쪽은 갈대와 바위가 군락을 이룬다.
  for(let i=0;i<56;i++){
    const a=i*Math.PI*2/56,far=Math.cos(a)>.15;
    const s=far?.14+rng()*.17:.045+rng()*.05;
    stones.push({...rim(a,.19+rng()*.28),y:far?.035:-.014,sx:s,sy:s*(far?.57:.27),sz:s*(.85+rng()*.25),a:rng()*6.28,color:[0xbeb6a2,0x9eaa9b,0xd0c6ac][i%3]});
  }
  for(let i=0;i<11;i++){
    const a=-1.35+i*.245;reeds.push({...rim(a,.22+rng()*.24),y:-.035,s:.63+rng()*.35,a:rng()*6.28,color:0xffffff});
  }
  const stoneMat=flat(0xffffff,{vertexColors:true,roughness:.98});
  natureBatches(THREE,group,roundedRockGeometry(THREE),stones,stoneMat);
  const reedMat=flat(0xffffff,{vertexColors:true,side:THREE.DoubleSide}),shoreTuftMat=flat(0xffffff,{vertexColors:true,side:THREE.DoubleSide,roughness:1}),shoreFlowerMat=addVeil(flat(0xffffff,{vertexColors:true,side:THREE.DoubleSide,roughness:.85}));
  natureBatches(THREE,group,reedClumpGeometry(THREE),reeds,reedMat,{cast:true});
  // 물가의 풀과 들꽃(2026-12-23, pond-shore.js). 모래 띠가 잔디로 넘어가는 자리를 풀어 준다. 그림자는 드리우지 않는다(낮고 많다)
  const shorePlants=pondShorePlants(POND),petals=[],pads=[],lilies=[];
  for(const m of natureBatches(THREE,group,grassTuftGeometry(THREE),shorePlants.tufts,shoreTuftMat))m.userData.shore='tuft';
  for(const m of natureBatches(THREE,group,shoreFlowerGeometry(THREE),shorePlants.flowers,shoreFlowerMat)){m.userData.shore='flower';petals.push(m);}
  // 계절의 빛깔(2026-12-23, src/season.js). 풀과 갈대의 초록은 모양에 구워져 있어 재질의 빛깔을 배수로 곱한다(1보다 클 수 있다)
  const PAD=0x79a952,setTint=(material,tint)=>material.color.setRGB(tint[0],tint[1],tint[2]);
  let season='summer';
  function setSeason(next){
    season=next;
    setTint(reedMat,seasonTint('grass',0x8bae62,season));setTint(shoreTuftMat,seasonTint('grass',0x7cad58,season));
    paintSeason(shoreFlowerMat,'flower',0xf2c6d0,season);padMat.color.setHex(seasonColor('grass',PAD,season));
    // 겨울 연못(2026-12-24 사용자 화면): 연꽃과 들꽃, 수련 잎이 지고 가장자리에 살얼음이 낀다. 물은 옅고 차갑게, 모래와 돌에는 눈이 묻는다. 연꽃은 여름에만 핀다
    const cold=season==='winter';for(const m of lilies)m.visible=season==='summer';for(const m of [...pads,...petals])m.visible=!cold;
    if(cold&&!ice){ice=new THREE.Mesh(pondIceGeometry(),flat(0xffffff,{vertexColors:true,transparent:true,depthWrite:false,roughness:.35}));ice.position.y=WATER_Y+.003;ice.receiveShadow=true;ice.raycast=()=>{};ice.name='PondIce';group.add(ice);}
    if(cold)for(const m of [reedMat,shoreTuftMat]){m.color.r*=1.35;m.color.g*=.98;m.color.b*=1.25;} // 마른 갈대빛
    if(ice)ice.visible=cold;
    pond.material.color.setRGB(...(cold?[2.1,1.38,1.3]:[1,1,1]));bank.material.color.setRGB(...(cold?[1.35,1.5,1.85]:[1,1,1]));stoneMat.color.setRGB(...(cold?[1.3,1.36,1.5]:[1,1,1]));
    for(const d of dragonflies)d.visible=d.userData.seasons.includes(season);
  }
  let ice=null;
  // 살얼음: 물가에서 안쪽으로 들쭉날쭉한 띠. 안쪽 끝으로 갈수록 옅어진다. 낚아 올릴 때 물고기 그림자가 지나는 곳(가장자리에서 0.35칸 안쪽)은 덮지 않는다
  function pondIceGeometry(){
    const n=72,pos=[],col=[],idx=[];
    for(let i=0;i<n;i++){const a=i*Math.PI*2/n,w=.07+.028*Math.sin(a*5+1)+.02*Math.sin(a*11+.6);
      for(const [r,alpha] of [[1.005,.92],[1-w*.7,.72],[1-w,.0]]){pos.push(POND.x+Math.cos(a)*POND.rx*r,0,POND.z+Math.sin(a)*POND.rz*r);col.push(.93,.97,1,alpha);}
      const b=i*3,c=((i+1)%n)*3;idx.push(b,b+1,c,c,b+1,c+1,b+1,b+2,c+1,c+1,b+2,c+2);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,4));g.setIndex(idx);g.computeVertexNormals();return g;
  }
  // 물 아래의 잔돌을 낮은 대비의 평면으로 그려 깊이를 느끼게 한다. 움직이는 입질 신호는 만들지 않는다.
  for(let i=0;i<22;i++){const a=rng()*Math.PI*2,r=.79+rng()*.13,x=POND.x+Math.cos(a)*POND.rx*r,z=POND.z+Math.sin(a)*POND.rz*r;
    underwater.push({x,z,y:WATER_Y+.0008,sx:.055+rng()*.09,sy:.008,sz:.04+rng()*.07,a:rng()*6.28,color:[0x6daea4,0x83b9ad,0x97c1b3][i%3]});}
  natureBatches(THREE,group,roundedRockGeometry(THREE),underwater,flat(0xffffff,{vertexColors:true,roughness:1}),{receive:false});
  // 수련은 먼 쪽에만 모아 찌를 가리지 않는다. 꽃과 잎의 가운데에 얕은 음영을 준다.
  const padMat=flat(PAD,{roughness:.84,vertexColors:true});
  const padGeo=new THREE.CircleGeometry(1,20,.35,Math.PI*2-.7),pc=[];
  for(let i=0;i<padGeo.attributes.position.count;i++){const x=padGeo.attributes.position.getX(i),y=padGeo.attributes.position.getY(i),k=.84+.14*Math.max(0,Math.min(1,(x+y+1.4)/2.8));pc.push(k,k,k*.97);}
  padGeo.setAttribute('color',new THREE.Float32BufferAttribute(pc,3));
  for(const [x,z,r] of [[29.1,16.6,.30],[29.5,19.25,.27],[28.55,20.35,.22],[28.2,15.45,.20],[29.04,18.0,.18],[28.96,19.55,.17]]){
    const pad=new THREE.Mesh(padGeo,padMat);pad.rotation.set(-Math.PI/2,0,x*3);pad.scale.setScalar(r);pad.position.set(x,WATER_Y+.009,z);pad.raycast=()=>{};pad.name='LilyPad';group.add(pad);pads.push(pad);
    if(r>=.26){const flower=new THREE.Mesh(blossomGeometry(.15),flat(0xffe0e8,{vertexColors:true,side:THREE.DoubleSide}));flower.position.set(x,WATER_Y+.025,z);flower.raycast=()=>{};flower.name='Lotus';group.add(flower);lilies.push(flower);}
  }

  // ---- 낚싯대: 캐릭터의 오른손에 든다 ----
  const ROD_LEN = 2.1;
  const rod = new THREE.Group();
  const handleGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.42, 8); handleGeo.translate(0, 0.21, 0);
  const shaftGeo = new THREE.CylinderGeometry(0.014, 0.03, ROD_LEN - 0.4, 6); shaftGeo.translate(0, 0.4 + (ROD_LEN - 0.4) / 2, 0);
  rod.add(new THREE.Mesh(handleGeo, flat(0x5b3a24)), new THREE.Mesh(shaftGeo, flat(0xd2ad62)));
  rod.traverse((o) => { o.castShadow = true; });
  const art=figure.userData.villager,slim=!!art;
  rod.position.set(...(slim?[.36,.8,.24]:[.3,.72,.18]));
  const ROD_REST = slim ? 1.0 : 1.2; // 새 주민의 팔과 얼굴 간격에 맞춘다.
  rod.rotation.x = ROD_REST;
  rod.visible = false;
  figure.add(rod);
  figure.userData.rod = rod; // 새 주민 미리 보기에서 손을 손잡이 쪽으로 연결한다.
  view.trackShadow?.(rod); // 휘두를 때 그림자도 매 화면 따라간다(shadow-pace.js)
  const tipLocal = new THREE.Vector3(0, ROD_LEN, 0);
  const rodTip = () => { rod.updateWorldMatrix(true, false); return rod.localToWorld(tipLocal.clone()); };

  // ---- 찌와 줄. 휴대폰 화면에서도 흔들림이 보이게 크게 만든다 ----
  const BOB_R = 0.17;
  const bobber = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(BOB_R, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), flat(0xe8402f, { roughness: 0.45 }));
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(BOB_R, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), flat(0xfbf8ef, { roughness: 0.45 }));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6), flat(0x2a2320));
  stick.position.y = BOB_R + 0.12;
  bobber.add(top, bottom, stick);
  bobber.traverse((o) => { o.castShadow = true; });
  bobber.visible = false;
  view.trackShadow?.(bobber);
  group.add(bobber);
  const FLOAT_Y = 0.04; // 떠 있을 때 찌 가운데의 높이. 아래 절반 가까이가 물에 잠긴다
  const LINE_POINTS = 16;
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(LINE_POINTS * 3), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xfbfbf4, transparent: true, opacity: 0.9 }));
  line.frustumCulled = false;
  line.visible = false;
  group.add(line);

  // ---- 물고기 그림자, 물결, 물방울, 느낌표, 뛰어오르는 물고기 ----
  const disc = new THREE.CircleGeometry(1,56); // 물고기 그림자 전용. 연못 수면의 기하와 분리한다.
  const shadow = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0x12262d, transparent: true, opacity: 0, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = WATER_Y + 0.004;
  shadow.visible = false;
  group.add(shadow);
  const SHADOW_OPACITY = 0.55;

  const ringGeo = new THREE.RingGeometry(0.8, 1, 40);
  const rings = Array.from({ length: 10 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.userData = { life: 0, size: 1, power: 0.8 };
    group.add(m);
    return m;
  });
  function ripple(x, z, size = 0.6, power = 0.8) {
    const m = rings.find((r) => !r.visible) || rings[0];
    m.position.set(x, WATER_Y + 0.008, z);
    m.userData = { life: 1, size, power };
    m.visible = true;
  }
  const dropGeo = new THREE.SphereGeometry(0.05, 6, 4);
  const drops = Array.from({ length: 30 }, () => {
    const m = new THREE.Mesh(dropGeo, new THREE.MeshBasicMaterial({ color: 0xeaf7ff, transparent: true, opacity: 0.9, depthWrite: false }));
    m.visible = false;
    m.userData = { vx: 0, vy: 0, vz: 0, life: 0 };
    group.add(m);
    return m;
  });
  // 물방울을 튀긴다. 많을수록, 셀수록 크게 튄다
  function splash(x, z, count, power) {
    if (calm) return;
    for (let i = 0; i < count; i++) {
      const m = drops.find((d) => !d.visible) || drops[i % drops.length];
      const a = Math.random() * Math.PI * 2, out = (0.4 + Math.random() * 0.8) * power;
      m.position.set(x, WATER_Y + 0.05, z);
      m.userData = { vx: Math.cos(a) * out, vy: (1.6 + Math.random() * 1.6) * power, vz: Math.sin(a) * out, life: 1 };
      m.scale.setScalar(0.7 + Math.random() * 0.8);
      m.visible = true;
    }
  }

  const markCanvas = document.createElement('canvas');
  markCanvas.width = markCanvas.height = 128;
  {
    const g = markCanvas.getContext('2d');
    g.fillStyle = '#f3a833'; g.strokeStyle = '#4a2f1b'; g.lineWidth = 8;
    g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#4a2f1b'; g.font = `bold 84px ${SIGN_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('!', 64, 70);
  }
  const markTex = new THREE.CanvasTexture(markCanvas);
  markTex.colorSpace = THREE.SRGBColorSpace;
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex, depthTest: false }));
  mark.renderOrder = 10;
  mark.visible = false;
  view.scene.add(mark);

  const fishBody = new THREE.SphereGeometry(0.5, 16, 12);
  const fishTail = new THREE.ConeGeometry(0.3, 0.4, 4);
  fishTail.rotateX(Math.PI / 2); // 뾰족한 끝이 몸 쪽, 넓은 쪽이 꼬리 끝
  fishTail.scale(0.3, 1, 1);
  fishTail.translate(0, 0, -0.23); // 꼬리 축(몸 뒤끝)에서부터 잰다
  const eyeGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const eyeMat = flat(0x1b1b1b);
  // 물고기 하나. 꼬리는 몸 뒤끝을 축으로 따로 흔든다 (몸보다 늦게, 더 크게 따라온다)
  function makeFish(material) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(fishBody, material);
    body.scale.set(0.36, 0.5, 1);
    const tail = new THREE.Group();
    tail.position.z = -0.45;
    tail.add(new THREE.Mesh(fishTail, material));
    const e1 = new THREE.Mesh(eyeGeo, eyeMat); e1.position.set(0.17, 0.08, 0.32);
    const e2 = e1.clone(); e2.position.x = -0.17;
    g.add(body, tail, e1, e2);
    g.traverse((o) => { o.castShadow = true; });
    g.visible = false;
    g.userData.tail = tail;
    group.add(g);
    return g;
  }
  // 낚은 일곱 종은 몸·지느러미·눈·무늬가 서로 다른 미술 모델을 쓴다. 작은 장식 물고기는 기존의 저비용 모델이다.
  const fishMat = flat(0xffffff, { roughness: 0.54, vertexColors: true, side: THREE.DoubleSide, emissive: 0x000000 });
  const caughtGeometry=new Map();
  function catchGeometry(id){if(!caughtGeometry.has(id))caughtGeometry.set(id,buildFishGeometry(THREE,id));return caughtGeometry.get(id);}
  const firstFish=catchGeometry('medaka'),leaper=new THREE.Group();
  const caughtBody=new THREE.Mesh(firstFish.body,fishMat),caughtTail=new THREE.Group(),caughtFin=new THREE.Mesh(firstFish.tail,fishMat);
  caughtTail.position.z=firstFish.tailZ;caughtTail.add(caughtFin);leaper.add(caughtBody,caughtTail);leaper.userData.tail=caughtTail;
  caughtBody.castShadow=caughtFin.castShadow=true;leaper.visible=false;group.add(leaper);
  function chooseCatchArt(id){const model=catchGeometry(id);caughtBody.geometry=model.body;caughtFin.geometry=model.tail;caughtTail.position.z=model.tailZ;leaper.userData.fishId=id;}
  view.trackShadow?.(leaper); // 낚아 올린 물고기가 뛰어오를 때 그림자도 매 화면 따라간다.
  // 가끔 뛰는 장식 물고기(jumper)와 잠자리는 일부러 추적하지 않는다(작은 장식이 그림자를 매 화면 다시 그리게 하지 않게, view.js)
  const leaperTail = leaper.userData.tail;

  // ---- 연못 안내: 물 위 반짝임, 잠자리, 가끔 뛰는 물고기 ----
  // 화살표 대신 밝은 것과 움직이는 것으로 연못을 알린다. 처음 화면에는 연못 가장자리만 보이므로
  // 마당 쪽(서쪽) 물가에 더 자주 둔다. 너무 많으면 그것 자체가 목적이 되므로 몇 개만 둔다
  const westSpot = (pad, west = 0.65) => {
    for (let k = 0; k < 20; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
      const x = POND.x + Math.cos(a) * POND.rx * r, z = POND.z + Math.sin(a) * POND.rz * r;
      if (!inWater(x, z, pad)) continue;
      if (x > POND.x && Math.random() < west) continue; // 동쪽 절반은 덜 뽑는다
      return { x, z };
    }
    return { x: POND.x - POND.rx * 0.5, z: POND.z };
  };
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = glintCanvas.height = 64;
  {
    const g = glintCanvas.getContext('2d');
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.25, 'rgba(255,255,240,0.55)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#ffffff';
    g.beginPath(); // 네 갈래 빛
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, r = i % 2 ? 4 : 30;
      g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  }
  const glintTex = new THREE.CanvasTexture(glintCanvas), GLINT_LIFT = 0.55;
  const glints = Array.from({ length: 7 }, (_, i) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
    m.visible = false;
    m.userData = { wait: 0.3 + i * 0.35, life: 0 };
    group.add(m);
    return m;
  });
  function makeDragonfly(color, seasons) {
    const g = new THREE.Group();
    const bodyMat = flat(color, { roughness: 0.5 });
    // 머리부터 꼬리까지 한 덩이로 돌려 깎는다: 눈이 큰 머리, 굵은 가슴, 가는 배
    const body = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.3], [0.014, -0.28], [0.02, -0.2], [0.014, -0.1], [0.02, -0.03], [0.044, 0.02], [0.046, 0.07], [0.022, 0.115], [0.044, 0.14], [0.046, 0.17], [0, 0.205]].map(([r, y]) => new THREE.Vector2(r, y)), 7), bodyMat);
    body.rotation.x = Math.PI / 2;
    const wingGeo = new THREE.CircleGeometry(0.5, 8); wingGeo.scale(0.27, 0.075, 1); wingGeo.translate(0.135, 0, 0);
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }); // 얇은 막이라 앞뒤를 나눠 두 번 그리지 않는다
    const wings = [];
    for (const [side, z] of [[1, 0.07], [-1, 0.07], [1, 0.0], [-1, 0.0]]) {
      const w = new THREE.Mesh(wingGeo, wingMat);
      w.rotation.x = -Math.PI / 2;
      w.scale.x = side;
      w.position.set(0, 0.02, z);
      wings.push(w);
      g.add(w);
    }
    g.add(body);
    body.castShadow = true;
    const start = westSpot(0.6, 1);
    g.position.set(start.x - POND.rx * 0.4, 1, start.z);
    g.scale.setScalar(1.4); // 휴대폰 화면에서도 보이게 실제보다 크게
    g.userData = { wings, seasons, from: g.position.clone(), to: g.position.clone(), t: 1, hover: Math.random() * 1.5, time: 0.4 };
    group.add(g);
    return g;
  }
  // 푸른 것은 봄과 여름, 붉은 것은 여름과 가을에 난다. 겨울에는 없다
  const dragonflies = calm ? [] : [makeDragonfly(0x2f7fb8, ['spring', 'summer']), makeDragonfly(0xc8452f, ['summer', 'autumn'])];
  // 잠자리가 다음에 머물 곳: 마당 쪽 물가 위나, 가끔 마당 끝까지 나와 집 쪽 사람 눈에 띄게 한다
  function dragonflyGoal(from) {
    for (let k = 0; k < 14; k++) { const p = dragonflySpot(); if (!nearBobber(p, 1.8) && clearWay(from, p)) return p; }
    // 비켜 갈 길이 없으면 연못 건너편으로 간다. 그 자리도 가리는 쪽이면(동쪽 물가에서 낚시할 때) 다른 쪽을 고른다
    const away = [[1.2, -0.5], [1.2, 0.5], [-POND.rx * 2 - 1.2, -0.5], [-POND.rx * 2 - 1.2, 0.5]].map(([x, z]) => new THREE.Vector3(POND.x + POND.rx + x, 1.1, POND.z + POND.rz * z))
      .filter((p) => !dragonflies.some((d) => d.visible && (d.position.distanceTo(p) < 0.5 || d.userData.to.distanceTo(p) < 0.5))); // 이미 앉은 자리에서 제자리 뛰기를 하거나 둘이 겹치지 않는다
    return away.find((p) => clearWay(from, p)) || away.find((p) => !overFolk(p)) || away[0] || from.clone();
  }
  // 화면에서 사람의 몸과 낚싯대, 줄을 가리는 자리인지. 카메라에서 본 가로와 세로로 잰다(앞뒤로 떨어져 있어도 화면에서 겹치면 가린다)
  // 몸은 발에서 머리 위까지의 네모, 낚싯대와 줄은 몸 앞에서 낚싯대 끝을 지나 찌까지 이은 선이다. 카메라의 기울기(낚시할 때 더 낮다)를 그대로 쓴다
  function onScreen(x, y, z) { const { right, forward, tilt } = view.basis(); return [x * right.x + z * right.z, y * Math.cos(tilt) + (x * forward.x + z * forward.z) * Math.sin(tilt)]; }
  const aside = ([u, v], [a, b], [c, d]) => { const x = c - a, y = d - b, k = Math.max(0, Math.min(1, ((u - a) * x + (v - b) * y) / (x * x + y * y || 1))); return Math.hypot(u - a - x * k, v - b - y * k); };
  function overFolk(p) {
    const at = onScreen(p.x, p.y, p.z), { x, y, z } = figure.position, foot = onScreen(x, y, z), top = onScreen(x, y + 1.9, z);
    if (aside(at, foot, top) < 0.95) return true;
    if (!rod.visible || !bobber.visible) return false;
    const t = rodTip(), tip = onScreen(t.x, t.y, t.z), end = throwTo || flight?.to || bobber.position, bob = onScreen(end.x, end.y, end.z); // 던지는 동안에는 찌가 떨어질 곳까지로 본다
    return aside(at, onScreen(x, y + 1, z), tip) < 0.6 || aside(at, tip, bob) < 0.6;
  }
  // 가는 길이 가리지 않는지. 가리는 자리에서 떠날 때는 벗어나는 데까지만 봐준다(안 봐주면 갈 곳이 없어 그 자리에 묶이고, 다 봐주면 줄을 가로질러 건너편으로 간다)
  function clearWay(from, to) {
    let out = !overFolk(from);
    const [a, b] = onScreen(from.x, from.y, from.z), [c, d] = onScreen(to.x, to.y, to.z), far = Math.hypot(c - a, d - b);
    for (let k = 0.125; k <= 1; k += 0.125) {
      const over = overFolk({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k });
      if (over && (out || far * k > 0.9)) return false;
      out ||= !over;
    }
    return out;
  }
  function fly(d, to) {
    const u = d.userData; u.from.copy(d.position); u.to.copy(to); u.t = 0;
    u.time = 0.25 + u.from.distanceTo(u.to) * 0.18; // 휙 날아간다
    u.hover = 0.6 + Math.random() * 1.6;
    d.rotation.y = Math.atan2(u.to.x - u.from.x, u.to.z - u.from.z);
  }
  function dragonflySpot() {
    if (Math.random() < 0.3) return new THREE.Vector3(POND.x - POND.rx - 0.8 - Math.random() * 1.6, 0.8 + Math.random() * 0.5, POND.z + (Math.random() - 0.5) * POND.rz * 1.6);
    const a = THREE.MathUtils.degToRad(110 + Math.random() * 140), out = Math.random() * 1.1;
    return new THREE.Vector3(POND.x + (POND.rx + out) * Math.cos(a), 0.7 + Math.random() * 0.6, POND.z + (POND.rz + out) * Math.sin(a));
  }
  const jumperMat = flat(0x8d9c8a, { roughness: 0.5 });
  const jumper = makeFish(jumperMat);
  jumper.scale.setScalar(0.42);
  let jumpWait = 2.5; // 처음 뛰는 때. 그 뒤로는 5~9초마다
  let jump = null; // { from, to, t }
  let jumps = 0;

  // ---- 움직임 상태 ----
  let flight = null; // 던진 찌가 날아가는 중 { from, to, t, time }
  let throwTo = null; // 젖히는 동안 기다리는 던질 곳
  let retract = null; // 놓친 뒤 찌를 감아 들이는 중 { from, t }
  let twitch = null; // 놓친 뒤 낚싯대가 살짝 튀어 오르는 중 { t }
  let swing = null; // 낚싯대를 휘두르는 중 { t }
  let lift = null; // 낚아채며 낚싯대를 드는 중 { t }
  let floatT = 0;
  let dip = 0; // 건드릴 때 찌가 잠깐 잠기는 정도 (1 에서 0 으로)
  let under = false; // 찌가 완전히 잠겼는지
  let underRipple = 0;
  let fish = null; // 다가오는 물고기 { from, to, t, time, size, dir, jolt }
  let flee = null;
  let leap = null; // 물고기가 뛰어올라 머리 위로 오는 중, 그 뒤 들고 있는 중 { from, t, time, height, hold, onLand }
  let reeling = null; // 낚아챈 뒤 끌어올리는 중 { from, to, p, holding, t, jolt, dir, size }
  let hushed = false; // 물기 직전 잠잠한 때
  let hushK = 0; // 잠잠해진 정도 (0 에서 1 로)
  let landT = 9; // 찌가 물에 닿은 뒤 흐른 시간. 닿을 때 출렁이다 멎는다
  let freeze = 0; // 낚아챈 순간 장면을 멈추는 시간 (히트스톱)
  let flashT = 0; // 물고기가 하얗게 번쩍이는 시간
  let fishScale = 1;
  let weight = 0.5; // 낚은 물고기의 무게감 (0~1)
  let brace=0,effort=0,watching=0;
  function updateBrace(dt){
    if(!slim)return;
    const desired=reeling?reelPose(weight,reeling.holding):lift?{brace,effort:effort*.8}:minding()?{brace:.9,effort:under?.35:.1}:{brace:0,effort:0};
    // 찌가 물에 닿은 뒤에는 천천히 쥔다. 물고기를 당길 때는 바로 힘을 준다
    const a=1-Math.exp(-Math.max(0,dt)*(reeling||lift?16:5.5));
    brace+=(desired.brace-brace)*a;effort+=(desired.effort-effort)*a;
    watching+=((minding()?1:0)-watching)*(1-Math.exp(-Math.max(0,dt)*7));
    const p=rodPose(brace);rod.position.set(p.x,p.y,p.z);
  }
  // 찌를 던져 놓고 지켜보는 중인지. 이때는 두 손으로 쥐고 찌를 내려다본다(2026-12-24 사용자 화면: 한 손을 늘어뜨리고 앞만 보았다)
  function minding(){return rod.visible&&bobber.visible&&!swing&&!throwTo&&!flight&&!retract&&!twitch&&!leap;}
  function poseRod(mood){applyVillagerMotion(THREE,art,{rod,mood,rodBrace:rodPose(brace).left,rodEffort:effort,rodWatch:watching});}
  function holdPoint(){const [x,y,z]=leap.layout.center,o=catchDisplayOffset(leap.hold,weight,calm);return figure.localToWorld(new THREE.Vector3(x,y+o.y,z+o.z));}
  let body = null; // 캐릭터 몸의 찌그러짐·늘어남 { t, amount }. amount 가 +면 늘어나고 -면 납작해진다
  let fishSquash = null; // 손에 떨어진 물고기의 찌그러짐 { t, amount }
  let flapAmp = 0; // 지금 퍼덕임의 크기 (자동 시험이 읽는다)
  const fx = { weight: 0, freeze: 0, shake: 0, splash: 0, leapTime: 0, hushes: 0, catches: 0, fireworks: 0 };
  const spot = new THREE.Vector3();
  const holdAt = new THREE.Vector3(), holdQ=new THREE.Quaternion();
  const sideQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
  const flightTurn = new THREE.Quaternion();

  function placeShadow(x, z, dir, size, opacity) {
    shadow.visible = opacity > 0.01;
    shadow.position.x = x; shadow.position.z = z;
    shadow.scale.set(size * 0.42, size, 1);
    shadow.rotation.z = dir; // 원의 세로(로컬 y)가 물고기의 머리와 꼬리 방향이 되게 돌린다
    shadow.material.opacity = opacity;
  }
  // 몸과 물고기의 찌그러짐을 되돌린다. 부피를 지키도록 세로로 줄인 만큼 옆으로 늘린다
  const squash = (obj, sy, base = 1) => { const side = 1 / Math.sqrt(sy); obj.scale.set(base * side, base * sy, base * side); };
  function hideAll() {
    flight = null; swing = null; lift = null; fish = null; flee = null; leap = null; dip = 0; under = false;
    throwTo = null; retract = null; twitch = null; bobber.scale.set(1, 1, 1);
    hushed = false; hushK = 0; freeze = 0; flashT = 0; body = null; fishSquash = null; flapAmp = 0;
    reeling = null; figure.rotation.x = 0;
    brace=0;effort=0;watching=0;if(slim){const p=rodPose(0);rod.position.set(p.x,p.y,p.z);}
    fishMat.emissive.setHex(0x000000);
    figure.scale.set(1, 1, 1);
    leaperTail.rotation.set(0, 0, 0);
    bobber.visible = false; line.visible = false; shadow.visible = false; mark.visible = false; leaper.visible = false;
    rod.visible = false; rod.rotation.set(ROD_REST, 0, 0);
    if(art)applyVillagerMotion(THREE,art);
  }

  function updateLine() {
    if (!line.visible) return;
    const a = rodTip();
    const b = new THREE.Vector3(bobber.position.x, under ? WATER_Y : bobber.position.y + BOB_R + 0.24, bobber.position.z);
    // 물고기가 물면 줄이 팽팽해지고 떨린다
    const sag = flight ? 0.05 : under ? 0 : 0.32;
    const buzz = under && !calm ? 0.025 : 0;
    const arr = lineGeo.attributes.position.array;
    for (let i = 0; i < LINE_POINTS; i++) {
      const k = i / (LINE_POINTS - 1);
      const wob = buzz * Math.sin(floatT * 60 + i) * Math.sin(Math.PI * k);
      arr[i * 3] = a.x + (b.x - a.x) * k + wob;
      arr[i * 3 + 1] = a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * sag * (1 - k * 0.4);
      arr[i * 3 + 2] = a.z + (b.z - a.z) * k + wob;
    }
    lineGeo.attributes.position.needsUpdate = true;
  }

  // 무게감 w(0~1)에 맞춘 연출의 크기. 송사리는 가볍고 짧게, 메기는 크고 묵직하게
  const scaleBy = (w) => ({
    freeze: calm ? 0 : 0.04 + 0.08 * w, // 멈춤 0.04~0.12초
    shake: 0.04 + 0.11 * w, // 흔들림 (화면 폭의 약 0.4~1.3%)
    splash: Math.round(6 + 12 * w),
    splashPower: 0.7 + 0.6 * w,
    leapTime: 0.45 + 0.25 * w, // 무거우면 오래 난다
    leapHeight: 1.0 + 0.6 * w,
    stretch: 0.05 + 0.07 * w, // 낚아챌 때 몸이 늘어나는 정도
    land: 0.06 + 0.1 * w, // 손에 떨어질 때 몸이 납작해지는 정도
    fishSquash: 0.2 + 0.12 * w,
    flap: 0.32 + 0.12 * w, // 퍼덕임 처음 크기 (라디안)
    flapSpeed: 21 - 9 * w, // 큰 물고기는 느리고 크게 퍼덕인다
  });

  // 찌(끌어올리는 동안은 줄 끝의 물고기) 가까이인지
  const nearBobber = (p, r) => (bobber.visible || reeling) && Math.hypot(p.x - bobber.position.x, p.z - bobber.position.z) < r;
  // 연못 안내를 움직인다. 반짝임은 늘, 잠자리는 움직임 줄이기를 켜지 않았을 때, 뛰는 물고기는
  // 연못에서 멀리 있고 낚시를 하지 않을 때만 (가까이서는 던질 곳을 고르는 단서처럼 보이지 않게)
  function updateGuide(dt) {
    for (const m of glints) {
      const u = m.userData;
      if (u.life > 0) {
        u.life -= dt / 0.75;
        if (u.life <= 0) { m.visible = false; u.wait = 0.4 + Math.random() * 2.2; continue; }
        const k = Math.sin(Math.PI * u.life);
        m.material.opacity = k * 0.95;
        const size = calm ? 0.4 : 0.16 + 0.32 * k;
        m.scale.set(size, size, 1);
        m.material.rotation = u.spin + (calm ? 0 : (1 - u.life) * 0.6);
      } else if ((u.wait -= dt) <= 0) {
        const p = westSpot(-0.35);
        // 낚시하는 동안 찌 가까이에는 띄우지 않는다. 찌 둘레의 움직임은 입질 신호로만 읽히게 한다
        if (nearBobber(p, 1.6)) { u.wait = 0.3; continue; }
        // 반짝임은 카메라를 마주 보는 판이라 물 바로 위에 두면 아래쪽이 물에 잘린다. 카메라 쪽으로 당기면 화면의 자리는 같고 물 위로 다 나온다
        const lens = view.camera.getWorldDirection(new THREE.Vector3());
        m.position.set(p.x, WATER_Y + 0.02, p.z).addScaledVector(lens, -GLINT_LIFT);
        u.life = 1; u.spin = Math.random() * Math.PI;
        m.visible = true;
      }
    }
    for (const d of dragonflies) {
      const u = d.userData;
      if (!d.visible) continue;
      for (const [i, w] of u.wings.entries()) w.rotation.z = Math.sin(floatT * 55 + i * 1.3) * 0.5;
      if (u.t < 1) {
        u.t = Math.min(1, u.t + dt / u.time);
        const k = ease(u.t);
        d.position.lerpVectors(u.from, u.to, k);
        d.position.y += Math.sin(Math.PI * u.t) * 0.15;
        // 날아가는 사이에 줄이 놓여 갈 곳이 가리는 자리가 되었으면 다른 곳으로 돌린다. 낚싯대를 휘두르거나 감는 동안에는 줄이 쓸고 지나갈 뿐이라 두고, 방금 돌렸으면 조금 날아간 뒤에 다시 본다
        if (rod.visible && !throwTo && !retract && u.t > 0.25 && overFolk(u.to)) { const to = dragonflyGoal(d.position); if (!overFolk(to)) fly(d, to); }
      } else if ((u.hover -= dt) > 0 && !overFolk(d.position)) {
        d.position.y = u.to.y + Math.sin(floatT * 5 + u.to.x) * 0.04; // 머물며 살짝 오르내린다
      } else {
        const to = dragonflyGoal(d.position);
        // 비켜 갈 길이 없고 지금 자리가 가리지 않으면 그대로 머문다. 전에는 낚싯줄을 가로질러 건너편으로 갔다(2026-12-24 main 의 CI)
        if (rod.visible && !overFolk(d.position) && !clearWay(d.position, to)) u.hover = 0.5; else fly(d, to);
      }
    }
    const far = Math.hypot(figure.position.x - POND.x, figure.position.z - POND.z) > 7;
    if (jump) {
      jump.t = Math.min(1, jump.t + dt / 0.6);
      const k = jump.t;
      jumper.position.lerpVectors(jump.from, jump.to, k);
      jumper.position.y = WATER_Y + Math.sin(Math.PI * k) * 0.55;
      jumper.lookAt(jump.to.x, jumper.position.y + Math.cos(Math.PI * k) * 0.6, jump.to.z);
      jumper.userData.tail.rotation.y = Math.sin(floatT * 30) * 0.5;
      if (k >= 1) { jumper.visible = false; ripple(jump.to.x, jump.to.z, 0.7, 0.8); splash(jump.to.x, jump.to.z, 3, 0.45); jump = null; }
    } else if (!calm && far && season !== 'winter' && !rod.visible && (jumpWait -= dt) <= 0) {
      const a = westSpot(-0.8, 0.85);
      const turn = Math.random() * Math.PI * 2;
      const to = new THREE.Vector3(a.x + Math.cos(turn) * 0.8, WATER_Y, a.z + Math.sin(turn) * 0.8);
      if (!inWater(to.x, to.z, -0.4)) to.set(a.x, WATER_Y, a.z + 0.01);
      jump = { from: new THREE.Vector3(a.x, WATER_Y, a.z), to, t: 0 };
      jumper.position.copy(jump.from);
      jumper.visible = true;
      ripple(a.x, a.z, 0.7, 0.8);
      splash(a.x, a.z, 3, 0.45);
      jumps++;
      jumpWait = 5 + Math.random() * 4;
    }
  }

  return {
    setSeason,
    get season(){return season;},
    group,
    shorePlants, // 물가의 풀과 들꽃이 놓인 자리(자동 시험이 읽는다)
    get bobberVisible() { return bobber.visible && !under; },
    get presenting(){return !!(slim&&leap&&leap.t>=.65);},
    // 나무에 가리면 안 되는 점: 떠 있는 찌(꼭지까지), 끌어올리는 동안의 물고기 그림자
    get watchPoints() {
      const out = [];
      if (bobber.visible) out.push({ x: bobber.position.x, y: bobber.position.y, z: bobber.position.z }, { x: bobber.position.x, y: bobber.position.y + 0.3, z: bobber.position.z });
      if (shadow.visible) out.push({ x: shadow.position.x, y: WATER_Y, z: shadow.position.z });
      if(leaper.visible)out.push({x:leaper.position.x,y:leaper.position.y,z:leaper.position.z});
      return out;
    },
    // 연출 상태 (자동 시험이 읽는다)
    get fx() {
      return {
        ...fx, hushed, flapAmp, holdTime: leap && leap.t >= 1 ? leap.hold : 0, bodyScaleY: figure.scale.y, frozen: freeze > 0, flashing: flashT > 0, jumps,
        // 실제 손잡이 축과 손 관절 사이의 오차. 화면 검증용으로만 읽는다.
        bob: { x: bobber.position.x, y: bobber.position.y, z: bobber.position.z }, tip: rod.visible ? rodTip().toArray() : null, watching, over: dragonflies.filter((d) => d.visible && overFolk(d.position)).length,
        rodGrip:slim&&rod.visible?['R','L'].map(n=>{
          const closed=art.bones[art.ids['rodHand'+n]].scale.x>.5;
          const point=rod.localToWorld(new THREE.Vector3(0,ROD_GRIPS[n],0));
          const hand=art.bones[art.ids['grip'+n]].getWorldPosition(new THREE.Vector3());
          return {side:n,closed,error:hand.distanceTo(point)};
        }):null,
        // 솟거나 들린 물고기의 자리와 나는 정도(0~1), 머리 쪽 방향
        leaper: leap && leaper.visible ? { x: leaper.position.x, y: leaper.position.y, z: leaper.position.z, k: leap.t, nose: leaper.getWorldDirection(new THREE.Vector3()).toArray(), length: leaper.scale.z } : null,
        presentation: slim&&leap?.t>=1?{two:leap.layout.two,rod:rod.visible,errors:['left','right'].filter(n=>leap.layout[n]).map(n=>art.bones[art.ids[n==='left'?'gripL':'gripR']].getWorldPosition(new THREE.Vector3()).distanceTo(leaper.localToWorld(new THREE.Vector3(...leap.layout[n]))))}:null,
        glints: glints.filter((m) => m.visible).map((m) => ({ x: m.position.x, y: m.position.y, z: m.position.z })),
        dragonflies: dragonflies.filter((d) => d.visible).map((d) => ({ x: d.position.x, y: d.position.y, z: d.position.z })),
      };
    },
    // 낚싯대를 들고 찌를 to 로 던진다
    cast(to) {
      hideAll();
      rod.visible = true;
      swing = { t: 0 };
      throwTo = new THREE.Vector3(to.x, FLOAT_Y, to.z);
      bobber.position.copy(rodTip());
      bobber.visible = true;
      line.visible = true;
    },
    // 찌가 물에 닿았다. 물고기 그림자가 approach 초 동안 찌로 다가온다
    land(to, fishId, approach) {
      flight = null;
      bobber.position.set(to.x, FLOAT_Y, to.z);
      landT = 0; // 닿은 뒤 출렁이다 멎는다
      ripple(to.x, to.z, 0.8, 0.9);
      splash(to.x, to.z, 4, 0.6);
      // 찌에서 1.7 떨어진 물속에서 출발한다. 물 밖이면 다른 방향을 찾는다
      let from = null;
      for (let k = 0; k < 12 && !from; k++) {
        const a = k * 2.4 + to.x;
        const x = to.x + Math.cos(a) * 1.7, z = to.z + Math.sin(a) * 1.7;
        if (inWater(x, z, -0.35)) from = { x, z };
      }
      // 그래도 못 찾으면 깊은 쪽에서: 바다는 남쪽, 연못은 가운데 쪽
      from ||= waterAt(to.x, to.z) === 'sea' ? { x: to.x, z: to.z + 1.7 } : { x: (to.x + POND.x) / 2, z: (to.z + POND.z) / 2 };
      const near = { x: to.x + (from.x - to.x) * 0.22, z: to.z + (from.z - to.z) * 0.22 };
      fish = { from, to: near, t: 0, time: Math.max(0.3, approach), size: FISH[fishId].shadow * 1.3, dir: Math.atan2(to.x - from.x, to.z - from.z), jolt: 0 };
    },
    // 물고기가 찌를 건드린다: 찌가 톡 잠겼다 떠오르고, 그림자가 찌로 들이민다
    nibble() {
      dip = 1;
      ripple(bobber.position.x, bobber.position.z, 0.6, 0.9);
      splash(bobber.position.x, bobber.position.z, 2, 0.35);
      if (fish) fish.jolt = 1;
    },
    // 진짜로 물기 직전: 찌와 물고기가 잠잠해지고, 그림자가 살짝 물러난다 (세게 나가려면 먼저 반대로)
    hush() { hushed = true; fx.hushes++; },
    // 물고기가 물었다: 물러났던 그림자가 찌로 달려들고, 찌가 물속으로 끌려 들어가고, 물이 튀고, 낚싯대가 휜다
    bite() {
      hushed = false;
      under = true;
      underRipple = 0;
      if (fish) fish.jolt = 1;
      ripple(bobber.position.x, bobber.position.z, 1.3, 1);
      splash(bobber.position.x, bobber.position.z, 10, 1);
      mark.visible = true;
      view.shake?.(0.12);
    },
    // 놓쳤을 때: 물고기가 달아나고 찌가 떠오른다
    escape() {
      under = false; mark.visible = false; hushed = false;
      // 찌를 감아 들이고 낚싯대가 살짝 튀어 오른다 (놓친 것도 몸짓으로 끝맺는다)
      retract = { from: bobber.position.clone(), t: 0 };
      twitch = { t: 0 };
      if (fish) {
        flee = { x: shadow.position.x, z: shadow.position.z, dir: fish.dir + Math.PI, t: 0, size: fish.size };
        fish = null;
      }
      ripple(bobber.position.x, bobber.position.z, 0.6, 0.7);
    },
    // 낚아챘을 때(누르고 버티기의 시작). 그 순간에 신호를 몰아 준다: 장면이 잠깐 멈추고, 화면이 흔들리고, 물이 크게 튀고,
    // 몸이 늘어나며 낚싯대를 홱 챈다. 찌는 물속으로 끌려 들어가고, 물고기 그림자가 버둥대며 버틴다. 크기는 무게감 w 에 맞춘다
    hook(fishId, size, w = 0.5) {
      mark.visible = false; hushed = false;
      weight = w;
      const k = scaleBy(w);
      // 작은 송사리도 휴대폰에서 형태가 읽히도록 최소 표시 크기만 보완한다. 기록의 cm 값은 그대로다.
      fishScale = THREE.MathUtils.clamp(size / 45, 0.54, 1.4);
      chooseCatchArt(fishId);
      const from = new THREE.Vector3(bobber.position.x, WATER_Y, bobber.position.z);
      // 끌어올 끝자리: 캐릭터 쪽으로 가다가 물가에 닿기 직전
      const dx = figure.position.x - from.x, dz = figure.position.z - from.z, len = Math.hypot(dx, dz) || 1;
      const to = from.clone();
      for (let d = 0; d < len; d += 0.1) {
        const x = from.x + (dx / len) * d, z = from.z + (dz / len) * d;
        if (!inWater(x, z, -0.35)) break;
        to.set(x, WATER_Y, z);
      }
      reeling = { from, to, p: 0, holding: false, t: 0, jolt: 1, dir: Math.atan2(dx, dz) + Math.PI, size: FISH[fishId].shadow * 1.3 };
      fish = null; flee = null;
      under = true; // 줄을 팽팽하게 그린다
      bobber.visible = false; line.visible = true;
      lift = null;
      rod.rotation.set(ROD_REST - 0.6, 0, 0); // 누른 결과는 그 프레임에 바로 보인다: 홱 챈 자세
      freeze = k.freeze;
      body = { t: 0, amount: calm ? 0 : k.stretch };
      squash(figure, 1 + body.amount);
      view.shake?.(k.shake);
      ripple(from.x, from.z, 0.9 + 0.8 * w, 1);
      splash(from.x, from.z, k.splash, k.splashPower);
      Object.assign(fx, { weight: w, freeze: k.freeze, shake: k.shake, splash: k.splash, leapTime: k.leapTime, catches: fx.catches + 1 });
    },
    // 끌어올린 정도(0~1)와 누르고 있는지. 누르고 있으면 낚싯대가 크게 휘고 몸이 뒤로 버틴다
    reel(p, holding) { if (reeling) { reeling.p = p; reeling.holding = holding; } },
    // 물고기가 한 번 홱 당긴다: 그림자가 튀고 물이 튄다
    tug() {
      if (!reeling) return;
      reeling.jolt = 1;
      ripple(shadow.position.x, shadow.position.z, 0.7, 0.8);
      splash(shadow.position.x, shadow.position.z, reeling.holding ? 4 : 2, 0.55);
    },
    // 다 끌어올렸다: 물고기가 하얗게 번쩍이며 물을 박차고 솟아 머리 위 손에 떨어진다
    // (몸과 물고기가 납작해졌다 돌아오고) 퍼덕임이 차츰 잦아든다.
    // firework: 가장 드문 물고기를 처음 낚았을 때만. 물고기와 함께 작은 불티 하나가 솟아, 물고기가 손에 떨어지는 그때
    // 머리 위에서 터진다(2026-12-04 정돈 셋째 묶음. 종소리·철썩과 같은 순간에 맞춘다, 1-1). 움직임 줄이기에서는 뿜지 않는다(fx.js)
    leapOut(fishId, size, w = weight, onLand = null, { firework = false } = {}) {
      const k = scaleBy(w);
      const from = new THREE.Vector3(shadow.position.x, WATER_Y, shadow.position.z);
      reeling = null; under = false; shadow.visible = false;
      bobber.visible = false; line.visible = false;
      figure.rotation.x = 0;
      leaper.scale.setScalar(fishScale);
      leaper.position.copy(from);
      leaper.visible = true;
      leaper.rotation.set(-Math.PI / 2, 0, 0); // 물을 박차고 위로 솟는 모양
      // 물이 카메라와 캐릭터 사이에 있으면(바닷가) 솟는 물고기가 얼굴과 몸 가운데를 가렸다(GPT 시각 의견 PR #62,
      // 2026-12-04 한 화면씩 넘겨 확인). 물고기가 화면에서 캐릭터 옆으로 돌아 오르게 한다. 옆에서 솟을 때(연못)는 그대로다
      const right = view.basis().right;
      const off = (from.x - figure.position.x) * right.x + (from.z - figure.position.z) * right.z;
      const cameFrom = Math.abs(off) < 0.05 ? -1 : Math.sign(off); // 화면에서 어느 쪽으로 돌아 오는지(오른쪽 +1). 정면이면 왼쪽으로
      const swing = cameFrom * (slim?Math.max(.65,1.15+.30*fishScale-Math.abs(off)*.30):Math.max(0,.55+.35*fishScale-Math.abs(off)*.7));
      // 날아온 쪽으로 머리를 두고 든다(왼쪽에서 왔으면 머리가 오른쪽). 전에는 늘 머리가 오른쪽이라 오른쪽에서 오면 손에서 홱 뒤집혔다
      // 불꽃은 솟기 시작하는 화면에 쏜다(아래 update). 여기서 바로 쏘면 불씨만 이번 화면의 시간을 먼저 먹어, 물고기가 떨어지기 한 화면 전에 터진다
      leap = { from, t: 0, time: k.leapTime, height: k.leapHeight, hold: 0, onLand, swing, face: -cameFrom, firework, layout:slim?fishHoldLayout(fishId,size):null, yaw:figure.rotation.y };
      lift = { t: 0 }; // 낚싯대를 휙 들어 올린다
      flashT = 0.09;
      fishMat.emissive.setHex(0xffffff);
      ripple(from.x, from.z, 0.8 + 0.6 * w, 1);
      splash(from.x, from.z, Math.round(k.splash * 0.7), k.splashPower);
    },
    get reeling() { return reeling ? { p: reeling.p, holding: reeling.holding } : null; },
    reset: hideAll,
    update(dt) {
      updateBrace(dt);
      // 흰 번쩍은 멈춘 동안에도 센다. 멈춘 동안에는 아무것도 움직이지 않는다 (줄만 맞춘다)
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) fishMat.emissive.setHex(0x000000); }
      if (freeze > 0) { freeze -= dt; if(art&&rod.visible)poseRod('surprise'); updateLine(); return; }
      floatT += dt;
      updateGuide(dt);
      hushK = Math.max(0, Math.min(1, hushK + (hushed ? dt / 0.15 : -dt / 0.08)));
      if (body) {
        // 늘어났다(+) 납작해졌다(-) 하며 줄어든다. 가장 심한 모양은 한순간만 보인다
        body.t += dt;
        const sy = 1 + body.amount * Math.exp(-body.t / 0.12) * Math.cos(Math.PI * body.t / 0.1);
        squash(figure, sy);
        if (body.t > 0.6) { body = null; figure.scale.set(1, 1, 1); }
      }
      if (swing) {
        // 뒤로 젖히며 몸도 뒤로 기울고 → 2프레임 만에 휙 내던지며 앞으로 → 낚싯대와 몸이 흔들리다 멎는다
        swing.t += dt;
        const t = swing.t;
        let bend;
        if (t < WIND) { const k = ease(t / WIND); rod.rotation.x = ROD_REST - 1.15 * k; bend = -0.12 * k; }
        else if (t < WIND + FLICK) { const k = (t - WIND) / FLICK; rod.rotation.x = ROD_REST - 1.15 + 1.45 * k; bend = -0.12 + 0.24 * k; }
        else { const u = t - WIND - FLICK; rod.rotation.x = ROD_REST + wobble(0.3, u, 0.12, 0.12); bend = wobble(0.12, u, 0.14, 0.12); }
        if (!calm) figure.rotation.x = bend;
        if (throwTo && t >= WIND) { flight = { from: rodTip(), to: throwTo, t: 0, time: CAST_TIME - WIND - FLICK / 2 }; throwTo = null; }
        if (t >= CAST_TIME) swing = null;
      } else if (twitch) {
        twitch.t += dt;
        rod.rotation.x = ROD_REST - 0.45 * Math.exp(-twitch.t / 0.18);
        if (twitch.t > 0.8) twitch = null;
      } else if (reeling) {
        // 처음 0.15초는 홱 챈 자세, 그 뒤로는 물고기에 끌려 휘고 떨린다. 누르고 있으면 더 크게 휘고 몸이 뒤로 버틴다
        reeling.t += dt;
        if (reeling.t > 0.15) {
          const bend = reeling.holding ? 0.5 : 0.25;
          const tremble = calm ? 0 : Math.sin(floatT * (reeling.holding ? 41 : 23)) * (reeling.holding ? 0.06 : 0.03);
          rod.rotation.x += (ROD_REST + bend + tremble - rod.rotation.x) * Math.min(1, dt * 18);
          rod.rotation.z = calm ? 0 : Math.sin(floatT * 17) * (reeling.holding ? 0.07 : 0.035);
        }
        if (!calm) figure.rotation.x = slim?-.025-.075*effort:reeling.holding ? -0.1 : -0.03;
      } else if (lift) {
        lift.t += dt;
        rod.rotation.x = ROD_REST - ease(Math.min(1, lift.t / 0.25)) * 1.1; // 휙 들어 올린다
        rod.rotation.z = 0;
      } else if (rod.visible) {
        // 물고기가 물면 끝이 물 쪽으로 휘고 떨린다. 건드릴 때는 살짝 끌려간다. 잠잠할 때는 가만히 있다
        const pull = under ? 0.32 + (calm ? 0 : Math.sin(floatT * 38) * 0.05) : Math.sin(Math.PI * dip) * 0.12;
        rod.rotation.x += (ROD_REST + pull - rod.rotation.x) * Math.min(1, dt * 20);
        rod.rotation.z = under && !calm ? Math.sin(floatT * 23) * 0.06 : 0;
      }
      if (throwTo && bobber.visible) {
        bobber.position.copy(rodTip()); // 젖히는 동안은 낚싯대 끝에 매달려 있다
      } else if (flight) {
        flight.t = Math.min(1, flight.t + dt / flight.time);
        const k = flight.t;
        bobber.position.lerpVectors(flight.from, flight.to, k);
        bobber.position.y += Math.sin(Math.PI * k) * 1.4;
      } else if (retract) {
        retract.t += dt;
        const k = Math.min(1, retract.t / 0.32);
        bobber.position.lerpVectors(retract.from, rodTip(), ease(k));
        bobber.position.y += Math.sin(Math.PI * k) * 0.3;
        if (k >= 1) { retract = null; bobber.visible = false; line.visible = false; }
      } else if (bobber.visible) {
        dip = Math.max(0, dip - dt / 0.3);
        landT += dt;
        // 기다리는 동안은 찌가 조금씩 흔들려 볼 것이 있고, 물기 직전에는 딱 멈춘다.
        // 물에 닿으면 출렁이다 멎는다. 건드리면 거의 다 잠겼다가 떠오른다. 물면 물속으로 사라진다
        const idle = (1 - hushK) * (calm ? 0 : 1);
        const settle = calm ? 0 : -0.11 * Math.exp(-landT / 0.22) * Math.cos(2 * Math.PI * landT / 0.3);
        const target = under ? -0.45 : FLOAT_Y + Math.sin(floatT * 2.6) * 0.028 * idle + settle - Math.sin(Math.PI * dip) * 0.17;
        bobber.position.y += (target - bobber.position.y) * Math.min(1, dt * (under ? 26 : 22));
        bobber.rotation.z = Math.sin(floatT * 2.1) * 0.1 * idle + (calm ? 0 : Math.sin(Math.PI * dip) * Math.sin(floatT * 40) * 0.25);
        // 물에 닿는 순간 찌가 납작해졌다 돌아온다
        if (landT < 0.4 && !calm) squash(bobber, 1 + wobble(-0.35, landT, 0.08, 0.09)); else bobber.scale.set(1, 1, 1);
        if (under) { underRipple -= dt; if (underRipple <= 0) { ripple(bobber.position.x, bobber.position.z, 0.9, 0.9); splash(bobber.position.x, bobber.position.z, 2, 0.5); underRipple = 0.22; } }
      }
      if (fish) {
        fish.t = Math.min(1, fish.t + dt / fish.time);
        fish.jolt = Math.max(0, fish.jolt - dt / 0.3);
        const k = ease(fish.t);
        // 찌로 들이밀었다 물러난다. 물기 직전에는 찌에서 조금 물러나 멈춘다
        const push = Math.sin(Math.PI * fish.jolt) * 0.25 - hushK * HUSH_BACK;
        spot.set(fish.from.x + (fish.to.x - fish.from.x) * k + Math.sin(fish.dir) * push, 0, fish.from.z + (fish.to.z - fish.from.z) * k + Math.cos(fish.dir) * push);
        const wiggle = calm ? 0 : Math.sin(floatT * 6) * 0.14 * (1 - hushK);
        placeShadow(spot.x, spot.z, fish.dir + wiggle, fish.size, Math.min(SHADOW_OPACITY + 0.12 * hushK, fish.t * 1.4));
      }
      if (reeling) {
        // 물가 쪽으로 끌려오면서 좌우로 버둥댄다. 홱 당길 때마다 크게 튄다. 줄 끝(찌 자리)이 그림자를 따라간다
        reeling.jolt = Math.max(0, reeling.jolt - dt / 0.25);
        spot.lerpVectors(reeling.from, reeling.to, reeling.p);
        const side = calm ? 0 : Math.sin(floatT * (reeling.holding ? 9 : 6)) * 0.35 * (1 - reeling.p * 0.5) + Math.sin(Math.PI * reeling.jolt) * 0.2;
        spot.x += Math.cos(reeling.dir) * side;
        spot.z -= Math.sin(reeling.dir) * side;
        placeShadow(spot.x, spot.z, reeling.dir + (calm ? 0 : Math.sin(floatT * 12) * 0.5), reeling.size, 0.62);
        bobber.position.set(spot.x, WATER_Y, spot.z);
        if (!calm && Math.random() < dt * (reeling.holding ? 5 : 2)) ripple(spot.x, spot.z, 0.5, 0.6);
      }
      if (flee) {
        flee.t += dt;
        const k = flee.t / 0.7;
        placeShadow(flee.x + Math.sin(flee.dir) * k * 2.4, flee.z + Math.cos(flee.dir) * k * 2.4, flee.dir, flee.size, Math.max(0, SHADOW_OPACITY * (1 - k)));
        if (k >= 1) { flee = null; shadow.visible = false; }
      }
      if (leap) {
        const basis=view.basis(),s=scaleBy(weight);
        if(slim){
          const yaw=Math.atan2(-basis.forward.x,-basis.forward.z),turn=ease(Math.max(0,Math.min(1,(leap.t-.40)/.60)));
          figure.rotation.y=leap.yaw+Math.atan2(Math.sin(yaw-leap.yaw),Math.cos(yaw-leap.yaw))*turn;
          figure.rotation.x=0;figure.rotation.z=0;
          holdAt.copy(holdPoint());
          holdQ.copy(figure.getWorldQuaternion(new THREE.Quaternion())).multiply(sideQ);
        }else holdAt.set(figure.position.x,2.35*figure.scale.y,figure.position.z);
        if (leap.firework) {
          // 작은 불꽃: 물에서 불씨 하나가 올라, 물고기가 손에 떨어지는 때(도화선 = 나는 시간)에 머리 위에서 터진다
          leap.firework = false;
          // 불씨도 물고기가 비켜 오르는 쪽 물에서 올라, 얼굴 앞을 지나지 않는다(곧게 오르면 바닷가에서 얼굴 위로 지나갔다)
          const top = { x: figure.position.x, y: FIREWORK_Y, z: figure.position.z };
          const start = { x: leap.from.x + basis.right.x * leap.swing * 0.9, y: WATER_Y + 0.2, z: leap.from.z + basis.right.z * leap.swing * 0.9 };
          if (view.fx?.emit(PRESETS.firework(start, top, { fuse: leap.time }), group)) fx.fireworks++;
        }
        if (leap.t < 1) {
          leap.t = Math.min(1, leap.t + dt / leap.time);
          const k = leap.t;
          leaper.position.lerpVectors(leap.from, holdAt, k);
          leaper.position.y += slim?catchArc(k,leap.height):Math.sin(Math.PI*k)*leap.height;
          // 곧바로 옆으로 벌어졌다가(얼굴 앞을 비켜) 머리 위로 돌아온다
          const side = leap.swing * (slim?catchSide(k):Math.sin(Math.PI*Math.sqrt(k)));
          leaper.position.x += basis.right.x * side;
          leaper.position.z += basis.right.z * side;
          leaper.rotation.set(0, 0, 0);
          // 머리 쪽은 비켜난 만큼 옆으로 옮긴 자리를 본다. 손 자리를 그대로 보면 옆으로 비켜도 주둥이가 얼굴 쪽으로 되돌아온다
          leaper.lookAt(holdAt.x + basis.right.x * side, leaper.position.y + Math.cos(Math.PI * k) * 1.2, holdAt.z + basis.right.z * side);
          // 끝에서는 머리를 아래로 꽂지 않고 든 모습(옆으로 길게)으로 눕혀 가며 내려앉는다. 전에는 곧추선 채 이마와 머리를 가렸다
          if (k > LEVEL_FROM) {
            flightTurn.copy(leaper.quaternion);
            if(slim)leaper.quaternion.copy(holdQ);else leaper.lookAt(leaper.position.x + basis.right.x * leap.face, leaper.position.y, leaper.position.z + basis.right.z * leap.face);
            leaper.quaternion.slerpQuaternions(flightTurn, leaper.quaternion.clone(), ease((k - LEVEL_FROM) / (1 - LEVEL_FROM)));
          }
          // 빠를 때(뛰어오를 때와 떨어질 때) 나는 쪽으로 늘어나고, 꼭대기에서는 제 모양에 가깝다
          const stretch = calm ? 1 : 1 + 0.3 * Math.abs(Math.cos(Math.PI * k));
          const display=slim?fishScale+(leap.layout.scale-fishScale)*ease(k):fishScale;
          leaper.scale.set(display / Math.sqrt(stretch), display / Math.sqrt(stretch), display * stretch);
          if(slim&&k<1&&view.screenRight&&view.screenPoint){
            // 화면에 투영한 실제 등줄기와 얼굴 사이에 여유를 둔다. 카메라를 돌려도 현재 보이는 방향을 기준으로 한다.
            const right=view.screenRight(),head=view.screenPoint(figure.position.x,figure.position.z,1.45);
            const rim=view.screenPoint(figure.position.x+right.x*.38,figure.position.z+right.z*.38,1.45);
            const r=Math.hypot(rim.x-head.x,rim.y-head.y),nose=leaper.getWorldDirection(new THREE.Vector3());
            const end=t=>{const p=leaper.position.clone().addScaledVector(nose,t*leaper.scale.z);return view.screenPoint(p.x,p.z,p.y);};
            const shift=faceClearanceShift(head,end(.55),end(-.84),r*1.40,leap.swing);
            if(r>.001){const dx=shift*.38/r;leaper.position.x+=right.x*dx;leaper.position.z+=right.z*dx;}
          }
          if(slim&&k>=.80){rod.visible=false;lift=null;}
          leaperTail.rotation.y = calm ? 0 : Math.sin(floatT * 34) * 0.45;
          if (leap.t >= 1) {
            // 손에 떨어졌다: 몸과 물고기가 납작해졌다 돌아온다
            leap.hold=0;
            if(slim){
              figure.rotation.y=Math.atan2(-basis.forward.x,-basis.forward.z);
              holdAt.copy(holdPoint());
              holdQ.copy(figure.getWorldQuaternion(new THREE.Quaternion())).multiply(sideQ);
              leaper.position.copy(holdAt);leaper.quaternion.copy(holdQ);leaper.scale.setScalar(leap.layout.scale);
              rod.visible=false;lift=null;
            }
            body = { t: 0, amount: calm ? 0 : -s.land*(slim?.22:1) };
            fishSquash = calm ? null : { t: 0, amount: s.fishSquash };
            leap.onLand?.();
          }
        } else {
          // 들고 있는 동안 퍼덕인다. 처음엔 크게, 반 번 흔들 때마다 줄어 1.5초쯤에 거의 멎고
          // 끝의 작은 떨림만 조금 더 간다. 꼬리는 몸보다 늦게, 더 크게 따라온다
          leap.hold += dt;
          const h = leap.hold;
          flapAmp = calm ? 0 : s.flap * Math.exp(-h / 0.5) + 0.035 * Math.exp(-h / 2);
          const phase = s.flapSpeed * h;
          const flap = flapAmp * Math.sin(phase);
          leaper.position.copy(holdAt);
          if(slim){leaper.quaternion.copy(holdQ);leaper.rotateX(flap*.16);}
          else{leaper.lookAt(holdAt.x + basis.right.x * leap.face, holdAt.y + flap * 0.4, holdAt.z + basis.right.z * leap.face);leaper.rotateY(flap * 0.5);}
          leaperTail.rotation.y = 1.7 * flapAmp * Math.sin(phase - 1.0);
          let sy = 1;
          if (fishSquash) {
            fishSquash.t += dt;
            sy = 1 - fishSquash.amount * Math.exp(-fishSquash.t / 0.1) * Math.cos(Math.PI * fishSquash.t / 0.09);
            if (fishSquash.t > 0.5) fishSquash = null;
          }
          squash(leaper, slim?1+(sy-1)*.20:sy, slim?leap.layout.scale:fishScale);
        }
      }
      if (mark.visible) {
        const pulse = calm ? 1 : 1 + Math.abs(Math.sin(floatT * 9)) * 0.15;
        mark.scale.set(1.05 * pulse, 1.05 * pulse, 1);
        mark.position.set(figure.position.x, 2.6, figure.position.z);
      }
      for (const r of rings) {
        if (!r.visible) continue;
        r.userData.life -= dt / 0.8;
        if (r.userData.life <= 0) { r.visible = false; continue; }
        const k = 1 - r.userData.life;
        r.scale.setScalar(0.12 + k * r.userData.size);
        r.material.opacity = r.userData.life * r.userData.power;
      }
      for (const d of drops) {
        if (!d.visible) continue;
        const u = d.userData;
        u.life -= dt / 0.7;
        u.vy -= 9 * dt;
        d.position.x += u.vx * dt; d.position.y += u.vy * dt; d.position.z += u.vz * dt;
        if (u.life <= 0 || d.position.y < WATER_Y) { d.visible = false; continue; }
        d.material.opacity = Math.min(0.9, u.life * 1.5);
      }
      // 캐릭터 갱신 뒤 낚싯대와 물고기 위치가 바뀌므로 같은 화면에 손을 맞춘다.
      if(art){
        if(leap&&leap.t>=.80){
          const k=receiveBlend(leap.t),carry=leap.t>=1?fishGripTargets(THREE,art,leaper,leap.layout,1):fishReceiveTargets(THREE,art,holdAt,holdQ,leap.layout,k);
          carry.load=leap.layout.two?weight:weight*.25;
          applyVillagerMotion(THREE,art,{carry,mood:leap.t>=1?'happy':'focus'});
        }else if(rod.visible)poseRod(twitch?'tired':leap||mark.visible?'surprise':'focus');
      }
      updateLine();
    },
  };
}
