// 느티 장터의 화면(2026-12-24, 15단계). 좌판 앞에서 가진 것을 팔고 그날 나온 물건을 산다. 규칙과 값은 market.js 에 있다.
// 파는 것은 그것이 적힌 기록(농사, 채집, 농원, 섬, 그늘숲)에, 사는 것은 농사 기록에 명령 하나로 적는다. three.js 를 부르지 않는다
import { BIG_IDS, COIN, SELL_MAX, WANTED_TIMES, balance, buyCheck, costOf, goodCount, priceOf, stallOn, thanksReady, wantedOn } from './market.js';
import { GIFT_ORDER, giftInfo, giftKind } from './neighbors.js';
import { careLeft } from './care.js';
import { isleLeft } from './isle.js';
import { woodLeft } from './wood.js';
import { huntLeft } from './hunt.js';
import { cropLeft, fishLeft, caughtFrom } from './farming.js';
import { availableFound, placedFound, kstSlot } from './gathering.js';
import { PARTS } from './parts.js';
import { josa } from './neighbor-talk.js';
import { el, createShelf } from './shelf-ui.js';
import { coins as coinPile } from './market-art.js';
import { onceEach } from './windows.js';

const SETTLE = 350; // 화면이 바뀐 뒤 손가락을 받지 않는 시간(밀리초). 잇달아 누른 손가락이 막 나온 단추로 팔거나 사지 않게 한다
export function createMarket({ store, farm, gathering, fishing, care = null, dock = null, thicket = null, deepwood = null, ui, panel, thumb = () => null, canUse = () => true, saveNow = () => true, atStall = () => true, sound = null, haptics = null, now: clock = () => new Date() }) {
  let now = clock, busy = false, quiet = 0, tab = 'sell';
  const today = () => kstSlot(now()).day;
  const farmState = () => farm.store.state, gatherState = () => gathering?.store?.state, careState = () => care?.store?.state, isleState = () => dock?.store?.state, woodState = () => thicket?.state, huntState = () => deepwood?.state;
  const outside = () => [gatherState(), careState(), isleState(), woodState(), huntState()]; // 농사 기록 밖에서 잎전을 받는 기록들
  const caught = () => caughtFrom(fishing?.store?.state?.log);
  const coins = () => balance(farmState(), ...outside()), purse = () => outside().reduce((sum, r) => sum + (r?.earned || 0), 0); // purse: 농사 기록 밖에서 받은 잎전
  const refresh = () => { for (const r of [farm, gathering, care, dock, thicket, deepwood]) r?.refreshFromStorage?.(); };
  // 팔 수 있는 것: [{ id, have, price }]. 집에 놓아 둔 것은 세지 않는다
  function sellables() {
    const found = availableFound(store.state, gatherState()), fish = caught(), day = today();
    return GIFT_ORDER.map((id) => { const kind = giftKind(id); return { id, price: priceOf(id, day), have: kind === 'found' ? found[id] : kind === 'care' ? careLeft(careState(), id) : kind === 'isle' ? (dock ? isleLeft(isleState(), id) : 0) : kind === 'wood' ? (thicket ? woodLeft(woodState(), id) : 0) : kind === 'hunt' ? (deepwood ? huntLeft(huntState(), id) : 0) : kind === 'crop' ? cropLeft(farmState(), id) : fishLeft(farmState(), fish, id) }; }).filter((x) => x.have >= 1);
  }
  const unsaved = (r) => (r.saved === false ? ' 이 브라우저에서는 저장되지 않아 이번 접속 동안만 남습니다.' : '');
  // 하는 동안 다시 누르지 못하게 하고, 두 기록을 다시 읽은 뒤 명령 하나를 적는다
  async function act(run) {
    if (busy || !canUse() || !atStall()) return { ok: false, reason: '장터 앞에서 할 수 있습니다' };
    busy = true;
    try { refresh(); return await run(); } catch { return { ok: false, reason: '장터 기록을 저장하지 못했습니다. 다시 해 주세요' }; } finally { busy = false; }
  }
  // 값은 화면을 그린 날(day)로 셈한다. 창을 연 채 날이 바뀌면 적지 않고 다시 그린다
  const sell = (id, n, day = today()) => act(async () => {
    if (day !== today()) return { ok: false, turned: true, reason: '날이 바뀌어 값이 달라졌습니다' };
    const kind = giftKind(id), price = priceOf(id, day) * n;
    // 주운 것은 집에 놓아 둔 것을 빼고 센다. 집을 저장하지 못하면(더 새로운 판, 저장 공간) 화면의 집과 저장된 집이 달라 놓아 둔 것까지 팔 수 있으므로 팔지 않는다(작업대와 같다)
    if (kind === 'found' && !saveNow()) return { ok: false, reason: '집을 저장하지 못해 주운 것을 팔 수 없습니다' };
    const r = kind === 'found' ? await gathering.give({ type: 'sell', id, n, day, placed: placedFound(store.state) }, '팔지')
      : ['care', 'isle', 'wood', 'hunt'].includes(kind) ? await { care, isle: dock, wood: thicket, hunt: deepwood }[kind].give({ type: 'sell', id, n, day })
      : await farm.give(kind === 'fish' ? { type: 'sell', id, n, day, caught: caught() } : { type: 'sell', id, n, day });
    return r.ok ? { ...r, coins: price } : r;
  });
  const buy = (item, day = today()) => act(async () => (day !== today() ? { ok: false, turned: true, reason: '날이 바뀌어 좌판이 달라졌습니다' } : farm.give({ type: 'buy', item, day, purse: purse() })));

  // ---- 화면: 좌판 앞. 물건은 궤짝에 담겨 있고 값은 꼬리표에 적혀 있다(그림은 market-art.js 와 canvas-skins.js) ----
  const { artOf } = createShelf(thumb);
  function open() {
    const body = panel('느티 장터', '', 'market', '나가기'); if (!body) return;
    refresh();
    const wallet = body.previousElementSibling, status = el('p'), tabs = el('div', null, 'market-tabs'), board = el('p', null, 'market-board'), list = el('div'); onceEach(list); // 판 자리에 온 다음 물건을 이어 누르지 않는다
    body.className = 'market-body'; wallet.id = 'market-coins'; wallet.setAttribute('role', 'img'); status.id = 'market-note'; status.className = 'market-note'; status.setAttribute('role', 'status'); board.id = 'market-board'; list.id = 'market-list';
    body.append(tabs, board, list, status);
    const btn = (kids, run, cls) => { const b = el('button', null, cls); b.type = 'button'; b.append(...kids); b.addEventListener('click', (e) => { if (busy || (e.detail && performance.now() < quiet)) return; run(); }); return b; };
    // 궤짝 하나: 그림, 값 꼬리표, 이름, 아래의 작은 글. 읽어 주기 기능에는 say 를 읽힌다
    const crate = ({ art, price, name, small, say, hot = false }, run) => { const t = el('span', String(price), 'market-tag'); if (hot) t.dataset.hot = ''; const b = btn([art, t, el('strong', name), el('small', small)], run, 'market-crate'); if (hot) b.dataset.hot = ''; b.setAttribute('aria-label', say); return b; };
    const alive = () => list.isConnected;
    const show = (text, kids, focus, view) => {
      const have = coins(); wallet.textContent = String(have); wallet.setAttribute('aria-label', `가진 ${COIN} ${have}개`); board.textContent = text; list.className = 'market-list ' + view; list.replaceChildren(...kids); list.scrollTop = 0; quiet = performance.now() + SETTLE;
      if (focus) (list.querySelector('button:not(:disabled)') || tabs.querySelector('[aria-pressed=true]'))?.focus({ preventScroll: true });
    };
    const done = (r, text) => {
      if (r.ok) { sound?.('pick'); haptics?.pulse(8); }
      if (!alive()) { ui.toast(r.ok ? text : r.reason, r.ok ? undefined : 'error'); return; }
      status.textContent = r.ok ? text + unsaved(r) : r.reason; draw(true);
    };
    const lock = () => { for (const b of list.querySelectorAll('button')) b.disabled = true; };
    const back = () => { const b = btn([el('span', '그만두기')], () => { status.textContent = ''; draw(true); }, 'market-plank'); b.dataset.act = 'back'; return b; };
    function draw(focus = false) {
      tabs.replaceChildren(...[['sell', '팔기'], ['buy', '사기'], ['big', '큰 물건']].map(([id, label]) => { const b = btn([el('span', label)], () => { tab = id; status.textContent = ''; draw(); tabs.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); }, 'market-plank'); b.dataset.tab = id; b.setAttribute('aria-pressed', String(tab === id)); return b; }));
      if (tab === 'sell') sellTab(focus); else buyTab(focus, tab === 'big');
    }
    function sellTab(focus) {
      const day = today(), wanted = wantedOn(day), rows = sellables();
      const kids = rows.map(({ id, have, price }) => {
        const info = giftInfo(id), hot = wanted.includes(id), b = crate({ art: artOf(id), price, name: info.label, small: hot ? `${WANTED_TIMES}배 값 · ${have}${info.unit}` : `${have}${info.unit}`, hot, say: `${info.label}, 하나에 ${COIN} ${price}개, 가진 것 ${have}${info.unit}${hot ? `, 오늘 ${WANTED_TIMES}배` : ''}` }, () => sellOne(id, day)); b.dataset.sell = id; return b;
      });
      show(`오늘은 ${WANTED_TIMES}배! ${wanted.map((id) => giftInfo(id).label).join(', ')}`, kids.length ? kids : [el('p', '팔 것이 없습니다. 거두고 줍고 낚아 오세요.')], focus, 'market-shelf');
    }
    function sellOne(id, day) {
      const row = sellables().find((x) => x.id === id); if (!row) { draw(true); return; }
      const info = giftInfo(id), { price } = row, have = Math.min(row.have, SELL_MAX), counts = [...new Set([1, 5, have])].filter((n) => n <= have).sort((a, b) => a - b);
      status.textContent = '판 것은 돌려받지 않습니다.';
      const kids = counts.map((n) => {
        const pile = el('span', null, 'market-art'), name = n === have && n > 1 ? `모두 (${n}${info.unit})` : `${n}${info.unit}`; pile.setAttribute('aria-hidden', 'true'); pile.paint = (ctx, r) => coinPile(ctx, r.left + r.width / 2, r.bottom - 10, Math.min(13, r.width / 7), price * n);
        const b = crate({ art: pile, price: price * n, name, small: '팔기', say: `${info.label} ${name} 팔기, ${COIN} ${price * n}개` }, async () => { lock(); const r = await sell(id, n, day); done(r, `${info.label} ${n}${info.unit}, ${COIN} ${r.coins}개를 받았습니다.`); }); b.dataset.count = n; return b;
      });
      show(`${info.label}, 몇 ${info.unit} 팔까요?`, [...kids, back()], true, 'market-big');
    }
    // big: 늘 있는 큰 물건. 아니면 오늘 나온 셋
    function buyTab(focus, big = false) {
      const day = today();
      const kids = (big ? BIG_IDS : stallOn(day)).map((item) => {
        const check = buyCheck(farmState(), item, day, purse()), have = goodCount(farmState(), item), label = PARTS[item].label;
        const b = crate({ art: artOf(item), price: costOf(item), name: label, small: check.ok ? (have ? `가진 것 ${have}개` : '새 물건') : `${COIN} ${check.short || 0}개 모자람`, say: `${label}, ${COIN} ${costOf(item)}개, 가진 것 ${have}개${check.ok ? '' : `, ${check.reason}`}` }, () => buyOne(item, day)); b.disabled = !check.ok; b.dataset.buy = item; return b;
      });
      show(big ? '큰 물건. 늘 여기 있습니다.' : '오늘의 물건. 날마다 바뀝니다.', kids, focus, big ? 'market-shelf' : 'market-big');
    }
    function buyOne(item, day) {
      const label = PARTS[item].label; status.textContent = '';
      const look = el('div', null, 'market-crate'), t = el('span', String(costOf(item)), 'market-tag'); look.append(artOf(item), t, el('strong', label), el('small', '새 물건'));
      const yes = btn([el('span', '사기')], async () => { lock(); const r = await buy(item, day); done(r, `${josa(label, '을', '를')} 샀습니다. 꾸미기의 소품에 있습니다.`); }, 'market-plank'); yes.dataset.act = 'buy'; yes.setAttribute('aria-label', `${label} 사기, ${COIN} ${costOf(item)}개`);
      show(`${josa(label, '을', '를')} 살까요?`, [look, yes, back()], true, 'market-ask');
    }
    draw(true);
  }
  return { open, sell, buy, sellables, coins, get used() { return (farmState()?.spent || 0) > 0 || [farmState(), ...outside()].some((r) => Object.keys(r?.sold || {}).length > 0); }, // 장터에서 팔거나 사 본 적이 있는가. 주민의 답례로 받은 잎전은 세지 않는다(주민의 권하는 말)
    get busy() { return busy; }, stall: () => stallOn(today()),
    // 가까워진 주민의 답례(neighbors-play.js). ready: 지금 받을 것 또는 null
    thanks: (who, bond) => thanksReady(farmState(), who, bond), thank: (who, bond) => farm.give({ type: 'thank', who, bond }),
    setClock(fn) { now = fn || clock; } };
}
