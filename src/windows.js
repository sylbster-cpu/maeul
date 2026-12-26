// 창에 두루 쓰는 것 둘(2026-12-27). three.js 를 부르지 않는다. 쪽마다 처음에 useWindows() 를 한 번 부른다
// 1. 휴대폰의 뒤로 가기는 열린 창을 먼저 닫는다. 전에는 수첩을 연 채 누르면 게임에서 나갔다.
//    창이 열릴 때 방문 기록에 칸 하나를 더하고, 뒤로 가기로 그 칸이 빠지면 맨 위의 창을 닫는다. 열린 창이 없으면 한 칸 더 뒤로 가 전처럼 나간다
// 2. 단추를 누른 자리를 곧바로 또 누른 것은 되풀이로 본다. 「수첩」을 빨리 두 번 누르면 열린 창의 「닫기」나 바깥이 눌려 바로 닫히고,
//    「닫기」를 두 번 누르면 드러난 땅으로 걸어가고, 장터에서는 판 자리에 온 다음 물건이 눌렸다
//    누른 때(event.timeStamp)로 센다. 처리한 때로 세면 느린 기기에서 창을 여느라 밀린 만큼 벌어져 되풀이를 놓친다
export const FRESH = 400, NEAR = 24; // 되풀이로 보는 사이(밀리초)와 거리(픽셀)
// 음악의 「따라 치기」(#follow-layer)는 화면을 열 때부터 떠 있는 첫 화면이라 빼 둔다. 넣으면 마을로 나가는 데 뒤로 가기가 두 번 든다
const LAYERS = '#menu:not([hidden]), #sheet:not([hidden]), .layer:not(#follow-layer, [hidden]), #invite-layer:not([hidden]), .share-layer:not([hidden]), .online-layer:not([hidden])';

// 맨 위에 열린 창. 나중에 연 dialog 가 위에 온다(묻는 창은 늘 맨 위다)
export function topWindow(doc) {
  const asks = doc.querySelector('.ask-box[open]'); if (asks) return asks;
  return [...doc.querySelectorAll('dialog[open]')].at(-1) || [...doc.querySelectorAll(LAYERS)].at(-1) || null;
}
// 그 창이 스스로 닫는 길로 닫는다(닫을 때 하는 일이 저마다 있다). 닫히지 않기로 한 창은 그대로 둔다
export function closeWindow(node, win = globalThis) {
  if (node.matches('dialog')) { if (node.dispatchEvent(new win.Event('cancel', { cancelable: true })) && node.open) node.close(); return; }
  const shut = node.querySelector('[id^="close-"], #sheet-close'); // 음악과 쉼터의 창은 닫는 단추만 있다
  if (shut) shut.click(); else node.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}

export const repeats = (a, b) => !!a && b.at - a.at < FRESH && Math.hypot(b.x - a.x, b.y - a.y) <= NEAR;
const spot = (e) => ({ x: e.clientX, y: e.clientY, at: e.timeStamp });
const swallow = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
let last = null; // 마지막으로 누른 단추의 자리와 때, 누르기 전의 맨 위 창
export const echoTap = (e) => repeats(last, spot(e)); // 방금 누른 단추의 자리를 또 눌렀는가(3D 화면을 누를 때 본다)
// 이 안의 단추는 같은 자리를 이어 두 번 누르면 한 번만 듣는다(한 창 안에서 단추가 자리를 바꾸는 곳)
export function onceEach(node) {
  let before = null;
  node.addEventListener('click', (e) => { if (!e.detail) return; const now = spot(e); if (repeats(before, now)) swallow(e); else before = now; }, true);
}

export function useWindows(win = globalThis) {
  const doc = win.document, marked = () => !!win.history.state?.maeulWindow; let page = marked() ? win.location.href : '';
  const mark = () => { if (marked() || !topWindow(doc)) return; try { win.history.pushState({ ...win.history.state, maeulWindow: true }, ''); page = win.location.href; } catch { /* 기록을 못 더하는 곳에서는 전처럼 나간다 */ } };
  new win.MutationObserver(mark).observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  win.addEventListener('popstate', () => {
    if (marked()) return;
    const top = topWindow(doc), mine = page === win.location.href; page = '';
    if (top) { closeWindow(top, win); mark(); } else if (mine) win.history.back(); // 주소가 바뀐 것(받은 링크를 연 것)은 뒤로 가기가 아니다
  });
  // 앞의 누름에 창이 열리거나 닫혔으면, 같은 자리의 다음 누름은 버린다. 화면(캔버스)을 누른 것은 적지 않는다. 자판과 코드로 누른 것(detail 0)은 세지 않는다
  doc.addEventListener('click', (e) => {
    if (!e.detail || e.target.closest?.('canvas')) return;
    const now = spot(e), top = topWindow(doc);
    if (repeats(last, now) && last.top !== top) swallow(e); else last = { ...now, top };
  }, true);
}
