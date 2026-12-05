// 쉼터에 함께 있는 사람들의 자리(8단계: 함께 걷기와 손인사). three.js 를 불러오지 않는다.
// 가구(shelter-state.js)와 달리 저장되는 기록이 아니다. 한 사람이 `shelters/{id}/presence/{표식}` 문서 하나에
// "어디서 어디로 걷는가, 손인사를 몇 번 했는가"만 적고, 다른 사람은 그것을 읽어 자기 화면에서 길을 다시 찾아 걷게 한다.
// 화면마다 위치를 보내지 않는다(Firebase 무료 할당량, GPT 2026-11-28 설계 의견). 걷기 시작, 멈춘 자리 보정, 손인사,
// 자리 비움·돌아옴, 20초 생존 신호만 보낸다.
//
// 내 자리는 validate → apply 로만 바꾼다. 반대 명령(inverseOf)은 두지 않는다. 순번이 늘기만 하는 일시 신호라
// 되돌릴 기록이 없고, 걸음을 되돌리는 명령을 친구에게 보내는 것은 뜻이 없다.
import { SHELTER_SIZE, MARKS } from './shelter-state.js';

export const PRESENCE_VERSION = 1;
export const HEARTBEAT_MS = 20000; // 달라진 것이 없어도 이만큼마다 한 번 보낸다(생존 신호)
export const STALE_MS = 60000; // 이만큼 소식이 없으면 자리를 비운 것으로 본다
export const SEND_GAP_MS = 1000; // 연달아 눌러도 이 간격보다 자주 보내지 않는다(마지막 것은 꼭 보낸다)
export const SNAP_DISTANCE = 3; // 친구가 알린 출발 자리와 내 화면의 친구가 이만큼 넘게 어긋나면 걷지 않고 옮겨 놓는다
export const SETTLE_DISTANCE = 0.2; // 멈춘 자리가 알린 목적지와 이만큼 넘게 다르면 보정을 보낸다

const KEYS = ['version', 'uid', 'session', 'seq', 'here', 'from', 'to', 'wave'];
const SESSION = /^[A-Za-z0-9]{12}$/;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const round = (v) => Math.round(v * 100) / 100;
const clamp = (v) => Math.max(0, Math.min(SHELTER_SIZE, v));

export const validSession = (value) => typeof value === 'string' && SESSION.test(value);
// 화면을 열 때마다 새로 만든다. 같은 계정의 다른 화면과 내 화면을 가른다
export function newSession(random = Math.random) {
  let text = '';
  for (let i = 0; i < 12; i++) text += LETTERS[Math.min(LETTERS.length - 1, Math.floor(random() * LETTERS.length))];
  return text;
}
// 바닥 위의 한 점. 소수 둘째 자리까지만 쓴다
export const point = (x, z) => ({ x: round(clamp(x)), z: round(clamp(z)) });
const validPoint = (p) => !!p && typeof p === 'object' && Object.keys(p).length === 2
  && Number.isFinite(p.x) && Number.isFinite(p.z) && p.x >= 0 && p.x <= SHELTER_SIZE && p.z >= 0 && p.z <= SHELTER_SIZE;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createPresence(uid, session, at) {
  if (typeof uid !== 'string' || !uid) throw new Error('계정을 확인할 수 없습니다');
  if (!validSession(session)) throw new Error('화면 번호가 잘못되었습니다');
  if (!validPoint(at)) throw new Error('자리가 쉼터 밖입니다');
  const p = point(at.x, at.z);
  return { version: PRESENCE_VERSION, uid, session, seq: 0, here: true, from: p, to: { ...p }, wave: 0 };
}

// 서버에서 읽은 자리 문서를 엄격히 확인한다. 형식이 다르면 null (그 사람만 보이지 않는다)
export function readPresence(data) {
  if (!data || typeof data !== 'object') return null;
  const keys = Object.keys(data);
  if (keys.length !== KEYS.length || !KEYS.every((key) => keys.includes(key))) return null;
  if (data.version !== PRESENCE_VERSION || typeof data.uid !== 'string' || !data.uid || !validSession(data.session)) return null;
  if (!Number.isInteger(data.seq) || data.seq < 0 || !Number.isInteger(data.wave) || data.wave < 0) return null;
  if (typeof data.here !== 'boolean' || !validPoint(data.from) || !validPoint(data.to)) return null;
  return { version: data.version, uid: data.uid, session: data.session, seq: data.seq, here: data.here,
    from: { x: data.from.x, z: data.from.z }, to: { x: data.to.x, z: data.to.z }, wave: data.wave };
}

const ok = { ok: true };
const no = (reason) => ({ ok: false, reason });
// 내 자리를 바꾸는 명령. walk: 걷기 시작, settle: 멈춘 자리 보정, wave: 손인사, away: 화면을 떠남, back: 돌아옴, beat: 생존 신호
export function validate(state, cmd) {
  if (!state || !cmd) return no('명령이 없습니다');
  if (cmd.type === 'walk') return validPoint(cmd.from) && validPoint(cmd.to) ? (state.here ? ok : no('자리를 비운 동안은 걷지 않습니다')) : no('자리가 쉼터 밖입니다');
  if (cmd.type === 'settle') return validPoint(cmd.at) ? (state.here ? ok : no('자리를 비운 동안은 걷지 않습니다')) : no('자리가 쉼터 밖입니다');
  if (cmd.type === 'wave' || cmd.type === 'beat') return state.here ? ok : no('자리를 비운 동안은 보내지 않습니다');
  if (cmd.type === 'away') return state.here ? ok : no('이미 자리를 비웠습니다');
  if (cmd.type === 'back') return validPoint(cmd.at) ? (state.here ? no('이미 와 있습니다') : ok) : no('자리가 쉼터 밖입니다');
  return no('알 수 없는 명령입니다');
}
export function apply(state, cmd) {
  const check = validate(state, cmd);
  if (!check.ok) throw new Error(check.reason);
  const next = { ...state, seq: state.seq + 1 };
  if (cmd.type === 'walk') { next.from = point(cmd.from.x, cmd.from.z); next.to = point(cmd.to.x, cmd.to.z); }
  else if (cmd.type === 'settle' || cmd.type === 'back') { next.from = point(cmd.at.x, cmd.at.z); next.to = { ...next.from }; next.here = true; }
  else if (cmd.type === 'wave') next.wave = state.wave + 1;
  else if (cmd.type === 'away') { next.here = false; next.from = { ...state.to }; }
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
// seen: 지난번에 보인 것 { session, seq, wave, from, to } (보이지 않던 사람이면 null)
// doc: 지금 유효한 자리 문서(없거나 낡았거나 자리를 비웠으면 null), pos: 내 화면에서 그 친구가 지금 선 자리
// 돌려주는 것 { action: 'none' | 'appear' | 'leave' | 'update', at, moved, snap, to, wave, seen }
export function friendStep(seen, doc, pos) {
  if (!doc || !doc.here) return { action: seen ? 'leave' : 'none', seen: null };
  const next = { session: doc.session, seq: doc.seq, wave: doc.wave, from: { ...doc.from }, to: { ...doc.to } };
  // 처음 보이는 사람은 목적지에 세운다. 지난 손인사는 다시 보이지 않는다
  if (!seen) return { action: 'appear', at: { ...doc.to }, seen: next };
  if (seen.session === doc.session && doc.seq <= seen.seq) return { action: 'none', seen };
  const same = seen.session === doc.session;
  // 걸음이 바뀐 것은 출발 자리나 목적지가 달라졌을 때뿐이다. 생존 신호와 손인사는 순번만 늘리므로 걸음을 건드리지 않는다.
  // (2026-12-04 GPT 검토: 순번이 늘 때마다 옛 출발 자리와 견주어, 멀리 걸어 도착한 친구를 20초마다 출발 자리로 되돌렸다)
  const moved = !same || !samePoint(seen.from, doc.from) || !samePoint(seen.to, doc.to);
  const far = moved && (!pos || distance(pos, doc.from) > SNAP_DISTANCE);
  return { action: 'update', moved, snap: far ? { ...doc.from } : null, to: { ...doc.to }, wave: same && doc.wave > seen.wave, seen: next };
}

// 문서 이름이 표식이고, 그 표식의 지금 회원이 쓴 것만 받는다(나간 사람이 남긴 문서는 무시한다)
export const ownerOf = (members, mark, doc) => MARKS.includes(mark) && !!doc && members?.[mark] === doc.uid;
