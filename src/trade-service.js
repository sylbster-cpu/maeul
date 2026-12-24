// 친구 사이의 거래를 Firestore 로 주고받는다. 쉼터 아래의 거래 문서(shelters/{쉼터}/trades/{거래})만 읽고 쓴다. 기기의 기록은 읽거나 고치지 않는다(trade-play.js 가 한다).
// 문서 하나는 open 에서 taken 이나 cancelled 로 한 번만 바뀌고 지우지 않는다. post, take, cancel 은 응답을 잃은 뒤 같은 값으로 다시 부르면 같은 결말에 닿는다.
// 기다리기를 그만둔 쓰기가 뒤늦게 도착할 수 있으므로 get 의 null 이나 open 을 결말로 읽으면 안 된다. 물건을 돌려놓는 것은 cancel 이나 take 가 끝난 상태(taken, cancelled, gone)를 돌려준 뒤에만 한다.
import { validShelterId, MARKS } from './shelter-state.js';
import { readTrade, sameTrade, offerFits, knownTrade, forMe, validTradeId } from './trade.js';

export const TRADE_LIST = 24; // 한 번에 듣는 열린 거래의 수. 서버 규칙과 같다
export const TRADE_OPEN = 3; // 한 사람이 열어 두는 수. 네 사람이 모두 내놓아도 목록에 다 들어온다
export const GONE = 'gone'; // 쉼터를 나왔고 내 이름의 거래도 없다. 회원이 아니면 새로 생기거나 내가 받게 될 수 없다
const stale = (error) => ['permission-denied', 'failed-precondition', 'aborted', 'already-exists'].includes(error?.code);

// signedUid: 지금 로그인한 사람. 로그아웃했거나 계정을 바꿔 거절된 것을 "없음"으로 읽지 않으려고 묻는다
export function createTradeService({ uid, db, api, signedUid }) {
  const all = (room) => { if (!validShelterId(room)) throw new Error('쉼터 초대 주소가 잘못되었습니다'); return api.collection(db, 'shelters', room, 'trades'); };
  const ref = (room, id) => { all(room); if (!validTradeId(id)) throw new Error('거래 번호가 잘못되었습니다'); return api.doc(db, 'shelters', room, 'trades', id); };
  const newId = (room) => api.doc(all(room)).id;
  // 서버에 확정된 문서. 없으면 null
  const get = async (room, id) => { const snap = await api.getDocFromServer(ref(room, id)); return snap.exists() ? readTrade(id, snap.data()) : null; };
  // 거절된 까닭이 정말 내가 회원이 아니어서인가. 규칙이 게시되지 않았거나 되돌아가 모두 거절된 것과 나눈다(쉼터 문서는 로그인한 사람이 읽을 수 있다)
  const outside = async (room) => { if (signedUid() !== uid) return false; const snap = await api.getDocFromServer(api.doc(db, 'shelters', room)), members = snap.exists() ? snap.data()?.members : null; return !!members && !Object.values(members).includes(uid); };
  // 나간 뒤에도 묻는다. 내가 낀 거래는 나간 뒤에도 읽을 수 있으므로, 회원이 아니어서 읽기가 거절되면 내 거래가 없는 것이다
  async function look(room, id, error = null) {
    if (error && !stale(error)) throw error;
    try { return await get(room, id); }
    catch (denied) { if (denied?.code === 'permission-denied' && await outside(room)) return { id, state: GONE }; throw denied; }
  }
  const fresh = (offer) => { const { mark, give, want } = offer ?? {}; if (!MARKS.includes(mark)) throw new Error('표식이 잘못되었습니다'); return { version: 1, uid, mark, give: { ...give }, want: want ? { ...want } : null, to: '', by: '', byMark: '', claim: '' }; };
  // 문서가 없으면 만들고(state), 내 열린 거래면 step 대로 바꾼다. 이미 끝났으면 그 결말을 돌려준다
  async function settle(room, id, doc, state, step) {
    const target = ref(room, id), mine = (trade) => { if (trade.state !== GONE && !sameTrade(trade, doc)) throw new Error('이미 쓰인 거래 번호입니다'); return trade; };
    try {
      return await api.runTransaction(db, async (tx) => {
        const snap = await tx.get(target), now = api.serverTimestamp();
        if (!snap.exists()) { tx.set(target, { ...doc, state, createdAt: now, updatedAt: now }); return { id, ...doc, state }; }
        const was = mine(readTrade(id, snap.data()));
        if (!step || was.state !== 'open') return was;
        tx.update(target, { ...step, updatedAt: now }); return { ...was, ...step };
      });
    } catch (error) {
      const seen = await look(room, id, error);
      if (!seen || (step && seen.state === 'open')) throw error;
      return mine(seen);
    }
  }
  return {
    uid, newId, newClaim: newId, get, look: (room, id) => look(room, id),
    // 내놓는다. 같은 번호로 다시 해도 하나만 생긴다
    async post(room, id, offer) {
      if (!offerFits(offer?.give, offer?.want ?? null)) throw new Error('내놓을 물건이 잘못되었습니다');
      return settle(room, id, { ...fresh(offer), to: offer.to || '' }, 'open'); // to: 받을 사람의 uid(비우면 누구나)
    },
    // 거둔다. 문서가 아직 없으면 거둔 것으로 만들어 번호를 막는다(늦게 도착한 내놓기가 열리지 못한다)
    async cancel(room, id, offer) {
      const doc = fresh(offer);
      // 나간 뒤에는 새로 만들 수 없지만 있는 것은 거둘 수 있다
      return settle(room, id, doc, 'cancelled', { state: 'cancelled' });
    },
    // 받는다. claim 은 이 기기가 미리 적어 둔 표시다. 이미 끝났으면 그 결말을 돌려준다(내가 받은 것인지는 takenHere 로 본다)
    async take(room, id, mark, claim) {
      const target = ref(room, id), patch = { state: 'taken', by: uid, byMark: mark, claim };
      if (!MARKS.includes(mark) || !validTradeId(claim)) throw new Error('받는 정보가 잘못되었습니다');
      try {
        return await api.runTransaction(db, async (tx) => {
          const snap = await tx.get(target);
          if (!snap.exists()) throw new Error('거래를 찾을 수 없습니다');
          const was = readTrade(id, snap.data());
          if (was.state !== 'open') return was;
          if (!forMe(was, uid)) throw new Error('다른 친구에게 건넨 것입니다');
          if (!knownTrade(was)) throw new Error('새로 고친 뒤 받을 수 있습니다');
          tx.update(target, { ...patch, updatedAt: api.serverTimestamp() }); return { ...was, ...patch };
        });
      } catch (error) { // 둘이 함께 눌러 규칙이 늦은 쪽을 거절했을 수 있다
        const seen = await look(room, id, error);
        if (!seen || seen.state === 'open') throw error;
        return seen;
      }
    },
    // 열린 거래를 듣는다. 캐시와 확정되지 않은 내 쓰기는 넘기지 않고, 끊긴 동안은 onStatus(false) 로 알린다. 이 판이 모르는 종류는 뺀다
    watch(room, onTrades, onStatus) {
      return api.onSnapshot(api.query(all(room), api.where('state', '==', 'open'), api.limit(TRADE_LIST)), { includeMetadataChanges: true }, (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        if (snap.metadata.fromCache) { onStatus(false); return; }
        onTrades(snap.docs.flatMap((item) => { try { const trade = readTrade(item.id, item.data()); return knownTrade(trade) ? [trade] : []; } catch { return []; } })); onStatus(true);
      }, (error) => onStatus(false, error));
    },
  };
}
