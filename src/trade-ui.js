// 공동 쉼터의 거래판(2026-12-24, 15단계의 셋째 묶음). 가진 것을 내놓고, 친구가 내놓은 것을 받는다. 창은 장터와 같은 틀이다(stall-style.js).
// 물건을 빼고 넣는 차례는 trade-book.js 가 지킨다. 여기서는 고르고 보이고 알리기만 한다. three.js 를 부르지 않는다
import { HOME_PRICE_IDS } from './market.js';
import { TRADE_MAX, forMe } from './trade.js';
import { TRADE_OPEN } from './trade-service.js';
import { goodsText, tradeInfo } from './trade-bag.js';
import { MARK_LABELS } from './shelter-state.js';
import { josa } from './neighbor-talk.js';
import { el, createShelf } from './shelf-ui.js';
import { STALL_STYLE } from './stall-style.js';

const SETTLE = 350, RETRY = 15000; // SETTLE: 화면이 바뀐 뒤 손가락을 받지 않는 시간. RETRY: 끝을 확인하지 못한 거래를 다시 물어보는 간격(밀리초)
const COAT = { tree: '#6fae5c', wind: '#5fb4dc', star: '#e0b92e', moon: '#9a8fd8' };
const FRAME = `
  .life-panel{position:fixed;margin:auto;color:#4a2f1b;font:inherit;overflow:auto}
  .life-panel::backdrop{background:#2b1a0c66}
  body.canvas-ui .life-panel{opacity:0}
  body.canvas-ui .life-panel::backdrop{background:transparent}
  .trade-list .market-crate{height:138px}
  .trade-list .bench-needs{height:18px;margin-top:0}.trade-list .bench-need{line-height:18px}.life-panel .trade-list .market-crate{padding-bottom:6px}
  .life-panel .trade-ask{grid-template-columns:minmax(0,1fr) 34px minmax(0,1fr)}
  .life-panel .trade-ask .market-crate{grid-column:auto;grid-row:auto;height:138px}
  .life-panel .trade-ask .market-plank{grid-column:1/-1;grid-row:auto}
  .trade-swap{align-self:center;text-align:center;font-size:24px;line-height:1;color:#ffe9b0}
  .life-panel .trade-solo{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) minmax(0,1fr)}
  .life-panel .trade-solo .market-crate{grid-column:2}
  @media(max-width:350px){.trade-list .market-crate{height:124px}.life-panel .trade-ask .market-crate{height:116px}.trade-list .market-crate strong{font-size:12px;letter-spacing:-.4px}}
  @media(max-height:480px) and (orientation:landscape){.trade-list .market-crate{height:112px}.life-panel .trade-ask{grid-template-columns:minmax(0,1fr) 34px minmax(0,1fr) minmax(0,1.6fr)}.life-panel .trade-solo{grid-template-columns:1fr minmax(0,1.2fr) minmax(0,1.6fr)}.life-panel .trade-ask :is(.market-crate,.trade-swap){grid-row:1/3;height:112px}.life-panel .trade-ask .trade-swap{height:auto}.life-panel .trade-list.market-shelf .market-plank{grid-column:span 2;align-self:center}.life-panel .trade-ask .market-plank{grid-column:-2/-1}}
`;

// flow: trade-book.js 의 차례, bag: trade-bag.js, service: trade-service.js(체험에서는 흉내), notice: 쉼터의 알림 한 줄, alive: 이 쉼터의 회원이고 이어져 있는가
export function createTrading({ uid, room, mark, trial = false, members = () => ({}), service, bag, flow, notice = () => {}, connected = () => true, thumb = () => null, onChange = () => {} }) {
  let trades = [], online = false, refused = false, stop = null, retry = 0, acting = false, settling = null, lost = false, round = 0, frame = 0, tried = new Set(), quiet = 0, tab = 'board', painting = null, repaint = null, note = '', checked = false, watching = false;
  const owed = new Set(), asked = new Map(), WAITING = '연결을 기다리고 있습니다.'; // owed: 끝을 확인하지 못한 거래, asked: 내가 거두거나 올리려다 답을 못 받은 것
  const { artOf } = createShelf(thumb);
  const sheet = el('style'); sheet.textContent = STALL_STYLE + FRAME; document.head.append(sheet);
  const dialog = el('dialog', null, 'life-panel'); dialog.id = 'trade-panel'; dialog.dataset.panel = 'market'; dialog.setAttribute('aria-labelledby', 'trade-heading'); document.body.append(dialog);
  dialog.addEventListener('close', () => { painting = null; frame++; onChange(); if (document.activeElement === document.body) document.getElementById('trade')?.focus({ preventScroll: true }); }); // 단추 줄이 새로 그려졌으면 초점이 돌아갈 곳을 찾아 준다
  const named = (id) => { const m = Object.entries(members()).find(([, who]) => who === id)?.[0]; return m ? MARK_LABELS[m] : '떠난 친구'; }, whose = (trade) => named(trade.uid);
  const friends = () => Object.entries(members()).filter(([, who]) => who !== uid);
  const strangers = () => Object.values(flow.lines()).some((l) => l.uid !== uid);
  const ownLines = () => Object.entries(flow.lines()).filter(([, l]) => l.uid === uid), mine = () => ownLines().filter(([, l]) => l.side === 'post' && l.room === room);

  // 거래 하나가 끝났을 때의 한 줄
  function told(r) {
    if (r.state === 'got') return `${josa(goodsText(r.goods), '을', '를')} 받았습니다.`;
    if (r.state === 'given') return `친구가 ${josa(goodsText(r.goods), '을', '를')} 받았습니다.`;
    if (r.state === 'back') return (r.side === 'take' ? (r.by === uid ? '다른 기기에서 이미 받았습니다. ' : r.by ? '다른 친구가 먼저 받았습니다. ' : '친구가 거두었습니다. ') : '') + (r.goods ? `${josa(goodsText(r.goods), '이', '가')} 돌아왔습니다.` : r.side === 'take' ? '' : '이미 끝난 거래입니다.');
    if (r.state === 'wait') return '아직 확인하지 못했습니다. 이어지면 다시 확인합니다.';
    return r.reason || '거래하지 못했습니다.';
  }
  // 끝을 확인하지 못한 것을 이어 한다. ids 를 주지 않으면 내 것 모두. 확인하지 못한 번호는 owed 에 남아 RETRY 마다 다시 한다
  function settle(ids = ownLines().map(([id]) => id)) {
    for (const id of ids) owed.add(id);
    if (acting || settling || !owed.size || !connected()) { plan(); return settling || Promise.resolve(); }
    settling = resume([...owed]).finally(() => { settling = null; if ([...owed].some((id) => !tried.has(id))) settle([]); else plan(); paint(); onChange(); });
    return settling;
  }
  async function resume(ids) {
    tried = new Set(ids); let done;
    try { done = await flow.resume(ids, (r) => (r === room ? mark() : null)); } catch { return; } // 장부에 남아 있으므로 다음에 다시 한다
    for (const id of ids) { const r = done.find((d) => d.id === id); if (r?.state !== 'wait') owed.delete(id); }
    const ended = done.filter((r) => ['got', 'given', 'back', 'no'].includes(r.state)), open = done.find((r) => r.state === 'open' && asked.has(r.id));
    const text = ended.length ? told(ended[ended.length - 1]) + (ended.length > 1 ? ` 다른 거래 ${ended.length - 1}개도 끝났습니다.` : '') : open ? (asked.get(open.id) === 'cancel' ? '거두지 못했습니다. 아직 좌판에 있습니다.' : '좌판에 올렸습니다.') : '';
    for (const r of done) if (r.state !== 'wait') asked.delete(r.id);
    if (text) say(text);
  }
  function plan() { clearTimeout(retry); retry = 0; if (watching && (owed.size || (lost && !refused))) retry = setTimeout(() => { if (document.hidden) { plan(); return; } if (lost && !refused) listen(); settle([]); }, RETRY); }
  // 내 거래의 응답을 기다리는 동안에는 다시 그리지 않는다(내가 받은 것이 목록에서 먼저 빠져 남이 받은 것처럼 보인다)
  const paint = () => { if (!acting) painting?.(); };
  const say = (text) => { note = text; if (dialog.open) paint(); else notice(text); };

  // 목록을 듣는다. Firestore 의 듣기는 오류가 나면 끝나므로 lost 로 적어 두고 다시 건다(창을 열 때, 다시 읽을 때, 거절이 아니면 RETRY 마다)
  function listen() {
    stop?.(); stop = null; lost = false; const turn = ++round;
    stop = service.watch(room, (list) => {
      if (turn !== round) return; trades = list; const open = new Set(list.map((t) => t.id)), gone = ownLines().filter(([id, l]) => l.side === 'post' && l.room === room && l.posted && !open.has(id)).map(([id]) => id);
      if (!checked) { checked = true; if (flow.broken()) say('거래 기록 일부를 읽지 못했습니다.'); else if (strangers()) say('다른 계정으로 한 거래가 남아 있습니다.'); settle(); } else if (gone.length) settle(gone);
      paint(); onChange();
    }, (on, error) => {
      if (turn !== round) return; const was = JSON.stringify([online, refused, lost]); online = on; if (on) refused = false; else if (error) { refused = error.code === 'permission-denied'; lost = true; }
      if (was === JSON.stringify([online, refused, lost])) return;
      if (on && note === WAITING) note = ''; if (on && checked && owed.size) settle([]); else plan(); paint(); onChange();
    });
  }
  function start() { if (watching) return; watching = true; listen(); }
  function again() { if (watching && lost) listen(); }
  function end() { watching = false; round++; stop?.(); stop = null; clearTimeout(retry); if (dialog.open) dialog.close(); }

  function open() {
    note = ''; tab = 'board'; const turn = ++frame; dialog.replaceChildren(); again();
    const heading = el('h2', trial ? '나눔 좌판 (체험)' : '나눔 좌판'), body = el('div', null, 'market-body'), tabs = el('div', null, 'market-tabs'), board = el('p', null, 'market-board'), list = el('div'), status = el('p', null, 'market-note'), close = el('button', '닫기', 'life-close');
    heading.id = 'trade-heading'; close.type = 'button'; close.addEventListener('click', () => dialog.close()); status.setAttribute('role', 'status'); board.setAttribute('aria-live', 'polite'); list.id = 'trade-list'; board.id = 'trade-board'; status.id = 'trade-note';
    body.append(tabs, board, list, status); dialog.append(heading, body, close);
    const btn = (kids, run, cls, act) => { const b = el('button', null, cls); b.type = 'button'; b.append(...kids); if (act) b.dataset.act = act; b.addEventListener('click', (e) => { if (acting || (e.detail && performance.now() < quiet)) return; run(b); }); return b; };
    const crate = ({ art, badge, name, small, extra, sayAs, off = false }, run) => { const b = run ? btn([], run, 'market-crate') : el('div', null, 'market-crate'); b.append(art, ...(badge ? [el('span', badge, 'market-tag bench-tag')] : []), el('strong', name)); if (extra) b.append(extra); else if (small) b.append(el('small', small)); if (sayAs) b.setAttribute('aria-label', sayAs); if (off) b.disabled = true; return b; };
    const plank = (text, run, act) => btn([el('span', text)], run, 'market-plank', act);
    const gift = () => { const e = el('span', '♥', 'market-art'); e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'display:grid;place-content:center;font-size:34px;color:#ffe9b0'; return e; };
    // 표식 빛깔의 옷을 입은 친구(누구나는 셋)
    const figure = (m) => { const e = el('span', null, 'market-art'), one = (ctx, x, y, k, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y + 17 * k, 15 * k, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f3c9a0'; ctx.beginPath(); ctx.arc(x, y - 7 * k, 10 * k, 0, 7); ctx.fill(); ctx.fillStyle = '#5a3820'; ctx.beginPath(); ctx.arc(x, y - 9 * k, 10.5 * k, Math.PI, 0); ctx.closePath(); ctx.fill(); }; e.setAttribute('aria-hidden', 'true'); e.paint = (ctx, r) => { const x = r.left + r.width / 2, y = r.top + r.height / 2; if (m) one(ctx, x, y, 1.25, COAT[m]); else { one(ctx, x - 18, y - 4, 0.8, COAT.wind); one(ctx, x + 18, y - 4, 0.8, COAT.star); one(ctx, x, y + 5, 0.95, COAT.tree); } }; return e; };
    let key = '';
    // sign: 화면에 보이는 것이 그대로면 다시 만들지 않는다(목록이 새로 와도 누르던 단추가 남는다)
    const show = (text, kids, view, { sign = '', focus = false } = {}) => {
      status.textContent = note; if (sign && sign === key) return; const held = !focus && list.contains(document.activeElement) ? document.activeElement.dataset.trade || 'any' : ''; key = sign; board.textContent = text; list.className = 'market-list trade-list ' + view; list.replaceChildren(...kids); list.scrollTop = 0; quiet = performance.now() + SETTLE;
      tabs.replaceChildren(...[['board', '좌판'], ['offer', '내놓기']].map(([id, label]) => { const b = plank(label, () => { tab = id; note = ''; key = ''; draw(true); }); b.dataset.tab = id; b.setAttribute('aria-pressed', String(tab === id)); return b; }));
      if (focus || held) (list.querySelector(`[data-trade="${held}"]`) || list.querySelector('button:not(:disabled)') || tabs.querySelector('[aria-pressed=true]')).focus({ preventScroll: true });
    };
    const lock = () => { for (const b of body.querySelectorAll('button')) b.disabled = true; status.textContent = '확인하는 중입니다.'; };
    // 서버로 가는 일 하나. 뒤에서 하던 확인이 있으면 끝난 뒤에 한다. 그사이 창을 닫거나 다시 열었으면 결과만 알린다
    async function act(what, run) {
      if (acting) return; if (!connected() || !online) { note = WAITING; status.textContent = note; return; }
      acting = true; lock(); let r;
      try { if (settling) await settling; r = await run(); } catch { r = { state: 'wait' }; } finally { acting = false; }
      if (r.state === 'wait') { for (const [id, l] of ownLines()) if (id === r.id || l.side === 'take' || !l.posted) owed.add(id); if (r.id && what !== 'take') asked.set(r.id, what); }
      note = r.state === 'open' ? '좌판에 올렸습니다. 친구가 받으면 알려 드립니다.' : told(r) + (r.failed && r.state === 'back' ? ' 다시 올려 주세요.' : '');
      if (!dialog.open) notice(note); else if (turn === frame) { tab = 'board'; key = ''; draw(true); } else repaint?.();
      if (r.state === 'wait') plan(); else if (owed.size) settle([]); onChange();
    }
    const wantRow = (t) => { const row = el('span', null, 'bench-needs'), chip = el('span', null, 'bench-need'); if (t.want) chip.append(el('span', '↔'), artOf(t.want.id, true), el('span', String(t.want.n))); else chip.append(el('span', '그냥 드려요')); row.append(chip); return row; };
    const words = (t) => `${goodsText(t.give)}, ${t.want ? `바라는 것 ${goodsText(t.want)}` : '그냥 드려요'}`;
    const shut = (focus) => { if (!refused && online) return false; show(refused ? '좌판을 열지 못했습니다.' : lost ? '좌판이 끊겼습니다. 곧 다시 잇습니다.' : '친구들의 좌판을 보고 있습니다.', [], 'market-shelf', { sign: `off${refused}${lost}`, focus }); return true; };
    function boardTab(focus) {
      painting = () => boardTab(false);
      if (shut(focus)) return;
      const others = trades.filter((t) => forMe(t, uid)), own = trades.filter((t) => t.uid === uid), kids = [...others, ...own].map((t) => { const me = t.uid === uid, who = me ? (t.to ? `${named(t.to)}에게` : '내 것') : whose(t); const b = crate({ art: artOf(t.give.id), badge: who, name: goodsText(t.give), extra: wantRow(t), sayAs: `${who}, ${words(t)}` }, () => one(t)); b.dataset.trade = t.id; return b; });
      show(others.length ? '친구들이 내놓은 것입니다.' : '아직 친구가 내놓은 것이 없습니다.', kids, 'market-shelf', { sign: 'board' + JSON.stringify([...others, ...own].map((t) => [t.id, t.uid === uid || whose(t)])), focus });
    }
    // 거래 하나: 받는 것과 주는 것을 나란히 보이고 한 번 더 묻는다
    const pair = (left, right) => (right ? [crate({ art: artOf(left.id), badge: '받기', name: goodsText(left) }), el('span', '↔', 'trade-swap'), crate({ art: artOf(right.id), badge: '주기', name: goodsText(right) })] : [crate({ art: artOf(left.id), name: goodsText(left) })]);
    const back = (text = '그만두기') => plank(text, () => { note = ''; key = ''; draw(true); }, 'back');
    function one(t) {
      note = ''; const me = t.uid === uid, have = t.want ? bag.have()[t.want.id] || 0 : 0, short = !me && t.want && have < t.want.n;
      painting = () => { if (!trades.some((x) => x.id === t.id)) { note = note || '이미 끝난 거래입니다.'; key = ''; boardTab(true); } else status.textContent = note; };
      if (me) { const line = flow.lines()[t.id]; if (!line) note = '다른 기기에서 내놓은 것입니다. 그 기기에서 거둘 수 있습니다.'; show('내가 내놓은 것입니다.', [...(t.want ? pair(t.want, t.give) : pair(t.give)), ...(line ? [plank('거두기', () => act('cancel', () => flow.cancel(t.id, mark())), 'cancel')] : []), back('돌아가기')], 'market-ask trade-ask' + (t.want ? '' : ' trade-solo'), { focus: true }); return; }
      if (short) note = !bag.knows(t.want.id) ? '기록을 읽지 못했습니다. 화면을 새로 고쳐 주세요.' : `${tradeInfo(t.want.id).label} ${t.want.n - have}${tradeInfo(t.want.id).unit} 모자랍니다.`;
      const yes = plank(t.want ? '바꾸기' : '받기', () => act('take', () => flow.take(room, mark(), t)), 'buy'); yes.disabled = !!short; yes.setAttribute('aria-label', t.want ? `바꾸기, ${goodsText(t.give)} 받고 ${goodsText(t.want)} 주기` : `받기, ${goodsText(t.give)}`);
      show(t.want ? `${whose(t)}의 것과 바꿀까요?` : `${josa(whose(t), '이', '가')} 그냥 드려요.`, [...pair(t.give, t.want), yes, back()], 'market-ask trade-ask' + (t.want ? '' : ' trade-solo'), { focus: true });
    }
    // 내놓기: 줄 것 → 몇 개 → 바라는 것 → 몇 개 → 확인
    function offerTab(focus) {
      painting = () => offerTab(false); if (shut(focus)) return; painting = () => { status.textContent = note; };
      if (mine().length >= TRADE_OPEN) { show(`한 번에 ${TRADE_OPEN}개까지 내놓습니다.`, [], 'market-shelf', { focus }); return; }
      const have = bag.have(), kids = HOME_PRICE_IDS.filter((id) => have[id]).map((id) => { const { label, unit } = tradeInfo(id), b = crate({ art: artOf(id), name: label, small: `${have[id]}${unit}`, sayAs: `${label}, 가진 것 ${have[id]}${unit}` }, () => count(id, have[id], '내놓을까요', (n) => choose({ id, n }))); b.dataset.give = id; return b; });
      const blind = !bag.knows(); if (blind && kids.length) note = '기록 일부를 읽지 못했습니다.';
      show(kids.length ? '무엇을 내놓을까요?' : blind ? '기록을 읽지 못했습니다. 화면을 새로 고쳐 주세요.' : '내놓을 것이 없습니다. 마을에서 모아 오세요.', kids, 'market-shelf', { focus });
    }
    function count(id, most, ask, next) {
      const { label, unit } = tradeInfo(id), top = Math.min(most, TRADE_MAX), counts = [...new Set([1, 3, 5, 10, ...(most < Infinity ? [top] : [20])])].filter((n) => n <= top).sort((a, b) => a - b); note = '';
      show(`${label}, 몇 ${unit} ${ask}?`, [...counts.map((n) => { const b = crate({ art: artOf(id), name: `${n}${unit}`, small: n === most && n > 1 ? '모두' : label, sayAs: `${label} ${n}${unit}` }, () => next(n)); b.dataset.count = n; return b; }), back()], 'market-shelf', { focus: true });
    }
    function choose(give) {
      const free = crate({ art: gift(), name: '그냥 주기', small: '바라는 것 없음' }, () => whom(give)); free.dataset.want = 'none';
      show('무엇과 바꿀까요?', [free, ...HOME_PRICE_IDS.filter((id) => id !== give.id).map((id) => { const b = crate({ art: artOf(id), name: tradeInfo(id).label, small: '바라는 것' }, () => count(id, Infinity, '받을까요', (n) => confirm(give, { id, n }))); b.dataset.want = id; return b; }), back()], 'market-shelf', { focus: true });
    }
    // 그냥 줄 때는 받을 친구를 고를 수 있다. 친구가 하나면 묻지 않는다
    function whom(give) {
      const list = friends(); if (list.length < 2) { confirm(give, null); return; }
      show('누구에게 줄까요?', [['', '누구나', ''], ...list.map(([m, who]) => [who, MARK_LABELS[m], m])].map(([to, name, m]) => { const b = crate({ art: figure(m), name, small: to ? '이 친구만' : '먼저 받는 친구' }, () => confirm(give, null, to)); b.dataset.to = m || 'any'; return b; }).concat(back()), 'market-shelf', { focus: true });
    }
    function confirm(give, want, to = '') {
      show(want ? '이렇게 바꿀까요?' : to ? `${named(to)}에게 줄까요?` : '친구에게 그냥 줄까요?', [...(want ? pair(want, give) : pair(give)), plank('내놓기', () => act('post', () => flow.post(room, mark(), give, want, to)), 'buy'), back()], 'market-ask trade-ask' + (want ? '' : ' trade-solo'), { focus: true });
    }
    function draw(focus = false) { if (tab === 'board') boardTab(focus); else offerTab(focus); }
    dialog.showModal(); draw(true); repaint = () => { key = ''; draw(false); }; if (acting) lock(); onChange();
  }
  return { start, end, open, settle, again, get open_() { return dialog.open; }, get trades() { return trades; }, get online() { return online; }, get refused() { return refused; }, get busy() { return acting || !!settling; }, get owed() { return owed.size; }, flow, bag };
}
