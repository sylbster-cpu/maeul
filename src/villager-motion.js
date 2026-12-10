// 새 주민의 그림만 움직인다. 위치, 길 찾기, 저장, 몸짓 시간은 character.js가 관리한다.
// THREE를 주입하므로 브라우저와 node 시험이 같은 코드로 동작한다.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

// 두 관절의 실제 길이를 지키며 손을 목표 쪽으로 보낸다.
// 목표는 모델 원점 기준이다. 어깨가 따라 움직여도 팔꿈치가 뚫고 나오지 않도록 한다.
function reachArm(T,art,side,target,weight){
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
  const bend=new T.Vector3(s*.8,-.45,.6);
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
function holdGrip(T,art,side,target,weight){
 if(!target||weight<=0)return;
 const B=n=>art.bones[art.ids[n]],h=B('hand'+side),g=B('grip'+side);
 const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
 reachArm(T,art,side,target.clone().sub(g.position.clone().applyQuaternion(q)),weight);
 const parent=h.parent.getWorldQuaternion(new T.Quaternion()),desired=art.root.getWorldQuaternion(new T.Quaternion()).multiply(q);
 h.quaternion.slerp(parent.invert().multiply(desired),weight);
}
// 기존 움직임에만 반응한다. 별도의 보행 시계나 저장 상태를 만들지 않는다.
export function applyVillagerMotion(T,art,{moving=false,swing=0,seat=0,ground=false,seatLift=0,bow=0,breath=0,wave=0,waveSway=0,clap=0,clapOpen=1,rod=null,carry=null}={}){
  const B=n=>art.bones[art.ids[n]];
  const k=clamp(seat),w=moving?clamp(swing,-1,1)*(1-k):0;
  art.resetPose();
  // 기존 캐릭터가 앉는 면보다 내려가는 양은 새 모델의 골반에서 보정한다.
  art.root.position.y=seatLift;
  B('hips').position.y-=.36*k;
  B('chest').position.y+=.006*clamp(breath,-1,1)*(1-k);
  B('chest').rotation.x=.48*clamp(bow);
  B('head').rotation.x=.12*clamp(bow);
  B('chest').rotation.y=w*.055;
  B('head').rotation.y=-w*.035;
  for(const [s,n] of [[-1,'L'],[1,'R']]){
    const q=s*w;
    B('leg'+n).rotation.x=(q*.42+(ground?-1.55:-1.45)*k)||0;
    B('knee'+n).rotation.x=Math.max(0,-q)*.31+(ground?.08:1.35)*k;
    B('foot'+n).rotation.x=-q*.11+(ground?1.47:.10)*k;
    B('arm'+n).rotation.x=-q*.35-.26*k;
    B('elbow'+n).rotation.x=-.08-Math.max(0,q)*.13-.25*k;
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
    const t=clamp(carry.weight??1);
    B('head').rotation.x+=.08*t;
    holdGrip(T,art,'L',carry.left,t);holdGrip(T,art,'R',carry.right,t);
  }else if(rod?.visible){
    // Claude의 휴대폰 자세 보정: 몸과 시선은 물을 따라가고 반대팔도 움직인다.
    const down=clamp((rod.rotation.x-.1)/.9);
    B('chest').rotation.x+=.10*down-.05*(1-down);
    B('head').rotation.x+=.12*down-.20*(1-down);
    B('armL').rotation.x-=.40;B('elbowL').rotation.x-=.55;
    const target=rod.position.clone().add(new T.Vector3(0,.12,0).applyQuaternion(rod.quaternion));
    target.y-=art.root.position.y;
    reachArm(T,art,'R',target,1);
  }
}
