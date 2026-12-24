// 따라 치기의 화면(2026-12-24). 음이 위에서 내려와 건반 위의 줄에 닿을 때 누른다. 박자는 화면의 음으로만 가리므로 소리가 늦게 나는 이어폰에서도 어긋나지 않는다.
// 그림은 캔버스가 그린다(canvas-ui.js 의 paint). 규칙과 기록은 follow.js 에 있다. three.js 를 부르지 않는다
import { NOTES, validNotes } from './music-state.js';
import { VILLAGE_TUNES } from './festival.js';
import { MODES, LEAD, createRun, createFollowBook, bestOf, songKey, resultText } from './follow.js';

const APPROACH = 1800; // 음이 맨 위에서 줄까지 내려오는 시간(밀리초)
const INK = '#4a2f1b', $ = (id) => document.getElementById(id);

// keys: 건반 단추들. sound(음), show(음): 울리고 건반을 밝힌다. songs(): 보관함의 곡. before(): 하던 재생을 멈추고 시작해도 되면 참. listen(곡), onChange(): 화면의 단추를 맞춘다
export function createFollow({ storage, audio, keys, sound, show, songs, before, listen, message, onChange }) {
  const book = createFollowBook(storage), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const lanes = $('lanes'), layer = $('follow-layer'), result = $('result-layer');
  let mode = 'easy', run = null, song = null, start = 0, frame = 0, seen = 0, queue = [], glow = new Map(), press = [], cols = [], begun = 0; const waiting = new Map(); // waiting: 소리가 잠겨 있어 손을 뗄 때 울릴 음
  const clock = (event) => { const now = performance.now(), at = event?.timeStamp; return (at > 0 && at <= now && now - at < 300 ? at : now) - start; };
  const focus = (el) => { try { el?.focus({ preventScroll: true }); } catch { el?.focus(); } };

  function measure() { const box = lanes.getBoundingClientRect(); cols = keys.map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, w: r.width }; }); return box; }
  // 화면이 멎었던 동안은 곡도 멎는다. 멎은 뒤에 누름이 먼저 올 수도 있어 누를 때도 본다
  function thaw() { const now = performance.now(); if (now - seen > 300) start += now - seen - 16; seen = now; return now; }
  // 울린 음을 돌려준다. audible 이 거짓이면 소리는 부른 쪽이 손을 뗄 때 낸다
  function play(n, event, audible = true) {
    thaw(); const at = clock(event), i = run.press(n, at);
    press[n] = at;
    if (i < 0) { show(n); if (audible) sound(n); return n; }
    const b = run.chart[i]; glow.set(i, at); show(b.n); if (audible) sound(b.n);
    for (const [late, m] of b.tail) queue.push([at + late, m]);
    $('stage-tag').textContent = `${run.lit.size} / ${run.chart.length}`; return b.n;
  }
  function tick() {
    if (!run) return;
    const t = thaw() - start; queue = queue.filter(([at, m]) => { if (at > t) return true; show(m); sound(m); return false; });
    if (t >= run.end) { finish(); return; }
    frame = requestAnimationFrame(tick);
  }
  function leave() { cancelAnimationFrame(frame); run = null; queue = []; waiting.clear(); $('app').classList.remove('following'); lanes.hidden = $('follow-stop').hidden = true; onChange(); }
  function stop(text = '따라 치기를 그만두었습니다') { begun++; if (!run) return; leave(); message(text); focus($('follow')); }
  const cancel = () => { begun++; }; // 소리를 여는 동안 다른 일을 고르면 시작하지 않는다
  async function begin(next) {
    if (!validNotes(next?.notes) || !before()) return false;
    const ticket = ++begun; await Promise.race([audio.unlock(), new Promise((r) => { setTimeout(r, 500); })]); if (ticket !== begun || document.hidden) return false; // 소리가 열리지 않아도 칠 수는 있다
    song = next; layer.hidden = result.hidden = true; run = createRun(song.notes, mode); glow = new Map(); press = []; queue = [];
    $('app').classList.add('following'); lanes.hidden = $('follow-stop').hidden = false; onChange(); measure();
    $('stage-tag').textContent = `0 / ${run.chart.length}`; message(mode === 'easy' ? '음이 줄에 닿을 때 아무 데나 누르세요' : '음이 줄에 닿을 때 그 건반을 누르세요');
    seen = start = performance.now(); frame = requestAnimationFrame(tick); focus(lanes); return true;
  }
  function finish() {
    const hit = run.lit.size, of = run.chart.length, key = songKey(song.notes), had = bestOf(book.state, key, mode), what = mode; leave();
    $('result-title').textContent = `「${song.title}」`; $('result-text').textContent = resultText(hit, of); message(resultText(hit, of));
    $('result-best').textContent = had ? (hit > had[0] ? '지금까지 가장 잘 쳤습니다' : `가장 잘 친 것은 ${had[0]}음`) : ''; result.hidden = false; focus($('follow-again'));
    if (hit) book.record({ type: 'play', song: key, mode: what, hit, of }).then((r) => { if (!r.ok) $('result-best').textContent = r.reason; });
  }
  function open() {
    cancel();     layer.hidden = false; result.hidden = true;
    for (const id of Object.keys(MODES)) $(`mode-${id}`).setAttribute('aria-pressed', String(id === mode));
    $('follow-help').textContent = mode === 'easy' ? '박자에 맞춰 아무 데나 누릅니다.' : '내려오는 자리의 건반을 누릅니다.';
    const rows = [...Object.values(VILLAGE_TUNES), ...songs()].map((s) => {
      const row = document.createElement('div'); row.className = 'tune';
      const name = document.createElement('div'), title = document.createElement('strong'), sub = document.createElement('span'), best = bestOf(book.state, songKey(s.notes), mode);
      name.className = 'tune-name'; title.textContent = s.title; sub.textContent = best ? `${best[1]}음 가운데 ${best[0]}음` : '아직 치지 않은 곡'; name.append(title, sub);
      const ear = document.createElement('button'), go = document.createElement('button'); ear.type = go.type = 'button'; ear.textContent = '듣기'; go.textContent = '치기'; go.className = 'primary'; ear.setAttribute('aria-label', `${s.title} 듣기`); go.setAttribute('aria-label', `${s.title} 치기`);
      ear.addEventListener('click', () => { layer.hidden = true; listen(s); focus($('play')); }); go.addEventListener('click', () => begin(s)); row.append(name, ear, go); return row;
    });
    $('tunes').replaceChildren(...rows);
  }
  const close = () => { cancel(); layer.hidden = true; focus(keys[0]); };

  function touch(event) {
    if (!run || event.button) return; event.preventDefault();
    let n = 0; cols.forEach((c, i) => { if (Math.abs(event.clientX - c.x) < Math.abs(event.clientX - cols[n].x)) n = i; });
    const locked = audio.state !== 'running' && event.pointerType !== 'mouse', heard = play(n, event, !locked); if (locked) waiting.set(event.pointerId, heard);
  }
  lanes.dataset.still = 'true'; lanes.addEventListener('pointerdown', touch);
  $('controls').addEventListener('pointerdown', (event) => { if (run?.mode === 'easy' && !event.target.closest('button')) touch(event); }); // 쉬움에서는 건반 사이와 아래의 글도 받는다
  addEventListener('pointerup', (event) => { const n = waiting.get(event.pointerId); if (waiting.delete(event.pointerId)) sound(n); }); addEventListener('pointercancel', (event) => waiting.delete(event.pointerId));
  lanes.addEventListener('keydown', (event) => { if (!run || (event.key !== ' ' && event.key !== 'Enter')) return; event.preventDefault(); if (!event.repeat) play(0, event); });
  lanes.addEventListener('click', (event) => { if (run && event.detail === 0 && event.pointerType !== 'touch' && event.pointerType !== 'pen') play(0, event); }); // 화면을 읽어 주는 기능이 누른 것
  lanes.addEventListener('contextmenu', (event) => event.preventDefault());
  $('follow').addEventListener('click', () => { if (before()) { open(); focus($('close-follow')); } });
  $('close-follow').addEventListener('click', close);
  for (const id of Object.keys(MODES)) $(`mode-${id}`).addEventListener('click', () => { mode = id; open(); });
  $('follow-stop').addEventListener('click', () => stop());
  $('follow-again').addEventListener('click', () => begin(song));
  $('follow-other').addEventListener('click', () => { open(); focus($('close-follow')); });
  $('close-result').addEventListener('click', () => { cancel(); result.hidden = true; focus(keys[0]); });
  addEventListener('resize', () => { if (run) measure(); });

  lanes.paint = (ctx, r) => {
    if (!run) return { own: true };
    if (cols[0].at !== r.width + r.height) { measure(); cols[0].at = r.width + r.height; }
    const t = performance.now() - start, line = r.bottom - 26, top = r.top - 20, speed = (line - top) / APPROACH, easy = run.mode === 'easy', still = calm.matches;
    ctx.save(); ctx.beginPath(); ctx.rect(r.left, r.top, r.width, r.height); ctx.clip(); ctx.fillStyle = 'rgba(255,250,236,0.62)'; ctx.fillRect(r.left, r.top, r.width, r.height);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(168,115,63,0.28)'; ctx.beginPath(); for (let i = 1; i < cols.length; i++) { const x = (cols[i - 1].x + cols[i].x) / 2; ctx.moveTo(x, r.top); ctx.lineTo(x, r.bottom); } ctx.stroke();
    // 누른 줄이 잠깐 밝아진다
    cols.forEach((c, i) => { const k = 1 - Math.max(0, t - (press[i] ?? -9999)) / 220; if (k <= 0) return; ctx.fillStyle = `rgba(244,183,64,${0.4 * Math.min(1, k)})`; ctx.fillRect(c.x - c.w / 2, r.top, c.w, r.height); });
    // 닿는 줄. 누를 때가 되면 진해진다
    const near = run.chart.reduce((m, b, i) => (run.lit.has(i) ? m : Math.min(m, Math.abs(b.at - t))), 9999); ctx.fillStyle = '#8a5a2e'; ctx.fillRect(r.left, line - 3, r.width, 6); ctx.fillStyle = near < 120 ? '#f4b740' : '#ffe3a6'; ctx.fillRect(r.left, line - 1.5, r.width, 3);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (let i = run.chart.length - 1; i >= 0; i--) {
      const b = run.chart[i], c = cols[b.n], w = c.w - 4, on = glow.get(i);
      if (on !== undefined) { const k = Math.max(0, t - on) / 320; if (k < 1) { ctx.globalAlpha = 1 - k; ctx.lineWidth = 4; ctx.strokeStyle = '#f4b740'; const g = still ? 0 : k * 14; ctx.beginPath(); ctx.roundRect(c.x - w / 2 - g, line - 13 - g, w + g * 2, 26 + g * 2, 13 + g); ctx.stroke(); ctx.globalAlpha = 1; } continue; }
      const y = line - (b.at - t) * speed; if (y < r.top - 20 || y > r.bottom + 20) continue;
      ctx.globalAlpha = y > line + 8 ? 0.4 : 1; ctx.beginPath(); ctx.roundRect(c.x - w / 2, y - 11, w, 26, 12); ctx.fillStyle = '#a8733f'; ctx.fill(); ctx.beginPath(); ctx.roundRect(c.x - w / 2, y - 13, w, 25, 12); ctx.fillStyle = '#ffd980'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
      if (!easy) { const label = NOTES[b.n].label.split(' ').at(-1); ctx.fillStyle = INK; ctx.font = "15px 'Village Round',system-ui,sans-serif"; ctx.fillText(label, c.x, y); }
      ctx.globalAlpha = 1;
    }
    // 첫 음을 기다리는 동안 셋을 센다
    const left = LEAD - t; if (left > 300) { const n = Math.ceil((left - 300) / 700); ctx.font = "54px 'Village Round',system-ui,sans-serif"; ctx.lineWidth = 8; ctx.strokeStyle = '#fffaec'; const y = r.top + r.height * 0.42, x = r.left + r.width / 2; ctx.strokeText(String(n), x, y); ctx.fillStyle = INK; ctx.fillText(String(n), x, y); }
    ctx.restore(); return { own: true, live: true };
  };
  return { open, begin, stop, cancel, get active() { return !!run; }, press: (n, event, audible) => (run ? play(n, event, audible) : null), // 울린 음. 따라 치는 중이 아니면 null
   
    get debug() { return run && { t: performance.now() - start, chart: run.chart, lit: [...run.lit], shift: run.shift, end: run.end }; }, get state() { return book.state; } };
}
