// 진행 중인 거래의 장부와 차례(2026-12-24, 15단계의 셋째 묶음). 이 브라우저에만 둔다(maeul:trades). three.js 와 DOM 을 부르지 않는다.
// 접속이 언제 끊겨도 물건이 두 배가 되거나 사라지지 않게 하는 차례:
//   내놓기: 장부에 적는다 → 내 기록에서 뺀다 → 서버에 올린다 → 친구가 받으면 바꿀 것을 넣고, 거두면 돌려놓는다 → 장부에서 지운다
//   받기:   장부에 적는다 → 줄 것을 뺀다 → 서버에서 받는다 → 받았으면 넣고, 남이 먼저 받았으면 돌려놓는다 → 장부에서 지운다
// 어느 단계에서 멈췄든 장부에 남은 것을 다시 이어 하면 된다: 기록의 명령(trade-log.js)과 서버의 일(trade-service.js)이 모두 여러 번 해도 같다.
// 돌려놓는 것은 서버가 끝난 상태(거둠, 남이 받음, 내 거래 없음)를 알려 준 뒤에만 한다.
import { forMe, goodsShape, offerFits, validTradeId, takenHere } from './trade.js';
import { MARKS, validShelterId } from './shelter-state.js';

export const TRADES_KEY = 'maeul:trades';
export const TRADES_VERSION = 1;
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const goods = (g) => (g ? { id: g.id, n: g.n } : null);

// 장부의 한 줄: { room, uid, side: 'post' | 'take', mark, give, want, claim, posted }. give·want 는 서버의 거래와 같은 뜻이다(내놓은 사람이 주는 것, 바라는 것).
// claim: 받는 쪽이 미리 정해 둔 표시(내놓은 쪽은 ''). posted: 서버에 올라간 것을 보았다(내놓은 쪽만)
const FIELDS = ['room', 'uid', 'side', 'mark', 'give', 'want', 'claim', 'posted'];
// 종류는 꼴만 본다: 물건이 늘어난 뒤 옛 화면이 열려도 줄을 지우지 않는다(모르는 종류는 기록에 적지 못해 결과를 모르는 채로 남는다). 종류를 늘릴 때는 TRADES_VERSION 과 세 기록의 판도 올린다
const goodsFits = (l) => goodsShape(l.give) && (l.want === null || (goodsShape(l.want) && l.want.id !== l.give.id));
export const lineFits = (l) => plain(l) && Object.keys(l).length === FIELDS.length && FIELDS.every((k) => own(l, k)) && validShelterId(l.room) && typeof l.uid === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(l.uid)
  && MARKS.includes(l.mark) && goodsFits(l) && typeof l.posted === 'boolean' && (l.side === 'post' ? l.claim === '' : l.side === 'take' && validTradeId(l.claim) && !l.posted);
const copyLine = (l) => ({ ...l, give: goods(l.give), want: goods(l.want) });
export const createTradeBook = () => ({ version: TRADES_VERSION, lines: {} });
export const copyLines = (lines) => Object.fromEntries(Object.entries(lines).map(([id, l]) => [id, copyLine(l)]));

export function validate(state, cmd) {
  const no = (reason) => ({ ok: false, reason });
  switch (cmd?.type) {
    case 'begin': return !validTradeId(cmd.id) || !lineFits(cmd.line) || !offerFits(cmd.line.give, cmd.line.want) ? no('거래 정보가 맞지 않습니다') : own(state.lines, cmd.id) ? no('이미 하고 있는 거래입니다') : { ok: true };
    case 'posted': return own(state.lines, cmd.id) && state.lines[cmd.id].side === 'post' ? { ok: true } : no('없는 거래입니다');
    case 'finish': return own(state.lines, cmd.id) ? { ok: true } : no('없는 거래입니다');
    case 'setTrades': return plain(cmd.lines) && Object.entries(cmd.lines).every(([id, l]) => validTradeId(id) && lineFits(l)) ? { ok: true } : no('거래 장부가 맞지 않습니다');
    default: return no('모르는 명령입니다');
  }
}
export function apply(state, cmd) {
  if (cmd.type === 'setTrades') return { version: TRADES_VERSION, lines: copyLines(cmd.lines) };
  const lines = copyLines(state.lines);
  if (cmd.type === 'begin') lines[cmd.id] = copyLine(cmd.line);
  else if (cmd.type === 'posted') lines[cmd.id].posted = true;
  else if (cmd.type === 'finish') delete lines[cmd.id];
  return { version: TRADES_VERSION, lines };
}
export const inverseOf = (state) => ({ type: 'setTrades', lines: copyLines(state.lines) });

export const serializeTrades = (s) => JSON.stringify({ format: 'trade-book', version: TRADES_VERSION, lines: s.lines });
export function parseTrades(text) {
  try {
    const d = JSON.parse(text);
    if (!plain(d) || d.format !== 'trade-book') return { ok: false, reason: '거래 장부의 형식이 다릅니다' };
    if (Number(d.version) > TRADES_VERSION) return { ok: false, newer: true, reason: '더 새로운 판에서 저장한 거래 장부라 읽을 수 없습니다' };
    if (d.version !== TRADES_VERSION || !plain(d.lines)) return { ok: false, reason: '거래 장부를 읽을 수 없습니다' };
    const good = Object.entries(d.lines).filter(([id, l]) => validTradeId(id) && lineFits(l));
    return { ok: true, state: { version: TRADES_VERSION, lines: copyLines(Object.fromEntries(good)) }, dropped: Object.keys(d.lines).length - good.length };
  } catch { return { ok: false, reason: '거래 장부를 읽을 수 없습니다' }; }
}
// 다른 기록의 저장기와 같은 규칙이다: 읽지 못한 것은 옆(:broken)에 남기고, 더 새로운 판은 덮어쓰지 않는다
export function createTradeSaver(storage, key = TRADES_KEY) {
  const newer = (text) => { try { const d = JSON.parse(text); return d?.format === 'trade-book' && Number(d.version) > TRADES_VERSION; } catch { return false; } };
  return {
    available: !!storage,
    load() {
      let text = null; try { text = storage.getItem(key); } catch { return { ok: false, reason: '거래 장부를 읽지 못했습니다' }; }
      if (text === null) return { ok: true, state: createTradeBook(), dropped: 0 };
      const r = parseTrades(text);
      if (r.ok ? !r.dropped : r.newer) return r;
      // 옆에 남긴 것을 확인했으면 읽힌 줄만으로 다시 시작한다. 남기지 못하면 시작하지 않는다(뺀 물건의 자취가 여기뿐이다)
      try {
        const spots = ['', 2, 3, 4, 5].map((n) => `${key}:broken${n}`);
        if (!spots.some((s) => storage.getItem(s) === text)) { const free = spots.find((s) => storage.getItem(s) === null); if (!free) return { ok: false, reason: '거래 장부를 읽을 수 없습니다' }; storage.setItem(free, text); }
        const state = r.ok ? r.state : createTradeBook(); storage.setItem(key, serializeTrades(state)); return { ok: true, state, dropped: r.dropped || 0, broken: true };
      } catch { return { ok: false, reason: '거래 장부를 읽을 수 없습니다' }; }
    },
    save(state) { try { const now = storage.getItem(key); if (now !== null && newer(now)) return false; storage.setItem(key, serializeTrades(state)); return true; } catch { return false; } },
  };
}

// ---- 차례 ----
// ledger.wrote(id): 이 번호가 내 기록에 이미 있는가(true, false, 모르면 null). saver: 위의 저장기. ledger.move(cmd) → { ok, done, reason }: 내 기록에 tradeOut·tradeBack·tradeIn 을 적는다(trade-bag.js). done 은 이미 적혀 있다는 뜻이고 된 것으로 본다.
// service: trade-service.js. lock(work): 장부를 고치는 동안 다른 탭을 기다리게 한다.
// 돌려주는 것: { state: 'open' | 'got' | 'given' | 'back' | 'wait' | 'no', reason, goods }
//   got 바꿀 것을 받았다, given 그냥 건넨 것을 친구가 받았다, back 물건이 돌아왔다, wait 결과를 아직 모른다(나중에 resume), no 시작하지 않았다
export function createTradeFlow({ saver, ledger, service, lock = (work) => work() }) {
  const book = (cmd) => { const r = saver.load(); if (!r.ok) return r; const v = validate(r.state, cmd); if (!v.ok) return v; return saver.save(apply(r.state, cmd)) ? { ok: true } : { ok: false, reason: '거래를 저장하지 못했습니다' }; };
  let broken = false; const lines = () => { const r = saver.load(); if (!r.ok || r.broken) broken = true; return r.ok ? r.state.lines : {}; };
  const move = async (cmd) => { const r = await ledger.move(cmd); return r.ok || r.done ? { ok: true } : r; };
  const settled = (r) => (r.ok ? null : { state: 'wait', reason: r.reason });
  const giving = (l) => (l.side === 'post' ? l.give : l.want), getting = (l) => (l.side === 'post' ? l.want : l.give);

  // 장부에 적고 내 기록에서 뺀다. 빼지 못했으면 시작하지 않은 것이다
  // 이미 적힌 번호면 시작하지 않는다: 끝난 거래를 낡은 목록으로 다시 받으면, 지난번에 뺀 것을 이번에 뺀 것으로 보고 돌려놓아 물건이 늘어난다
  async function start(id, line) {
    const had = ledger.wrote(id); if (had !== false) return { ok: false, reason: had ? '이미 한 거래입니다' : '기록을 읽지 못했습니다' };
    const began = book({ type: 'begin', id, line }); if (!began.ok) return began;
    const r = await pay(id, line);
    if (!r.ok) book({ type: 'finish', id });
    return r;
  }
  const pay = (id, line) => { const out = giving(line); return out ? move({ type: 'tradeOut', id, kind: out.id, n: out.n }) : Promise.resolve({ ok: true }); };
  // 끝난 것을 보고 넣거나 돌려놓는다. 저장하지 못하면 장부에 남겨 두고 다음에 다시 한다
  async function finish(id, line, trade) {
    const mine = line.side === 'post' ? trade.state === 'taken' : takenHere(trade, line.uid, line.claim), come = getting(line), out = giving(line);
    const step = mine ? come && { type: 'tradeIn', id, kind: come.id, n: come.n } : out && { type: 'tradeBack', id, kind: out.id };
    const wait = step ? settled(await move(step)) : null; if (wait) return wait;
    return settled(book({ type: 'finish', id })) || (mine ? { state: come ? 'got' : 'given', goods: come || out } : { state: 'back', goods: out, side: line.side, by: trade.by });
  }
  const attempt = async (work) => { try { return await work(); } catch (error) { return { state: 'wait', reason: error?.message || '', error }; } };
  // 장부의 한 줄을 이어 한다. 내놓기는 올라간 것을 보지 못했으면 거둔다(번호를 막고 물건을 돌려받는다)
  const carry = (id, line, mark = line.mark, stop = false) => attempt(async () => {
    if (line.uid !== service.uid) return { state: 'wait', reason: '다른 계정으로 한 거래입니다' };
    // 장부에 적은 바로 뒤에 닫혔으면 아직 빼지 않았을 수 있다. 빼기를 먼저 확인한다(이미 뺐으면 그대로다). 가진 수가 모자라면 서버에 간 적이 없는 것이다
    // 서버에 올라간 것을 보았으면 뺀 것이 확실하다
    const paid = line.posted ? { ok: true } : await pay(id, line); if (!paid.ok) return paid.short ? settled(book({ type: 'finish', id })) || { state: 'no', reason: paid.reason } : settled(paid);
    if (line.side === 'take') return finish(id, line, await service.take(line.room, id, mark, line.claim));
    let trade = stop || !line.posted ? null : await service.get(line.room, id);
    if (!line.posted && !stop) { const seen = await service.look(line.room, id); if (seen?.state === 'open') { const r = book({ type: 'posted', id }); return settled(r) || { state: 'open' }; } trade = seen; }
    if (stop || !trade) trade = await service.cancel(line.room, id, { ...line, mark });
    return trade.state === 'open' ? { state: 'open' } : finish(id, line, trade);
  });
  return {
    lines,
    broken: () => broken, // 읽지 못한 장부를 만났는가(화면이 한 번 알린다)
    // to: 받을 사람(비우면 회원 누구나)
    post: (room, mark, give, want, to = '') => lock(async () => {
      const id = service.newId(room), line = { room, uid: service.uid, side: 'post', mark, give: goods(give), want: goods(want), claim: '', posted: false };
      const r = await start(id, line); if (!r.ok) return { state: 'no', reason: r.reason };
      const up = await attempt(async () => ({ trade: await service.post(room, id, { ...line, to }) }));
      if (!up.trade) return { id, ...(await carry(id, line, mark, true)), failed: up.reason };
      return up.trade.state === 'open' ? { id, ...(settled(book({ type: 'posted', id })) || { state: 'open' }) } : { id, ...(await finish(id, line, up.trade)) };
    }),
    take: (room, mark, trade) => lock(async () => {
      if (!forMe(trade, service.uid)) return { state: 'no', reason: trade.uid === service.uid ? '내가 내놓은 것입니다' : '다른 친구에게 건넨 것입니다' }; // 서버가 늘 거절하므로 시작하면 끝나지 않는다
      const line = { room, uid: service.uid, side: 'take', mark, give: goods(trade.give), want: goods(trade.want), claim: service.newClaim(room), posted: false };
      const r = await start(trade.id, line); if (!r.ok) return { state: 'no', reason: r.reason };
      return { id: trade.id, ...(await carry(trade.id, line)) };
    }),
    // 내가 내놓은 것을 거둔다
    cancel: (id, mark) => lock(async () => { const line = lines()[id]; return line?.side === 'post' ? { id, ...(await carry(id, line, mark, true)) } : { state: 'no', reason: '없는 거래입니다' }; }),
    // 남은 것을 모두 이어 한다(쉼터를 열 때, 다시 이어졌을 때, 목록에서 내 것이 빠졌을 때). markIn(room): 그 쉼터에서 지금 내 표식(모르면 null)
    resume: (only = null, markIn = () => null) => lock(async () => {
      const out = [];
      for (const [id, line] of Object.entries(lines())) if (line.uid === service.uid && (!only || only.includes(id))) out.push({ id, line, ...(await carry(id, line, markIn(line.room) || line.mark)) });
      return out;
    }),
  };
}
