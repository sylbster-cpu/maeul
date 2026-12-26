// 초원 북쪽 끝의 어귀(2026-12-26, 사냥). 앞에 서면 깊은 숲(hunt.html)으로 들어가는 단추가 나온다(entrance.js).
// 수첩에 적을 것(bookTab)과 장터, 주민이 쓸 기록도 여기서 준다. 기록은 hunt.js 의 명령으로만 바꾸고 maeul:hunt 에만 둔다. three.js 를 부르지 않는다
import { DEEPWOOD } from './deepwood.js';
import { createEntrance, el, watchBook } from './entrance.js';
import { FINDS, FIND_ORDER, HUNT_KEY, caughtCount, createHuntBook, foundCount, huntLeft, metPrey, seenPoses } from './hunt.js';
import { POSES, PREY, PREY_ORDER } from './prey.js';
import { givenOf, soldOf } from './goods-ledger.js';

export function createDeepwood({ storage, guest = false, ...rest }) {
  const door = createEntrance({ place: DEEPWOOD, name: 'deepwood', label: '깊은 숲으로', note: '활을 메고 갑니다', guest, ...rest });
  if (guest) return { state: null, loadProblem: '', action() {}, bookTab() {}, subscribe() { return () => {}; }, refreshFromStorage() {}, update: door.update, get focused() { return false; } };
  const book = createHuntBook(storage); watchBook(book, HUNT_KEY);
  // 수첩의 채집 칸 아래에 이어 적는다. 만난 것과 얻은 것만 적는다
  function bookTab(body) {
    body.querySelector('#hunt-log')?.remove(); book.reload(); const s = book.state, met = PREY_ORDER.filter((id) => metPrey(s, id)); if (!met.length) return;
    const box = el('div'), title = el('p', '깊은 숲 · 초원 북쪽 끝에서 들어갑니다'), list = el('ul', null, 'log-list'); box.id = 'hunt-log'; title.id = 'hunt-title'; list.id = 'hunt-list'; list.setAttribute('aria-labelledby', title.id);
    const row = (name, text, more, data) => { const li = el('li'); Object.assign(li.dataset, data); li.append(el('strong', name), el('span', text)); if (more) li.append(el('small', more)); list.append(li); };
    for (const id of met) { const poses = seenPoses(s, id); row(PREY[id].label, `잡은 수 ${caughtCount(s, id)}`, `본 모습 ${poses.length}/${Object.keys(POSES[id]).length}${poses.length ? ` · ${poses.map((p) => POSES[id][p]).join(', ')}` : ''}`, { prey: id }); }
    for (const id of FIND_ORDER.filter((x) => foundCount(s, x))) row(FINDS[id].label, `가진 것 ${huntLeft(s, id)}${FINDS[id].unit}`, [`얻은 것 ${foundCount(s, id)}${FINDS[id].unit}`, givenOf(s, id) && `건넨 것 ${givenOf(s, id)}${FINDS[id].unit}`, soldOf(s, id) && `판 것 ${soldOf(s, id)}${FINDS[id].unit}`].filter(Boolean).join(' · '), { kind: id });
    box.append(title, list); body.append(box);
  }
  return { get state() { return book.state; }, loadProblem: book.problem, update: door.update, action: door.action, bookTab, give: book.record, refreshFromStorage: book.reload, subscribe: book.subscribe, get focused() { return door.focused; } };
}
