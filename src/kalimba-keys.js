// 칼림바의 건반 그림(2026-12-24 사용자 "계이름 보단 실제 악기 건반 모습이 좋겠어요"). 나무 울림통 위에 쇠막대 여덟이 받침에 물려 있고, 낮은 음일수록 길다.
// 음 이름은 그리지 않는다. 도의 자리만 실제 칼림바처럼 점을 새겨 알아보게 한다. 이름은 화면을 읽어 주는 기능이 읽는다. three.js 를 부르지 않는다
import { NOTES } from './music-state.js';

export const DO = Object.freeze(NOTES.map((n, i) => (n.midi % 12 === 0 ? i : -1)).filter((i) => i >= 0)); // 도와 높은 도의 자리
export const tineLength = (n) => 1 - n * 0.055; // 건반 높이에 견준 길이
const rounded = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };

// 울림통. 건반이 놓인 자리 전체에 깐다
export function paintBoard(ctx, r) {
  ctx.save(); const g = ctx.createLinearGradient(0, r.top, 0, r.bottom); g.addColorStop(0, '#c98d52'); g.addColorStop(1, '#a96c37');
  rounded(ctx, r.left, r.top + 3, r.width, r.height, 14); ctx.fillStyle = '#5a3820'; ctx.fill(); rounded(ctx, r.left, r.top, r.width, r.height - 1, 14); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#6b3f1e'; ctx.stroke(); ctx.clip();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(90,56,32,0.22)'; for (let i = 1; i < 7; i++) { const y = r.top + (r.height * i) / 7; ctx.beginPath(); ctx.moveTo(r.left, y); ctx.bezierCurveTo(r.left + r.width * 0.3, y - 6, r.left + r.width * 0.65, y + 7, r.right, y - 2); ctx.stroke(); } // 나뭇결
  const R = Math.min(r.height * 0.2, 24); ctx.beginPath(); ctx.arc(r.left + r.width / 2, r.top + r.height * 0.56, R, 0, 7); ctx.fillStyle = '#4a2c16'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#e0ab6b'; ctx.stroke(); // 울림구멍
  ctx.restore(); return {};
}
// 쇠막대 하나. down: 튕긴 참
export function paintTine(ctx, r, n, down) {
  const w = Math.min(r.width * 0.66, 38), x = r.left + r.width / 2, top = r.top + 5, end = r.top + (r.height - 9) * tineLength(n) + (down ? 3 : 0), h = end - top, k = Math.min(r.height * 0.17, 20);
  ctx.save(); ctx.lineJoin = 'round';
  rounded(ctx, x - w / 2 + 2, top + 4, w, h, [4, 4, w / 2, w / 2]); ctx.fillStyle = 'rgba(58,33,14,0.42)'; ctx.fill(); // 통에 지는 그림자
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); for (const [at, c] of down ? [[0, '#d99a24'], [0.42, '#fff0c2'], [1, '#d99a24']] : [[0, '#9a9482'], [0.42, '#fbf8ec'], [1, '#a39d8b']]) g.addColorStop(at, c);
  rounded(ctx, x - w / 2, top, w, h, [4, 4, w / 2, w / 2]); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#4a2f1b'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x, end - w * 0.42, w * 0.27, w * 0.2, 0, 0, 7); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill(); // 손끝이 닿는 데가 반들거린다
  if (DO.includes(n)) { ctx.beginPath(); ctx.arc(x, end - w * 0.42 - Math.min(20, h * 0.24), 3.6, 0, 7); ctx.fillStyle = '#c7762b'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#4a2f1b'; ctx.stroke(); }
  // 받침과 누름쇠. 옆 건반과 이어지게 틈까지 칠한다
  const y = r.top + k; ctx.fillStyle = '#5a3820'; ctx.fillRect(r.left - 1, y - 1, r.width + 2, 10); ctx.fillStyle = '#8a5a2e'; ctx.fillRect(r.left - 1, y - 1, r.width + 2, 6); ctx.fillStyle = 'rgba(255,240,205,0.4)'; ctx.fillRect(r.left - 1, y, r.width + 2, 1.5);
  ctx.restore(); return { own: true };
}
