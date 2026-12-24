// 그늘숲의 그림(2026-12-24, 18단계): 얻는 것, 도구, 그늘의 얼굴, 불씨. 숲 화면(wood-play.js)과 마을의 작업대가 함께 쓴다. three.js 를 부르지 않는다
const INK = '#3a2a1c';
const poly = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
const oval = (ctx, x, y, a, b, fill, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
const eyes = (ctx, x, y, r = 4) => { ctx.fillStyle = '#fff0a8'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * x, y, r * 0.8, r * 1.25, 0, 0, 7); ctx.fill(); } };
// 가운데가 0,0, 크기가 약 72
const DRAW = {
  shard(ctx) { poly(ctx, [[-22, 24], [-28, -4], [-8, -30], [6, -8], [2, 28]], '#7a70b8'); poly(ctx, [[6, 28], [8, -6], [24, -18], [28, 8], [18, 28]], '#a79be0'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-8, -30); ctx.lineTo(-10, 26); ctx.stroke(); },
  thread(ctx) { oval(ctx, 0, -24, 22, 7, '#c99a5b'); ctx.beginPath(); ctx.rect(-17, -22, 34, 44); ctx.fillStyle = '#e6ecff'; ctx.fill(); ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#8f9fdc'; for (let y = -14; y < 22; y += 7) { ctx.beginPath(); ctx.moveTo(-17, y + 3); ctx.lineTo(17, y - 3); ctx.stroke(); } ctx.strokeStyle = INK; ctx.lineWidth = 2.4; oval(ctx, 0, 24, 22, 7, '#c99a5b'); ctx.beginPath(); ctx.moveTo(17, 14); ctx.quadraticCurveTo(34, 8, 30, 30); ctx.strokeStyle = '#8f9fdc'; ctx.stroke(); },
  horn(ctx) { ctx.lineWidth = 11; for (const [c, w] of [[INK, 11], ['#dfe6ff', 6.4]]) { ctx.strokeStyle = c; ctx.lineWidth = w; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 3, 28); ctx.quadraticCurveTo(s * 20, 14, s * 18, -30); ctx.moveTo(s * 16, 6); ctx.lineTo(s * 32, -8); ctx.moveTo(s * 18, -10); ctx.lineTo(s * 30, -26); ctx.stroke(); } } },
  lamp(ctx) { ctx.beginPath(); ctx.arc(0, -24, 9, 0, 7); ctx.stroke(); poly(ctx, [[-9, -16], [9, -16], [20, -5], [-20, -5]], '#d9a441'); poly(ctx, [[-16, -5], [16, -5], [16, 22], [-16, 22]], '#ffe9a8'); poly(ctx, [[-20, 22], [20, 22], [16, 31], [-16, 31]], '#d9a441'); ctx.beginPath(); ctx.moveTo(0, -1); ctx.quadraticCurveTo(12, 10, 0, 18); ctx.quadraticCurveTo(-12, 10, 0, -1); ctx.fillStyle = '#f08a2c'; ctx.fill(); },
  bell(ctx) { ctx.beginPath(); ctx.moveTo(-26, 16); ctx.quadraticCurveTo(-16, 8, -16, -8); ctx.bezierCurveTo(-16, -30, 16, -30, 16, -8); ctx.quadraticCurveTo(16, 8, 26, 16); ctx.closePath(); ctx.fillStyle = '#f4c64f'; ctx.fill(); ctx.stroke(); oval(ctx, 0, 21, 7, 7, '#c98a2c'); ctx.beginPath(); ctx.arc(0, -28, 5, 0, 7); ctx.stroke(); },
  shoes(ctx) { for (const [x, y] of [[-13, -6], [11, 8]]) { ctx.save(); ctx.translate(x, y); poly(ctx, [[-14, -18], [2, -18], [4, 0], [20, 6], [20, 16], [-14, 16]], '#b5713f'); ctx.fillStyle = '#6b4527'; ctx.fillRect(-14, 12, 34, 5); ctx.fillStyle = '#fff3d6'; ctx.fillRect(-13, -17, 14, 5); ctx.restore(); } },
  hare(ctx) { for (const s of [-1, 1]) oval(ctx, s * 9, -20, 6.5, 18, '#6b64a0', s * 0.18); oval(ctx, 0, 10, 22, 20, '#6b64a0'); eyes(ctx, 9, 8); },
  boar(ctx) { for (const s of [-1, 1]) poly(ctx, [[s * 12, -14], [s * 28, -26], [s * 27, -4]], '#544c80'); oval(ctx, 0, 4, 28, 24, '#544c80'); eyes(ctx, 13, -3); oval(ctx, 0, 14, 12, 9, '#7a70a8'); for (const s of [-1, 1]) poly(ctx, [[s * 12, 20], [s * 20, 6], [s * 18, 22]], '#f1ecff'); },
  owl(ctx) { for (const s of [-1, 1]) poly(ctx, [[s * 8, -20], [s * 26, -32], [s * 25, -8]], '#51639a'); oval(ctx, 0, 4, 27, 27, '#51639a'); for (const s of [-1, 1]) oval(ctx, s * 11, -2, 11, 11, '#9aa8de'); eyes(ctx, 11, -2, 5.5); poly(ctx, [[-4, 6], [4, 6], [0, 15]], '#e8c56a'); },
  fox(ctx) { for (const s of [-1, 1]) poly(ctx, [[s * 6, -14], [s * 26, -32], [s * 25, 0]], '#785890'); poly(ctx, [[-26, -8], [26, -8], [0, 30]], '#785890'); eyes(ctx, 12, -2); oval(ctx, 0, 26, 4, 3.4, '#f1ecff'); },
  stag(ctx) { ctx.save(); ctx.translate(0, -12); ctx.scale(0.86, 0.6); DRAW.horn(ctx); ctx.restore(); ctx.lineWidth = 2.4; ctx.strokeStyle = INK; for (const s of [-1, 1]) oval(ctx, s * 20, 2, 9, 5, '#4a5790', -s * 0.4); poly(ctx, [[-15, -4], [15, -4], [9, 28], [-9, 28]], '#4a5790'); eyes(ctx, 9, 6); },
};
export const knownWood = (id) => Object.hasOwn(DRAW, id);
// s: 그림의 반지름. shape: 아직 만나지 못한 것은 그림자만 보인다. 모르는 것이면 false
export function woodArt(ctx, id, x, y, s) {
  if (!knownWood(id)) return false;
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 36, s / 36); ctx.lineJoin = ctx.lineCap = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = INK; DRAW[id](ctx); ctx.restore(); return true;
}
// 불씨 하나. on 이 아니면 꺼진 것
export function flameArt(ctx, x, y, s, on) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 12, s / 12); ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.strokeStyle = on ? '#8a4a14' : '#8f7a5e'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.bezierCurveTo(9, -3, 9, 9, 0, 10); ctx.bezierCurveTo(-9, 9, -8, 1, -4, -3); ctx.quadraticCurveTo(-1, -5, 0, -11); ctx.fillStyle = on ? '#f59a2e' : '#cbb894'; ctx.fill(); ctx.stroke();
  if (on) { ctx.beginPath(); ctx.ellipse(0, 4.5, 3, 4, 0, 0, 7); ctx.fillStyle = '#ffe48a'; ctx.fill(); } ctx.restore();
}
