// 장터 창의 그림(2026-12-24 사용자 "이거 다 html ui?": 흰 네모가 늘어선 양식처럼 보였다). 좌판, 궤짝, 꼬리표, 잎전을 캔버스에 그린다.
// 자리와 크기는 canvas-ui.js 가 넘겨주고, 어느 요소에 쓰는지는 canvas-skins.js 에 있다. three.js 와 DOM 을 부르지 않는다
const LINE = '#4a2f1b';
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const inked = (ctx, fill, line = LINE, width = 1.6) => { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = width; ctx.strokeStyle = line; ctx.stroke(); };
const grad = (ctx, y0, y1, a, b) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

// 잎전: 가운데가 네모로 뚫린 노란 동전에 잎맥 하나
export function coin(ctx, x, y, r) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.14, r, r, 0, 0, 7); ctx.fillStyle = '#8f5f17'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); inked(ctx, grad(ctx, y - r, y + r, '#ffe08a', '#e3a42f'), '#8f5f17', Math.max(1, r * 0.13));
  ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, 7); ctx.lineWidth = Math.max(0.7, r * 0.08); ctx.strokeStyle = '#b97f22'; ctx.stroke();
  const q = r * 0.24; ctx.beginPath(); ctx.rect(x - q, y - q, q * 2, q * 2); ctx.fillStyle = '#7a4d12'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.42, r * 0.2, r * 0.1, -0.7, 0, 7); ctx.fillStyle = '#fff6cf'; ctx.fill(); ctx.restore();
}
// 쌓인 잎전. n 이 클수록 높다
export function coins(ctx, x, y, r, n) {
  const stacks = n < 6 ? [Math.max(1, Math.min(3, n))] : n < 30 ? [3, 5] : [4, 7, 5], step = r * 1.55, x0 = x - ((stacks.length - 1) * step) / 2;
  ctx.save(); stacks.forEach((high, i) => { for (let k = 0; k < high; k++) { const yy = y - k * r * 0.34; ctx.beginPath(); ctx.ellipse(x0 + i * step, yy + r * 0.2, r, r * 0.46, 0, 0, 7); ctx.fillStyle = '#9a6718'; ctx.fill(); ctx.beginPath(); ctx.ellipse(x0 + i * step, yy, r, r * 0.46, 0, 0, 7); inked(ctx, k % 2 ? '#f6c758' : '#ffd977', '#8f5f17', 1.2); } const yy = y - (high - 1) * r * 0.34; ctx.beginPath(); ctx.rect(x0 + i * step - r * 0.2, yy - r * 0.1, r * 0.4, r * 0.2); ctx.fillStyle = '#7a4d12'; ctx.fill(); }); ctx.restore();
}
// 주머니: 끈으로 묶은 헝겊 주머니
export function pouch(ctx, x, y, s) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x - s * 0.28, y - s * 0.34); ctx.bezierCurveTo(x - s * 0.95, y - s * 0.1, x - s * 0.85, y + s * 0.62, x, y + s * 0.62); ctx.bezierCurveTo(x + s * 0.85, y + s * 0.62, x + s * 0.95, y - s * 0.1, x + s * 0.28, y - s * 0.34); ctx.closePath(); inked(ctx, grad(ctx, y - s * 0.4, y + s * 0.6, '#d8794f', '#a94c33'));
  ctx.beginPath(); ctx.moveTo(x - s * 0.24, y - s * 0.36); ctx.lineTo(x - s * 0.42, y - s * 0.68); ctx.lineTo(x - s * 0.12, y - s * 0.56); ctx.lineTo(x, y - s * 0.74); ctx.lineTo(x + s * 0.14, y - s * 0.56); ctx.lineTo(x + s * 0.42, y - s * 0.68); ctx.lineTo(x + s * 0.24, y - s * 0.36); ctx.closePath(); inked(ctx, '#c9633f');
  rr(ctx, x - s * 0.34, y - s * 0.42, s * 0.68, s * 0.15, 3); inked(ctx, '#f2cf73', LINE, 1.2); ctx.restore(); coin(ctx, x, y + s * 0.16, s * 0.26);
}
// 거둔 것 셋, 주운 것 셋, 주운 것으로 만드는 것 둘. 물고기는 fish-art.js 의 그림을 쓴다
const leaf = (ctx, x, y, w, h, turn, fill) => { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-w, -h * 0.3, -w * 0.7, -h * 0.9, 0, -h); ctx.bezierCurveTo(w * 0.7, -h * 0.9, w, -h * 0.3, 0, 0); inked(ctx, fill, '#2f5a30', 1.4); ctx.beginPath(); ctx.moveTo(0, -h * 0.1); ctx.lineTo(0, -h * 0.75); ctx.lineWidth = 1; ctx.strokeStyle = '#d5e6b4aa'; ctx.stroke(); ctx.restore(); };
const DRAW = {
  // 농원에서 거둔 것(16단계)
  apple(ctx, x, y, s) {
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.3); ctx.bezierCurveTo(x - s * 0.3, y - s * 0.52, x - s * 0.72, y - s * 0.3, x - s * 0.62, y + s * 0.16); ctx.bezierCurveTo(x - s * 0.54, y + s * 0.58, x - s * 0.2, y + s * 0.74, x, y + s * 0.6); ctx.bezierCurveTo(x + s * 0.2, y + s * 0.74, x + s * 0.54, y + s * 0.58, x + s * 0.62, y + s * 0.16); ctx.bezierCurveTo(x + s * 0.72, y - s * 0.3, x + s * 0.3, y - s * 0.52, x, y - s * 0.3); ctx.closePath(); inked(ctx, grad(ctx, y - s * 0.4, y + s * 0.6, '#ee5a45', '#b92a2c'), '#5a1518');
    ctx.fillStyle = '#ffd9c2aa'; ctx.beginPath(); ctx.ellipse(x - s * 0.34, y - s * 0.06, s * 0.09, s * 0.19, 0.35, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.26); ctx.quadraticCurveTo(x, y - s * 0.5, x + s * 0.1, y - s * 0.66); ctx.lineWidth = s * 0.08; ctx.strokeStyle = '#5b3a1d'; ctx.stroke(); leaf(ctx, x + s * 0.04, y - s * 0.42, s * 0.15, s * 0.42, 1.05, '#6fa657');
  },
  honey(ctx, x, y, s) {
    rr(ctx, x - s * 0.5, y - s * 0.26, s, s * 0.92, s * 0.24); inked(ctx, grad(ctx, y - s * 0.2, y + s * 0.6, '#ffcf52', '#e0901f'), '#6b3d0c'); ctx.fillStyle = '#fff3c877'; rr(ctx, x - s * 0.38, y - s * 0.12, s * 0.13, s * 0.52, s * 0.06); ctx.fill();
    rr(ctx, x - s * 0.43, y - s * 0.5, s * 0.86, s * 0.25, s * 0.07); inked(ctx, '#d9b06f', '#5b3a1d'); rr(ctx, x - s * 0.28, y + s * 0.02, s * 0.56, s * 0.38, s * 0.05); inked(ctx, '#fff6dc', '#8a5a2e', 1.2);
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.21, s * 0.13, s * 0.09, 0, 0, 7); inked(ctx, '#f2b233', '#4a2a13', 1.2); ctx.beginPath(); ctx.moveTo(x - s * 0.02, y + s * 0.13); ctx.lineTo(x - s * 0.02, y + s * 0.29); ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#dfeef2'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + d * s * 0.07, y + s * 0.1, s * 0.07, s * 0.045, d * 0.6, 0, 7); ctx.fill(); }
  },
  wool(ctx, x, y, s) {
    const puffs = [[-0.4, 0.2, 0.3], [0.4, 0.2, 0.3], [0, 0.32, 0.34], [-0.26, -0.16, 0.32], [0.28, -0.14, 0.32], [0, -0.3, 0.28]];
    ctx.beginPath(); for (const [a, b, c] of puffs) { ctx.moveTo(x + s * (a + c), y + s * b); ctx.arc(x + s * a, y + s * b, s * c, 0, 7); } ctx.lineWidth = 3.2; ctx.strokeStyle = '#8a7760'; ctx.stroke(); ctx.fillStyle = '#fffaf0'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#d3c3a8'; for (const [a, b] of [[-0.34, 0.16], [0.34, 0.14], [0, 0.32], [-0.18, -0.18], [0.2, -0.2]]) { ctx.beginPath(); for (let t = 0; t <= 12; t++) { const q = t * 0.7, R = s * (0.02 + t * 0.013); ctx.lineTo(x + s * a + Math.cos(q) * R, y + s * b + Math.sin(q) * R); } ctx.stroke(); }
  },
  turnip(ctx, x, y, s) {
    for (const [t, h] of [[-0.62, 0.62], [0.62, 0.62], [-0.22, 0.76], [0.26, 0.74]]) leaf(ctx, x, y - s * 0.18, s * 0.17, s * h, t, t < 0 ? '#6fa657' : '#5b9149');
    ctx.beginPath(); ctx.moveTo(x - s * 0.44, y - s * 0.02); ctx.bezierCurveTo(x - s * 0.44, y - s * 0.38, x + s * 0.44, y - s * 0.38, x + s * 0.44, y - s * 0.02); ctx.bezierCurveTo(x + s * 0.42, y + s * 0.34, x + s * 0.1, y + s * 0.44, x + s * 0.02, y + s * 0.72); ctx.bezierCurveTo(x - s * 0.06, y + s * 0.44, x - s * 0.42, y + s * 0.34, x - s * 0.44, y - s * 0.02); ctx.closePath();
    inked(ctx, '#fdf6e9'); ctx.save(); ctx.clip(); ctx.beginPath(); ctx.ellipse(x, y - s * 0.3, s * 0.6, s * 0.34, 0, 0, 7); ctx.fillStyle = '#b77cc4'; ctx.fill(); ctx.beginPath(); ctx.ellipse(x - s * 0.18, y - s * 0.14, s * 0.1, s * 0.06, -0.5, 0, 7); ctx.fillStyle = '#ead0ef'; ctx.fill(); ctx.strokeStyle = '#d9c9ae'; ctx.lineWidth = 1.2; for (const k of [0.16, 0.28]) { ctx.beginPath(); ctx.moveTo(x - s * 0.2, y + s * k); ctx.lineTo(x - s * 0.02, y + s * (k + 0.02)); ctx.stroke(); } ctx.restore();
  },
  strawberry(ctx, x, y, s) {
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.62); ctx.bezierCurveTo(x - s * 0.36, y + s * 0.46, x - s * 0.66, y - s * 0.02, x - s * 0.42, y - s * 0.24); ctx.bezierCurveTo(x - s * 0.24, y - s * 0.4, x + s * 0.24, y - s * 0.4, x + s * 0.42, y - s * 0.24); ctx.bezierCurveTo(x + s * 0.66, y - s * 0.02, x + s * 0.36, y + s * 0.46, x, y + s * 0.62); ctx.closePath(); inked(ctx, grad(ctx, y - s * 0.3, y + s * 0.6, '#f0604f', '#c73434'), '#7d1f22');
    ctx.fillStyle = '#ffe39a'; for (const [a, b] of [[-0.26, 0], [0, -0.06], [0.26, 0], [-0.15, 0.16], [0.13, 0.16], [0, 0.34]]) { ctx.beginPath(); ctx.ellipse(x + s * a, y + s * b, s * 0.03, s * 0.05, 0, 0, 7); ctx.fill(); }
    for (const t of [-1.45, -0.75, 0, 0.75, 1.45]) leaf(ctx, x, y - s * 0.26, s * 0.1, s * 0.32, t, '#6fa657');
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.3); ctx.quadraticCurveTo(x + s * 0.02, y - s * 0.56, x + s * 0.16, y - s * 0.64); ctx.lineWidth = 3; ctx.strokeStyle = '#4b7a45'; ctx.stroke();
  },
  sunflower(ctx, x, y, s) {
    const cy = y - s * 0.16; ctx.beginPath(); ctx.moveTo(x, cy); ctx.quadraticCurveTo(x + s * 0.04, y + s * 0.4, x - s * 0.03, y + s * 0.74); ctx.lineWidth = s * 0.09; ctx.strokeStyle = '#4b7a45'; ctx.stroke();
    leaf(ctx, x, y + s * 0.6, s * 0.12, s * 0.42, -1.1, '#6fa657'); leaf(ctx, x, y + s * 0.62, s * 0.12, s * 0.42, 1.1, '#5b9149');
    for (let i = 0; i < 14; i++) { ctx.save(); ctx.translate(x, cy); ctx.rotate((i * Math.PI) / 7); ctx.beginPath(); ctx.ellipse(0, -s * 0.38, s * 0.1, s * 0.2, 0, 0, 7); inked(ctx, i % 2 ? '#f7c33f' : '#ffd766', '#a86d12', 1.1); ctx.restore(); }
    ctx.beginPath(); ctx.arc(x, cy, s * 0.25, 0, 7); inked(ctx, '#7a4a26'); ctx.fillStyle = '#a9713f'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(x + Math.cos(i * 2.4) * s * 0.052 * Math.sqrt(i) * 1.2, cy + Math.sin(i * 2.4) * s * 0.052 * Math.sqrt(i) * 1.2, s * 0.024, 0, 7); ctx.fill(); }
  },
  pinecone(ctx, x, y, s) {
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.06, s * 0.42, s * 0.58, 0, 0, 7); inked(ctx, '#6d4425');
    for (let row = 0; row < 6; row++) { // 아래에서 위로 겹치는 비늘
      const t = row / 5, yy = y + s * (0.5 - t * 0.92), half = s * 0.42 * Math.sqrt(Math.max(0.1, 1 - ((yy - y - s * 0.06) / (s * 0.62)) ** 2)), n = row % 2 ? 3 : 4, w = (half * 2) / n;
      for (let i = 0; i < n; i++) { const cx = x - half + w * (i + 0.5); ctx.beginPath(); ctx.moveTo(cx - w * 0.62, yy - s * 0.08); ctx.quadraticCurveTo(cx - w * 0.4, yy + s * 0.16, cx, yy + s * 0.17); ctx.quadraticCurveTo(cx + w * 0.4, yy + s * 0.16, cx + w * 0.62, yy - s * 0.08); ctx.closePath(); inked(ctx, (row + i) % 2 ? '#b57a45' : '#9c6536', '#4a2a13', 1.2); ctx.beginPath(); ctx.ellipse(cx, yy + s * 0.11, w * 0.16, s * 0.025, 0, 0, 7); ctx.fillStyle = '#e2b67d'; ctx.fill(); }
    }
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.5); ctx.lineTo(x + s * 0.05, y - s * 0.72); ctx.lineWidth = s * 0.1; ctx.strokeStyle = '#4a2a13'; ctx.stroke();
  },
  mushroom(ctx, x, y, s) {
    ctx.beginPath(); ctx.moveTo(x - s * 0.17, y); ctx.quadraticCurveTo(x - s * 0.13, y + s * 0.4, x - s * 0.24, y + s * 0.62); ctx.quadraticCurveTo(x, y + s * 0.74, x + s * 0.24, y + s * 0.62); ctx.quadraticCurveTo(x + s * 0.13, y + s * 0.4, x + s * 0.17, y); ctx.closePath(); inked(ctx, '#fbeed3');
    ctx.beginPath(); ctx.moveTo(x - s * 0.62, y + s * 0.06); ctx.bezierCurveTo(x - s * 0.6, y - s * 0.78, x + s * 0.6, y - s * 0.78, x + s * 0.62, y + s * 0.06); ctx.quadraticCurveTo(x, y + s * 0.26, x - s * 0.62, y + s * 0.06); ctx.closePath(); inked(ctx, grad(ctx, y - s * 0.6, y + s * 0.2, '#e0664b', '#b93f30'), '#5a1a12');
    ctx.fillStyle = '#fff1d6'; for (const [a, b, c] of [[-0.3, -0.12, 0.09], [0.02, -0.36, 0.11], [0.33, -0.1, 0.08], [0.04, -0.02, 0.06]]) { ctx.beginPath(); ctx.ellipse(x + s * a, y + s * b, s * c, s * c * 0.8, 0, 0, 7); ctx.fill(); }
  },
  feather(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.62);
    ctx.beginPath(); ctx.moveTo(0, s * 0.42); ctx.bezierCurveTo(-s * 0.34, s * 0.22, -s * 0.3, -s * 0.5, s * 0.02, -s * 0.78); ctx.bezierCurveTo(s * 0.3, -s * 0.46, s * 0.3, s * 0.2, 0, s * 0.42); ctx.closePath(); inked(ctx, grad(ctx, -s * 0.8, s * 0.4, '#5b9fc4', '#e9f2f2'), '#2c5670');
    ctx.save(); ctx.clip(); ctx.lineWidth = 1.1; ctx.strokeStyle = '#2c567066'; for (let i = -6; i < 5; i++) { const yy = i * s * 0.12; ctx.beginPath(); ctx.moveTo(-s * 0.4, yy - s * 0.12); ctx.lineTo(0, yy + s * 0.1); ctx.lineTo(s * 0.4, yy - s * 0.12); ctx.stroke(); } ctx.restore();
    ctx.beginPath(); ctx.moveTo(s * 0.02, -s * 0.7); ctx.quadraticCurveTo(-s * 0.03, 0, 0, s * 0.74); ctx.lineWidth = 2; ctx.strokeStyle = '#7a5a3a'; ctx.stroke(); ctx.restore();
  },
  // 주운 것으로 만드는 것 둘(쉼터에만 놓아 꾸미기 목록에 그림이 없다)
  campfire(ctx, x, y, s) {
    const by = y + s * 0.5; ctx.fillStyle = '#ffb54a44'; ctx.beginPath(); ctx.ellipse(x, by, s * 0.85, s * 0.26, 0, 0, 7); ctx.fill();
    const stones = (list) => { for (const [a, b, c] of list) { ctx.beginPath(); ctx.ellipse(x + s * a, by + s * b, s * c, s * c * 0.72, 0, 0, 7); inked(ctx, a < 0 ? '#9aa09a' : '#838a86', '#3d4442', 1.3); } };
    stones([[-0.36, -0.13, 0.12], [0, -0.17, 0.12], [0.36, -0.13, 0.12]]);
    for (const [a, b] of [[-0.42, 0.2], [0.42, -0.2], [0, 0.04]]) { ctx.beginPath(); ctx.moveTo(x + s * a, by + s * 0.02); ctx.lineTo(x + s * b * 0.5, by - s * 0.5); ctx.lineWidth = s * 0.17; ctx.strokeStyle = '#4a2a13'; ctx.stroke(); ctx.lineWidth = s * 0.12; ctx.strokeStyle = '#a06b3a'; ctx.stroke(); }
    const flame = (k, fill, line) => { ctx.beginPath(); ctx.moveTo(x, by - s * (0.12 + 1.12 * k)); ctx.bezierCurveTo(x + s * 0.1 * k, by - s * 0.8 * k, x + s * 0.5 * k, by - s * 0.62 * k, x + s * 0.34 * k, by - s * 0.16); ctx.quadraticCurveTo(x, by + s * 0.06, x - s * 0.34 * k, by - s * 0.16); ctx.bezierCurveTo(x - s * 0.52 * k, by - s * 0.56 * k, x - s * 0.18 * k, by - s * 0.66 * k, x, by - s * (0.12 + 1.12 * k)); ctx.closePath(); if (line) inked(ctx, fill, line); else { ctx.fillStyle = fill; ctx.fill(); } };
    flame(1, '#f0772e', '#8a2f14'); flame(0.68, '#ffb43a'); flame(0.38, '#ffeaa0');
    stones([[-0.56, 0.02, 0.13], [-0.24, 0.12, 0.14], [0.16, 0.14, 0.14], [0.52, 0.04, 0.13]]);
  },
  mushroom_lamp(ctx, x, y, s) {
    const one = (cx, cy, k) => {
      ctx.fillStyle = '#ffd98a55'; ctx.beginPath(); ctx.ellipse(cx, cy + k * 0.42, k * 0.72, k * 0.36, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - k * 0.14, cy + k * 0.12); ctx.lineTo(cx - k * 0.2, cy + k * 0.84); ctx.quadraticCurveTo(cx, cy + k * 0.94, cx + k * 0.2, cy + k * 0.84); ctx.lineTo(cx + k * 0.14, cy + k * 0.12); ctx.closePath(); inked(ctx, '#fff0cf');
      ctx.beginPath(); ctx.moveTo(cx - k * 0.58, cy + k * 0.2); ctx.bezierCurveTo(cx - k * 0.56, cy - k * 0.62, cx + k * 0.56, cy - k * 0.62, cx + k * 0.58, cy + k * 0.2); ctx.quadraticCurveTo(cx, cy + k * 0.4, cx - k * 0.58, cy + k * 0.2); ctx.closePath(); inked(ctx, grad(ctx, cy - k * 0.5, cy + k * 0.3, '#ff9d4d', '#ffd98a'), '#8a4a1a');
      ctx.fillStyle = '#fffbe6'; for (const [a, b, c] of [[-0.26, 0, 0.09], [0.06, -0.2, 0.1], [0.32, 0.04, 0.07]]) { ctx.beginPath(); ctx.ellipse(cx + k * a, cy + k * b, k * c, k * c * 0.8, 0, 0, 7); ctx.fill(); }
    };
    one(x - s * 0.12, y - s * 0.24, s * 0.95); one(x + s * 0.46, y + s * 0.26, s * 0.42);
  },
};
export const GOODS_ART = Object.freeze(Object.keys(DRAW));
export function goodsArt(ctx, id, x, y, s) { if (!Object.hasOwn(DRAW, id)) return false; ctx.save(); ctx.lineJoin = ctx.lineCap = 'round'; DRAW[id](ctx, x, y, s); ctx.restore(); return true; }

// 좌판: 짙은 나무 벽과 기둥, 위에는 줄무늬 차양. 창의 테두리보다 조금 넓다
export const AWNING = 46;
export function stallFront(ctx, r) {
  const { left: x, top: y, width: w, height: h } = r; ctx.save();
  ctx.shadowColor = '#0008'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; rr(ctx, x, y + 8, w, h - 8, 12); ctx.fillStyle = '#3b2513'; ctx.fill(); ctx.shadowColor = 'transparent';
  rr(ctx, x + 8, y + 8, w - 16, h - 16, 6); ctx.fillStyle = grad(ctx, y, y + h, '#7b5230', '#5f3d22'); ctx.fill(); ctx.save(); ctx.clip();
  const n = Math.max(4, Math.round(w / 58)), pw = (w - 16) / n; ctx.lineWidth = 1.5; ctx.strokeStyle = '#4a2f1b'; for (let i = 1; i < n; i++) { ctx.beginPath(); ctx.moveTo(x + 8 + i * pw, y); ctx.lineTo(x + 8 + i * pw, y + h); ctx.stroke(); }
  ctx.lineWidth = 1; ctx.strokeStyle = '#4a2f1b66'; for (let i = 0; i < n; i++) for (const k of [0.3, 0.68]) { const gx = x + 8 + (i + k) * pw; ctx.beginPath(); ctx.moveTo(gx, y); ctx.bezierCurveTo(gx + 3, y + h * 0.3, gx - 3, y + h * 0.6, gx + 1, y + h); ctx.stroke(); }
  ctx.fillStyle = grad(ctx, y + AWNING, y + AWNING + 34, '#1d0f06aa', '#1d0f0600'); ctx.fillRect(x, y + AWNING - 6, w, 42); ctx.restore();
  for (const px of [x, x + w - 12]) { rr(ctx, px, y + 10, 12, h - 10, 4); const g = ctx.createLinearGradient(px, 0, px + 12, 0); g.addColorStop(0, '#b07a45'); g.addColorStop(1, '#85562d'); inked(ctx, g, '#3b2513'); }
  // 차양: 붉은 폭과 크림 폭, 아래는 둥근 자락
  const over = Math.min(8, x), ax = x - over, aw = w + over * 2, m = Math.max(7, Math.round(aw / 40) | 1), sw = aw / m, top = y - 4, bottom = y + AWNING - 12;
  ctx.shadowColor = '#0006'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  for (let i = 0; i < m; i++) { const a = ax + i * sw, inset = (k) => ax + 14 + ((aw - 28) * k) / m; ctx.beginPath(); ctx.moveTo(inset(i), top); ctx.lineTo(inset(i + 1), top); ctx.lineTo(a + sw, bottom); ctx.arc(a + sw / 2, bottom, sw / 2, 0, Math.PI); ctx.closePath(); inked(ctx, i % 2 ? grad(ctx, top, bottom + sw / 2, '#fff4d8', '#ecd7a6') : grad(ctx, top, bottom + sw / 2, '#f8cb62', '#e3a02c'), '#5a3820', 1.4); }
  ctx.shadowColor = 'transparent'; rr(ctx, ax + 8, top - 5, aw - 16, 9, 4); inked(ctx, '#a8733f', '#3b2513'); ctx.restore();
}
// 광장 작업대: 밝은 널 벽에 들보가 가로지르고 톱, 망치, 끌, 솔이 걸려 있다. 아래는 두꺼운 작업대
export function benchFront(ctx, r, tools = '') {
  const { left: x, top: y, width: w, height: h } = r; ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
  ctx.shadowColor = '#0008'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; rr(ctx, x, y, w, h, 12); ctx.fillStyle = '#3b2513'; ctx.fill(); ctx.shadowColor = 'transparent';
  rr(ctx, x + 5, y + 5, w - 10, h - 10, 8); ctx.fillStyle = grad(ctx, y, y + h, '#8b6440', '#6d4b2c'); ctx.fill(); ctx.save(); ctx.clip();
  const n = Math.max(6, Math.round(h / 54)), ph = h / n; ctx.lineWidth = 1.5; ctx.strokeStyle = '#533618'; for (let i = 1; i < n; i++) { ctx.beginPath(); ctx.moveTo(x, y + i * ph); ctx.lineTo(x + w, y + i * ph); ctx.stroke(); }
  ctx.lineWidth = 1; ctx.strokeStyle = '#53361855'; for (let i = 0; i < n; i++) { const gy = y + (i + 0.5) * ph; ctx.beginPath(); ctx.moveTo(x, gy); ctx.bezierCurveTo(x + w * 0.3, gy + 4, x + w * 0.6, gy - 4, x + w, gy + 2); ctx.stroke(); }
  ctx.restore();
  rr(ctx, x + 2, y + 2, w - 4, 15, 6); inked(ctx, grad(ctx, y, y + 17, '#b98350', '#8f5f33'), '#3b2513', 1.6); // 들보
  const peg = (px, draw) => { ctx.beginPath(); ctx.arc(px, y + 17, 2.6, 0, 7); inked(ctx, '#e8c987', '#3b2513', 1.2); ctx.save(); ctx.translate(px, y + 18); draw(); ctx.restore(); };
  const steel = '#cfd6d8', dark = '#39434a', grip = '#c4713d';
  if (tools === 'wool') { // 양을 빗는 창(brush-ui.js): 솔과 털 깎는 가위
    for (const px of [x + 34, x + w - 34]) peg(px, () => { rr(ctx, -3, 2, 6, 14, 2.5); inked(ctx, '#d9a566', '#4a2f1b', 1.2); rr(ctx, -10, 15, 20, 10, 4); inked(ctx, '#b98a52', '#4a2f1b', 1.2); ctx.beginPath(); for (let k = -7; k < 9; k += 3.5) { ctx.moveTo(k, 26); ctx.lineTo(k, 34); } ctx.lineWidth = 2; ctx.strokeStyle = '#f0dcae'; ctx.stroke(); });
    peg(x + 68, () => { ctx.beginPath(); ctx.arc(0, 7, 6, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = steel; ctx.stroke(); for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 2, 13); ctx.lineTo(d * 7, 16); ctx.lineTo(d * 1, 40); ctx.closePath(); inked(ctx, steel, dark, 1.2); } });
  } else if (tools === 'fest') { // 계절 잔치(festival-play.js): 등불과 북채
    for (const px of [x + 34, x + w - 34]) peg(px, () => { rr(ctx, -5, 5, 10, 4, 1); inked(ctx, '#8a5a2e', '#4a2f1b', 1.2); ctx.beginPath(); ctx.ellipse(0, 20, 12, 11, 0, 0, 7); inked(ctx, '#ffd980', '#4a2f1b', 1.4); rr(ctx, -5, 31, 10, 4, 1); inked(ctx, '#8a5a2e', '#4a2f1b', 1.2); });
    for (const px of [x + 68, x + w - 68]) peg(px, () => { ctx.rotate(px < x + w / 2 ? 0.08 : -0.08); rr(ctx, -2.5, 1, 5, 32, 2.5); inked(ctx, '#d9a566', '#4a2f1b', 1.2); ctx.beginPath(); ctx.arc(0, 37, 6.5, 0, 7); inked(ctx, '#f7ead0', '#4a2f1b', 1.3); });
  } else {
  peg(x + 34, () => { ctx.rotate(0.06); ctx.beginPath(); ctx.moveTo(-6, 14); ctx.lineTo(7, 14); ctx.lineTo(3, 46); ctx.lineTo(-3, 46); ctx.closePath(); inked(ctx, steel, dark, 1.2); ctx.beginPath(); for (let k = 0; k < 8; k++) { ctx.moveTo(7 - k * 0.5, 16 + k * 4); ctx.lineTo(9.5 - k * 0.5, 18 + k * 4); ctx.lineTo(6.5 - k * 0.5, 20 + k * 4); } ctx.strokeStyle = dark; ctx.stroke(); rr(ctx, -7, 1, 15, 14, 5); inked(ctx, grip, '#4a2f1b', 1.2); rr(ctx, -2, 5, 5, 6, 2); ctx.fillStyle = '#6d4b2c'; ctx.fill(); });
  peg(x + 68, () => { rr(ctx, -2.5, 8, 5, 36, 2); inked(ctx, '#d9a566', '#4a2f1b', 1.2); rr(ctx, -11, 1, 20, 10, 2.5); inked(ctx, '#7c878c', dark, 1.2); });
  peg(x + w - 68, () => { rr(ctx, -3, 2, 6, 17, 2.5); inked(ctx, grip, '#4a2f1b', 1.2); ctx.beginPath(); ctx.moveTo(-2, 19); ctx.lineTo(2, 19); ctx.lineTo(4, 42); ctx.lineTo(-4, 38); ctx.closePath(); inked(ctx, steel, dark, 1.2); });
  peg(x + w - 34, () => { rr(ctx, -2.5, 1, 5, 22, 2.5); inked(ctx, '#d9a566', '#4a2f1b', 1.2); rr(ctx, -8, 22, 16, 7, 2); inked(ctx, '#7c878c', dark, 1.2); ctx.beginPath(); ctx.moveTo(-7, 29); ctx.lineTo(7, 29); ctx.lineTo(5, 43); ctx.lineTo(-5, 43); ctx.closePath(); inked(ctx, '#e9dcc0', '#4a2f1b', 1.2); ctx.beginPath(); ctx.moveTo(-6, 38); ctx.lineTo(6, 38); ctx.lineTo(5, 43); ctx.lineTo(-5, 43); ctx.closePath(); ctx.fillStyle = '#5b9fc4'; ctx.fill(); });
  }
  rr(ctx, x - 4, y + h - 68, w + 8, 72, 8); inked(ctx, grad(ctx, y + h - 68, y + h, '#a8733f', '#7a4a22'), '#3b2513', 1.8); ctx.fillStyle = '#ffffff22'; ctx.fillRect(x, y + h - 65, w, 4); // 작업대 윗면
  ctx.restore();
}
// 분필로 적은 칠판
export function chalkboard(ctx, r) { rr(ctx, r.left, r.top, r.width, r.height, 7); inked(ctx, '#b07a45', '#3b2513', 1.5); rr(ctx, r.left + 4, r.top + 4, r.width - 8, r.height - 8, 4); ctx.fillStyle = '#3b2616'; ctx.fill(); ctx.fillStyle = '#ffffff0d'; ctx.beginPath(); ctx.ellipse(r.left + r.width * 0.7, r.top + r.height * 0.4, r.width * 0.22, r.height * 0.22, -0.2, 0, 7); ctx.fill(); }
// 물건이 담긴 궤짝. 위는 물건이 놓이는 안쪽, 아래는 이름을 적은 널. down 이면 조금 눌린다
export const CRATE_FACE = 40;
export function crate(ctx, r, { hot = false, off = false } = {}) {
  const { left: x, top: y, width: w } = r, h = r.height - 4, face = y + h - CRATE_FACE; ctx.save(); if (off) ctx.globalAlpha *= 0.62;
  rr(ctx, x, y + 4, w, h, 8); ctx.fillStyle = '#26150a'; ctx.fill();
  rr(ctx, x, y, w, h, 8); inked(ctx, '#a06b3a', '#33200f', 1.8);
  rr(ctx, x + 6, y + 6, w - 12, face - y - 2, 5); ctx.fillStyle = grad(ctx, y, face, hot ? '#f6dc9a' : '#e2c48e', hot ? '#dfb35a' : '#c39c62'); ctx.fill(); ctx.save(); ctx.clip();
  ctx.strokeStyle = '#8f6a3a88'; ctx.lineWidth = 1.4; for (let i = 0; i < 16; i++) { const a = x + 6 + ((w - 12) * ((i * 7) % 16)) / 15, b = face - 2 - ((i * 5) % 7); ctx.beginPath(); ctx.moveTo(a - 7, b); ctx.quadraticCurveTo(a, b - 6 - (i % 3) * 2, a + 8, b + 1); ctx.stroke(); } // 바닥에 깐 짚
  ctx.fillStyle = grad(ctx, y + 4, y + 20, '#0004', '#0000'); ctx.fillRect(x, y + 4, w, 16); ctx.restore();
  rr(ctx, x + 2, face, w - 4, CRATE_FACE - 2, 5); inked(ctx, grad(ctx, face, y + h, '#8d5b2e', '#70441f'), '#33200f', 1.4);
  if (w > 96) for (const nx of [x + 8, x + w - 8]) { ctx.beginPath(); ctx.arc(nx, face + 7, 1.9, 0, 7); ctx.fillStyle = '#d9b45e'; ctx.fill(); }
  ctx.restore();
}
// 끈에 매달린 꼬리표(값). 오늘 찾는 것은 붉다
export function tag(ctx, r, hot = false) {
  const { left: x, top: y, width: w, height: h } = r; ctx.save(); ctx.shadowColor = '#0005'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5; ctx.beginPath(); ctx.moveTo(x + 7, y); ctx.lineTo(x + w - 3, y); ctx.quadraticCurveTo(x + w, y, x + w, y + 3); ctx.lineTo(x + w, y + h - 3); ctx.quadraticCurveTo(x + w, y + h, x + w - 3, y + h); ctx.lineTo(x + 7, y + h); ctx.lineTo(x, y + h / 2); ctx.closePath(); inked(ctx, hot ? '#f4b740' : '#fff6dc', '#5a3820', 1.3); ctx.restore();
}
