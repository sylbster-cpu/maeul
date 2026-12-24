// 요리 손질 화면(2026-12-23, 13단계). cooking.js 의 규칙을 광장 작업대 창 안에 그리고 손가락을 받는다. three.js 를 불러오지 않는다.
// 조림과 찜: 냄비 위에서 손가락을 둥글게 돌려 젓는다. 구이: 한 면이 익으면 생선을 눌러 뒤집는다.
// 손가락을 돌리기 어려우면 아래 단추만 눌러도 끝난다. 여기서는 아무것도 저장하지 않는다(다 되면 onDone 이 만든다).
import { COOK, startCook, cookProgress, cookLine, cookStage, stirMove, stirTap, grillTick, grillFlip, canFlip } from './cooking.js';

const CSS = `
.cook-stage{position:relative;width:200px;height:200px;margin:4px auto 10px;touch-action:none;user-select:none;-webkit-user-select:none}
.cook-pot{position:absolute;inset:0;border-radius:50%;background:#5b4a3c;border:6px solid #3d3027;box-sizing:border-box;box-shadow:inset 0 0 0 5px #7a6654,0 5px 0 #0002;overflow:hidden;cursor:grab}
.cook-soup{position:absolute;inset:11px;border-radius:50%;background:#e8c9a0}
.cook-bits{position:absolute;inset:11px;border-radius:50%}
.cook-bits i{position:absolute;border-radius:45%;box-shadow:inset 0 -2px 0 #0002}
.cook-ladle{position:absolute;left:50%;top:50%;width:74px;height:10px;margin-top:-5px;border-radius:5px;background:#b98a52;transform-origin:0 50%;box-shadow:0 2px 0 #0003;pointer-events:none}
.cook-ladle::after{content:'';position:absolute;right:-10px;top:-9px;width:28px;height:28px;border-radius:50%;background:#c99a60;box-shadow:inset 0 -3px 0 #0002}
.cook-steam{position:absolute;left:50%;top:44px;width:0;height:0;pointer-events:none}
.cook-steam i{position:absolute;bottom:0;width:14px;height:14px;border-radius:50%;background:#fff;opacity:0}
.cook-stage[data-warm=true] .cook-steam i{animation:cook-steam 1.8s ease-out infinite}
.cook-steam i:nth-child(1){left:-34px}.cook-steam i:nth-child(2){left:-6px;animation-delay:.6s!important}.cook-steam i:nth-child(3){left:22px;animation-delay:1.2s!important}
@keyframes cook-steam{0%{transform:translateY(8px) scale(.6);opacity:0}25%{opacity:.75}100%{transform:translateY(-34px) scale(1.5);opacity:0}}
.cook-grill{position:absolute;inset:18px 0;border-radius:16px;background:#4a4039 repeating-linear-gradient(90deg,#0000 0 15px,#8d8377 15px 19px);border:5px solid #332b26;box-sizing:border-box;box-shadow:0 5px 0 #0002}
.cook-fish{position:absolute;left:50%;top:50%;width:150px;height:74px;margin:-37px 0 0 -82px;padding:0;border:0;min-height:0;border-radius:52% 62% 62% 52%/55%;background:#cfc4b4;box-shadow:inset 0 -5px 0 #0002,0 4px 0 #0003;cursor:pointer;transition:transform .32s cubic-bezier(.3,1.5,.6,1)}
.life-panel .cook-fish{width:150px;min-height:0;margin:-37px 0 0 -82px}
.cook-fish::before{content:'';position:absolute;right:-26px;top:50%;margin-top:-22px;border-style:solid;border-width:22px 0 22px 30px;border-color:#0000 #0000 #0000 var(--fish,#cfc4b4)}
.cook-fish::after{content:'';position:absolute;left:20px;top:22px;width:9px;height:9px;border-radius:50%;background:#2e2620}
.cook-fish i{position:absolute;top:14px;width:7px;height:46px;border-radius:4px;background:#4a2a16;transform:skewX(-18deg);opacity:var(--sear,0)}
.cook-fish i:nth-child(1){left:52px}.cook-fish i:nth-child(2){left:78px}.cook-fish i:nth-child(3){left:104px}
.cook-stage[data-side="1"] .cook-fish{transform:scaleY(-1)}
.cook-stage[data-ready=true] .cook-fish{outline:3px solid #f4b740;outline-offset:4px}
.cook-stage[data-ready=true]:not([data-calm=true]) .cook-fish{animation:cook-nudge .9s ease-in-out infinite}
@keyframes cook-nudge{0%,100%{margin-top:-37px}50%{margin-top:-43px}}
.cook-bar{height:12px;border-radius:6px;background:#5a3820;border:1px solid #5a3820;overflow:hidden;margin:0 0 8px}
.cook-bar i{display:block;height:100%;width:0;background:#f4b740;border-radius:6px 0 0 6px;transition:width .2s ease-out}
.life-panel p.cook-line{min-height:2.8em;margin:0 0 8px;font-weight:600;text-align:center}
.cook-body>.cook-stage{flex:none}@media(min-height:701px){.cook-body>.cook-stage{width:178px;height:178px}}.life-panel .cook-body p.cook-line{min-height:1.4em}.cook-body .market-plank{flex:none;margin-bottom:6px}
@media(max-height:480px) and (orientation:landscape){.cook-body{display:grid;grid-template-columns:230px 1fr;column-gap:16px;align-content:start}.cook-body>.cook-stage{grid-row:1/7;align-self:center}}
.life-panel button.cook-assist{background:#f7d684;color:#4a2f1b}
.life-panel button.cook-assist[data-ready=false]{background:#85562d;color:#fff4d8}
.cook-stage[data-calm=true] .cook-steam i,.cook-stage[data-calm=true] .cook-fish{animation:none;transition:none}
@media (max-height:700px){.cook-stage{transform:scale(.78);margin:-20px auto -14px}.life-panel p.cook-line{min-height:1.4em}}
@media (prefers-reduced-motion:reduce){.cook-steam i,.cook-fish{animation:none!important;transition:none!important}}
`;
let styled = false;
// 손질 화면의 모양을 한 번만 넣는다. 양 빗기(brush-ui.js)도 같은 틀을 쓴다
export function cookStyle() { if (styled) return; const css = document.createElement('style'); css.textContent = CSS; document.head.append(css); styled = true; }
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
// 국물과 생선의 빛깔(처음 → 다 됐을 때)
const SOUP = { mackerel_stew: [[232, 201, 160], [178, 78, 44]], crucian_stew: [[236, 222, 190], [201, 146, 80]] };
const FISH = [[207, 196, 180], [176, 108, 48]];
// 냄비에 뜬 건더기(왼쪽, 위, 너비, 높이, 빛깔)
const BITS = { mackerel_stew: [[20, 30, 30, 24, '#f4efe2'], [58, 56, 34, 26, '#f4efe2'], [28, 66, 26, 20, '#f4efe2'], [50, 18, 44, 20, '#6f8392'], [66, 34, 18, 14, '#7fa35c']],
  crucian_stew: [[18, 48, 32, 24, '#f4efe2'], [60, 26, 28, 22, '#f4efe2'], [30, 22, 26, 20, '#f4efe2'], [34, 58, 50, 22, '#a9a48e'], [64, 54, 16, 12, '#c9543e']] };

// body: 작업대 창의 본문 칸. onDone: 손질을 마쳤을 때(만드는 일은 부른 쪽이 한다). onCancel: 그만두었을 때(재료는 그대로다)
export function openCook({ body, item, calm = false, sound, haptics, onDone, onCancel }) {
  let state = startCook(item);
  if (!state) return null;
  const spec = COOK[item];
  cookStyle();
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const stage = el('div', 'cook-stage'); stage.id = 'cook-stage'; stage.dataset.kind = spec.kind; stage.dataset.item = item; stage.dataset.calm = String(!!calm);
  const bar = el('div', 'cook-bar'), fill = el('i'); bar.append(fill); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-label', '손질한 정도');
  const line = el('p', 'cook-line'); line.id = 'cook-line'; line.setAttribute('aria-live', 'polite');
  const assist = el('button', 'cook-assist market-plank', spec.verb); assist.type = 'button'; assist.id = 'cook-assist';
  const cancel = el('button', 'cook-cancel market-plank', '그만두기 · 재료는 그대로입니다'); cancel.type = 'button'; cancel.id = 'cook-cancel';
  let stopped = false, frame = 0, lastTime = 0, note = '', notch = 0, ended = false, timer = 0;
  let soup, bits, ladle, fish, ladleAngle = -0.6; // 캔버스를 쓸 수 없을 때는 아래의 요소가 그대로 보인다

  if (spec.kind === 'stir') {
    const pot = el('div', 'cook-pot'); soup = el('div', 'cook-soup'); bits = el('div', 'cook-bits'); ladle = el('div', 'cook-ladle');
    for (const [x, y, w, h, color] of BITS[item]) { const b = el('i'); Object.assign(b.style, { left: `${x}%`, top: `${y}%`, width: `${w}px`, height: `${h}px`, background: color }); bits.append(b); }
    const steam = el('div', 'cook-steam'); steam.append(el('i'), el('i'), el('i'));
    pot.append(soup, bits, ladle); stage.append(pot, steam);
    // 냄비 가운데를 0,0 으로, 반지름을 1 로 본 손가락 자리
    const at = (e) => { const r = pot.getBoundingClientRect(), half = r.width / 2 || 1; return { x: (e.clientX - r.left - half) / half, y: (e.clientY - r.top - half) / half }; };
    let prev = null, id = null;
    pot.addEventListener('pointerdown', (e) => { if (ended) return; id = e.pointerId; prev = at(e); try { pot.setPointerCapture(id); } catch { /* 잡지 못해도 움직임은 온다 */ } e.preventDefault(); });
    pot.addEventListener('pointermove', (e) => {
      if (ended || id !== e.pointerId || !prev) return;
      const next = at(e); ladleAngle = Math.atan2(next.y, next.x);
      apply(stirMove(state, prev, next)); prev = next; e.preventDefault();
    });
    const lift = (e) => { if (id === e.pointerId) { id = null; prev = null; } };
    pot.addEventListener('pointerup', lift); pot.addEventListener('pointercancel', lift);
    // 손가락을 냄비에 올린 채 창이 밀리지 않게 한다(창은 세로로 밀린다)
    pot.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    assist.addEventListener('click', () => { if (ended) return; ladleAngle += Math.PI; apply(stirTap(state)); });
  } else {
    const grill = el('div', 'cook-grill'); fish = el('button', 'cook-fish'); fish.type = 'button'; fish.id = 'cook-fish'; fish.setAttribute('aria-label', '감성돔 뒤집기');
    fish.append(el('i'), el('i'), el('i'));
    stage.append(grill, fish);
    const flip = () => {
      if (ended) return;
      const r = grillFlip(state);
      if (!r.ok) { note = r.reason; draw(); return; }
      note = ''; sound?.('pick', { pitch: 0.8 }); haptics?.pulse(14);
      apply(r.state);
    };
    fish.addEventListener('click', flip); assist.addEventListener('click', flip);
    const tick = (time) => {
      if (stopped || ended) return;
      const dt = lastTime ? Math.min(0.1, (time - lastTime) / 1000) : 0; lastTime = time;
      const ready = canFlip(state);
      apply(grillTick(state, dt));
      if (!ready && canFlip(state)) { sound?.('pick', { pitch: 1.3 }); haptics?.pulse(10); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  cancel.addEventListener('click', () => { if (ended) return; stop(); onCancel?.(); });
  body.append(stage, bar, line, assist, cancel);

  function draw() {
    const p = cookProgress(state);
    stage.dataset.progress = p.toFixed(3); stage.dataset.done = String(state.done); stage.dataset.stage = String(cookStage(state));
    fill.style.width = `${Math.round(p * 100)}%`; bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    const text = note || cookLine(state);
    if (line.textContent !== text) line.textContent = text;
    if (state.kind === 'stir') {
      soup.style.background = mix(...SOUP[item], p);
      bits.style.transform = `rotate(${(state.turned * 140).toFixed(1)}deg)`;
      ladle.style.transform = `rotate(${ladleAngle.toFixed(3)}rad)`;
      stage.dataset.warm = String(p >= 1 / 3);
    } else {
      const ready = canFlip(state);
      stage.dataset.side = String(state.side); stage.dataset.ready = String(ready); assist.dataset.ready = String(ready);
      stage.dataset.heat = state.heat.toFixed(3);
      // 보이는 면의 빛깔. 뒤집으면 덜 익은 면이 올라온다
      const color = mix(...FISH, state.done ? 1 : state.heat);
      fish.style.background = color; fish.style.setProperty('--fish', color); fish.style.setProperty('--sear', (state.done ? 1 : state.heat).toFixed(2));
    }
  }
  // 새 상태를 받아 그리고, 젓는 손맛(여섯 번에 나눠 울린다)과 끝을 알린다
  function apply(next) {
    if (next === state || ended) return;
    const before = cookStage(state);
    state = next;
    if (cookStage(state) !== before) note = '';
    if (state.kind === 'stir') {
      const step = Math.floor(state.turned * 2 + 1e-9);
      if (step > notch) { notch = step; sound?.('pick', { pitch: 0.9 + step * 0.06, gain: 0.7 }); haptics?.pulse(6); }
    }
    draw();
    if (state.done) finish();
  }
  function finish() {
    ended = true; cancelAnimationFrame(frame);
    assist.disabled = true; cancel.disabled = true;
    sound?.('find'); haptics?.pulse([12, 40, 18], { ticks: 2 });
    // 다 됐다는 글을 잠깐 보인 뒤에 만든다
    timer = setTimeout(() => { if (!stopped) onDone?.(); }, calm ? 200 : 550);
  }
  function stop() { stopped = true; cancelAnimationFrame(frame); clearTimeout(timer); }
  // 캔버스 화면(canvas-ui.js)이 부른다. 냄비, 국자, 김, 석쇠, 생선을 CSS 와 같은 자리에 그린다. 200×200 을 기준으로 그린다
  const born = performance.now(); let turnedAt = -9999, seenSide = 0;
  stage.paint = (ctx, r, { now }) => {
    const still = calm || matchMedia('(prefers-reduced-motion: reduce)').matches, p = cookProgress(state), t = (now - born) / 1000; let live = false;
    ctx.save(); ctx.translate(r.left, r.top); ctx.scale(r.width / 200, r.height / 200); ctx.lineJoin = 'round';
    const disc = (x, y, R, fill) => { ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = fill; ctx.fill(); }, slab = (x, y, w, h, rad, fill) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, rad); ctx.fillStyle = fill; ctx.fill(); };
    if (state.kind === 'stir') {
      slab(-14, 84, 26, 32, 10, '#3d3027'); slab(188, 84, 26, 32, 10, '#3d3027'); disc(100, 105, 100, '#00000026'); disc(100, 100, 100, '#3d3027'); disc(100, 100, 93, '#7a6654'); disc(100, 100, 85, mix(...SOUP[item], p));
      ctx.save(); ctx.beginPath(); ctx.arc(100, 100, 85, 0, 7); ctx.clip(); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff2e'; for (const R of [34, 58]) { ctx.beginPath(); ctx.arc(100, 100, R, ladleAngle + 0.4, ladleAngle + 2.4); ctx.stroke(); }
      ctx.translate(100, 100); ctx.rotate((state.turned * 140 * Math.PI) / 180); for (const [x, y, w, h, color] of BITS[item]) { const bx = -85 + x * 1.7, by = -85 + y * 1.7; slab(bx, by + 2, w, h, Math.min(w, h) * 0.45, '#0000002b'); slab(bx, by, w, h, Math.min(w, h) * 0.45, color); } ctx.restore();
      ctx.save(); ctx.translate(100, 100); ctx.rotate(ladleAngle); slab(-2, -3, 78, 10, 5, '#00000033'); slab(-2, -5, 78, 10, 5, '#b98a52'); disc(70, 0, 15, '#a87a44'); disc(70, 0, 11, '#c99a60'); ctx.restore();
      if (p >= 1 / 3 && !still && !state.done) { live = true; for (let i = 0; i < 3; i++) { const k = ((t + i * 0.6) % 1.8) / 1.8; ctx.globalAlpha = Math.sin(Math.PI * k) * 0.6; disc(72 + i * 28, 52 - k * 44, 7 + k * 6, '#fff'); } ctx.globalAlpha = 1; }
    } else {
      slab(0, 23, 200, 164, 16, '#00000026'); slab(0, 18, 200, 164, 16, '#332b26'); slab(5, 23, 190, 154, 11, '#4a4039'); for (let x = 20; x < 190; x += 19) slab(x, 25, 4, 150, 2, '#8d8377');
      const heat = state.done ? 1 : state.heat, color = mix(...FISH, heat), ready = canFlip(state); if (state.side !== seenSide) { seenSide = state.side; turnedAt = now; }
      const k = still ? 1 : Math.min(1, (now - turnedAt) / 320), flip = (state.side ? -1 : 1) * (k < 1 ? -Math.cos(Math.PI * k) : 1); if (k < 1) live = true;
      const lift = ready && !still ? Math.abs(Math.sin(t * 3.5)) * 6 : 0; if (ready && !still) live = true;
      ctx.save(); ctx.translate(93, 100 - lift); ctx.scale(1, Math.abs(flip) < 0.08 ? 0.08 : flip);
      const body2 = (grow, fill) => { ctx.beginPath(); ctx.ellipse(0, 0, 75 + grow, 37 + grow, 0, 0, 7); ctx.moveTo(62, 0); ctx.lineTo(104 + grow, -24 - grow); ctx.lineTo(104 + grow, 24 + grow); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
      if (ready) body2(6, '#e9ac23'); body2(2, '#4a2a1677'); body2(0, color); ctx.globalAlpha = heat; for (const x of [-24, 2, 28]) { ctx.beginPath(); ctx.moveTo(x + 9, -22); ctx.lineTo(x - 7, 22); ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = '#4a2a16'; ctx.stroke(); } ctx.globalAlpha = 1; disc(-52, -10, 5, '#2e2620'); disc(-53.5, -11.5, 1.6, '#fff');
      ctx.restore();
    }
    ctx.restore(); return { own: true, live };
  };
  draw();
  return { stop, get state() { return state; }, get ended() { return ended; } };
}
