// 벽을 두드려 캐는 화면(2026-12-24, 17단계 동굴). 규칙은 isle.js(startTap, tapWall, tapNext)에 있다. 창의 틀은 요리 손질(cook-ui.js)과 같다.
// 두드린 자리가 숨은 자리에 가까울수록 금이 크게 가고 빛이 새며 소리가 맑다. 자리를 고르기 어려우면 아래 단추만 눌러도 끝난다. three.js 를 부르지 않는다
import { startTap, tapWall, tapNext, tapBonus, TAP } from './isle.js';
import { cookStyle } from './cook-ui.js';
import { findArt } from './isle-art.js';

const TONE = { crystal: ['#7e889c', '#6b7488', '#bdf3ff'], fossil: ['#9b8a73', '#86765f', '#fff0c4'], star: ['#85748c', '#6f6078', '#ffe28a'] };
const HOW = '벽을 두드려 보세요. 금이 큰 쪽에 숨어 있습니다.';
// body: 창의 본문 칸. kind: 숨은 것. from: 두드리다 만 벽. onTap(state): 두드릴 때마다. onDone(state): 드러난 때(적는 일은 부른 쪽이 한다)
export function openTap({ body, kind, calm = false, sound, haptics, from = null, onTap, onDone, random = Math.random }) {
  cookStyle(); let state = from || startTap(random), hitAt = -1e9, doneAt = 0; const [light, dark, shine] = TONE[kind];
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; return e; };
  const how = el('p', 'market-board', HOW), stage = el('div', 'cook-stage'); stage.id = 'tap-stage';
  const line = el('p', 'cook-line'); line.id = 'tap-line'; line.setAttribute('aria-live', 'polite');
  const assist = el('button', 'market-plank', '대신 두드려 주기'); assist.type = 'button'; assist.id = 'tap-assist';
  body.className = 'market-body cook-body'; body.append(how, stage, line, assist);
  const bonus = tapBonus(kind);
  const draw = () => { const last = state.taps.at(-1), text = state.done ? '드러났습니다!' : !last ? (bonus ? `${['한', '두', '세', '네'][TAP.good - 1]} 번 안에 찾으면 두 개입니다.` : '벽 어딘가가 비어 있습니다.') : last.heat > 0.72 ? '아주 맑은 소리가 납니다.' : last.heat > 0.45 ? '속이 빈 소리가 납니다.' : '둔한 소리가 납니다.'; line.textContent = bonus && !state.done && state.taps.length === TAP.good ? `${text} 이제 하나입니다.` : text; stage.dataset.taps = state.taps.length; stage.dataset.heat = last ? last.heat.toFixed(2) : ''; };
  function strike(x, y) {
    const next = tapWall(state, x, y); if (next === state) return; state = next; onTap?.(state); const heat = state.taps.at(-1).heat; hitAt = performance.now();
    sound?.('hook', { pitch: 1.1 + heat * 0.7, gain: 0.55 }); sound?.('step', { pitch: 0.6 + heat * 1.5, gain: 0.3 + heat }); haptics?.pulse(8 + Math.round(heat * 14)); draw();
    if (state.done) { doneAt = performance.now(); assist.disabled = true; sound?.('chime'); haptics?.pulse([14, 40, 22], { ticks: 2 }); onDone?.(state); }
  }
  stage.addEventListener('pointerdown', (e) => { if (state.done) return; const r = stage.getBoundingClientRect(); strike((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); e.preventDefault(); });
  stage.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  assist.addEventListener('click', () => { const p = tapNext(state); strike(p.x, p.y); });
  // 캔버스 화면(canvas-ui.js)이 부른다. 200×200 이 기준이다
  stage.paint = (ctx, r, { now }) => {
    const shake = calm ? 0 : Math.max(0, 1 - (now - hitAt) / 200), live = shake > 0 || (!calm && !state.taps.length) || (state.done && !calm && now - doneAt < 900);
    ctx.save(); ctx.translate(r.left + Math.sin(now / 14) * shake * 3, r.top); ctx.scale(r.width / 200, r.height / 200); ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath(); ctx.roundRect(0, 0, 200, 200, 16); ctx.fillStyle = light; ctx.fill(); ctx.save(); ctx.clip();
    for (const [x, y, a, b, t] of [[26, 34, 44, 26, 0.3], [112, 22, 58, 24, -0.2], [180, 76, 34, 44, 0.1], [54, 104, 60, 34, -0.35], [138, 128, 48, 34, 0.4], [26, 176, 48, 28, 0.1], [104, 186, 50, 22, -0.1], [186, 178, 32, 32, 0]]) { ctx.beginPath(); ctx.ellipse(x, y, a, b, t, 0, 7); ctx.fillStyle = dark; ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.ellipse(x - 3, y - 5, a * 0.86, b * 0.74, t, 3.4, 5.6); ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff30'; ctx.stroke(); }
    state.taps.forEach(({ x, y, heat }, i) => {
      const X = x * 200, Y = y * 200, n = 4 + Math.round(heat * 5), len = 9 + heat * heat * 46;
      if (heat > 0.45) { const g = ctx.createRadialGradient(X, Y, 0, X, Y, len * 1.2); g.addColorStop(0, shine); g.addColorStop(1, `${shine}00`); ctx.globalAlpha = (heat - 0.35) * 1.1; ctx.fillStyle = g; ctx.fillRect(X - 80, Y - 80, 160, 160); ctx.globalAlpha = 1; }
      ctx.strokeStyle = heat > 0.45 ? shine : '#2e231b'; for (const [w, c] of [[4.4, '#2e231b'], [heat > 0.45 ? 1.6 : 2.2, ctx.strokeStyle]]) { ctx.lineWidth = w; ctx.strokeStyle = c; for (let k = 0; k < n; k++) { const a = k * 6.283 / n + i * 1.3, b = a + (k % 2 ? 0.35 : -0.3); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(a) * len * 0.5, Y + Math.sin(a) * len * 0.5); ctx.lineTo(X + Math.cos(b) * len * (0.8 + (k % 3) * 0.15), Y + Math.sin(b) * len * (0.8 + (k % 3) * 0.15)); ctx.stroke(); } }
    });
    if (state.done) {
      const inside = (v) => Math.max(44, Math.min(156, v * 200)), X = inside(state.x), Y = inside(state.y), k = calm ? 1 : Math.min(1, (now - doneAt) / 260), e = 1 - (1 - k) ** 3; ctx.beginPath(); for (let i = 0; i < 11; i++) { const a = i * 0.571, R = (i % 2 ? 50 : 42) * e; ctx.lineTo(X + Math.cos(a) * R, Y + Math.sin(a) * R); } ctx.closePath(); ctx.fillStyle = '#2a1f18'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = shine; ctx.stroke();
      findArt(ctx, kind, X, Y, 34 * e);
    }
    // 아직 두드리지 않았으면 벽을 눌러도 된다고 보인다
    if (!state.taps.length) { const k = calm ? 0.35 : (now / 1400) % 1; for (const [R, a] of [[9, 0.9], [12 + k * 22, 0.8 * (1 - k)]]) { ctx.beginPath(); ctx.arc(100, 96, R, 0, 7); ctx.lineWidth = 3.4; ctx.globalAlpha = a; ctx.strokeStyle = '#fff4d8'; ctx.stroke(); } ctx.globalAlpha = 1; }
    ctx.restore(); ctx.beginPath(); ctx.roundRect(1.5, 1.5, 197, 197, 15); ctx.lineWidth = 4; ctx.strokeStyle = '#33200f'; ctx.stroke();
    // 두드린 수: 네 번 안이면 둘을 얻는다
    if (!state.done && bonus && state.taps.length < TAP.good) for (let i = 0; i < TAP.good; i++) { ctx.beginPath(); ctx.arc(100 + (i - (TAP.good - 1) / 2) * 16, 190, 4.4, 0, 7); ctx.fillStyle = i < state.taps.length ? '#33200f' : '#f4b740'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#33200f'; ctx.stroke(); }
    ctx.restore(); return { own: true, live };
  };
  draw(); return { get state() { return state; } };
}
