// 쉼터에 함께 있는 사람들의 자리(8단계: 함께 걷기와 손인사). three.js 를 불러오지 않는다.
// 가구(shelter-state.js)와 달리 저장되는 기록이 아니다. 한 사람이 `shelters/{id}/presence/{표식}` 문서 하나에
// "어디서 어디로 걷는가, 손인사를 몇 번 했는가"만 적고, 다른 사람은 그것을 읽어 자기 화면에서 길을 다시 찾아 걷게 한다.
// 화면마다 위치를 보내지 않는다(Firebase 무료 할당량, GPT 2026-11-28 설계 의견). 걷기 시작, 멈춘 자리 보정, 손인사,
// 자리 비움·돌아옴, 20초 생존 신호만 보낸다.
//
// 짧은 말(9단계 말풍선)도 이 문서에 싣는다: 마지막에 한 말(say)과 말한 횟수(said). 대화 기록을 따로 쌓지 않는다.
// 말은 서버에 적힌 뒤 10초쯤 지나면 지운다(quiet). 생존 신호와 자리 비움 때도 지운다. 화면이 갑자기 꺼지면 지우는 글이
// 가지 못해 마지막 말이 문서에 남는다(그 표식으로 다시 들어오면 덮어쓴다. 남은 말은 누구의 화면에도 다시 뜨지 않는다).
// 말이 실린 문서가 판 2 이고, 말이 없던 판 1 문서도 그대로 읽는다.
//
// 몸짓(2026-12-06): 박수는 손인사처럼 횟수(clap)만 적고, 앉기는 지금 앉아 있는가(sit)를 적는다. 이것이 실린 문서가 판 3 이다.
// 앉은 채로 걷기 시작하면 일어난 것이다. 판 1·2 문서는 박수 0번, 서 있는 것으로 읽는다.
//
// 마을(2026-12-07 사용자 결정 "모든 곳에서"): 같은 쉼터의 회원이 마을 바깥(마당, 숲, 연못, 바닷가, 숲길)에 있을 때도 서로 보인다.
// 자리 문서는 그대로 쉼터의 표식마다 하나이고, 어디에 있는지(place)를 더한다. 이것이 실린 문서가 판 4 이다.
// 마을에서 쓰는 문서만 판 4 로 적고(place: 'village'), 쉼터에서 쓰는 문서는 판 3 그대로 적는다. 새로 고치지 않은 옛 쉼터 화면이
// 쉼터의 친구를 계속 읽을 수 있고, 마을에 있는 친구(판 4)는 읽지 못해 쉼터에 그리지 않는다.
// 화면은 자기와 같은 곳의 친구만 그린다. 마을의 자리는 바깥 지도의 좌표다. 마을에서는 걷는 모습만 주고받는다(말과 몸짓은 쉼터에서만).
//
// 내 자리는 validate → apply 로만 바꾼다. 반대 명령(inverseOf)은 두지 않는다. 순번이 늘기만 하는 일시 신호라
// 되돌릴 기록이 없고, 걸음을 되돌리는 명령을 친구에게 보내는 것은 뜻이 없다.
import { SHELTER_SIZE, MARKS } from './shelter-state.js';
import { COMMON_BOUNDS } from './commons.js';
import { TRAIL_WEST } from './forest.js';

export const PRESENCE_VERSION = 4; // 2: 짧은 말(say, said). 3: 몸짓(clap, sit). 4: 있는 곳(place). 앞선 판의 문서는 없는 것을 빈 값으로 읽는다
const SHELTER_DOC_VERSION = 3; // 쉼터에서 쓰는 문서의 판(위 설명)
export const PLACES = Object.freeze(['shelter', 'village']);
// 곳마다 자리가 놓일 수 있는 범위. 마을은 걸을 수 있는 바깥 전체(서쪽 숲길 끝에서 동쪽 끝, 북쪽 숲에서 남쪽 바닷가)를 덮는다.
// 서버 규칙은 이보다 넉넉한 상자(-200~200)만 본다(firestore.rules)
export const PLACE_BOUNDS = Object.freeze({
  shelter: Object.freeze({ x0: 0, z0: 0, x1: SHELTER_SIZE, z1: SHELTER_SIZE }),
  // 마을: 서쪽 숲길 끝부터 광장과 초원까지(commons.js, 10단계에 넓힘). 규칙은 -200~200 상자만 보므로 다시 게시하지 않는다
  village: Object.freeze({ x0: TRAIL_WEST, z0: Math.floor(COMMON_BOUNDS.z0), x1: Math.ceil(COMMON_BOUNDS.x1), z1: Math.ceil(COMMON_BOUNDS.z1) }),
});
// 자리 문서가 가리키는 곳. 판 1~3 문서와 쉼터의 내 자리에는 place 가 없다
export const placeOf = (state) => (state && PLACES.includes(state.place) ? state.place : 'shelter');
// 한 번에 보내는 말의 길이. 자바스크립트의 글자 수(UTF-16 단위)로 센다. 한글은 한 자, 그림 글자는 대개 두 자다.
// Firestore 규칙의 size() 가 에뮬레이터에서 그렇게 셌다(그림 글자 40개는 거절됨). 입력 칸의 maxlength 도 같은 방식이다
export const SAY_MAX = 40;
export const SAY_KEEP_MS = 10000; // 말이 서버에 적힌 뒤 이만큼 지나면 지운다. 화면의 말풍선(4초 남짓)보다 넉넉히 길다
export const HEARTBEAT_MS = 20000; // 달라진 것이 없어도 이만큼마다 한 번 보낸다(생존 신호)
export const STALE_MS = 60000; // 이만큼 소식이 없으면 자리를 비운 것으로 본다
export const SEND_GAP_MS = 1000; // 연달아 눌러도 이 간격보다 자주 보내지 않는다(마지막 것은 꼭 보낸다)
export const SNAP_DISTANCE = 3; // 친구가 알린 출발 자리와 내 화면의 친구가 이만큼 넘게 어긋나면 걷지 않고 옮겨 놓는다
export const SETTLE_DISTANCE = 0.2; // 멈춘 자리가 알린 목적지와 이만큼 넘게 다르면 보정을 보낸다

const KEYS_V1 = ['version', 'uid', 'session', 'seq', 'here', 'from', 'to', 'wave'];
const KEYS_V2 = [...KEYS_V1, 'say', 'said'];
const KEYS_V3 = [...KEYS_V2, 'clap', 'sit'];
const KEYS = [...KEYS_V3, 'place'];
const SESSION = /^[A-Za-z0-9]{12}$/;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const round = (v) => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const validSession = (value) => typeof value === 'string' && SESSION.test(value);
// 화면을 열 때마다 새로 만든다. 같은 계정의 다른 화면과 내 화면을 가른다
export function newSession(random = Math.random) {
  let text = '';
  for (let i = 0; i < 12; i++) text += LETTERS[Math.min(LETTERS.length - 1, Math.floor(random() * LETTERS.length))];
  return text;
}
// 바닥 위의 한 점. 소수 둘째 자리까지만 쓴다. 그곳의 범위 밖이면 가장자리로 당긴다
export const point = (x, z, place = 'shelter') => {
  const b = PLACE_BOUNDS[place] ?? PLACE_BOUNDS.shelter;
  return { x: round(clamp(x, b.x0, b.x1)), z: round(clamp(z, b.z0, b.z1)) };
};
const pointIn = point;
const validPointIn = (p, place = 'shelter') => {
  const b = PLACE_BOUNDS[place] ?? PLACE_BOUNDS.shelter;
  return !!p && typeof p === 'object' && Object.keys(p).length === 2
    && Number.isFinite(p.x) && Number.isFinite(p.z) && p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
};
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 보낼 말을 다듬는다: 줄바꿈과 제어 문자는 빈칸으로, 이어진 빈칸은 하나로, 앞뒤 빈칸은 뗀다. 글자가 아니면 ''
export const sayText = (raw) => (typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim() : '');
const sayLength = (text) => text.length;
// 서버에서 읽은 말. 규칙은 길이만 보므로 다듬지 않은 말이 올 수 있다. 그때 그 사람이 사라지지 않도록 말만 다듬어 읽는다
// (2026-12-06 GPT 검토: 앞뒤 빈칸이 있는 말을 받으면 문서 전체를 버려 친구 캐릭터가 사라졌다). 다듬어도 길면 말만 버린다
const readSay = (text) => { const clean = sayText(text); return sayLength(clean) <= SAY_MAX ? clean : ''; };

// place: 'shelter'(쉼터 화면) 또는 'village'(마을 화면). 쉼터의 자리는 판 3 꼴 그대로이고 마을의 자리에만 place 가 실린다
export function createPresence(uid, session, at, place = 'shelter') {
  if (typeof uid !== 'string' || !uid) throw new Error('계정을 확인할 수 없습니다');
  if (!validSession(session)) throw new Error('화면 번호가 잘못되었습니다');
  if (!PLACES.includes(place)) throw new Error('있는 곳이 잘못되었습니다');
  if (!validPointIn(at, place)) throw new Error(place === 'shelter' ? '자리가 쉼터 밖입니다' : '자리가 마을 밖입니다');
  const p = point(at.x, at.z, place);
  const state = { version: SHELTER_DOC_VERSION, uid, session, seq: 0, here: true, from: p, to: { ...p }, wave: 0, say: '', said: 0, clap: 0, sit: false };
  return place === 'shelter' ? state : { ...state, version: PRESENCE_VERSION, place };
}

// 서버에서 읽은 자리 문서를 엄격히 확인한다. 형식이 다르면 null (그 사람만 보이지 않는다)
export function readPresence(data) {
  if (!data || typeof data !== 'object') return null;
  const keys = Object.keys(data);
  // 판 1(말이 없던 때)과 판 2(몸짓이 없던 때), 판 3(있는 곳이 없던 때)의 화면이 쓴 것도 읽는다. 없는 것은 빈 값으로 본다.
  // 판 1~3 은 쉼터에서 쓴 것이다. 판 4 는 마을에서 쓴 것만 있다(쉼터의 문서는 판 3 으로 적는다)
  const old = data.version === 1, plain = old || data.version === 2, placed = data.version === PRESENCE_VERSION;
  const expected = old ? KEYS_V1 : plain ? KEYS_V2 : placed ? KEYS : KEYS_V3;
  if (keys.length !== expected.length || !expected.every((key) => keys.includes(key))) return null;
  if ((!plain && !placed && data.version !== SHELTER_DOC_VERSION) || typeof data.uid !== 'string' || !data.uid || !validSession(data.session)) return null;
  if (placed && data.place !== 'village') return null;
  const place = placed ? data.place : 'shelter';
  if (!Number.isInteger(data.seq) || data.seq < 0 || !Number.isInteger(data.wave) || data.wave < 0) return null;
  if (typeof data.here !== 'boolean' || !validPointIn(data.from, place) || !validPointIn(data.to, place)) return null;
  if (!old && (typeof data.say !== 'string' || !Number.isInteger(data.said) || data.said < 0)) return null;
  if (!plain && (!Number.isInteger(data.clap) || data.clap < 0 || typeof data.sit !== 'boolean')) return null;
  return { version: PRESENCE_VERSION, uid: data.uid, session: data.session, seq: data.seq, here: data.here,
    from: { x: data.from.x, z: data.from.z }, to: { x: data.to.x, z: data.to.z }, wave: data.wave,
    say: old ? '' : readSay(data.say), said: old ? 0 : data.said, clap: plain ? 0 : data.clap, sit: plain ? false : data.sit, place };
}

const ok = { ok: true };
const no = (reason) => ({ ok: false, reason });
// 내 자리를 바꾸는 명령. walk: 걷기 시작, settle: 멈춘 자리 보정, wave: 손인사, clap: 박수, sit: 그 자리에 앉기, stand: 일어서기,
// say: 짧은 말, quiet: 지난 말 지우기, away: 화면을 떠남, back: 돌아옴, beat: 생존 신호
export function validate(state, cmd) {
  if (!state || !cmd) return no('명령이 없습니다');
  const place = placeOf(state), outside = place === 'shelter' ? '자리가 쉼터 밖입니다' : '자리가 마을 밖입니다';
  const validPoint = (p) => validPointIn(p, place);
  // 마을에서는 걷는 모습만 주고받는다. 말과 몸짓은 쉼터에서만 한다(2026-12-07)
  if (place === 'village' && ['wave', 'clap', 'sit', 'say'].includes(cmd.type)) return no('마을에서는 걷는 모습만 주고받습니다');
  if (cmd.type === 'walk') return validPoint(cmd.from) && validPoint(cmd.to) ? (state.here ? ok : no('자리를 비운 동안은 걷지 않습니다')) : no(outside);
  if (cmd.type === 'settle') return validPoint(cmd.at) ? (state.here ? ok : no('자리를 비운 동안은 걷지 않습니다')) : no(outside);
  if (cmd.type === 'wave' || cmd.type === 'clap' || cmd.type === 'beat') return state.here ? ok : no('자리를 비운 동안은 보내지 않습니다');
  if (cmd.type === 'sit') {
    if (!validPoint(cmd.at)) return no(outside);
    if (!state.here) return no('자리를 비운 동안은 앉지 않습니다');
    return state.sit ? no('이미 앉아 있습니다') : ok;
  }
  if (cmd.type === 'stand') return state.sit ? ok : no('앉아 있지 않습니다');
  if (cmd.type === 'say') {
    if (typeof cmd.text !== 'string' || !cmd.text || sayText(cmd.text) !== cmd.text) return no('보낼 말이 없습니다');
    if (sayLength(cmd.text) > SAY_MAX) return no('말은 ' + SAY_MAX + '자까지 보낼 수 있습니다');
    return state.here ? ok : no('자리를 비운 동안은 보내지 않습니다');
  }
  if (cmd.type === 'quiet') return state.say ? ok : no('지울 말이 없습니다');
  if (cmd.type === 'away') return state.here ? ok : no('이미 자리를 비웠습니다');
  if (cmd.type === 'back') return validPoint(cmd.at) ? (state.here ? no('이미 와 있습니다') : ok) : no(outside);
  return no('알 수 없는 명령입니다');
}
export function apply(state, cmd) {
  const check = validate(state, cmd);
  if (!check.ok) throw new Error(check.reason);
  const next = { ...state, seq: state.seq + 1 };
  const point = (x, z) => pointIn(x, z, placeOf(state));
  if (cmd.type === 'walk') { next.from = point(cmd.from.x, cmd.from.z); next.to = point(cmd.to.x, cmd.to.z); next.sit = false; } // 걸으면 일어난 것이다
  else if (cmd.type === 'settle' || cmd.type === 'back') { next.from = point(cmd.at.x, cmd.at.z); next.to = { ...next.from }; next.here = true; }
  else if (cmd.type === 'wave') next.wave = state.wave + 1;
  else if (cmd.type === 'clap') next.clap = state.clap + 1;
  else if (cmd.type === 'sit') { next.from = point(cmd.at.x, cmd.at.z); next.to = { ...next.from }; next.sit = true; }
  else if (cmd.type === 'stand') next.sit = false;
  else if (cmd.type === 'say') { next.say = cmd.text; next.said = state.said + 1; }
  else if (cmd.type === 'away') { next.here = false; next.from = { ...state.to }; next.say = ''; }
  else if (cmd.type === 'quiet' || cmd.type === 'beat') next.say = ''; // 지난 말을 서버에 남겨 두지 않는다. 말한 횟수는 그대로다
  return next;
}

// 서버 시계 어림. 휴대폰 시계가 틀려도 되도록, 내가 쓴 것이 서버에 적힌 시각과 그것을 받은 내 시각의 차이만 쓴다.
// 받은 때는 적힌 때보다 늘 늦으므로 차이 가운데 가장 큰 것이 참값에 가장 가깝다
export function createClock() {
  let offset = null;
  return {
    observe(serverMs, localMs) { const d = serverMs - localMs; if (offset === null || d > offset) offset = d; },
    get ready() { return offset !== null; },
    now(localMs) { return offset === null ? null : localMs + offset; },
  };
}
export const isFresh = (at, serverNow) => Number.isFinite(at) && Number.isFinite(serverNow) && serverNow - at < STALE_MS;

const samePoint = (a, b) => !!a && !!b && a.x === b.x && a.z === b.z;
// 친구의 새 소식을 내 화면에서 어떻게 보일지 정한다.
// seen: 지난번에 보인 것 { session, seq, wave, said, clap, from, to } (보이지 않던 사람이면 null)
// doc: 지금 유효한 자리 문서(없거나 낡았거나 자리를 비웠으면 null), pos: 내 화면에서 그 친구가 지금 선 자리
// 돌려주는 것 { action: 'none' | 'appear' | 'leave' | 'update', at, moved, snap, to, wave, clap, sit, say, seen }
// sit 은 지금 앉아 있는가이다(횟수가 아니라 상태라서 처음 보이는 사람에게도 준다)
export function friendStep(seen, doc, pos) {
  if (!doc || !doc.here) return { action: seen ? 'leave' : 'none', seen: null };
  const next = { session: doc.session, seq: doc.seq, wave: doc.wave, said: doc.said, clap: doc.clap, from: { ...doc.from }, to: { ...doc.to } };
  // 처음 보이는 사람은 목적지에 세운다. 지난 손인사와 지난 말은 다시 보이지 않는다
  if (!seen) return { action: 'appear', at: { ...doc.to }, sit: doc.sit, seen: next };
  if (seen.session === doc.session && doc.seq <= seen.seq) return { action: 'none', seen };
  const same = seen.session === doc.session;
  // 걸음이 바뀐 것은 출발 자리나 목적지가 달라졌을 때뿐이다. 생존 신호와 손인사는 순번만 늘리므로 걸음을 건드리지 않는다.
  // (2026-12-04 GPT 검토: 순번이 늘 때마다 옛 출발 자리와 견주어, 멀리 걸어 도착한 친구를 20초마다 출발 자리로 되돌렸다)
  const moved = !same || !samePoint(seen.from, doc.from) || !samePoint(seen.to, doc.to);
  const far = moved && (!pos || distance(pos, doc.from) > SNAP_DISTANCE);
  // 말은 같은 화면에서 말한 횟수가 늘었을 때만 보인다(손인사와 같다)
  const say = same && doc.said > (seen.said ?? 0) && doc.say ? doc.say : null;
  return { action: 'update', moved, snap: far ? { ...doc.from } : null, to: { ...doc.to }, wave: same && doc.wave > seen.wave,
    clap: same && doc.clap > (seen.clap ?? 0), sit: doc.sit, say, seen: next };
}

// 문서 이름이 표식이고, 그 표식의 지금 회원이 쓴 것만 받는다(나간 사람이 남긴 문서는 무시한다)
export const ownerOf = (members, mark, doc) => MARKS.includes(mark) && !!doc && members?.[mark] === doc.uid;
