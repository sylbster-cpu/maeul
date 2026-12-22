// 실제 Firestore 에뮬레이터에서 보안 규칙을 검사한다. 운영 Firebase에는 접근하지 않는다.
// 실행: firebase emulators:exec --project demo-maeul-online --only firestore "node test/firestore-rules.mjs"
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, updateDoc, deleteDoc, serverTimestamp, runTransaction, getDocFromServer, onSnapshot,
  query, orderBy, limit, startAfter, getDocsFromServer } from 'firebase/firestore';

import { createShelter, readShelter, apply, memberMark } from '../src/shelter-state.js';
import { createShelterService } from '../src/shelter-service.js';
import { createPresence, readPresence, apply as act } from '../src/shelter-presence.js';
import { createPresenceService } from '../src/shelter-presence-service.js';
import { createAccountHome } from '../src/account-home.js';
import { createAccountShelter } from '../src/account-shelter.js';
import { createState, createStore } from '../src/state.js';
import { serialize } from '../src/save.js';

const PROJECT = 'demo-maeul-online';
const OWNER = 'ownerAa123456789';
const GUEST = 'guestBb987654321';
const OTHER = 'otherCc555555555';
const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { host: '127.0.0.1', port: 8080, rules },
});
let checks = 0;
const yes = async (action, name) => { await assertSucceeds(action); checks++; console.log('통과 허용:', name); };
const no = async (action, name) => { await assertFails(action); checks++; console.log('통과 차단:', name); };
try {
  const withGoogle = (uid, sign_in_provider = 'google.com') => env.authenticatedContext(uid, {
    firebase: { sign_in_provider, identities: { 'google.com': ['google-' + uid] } },
  }).firestore();
  const owner = withGoogle(OWNER);
  const guest = withGoogle(GUEST, 'anonymous');
  const other = withGoogle(OTHER);
  const unlinkedGuest = env.authenticatedContext(GUEST, {
    firebase: { sign_in_provider: 'anonymous', identities: {} },
  }).firestore();
  const anon = env.unauthenticatedContext().firestore();
  const house = (db) => doc(db, 'houses', OWNER);
  const note = (db, uid) => doc(db, 'houses', OWNER, 'notes', uid);
  const houseData = () => ({
    ownerUid: OWNER, isPublic: true, snapshot: '{"format":"house-lab","version":2}',
    updatedAt: serverTimestamp(),
  });
  const noteData = (body = '반갑습니다') => ({ authorUid: GUEST, body, createdAt: serverTimestamp() });

  await no(getDoc(house(anon)), '로그인 없는 집 조회');
  await no(setDoc(house(guest), houseData()), '친구가 내 집 덮기');
  await yes(setDoc(house(owner), houseData()), '집주인만 게시');
  await yes(getDoc(house(owner)), '집주인의 자기 집 조회');
  await yes(getDoc(house(guest)), '방문자의 공개 집 단건 조회');
  await no(getDocs(collection(guest, 'houses')), '전체 집 목록 검색');
  await no(setDoc(house(owner), { ...houseData(), snapshot: 'X'.repeat(80001) }), '집 문서 초과 길이');
  await no(setDoc(house(owner), { ...houseData(), unexpected: true }), '임의 필드 쓰기');
  await no(updateDoc(house(guest), { isPublic: false }), '방문자의 집 비공개 변경');

  await no(setDoc(note(owner, GUEST), noteData()), '집주인 아닌 사람 ID로 인사 쓰기');
  await no(setDoc(note(guest, OWNER), noteData()), '남의 ID로 인사 쓰기');
  await no(setDoc(note(guest, GUEST), noteData('X'.repeat(141))), '긴 인사');
  await no(setDoc(note(guest, GUEST), { ...noteData(), extra: true }), '인사 임의 필드');
  await yes(setDoc(note(unlinkedGuest, GUEST), noteData()), '익명 로그인으로도 기존 개인 집의 첫 인사');
  await no(setDoc(note(guest, GUEST), noteData('다시 쓰기')), '이미 쓴 인사 덮어쓰기');
  await no(getDocs(collection(guest, 'houses', OWNER, 'notes')), '친구의 다른 인사 목록 열람');
  await yes(getDoc(note(guest, GUEST)), '친구의 자기 인사 단건 조회');
  await yes(getDocs(collection(owner, 'houses', OWNER, 'notes')), '집주인 방명록 조회');
  await no(deleteDoc(note(other, GUEST)), '제3자의 인사 삭제');
  await yes(deleteDoc(note(owner, GUEST)), '집주인 인사 삭제');
  await yes(updateDoc(house(owner), { isPublic: false, updatedAt: serverTimestamp() }), '집주인 게시 중지');
  await no(getDoc(house(guest)), '비공개 집 방문');
  await no(setDoc(note(guest, GUEST), noteData()), '비공개 집 인사 작성');
  assert.equal(checks, 23);
  console.log('기존 집 보안 규칙 시험 통과:', checks);

  // 공동 쉼터: 운영 서버 대신 실제 보안 규칙 에뮬레이터에서 확인.
  const uid4 = 'fourthDd123456', uid5 = 'fifthEe1234567';
  const db4 = withGoogle(uid4), db5 = withGoogle(uid5);
  const roomId = 'AbCdEf0123456789GhIj';
  const room = db => doc(db,'shelters',roomId);
  const writeRoom = (db,s) => setDoc(room(db),{...s,updatedAt:serverTimestamp()});
  const readRoom = async db => readShelter((await getDoc(room(db))).data());
  const put = (mark,slot,cell,kind='stool',rot=0) => ({type:'place',mark,slot,piece:{kind,cell,rot}});
  let s = createShelter(OWNER);
  await no(writeRoom(guest,s),'남의 이름으로 쉼터 개설');
  await no(writeRoom(unlinkedGuest,createShelter(GUEST)),'구글을 연결하지 않은 계정은 쉼터 개설 불가');
  await yes(writeRoom(owner,s),'개설자만 자기 이름으로 생성');
  await no(getDoc(room(anon)),'미인증 쉼터 읽기');
  await no(getDocs(collection(guest,'shelters')),'쉼터 전체 목록');
  await yes(getDoc(room(guest)),'초대 주소 단건 읽기');
  let next = apply(s,GUEST,{type:'join',mark:'wind'});
  await no(writeRoom(other,next),'남의 UID로 참여');
  await no(writeRoom(unlinkedGuest,next),'구글을 연결하지 않은 계정은 새 표식 받기 불가');
  await no(writeRoom(guest,{...next,items:{...next.items,wind:{'0':{kind:'stool',cell:'0_0',rot:0}}}}),'참여 때 가구 몰래 넣기');
  await yes(writeRoom(guest,next),'기존 익명 UID에 구글을 연결한 친구 참여'); s=next;
  await no(writeRoom(guest,{...s,revision:s.revision+1,members:{...s.members,star:GUEST},items:{...s.items,star:{}},
    change:{type:'join',mark:'star',slot:'',from:'',to:''}}),'같은 UID 두 표식');
  next=apply(s,OTHER,{type:'join',mark:'star'}); await yes(writeRoom(other,next),'세 번째 참여'); s=next;
  next=apply(s,uid4,{type:'join',mark:'moon'}); await yes(writeRoom(db4,next),'네 번째 참여'); s=next;
  // 함께 걷기 자리 문서(8단계). 이때 회원은 나무=개설자, 바람=친구, 별=다른 사람, 달=네 번째이고 다섯 번째는 회원이 아니다.
  const here = (db,mark) => doc(db,'shelters',roomId,'presence',mark);
  const everyone = db => collection(db,'shelters',roomId,'presence');
  const writeHere = (db,mark,p) => setDoc(here(db,mark),{...p,updatedAt:serverTimestamp()});
  let mine = createPresence(OWNER,'ownerSESSION',{x:3.5,z:0.5});
  await no(writeHere(db5,'tree',createPresence(uid5,'fifthSESSION',{x:3.5,z:0.5})),'회원이 아닌 계정의 자리 쓰기');
  await no(writeHere(guest,'tree',createPresence(GUEST,'guestSESSION',{x:3.5,z:0.5})),'남의 표식에 자리 쓰기');
  await no(writeHere(owner,'tree',{...mine,uid:GUEST}),'남의 UID로 자리 쓰기');
  await no(writeHere(owner,'sun',mine),'없는 표식의 자리');
  await no(writeHere(owner,'tree',{...mine,to:{x:12.5,z:1}}),'쉼터 밖 목적지');
  await no(writeHere(owner,'tree',{...mine,from:{x:1,z:-0.5}}),'쉼터 밖 출발 자리');
  await no(writeHere(owner,'tree',{...mine,to:{x:1,z:1,y:3}}),'자리에 허용 밖 값');
  await no(writeHere(owner,'tree',{...mine,note:'안녕'}),'자리 문서에 허용 밖 필드');
  await no(writeHere(owner,'tree',{...mine,session:'short'}),'잘못된 화면 번호');
  await no(writeHere(owner,'tree',{...mine,seq:-1}),'음수 순번');
  await no(writeHere(owner,'tree',{...mine,wave:0.5}),'정수가 아닌 손인사 횟수');
  await no(writeHere(owner,'tree',{...mine,version:4}),'판 4 인데 있는 곳이 없는 자리');
  await no(writeHere(owner,'tree',{...mine,version:5,place:'village'}),'모르는 자리 판');
  // 짧은 말(9단계). 판 2 는 say 와 said 를 싣고, 말이 없던 판 1 문서도 받는다
  const { say: _say, said: _said, clap: _clap, sit: _sit, ...bare } = mine;
  await no(writeHere(owner,'tree',{...bare,version:2}),'판 2 인데 말 필드가 없는 자리');
  await no(writeHere(owner,'tree',{...mine,version:1}),'판 1 인데 말 필드가 있는 자리');
  await no(writeHere(owner,'tree',{...mine,say:'가'.repeat(41),said:1}),'41자 말');
  await no(writeHere(owner,'tree',{...mine,say:7,said:1}),'글자가 아닌 말');
  await no(writeHere(owner,'tree',{...mine,said:-1}),'음수 말한 횟수');
  await no(writeHere(owner,'tree',{...mine,said:0.5}),'정수가 아닌 말한 횟수');
  // 몸짓(2026-12-06). 판 3 은 clap 과 sit 을 싣고, 몸짓이 없던 판 2 문서도 받는다
  const v2 = {...bare,version:2,say:'',said:0};
  await no(writeHere(owner,'tree',{...v2,version:3}),'판 3 인데 몸짓 필드가 없는 자리');
  await no(writeHere(owner,'tree',{...mine,version:2}),'판 2 인데 몸짓 필드가 있는 자리');
  await no(writeHere(owner,'tree',{...mine,clap:-1}),'음수 박수 횟수');
  await no(writeHere(owner,'tree',{...mine,clap:0.5}),'정수가 아닌 박수 횟수');
  await no(writeHere(owner,'tree',{...mine,sit:1}),'참·거짓이 아닌 앉기');
  await no(setDoc(here(owner,'tree'),{...mine,updatedAt:new Date(0)}),'서버 시각이 아닌 자리 시각');
  await no(setDoc(here(owner,'tree'),mine),'시각 없는 자리');
  await yes(writeHere(owner,'tree',mine),'회원이 자기 표식에 자리 쓰기');
  await no(writeHere(owner,'tree',mine),'같은 화면의 같은 순번 다시 쓰기');
  let walked = act(mine,{type:'walk',from:{x:3.5,z:0.5},to:{x:7.5,z:6.5}});
  await yes(writeHere(owner,'tree',walked),'걷기 시작(출발 자리와 목적지)');
  await no(writeHere(owner,'tree',mine),'같은 화면의 지난 순번');
  const waved = act(walked,{type:'wave'});
  await yes(writeHere(owner,'tree',waved),'손인사');
  await no(writeHere(owner,'tree',{...waved,seq:waved.seq+1,wave:0}),'같은 화면에서 손인사 횟수 줄이기');
  const clapped = act(waved,{type:'clap'});
  await yes(writeHere(owner,'tree',clapped),'박수');
  await no(writeHere(owner,'tree',{...clapped,seq:clapped.seq+1,clap:0}),'같은 화면에서 박수 횟수 줄이기');
  const sat = act(clapped,{type:'sit',at:{x:7.5,z:6.5}});
  await yes(writeHere(owner,'tree',sat),'앉기');
  const stood = act(sat,{type:'stand'});
  await yes(writeHere(owner,'tree',stood),'일어서기');
  const spoke = act(stood,{type:'say',text:'가'.repeat(40)});
  await yes(writeHere(owner,'tree',spoke),'40자 말');
  await no(writeHere(owner,'tree',{...spoke,seq:spoke.seq+1,said:0}),'같은 화면에서 말한 횟수 줄이기');
  // 규칙의 size() 는 그림 글자를 두 자로 센다(에뮬레이터). 앱도 같은 방식으로 센다(shelter-presence.js 의 SAY_MAX)
  await no(writeHere(owner,'tree',{...spoke,seq:spoke.seq+1,say:'😀'.repeat(21),said:spoke.said+1}),'그림 글자 21개(42자) 말');
  const emoji = act(spoke,{type:'say',text:'😀'.repeat(20)});
  await yes(writeHere(owner,'tree',emoji),'그림 글자 20개(40자) 말');
  const hushed = act(emoji,{type:'beat'});
  await yes(writeHere(owner,'tree',hushed),'생존 신호에 지난 말 지우기');
  await yes(writeHere(owner,'tree',act(hushed,{type:'away'})),'자리 비움');
  // 말이 없던 때의 화면(판 1)이 쓰는 문서도 그대로 받는다. 같은 화면에서 판 2 로 넘어가도 된다
  const oldScreen = {...bare,version:1,session:'oldV1SESSION'};
  await yes(writeHere(owner,'tree',oldScreen),'판 1 화면의 자리 쓰기');
  await yes(writeHere(owner,'tree',{...oldScreen,seq:1}),'판 1 화면의 다음 순번');
  await no(writeHere(owner,'tree',{...oldScreen,seq:1}),'판 1 화면의 같은 순번 다시 쓰기');
  await yes(writeHere(owner,'tree',{...oldScreen,version:2,seq:2,say:'안녕',said:1}),'같은 화면이 판 2 로 넘어감');
  await no(writeHere(owner,'tree',{...oldScreen,seq:3}),'말한 횟수가 있던 화면이 판 1 로 되돌아가 횟수를 줄임');
  // 몸짓이 없던 때의 화면(판 2)이 쓰는 문서도 그대로 받는다
  const v2Screen = {...v2,session:'oldV2SESSION'};
  await yes(writeHere(owner,'tree',v2Screen),'판 2 화면의 자리 쓰기');
  await yes(writeHere(owner,'tree',{...v2Screen,seq:1,say:'안녕',said:1}),'판 2 화면의 말');
  await yes(writeHere(owner,'tree',{...v2Screen,version:3,seq:2,said:1,clap:1,sit:true}),'같은 화면이 판 3 으로 넘어감');
  await no(writeHere(owner,'tree',{...v2Screen,seq:3,said:1}),'박수 횟수가 있던 화면이 판 2 로 되돌아가 횟수를 줄임');
  await yes(writeHere(owner,'tree',createPresence(OWNER,'otherSESSION',{x:5.5,z:5.5})),'같은 계정의 새 화면은 순번을 새로 센다');
  // 마을의 자리(판 4, 2026-12-07). 마을 화면만 판 4 로 쓰고 있는 곳은 'village' 다. 바깥 지도의 좌표를 받는다
  let town = createPresence(OWNER,'townSESSION0',{x:-40.5,z:25.5},'village');
  assert.equal(town.version,4);
  await no(writeHere(guest,'tree',{...town,uid:GUEST}),'남의 표식에 마을 자리 쓰기');
  await no(writeHere(db5,'tree',{...town,uid:uid5}),'회원이 아닌 계정의 마을 자리 쓰기');
  await no(writeHere(owner,'tree',{...town,place:'shelter'}),'판 4 인데 있는 곳이 쉼터인 자리');
  await no(writeHere(owner,'tree',{...town,place:'sea'}),'모르는 곳의 자리');
  await no(writeHere(owner,'tree',{...town,place:7}),'글자가 아닌 있는 곳');
  await no(writeHere(owner,'tree',{...town,to:{x:201,z:0}}),'마을 범위 밖 목적지');
  await no(writeHere(owner,'tree',{...town,from:{x:0,z:-200.5}}),'마을 범위 밖 출발 자리');
  await no(writeHere(owner,'tree',{...town,to:{x:1,z:1,y:3}}),'마을 자리에 허용 밖 값');
  await no(writeHere(owner,'tree',{...town,note:'안녕'}),'마을 자리 문서에 허용 밖 필드');
  // 마을에서는 걷는 모습만 주고받는다. 판 4 에는 말과 몸짓이 실리지 않는다(2026-12-07 GPT 검토)
  await no(writeHere(owner,'tree',{...town,say:'안녕',said:1}),'마을 자리에 말');
  await no(writeHere(owner,'tree',{...town,said:1}),'마을 자리에 말한 횟수');
  await no(writeHere(owner,'tree',{...town,wave:1}),'마을 자리에 손인사');
  await no(writeHere(owner,'tree',{...town,clap:1}),'마을 자리에 박수');
  await no(writeHere(owner,'tree',{...town,sit:true}),'마을 자리에 앉기');
  await no(writeHere(owner,'tree',{...town,version:3}),'판 3 인데 있는 곳이 실린 자리');
  await no(writeHere(owner,'tree',{...createPresence(OWNER,'townSESSION0',{x:5.5,z:5.5}),from:{x:-40.5,z:25.5}}),'쉼터 자리(판 3)에 마을 좌표');
  await yes(writeHere(owner,'tree',town),'마을의 자리 쓰기');
  town = act(town,{type:'walk',from:{x:-40.5,z:25.5},to:{x:30.25,z:-14.5}});
  await yes(writeHere(owner,'tree',town),'마을에서 걷기');
  await no(writeHere(owner,'tree',{...town,seq:0}),'마을 자리의 순번 되돌리기');
  await yes(writeHere(owner,'tree',act(town,{type:'away'})),'마을에서 자리 비움');
  await yes(writeHere(owner,'tree',createPresence(OWNER,'otherSESSION',{x:5.5,z:5.5})),'마을에 있다가 쉼터 화면(판 3)으로 다시 쓰기');
  await yes(writeHere(guest,'wind',createPresence(GUEST,'guestSESSION',{x:4.5,z:1.5})),'구글을 연결한 기존 회원의 자리 쓰기');
  await yes(getDocs(everyone(guest)),'회원은 모든 자리를 한 번에 읽기');
  await yes(getDoc(here(db4,'tree')),'회원은 친구의 자리 읽기');
  await no(getDocs(everyone(db5)),'회원이 아닌 계정의 자리 목록 읽기');
  await no(getDoc(here(db5,'tree')),'회원이 아닌 계정의 자리 읽기');
  await no(getDoc(here(anon,'tree')),'미인증 자리 읽기');
  await no(deleteDoc(here(owner,'tree')),'자리 문서 삭제');
  await no(setDoc(doc(owner,'shelters','ZZZZZZ0123456789GhIj','presence','tree'),{...mine,updatedAt:serverTimestamp()}),'없는 쉼터의 자리');
  // 화면이 쓰는 서비스 코드 그대로 쓰고 듣는다.
  const presenceApi = { collection, doc, onSnapshot, setDoc, serverTimestamp };
  const channel = (db,uid,mark) => createPresenceService({ uid, db, api: presenceApi }).source(roomId,mark);
  const friendHere = act(createPresence(GUEST,'guestSESSION',{x:4.5,z:1.5}),{type:'walk',from:{x:4.5,z:1.5},to:{x:8.5,z:2.5}});
  await yes(channel(guest,GUEST,'wind').write(friendHere),'서비스 코드로 자리 쓰기');
  const heard = await new Promise((resolve,reject) => {
    const stop = channel(owner,OWNER,'tree').watch(list => {
      const wind = list.find(item => item.mark === 'wind');
      if (wind?.at && wind.data.seq === friendHere.seq) { stop(); resolve(list); }
    }, reject);
  });
  assert.deepEqual(readPresence(heard.find(item => item.mark === 'wind').data), { ...friendHere, version: 4, place: 'shelter' });
  assert.ok(heard.every(item => Number.isFinite(item.at)));
  checks++; console.log('통과 서비스 코드로 친구의 자리와 서버 시각을 들음');
  await no(new Promise((resolve,reject) => { const stop = channel(db5,uid5,'tree').watch(list => { stop(); resolve(list); }, reject); }),
    '회원이 아닌 계정의 자리 듣기');
  await no(writeRoom(db5,{...s,revision:s.revision+1,members:{...s.members,extra:uid5},items:{...s.items,extra:{}},
    change:{type:'join',mark:'extra',slot:'',from:'',to:''}}),'다섯 번째 표식');
  await no(writeRoom(db5,{...s,revision:s.revision+1,members:{...s.members,moon:uid5},
    change:{type:'join',mark:'moon',slot:'',from:'',to:''}}),'다섯 번째 사람이 기존 표식 탈취');
  next=apply(s,OWNER,put('tree','0','0_2'));
  await no(writeRoom(guest,next),'남의 슬롯에 배치');
  await no(writeRoom(owner,{...next,cells:{}}),'점유 누락');
  await no(writeRoom(owner,{...next,cells:{...next.cells,'1_2':{mark:'tree',slot:'0'}}}),'고아 점유');
  await no(writeRoom(owner,{...next,items:{...next.items,wind:{'0':{kind:'lamp',cell:'2_2',rot:0}}}}),'내 배치와 함께 남의 가구 덮기');
  await no(writeRoom(owner,{...next,revision:s.revision}),'낡은 판 번호');
  await no(writeRoom(owner,{...next,items:{...next.items,tree:{'0':{kind:'table',cell:'0_2',rot:0}}}}),'허용 밖 모델');
  await no(writeRoom(owner,{...next,items:{...next.items,tree:{'0':{kind:'stool',cell:'0_2',rot:4}}}}),'잘못된 회전');
  await no(writeRoom(owner,{...next,items:{...next.items,tree:{'0':{kind:'stool',cell:'3_0',rot:0}}},
    cells:{'3_0':{mark:'tree',slot:'0'}},change:{...next.change,to:'3_0'}}),'입구 칸');
  await yes(writeRoom(owner,next),'내 가구 배치'); s=next;
  // 주운 것으로 만든 가구(2026-12-06)와 밭에서 거둔 것으로 만든 것(2026-12-16). 규칙은 종류만 본다. 만든 수는 기기 안의 채집 기록과 농사 기록에만 있다
  for(const kind of ['campfire','mushroom_lamp','turnip_basket','berry_basket','sunflower_vase','mackerel_stew','crucian_stew','porgy_grill','medaka_bowl']){
    next=apply(s,OWNER,put('tree','5','9_9',kind));
    await yes(writeRoom(owner,next),'만든 가구 배치: '+kind); s=next;
    await no(writeRoom(owner,{...s,revision:s.revision+1,items:{...s.items,tree:{...s.items.tree,'5':{...s.items.tree['5'],made:1}}},
      change:{type:'rotate',mark:'tree',slot:'5',from:'9_9',to:'9_9'}}),'가구에 만든 수 끼워 넣기: '+kind);
    next=apply(s,OWNER,{type:'remove',mark:'tree',slot:'5',expect:s.items.tree['5']});
    await yes(writeRoom(owner,next),'만든 가구 치우기: '+kind); s=next;
  }
  await no(writeRoom(owner,{...s,revision:s.revision+1,items:{...s.items,tree:{...s.items.tree,'5':{kind:'bonfire',cell:'9_9',rot:0}}},
    cells:{...s.cells,'9_9':{mark:'tree',slot:'5'}},change:{type:'place',mark:'tree',slot:'5',from:'',to:'9_9'}}),'모르는 만든 가구');
  // 8×8에서 가운데 입구를 12×12 기준으로 옮겼다면 겹쳤을 기존 가구도 그대로 읽고 고친다.
  const legacyPlacement=apply(s,GUEST,put('wind','5','5_0','lamp',1));
  await env.withSecurityRulesDisabled(async context => {
    await writeRoom(context.firestore(),legacyPlacement);
  });
  const legacy=await readRoom(guest);
  assert.deepEqual(legacy,legacyPlacement);
  const legacyPiece=legacy.items.wind['5'];
  next=apply(legacy,GUEST,{type:'rotate',mark:'wind',slot:'5',expect:legacyPiece,piece:{...legacyPiece,rot:2}});
  await yes(writeRoom(guest,next),'8×8 저장본을 읽어 입구 후보 칸의 기존 가구를 제자리에서 수정'); s=next;
  const expanded=apply(s,GUEST,put('wind','4','11_11'));
  for(const invalid of ['12_11','11_12','01_11','11_01']){
    await no(writeRoom(guest,{...expanded,items:{...expanded.items,wind:{...s.items.wind,'4':{kind:'stool',cell:invalid,rot:0}}},
      cells:{...s.cells,[invalid]:{mark:'wind',slot:'4'}},change:{...expanded.change,to:invalid}}),'쉼터 범위 밖 또는 잘못된 칸 '+invalid);
  }
  await yes(writeRoom(guest,expanded),'기존 8×8 쉼터의 확장된 끝 칸에 가구 배치'); s=expanded;
  assert.equal((await readRoom(guest)).items.wind['5'].cell,'5_0');
  for(const slot of ['4','5']){
    next=apply(s,GUEST,{type:'remove',mark:'wind',slot,expect:s.items.wind[slot]});
    await yes(writeRoom(guest,next),'확장 또는 기존 칸의 내 가구 치우기'); s=next;
  }
  const overlap=apply(s,GUEST,put('wind','0','1_2'));
  await no(writeRoom(guest,{...overlap,items:{...overlap.items,wind:{'0':{kind:'stool',cell:'0_2',rot:0}}},
    cells:{...s.cells,'0_2':{mark:'wind',slot:'0'}},change:{...overlap.change,to:'0_2'}}),'겹친 칸 배치');
  for(let i=1;i<6;i++){
    next=apply(s,OWNER,put('tree',String(i),i+'_2')); await yes(writeRoom(owner,next),'내 가구 슬롯 '+i); s=next;
  }
  await no(writeRoom(owner,{...s,revision:s.revision+1,items:{...s.items,tree:{...s.items.tree,'6':{kind:'lamp',cell:'6_2',rot:0}}},
    cells:{...s.cells,'6_2':{mark:'tree',slot:'6'}},change:{type:'place',mark:'tree',slot:'6',from:'',to:'6_2'}}),'일곱 번째 가구');
  const moved=apply(s,OWNER,{type:'move',mark:'tree',slot:'0',expect:s.items.tree['0'],piece:{kind:'stool',cell:'0_3',rot:1}});
  await no(writeRoom(guest,moved),'남의 가구 이동');
  await no(writeRoom(owner,{...moved,cells:{...moved.cells,'0_2':{mark:'tree',slot:'0'}}}),'옮긴 뒤 이전 칸 점유 남기기');
  await yes(writeRoom(owner,moved),'내 가구 이동'); s=moved;
  await yes(getDoc(room(withGoogle(OWNER))),'다른 브라우저의 같은 구글 UID로 기존 자리 조회');
  next=apply(s,OWNER,{type:'rotate',mark:'tree',slot:'0',expect:s.items.tree['0'],piece:{kind:'stool',cell:'0_3',rot:2}});
  await yes(writeRoom(owner,next),'내 가구 회전'); s=next;
  next=apply(s,OWNER,{type:'remove',mark:'tree',slot:'0',expect:s.items.tree['0']});
  await no(writeRoom(guest,next),'남의 가구 삭제');
  await yes(writeRoom(owner,next),'내 가구 치우기'); s=next;
  // 실제 서비스 경로를 시험한다. SDK의 자동 재시도뿐 아니라 규칙 거절 뒤 판 번호 확인도 포함한다.
  const api = { doc, collection, setDoc, serverTimestamp, getDocFromServer, runTransaction, onSnapshot };
  const service = (db,uid) => createShelterService({db,uid,api});
  const guestService = service(guest,GUEST), otherService = service(other,OTHER);
  const outcomes=await Promise.allSettled([
    guestService.command(roomId,put('wind','0','7_7')),
    otherService.command(roomId,put('star','0','7_7')),
  ]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  assert.match(outcomes.find(x=>x.status==='rejected').reason.message,/이미 가구가 있는 칸/);
  const after=await readRoom(owner);
  assert.ok(['wind','star'].includes(after.cells['7_7'].mark));
  checks++; console.log('통과 동시 충돌: 한 사람만 배치하고 진 쪽은 칸 충돌 이유를 받는다');
  await no(deleteDoc(room(owner)),'쉼터 전체 삭제');
  const emptyMark=after.cells['7_7'].mark==='wind'?'star':'wind';
  const emptyUid=emptyMark==='wind'?GUEST:OTHER, emptyDb=emptyMark==='wind'?guest:other;
  next=apply(after,emptyUid,{type:'leave',mark:emptyMark});
  await yes(writeRoom(emptyDb,next),'빈 자기 표식 비우기');
  s=next;
  next=apply(s,uid5,{type:'join',mark:emptyMark});
  await yes(writeRoom(db5,next),'빈 자리 새 친구 참여');
  assert.deepEqual(await readRoom(owner),next);
  // 다른 칸을 동시에 고르면 둘 다 남는다. 이미 참여한 사람의 재참여는 쓰지 않는다.
  const currentWindUid=next.members.wind, currentStarUid=next.members.star;
  const currentWindService=service(currentWindUid===GUEST?guest:db5,currentWindUid);
  const currentStarService=service(currentStarUid===OTHER?other:db5,currentStarUid);
  await Promise.all([
    currentWindService.command(roomId,put('wind','1','0_4')),
    currentStarService.command(roomId,put('star','1','1_4')),
  ]);
  let now=await readRoom(owner);
  assert.deepEqual(now.cells['0_4'],{mark:'wind',slot:'1'});
  assert.deepEqual(now.cells['1_4'],{mark:'star',slot:'1'});
  checks++; console.log('통과 서로 다른 칸 동시 배치: 둘 다 성공');
  const priorRevision=now.revision;
  assert.equal((await currentWindService.join(roomId)).revision,priorRevision);
  checks++; console.log('통과 기존 참여자의 재접속은 쓰지 않는다');

  // 두 친구가 동시에 처음 들어오는 경우 실제 서비스가 서로 다른 표식을 선택한다.
  const secondId=service(owner,OWNER).newId();
  const created=await service(owner,OWNER).create(secondId);
  assert.equal(created.id,secondId);assert.equal(created.state.ownerUid,OWNER);
  checks++; console.log('통과 서비스로 쉼터 개설');
  await assert.rejects(guestService.create(secondId),/다른 사람이 만든/);
  checks++; console.log('통과 다른 UID가 같은 주소로 생성하여 덮을 수 없음');
  await Promise.all([guestService.join(secondId),otherService.join(secondId)]);
  now=await service(owner,OWNER).get(secondId);
  assert.ok(memberMark(now,GUEST) && memberMark(now,OTHER));
  assert.notEqual(memberMark(now,GUEST),memberMark(now,OTHER));
  assert.equal(Object.keys(now.members).length,3);
  assert.equal(now.revision,2);
  assert.deepEqual((await service(owner,OWNER).create(secondId)).state,now);
  checks++; console.log('통과 동시 참여와 같은 주소의 생성 재시도: 기존 회원 유지');
  // 가득 찬 문서에서도 최악 경로인 이동·회전·삭제가 허용되는지 확인한다.
  await service(db4,uid4).join(secondId);
  now=await service(owner,OWNER).get(secondId);
  const byUid = {[OWNER]:owner,[GUEST]:guest,[OTHER]:other,[uid4]:db4};
  for (const [index, mark] of Object.keys(now.members).entries()) {
    const uid=now.members[mark], writer=service(byUid[uid],uid);
    for(let i=0;i<6;i++) await writer.command(secondId,put(mark,String(i),i+'_'+(index+2)));
  }
  now=await service(owner,OWNER).get(secondId);
  assert.equal(Object.keys(now.cells).length,24);
  const ownService=service(owner,OWNER), old=now.items.tree['0'];
  now=await ownService.command(secondId,{type:'move',mark:'tree',slot:'0',expect:old,piece:{...old,cell:'10_11'}});
  now=await ownService.command(secondId,{type:'rotate',mark:'tree',slot:'0',expect:now.items.tree['0'],piece:{...now.items.tree['0'],rot:2}});
  assert.equal(now.items.tree['0'].rot,2);
  assert.equal(Object.keys(now.cells).length,24);
  now=await ownService.command(secondId,{type:'remove',mark:'tree',slot:'0',expect:now.items.tree['0']});
  assert.equal(Object.keys(now.cells).length,23);
  checks++; console.log('통과 24개 가득 찬 쉼터 이동·회전·치우기');
  // 실 에뮬레이터 감시: 읽는 친구에게 서버가 확정한 새 판이 도착한다.
  const watchedId=service(owner,OWNER).newId();
  await service(owner,OWNER).create(watchedId);
  await guestService.join(watchedId);
  let stopWatch, watchTimer;
  try {
    const observed=new Promise((resolve,reject)=>{
      watchTimer=setTimeout(()=>reject(new Error('서버 감시 시험 응답 없음')),15000);
      stopWatch=guestService.watch(watchedId,state=>{
        if(state.items.tree['0'])resolve(state);
      },(ok,error)=>{if(error)reject(error);});
    });
    // 쓰기와 감시를 함께 기다려 타임아웃도 처리한다.
    const [observedState]=await Promise.all([
      observed,service(owner,OWNER).command(watchedId,put('tree','0','2_2'))
    ]);
    assert.equal(observedState.cells['2_2'].mark,'tree');
    checks++; console.log('통과 실제 서버 감시로 친구의 확정 배치를 읽음');
  }finally{clearTimeout(watchTimer);stopWatch?.();}
  console.log('공동 쉼터 보안 규칙 시험 포함 전체 통과:',checks);

  const accountApi = { doc, collection, serverTimestamp, runTransaction, getDocFromServer, query, orderBy, limit, startAfter, getDocsFromServer };
  const accountHome = db => createAccountHome({ uid: OWNER, db, api: accountApi });
  const personal = accountHome(owner), secondBrowser = accountHome(withGoogle(OWNER));
  const active = db => doc(db, 'privateHomes', OWNER);
  const archives = db => collection(db, 'privateHomes', OWNER, 'archive');
  const linkedOwner = env.authenticatedContext(OWNER, {
    firebase: { sign_in_provider: 'anonymous', identities: {} },
  }).firestore();
  const startHouse = createStore(createState(), 'test');
  const baseHouse = serialize(startHouse.state);
  assert.ok(startHouse.dispatch({type:'setExterior',slot:'roof',value:'slate'}).ok);
  const updatedHouse = serialize(startHouse.state);
  const homeDocument = (snapshot, revision) => ({ snapshot, revision, updatedAt: serverTimestamp() });
  await no(setDoc(active(guest), homeDocument(baseHouse, 1)), '친구의 개인 계정 집 저장');
  await no(setDoc(active(owner), homeDocument(baseHouse, 2)), '처음부터 계정 집 판을 건너뜀');
  await yes(personal.save(baseHouse, 0), '계정 집 첫 저장');
  await no(getDoc(active(guest)), '친구의 개인 계정 집 읽기');
  await no(getDoc(active(linkedOwner)), '구글 미연결 UID로 개인 집 읽기');
  assert.equal((await secondBrowser.read()).snapshot, baseHouse);
  await yes(secondBrowser.save(updatedHouse, 1), '같은 계정의 다른 세션에서 저장');
  await assert.rejects(personal.save(baseHouse, 1), {code:'house-conflict'});
  assert.equal((await personal.read()).snapshot, updatedHouse);
  assert.equal((await personal.list()).copies[0].snapshot, baseHouse);
  checks++; console.log('통과 계정 판 충돌과 덮기 전 원본 보관');
  const concurrentHome = await Promise.allSettled([personal.save(baseHouse, 2), secondBrowser.save(updatedHouse, 2)]);
  assert.equal(concurrentHome.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(concurrentHome.find(item => item.status === 'rejected').reason.code, 'house-conflict');
  assert.equal((await personal.read()).revision, 3);
  checks++; console.log('통과 두 브라우저가 같은 판을 동시에 갱신하면 한쪽만 저장');
  await yes(personal.keepDeviceHouse(updatedHouse), '브라우저 집의 원본을 복구용으로 보관');
  assert.ok((await personal.list()).copies.some(copy => copy.source === 'device' && copy.snapshot === updatedHouse));
  await no(getDocs(archives(guest)), '친구의 보관함 열람');
  await no(deleteDoc(doc(archives(owner),'r1')), '보관본 삭제');

  const accountShelter = db => createAccountShelter({ uid: OWNER, db, api: accountApi });
  const recent = createAccountShelter({ uid: OWNER, db: owner, api: accountApi });
  await yes(recent.remember(secondId), '참여한 쉼터를 계정에 기억');
  assert.equal(await accountShelter(withGoogle(OWNER)).recent(), secondId);
  await no(accountShelter(guest).recent(), '다른 계정의 최근 쉼터 주소 읽기');
  const guestRecent = createAccountShelter({ uid: uid5, db: db5, api: accountApi });
  await no(guestRecent.remember(secondId), '참여하지 않은 쉼터를 최근 주소로 주장');
  await no(guestRecent.remember('00000000000000000000'), '없는 쉼터를 최근 주소로 주장');
  console.log('계정 저장 보안 규칙 시험 포함 전체 통과:',checks);

} finally {
  await env.cleanup();
}
