// 깊은 숲의 그림(2026-12-26, 사냥): 얻는 것과 짐승의 얼굴. 숲 화면(hunt-play.js)과 마을의 장터, 주민이 함께 쓴다. three.js 를 부르지 않는다
const INK = '#3a2a1c';
const oval = (ctx, x, y, a, b, fill, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
const shape = (ctx, fill, draw) => { ctx.beginPath(); draw(); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
const eyes = (ctx, x, y, r = 3.4) => { ctx.fillStyle = INK; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * x, y, r, 0, 7); ctx.fill(); } ctx.fillStyle = '#fff'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * x + 1, y - 1.2, r * 0.32, 0, 7); ctx.fill(); } };
const horns = (ctx, color) => { for (const [c, w] of [[INK, 9.6], [color, 5.2]]) { ctx.strokeStyle = c; ctx.lineWidth = w; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 4, 28); ctx.quadraticCurveTo(s * 22, 14, s * 19, -30); ctx.moveTo(s * 16, 8); ctx.lineTo(s * 31, -6); ctx.moveTo(s * 19, -9); ctx.lineTo(s * 30, -25); ctx.stroke(); } } ctx.strokeStyle = INK; ctx.lineWidth = 2.4; };
// 가운데가 0,0, 크기가 약 72
const DRAW = {
  // 나뭇잎에 싼 고기 꾸러미
  game(ctx) { shape(ctx, '#7fa35a', () => { ctx.moveTo(-30, 14); ctx.quadraticCurveTo(-34, -6, -12, -14); ctx.quadraticCurveTo(22, -22, 31, 2); ctx.quadraticCurveTo(34, 24, 4, 27); ctx.quadraticCurveTo(-24, 30, -30, 14); }); shape(ctx, '#c9705a', () => { ctx.moveTo(-19, 8); ctx.quadraticCurveTo(-20, -10, 2, -13); ctx.quadraticCurveTo(24, -14, 22, 4); ctx.quadraticCurveTo(18, 20, -4, 19); ctx.quadraticCurveTo(-18, 18, -19, 8); }); ctx.strokeStyle = '#f3c9b4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-8, 4); ctx.quadraticCurveTo(2, -6, 14, -2); ctx.stroke(); ctx.strokeStyle = '#d9b26a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-28, 18); ctx.quadraticCurveTo(0, 30, 28, 12); ctx.stroke(); },
  fur(ctx) { for (const [x, y, r, c] of [[-13, 8, 16, '#b08d6a'], [13, 9, 15, '#a88562'], [0, -8, 18, '#c9a985'], [0, 12, 14, '#f1e4cf']]) oval(ctx, x, y, r, r * 0.86, c); ctx.lineWidth = 1.8; for (const [x, y] of [[-6, -12], [5, -14], [-1, -4], [-15, 6], [14, 6]]) { ctx.beginPath(); ctx.moveTo(x - 4, y + 3); ctx.quadraticCurveTo(x, y - 3, x + 5, y); ctx.stroke(); } },
  hide(ctx) { shape(ctx, '#c08a55', () => { ctx.moveTo(-8, -30); ctx.lineTo(8, -30); ctx.lineTo(12, -18); ctx.lineTo(30, -24); ctx.lineTo(24, -6); ctx.quadraticCurveTo(18, 4, 24, 14); ctx.lineTo(30, 28); ctx.lineTo(12, 22); ctx.lineTo(0, 32); ctx.lineTo(-12, 22); ctx.lineTo(-30, 28); ctx.lineTo(-24, 14); ctx.quadraticCurveTo(-18, 4, -24, -6); ctx.lineTo(-30, -24); ctx.lineTo(-12, -18); }); ctx.fillStyle = '#f6ead3'; for (const [x, y] of [[-8, -10], [7, -13], [0, 0], [-11, 6], [11, 5], [-3, 14], [6, 15]]) { ctx.beginPath(); ctx.arc(x, y, 2.7, 0, 7); ctx.fill(); } },
  antler(ctx) { horns(ctx, '#d9bd92'); },
  hare(ctx) { for (const s of [-1, 1]) { oval(ctx, s * 9, -19, 7, 18, '#a88562', s * 0.16); oval(ctx, s * 9, -17, 3, 11, '#e3b29a', s * 0.16); } oval(ctx, 0, 11, 22, 19, '#a88562'); oval(ctx, 0, 18, 11, 8, '#f1e4cf'); eyes(ctx, 10, 7); oval(ctx, 0, 14, 3, 2.2, '#c77f78'); },
  deer(ctx) { ctx.save(); ctx.translate(0, -14); ctx.scale(0.82, 0.58); horns(ctx, '#b89a72'); ctx.restore(); for (const s of [-1, 1]) oval(ctx, s * 21, 1, 9, 4.6, '#c08a55', -s * 0.35); shape(ctx, '#c08a55', () => { ctx.moveTo(-15, -4); ctx.quadraticCurveTo(0, -14, 15, -4); ctx.quadraticCurveTo(14, 14, 8, 27); ctx.quadraticCurveTo(0, 33, -8, 27); ctx.quadraticCurveTo(-14, 14, -15, -4); }); oval(ctx, 0, 24, 7.5, 6.5, '#f6ead3'); eyes(ctx, 9, 6); oval(ctx, 0, 21, 4, 3, '#3a2a22'); },
};
// 'hunt_hare' 처럼 앞말이 붙은 이름(hunt.js HUNT_MARKS)도 안다
const bare = (id) => (typeof id === 'string' ? id.replace(/^hunt_/, '') : '');
export const knownHunt = (id) => Object.hasOwn(DRAW, bare(id));
// s: 그림의 반지름. 모르는 것이면 false
export function huntArt(ctx, id, x, y, s) {
  if (!knownHunt(id)) return false;
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 36, s / 36); ctx.lineJoin = ctx.lineCap = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = INK; DRAW[bare(id)](ctx); ctx.restore(); return true;
}
