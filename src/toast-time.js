// 알림이 보이는 시간(밀리초). 글이 길면 읽을 만큼 더 보인다. 짧은 글은 전과 같이 2.6초다
export const toastMs = (text) => Math.min(6000, Math.max(2600, 1200 + 70 * String(text).length));
