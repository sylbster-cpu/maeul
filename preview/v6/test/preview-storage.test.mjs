import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../preview-storage.js',import.meta.url),'utf8');
const legacy='maeul-preview:20261210:local:',prefix='maeul-preview:v6:local:',marker='maeul-preview:v6:meta:migration';
function box(entries={}){
 const map=new Map(Object.entries(entries));let failKey=null;
 return {get length(){return map.size},key(i){return [...map.keys()][i]??null},getItem(k){return map.get(String(k))??null},setItem(k,v){if(k===failKey)throw Error('공간 부족');map.set(String(k),String(v))},removeItem(k){map.delete(String(k))},clear(){map.clear()},fail(k){failKey=k}};
}
async function open(local,session,locks){
 const window={localStorage:local,sessionStorage:session,navigator:{locks}};
 vm.runInNewContext(code,{window,console:{error(){}}});await window.__maeulPreviewInit;return window;
}
test('운영 기록을 그대로 두고 체험판 기록만 새 탭에 남긴다',async()=>{
 const local=box({'house-lab-web:save':'production'}),session=box({[legacy+'house-lab-web:save']:'preview-home',[legacy+'maeul:fishing']:'preview-fish'});
 const w=await open(local,session);assert.ok(w.__maeulPreviewReady);
 assert.equal(w.localStorage.getItem('house-lab-web:save'),'preview-home');
 assert.equal(w.localStorage.getItem('maeul:fishing'),'preview-fish');
 w.localStorage.setItem('house-lab-web:save','updated');w.sessionStorage.setItem('temp','here');
 const again=await open(local,box({[legacy+'house-lab-web:save']:'stale'}));
 assert.equal(again.localStorage.getItem('house-lab-web:save'),'updated');assert.equal(again.sessionStorage.getItem('temp'),null);
 assert.equal(local.getItem('house-lab-web:save'),'production');assert.equal(session.getItem(legacy+'house-lab-web:save'),'preview-home');
 assert.equal(again.localStorage.length,2);again.localStorage.clear();assert.equal(again.localStorage.length,0);
 assert.equal(local.getItem('house-lab-web:save'),'production');assert.equal(local.getItem(marker),'ready');
 const after=await open(local,session);assert.equal(after.localStorage.getItem('house-lab-web:save'),null);
});
test('중간 쓰기 실패 뒤 원문을 보존하고 복구 기록에서 다시 옮긴다',async()=>{
 const local=box({'maeul:music':'production'}),session=box({[legacy+'home']:'a',[legacy+'music']:'b'});
 local.fail(prefix+'music');const w=await open(local,session);assert.equal(w.__maeulPreviewReady,false);
 assert.equal(session.getItem(legacy+'music'),'b');assert.ok(local.getItem(marker).includes('entries'));
 local.fail(null);const again=await open(local,box());assert.ok(again.__maeulPreviewReady);
 assert.equal(again.localStorage.getItem('home'),'a');assert.equal(again.localStorage.getItem('music'),'b');
 assert.equal(local.getItem('maeul:music'),'production');assert.equal(local.getItem(marker),'ready');
});
test('이미 다른 체험 기록이 있으면 옛 탭 기록을 섞지 않는다',async()=>{
 const local=box({[prefix+'home']:'new'}),session=box({[legacy+'home']:'old',[legacy+'fish']:'old-fish'});
 const w=await open(local,session);assert.ok(w.__maeulPreviewReady);
 assert.equal(w.localStorage.getItem('home'),'new');assert.equal(w.localStorage.getItem('fish'),null);
});
test('기록 옮김 충돌은 중단하고 원문을 덮지 않는다',async()=>{
 const local=box({[marker]:JSON.stringify({version:1,entries:[['home','old']]}),[prefix+'home']:'new'});
 const w=await open(local,box());assert.equal(w.__maeulPreviewReady,false);
 assert.equal(local.getItem(prefix+'home'),'new');
});
test('저장 이벤트와 잠금 이름을 운영판에서 분리한다',async()=>{
 const local=box(),session=box(),locks={request(name,fn){assert.equal(name,'maeul-preview:v6:lock:initialize');return Promise.resolve(fn())}};
 const w=await open(local,session,locks);assert.ok(w.__maeulPreviewReady);
 assert.equal(w.__maeulPreviewStorageKey({storageArea:local,key:prefix+'home'}),'home');
 assert.equal(w.__maeulPreviewStorageKey({storageArea:local,key:'house-lab-web:save'}),undefined);
 assert.equal(w.__maeulPreviewStorageKey({storageArea:session,key:prefix+'home'}),undefined);
 assert.equal(w.__maeulPreviewStorageKey({storageArea:local,key:null}),null);
 assert.equal(w.__maeulPreviewLockName('maeul:gathering'),'maeul-preview:v6:lock:maeul:gathering');
});
