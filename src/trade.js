// 친구 사이의 거래 (2026-12-24, 15단계의 셋째 묶음). 같은 쉼터의 친구에게 물건을 내놓고, 바꿀 것을 받거나 그냥 건넨다.
// 서버에는 물건의 종류와 수만 간다(trade-service.js). 가진 수는 각자의 기기 기록에만 있다. three.js 와 DOM 을 부르지 않는다.
//
// 접속이 언제 끊겨도 보유량이 맞게 하는 방법:
//   1. 내보낼 것을 먼저 내 기록에서 뺀다(거래 번호를 달아 적는다). 그다음에 서버에 적는다.
//   2. 서버의 거래는 열림(open)에서 받음(taken)이나 거둠(cancelled)으로 한 번만 바뀌고 지워지지 않는다.
//   3. 끝난 것을 보면 받을 것을 넣거나 뺀 것을 돌려놓는다. 거래 번호마다 한 번만 적히므로 몇 번을 다시 해도 같다.
//   결과를 모르면 돌려놓지 않는다. 기다리기를 그만둔 쓰기가 뒤늦게 도착할 수 있어서, 문서가 없거나 열려 있는 것은 결말이 아니다.
//     내놓은 쪽은 그 번호를 거둔 것으로 막은 뒤에(cancel) 돌려놓고, 받는 쪽은 다시 받아 보고(take) 남이 받았거나 거둔 것을 본 뒤에 돌려놓는다.
import { HOME_PRICES } from './market.js';
import { MARKS, validShelterId } from './shelter-state.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const uidFits = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(v);
export const TRADE_VERSION = 1;
export const TRADE_MAX = 99; // 한 번에 내놓는 수. 서버 규칙과 같다
// 주고받는 것: 작물, 물고기, 주운 것, 농원에서 거둔 것. 조개섬과 그늘숲의 것은 아직 바꾸지 못한다(그 기록에는 거래를 적는 곳이 없다)
export const knownTradeKind = (id) => typeof id === 'string' && own(HOME_PRICES, id);
export const goodsFit = (g) => plain(g) && Object.keys(g).length === 2 && knownTradeKind(g.id) && Number.isInteger(g.n) && g.n >= 1 && g.n <= TRADE_MAX;
export const offerFits = (give, want) => goodsFit(give) && (want === null || (goodsFit(want) && want.id !== give.id));
export const validTradeId = validShelterId; // 쉼터와 같은 스무 글자
// 서버 규칙과 같은 꼴. 이 판이 모르는 종류(더 새로운 앱이 내놓은 것)도 거두고 결말을 볼 수는 있어야 하므로 읽기는 이 꼴만 본다
export const goodsShape = (g) => plain(g) && Object.keys(g).length === 2 && typeof g.id === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(g.id) && Number.isInteger(g.n) && g.n >= 1 && g.n <= TRADE_MAX;
export const knownTrade = (t) => offerFits(t.give, t.want);
const sameGoods = (a, b) => (a === null || b === null ? a === b : a.id === b.id && a.n === b.n);
// 표식은 보지 않는다: 나갔다가 다른 표식으로 들어와도 내 거래다
export const sameTrade = (a, b) => a.uid === b.uid && sameGoods(a.give, b.give) && sameGoods(a.want, b.want);

// 서버 문서를 읽는다. 맞지 않으면 던진다(고쳐 읽지 않는다)
export function readTrade(id, data) {
  const bad = () => { throw new Error('거래 정보가 맞지 않습니다'); };
  if (!validTradeId(id) || !plain(data) || data.version !== TRADE_VERSION || !uidFits(data.uid) || !MARKS.includes(data.mark) || !goodsShape(data.give) || !(data.want === null || (goodsShape(data.want) && data.want.id !== data.give.id))) bad();
  const { version, uid, mark, to, state, by, byMark, claim } = data;
  if (to !== '' && (!uidFits(to) || to === uid)) bad();
  if (!(state === 'taken' ? uidFits(by) && by !== uid && MARKS.includes(byMark) && validTradeId(claim) : (state === 'open' || state === 'cancelled') && by === '' && byMark === '' && claim === '')) bad();
  return { id, version, uid, mark, give: { id: data.give.id, n: data.give.n }, want: data.want ? { id: data.want.id, n: data.want.n } : null, to, state, by, byMark, claim };
}
// 받을 수 있는 거래인가: 내 것이 아니고, 받을 사람을 정했으면 그 사람이 나다
export const forMe = (trade, uid) => trade.uid !== uid && (trade.to === '' || trade.to === uid);
// 이 기기가 받은 것인가. 같은 계정의 다른 기기가 받았으면 아니다
export const takenHere = (trade, uid, claim) => trade.state === 'taken' && trade.by === uid && trade.claim === claim;
