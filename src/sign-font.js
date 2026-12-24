// 그림으로 굽는 글씨(팻말, 장터 간판)의 글꼴. 화면과 같은 둥근 글꼴을 쓴다(assets/village-style.css).
// 글꼴이 늦게 오면 먼저 기기의 글꼴로 그려 두고, 온 뒤에 한 번 다시 그린다
export const SIGN_FONT = "'Village Round', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif";
export function whenFont(redraw, fonts = typeof document !== 'undefined' ? document.fonts : null) {
  if (!fonts?.load || fonts.check?.("40px 'Village Round'", '가')) return;
  fonts.load("40px 'Village Round'", '가').then((got) => { if (got.length) redraw(); }, () => {});
}
