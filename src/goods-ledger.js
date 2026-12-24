// 섬 기록(isle.js)과 그늘숲 기록(wood.js)이 함께 쓰는 셈: 주민에게 건넨 수, 장터에서 판 수, 받은 잎전 (2026-12-25).
// 농원 기록(care.js)과 같은 뜻이다. 찾은 것이 적힌 기록 안에 함께 적어, 가진 수와 잎전이 늘 한 번의 쓰기로 바뀐다.
// 친구와의 거래에는 쓰지 않는다(거래 종류는 trade.js). three.js 와 DOM 을 부르지 않는다
import { addGift, copyGifts, giftCount, giftedOn, giftsFit, giftSpend, knownNeighbor, trimGifts, validGiftDay } from './gifts.js';
import { amount, countsHold, priceOf, sellCount, trimSold } from './market.js';

const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), no = (reason, more) => ({ ok: false, reason, ...more });
export const emptyLedger = () => ({ gifts: {}, sold: {}, earned: 0 });
export const copyLedger = (s) => ({ gifts: copyGifts(s.gifts), sold: { ...s.sold }, earned: s.earned });
export const soldOf = (s, id) => (own(s?.sold, id) ? s.sold[id] : 0);
export const givenOf = (s, id) => giftCount(s?.gifts, id);
// 건네거나 팔아 나간 수
export const ledgerOut = (s, id) => givenOf(s, id) + soldOf(s, id);
export const isLedgerStep = (type) => type === 'give' || type === 'sell';
// 명령 give { who, id, day }, sell { id, n, day } 를 할 수 있는가. finds: 이름표({ label, unit }), left: 가진 수
export function ledgerCheck(state, cmd, finds, left) {
  const { id, day } = cmd;
  if (typeof id !== 'string' || !own(finds, id)) return no(cmd.type === 'give' ? '건넬 수 없는 것입니다' : '팔 수 없는 것입니다');
  if (!validGiftDay(day)) return no('날짜가 맞지 않습니다');
  const have = left(id), { label, unit } = finds[id];
  if (cmd.type === 'give') {
    if (!knownNeighbor(cmd.who)) return no('모르는 주민입니다');
    if (giftedOn(state.gifts, cmd.who, day)) return no('오늘은 이미 건넸습니다', { again: true });
    return have < 1 ? no(`가진 ${label} 없음`) : { ok: true };
  }
  if (!sellCount(cmd.n)) return no('수가 맞지 않습니다');
  if (have < cmd.n) return no(`가진 ${label} ${have}${unit}`);
  return amount(state.earned + priceOf(id, day) * cmd.n) ? { ok: true } : no('잎전을 더 받을 수 없습니다');
}
// 적용한 새 셈. 받은 것은 고치지 않는다
export function ledgerApply(state, cmd) {
  const next = copyLedger(state);
  if (cmd.type === 'give') next.gifts = addGift(next.gifts, cmd.who, cmd.id, cmd.day);
  else { next.sold[cmd.id] = soldOf(next, cmd.id) + cmd.n; next.earned += priceOf(cmd.id, cmd.day) * cmd.n; }
  return next;
}
// 꼴이 맞는가. 수가 찾은 수로 감당되는지는 부르는 쪽이 가진 수로 본다
export const ledgerFits = (s, known) => giftsFit(s.gifts, known) && countsHold(s.sold, known) && amount(s.earned);
// 저장된 것에서 맞는 것만 남긴다. 옛 판에는 없으므로 빈 것으로 읽는다. room(종류): 만들고 남긴 뒤에 가진 수
export function trimLedger(data, known, room) {
  const gave = trimGifts(data.gifts, known, room), used = giftSpend(gave.gifts), sales = trimSold(data.sold, known, (id) => room(id) - (used[id] || 0));
  const fits = data.earned === undefined || amount(data.earned);
  return { gifts: gave.gifts, sold: sales.sold, earned: fits ? data.earned || 0 : 0, dropped: gave.dropped + sales.dropped + (fits ? 0 : 1) };
}
