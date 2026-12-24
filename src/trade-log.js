// 친구와 주고받은 것을 농사·채집·농원 기록 안에 적는 법(2026-12-24, 15단계의 셋째 묶음). 세 기록(farming.js, gathering.js, care.js)이 함께 쓴다.
// traded = { 거래 번호: { 종류: 수 } }. 내보낸 것은 음수, 받은 것은 양수다. 가진 수 = 거둔 수 + 이 합 − 쓴 수.
// 거래 번호마다 내보냄과 받음이 한 번씩만 적힌다. 그래서 같은 명령을 몇 번 다시 해도 두 번 빠지거나 두 번 들어오지 않는다.
// 끝난 거래의 번호도 지우지 않는다. 지우면 낡은 목록으로 같은 거래를 다시 받을 때 처음 하는 거래로 보여 물건이 늘어난다(trade-book.js start).
// 거둔 수(처음 거둔 날, 수첩의 수)는 바꾸지 않는다: 친구에게 받은 것은 내가 거둔 것이 아니다. three.js 와 DOM 을 부르지 않는다.
export const TRADE_N = 99; // 한 거래의 수. 서버 규칙(firestore.rules goodsFit)과 같다
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9]{20}$/.test(id);
const moveFits = (n) => Number.isInteger(n) && n !== 0 && Math.abs(n) <= TRADE_N;
const entryFits = (e, known) => { if (!plain(e)) return false; const list = Object.entries(e); return (list.length === 1 || (list.length === 2 && list[0][1] * list[1][1] < 0)) && list.every(([kind, n]) => known(kind) && moveFits(n)); };

export const tradedNet = (traded, kind) => Object.values(plain(traded) ? traded : {}).reduce((sum, e) => sum + (own(e, kind) ? e[kind] : 0), 0);
export const tradedFits = (traded, known) => plain(traded) && Object.entries(traded).every(([id, e]) => validId(id) && entryFits(e, known));
export const copyTraded = (traded) => Object.fromEntries(Object.entries(traded || {}).map(([id, e]) => [id, { ...e }]));
// 그 거래에서 이미 적은 것. { out: { kind, n } | null, in: { kind, n } | null }
export function tradeEntry(traded, id) {
  const pick = (sign) => { const hit = Object.entries((plain(traded) && own(traded, id) && traded[id]) || {}).find(([, n]) => n * sign > 0); return hit ? { kind: hit[0], n: Math.abs(hit[1]) } : null; };
  return { out: pick(-1), in: pick(1) };
}

export const isTradeStep = (type) => type === 'tradeOut' || type === 'tradeBack' || type === 'tradeIn';
// 할 수 있는가. known: 이 기록이 맡은 종류인가. left(종류): 지금 가진 수. done: 이미 적혀 있어 더 할 것이 없다(부르는 쪽은 된 것으로 본다)
export function tradeCheck(traded, cmd, known, left) {
  const no = (reason, more) => ({ ok: false, reason, ...more });
  if (!validId(cmd.id)) return no('거래 번호가 맞지 않습니다');
  const was = tradeEntry(traded, cmd.id);
  if (cmd.type === 'tradeBack') return was.out ? { ok: true } : no('돌려놓을 것이 없습니다', { done: true });
  if (!known(cmd.kind)) return no('주고받을 수 없는 것입니다');
  if (!Number.isInteger(cmd.n) || cmd.n < 1 || cmd.n > TRADE_N) return no('수가 맞지 않습니다');
  const same = cmd.type === 'tradeOut' ? was.out : was.in, other = cmd.type === 'tradeOut' ? was.in : was.out;
  if (same) return same.kind === cmd.kind && same.n === cmd.n ? no('이미 적었습니다', { done: true }) : no('이미 다른 것을 적은 거래입니다');
  if (other?.kind === cmd.kind) return no('같은 것끼리는 바꾸지 않습니다');
  if (cmd.type === 'tradeOut' && left(cmd.kind) < cmd.n) return no('가진 수가 모자랍니다', { short: cmd.n - left(cmd.kind) });
  return { ok: true };
}
// 적용한 새 표. tradeCheck 를 지난 명령만 넣는다
export function tradeApply(traded, cmd) {
  const next = copyTraded(traded), entry = { ...(next[cmd.id] || {}) };
  if (cmd.type === 'tradeBack') { delete entry[tradeEntry(traded, cmd.id).out.kind]; } else entry[cmd.kind] = cmd.type === 'tradeOut' ? -cmd.n : cmd.n;
  if (Object.keys(entry).length) next[cmd.id] = entry; else delete next[cmd.id];
  return next;
}
// 저장된 것에서 맞는 것만 남긴다. got(종류): 거둔 수(알 수 없으면 Infinity). 거둔 것보다 많이 내보낸 기록이면 뒤의 거래부터 내보냄을 뺀다
export function trimTraded(raw, known, got = () => Infinity) {
  if (raw == null) return { traded: {}, dropped: 0 };
  if (!plain(raw)) return { traded: {}, dropped: 1 };
  const traded = {}; let dropped = 0;
  for (const [id, e] of Object.entries(raw)) if (validId(id) && entryFits(e, known)) traded[id] = { ...e }; else dropped++;
  const kinds = new Set(Object.values(traded).flatMap(Object.keys));
  for (const kind of kinds) { let left = got(kind) + tradedNet(traded, kind); for (const id of Object.keys(traded).reverse()) { // 남은 수를 이어 센다. 뺄 때마다 다시 더하면 긴 기록에서 화면이 멈춘다
    if (left >= 0) break;
    if (traded[id][kind] < 0) { left -= traded[id][kind]; delete traded[id][kind]; dropped++; if (!Object.keys(traded[id]).length) delete traded[id]; }
  } }
  return { traded, dropped };
}
