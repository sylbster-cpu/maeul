// 단추를 어느 손으로 누르는지(2026-12-26 사용자 "주로 왼손"). 할 일 단추와 아래 줄의 주된 단추가 그 손 쪽에 온다.
// 기기의 설정이라 마을 보관(keep.js)에는 담지 않는다. 모양은 각 쪽의 CSS 가 html[data-hand=left] 로 정한다
export const HAND_KEY = 'maeul:hand';
export const readHand = (storage) => { try { return storage?.getItem(HAND_KEY) === 'left' ? 'left' : 'right'; } catch { return 'right'; } };
const open = () => { try { return globalThis.localStorage; } catch { return null; } };
const show = (hand) => { document.documentElement.dataset.hand = hand; };

// 저장한 손을 이 쪽에 적용한다. 단추를 넘기면 누를 때마다 바꾼다
export function useHand({ button = null, storage = open(), onChange = null } = {}) {
  let hand = readHand(storage);
  const paint = () => { show(hand); if (button) { button.textContent = hand === 'left' ? '큰 단추 왼쪽' : '큰 단추 오른쪽'; button.setAttribute('aria-pressed', String(hand === 'left')); } };
  button?.addEventListener('click', () => { hand = hand === 'left' ? 'right' : 'left'; try { storage?.setItem(HAND_KEY, hand); } catch { /* 저장하지 못해도 지금은 바꾼다 */ } paint(); onChange?.(hand); });
  paint();
  return { get hand() { return hand; } };
}
