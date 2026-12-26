// 광장 작업대의 화면(2026-12-24 사용자 "이거 다 html ui?", "창 크기도 똑같으면 좋겠어요"). 만들 것이 궤짝에 놓이고, 드는 재료는 그 아래에 그림과 수로 보인다.
// 무엇을 만들 수 있는지와 만드는 일은 village-life.js 가 넘겨준다. 창의 크기와 틀은 장터(market-play.js)와 같다. three.js 를 부르지 않는다
import { el } from './shelf-ui.js';

// only: 놓는 곳이 정해진 것이면 그 글(예: 쉼터에만)
// items: [{ id, name, needs: [{ id, need, have }], made, ok, say, reason, attr, make }]. 재료가 모자란 것도 눌러서 까닭을 볼 수 있다
export function drawBench({ body, items, choice = '', artOf, onPick = () => {}, note = '' }) {
  const board = el('p', choice || '눌러서 만듭니다. 만든 것은 꾸미기에서 놓습니다.'), list = el('div'), status = el('p', note);
  body.className = 'market-body'; board.className = 'market-board'; board.id = choice ? 'farm-make-choice' : 'bench-board'; list.className = 'market-list bench-list'; status.className = 'market-note'; status.id = 'bench-note'; status.setAttribute('role', 'status');
  for (const item of items) {
    const b = el('button', null, 'market-crate'), needs = el('span', null, 'bench-needs'); b.type = 'button';
    for (const n of item.needs) { const chip = el('span', null, 'bench-need'); if (n.have < n.need) chip.dataset.short = ''; chip.append(artOf(n.id, true), el('span', `${Math.min(n.have, 99)}/${n.need}`)); needs.append(chip); }
    b.append(artOf(item.id)); if (item.made > 0) b.append(el('span', `${item.made}개`, 'market-tag bench-tag'));
    if (item.only) b.append(el('small', item.only));
    b.append(el('strong', item.name), needs); b.setAttribute('aria-label', item.say); b.setAttribute('aria-disabled', String(!item.ok)); if (item.attr) b.dataset.make = item.id; else b.dataset.craft = item.id;
    b.addEventListener('click', () => { if (item.ok) { onPick(item.id); item.make(); } else status.textContent = item.reason; });
    list.append(b);
  }
  body.append(board, list, status);
  return { list };
}
