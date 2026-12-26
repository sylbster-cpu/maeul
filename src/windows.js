// 창에 두루 쓰는 것 둘(2026-12-27). three.js 를 부르지 않는다
// 1. 휴대폰의 뒤로 가기는 열린 창을 먼저 닫는다. 전에는 수첩을 연 채 누르면 게임에서 나갔다.
//    창이 처음 열릴 때 방문 기록에 칸 하나를 더하고, 뒤로 가기로 그 칸이 빠지면 맨 위의 창을 닫는다. 칸은 창을 닫아도 남겨 두고 다시 쓴다
// 2. 창 바깥을 누르면 닫히는 창은 막 열렸을 때의 누름을 받지 않는다. 「수첩」을 빨리 두 번 누르면 열렸다가 바로 닫혔다
export const FRESH = 400; // 막 열린 것으로 보는 때(밀리초)
const LAYERS = '#menu:not([hidden]), .share-layer:not([hidden]), .online-layer:not([hidden])';

// 맨 위에 열린 창. 나중에 연 dialog 가 위에 온다(묻는 창은 늘 맨 위다)
export function topWindow(doc) {
  const asks = doc.querySelector('.ask-box[open]'); if (asks) return asks;
  return [...doc.querySelectorAll('dialog[open]')].at(-1) || [...doc.querySelectorAll(LAYERS)].at(-1) || null;
}
// 그 창이 스스로 닫는 길로 닫는다(닫을 때 하는 일이 저마다 있다). 닫히지 않기로 한 창은 그대로 둔다
export function closeWindow(node, win = globalThis) {
  if (node.matches('dialog')) { if (node.dispatchEvent(new win.Event('cancel', { cancelable: true })) && node.open) node.close(); return; }
  node.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}
export function useBack(win = globalThis) {
  const doc = win.document, marked = () => !!win.history.state?.maeulWindow;
  const mark = () => { if (marked() || !topWindow(doc)) return; try { win.history.pushState({ ...win.history.state, maeulWindow: true }, ''); } catch { /* 기록을 못 더하는 곳에서는 전처럼 나간다 */ } };
  new win.MutationObserver(mark).observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  win.addEventListener('popstate', () => { if (marked()) return; const top = topWindow(doc); if (!top) return; closeWindow(top, win); mark(); });
}
export function closeOutside(layer, close, now = () => performance.now()) {
  let opened = -Infinity;
  new MutationObserver(() => { if (!layer.hidden) opened = now(); }).observe(layer, { attributes: true, attributeFilter: ['hidden'] });
  layer.addEventListener('click', (event) => { if (event.target === layer && now() - opened > FRESH) close(); });
}
