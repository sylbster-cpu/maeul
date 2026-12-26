// 캔버스 화면의 모양(2026-12-24). 나무 간판, 널빤지, 양피지, 수첩의 책갈피를 그린다. 자리와 크기는 canvas-ui.js 가 넘겨준다.
// 빛깔이 뜻을 가진 단추(완료, 거두기, 고른 것)는 정해 둔 바탕 빛깔을 그대로 쓰고 도톰한 모양만 입힌다.
// 색은 셋(assets/village-style.css 의 「화면 기준」): 크림 paper, 나무 wood, 꿀빛 honey. 나머지는 이 셋의 밝고 짙은 단계다.
export const LIP = 4; // 단추의 두께
const HONEY = '#f4b740';
export const PALETTE = {
  light: { wood: '#a8733f', woodLight: '#c08a52', woodDark: '#6b4423', grain: '#8a5a2e55', cream: '#fff8e4', paper: '#fff4d9', paperEdge: '#dfc79b', shade: '#3b281455', nail: '#e9c46a', ring: HONEY, leather: '#8a5a2e', line: '#dfc79b' },
  dark: { wood: '#5f4229', woodLight: '#755236', woodDark: '#2e1e10', grain: '#2a1a0c66', cream: '#fdf1d3', paper: '#2f2218', paperEdge: '#664b33', shade: '#0009', nail: '#b8924a', ring: HONEY, leather: '#4b2d20', line: '#664b33' },
};
import { stallFront, benchFront, chalkboard, crate, tag, coin, pouch } from './market-art.js';
const px = (v) => parseFloat(v) || 0;
const box = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const clear = (c) => !c || c === 'transparent' || /,\s*0\)$/.test(c);
// 빛깔을 어둡게(t<0) 밝게(t>0). 셈한 값(rgb)과 여섯 자리 #값을 받는다
// 단추의 두께와 테두리: 제 빛깔에 나무 빛깔을 곱한다(회색으로 죽지 않게)
const under = (fill) => { const m = /rgba?\(([^)]+)\)/.exec(tint(fill, 0)); if (!m) return fill; const [r, g, b, a = 1] = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return `rgba(${Math.round(r * 0.7)},${Math.round(g * 0.52)},${Math.round(b * 0.34)},${a})`; };
export function tint(color, t) {
  if (/^#[0-9a-f]{6}$/i.test(color)) color = `rgb(${[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))})`;
  const m = /rgba?\(([^)]+)\)/.exec(color); if (!m) return color;
  const [r, g, b, a = 1] = m[1].split(/[,\s/]+/).filter(Boolean).map(Number), to = t < 0 ? 0 : 255, k = Math.abs(t), f = (v) => Math.round(v + (to - v) * k);
  return `rgba(${f(r)},${f(g)},${f(b)},${a})`;
}
function shadow(ctx, colors, y = 3, blur = 8) { ctx.shadowColor = colors.shade; ctx.shadowOffsetY = y; ctx.shadowBlur = blur; }
const noShadow = (ctx) => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };

// 나무판: 밝은 윗면, 결, 짙은 아랫단
function wood(ctx, x, y, w, h, r, c) {
  ctx.save(); shadow(ctx, c); box(ctx, x, y + 3, w, h, r); ctx.fillStyle = c.woodDark; ctx.fill(); noShadow(ctx);
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, c.woodLight); g.addColorStop(1, c.wood);
  box(ctx, x, y, w, h, r); ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
  ctx.strokeStyle = c.grain; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 1, n = Math.max(2, Math.round(h / 13)); i < n; i++) { const yy = y + (h * i) / n, s = (i % 2 ? 1 : -1) * 2.2; ctx.moveTo(x, yy); ctx.bezierCurveTo(x + w * 0.3, yy + s, x + w * 0.6, yy - s, x + w, yy + s * 0.4); }
  ctx.stroke(); ctx.restore();
  ctx.strokeStyle = c.woodDark; ctx.lineWidth = 2; box(ctx, x + 1, y + 1, w - 2, h - 2, r - 1); ctx.stroke(); ctx.restore();
}
const nail = (ctx, x, y, c) => { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fillStyle = c.nail; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = c.woodDark; ctx.stroke(); };
// 나무틀에 끼운 양피지
function framed(ctx, r, c, { edge = c.wood, side = 6 } = {}) {
  const { left: x, top: y, width: w, height: h } = r;
  ctx.save(); shadow(ctx, c, 5, 14); box(ctx, x, y + 2, w, h, 18); ctx.fillStyle = c.woodDark; ctx.fill(); noShadow(ctx);
  box(ctx, x, y, w, h, 18); ctx.fillStyle = edge; ctx.fill(); ctx.strokeStyle = c.woodDark; ctx.lineWidth = 1.5; ctx.stroke();
  box(ctx, x + side, y + side, w - side * 2, h - side * 2, 12); ctx.fillStyle = c.paper; ctx.fill(); ctx.strokeStyle = c.paperEdge; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  return { inset: side + 1 }; // 넘기는 내용이 틀 위로 올라오지 않게 할 안쪽 자리
}
// 도톰한 단추. 누르면 아랫단이 낮아진다
function lifted(ctx, r, cs, c, down, radius) {
  const lip = LIP - (LIP - 1) * down, { left: x, top: y, width: w } = r, h = r.height - LIP, fill = clear(cs.backgroundColor) ? c.paper : cs.backgroundColor, edge = under(fill);
  ctx.save(); ctx.shadowColor = c.shade; ctx.shadowOffsetY = 2 * (1 - down); ctx.shadowBlur = 5 * (1 - down); box(ctx, x, y + lip, w, h, radius); ctx.fillStyle = edge; ctx.fill(); noShadow(ctx);
  box(ctx, x, y, w, h, radius); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke();
  box(ctx, x + 3, y + 2.5, w - 6, Math.min(h * 0.4, 14), radius - 3); ctx.fillStyle = `rgba(255,255,255,${c === PALETTE.dark ? 0.09 : 0.22})`; ctx.fill(); ctx.restore();
}
function ribbon(ctx, r, fill) {
  const { left: x, top: y, width: w, height: h } = r, n = 8, edge = tint(fill, -0.35);
  ctx.save(); ctx.shadowColor = '#0004'; ctx.shadowOffsetY = 2; ctx.shadowBlur = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - n, y + h / 2); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x + n, y + h / 2); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); noShadow(ctx); ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = edge; ctx.stroke(); ctx.restore();
}
// whole: 화면을 다 칠했다. 캔버스가 화면을 다 덮어야 막이 중간에서 끊기지 않는다(canvas-ui.js)
const dim = (color) => (ctx) => { ctx.fillStyle = color; ctx.fillRect(-999, -999, 9999, 9999); ctx.whole = true; };

// 화면 끝까지 닿는 널빤지. side 1 은 아래에, -1 은 위에 짙은 단이 있다
function plank(ctx, r, c, side) {
  const { left: x, top: y, width: w, height: h } = r, g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#96612f'); g.addColorStop(1, '#7d4e25'); // 작은 크림빛 글이 읽히게 간판처럼 짙게
  ctx.save(); shadow(ctx, c, side * 3, 8); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); noShadow(ctx); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.strokeStyle = c.grain; ctx.lineWidth = 1.2;
  for (let i = 1, n = Math.max(2, Math.round(h / 14)); i < n; i++) { const yy = y + (h * i) / n; ctx.beginPath(); ctx.moveTo(x, yy); ctx.bezierCurveTo(x + w * 0.3, yy + 3, x + w * 0.6, yy - 3, x + w, yy + 1); ctx.stroke(); }
  ctx.fillStyle = c.woodDark; ctx.fillRect(x, side > 0 ? y + h - 4 : y, w, 4); ctx.restore();
}
// 여는 화면의 언덕과 작은 집
function hills(ctx, r) {
  const { left: x, width: w, bottom: b, height: h } = r, y = b - h * 0.2; ctx.save(); ctx.beginPath(); ctx.rect(x, r.top, w, h); ctx.clip();
  ctx.fillStyle = '#9cc27d'; ctx.beginPath(); ctx.ellipse(x + w * 0.2, y + h * 0.2, w * 0.7, h * 0.27, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#86b069'; ctx.beginPath(); ctx.ellipse(x + w * 0.85, y + h * 0.22, w * 0.75, h * 0.26, 0, 0, 7); ctx.fill();
  const hx = x + w * 0.76, hy = y - h * 0.02; ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = '#6b4423'; ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.rect(hx - 20, hy - 20, 40, 26); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c4583d'; ctx.beginPath(); ctx.moveTo(hx - 27, hy - 19); ctx.lineTo(hx, hy - 42); ctx.lineTo(hx + 27, hy - 19); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = HONEY; ctx.beginPath(); ctx.rect(hx - 6, hy - 11, 12, 17); ctx.fill(); ctx.stroke(); ctx.restore();
}
// 친구의 말풍선. 꼬리의 자리는 CSS 의 --tail 을 읽는다
function bubble(ctx, r, { el, cs }) {
  const x = r.left + r.width / 2 + px(cs.getPropertyValue('--tail')), under = el.classList.contains('below'), y = under ? r.top : r.bottom, s = under ? -1 : 1;
  ctx.save(); ctx.shadowColor = '#0003'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2; box(ctx, r.left, r.top, r.width, r.height, 12); ctx.fillStyle = '#fffaf0'; ctx.fill(); noShadow(ctx); ctx.lineWidth = 2; ctx.strokeStyle = '#a8733f'; ctx.lineJoin = 'round'; ctx.stroke();
  if (!el.classList.contains('side')) { ctx.beginPath(); ctx.moveTo(x - 6, y - s); ctx.lineTo(x, y + s * 7); ctx.lineTo(x + 6, y - s); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x, y + s * 7); ctx.lineTo(x + 6, y); ctx.stroke(); }
  ctx.restore();
}

// ink: null 은 바깥에서 물려받은 글 빛깔을 지운다(단추의 글은 자기 빛깔로 적는다)
const button = (ctx, r, { cs, colors, down }) => { lifted(ctx, r, cs, colors, down, Math.min(13, px(cs.borderTopLeftRadius) || 12)); return { ink: null }; };
// 메뉴의 그림(24×24). 열쇠는 단추의 id 나 data-art
const MENU_ART = {
  // 카메라 돌리기: 땅 한 칸과 그 둘레를 도는 화살표. 사진기 그림은 사진을 찍는 단추로 읽혔다(2026-12-27)
  'cam-left': 'M12 3l6.5 3.6L12 10.2L5.5 6.6zM3.6 11.2c.6 6.6 12.4 9.4 17 2.4M1.6 14.8l2-3.6l3.8 1.8', 'cam-right': 'M12 3l6.5 3.6L12 10.2L5.5 6.6zM20.4 11.2c-.6 6.6-12.4 9.4-17 2.4M22.4 14.8l-2-3.6l-3.8 1.8', 'menu-toggle': 'M5.5 7h13M5.5 12h13M5.5 17h13',
  'keep-action': 'M4 8h16v12H4zM3 4h18v4H3zM10 12h4', 'share-house': 'M4 12l8-7 8 7M6.5 10v9h11v-9M12 18v-6m-2.5 2.5L12 12l2.5 2.5', 'online-action': 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M4 12h16M12 4c-5 5-5 11 0 16c5-5 5-11 0-16',
  'account-home-action': 'M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3M12 14.5v2.5', 'shelter-action': 'M3 20h18M6 20l6-14 6 14M12 6V3M10 20l2-5 2 5', 'help-toggle': 'M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18v.2',
  sound: 'M4 10v4h4l5 4V6L8 10zM16 9q2 3 0 6M18.5 7q3.5 5 0 10', 'fps-toggle': 'M4 17a8 8 0 1 1 16 0M12 16l4-5', 'hand-toggle': 'M8 13V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v8q0 6-5.5 6-3.5 0-5.5-3.5L4 13q1.5-2 4 1', 'music-action': 'M9 18V6l10-2v12M9 18a2.5 2 0 1 1-5 0a2.5 2 0 1 1 5 0M19 16a2.5 2 0 1 1-5 0a2.5 2 0 1 1 5 0',
  guide: 'M12 21V4M12 5h7l2 2.5-2 2.5h-7M12 11H6l-2 2.5L6 16h6', look: 'M8 4L4 7l2 4 2-1v10h8V10l2 1 2-4-4-3q-4 3-8 0', quality: 'M12 3l2.4 6.1L21 9.6l-5 4.3 1.6 6.6L12 17l-5.6 3.5L8 13.9 3 9.6l6.6-.5z',
};
const art = new Map(Object.entries(typeof Path2D === 'undefined' ? {} : MENU_ART).map(([id, d]) => [id, new Path2D(d)]));
// 정해 둔 모양. 위에서부터 처음 맞는 것을 쓴다
const SKINS = [
  // 지금 있는 곳: 오른쪽을 가리키는 나무 간판
  ['.place-btn', (ctx, r, { colors: c, down }) => {
    const { left: x, top: y, width: w } = r, h = r.height - LIP, tip = 10;
    const sign = (dy) => { ctx.beginPath(); ctx.moveTo(x + 6, y + dy); ctx.lineTo(x + w - tip, y + dy); ctx.lineTo(x + w, y + dy + h / 2); ctx.lineTo(x + w - tip, y + dy + h); ctx.lineTo(x + 6, y + dy + h); ctx.quadraticCurveTo(x, y + dy + h, x, y + dy + h - 6); ctx.lineTo(x, y + dy + 6); ctx.quadraticCurveTo(x, y + dy, x + 6, y + dy); ctx.closePath(); };
    ctx.save(); shadow(ctx, c); sign(LIP - (LIP - 1) * down); ctx.fillStyle = c.woodDark; ctx.fill(); noShadow(ctx); const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#94602f'); g.addColorStop(1, '#7d4e25'); sign(0); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = c.woodDark; ctx.stroke(); nail(ctx, x + 5.5, y + 6, c); nail(ctx, x + 5.5, y + h - 6, c); ctx.restore();
    return { ink: '#fff8e4' };
  }],
  // 카메라와 메뉴: 둥근 나무 단추
  ['.cam > button', (ctx, r, { el, cs, colors: c, down }) => {
    const on = el.getAttribute('aria-expanded') === 'true', R = Math.min(r.width, r.height) / 2 - 2.5, x = r.left + r.width / 2, y = r.top + r.height / 2 - 1;
    ctx.save(); shadow(ctx, c); ctx.beginPath(); ctx.arc(x, y + LIP - (LIP - 1) * down, R, 0, 7); ctx.fillStyle = c.woodDark; ctx.fill(); noShadow(ctx);
    ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = c.wood; ctx.fill(); ctx.strokeStyle = c.woodDark; ctx.lineWidth = 1.5; ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, R - 4, 0, 7); ctx.fillStyle = on ? cs.backgroundColor : c.paper; ctx.fill();
    const p = art.get(el.id); if (p) { ctx.translate(x - 12, y - 12); ctx.lineWidth = 2.4; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = cs.color; ctx.stroke(p); }
    ctx.restore(); return { own: !!p }; // 그림을 직접 그렸으므로 글자는 그리지 않는다
  }],
  ['.dock', (ctx, r, { colors: c }) => { wood(ctx, r.left, r.top, r.width, r.height - 2, 18, c); }],
  ['.save-chip', (ctx, r, { cs, colors: c }) => { ctx.save(); box(ctx, r.left, r.top, r.width, r.height, 9); ctx.fillStyle = cs.backgroundColor; ctx.fill(); ctx.setLineDash([3, 3]); ctx.strokeStyle = c.wood; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore(); }],
  ['.hint, .toast', (ctx, r, { cs }) => ribbon(ctx, { left: r.left - 4, top: r.top, width: r.width + 8, height: r.height }, cs.backgroundColor)],
  ['.share-layer, .online-layer, .layer, .invite-layer', dim('rgba(24,16,8,0.55)')],
  // 수첩: 가죽 표지와 위쪽의 고리
  ['.share-panel', (ctx, r, { colors: c }) => {
    framed(ctx, r, c, { edge: c.leather, side: 7 }); ctx.save(); ctx.lineWidth = 2.4;
    for (let x = r.left + 34; x < r.right - 26; x += 26) { ctx.beginPath(); ctx.arc(x, r.top + 3, 5, Math.PI * 0.85, Math.PI * 2.15); ctx.strokeStyle = '#d8d3c6'; ctx.stroke(); }
    ctx.restore(); return { inset: 8 };
  }],
  // 주민의 말: 아래의 상자, 위에 걸친 이름표, 넘기는 표시. 고를 것은 따로 뜬 작은 틀
  ['.life-panel:is([data-panel=neighbor],[data-panel=year])', () => {}], // year: 한 해 돌아보기(year-play.js). 주민의 말과 같은 상자를 쓴다
  ['.talk-box, .talk-choices', (ctx, r) => framed(ctx, r, PALETTE.light, { side: 5 })],
  ['.talk-box h2', (ctx, r) => { wood(ctx, r.left, r.top, r.width, r.height, 9, PALETTE.light); return { ink: '#fff8e4' }; }],
  ['.talk-next', (ctx, r) => { const x = r.right - 25, y = r.bottom - 21; ctx.beginPath(); ctx.moveTo(x - 8, y - 5); ctx.lineTo(x + 8, y - 5); ctx.lineTo(x, y + 6); ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = ctx.fillStyle = PALETTE.light.wood; ctx.stroke(); ctx.fill(); }],
  // 잔치의 북(drum-ui.js): 아래의 띠만 보이고 광장이 그대로 보인다
  ['.life-panel[data-panel=drum]', () => {}],
  ['.life-panel[data-panel=drum] h2', (ctx, r) => { wood(ctx, r.left, r.top, r.width, r.height, 9, PALETTE.light); return { ink: '#fff8e4' }; }],
  // 장터(market-play.js): 줄무늬 차양을 친 좌판. 물건은 궤짝에, 값은 꼬리표에, 가진 잎전은 주머니에(그림은 market-art.js)
  ['.life-panel[data-panel=market]', (ctx, r) => { dim('rgba(24,16,8,0.42)')(ctx); stallFront(ctx, r); }],
  // 광장 작업대(bench-play.js)와 요리 손질: 연장이 걸린 벽. 창의 크기와 틀은 장터와 같다
  ['.life-panel:is([data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest])', (ctx, r, { el }) => { dim('rgba(24,16,8,0.42)')(ctx); benchFront(ctx, r, el.dataset.panel === 'brush' ? 'wool' : el.dataset.panel === 'fest' ? 'fest' : ''); }],
  ['.life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]) h2', (ctx, r) => { ctx.lineWidth = 2; ctx.strokeStyle = PALETTE.light.woodDark; for (const x of [r.left + 16, r.right - 16]) { ctx.beginPath(); ctx.moveTo(x, r.top - 9); ctx.lineTo(x, r.top + 3); ctx.stroke(); } wood(ctx, r.left, r.top, r.width, r.height, 8, PALETTE.light); }],
  ['#market-coins', (ctx, r) => { box(ctx, r.left + 13, r.top + 6, r.width - 13, r.height - 12, 12); ctx.fillStyle = '#2b1809'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#c9963f'; ctx.stroke(); pouch(ctx, r.left + 18, r.top + r.height / 2 + 1, 20); }],
  ['.market-board', (ctx, r) => chalkboard(ctx, r)],
  ['.market-crate', (ctx, r, { el }) => crate(ctx, r, { hot: 'hot' in el.dataset, off: el.disabled || el.getAttribute('aria-disabled') === 'true' })],
  ['.market-tag', (ctx, r, { el }) => { tag(ctx, r, 'hot' in el.dataset); if (!el.matches('.bench-tag')) coin(ctx, r.left + 14, r.top + r.height / 2, 5.5); }],
  ['.market-plank, .life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]) .life-close', (ctx, r, { el, down }) => {
    const on = el.getAttribute('aria-pressed') === 'true' || el.dataset.act === 'buy' || (el.matches('.cook-assist') && el.dataset.ready !== 'false'), { left: x, top: y, width: w } = r, h = r.height - LIP; ctx.save(); box(ctx, x, y + LIP - (LIP - 1) * down, w, h, 9); ctx.fillStyle = '#26150a'; ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, on ? '#ffd984' : '#94602f'); g.addColorStop(1, on ? HONEY : '#7a4a22'); box(ctx, x, y, w, h, 9); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#33200f'; ctx.stroke(); if (w >= 72) { nail(ctx, x + 8, y + h / 2, PALETTE.light); nail(ctx, x + w - 8, y + h / 2, PALETTE.light); } ctx.restore(); // 좁은 단추에는 못을 박지 않는다(글을 가린다)
  }],
  ['.life-panel, .ask-box', (ctx, r) => { const c = PALETTE.light; dim('rgba(24,16,8,0.42)')(ctx); framed(ctx, r, c); for (const [x, y] of [[r.left + 10, r.top + 10], [r.right - 10, r.top + 10], [r.left + 10, r.bottom - 10], [r.right - 10, r.bottom - 10]]) nail(ctx, x, y, c); return { inset: 7 }; }],
  // 딸린 화면(쉼터, 작은 연주): 위아래의 막대는 널빤지, 글은 그 위에 크림빛으로
  ['#app > header', (ctx, r, { colors: c }) => { plank(ctx, r, c, 1); }],
  ['#app > header :is(.heading, #owned)', () => ({ ink: '#fff8e4' })],
  ['#actions, #controls', (ctx, r, { colors: c }) => { plank(ctx, r, c, -1); }],
  ['#controls > #status', () => ({ ink: '#fff8e4' })],
  ['#message, #stage-tag, #note-bubble', (ctx, r, { colors: c }) => { if (r.width > 24) ribbon(ctx, { left: r.left - 4, top: r.top, width: r.width + 8, height: r.height }, 'rgb(255,250,236)'); }],
  ['.lobby, .loading, #loading', (ctx, r, { el }) => { const g = ctx.createLinearGradient(0, r.top, 0, r.bottom); g.addColorStop(0, '#bfe0e6'); g.addColorStop(0.62, '#dcebc6'); g.addColorStop(1, '#a9c98a'); ctx.fillStyle = g; ctx.fillRect(r.left, r.top, r.width, r.height); if (r.height > 260) hills(ctx, r); return el.id === 'loading' ? { ink: '#4a2f1b' } : {}; }],
  ['#talk', (ctx, r, { colors: c }) => wood(ctx, r.left - 5, r.top - 5, r.width + 10, r.height + 10, 16, c)],
  ['.say-bubble', bubble],
  ['.key', (ctx, r, o) => {
    const on = o.el.classList.contains('active'), { left: x, top: y, width: w } = r, h = r.height - 3; ctx.save(); if (on) ctx.translate(0, 2);
    box(ctx, x, y + 3, w, h, 10); ctx.fillStyle = '#8d6a3a'; ctx.fill(); box(ctx, x, y, w, h, 10); ctx.fillStyle = on ? HONEY : o.el.classList.contains('high') ? '#fff6dd' : '#efd9ab'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#8d6a3a'; ctx.stroke(); ctx.restore();
  }],
  ['.tine', (ctx, r) => { const g = ctx.createLinearGradient(r.left, 0, r.right, 0); g.addColorStop(0, '#8f8b7c'); g.addColorStop(0.45, '#f4f1e4'); g.addColorStop(1, '#8f8b7c'); box(ctx, r.left, r.top, r.width, r.height, 3); ctx.fillStyle = g; ctx.fill(); }],
  ['#draft', (ctx, r, { colors: c }) => { box(ctx, r.left, r.top, r.width, r.height, 12); ctx.fillStyle = c.paper; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = c.paperEdge; ctx.stroke(); }],
  // 화환의 칸: 빈 칸은 점선, 꽂은 칸은 나무 테
  ['.wreath-slot', (ctx, r, { el, cs, colors: c, down }) => {
    const on = el.classList.contains('filled'), R = r.width / 2 - 2, x = r.left + r.width / 2, y = r.top + r.height / 2;
    ctx.save(); if (on && !down) shadow(ctx, c, 2, 5); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = cs.backgroundColor; ctx.fill(); noShadow(ctx); if (!on) ctx.setLineDash([5, 5]); ctx.lineWidth = 2.5; ctx.strokeStyle = on ? c.wood : c.line; ctx.stroke(); ctx.restore();
  }],
  ['.wreath-swatch', (ctx, r, { el, cs, colors: c }) => {
    const R = r.width / 2 - 1.5, x = r.left + r.width / 2, y = r.top + r.height / 2; ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = el.classList.contains('none') ? c.paper : cs.backgroundColor; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = c.woodDark; ctx.stroke();
    if (el.classList.contains('none')) { ctx.beginPath(); ctx.moveTo(x - R * 0.6, y + R * 0.6); ctx.lineTo(x + R * 0.6, y - R * 0.6); ctx.stroke(); } ctx.restore();
  }],
  ['.menu, .sheet, .help, .online-panel, .lobby-panel, .panel, #sheet', (ctx, r, { colors: c }) => framed(ctx, r, c, { side: 5 })],
  ['.catch-card', (ctx, r, { el, cs, colors: c }) => framed(ctx, r, c, { edge: el.dataset.tier > 0 ? cs.borderTopColor : c.wood, side: 5 })],
  ['#rare-dim', (ctx, r) => { const g = ctx.createRadialGradient(r.left + r.width / 2, r.top + r.height * 0.45, Math.min(r.width, r.height) * 0.3, r.left + r.width / 2, r.top + r.height * 0.45, Math.max(r.width, r.height) * 0.75); g.addColorStop(0, 'rgba(20,16,10,0)'); g.addColorStop(1, 'rgba(20,16,10,0.55)'); ctx.fillStyle = g; ctx.fillRect(r.left, r.top, r.width, r.height); }],
  // 수첩의 책갈피. 고른 것은 위로 솟는다
  ['.log-tabs button, .tabs button', (ctx, r, { el, cs, colors: c }) => {
    const on = el.getAttribute('aria-pressed') === 'true', y = r.top + (on ? 0 : 4), h = r.bottom - y;
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.left, y, r.width, h, [10, 10, 3, 3]); ctx.fillStyle = on ? cs.backgroundColor : c === PALETTE.dark ? '#443224' : '#efd9ab'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = on ? c.woodDark : c.line; ctx.stroke(); ctx.restore();
  }],
  // 옷 빛깔의 점: 꿀빛 단추 위에서도 보이게 갈색 테두리를 두른다
  ['.coat-dot', (ctx, r, { cs }) => { ctx.beginPath(); ctx.arc(r.left + 6, r.top + r.height / 2, 5.5, 0, 7); ctx.fillStyle = cs.color; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#4a2f1b'; ctx.stroke(); return { own: true }; }],
  // 기다리는 작물: 단추 아래쪽의 자란 만큼의 막대(CSS 의 ::after 자리)
  ['button[data-act=wait]', (ctx, r, o) => {
    button(ctx, r, o); const grown = Math.max(0, Math.min(100, px(o.cs.getPropertyValue('--grown')))) / 100, x = r.left + 11, w = r.width - 22, y = r.bottom - 14;
    box(ctx, x, y, w, 5, 3); ctx.fillStyle = '#5a3820'; ctx.fill(); if (grown > 0) { box(ctx, x, y, w * grown, 5, 3); ctx.fillStyle = HONEY; ctx.fill(); }
  }],
  ['button[data-crop]:not([data-solo])', (ctx, r, o) => { button(ctx, r, o); ctx.save(); box(ctx, r.left, r.top, r.width, r.height - 3, 12); ctx.clip(); ctx.fillStyle = o.cs.borderTopColor; ctx.fillRect(r.left, r.top, r.width, 5); ctx.restore(); }],
  ['.menu > button', (ctx, r, o) => {
    button(ctx, r, o); const p = art.get(o.el.dataset.art || o.el.id); if (!p) return;
    ctx.save(); ctx.translate(r.left + r.width / 2 - 14, r.top + 9); ctx.scale(28 / 24, 28 / 24); ctx.lineWidth = 1.8; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = o.cs.color; ctx.stroke(p); ctx.restore();
  }],
  // 수첩의 칸은 위에 붙어 있다. 지나가는 글이 비치지 않게 종이 띠를 먼저 깐다
  ['#fish-layer .log-tabs', (ctx, r, o) => { if (o.cs.position === 'sticky') { ctx.fillStyle = o.colors.paper; const up = o.el.parentElement.scrollTop > 30 ? 5 : 1; ctx.fillRect(r.left - 8, r.top - up, r.width + 16, r.height + up + 4); } }],
  // 수첩의 닫기는 아래에 붙어 있다. 뒤의 카드가 비치지 않게 종이 띠를 먼저 깐다
  ['#fish-close', (ctx, r, o) => { if (o.cs.position === 'sticky') { ctx.fillStyle = o.colors.paper; ctx.fillRect(r.left - 20, r.top - 8, r.width + 40, 99); } button(ctx, r, o); }],
  ['button, a.back, .lobby-panel a', button],
  ['summary', (ctx, r, { cs, el }) => { const x = r.left + 4, y = r.top + r.height / 2; ctx.fillStyle = cs.color; ctx.beginPath(); if (el.parentElement.open) { ctx.moveTo(x - 4, y - 3); ctx.lineTo(x + 6, y - 3); ctx.lineTo(x + 1, y + 4); } else { ctx.moveTo(x - 2, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x - 2, y + 5); } ctx.fill(); }],
  // 줄 사이는 점선으로 가른다
  ['.log-list li, #fish-list li, #gather-list li', (ctx, r, { colors: c }) => { ctx.save(); ctx.strokeStyle = c.line; ctx.setLineDash([2, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(r.left, r.bottom - 1); ctx.lineTo(r.right, r.bottom - 1); ctx.stroke(); ctx.restore(); }],
];
// 정해 둔 모양이 없으면 CSS 의 바탕과 테두리를 그대로 그린다. bare: 그린 것이 없다(캔버스의 높이를 정할 때 세지 않는다)
function plain(ctx, r, { cs }) {
  const radius = px(cs.borderTopLeftRadius), t = px(cs.borderTopWidth), b = px(cs.borderBottomWidth), round = /%$/.test(cs.borderTopLeftRadius) ? (Math.min(r.width, r.height) * radius) / 100 : radius;
  box(ctx, r.left + t / 2, r.top + t / 2, r.width - t, r.height - t, round);
  const back = !clear(cs.backgroundColor), edge = t && cs.borderTopStyle !== 'none' && !clear(cs.borderTopColor), under = !edge && b && cs.borderBottomStyle !== 'none'; if (!back && !edge && !under) return { bare: true };
  if (back) { ctx.fillStyle = cs.backgroundColor; ctx.fill(); }
  if (edge) { ctx.lineWidth = t; ctx.strokeStyle = cs.borderTopColor; ctx.stroke(); }
  else if (under) { ctx.fillStyle = cs.borderBottomColor; ctx.fillRect(r.left, r.bottom - b, r.width, b); }
}
const known = new WeakMap();
export function skinFor(el) {
  const key = `${el.className}|${el.dataset.panel || ''}|${el.dataset.act || ''}`; let got = known.get(el);
  if (!got || got.key !== key) { got = { key, skin: SKINS.find(([sel]) => el.matches(sel))?.[1] || plain }; known.set(el, got); }
  return got.skin;
}
export function focusRing(ctx, r, cs, c) { ctx.save(); box(ctx, r.left - 2, r.top - 2, r.width + 4, r.height + 4, px(cs.borderTopLeftRadius) + 2); ctx.lineWidth = 3; ctx.strokeStyle = c.woodDark; ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = c.ring; ctx.stroke(); ctx.restore(); }
