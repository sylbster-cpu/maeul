// 잔치에서 북을 치는 자리(2026-12-24, 19단계). 등불이 오른쪽에서 다가와 북에 닿을 때 치면 켜져서 떠오른다. 놓친 등불은 그냥 지나간다.
// 띠 전체가 단추 하나라 어디를 쳐도 된다. 그림은 캔버스가 그린다(canvas-ui.js 의 paint). 맞았는지는 festival.js 의 beatAt 이 정한다. three.js 를 부르지 않는다
import { LAMPS } from './festival.js';

export const APPROACH = 1900; // 등불이 오른쪽 끝에서 북까지 오는 시간(밀리초)
export const DRUM_STYLE = `
  .life-panel[data-panel=drum]{width:min(100vw,560px);max-width:none;margin:auto auto calc(env(safe-area-inset-bottom,0px) + 10px);padding:0 10px;border:0;background:none;box-shadow:none;overflow:visible}
  .life-panel[data-panel=drum]::backdrop{background:#2b1a0c22}
  .life-panel[data-panel=drum]>p{display:none}
  .life-panel[data-panel=drum] h2{position:absolute;left:24px;top:-19px;z-index:1;margin:0;max-width:calc(100% - 156px);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:4px 16px 6px;font-size:16px;line-height:1.4;border-radius:10px;background:#8a5a2e;color:#fff8e4}
  .life-panel[data-panel=drum] .life-close{position:absolute;right:20px;top:-50px;width:auto;min-height:44px;margin:0;padding:4px 16px 8px;font-size:14px;text-align:center}
  .life-panel #fest-drum{display:block;box-sizing:border-box;width:100%;height:172px;margin:0;padding:0;border:2px solid #a8733f;border-radius:18px;background:#fff7e0;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
  body:has(.life-panel[data-panel=drum][open]) :is(.hint,.life-actions){visibility:hidden}
  #fest-line{position:absolute;left:26px;right:26px;bottom:16px;margin:0!important;text-align:center;font-size:15px!important;line-height:1.35;color:#4a2f1b;pointer-events:none;word-break:keep-all}
  @media(max-height:480px) and (orientation:landscape){.life-panel #fest-drum{height:128px}#fest-line{bottom:10px}}
`;

// beats: [{ at, n }]. now(): 잔치가 시작된 뒤 흐른 시간. onHit(): 쳤을 때 부른다. lamps(): 지금까지 켠 광장의 등불
export function createDrum({ beats, now, onHit, lamps = () => 0, calm = false }) {
  const el = document.createElement('button'); el.type = 'button'; el.id = 'fest-drum'; el.setAttribute('aria-label', '북 치기'); el.setAttribute('aria-describedby', 'fest-line');
  const lit = new Map(); let struck = -9999, told = null; // lit: 켠 자리 → 켠 때
  const strike = () => { struck = now(); onHit(struck); };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); el.focus({ preventScroll: true }); strike(); });
  el.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) strike(); });
  // 화면을 읽어 주는 기능이 누른 것(손가락이나 자판을 거치지 않은 click)도 받는다
  el.addEventListener('click', (e) => { if (e.detail === 0) strike(); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  const INK = '#4a2f1b';
  function lamp(ctx, x, y, s, on, alpha = 1) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(s, s); ctx.lineJoin = 'round';
    if (on) { const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 34); g.addColorStop(0, 'rgba(244,183,64,0.6)'); g.addColorStop(1, 'rgba(244,183,64,0)'); ctx.fillStyle = g; ctx.fillRect(-34, -34, 68, 68); }
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 13.5, 0, 0, 7); ctx.fillStyle = on ? '#ffd980' : '#fffdf4'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 1.2; ctx.strokeStyle = on ? '#c98a22' : '#cdb48a'; for (const w of [5, 10]) { ctx.beginPath(); ctx.ellipse(0, 0, w, 13, 0, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#8a5a2e'; ctx.fillRect(-7, -17, 14, 4); ctx.fillRect(-7, 13, 14, 4); ctx.restore();
  }
  el.paint = (ctx, r) => {
    const t = now(), x0 = r.left + 72, y = r.top + r.height * 0.44, span = r.width - 92, near = (at) => (at - t) / APPROACH;
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.left, r.top, r.width, r.height, 18); ctx.fillStyle = '#5a3820'; ctx.fill(); ctx.beginPath(); ctx.roundRect(r.left + 5, r.top + 5, r.width - 10, r.height - 10, 14); ctx.fillStyle = '#fff4d9'; ctx.fill(); ctx.clip();
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.strokeStyle = '#dfc79b'; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(r.right - 14, y); ctx.stroke();
    // 북. 친 때에 조금 눌린다
    const hit = Math.max(0, 1 - (t - struck) / 160), R = 34 - (calm ? 0 : hit * 3);
    ctx.beginPath(); ctx.arc(x0, y + 5, 40, 0, 7); ctx.fillStyle = '#6b3a1f'; ctx.fill(); ctx.beginPath(); ctx.arc(x0, y, 40, 0, 7); ctx.fillStyle = '#a8562f'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(x0, y, R, 0, 7); ctx.fillStyle = hit > 0 ? '#ffe3a6' : '#f7ead0'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    // 다가오는 것은 뒤의 것부터 그린다
    for (let i = beats.length - 1; i >= 0; i--) {
      const k = near(beats[i].at), on = lit.get(i); if (k > 1.05) continue;
      if (on !== undefined) { const up = (t - on) / 700; if (up < 1) lamp(ctx, x0 + (calm ? 0 : up * 14), y - (calm ? 0 : up * 64), 1.12, true, 1 - up * up); continue; }
      if (k < -0.32) continue;
      lamp(ctx, x0 + k * span, y, 1, false, k < 0 ? 1 + k / 0.32 : 1);
    }
    // 켠 수와, 박자를 벗어났을 때의 한마디
    ctx.font = "15px 'Village Round',system-ui,sans-serif"; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.textAlign = 'right'; ctx.fillText(`등불 ${lamps()}/${LAMPS}`, r.right - 20, r.top + 24);
    if (told && t - told.at < 700) { ctx.textAlign = 'left'; ctx.globalAlpha = Math.min(1, (700 - (t - told.at)) / 200); ctx.fillText(told.text, x0 + 48, y - 32); }
    ctx.restore(); return { own: true, live: true };
  };
  return { el, strike, tell(way) { told = way ? { text: way < 0 ? '빨라요' : '늦어요', at: now() } : null; }, light(i) { told = null; lit.set(i, now()); }, get lit() { return new Set(lit.keys()); } };
}
// 켜진 등불을 한 줄로 보이는 그림(마친 뒤의 창, 잔치를 고르는 창)
export function paintLamps(lamps) {
  return (ctx, r) => {
    const n = LAMPS, y0 = r.top + 16; ctx.save(); ctx.beginPath(); ctx.roundRect(r.left, r.top, r.width, r.height, 8); ctx.fillStyle = '#3b2616'; ctx.fill(); ctx.clip();
    const at = (i) => { const t = (i + 0.5) / n; return [r.left + r.width * t, y0 + Math.sin(t * Math.PI) * (r.height - 58)]; };
    ctx.beginPath(); ctx.moveTo(r.left, y0 - 4); for (let i = 0; i < n; i++) ctx.lineTo(...at(i)); ctx.lineTo(r.right, y0 - 4); ctx.lineWidth = 2; ctx.strokeStyle = '#a8733f'; ctx.stroke();
    for (let i = 0; i < n; i++) { const [x, y] = at(i), on = i < lamps, R = Math.min(10, r.width / n / 2 - 1.5); if (on) { const g = ctx.createRadialGradient(x, y + 15, 2, x, y + 15, 24); g.addColorStop(0, 'rgba(255,205,96,0.55)'); g.addColorStop(1, 'rgba(255,205,96,0)'); ctx.fillStyle = g; ctx.fillRect(x - 24, y - 9, 48, 48); }
      ctx.fillStyle = '#8a5a2e'; ctx.fillRect(x - 4, y, 8, 5); ctx.beginPath(); ctx.ellipse(x, y + 15, R, R * 1.05, 0, 0, 7); ctx.fillStyle = on ? '#ffd980' : '#7d6a52'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = on ? '#c98a22' : '#5a4632'; ctx.stroke(); }
    ctx.restore(); return { own: true };
  };
}
