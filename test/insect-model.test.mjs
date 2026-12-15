import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { INSECTS } from '../src/village-life-rules.js';
import { INSECT_ART_IDS,INSECT_PLATE_URL,drawInsectWing } from '../src/insect-art.js';
import { INSECT_MODEL_IDS,buildInsectBody,createInsectModelFactory } from '../src/insect-model.js';

// 단위 환경의 캔버스 대신 그리는 명령을 받는 객체를 쓴다(실제 그림은 브라우저 시험에서 확인한다).
const fakeContext=new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});
const fakeCanvas=()=>({width:0,height:0,getContext:()=>fakeContext});
test('여덟 종의 도감·3D 모형은 같은 종 목록에 대응하고 로컬 그림판이 있다',()=>{
 const ids=INSECTS.map(s=>s.id);assert.deepEqual(INSECT_ART_IDS,ids);assert.deepEqual(INSECT_MODEL_IDS,ids);
 const webp=fs.readFileSync(new URL(INSECT_PLATE_URL));assert.equal(webp.toString('ascii',0,4),'RIFF');assert.equal(webp.toString('ascii',8,12),'WEBP');assert.ok(webp.length<250_000);
});
test('각 곤충의 몸통은 서로 다른 유한한 정점 색상 버퍼이며 모바일 그림 예산 안이다',()=>{
 const signatures=new Set();for(const id of INSECT_MODEL_IDS){const geo=buildInsectBody(id),p=geo.getAttribute('position'),n=geo.getAttribute('normal'),c=geo.getAttribute('color');
  assert.equal(p.count,n.count,id);assert.equal(p.count,c.count,id);assert.ok(p.count/3<1500,id);
  for(const a of [p,n,c])assert.ok(a.array.every(Number.isFinite),id);
  assert.ok(geo.boundingSphere.radius<.6,id);signatures.add(Buffer.from(p.array.buffer).toString('base64'));geo.dispose();
 }assert.equal(signatures.size,7); // 흰나비와 호랑나비는 몸 골격이 같고 실제 날개 무늬가 다르다.
 assert.equal(buildInsectBody('unknown'),null);
});
test('곤충 모형 리소스 재사용, 나비·잠자리 날개 및 딱정벌레 방생, 움직임 줄이기',()=>{
 const make=createInsectModelFactory(fakeCanvas),wings=m=>m.root.children.filter(x=>x.isGroup);
 for(const sp of INSECTS){const a=make(sp.id),b=make(sp.id);assert.notEqual(a.root,b.root);assert.equal(a.root.children[0].geometry,b.root.children[0].geometry);
  assert.equal(a.root.children[0].material,b.root.children[0].material);assert.ok(wings(a).length<=2);
  a.animate(0,true,false);assert.equal(wings(a).filter(w=>w.visible).length,sp.kind==='fly'?2:0);
  a.animate(1,true,true);assert.equal(wings(a).filter(w=>w.visible).length,sp.kind==='hop'?0:2);
  const calm=wings(a).map(w=>w.rotation.z);a.animate(7,true,true);assert.deepEqual(wings(a).map(w=>w.rotation.z),calm);
  a.animate(.1,false,true);const live=wings(a).map(w=>w.rotation.z);a.animate(.23,false,true);if(wings(a).length)assert.notDeepEqual(wings(a).map(w=>w.rotation.z),live);
  a.animate(1,false,false);assert.equal(wings(a).filter(w=>w.visible).length,sp.kind==='fly'?2:0);
 }
 const a=make('cabbage'),b=make('swallow');assert.notEqual(wings(a)[0].children[0].material,wings(b)[0].children[0].material);
 assert.equal(make('unknown'),null);
});
test('날개 질감 생성은 알려진 종·방생용 날개에서만 가능하다',()=>{
 for(const id of ['cabbage','swallow','dragonfly','flight'])assert.equal(drawInsectWing(fakeCanvas(),id),true);
 assert.equal(drawInsectWing(fakeCanvas(),'unknown'),false);assert.equal(drawInsectWing(null,'cabbage'),false);
});
