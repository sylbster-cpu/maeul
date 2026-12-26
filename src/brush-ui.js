// 양을 손으로 빗는 화면(2026-12-24, 16단계 농원). 규칙은 care.js(startBrush, brushMove, brushTap)에 있다. 창의 틀은 요리 손질(cook-ui.js)과 같다.
// 엉킨 털 위를 문지르면 지나간 자리가 곱게 말린다. 문지르기 어려우면 아래 단추만 눌러도 끝난다. three.js 를 부르지 않는다
import { startBrush, brushMove, brushTap, brushProgress } from './care.js';
import { cookStyle } from './cook-ui.js';

// 털 뭉치의 자리(몸 가운데가 0,0, 반지름이 1)
const TUFTS = Object.freeze([[0, -0.1], [-0.42, -0.28], [0.4, -0.3], [-0.05, -0.62], [-0.72, 0.05], [0.72, 0.02], [-0.42, 0.3], [0.38, 0.32], [0, 0.55], [-0.62, -0.62], [0.62, -0.62], [-0.72, 0.5], [0.72, 0.48]]);
// body: 창의 본문 칸. name: 양의 이름. short: 깎은 지 얼마 안 되어 털이 짧다. tone: 털과 얼굴 빛깔. onDone: 다 빗은 때(적는 일은 부른 쪽이 한다)
export function openBrush({ body, name, tone, short = false, calm = false, sound, haptics, onDone }) {
  cookStyle();
  let state = startBrush(), prev = null, id = null, at = null, notch = 0;
  const neat = TUFTS.map(() => 0), fluff = []; // neat: 곱게 말린 정도(0~1)
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; return e; };
  const how = el('p', 'market-board', '손가락으로 양의 등을 문질러 주세요. 단추를 눌러도 됩니다.');
  const stage = el('div', 'cook-stage'); stage.id = 'brush-stage'; stage.style.background = tone.wool; stage.style.borderRadius = '50%';
  const bar = el('div', 'cook-bar'), fill = document.createElement('i'); bar.append(fill); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-label', '빗은 정도');
  const line = el('p', 'cook-line'); line.id = 'brush-line'; line.setAttribute('aria-live', 'polite');
  const assist = el('button', 'cook-assist market-plank', '빗기'); assist.type = 'button'; assist.id = 'brush-assist';
  body.className = 'market-body cook-body'; body.append(how, stage, bar, line, assist); // 그만둘 때는 창의 나가기를 누른다
  const spot = (e) => { const r = stage.getBoundingClientRect(), half = r.width / 2 || 1; return { x: (e.clientX - r.left - half) / half, y: (e.clientY - r.top - half) / half }; };
  const draw = () => {
    const p = brushProgress(state), text = state.done ? `${name}의 털이 보송보송합니다.` : p >= 0.6 ? `${name}, 눈을 감고 좋아합니다.` : p >= 0.25 ? '엉킨 털이 풀립니다.' : short ? `${name}의 짧은 털이 헝클어져 있습니다.` : `${name}의 털이 엉켜 있습니다.`;
    stage.dataset.progress = p.toFixed(3); fill.style.width = `${Math.round(p * 100)}%`; bar.setAttribute('aria-valuenow', String(Math.round(p * 100))); if (line.textContent !== text) line.textContent = text;
  };
  function apply(next) {
    if (next === state || state.done) return;
    state = next; const p = brushProgress(state), step = Math.floor(p * 6 + 1e-6);
    if (step > notch) { notch = step; sound?.('pick', { pitch: 0.85 + step * 0.05, gain: 0.6 }); haptics?.pulse(6); }
    if (state.done) { neat.fill(1); assist.disabled = true; sound?.('find'); haptics?.pulse([12, 40, 18], { ticks: 2 }); draw(); onDone?.(); return; }
    draw();
  }
  stage.addEventListener('pointerdown', (e) => { if (state.done) return; id = e.pointerId; prev = at = spot(e); try { stage.setPointerCapture(id); } catch { /* 잡지 못해도 움직임은 온다 */ } e.preventDefault(); });
  stage.addEventListener('pointermove', (e) => {
    if (id !== e.pointerId || !prev || state.done) return;
    const next = spot(e); at = next;
    TUFTS.forEach(([x, y], i) => { if (neat[i] < 1 && Math.hypot(x - next.x, y - next.y) < 0.34) { neat[i] = Math.min(1, neat[i] + 0.25); if (!calm && fluff.length < 14) fluff.push({ x: next.x, y: next.y, dx: (Math.random() - 0.5) * 0.5, t: performance.now() }); } });
    apply(brushMove(state, prev, next)); prev = next; e.preventDefault();
  });
  const lift = (e) => { if (id === e.pointerId) { id = prev = at = null; } };
  stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
  stage.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  assist.addEventListener('click', () => { const i = neat.findIndex((n) => n < 1); if (i >= 0) neat[i] = 1; const j = neat.findIndex((n) => n < 1); if (j >= 0) neat[j] = 1; apply(brushTap(state)); });
  // 캔버스 화면(canvas-ui.js)이 부른다. 등을 보인 양과 털 뭉치, 솔을 그린다. 200×200 이 기준이다
  stage.paint = (ctx, r, { now }) => {
    let live = false; const ink = '#5a4632';
    ctx.save(); ctx.translate(r.left + r.width / 2, r.top + r.height / 2); ctx.scale(r.width / 200, r.height / 200); ctx.lineJoin = ctx.lineCap = 'round';
    const oval = (x, y, a, b, turn, color, line = 2) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, 7); ctx.fillStyle = color; ctx.fill(); if (line) { ctx.lineWidth = line; ctx.strokeStyle = ink; ctx.stroke(); } };
    ctx.fillStyle = '#00000022'; ctx.beginPath(); ctx.ellipse(0, 96, 78, 9, 0, 0, 7); ctx.fill();
    for (const x of [-46, 46]) { ctx.beginPath(); ctx.roundRect(x - 9, 66, 18, 32, 6); ctx.fillStyle = tone.face; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke(); }
    // 몸: 둥근 뭉치들을 이어 붙인 테두리. 털이 짧으면 몸이 홀쭉하고 털 뭉치도 작다
    const thin = short ? 0.8 : 1, knot = short ? 0.5 : 1; ctx.save(); ctx.translate(0, 8); ctx.scale(thin, thin); ctx.translate(0, -8);
    ctx.beginPath(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.moveTo(Math.cos(a) * 66 + 25, Math.sin(a) * 58 + 8); ctx.arc(Math.cos(a) * 66, Math.sin(a) * 58 + 8, 25, 0, 7); } ctx.lineWidth = 4; ctx.strokeStyle = ink; ctx.stroke(); ctx.fillStyle = tone.wool; ctx.fill(); oval(0, 8, 74, 66, 0, tone.wool, 0);
    TUFTS.forEach(([x, y], i) => {
      const k = neat[i], cx = x * 82, cy = y * 72 + 12; ctx.lineWidth = 2.4; ctx.strokeStyle = tone.curl;
      if (k >= 1) { ctx.beginPath(); for (let t = 0; t <= 14; t++) { const a = t * 0.62, R = (2 + t * 0.85) * knot; ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); } ctx.stroke(); }
      else { ctx.beginPath(); for (let j = 0; j < 11; j++) { const a = i * 1.7 + j * 2.3, R = (j % 2 ? 15 : 8) * (1 - k * 0.35) * knot; ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.85); } ctx.stroke(); } // 엉킨 털: 얽힌 실뭉치
    });
    ctx.restore();
    // 뒤를 돌아보는 얼굴
    const p = brushProgress(state); oval(-24, -74, 14, 7, -0.5, tone.face); oval(24, -74, 14, 7, 0.5, tone.face); oval(0, -72, 21, 24, 0, tone.face); oval(0, -92, 17, 9, 0, tone.wool);
    ctx.strokeStyle = ctx.fillStyle = tone.eye; ctx.lineWidth = 2.6; for (const x of [-8, 8]) { ctx.beginPath(); if (p >= 0.6) { ctx.arc(x, -72, 4, Math.PI, 0); ctx.stroke(); } else { ctx.arc(x, -73, 3.2, 0, 7); ctx.fill(); } }
    ctx.beginPath(); ctx.arc(0, -61, 4, 0.2, Math.PI - 0.2); ctx.lineWidth = 2; ctx.stroke();
    for (let i = fluff.length - 1; i >= 0; i--) { const f = fluff[i], k = (now - f.t) / 900; if (k >= 1) { fluff.splice(i, 1); continue; } live = true; ctx.globalAlpha = 1 - k; oval(f.x * 100 + f.dx * k * 90, f.y * 100 - k * 34, 6, 5, 0, '#fffdf4', 1); ctx.globalAlpha = 1; }
    if (at && !state.done) { ctx.save(); ctx.translate(at.x * 100, at.y * 100 - 8); ctx.rotate(-0.35); ctx.beginPath(); ctx.roundRect(-24, -13, 48, 17, 7); ctx.fillStyle = '#b98a52'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#f0dcae'; for (let x = -19; x < 21; x += 6) { ctx.beginPath(); ctx.moveTo(x, 5); ctx.lineTo(x, 14); ctx.stroke(); } ctx.restore(); live = true; }
    ctx.restore(); return { own: true, live };
  };
  draw();
  return { get state() { return state; } };
}
