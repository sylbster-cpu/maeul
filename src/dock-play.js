// 바닷가의 나루(2026-12-24, 17단계). 배를 누르면 나루로 걸어가고, 앞에 서면 조개섬(island.html)으로 떠나는 단추가 나온다.
// 돌단에는 섬에서 찾은 것을 종류마다 하나씩 올려 둔다. 마을에 남는 것이라 다시 내리지 않는다. 광장 작업대에서 만들 것(goods)도 여기서 준다.
// 기록은 isle.js 의 명령으로만 바꾸고 다른 기록과 다른 열쇠(maeul:isle)에 둔다. three.js 를 부르지 않는다
import { gateSight } from './gates.js';
import { DOCK } from './dock.js';
import { FINDS, FIND_ORDER, ISLE_KEY, ISLE_MAKES, ISLE_MAKE_ORDER, createIsleBook, createIsleSaver, createIsleState, foundCount, isleCostText, isleLeft, isleMade, isleMakeCheck, isleNeeds, isleSpend, isLeft } from './isle.js';
import { kstSlot } from './gathering.js';
import { givenOf, soldOf } from './goods-ledger.js';
import { josa } from './neighbor-talk.js';

const BERTH = 1.5; // 나루의 널판과 배 앞의 너비(반). 그 앞 어디에 서도 배를 탈 수 있다
const REACH = 1.2, LEAVE = 1.7, GUARD = 800, SHOWN = 3; // 서는 자리에 닿은 거리, 고른 것을 푸는 거리, 하나를 한 뒤 손가락을 받지 않는 시간(밀리초. 같은 자리가 다음 물건의 올리기로 바뀐다), 돌단 단추의 수
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

export function createDock({ character, view, input, ui, art, storage, guest = false, canUse = () => true, idle = () => true, sail = () => {}, sound = null, haptics = null, now = () => new Date() }) {
  // 수첩의 채집 칸 아래에 이어 적는다. 찾아본 것만 적는다(몇 가지가 있는지는 알리지 않는다)
  const saver = createIsleSaver(storage);
  function bookTab(body) {
    body.querySelector('#isle-log')?.remove();
    const latest = saver.load(), s = latest?.ok ? latest.state : book?.store.state || createIsleState(), seen = FIND_ORDER.filter((id) => foundCount(s, id)); if (!seen.length) return;
    const box = el('div'), title = el('p', '조개섬 · 바닷가 나루에서 배로 갑니다'), list = el('ul', null, 'log-list'), used = isleSpend(s.made); box.id = 'isle-log'; title.id = 'isle-title'; list.id = 'isle-list'; list.setAttribute('aria-labelledby', title.id);
    for (const id of seen) {
      const { label, unit } = FINDS[id], li = el('li'); li.dataset.kind = id;
      li.append(el('strong', label), el('span', `가진 것 ${isleLeft(s, id)}${unit}`), el('small', [`찾은 것 ${foundCount(s, id)}${unit}`, used[id] && `만드는 데 쓴 것 ${used[id]}${unit}`, isLeft(s, id) && `돌단에 올린 것 1${unit}`, givenOf(s, id) && `건넨 것 ${givenOf(s, id)}${unit}`, soldOf(s, id) && `판 것 ${soldOf(s, id)}${unit}`].filter(Boolean).join(' · '))); list.append(li);
    }
    for (const id of ISLE_MAKE_ORDER.filter((x) => isleMade(s, x))) { const li = el('li'); li.dataset.made = id; li.append(el('strong', ISLE_MAKES[id].label), el('span', `만든 것 ${isleMade(s, id)}개`)); list.append(li); }
    box.append(title, list); body.append(box);
  }
  let book = null, time = 0;
  // 친구 집을 구경하는 동안에는 나루의 모습만 보인다(내 배와 돌단은 내 마을에 있다)
  if (guest) return { store: null, loadProblem: '', action() {}, bookTab, goods: null, subscribe() { return () => {}; }, refreshFromStorage() {}, update(dt) { time += dt; art.update(time, character.place === 'yard' ? character.pos : null, gateSight(view)); }, get focused() { return null; } };

  book = createIsleBook(storage); const { store } = book, listeners = new Set();
  let selected = null, intent = false, dest = null, busy = false, guard = 0, sign = null, focus = null, regain = false;
  const redraw = () => { art.setLeft(FIND_ORDER.filter((id) => isLeft(store.state, id))); sign = null; for (const fn of listeners) fn(); };
  store.subscribe(redraw); redraw();
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => { if (e.key === ISLE_KEY) book.reload(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) book.reload(); });
  }
  const unsaved = (r) => (r.saved === false ? ' (이번 접속 동안만 남습니다)' : '');
  const gap = (key) => Math.hypot(Math.max(0, Math.abs(character.pos.x - DOCK[key].stand.x) - (key === 'boat' ? BERTH : 0)), character.pos.z - DOCK[key].stand.z);
  const pick = (key) => { selected = key; art.select(key); sign = null; };
  function action(special) {
    const key = special.split(':')[2]; if (!canUse() || character.place !== 'yard' || !['boat', 'shelf'].includes(key)) return;
    pick(key); const { stand } = DOCK[key];
    if (gap(key) < REACH && !character.walking) { character.face?.(DOCK[key].x, DOCK[key].z); intent = false; return; }
    input?.setMode?.('walk'); const moved = character.goTo(stand.x, stand.z);
    if (character.routeBlocked) { pick(null); ui.toast('그곳까지 이어진 길을 찾지 못했습니다', 'error'); return; }
    intent = true; dest = character.destination || null; if (moved) view.showMarker?.(stand.x, stand.z);
  }
  async function put(id) {
    if (busy || !canUse() || performance.now() < guard) return;
    busy = true; const r = await book.record({ type: 'leave', id, day: kstSlot(now()).day }); busy = false; guard = performance.now() + GUARD;
    if (r.ok) { character.bow?.(); haptics?.pulse(10); sound?.('chime'); ui.toast(`${josa(FINDS[id].label, '을', '를')} 돌단에 올렸습니다.${unsaved(r)}`); } else ui.toast(r.reason, 'error');
    redraw();
  }

  // ---- 단추 줄 ----
  const actions = el('div', null, 'life-actions farm-actions dock-actions'); actions.hidden = true; document.getElementById('deeds')?.append(actions);
  const button = (text, note, act, run) => { const b = el('button', text); b.type = 'button'; b.dataset.act = act; if (note) b.append(el('small', note)); b.addEventListener('click', run); return b; };
  // 별돌은 돌단에만 쓰므로 앞에 온다(다른 것이 셋이면 단추에 나오지 못했다)
  const ready = () => ['star', ...FIND_ORDER.filter((id) => id !== 'star')].filter((id) => !isLeft(store.state, id) && isleLeft(store.state, id) >= 1).slice(0, SHOWN);
  const about = () => ui.toast(FIND_ORDER.some((id) => foundCount(store.state, id)) ? '새로 찾은 것을 가져오면 올릴 수 있습니다.' : '조개섬에서 찾은 것을 하나씩 올려 둡니다.');
  function drawActions(active) {
    focus = !active || character.walking ? null : selected ? (gap(selected) < REACH ? selected : null) : ['boat', 'shelf'].find((key) => gap(key) < REACH) || null;
    if (!selected) art.select(focus);
    const locked = busy || performance.now() < guard, list = focus === 'shelf' ? ready() : [], next = focus ? `${focus}|${locked}|${list}` : '';
    if (next === sign) return; sign = next; if (actions.contains(document.activeElement)) regain = true;
    const kids = !focus ? [] : focus === 'boat' ? [button('조개섬으로', '배를 탑니다', 'sail', () => { if (canUse() && !busy) sail(); })]
      : list.length ? list.map((id) => { const b = button(`${FINDS[id].label} 올리기`, '되찾지 못합니다', 'leave', () => put(id)); b.dataset.find = id; return b; }) : [button('돌단 보기', null, 'about', about)];
    for (const b of kids) b.disabled = locked;
    actions.replaceChildren(...kids); actions.hidden = !kids.length;
    if (regain && kids.length && !locked) { regain = false; if (!document.activeElement || document.activeElement === document.body) actions.querySelector('button')?.focus({ preventScroll: true }); }
  }

  // ---- 만들기(광장 작업대, village-life.js) ----
  const goods = Object.freeze({
    items: ISLE_MAKE_ORDER, label: (id) => ISLE_MAKES[id].label, costText: isleCostText, homeOnlyNote: ISLE_MAKE_ORDER.map((id) => ISLE_MAKES[id].label).join(', '),
    needs: (id) => isleNeeds(store.state, id), check: (id) => isleMakeCheck(store.state, id), made: (id) => isleMade(store.state, id),
    async make(item) {
      if (busy || !canUse()) return { ok: false, reason: '지금은 만들 수 없습니다' };
      busy = true; const r = await book.record({ type: 'make', item }); busy = false; redraw();
      return r.ok ? { ok: true, text: `${josa(ISLE_MAKES[item].label, '을', '를')} 만들었습니다. 집 꾸미기의 소품에 있습니다.${unsaved(r)}` } : r;
    },
  });

  function update(dt) {
    time += dt; const yard = character.place === 'yard', walk = input.state.mode === 'walk';
    if (selected) {
      // 걸어가는 중이면 기다리고, 다른 곳을 눌러 걷거나 멀어지면 푼다
      const to = character.destination, turned = intent && character.walking && dest && to && Math.hypot(to.x - dest.x, to.z - dest.z) > 0.05;
      if (!yard || !walk || turned || (!character.walking && (intent ? gap(selected) >= REACH : gap(selected) > LEAVE)) || (!intent && character.walking)) { selected = null; intent = false; art.select(null); sign = null; }
      else if (intent && !character.walking) { intent = false; character.face?.(DOCK[selected].x, DOCK[selected].z); sign = null; }
    }
    drawActions(canUse() && yard && walk && idle());
    art.update(time, yard ? character.pos : null, gateSight(view));
  }
  // give: 주민에게 건네거나(neighbors-play.js) 장터에 판다(market-play.js). 명령 하나로 적는다
  return { store, loadProblem: book.problem, update, action, bookTab, goods, give: book.record, refreshFromStorage: book.reload, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, get focused() { return focus; } };
}
