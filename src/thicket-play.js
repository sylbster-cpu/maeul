// 숲 공터의 어귀(2026-12-24, 18단계). 어귀를 누르면 그 앞으로 걸어가고, 앞에 서면 그늘숲(wood.html)으로 들어가는 단추가 나온다.
// 광장 작업대에서 만들 것(goods)과 수첩에 적을 것(bookTab)도 여기서 준다. 기록은 wood.js 의 명령으로만 바꾸고 maeul:wood 에만 둔다. three.js 를 부르지 않는다
import { THICKET } from './thicket.js';
import { createEntrance, el, watchBook } from './entrance.js';
import { FINDS, FIND_ORDER, WOOD_KEY, WOOD_MAKES, WOOD_MAKE_ORDER, costWord, createWoodBook, foundCount, madeOf, metCount, woodLeft, woodMakeCheck, woodNeeds } from './wood.js';
import { KINDS, KIND_ORDER } from './shade.js';
import { givenOf, soldOf } from './goods-ledger.js';
import { josa } from './neighbor-talk.js';

export function createThicket({ storage, guest = false, canUse = () => true, ...rest }) {
  let busy = false; const door = createEntrance({ place: THICKET, name: 'thicket', label: '그늘숲으로', note: '등불을 들고 갑니다', guest, canUse: () => canUse() && !busy, ...rest });
  // 친구 집을 구경하는 동안에는 모습만 보인다
  if (guest) return { state: null, loadProblem: '', action() {}, bookTab() {}, goods: null, subscribe() { return () => {}; }, refreshFromStorage() {}, update: door.update, get focused() { return false; } };
  const book = createWoodBook(storage); watchBook(book, WOOD_KEY);
  // 수첩의 채집 칸 아래에 이어 적는다. 만난 것과 얻은 것만 적는다
  function bookTab(body) {
    body.querySelector('#wood-log')?.remove(); book.reload(); const s = book.state, seen = KIND_ORDER.filter((id) => metCount(s, id)); if (!seen.length) return;
    const box = el('div'), title = el('p', '그늘숲 · 숲 공터 북쪽 끝에서 들어갑니다'), list = el('ul', null, 'log-list'); box.id = 'wood-log'; title.id = 'wood-title'; list.id = 'wood-list'; list.setAttribute('aria-labelledby', title.id);
    const row = (name, text, more, data) => { const li = el('li'); Object.assign(li.dataset, data); li.append(el('strong', name), el('span', text)); if (more) li.append(el('small', more)); list.append(li); };
    for (const id of seen) row(KINDS[id].label, `${metCount(s, id)}번 만남`, `흩음 ${s.met[id].gone} · 달램 ${s.met[id].friend}`, { shade: id });
    for (const id of FIND_ORDER.filter((x) => foundCount(s, x))) row(FINDS[id].label, `가진 것 ${woodLeft(s, id)}${FINDS[id].unit}`, [`얻은 것 ${foundCount(s, id)}${FINDS[id].unit}`, givenOf(s, id) && `건넨 것 ${givenOf(s, id)}${FINDS[id].unit}`, soldOf(s, id) && `판 것 ${soldOf(s, id)}${FINDS[id].unit}`].filter(Boolean).join(' · '), { kind: id });
    for (const id of WOOD_MAKE_ORDER.filter((x) => madeOf(s, x))) row(WOOD_MAKES[id].label, `만든 것 ${madeOf(s, id)}개`, null, { made: id });
    box.append(title, list); body.append(box);
  }
  const goods = Object.freeze({
    items: WOOD_MAKE_ORDER, label: (id) => WOOD_MAKES[id].label, costText: (id) => costWord(WOOD_MAKES[id].cost), homeOnlyNote: WOOD_MAKE_ORDER.map((id) => WOOD_MAKES[id].label).join(', '),
    needs: (id) => woodNeeds(book.state, id), check: (id) => woodMakeCheck(book.state, id), made: (id) => madeOf(book.state, id),
    async make(item) {
      if (busy || !canUse()) return { ok: false, reason: '지금은 만들 수 없습니다' }; busy = true; const r = await book.record({ type: 'make', item }); busy = false;
      return r.ok ? { ok: true, text: `${josa(WOOD_MAKES[item].label, '을', '를')} 만들었습니다. 집 꾸미기의 소품에 있습니다.${r.saved === false ? ' (이번 접속 동안만 남습니다)' : ''}` } : r;
    },
  });
  return { get state() { return book.state; }, loadProblem: book.problem, update: door.update, action: door.action, bookTab, goods, give: book.record, refreshFromStorage: book.reload, subscribe: book.subscribe, get focused() { return door.focused; } };
}
