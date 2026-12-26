// 그림자를 가끔만 다시 그리는지(가만히), 움직이면 화면마다 따라가는지를 센다(src/shadow-pace.js). 섬과 그늘숲의 시험이 함께 쓴다.
// view: 쪽 안에서 화면을 꺼내는 글('window.__isle.view')
export const shadowsWhile = (page, view, frames = 24) => page.evaluate(([from, n]) => new Promise((done) => {
  const V = from.split('.').slice(1).reduce((o, k) => o[k], window), first = V.shadows, from0 = performance.now();
  const look = () => { const s = V.shadows; if (s.shadowFrames - first.shadowFrames < n && performance.now() - from0 < 30000) requestAnimationFrame(look); // 그림자를 아예 맡기지 않으면 0장으로 실패한다
    else done({ of: s.shadowFrames - first.shadowFrames, drew: s.shadowRenders - first.shadowRenders }); }; requestAnimationFrame(look);
}), [view, frames]);
export const rested = (r) => r.drew >= 1 && r.drew <= r.of / 3, kept = (r, slack = 1) => r.of >= 4 && r.drew >= r.of - slack;
// 곳을 여러 번 옮겨도 버린 것이 쌓이지 않고, 옮기면 그림자를 바로 다시 그리는지. game: '__isle' 이나 '__wood', way: 번갈아 갈 두 곳의 change 인자
export const moveAround = (page, game, way, times = 4) => page.evaluate(async ([k, way, times]) => {
  const G = window[k], frame = () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))), go = async (a) => { await G.change(...a); await frame(); };
  await go(way[0]); await go(way[1]); const before = G.view.geometries, forced = G.view.shadows.shadowForced, tracked = G.view.shadows.shadowTracked;
  for (let i = 0; i < times; i++) { await go(way[0]); await go(way[1]); }
  return { before, after: G.view.geometries, forced: G.view.shadows.shadowForced - forced, moves: times * 2, tracked: G.view.shadows.shadowTracked - tracked };
}, [game, way, times]);
export const tidy = (r) => r.after <= r.before + 2 && r.tracked <= 0 && r.forced >= r.moves;
