// 새 주민의 그림만 움직인다. 위치, 길 찾기, 저장, 몸짓 시간은 character.js가 관리한다.
// THREE를 주입하므로 브라우저와 node 시험이 같은 코드로 동작한다.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

// 가속·감속 중에는 같은 보행 주기의 진폭만 서서히 바꾼다.
// 화면상의 모션만 제어한다. 실제 이동 거리와 충돌 판정은 그대로다.
export function gaitPose(phase,blend,side,calm=false){
  // 앞(+z)으로 지나가는 발만 접고, 땅을 딛는 동안에는 발바닥 기울기를 상쇄한다.
  const k=clamp(blend)*(calm?.55:1),q=Math.sin(phase)*side,lift=Math.max(0,-Math.cos(phase)*side);
  const leg=(q*.52-.38*lift)*k,knee=(.055+.84*lift)*k;
  return {leg,knee,foot:-leg-knee+(-.045*lift+.16*q**3)*k,
    arm:-Math.sin(phase-.16)*side*.39*k,elbow:(-.08-Math.max(0,q)*.17)*k,
    bob:calm?0:-.025*q*q*k*k};
}
// 한 주민의 눈 깜빡임은 다른 주민과 어긋난다. 움직임 줄이기에서는 깜빡임 없이 표정만 바꾼다.
export function expressionPose(mood='idle',time=0,calm=false,strength=1){
  const styles={idle:[1,0,0,1,1],walk:[1,0,0,1,.9],happy:[.72,.018,-.05,1.16,1.35],
    focus:[.82,-.008,.16,.82,.32],surprise:[1.27,.025,-.09,.68,1.45],
    tired:[.66,-.009,-.09,.82,-.45],music:[.88,.009,-.025,1.08,1.16]};
  const [eye,raise,tilt,width,smile]=styles[mood]||styles.idle,k=clamp(strength);
  const t=((time%5.3)+5.3)%5.3;
  const blink=calm?1:1-.92*Math.max(0,1-Math.abs(t-4.62)/.105);
  return {eye:Math.max(.08,(1+(eye-1)*k)*blink),raise:raise*k,tilt:tilt*k,
    width:1+(width-1)*k,smile:1+(smile-1)*k};
}
function facePose(art,mood,time,calm,strength){
  if(art.ids.eyeL===undefined)return;
  const B=n=>art.bones[art.ids[n]],p=expressionPose(mood,time,calm,strength);
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    B('eye'+n).scale.y=p.eye;
    B('brow'+n).position.y+=p.raise;B('brow'+n).rotation.z=s*p.tilt;
  }
  B('mouth').scale.x=p.width;
  // 찡그린 입은 곡선을 뒤집되 z축과 머리 위치는 바꾸지 않는다.
  B('mouth').scale.y=Math.max(.04,Math.abs(p.smile));
  if(p.smile<0)B('mouth').rotation.z=Math.PI;
}

// 두 관절의 실제 길이를 지키며 손을 목표 쪽으로 보낸다.
// 목표는 모델 원점 기준이다. 어깨가 따라 움직여도 팔꿈치가 뚫고 나오지 않도록 한다.
function reachArm(T,art,side,target,weight,elbowHint=null){
  if(weight<=0)return;
  const bone=n=>art.bones[art.ids[n]];
  const a=bone('arm'+side),e=bone('elbow'+side),h=bone('hand'+side);
  const s=side==='L'?-1:1;
  const end=a.parent.worldToLocal(art.root.localToWorld(target.clone()));
  const delta=end.sub(a.position),l1=e.position.length(),l2=h.position.length();
  if(delta.lengthSq()<1e-10)return;
  const d=clamp(delta.length(),Math.abs(l1-l2)+.002,l1+l2-.002);
  const axis=delta.normalize();
  const along=(l1*l1+d*d-l2*l2)/(2*d);
  const bend=new T.Vector3(...(elbowHint??[s*.8,-.45,.6]));
  bend.addScaledVector(axis,-bend.dot(axis));
  if(bend.lengthSq()<1e-8) {
    bend.set(0,0,1).addScaledVector(axis,-axis.z);
    if(bend.lengthSq()<1e-8)bend.set(1,0,0).addScaledVector(axis,-axis.x);
  }
  bend.normalize();
  const elbow=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)));
  const aq=new T.Quaternion().setFromUnitVectors(e.position.clone().normalize(),elbow.clone().normalize());
  const inArm=axis.clone().multiplyScalar(d).sub(elbow).applyQuaternion(aq.clone().invert());
  const eq=new T.Quaternion().setFromUnitVectors(h.position.clone().normalize(),inArm.normalize());
  a.quaternion.slerp(aq,weight);
  e.quaternion.slerp(eq,weight);
}

// 손목이 아닌 실제 손바닥 받침점이 물고기/악기의 표면에 닿도록 맞춘다.
function holdGrip(T,art,side,target,weight,orientation=null,elbowHint=null){
 if(!target||weight<=0)return;
 const B=n=>art.bones[art.ids[n]],h=B('hand'+side),g=B('grip'+side);
 const q=orientation??new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
 reachArm(T,art,side,target.clone().sub(g.position.clone().applyQuaternion(q)),weight,elbowHint);
 const parent=h.parent.getWorldQuaternion(new T.Quaternion()),desired=art.root.getWorldQuaternion(new T.Quaternion()).multiply(q);
 h.quaternion.slerp(parent.invert().multiply(desired),weight);
}
// 두 손은 손잡이 축 위 서로 다른 지점을 잡고, 손목은 각 어깨 쪽으로 회전한다.
export const ROD_GRIPS=Object.freeze({R:.09,L:.245});
function gripRod(T,art,rod,side,strength){
  if(strength<=0)return;
  const s=side==='L'?-1:1,full=strength>=.985,k=full?1:strength;
  const target=rod.position.clone().add(new T.Vector3(0,ROD_GRIPS[side],0).applyQuaternion(rod.quaternion)).sub(art.root.position);
  const orientation=rod.quaternion.clone()
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-s*1.05))
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2));
  holdGrip(T,art,side,target,k,orientation,[s*.85,-.75,.12]);
  if(full)art.setRodGrip?.(side,true);
}
// 기존 움직임에만 반응한다. 별도의 보행 시계나 저장 상태를 만들지 않는다.
export function applyVillagerMotion(T,art,{moving=false,swing=0,phase=null,walkBlend=moving?1:0,seat=0,ground=false,seatLift=0,bow=0,breath=0,wave=0,waveSway=0,clap=0,clapOpen=1,rod=null,carry=null,mood=null,moodStrength=1,time=art.motionTime??0,calm=art.motionCalm??false,notePulse=0,rodBrace=0,rodEffort=0,pickTime=Infinity}={}){
  const B=n=>art.bones[art.ids[n]];
  const k=clamp(seat),blend=clamp(walkBlend)*(1-k),angle=phase??Math.asin(clamp(swing,-1,1));
  const w=Math.sin(angle)*blend*(calm?.55:1);
  art.motionTime=time;art.motionCalm=calm;
  art.resetPose();
  const picking=pickTime<.85&&!rod?.visible&&!carry&&!wave&&!clap&&!seat;
  const expression=picking?(pickTime<.24?'focus':'happy'):mood??(wave>.1||clap>.1?'happy':rod?.visible?'focus':moving?'walk':'idle');
  facePose(art,expression,time,calm,picking&&!calm?clamp((.85-pickTime)/.22):moodStrength);
  // 기존 캐릭터가 앉는 면보다 내려가는 양은 새 모델의 골반에서 보정한다.
  art.root.position.y=seatLift;
  B('hips').position.y-=.36*k;
  B('chest').position.y+=.006*clamp(breath,-1,1)*(1-k);
  B('chest').rotation.x=.48*clamp(bow);
  B('head').rotation.x=.12*clamp(bow);
  B('hips').rotation.z=calm?0:w*.033;
  B('chest').rotation.y=w*.075;
  B('chest').rotation.z=calm?0:-w*.025;
  B('head').rotation.y=-w*.045;
  B('head').rotation.x+=calm?0:.025*clamp(notePulse);
  if(!calm&&!rod?.visible&&!carry&&!wave&&!clap){
    B('head').rotation.z=-.035*w;
    B('head').rotation.x+=.023*blend*Math.sin(2*angle-.4);
  }
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    const g=gaitPose(angle,blend,s,calm);
    B('leg'+n).rotation.x=(g.leg+(ground?-1.55:-1.45)*k)||0; // 멈췄을 때 -0 이 남지 않게 한다
    B('knee'+n).rotation.x=g.knee+(ground?.08:1.35)*k;
    B('foot'+n).rotation.x=g.foot+(ground?1.47:.10)*k;
    B('arm'+n).rotation.x=g.arm-.26*k;
    B('elbow'+n).rotation.x=g.elbow-.08*(1-blend)-.25*k;
  }
  // 숲의 물건이 0.32초에 도착한다. 숙일 때 내민 손을 가슴으로 가져오고, 표정은 조금 더 남긴다.
  if(picking&&!calm){
    const reach=clamp(pickTime/.12)*clamp((.61-pickTime)/.22);
    const receive=clamp((pickTime-.14)/.18);
    if(reach>0){
      reachArm(T,art,'R',new T.Vector3(.22-.09*receive,.57+.36*receive,.31),reach);
      B('head').rotation.x+=.13*reach;
    }
  }
  // 작은 화면에서도 머리 옆에 손이 드러나게 하되 팔 길이보다 늘리지 않는다.
  if(wave>0){
    const t=clamp(wave),s=clamp(waveSway,-1,1);
    reachArm(T,art,'R',new T.Vector3(.56+.065*s,1.36+.035*t,.075),t);
    B('head').rotation.z=-.045*t;
  }
  if(clap>0){
    const t=clamp(clap),gap=.065+.17*clamp(clapOpen);
    for(const [s,n] of [[-1,'L'],[1,'R']]){
      reachArm(T,art,n,new T.Vector3(s*gap,.96,.27),t);
    }
  }
  if(carry){
    const t=clamp(carry.weight??1),load=clamp(carry.load??0)*t;
    B('head').rotation.x+=.055*t+.045*load;
    if(!calm&&carry.hold>0){
      // 물고기를 먼저 보고 나서 정면을 본다. 손과 물고기의 기준점은 그대로 둔다.
      const nod=Math.sin(Math.PI*clamp(carry.hold/.64));
      B('head').rotation.x+=.14*nod;
      B('head').rotation.z-=.06*nod;
    }
    B('chest').rotation.x+=.045*load;
    holdGrip(T,art,'L',carry.left,t);holdGrip(T,art,'R',carry.right,t);
  }else if(rod?.visible){
    // 낚싯대가 움직여도 양손의 실제 손바닥 받침점이 손잡이를 따라간다.
    const down=clamp((rod.rotation.x-.1)/.9),effort=clamp(rodEffort),brace=clamp(rodBrace);
    B('chest').rotation.x+=.10*down-.05*(1-down)-.105*effort;
    B('head').rotation.x+=.12*down-.20*(1-down)+.055*effort;
    if(!calm){
      B('head').rotation.z=-.07*effort;
      B('head').rotation.y+=.12*(1-brace);
    }
    B('hips').position.y-=.014*effort;
    for(const n of ['L','R']){
      B('leg'+n).rotation.x-=.12*effort;
      B('knee'+n).rotation.x+=.24*effort;
      B('foot'+n).rotation.x-=.12*effort;
    }
    // 대기 중 보조 손은 몸 옆에 두고 힘을 쓸 때만 손잡이까지 가져온다.
    // 왼손은 힘이 실릴 때 먼저 팔꿈치를 접고 손잡이를 받친다. 완전히 잡은 뒤에는 손잡이 축을 따른다.
    const prepare=calm?0:effort*(1-brace);
    B('armL').rotation.x-=.06+.28*prepare;B('elbowL').rotation.x-=.12+.42*prepare;
    gripRod(T,art,rod,'R',1);
    gripRod(T,art,rod,'L',brace);
  }
}
