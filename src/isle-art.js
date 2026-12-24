// 섬과 동굴에서 찾는 것의 그림(2026-12-24, 17단계). 벽 두드리기(tap-ui.js), 섬의 지도(isle-play.js), 마을의 돌단과 작업대가 함께 쓴다. three.js 를 부르지 않는다
const INK = '#3a2a1c';
const poly = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
const oval = (ctx, x, y, a, b, fill, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
// 가운데가 0,0, 크기가 약 72
const DRAW = {
  crystal(ctx) { poly(ctx, [[-24, 26], [-30, 0], [-20, -13], [-11, 1], [-10, 26]], '#8fdcee'); poly(ctx, [[10, 26], [12, -3], [22, -15], [30, -1], [25, 26]], '#a9c8f6'); poly(ctx, [[-14, 30], [-14, -15], [0, -34], [14, -15], [14, 30]], '#c9f6ff'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 30); ctx.stroke(); },
  fossil(ctx) { oval(ctx, 0, 0, 31, 31, '#ecd9b0'); ctx.beginPath(); for (let t = 0; t <= 60; t++) { const a = t * 0.3, r = 29 * Math.exp(-a * 0.16); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.stroke(); ctx.lineWidth = 1.4; for (let i = 0; i < 14; i++) { const a = i * 0.45; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); ctx.stroke(); } },
  moss(ctx) { for (const [x, y, r, c] of [[-18, 10, 14, '#6fbf4a'], [18, 11, 14, '#7ed35a'], [-7, -6, 15, '#8fdc66'], [11, -5, 14, '#a5e87c'], [0, 13, 17, '#9be86f']]) oval(ctx, x, y, r, r * 0.86, c); ctx.fillStyle = '#e6ffc8'; for (const [x, y] of [[-9, -9], [12, -8], [1, 9], [-19, 8], [20, 10]]) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); } },
  pearl(ctx) { ctx.beginPath(); ctx.moveTo(-32, 2); ctx.bezierCurveTo(-34, -34, 34, -34, 32, 2); ctx.closePath(); ctx.fillStyle = '#e6cfe2'; ctx.fill(); ctx.stroke(); ctx.lineWidth = 1.4; for (const x of [-16, 0, 16]) { ctx.beginPath(); ctx.moveTo(x * 0.5, 2); ctx.lineTo(x * 1.3, -22); ctx.stroke(); } ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-32, 6); ctx.bezierCurveTo(-26, 34, 26, 34, 32, 6); ctx.closePath(); ctx.fillStyle = '#cfb2cc'; ctx.fill(); ctx.stroke(); oval(ctx, 0, 6, 11, 11, '#fffaf4'); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-4, 2, 3, 0, 7); ctx.fill(); },
  shell(ctx) { ctx.save(); ctx.rotate(-0.35); poly(ctx, [[34, 2], [6, -21], [-18, -19], [-30, -2], [-20, 17], [6, 17]], '#f7d3b2'); ctx.lineWidth = 1.6; for (const x of [20, 8, -5]) { ctx.beginPath(); ctx.moveTo(x, -10 - (20 - x) * 0.4); ctx.quadraticCurveTo(x - 6, 2, x, 10 + (20 - x) * 0.25); ctx.stroke(); } ctx.lineWidth = 2.4; oval(ctx, -17, 3, 9, 13, '#e99a86', 0.3); ctx.restore(); },
  star(ctx) { const pts = []; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 - Math.PI / 2, r = i % 2 ? 15 : 35; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(ctx, pts, '#ffd75c'); ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fillStyle = '#fff6cf'; ctx.fill(); },
};
// s: 그림의 반지름. 모르는 것이면 false
export function findArt(ctx, id, x, y, s) {
  if (!Object.hasOwn(DRAW, id)) return false;
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 36, s / 36); ctx.lineJoin = ctx.lineCap = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = INK; DRAW[id](ctx); ctx.restore(); return true;
}
