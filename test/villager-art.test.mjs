import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildVillager } from '../src/villager-art.js';
import { applyVillagerMotion } from '../src/villager-motion.js';
import { dress } from '../src/villager-wear.js';
import { HATS } from '../src/neighbors-view.js';
import { NEIGHBORS } from '../src/neighbors.js';

function fixture(){
  const art=buildVillager(THREE,{coat:0x77a9dc});
  const B=n=>art.bones[art.ids[n]];
  const pose=o=>{
    applyVillagerMotion(THREE,art,o);
    art.root.updateMatrixWorld(true);
    art.mesh.skeleton.update();
    for(const bone of art.bones)assert.ok(bone.matrixWorld.elements.every(Number.isFinite),bone.name);
  };
  const world=n=>B(n).getWorldPosition(new THREE.Vector3());
  return {art,B,pose,world};
}
test('새 주민 원본이 완전히 만들어지고 두 재질·유효한 뼈를 가진다',()=>{
  const {art}=fixture();
  try{
    assert.equal(art.mesh.isSkinnedMesh,true);
    assert.equal(art.mesh.geometry.groups.length,2);
    assert.equal(art.mesh.material[1].color.getHex(),0x77a9dc);
    assert.ok(art.stats.triangles>0&&art.stats.triangles<=12000);
    const g=art.mesh.geometry;
    for(const n of ['position','normal','color','skinIndex','skinWeight'])assert.ok(g.attributes[n].array.every(Number.isFinite),n);
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  }finally{art.dispose()}
});
test('걸음의 기존 박자를 쓰며 멈추면 팔다리가 기본 자세로 돌아온다',()=>{
  const {art,B,pose}=fixture();
  try{
    pose({moving:true,swing:1}); assert.ok(B('legL').rotation.x<0&&B('legR').rotation.x>0);
    pose({moving:true,swing:-1}); assert.ok(B('legL').rotation.x>0&&B('legR').rotation.x<0);
    pose({});assert.equal(B('legL').rotation.x,0);assert.equal(B('legR').rotation.x,0);
  }finally{art.dispose()}
});
test('앉기·숙이기는 부드러운 정도를 받으며 다시 서면 원래 높이로 돌아온다',()=>{
  const {art,B,pose}=fixture();
  try{
    pose({seat:1,ground:true,seatLift:.2,bow:.5});
    assert.ok(B('hips').position.y<.2);
    assert.ok(B('legL').rotation.x<-1);
    assert.ok(B('chest').rotation.x>0);
    pose({seat:1,ground:false,seatLift:.2});assert.ok(B('kneeR').rotation.x>1);
    pose({});assert.equal(art.root.position.y,0);assert.ok(Math.abs(B('hips').position.y-.52)<1e-6);
  }finally{art.dispose()}
});
test('손인사와 박수에서 관절이 실제로 움직이고 목표가 끝나면 자세가 복원된다',()=>{
  const {art,pose,world}=fixture();
  try{
    pose({}); const rest=world('handR');
    pose({wave:1,waveSway:0});assert.ok(world('handR').y>rest.y+.4);
    pose({clap:1,clapOpen:1});const wide=world('handR').distanceTo(world('handL'));
    pose({clap:1,clapOpen:0});assert.ok(world('handR').distanceTo(world('handL'))<wide-.1);
    pose({});assert.ok(world('handR').distanceTo(rest)<1e-6);
  }finally{art.dispose()}
});
test('낚싯대 손잡이를 향해 손이 옮겨지고 낚싯대 좌표는 바꾸지 않는다',()=>{
  const {art,pose,world}=fixture();
  try{
    const rod=new THREE.Group();rod.position.set(.3,.72,.18);rod.rotation.x=1.2;rod.visible=true;
    const before=rod.position.clone(),q=rod.quaternion.clone();
    pose({});const target=before.clone().add(new THREE.Vector3(0,.09,0).applyQuaternion(q)),rest=world('handR').distanceTo(target);
    pose({rod});assert.ok(world('handR').distanceTo(target)<rest);
    assert.deepEqual(rod.position.toArray(),before.toArray());assert.deepEqual(rod.quaternion.toArray(),q.toArray());
  }finally{art.dispose()}
});
test('낚시하지 않는 사람은 낚싯대 쥔 손을 그리지 않고, 나머지 모습은 그대로다',()=>{
  const full=buildVillager(THREE),light=buildVillager(THREE,{rodHands:false});
  try{
    const shapes=art=>{const g=art.mesh.geometry,P=g.attributes.position,J=g.attributes.skinIndex,I=g.index,names=art.bones.map(b=>b.name),out=[];
      for(let i=0;i<I.count;i+=3){const name=names[J.getX(I.getX(i))];if(name.startsWith('rodHand'))continue;out.push(name+[0,1,2].map(k=>{const v=I.getX(i+k);return [P.getX(v),P.getY(v),P.getZ(v)];}).join());}return out;};
    assert.deepEqual(shapes(light),shapes(full));
    assert.equal(light.stats.triangles,shapes(full).length);
    assert.ok(light.stats.triangles<=full.stats.triangles*.76&&light.stats.triangles<7000,`${light.stats.triangles}`);
    assert.deepEqual(light.bones.map(b=>b.name),full.bones.map(b=>b.name));
    const drawn=art=>art.mesh.geometry.groups.reduce((n,q)=>n+q.count,0)/3;assert.equal(drawn(full),light.stats.triangles,'쥐지 않은 동안에는 쥔 손을 그리지 않는다');
    full.setRodGrip('R',true);assert.equal(drawn(full),full.stats.triangles);full.resetPose();assert.equal(drawn(full),light.stats.triangles);
    light.setRodGrip('R',true);assert.equal(light.bones[light.ids.openHandR].scale.x,1,'쥔 손이 없으면 편 손이 남는다');
  }finally{full.dispose();light.dispose();}
});

test('주민 셋은 머리와 눈매가 저마다 다르고 모양이 온전하다', async () => {
  const { NEIGHBORS } = await import('../src/neighbors.js'), seen = new Set();
  for (const who of Object.keys(NEIGHBORS)) {
    const { look } = NEIGHBORS[who]; assert.ok(['braids', 'short', 'curls'].includes(look), who); seen.add(look);
    const art = buildVillager(THREE, { rodHands: false, look }), p = art.mesh.geometry.attributes.position.array, n = art.mesh.geometry.attributes.normal.array;
    assert.ok(p.every(Number.isFinite) && n.every(Number.isFinite), `${who} 의 좌표`);
    assert.ok(art.stats.triangles < 8600, `${who} ${art.stats.triangles}`);
    for (const id of ['eyeL', 'eyeR', 'mouth', 'browL']) assert.ok(art.bones[art.ids[id]], id);
    art.dispose();
  }
  assert.equal(seen.size, 3);
});
test('네 사람의 옷이 저마다 다르고, 후드의 앞 끝이 막혀 있다',()=>{
  const seen=new Set(),count={};
  for(const look of [null,'braids','short','curls']){
    const add=[],T=THREE,a=buildVillager(T,{coat:0x77a9dc,look}); count[look]=a.stats.triangles; seen.add(a.stats.triangles); a.dispose();
    dress(T,{add:(g)=>add.push(g),ell(){},tube(){},chest:'chest',onTorso:(y,q,o=0)=>[Math.sin(q)*(.243+o),y,Math.cos(q)*(.169+o)]},look);
    for(const g of add)assert.ok([...g.attributes.position.array].every(Number.isFinite),look);
    if(look===null||look==='short'){ // 첫 조각이 후드다. 고리 일곱 점의 첫 고리와 끝 고리가 한 점처럼 모인다
      const p=add[0].attributes.position,n=p.count,wide=i=>{const v=[...Array(7)].map((_,j)=>new T.Vector3().fromBufferAttribute(p,i+j));return Math.max(...v.map(q=>q.distanceTo(v[0])))};
      assert.ok(wide(0)<.012&&wide(n-7)<.012,`${look} ${wide(0)} ${wide(n-7)}`);assert.ok(wide(49)>.05);
    }
  }
  assert.equal(seen.size,4,JSON.stringify(count));
});
test('주민이 쓴 것이 마을을 내려다보는 카메라에서 눈을 가리지 않는다',()=>{
  for(const [who,n] of Object.entries(NEIGHBORS)){
    const art=buildVillager(THREE,{coat:n.coat,look:n.look});applyVillagerMotion(THREE,art,{time:1});
    const worn=new THREE.Group();for(const [bone,parts] of HATS[n.hat]()){const g=new THREE.Group();for(const m of parts){m.material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});g.add(m)}art.bones[art.ids[bone]].add(g);worn.userData[bone]=g}
    art.root.updateMatrixWorld(true);
    const down=36*Math.PI/180,dir=new THREE.Vector3(0,Math.sin(down),Math.cos(down));
    for(const x of [-.145,.145]){const eye=new THREE.Vector3(x,1.478,.37),ray=new THREE.Raycaster(eye,dir);for(const g of Object.values(worn.userData))assert.equal(ray.intersectObject(g,true).length,0,`${who} ${x}`)}
    art.dispose();
  }
});
