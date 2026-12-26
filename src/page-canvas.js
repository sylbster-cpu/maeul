// 딸린 화면(쉼터, 작은 연주)과 여는 화면의 단추와 창도 캔버스에 그린다. 게임 화면은 main.js 가 자기 화면 순서에 맞춰 직접 그린다.
import { keepBusy } from './keep-busy.js';
import { createCanvasUI, createTagsUI } from './canvas-ui.js';

let live = null; // 이름표의 캔버스
// 이름표를 옮긴 바로 뒤에(3D 화면을 그린 다음) 부른다. 부르지 않으면 이름표의 그림이 한 화면 늦게 따라가, 느린 기기에서 친구가 걸을 때 몇 px 처진다
export const followTags = () => live?.update();

// roots: 그릴 곳을 돌려주는 함수. top: 위쪽 줄(따로 그려 그 아래에 깐다. 놀 때 화면을 다 덮는 캔버스가 없게 하려는 것이다. skip 에도 적는다). mark: 그리는 동안 body 에 다는 이름(HTML 을 투명하게 한다). done: 참이 되면 그만두고 캔버스를 치운다
export function mountCanvas({ roots, top = null, mark = 'canvas-ui', skip = '', tags = null, done = null }) {
  // 마을을 바꾸다 끊겼으면 마을 화면이 먼저 되돌려야 한다. 마을 화면은 이 함수를 여는 화면(canvas-loading)에만 쓴다
  if (mark === 'canvas-ui') { let busy = false; try { busy = keepBusy(window.localStorage); } catch { /* 저장소가 막혔다 */ } if (busy) window.location.replace('./'); }
  const made = [], add = (options, z) => {
    const canvas = document.createElement('canvas'); canvas.className = 'ui-canvas'; canvas.setAttribute('aria-hidden', 'true'); canvas.style.zIndex = String(z); document.body.append(canvas);
    const ui = createCanvasUI({ canvas, onFail: end, ...options }); made.push({ canvas, ui }); return ui;
  };
  let ended = false, host = null, names = null;
  function end() { if (ended) return; ended = true; document.body.classList.remove(mark); for (const { canvas, ui } of made) { ui?.stop(); canvas.remove(); } names?.stop(); if (live === names) live = null; host?.remove(); }
  const head = top && add({ roots: top, fit: true }, 19), screen = add({ roots, skip, fit: !!top }, 20); if (!screen) { end(); return null; }
  // 친구의 이름표와 말풍선은 매 화면 움직이므로 따로 그린다. 글을 적는 칸(말하기, 초대 주소)보다 아래에 둔다. 위에 두면 칸의 구멍으로 이름표가 비친다
  if (tags) { host = document.createElement('div'); host.className = 'ui-canvas'; host.setAttribute('aria-hidden', 'true'); Object.assign(host.style, { zIndex: '1', overflow: 'hidden' }); document.body.append(host); names = createTagsUI({ host, box: tags, onFail: end }); live = names; }
  document.body.classList.add(mark);
  const frame = () => { if (ended) return; if (done?.()) { end(); return; } names?.update(); head?.update(); screen.update(); requestAnimationFrame(frame); };
  frame();
  window.__canvas = { screen, head, names }; // 자동 시험이 그린 횟수를 읽는다
  return { end, screen, names };
}
