// 그림자를 가끔만 다시 그리는지(가만히), 움직이면 화면마다 따라가는지를 센다(src/shadow-pace.js). 섬과 그늘숲의 시험이 함께 쓴다.
// view: 쪽 안에서 화면을 꺼내는 글('window.__isle.view')
export const shadowsWhile = (page, view, frames = 24) => page.evaluate(([from, n]) => new Promise((done) => {
  const V = from.split('.').slice(1).reduce((o, k) => o[k], window), first = V.shadows;
  const look = () => { const s = V.shadows; if (s.shadowFrames - first.shadowFrames < n) requestAnimationFrame(look); else done({ of: s.shadowFrames - first.shadowFrames, drew: s.shadowRenders - first.shadowRenders }); }; requestAnimationFrame(look);
}), [view, frames]);
export const rested = (r) => r.drew >= 1 && r.drew <= r.of / 3, kept = (r) => r.drew >= r.of - 1;
