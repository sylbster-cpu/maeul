import test from 'node:test';
import assert from 'node:assert/strict';
import { createShelter, apply, memberMark } from '../src/shelter-state.js';
import { createShelterService, retryDelay, SHELTER_BUSY } from '../src/shelter-service.js';

const A='ownerAa123456789', B='guestBb987654321', C='thirdCc123456789';
const ID='AbCdEf0123456789GhIj';
const put=(mark,slot,cell)=>({type:'place',mark,slot,piece:{kind:'stool',cell,rot:0}});
const denied=()=>Object.assign(new Error('permission denied'),{code:'permission-denied'});

// 이전 판에 대한 첫 쓰기가 규칙에서 거절된 상황을 재현한다.
// 실제 Firestore 동시 쓰기는 별도 에뮬레이터 시험이 검사한다.
function mock(initial,{beforeWrite=()=>{},alwaysDeny=false,denyFirst=0}={}){
  let state=structuredClone(initial),calls=0,reads=0;const waits=[];
  const snap=(s)=>({exists:()=>true,data:()=>structuredClone(s)});
  const api={
    doc:(_db,_collection,id)=>id,serverTimestamp:()=>null,
    async getDocFromServer(){ reads++; return snap(state); },
    async runTransaction(_db,fn){
      calls++;
      const prior=structuredClone(state);
      let pending;
      const result=await fn({get:async()=>snap(prior),set:(_target,data)=>{pending=data;}});
      if(pending){
        const changed=beforeWrite(structuredClone(state),calls);
        if(changed) state=changed;
        if(alwaysDeny || calls<=denyFirst || state.revision!==prior.revision) throw denied();
        const {updatedAt,...next}=pending;
        state=next;
      }
      return result;
    }
  };
  return {service:uid=>createShelterService({uid,db:{},api,wait:async ms=>{waits.push(ms);},random:()=>1}),waits,get state(){return state;},get calls(){return calls;},get reads(){return reads;}};
}
const initial=()=>apply(createShelter(A),B,{type:'join',mark:'wind'});
test('판이 바뀐 권한 거절은 최신 상태로 검증하여 다른 칸에 성공',async()=>{
  const m=mock(initial(),{beforeWrite:(s,n)=>n===1?apply(s,A,put('tree','0','0_0')):null});
  const result=await m.service(B).command(ID,put('wind','0','1_0'));
  assert.equal(m.calls,2); assert.equal(m.reads,1);
  assert.deepEqual(result.cells,{'0_0':{mark:'tree',slot:'0'},'1_0':{mark:'wind',slot:'0'}});
});
test('같은 칸 충돌은 다시 쓰지 않고 규칙의 이유를 알려 준다',async()=>{
  const m=mock(initial(),{beforeWrite:(s,n)=>n===1?apply(s,A,put('tree','0','0_0')):null});
  await assert.rejects(m.service(B).command(ID,put('wind','0','0_0')),/이미 가구가 있는 칸/);
  assert.equal(m.calls,1); assert.equal(m.reads,1);
});
test('판 번호가 그대로인 거절은 두 번만 더 해 보고, 또 거절되면 권한 오류를 그대로 알린다',async()=>{
  const m=mock(initial(),{alwaysDeny:true});
  await assert.rejects(m.service(B).command(ID,put('wind','0','1_0')),e=>e.code==='permission-denied');
  assert.equal(m.calls,3); assert.equal(m.reads,3);
});
test('친구의 저장이 끝나기 직전의 거절은 판이 그대로여도 다시 해서 저장된다',async()=>{
  const m=mock(initial(),{denyFirst:2});
  const result=await m.service(B).command(ID,put('wind','0','1_0'));
  assert.equal(m.calls,3); assert.deepEqual(result.items.wind['0'],{kind:'stool',cell:'1_0',rot:0});
});
test('다른 친구가 먼저 참여하면 빈 표식을 다시 고른다',async()=>{
  const m=mock(createShelter(A),{beforeWrite:(s,n)=>n===1?apply(s,B,{type:'join',mark:'wind'}):null});
  const result=await m.service(C).join(ID);
  assert.equal(memberMark(result,B),'wind'); assert.equal(memberMark(result,C),'star');
  assert.equal(m.calls,2); assert.equal(m.reads,1);
});
test('같은 UID의 다른 탭이 먼저 참여했다면 중복 쓰지 않는다',async()=>{
  const m=mock(createShelter(A),{beforeWrite:(s,n)=>n===1?apply(s,B,{type:'join',mark:'wind'}):null});
  const result=await m.service(B).join(ID);
  assert.equal(memberMark(result,B),'wind'); assert.equal(m.calls,1); assert.equal(m.reads,1);
});
test('판이 계속 바뀌면 쉬는 시간을 늘리며 여섯 번까지 하고 안내한다',async()=>{
  let friend=null;
  const m=mock(initial(),{beforeWrite:(s)=>{friend=s.items.tree['0']; // 친구가 내가 쓸 때마다 먼저 바꾼다
    return apply(s,A,friend?{type:'rotate',mark:'tree',slot:'0',expect:friend,piece:{...friend,rot:(friend.rot+1)%4}}:put('tree','0','0_2'));}});
  await assert.rejects(m.service(B).command(ID,put('wind','0','7_7')),(error)=>error.message===SHELTER_BUSY);
  assert.equal(m.calls,6); assert.equal(m.reads,6);
  assert.deepEqual(m.waits,[80,160,240,320,400]);
});
test('쉬는 시간은 사람마다 다르고 0.5초를 넘지 않는다',()=>{
  assert.equal(retryDelay(0,()=>0),24); assert.equal(retryDelay(0,()=>1),80);
  assert.equal(retryDelay(20,()=>1),500);
});
test('다른 탭이 기존 가구를 바꾼 경우 오래된 이동을 다시 적용하지 않는다',async()=>{
  const s=apply(initial(),B,put('wind','0','0_0'));
  const old=s.items.wind['0'];
  const m=mock(s,{beforeWrite:(state,n)=>n===1?apply(state,B,{type:'rotate',mark:'wind',slot:'0',expect:old,piece:{...old,rot:1}}):null});
  await assert.rejects(m.service(B).command(ID,{type:'move',mark:'wind',slot:'0',expect:old,piece:{...old,cell:'1_0'}}),/가구가 이미 바뀌었습니다/);
  assert.equal(m.calls,1); assert.equal(m.state.items.wind['0'].rot,1);
});

test('감시는 캐시/미확정 로컬 쓰기를 무시하고 서버 확인 판만 전달',()=>{
  const s=initial(),events=[];let receive,fail,closed=false;
  const api={doc:(_db,_collection,id)=>id,
    onSnapshot(_ref,options,cb,onError){assert.equal(options.includeMetadataChanges,true);receive=cb;fail=onError;return()=>{closed=true;};}};
  const service=createShelterService({uid:A,db:{},api});
  const stop=service.watch(ID,x=>events.push(['state',x.revision]),ok=>events.push(['status',ok]));
  const snap=(fromCache,hasPendingWrites)=>({metadata:{fromCache,hasPendingWrites},exists:()=>true,data:()=>s});
  receive(snap(true,false));receive(snap(false,true));receive(snap(false,false));
  fail(new Error('끊김'));stop();
  assert.deepEqual(events,[['status',false],['state',1],['status',true],['status',false]]);
  assert.equal(closed,true);
});
