import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {FISH_ORDER} from '../src/fishing.js';
import {FISH_ART,fishSections,buildFishGeometry} from '../src/fish-art.js';
test('기존 낚시 일곱 종 모두에 다른 외형 자료가 있고 길이가 유효하다',()=>{
 assert.deepEqual(Object.keys(FISH_ART),FISH_ORDER);
 assert.equal(new Set(Object.values(FISH_ART).map(p=>JSON.stringify(p))).size,7);
 for(const id of FISH_ORDER){const s=fishSections(id);assert.ok(s.every((a,i)=>a.rx>0&&a.ry>0&&(!i||a.z>s[i-1].z)));assert.ok(s.at(-1).z-s[0].z<1.01);}
});
test('일곱 종의 3D 몸과 꼬리는 유효하고 작은 메시에 머문다',()=>{
 for(const id of FISH_ORDER){const art=buildFishGeometry(THREE,id);let triangles=0;
  try{for(const g of [art.body,art.tail]){const pos=g.attributes.position,colors=g.attributes.color;assert.ok(pos.array.every(Number.isFinite),id);assert.equal(colors.count,pos.count);assert.ok(colors.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1));assert.ok(g.index.array.every(i=>i<pos.count));assert.ok(g.attributes.normal.array.every(Number.isFinite));triangles+=g.index.count/3;}assert.ok(triangles<3000,id+' '+triangles);assert.equal(art.tailZ,-.48);}finally{art.body.dispose();art.tail.dispose();}
 }
});
test('송사리·붕어·감성돔·고등어·메기의 특징이 모델 자료에 반영된다',()=>{
 assert.ok(FISH_ART.crucian.depth>FISH_ART.medaka.depth*1.6);
 assert.ok(FISH_ART.porgy.dorsal>FISH_ART.crucian.dorsal);
 assert.ok(FISH_ART.mackerel.fork>FISH_ART.goby.fork);
 assert.equal(FISH_ART.mackerel.style,'mackerel');assert.equal(FISH_ART.catfish.barbels,2);
});
