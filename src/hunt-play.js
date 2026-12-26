// 깊은 숲의 진행(2026-12-26, 사냥). 규칙은 prey.js(다가가기, 활, 지켜보기)와 hunt.js(기록), 장면은 hunt-view.js 에 있다.
// 가까운 곳을 누르면 살금살금, 먼 곳을 누르면 뛴다. 누르고 있으면 손가락을 따라가고 떼면 멈춘다. 활 단추는 누르고 있는 동안 당기고 떼면 쏜다.
// 요령은 말해 주지 않는다(2026-12-26 사용자 결정 "너무 다 가르쳐주면 재미 없어요"). 화면의 글은 일어난 일만 적는다
import { createHuntView } from './hunt-view.js';
import { DAILY, GATE, NEAR_TAP, POSES, PREY, PREY_ORDER, WATCH, aimable, halt, letGo, look, lookAway, loose, nearestPrey, pull, putBack, startHunt, stepHunt, visible, walkTo } from './prey.js';
import { FINDS, FIND_ORDER, caughtCount, createHuntBook, huntLeft, isFull, lootOf, metPrey, seenPoses, takenOn } from './hunt.js';
import { huntArt } from './hunt-art.js';
import { josa } from './neighbor-talk.js';
import { STALL_STYLE } from './stall-style.js';
import { createLead } from './lead.js';

const FRAME = `
  .life-panel{position:fixed;margin:auto;color:#4a2f1b;font:inherit;overflow:auto}
  .life-panel::backdrop{background:transparent}
  .hunt-book{display:grid;gap:14px;flex:1 1 0;min-height:0;overflow-y:auto;align-content:start;margin:10px 0 6px}
  .hunt-book div{display:grid;grid-template-columns:72px 1fr;column-gap:12px;align-items:center;min-height:84px;color:#fff4d8;word-break:keep-all}
  .hunt-book i{display:block;width:72px;height:72px;grid-row:span 3}
  .hunt-book strong{font-size:17px;color:#fff8e4}.hunt-book small{font-size:14px;line-height:19px;color:#ffe6b0}
  .hunt-bag{display:flex;justify-content:center;gap:14px;margin:4px 0 4px}
  .hunt-bag span{display:flex;align-items:center;gap:5px;font-size:15px;color:#fff4d8}
  .hunt-bag i{display:block;width:32px;height:32px}
  @media(max-height:480px) and (orientation:landscape){.hunt-book{grid-template-columns:1fr 1fr}}
`;
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const DUST = [0xd8cfae, 0xe9e2c6], FALLEN = [0xe08a3c, 0xc9592c, 0xe9b84f];

export function mountHunt({ canvas, assets, storage, today, season = 'summer', calm = false, sound = () => {}, haptics = null, onHome = () => {} }) {
  const $ = (id) => document.getElementById(id), book = createHuntBook(storage), state = () => book.state;
  const sheet = el('style'); sheet.textContent = STALL_STYLE + FRAME; document.head.append(sheet);
  const dialog = el('dialog', null, 'life-panel'); dialog.id = 'hunt-panel'; dialog.setAttribute('aria-labelledby', 'hunt-heading'); document.body.append(dialog);
  const view = createHuntView({ canvas, assets, calm, season });
  let hunt = null, day = today(), chosen = null, hidden = false, leaving = false, homeward = false, queue = Promise.resolve();
  let quiet = 0; // 이때까지는 달아났다는 글이 방금 일어난 일(맞음, 빗나감)의 글을 덮지 않는다
  const say = (text, hold = 0) => { $('message').textContent = text; quiet = hunt && hold ? hunt.time + hold : 0; }, name = (no) => { const p = preyOf(no); return p ? PREY[p.id].label : '짐승'; }, preyOf = (no) => hunt.prey.find((p) => p.no === no), idle = () => hunt && !leaving && !dialog.open;

  // ---- 하루 ----
  function open(text = null) {
    day = today(); book.reload(); const gone = takenOn(state(), day); hunt = startHunt({ day, gone, left: DAILY - gone.length }); chosen = null; view.setHunt(hunt); quota(); bar();
    say(text || book.problem || (isFull(state(), day) ? '오늘은 그만 잡습니다. 지켜볼 수는 있습니다.' : '발자국이 숲 안으로 이어집니다.'));
  }
  function quota() { const n = Math.max(0, DAILY - hunt.left); $('quota').dataset.n = n; $('quota').textContent = `${n}/${DAILY}`; $('quota').setAttribute('aria-label', `오늘 잡은 수 ${n}/${DAILY}`); $('sub').textContent = n >= DAILY ? '오늘은 그만 잡습니다' : '산토끼와 사슴이 삽니다'; }
  // 오늘 잡은 수만큼 화살 자리가 찬다
  $('quota').paint = (ctx, r) => { const n = Number($('quota').dataset.n); for (let i = 0; i < DAILY; i++) { ctx.save(); if (i >= n) ctx.globalAlpha = 0.32; huntArt(ctx, 'game', r.left + 13 + i * 25, r.top + r.height / 2, 12); ctx.restore(); } return { own: true }; };

  // ---- 고르기 ----
  // 누른 짐승이 보이면 그것, 아니면 가까운 것. 화면 밖의 짐승은 고르지 않는다
  // fits: 활이면 겨눌 수 있는 것. 고른 것을 겨눌 수 없으면 겨눌 수 있는 가까운 것으로 넘어간다
  const target = (ok = () => true) => { const held = (hunt.bow || hunt.watch)?.no, fits = (q) => (q.no === held || view.sees(q)) && ok(q), p = chosen === null ? null : preyOf(chosen), mine = p && visible(hunt, p) ? p : null; return mine && fits(mine) ? mine : nearestPrey(hunt, fits) || (mine && view.sees(mine) ? mine : nearestPrey(hunt, view.sees)); };
  function choose(no) { chosen = no; view.choose(no); }

  // ---- 단추 ----
  let sign = ''; const press = { bow: null, at: -1e9 }; // bow: 활을 누르고 있는 손가락, at: 손가락으로 마지막에 누르거나 뗀 때
  function bar() {
    const holder = $('actions'), key = 'ready'; if (sign !== key) {
      sign = key; const make = (go, label) => { const b = el('button', label); b.type = 'button'; b.dataset.go = go; return b; }, stop = make('stop', '멈추기'), watch = make('look', '지켜보기'), bow = make('bow', '활');
      stop.addEventListener('pointerdown', (e) => { if (!e.button) act('stop'); }); stop.addEventListener('click', (e) => { if (!e.detail) act('stop'); }); watch.addEventListener('click', () => act('look'));
      // 누르고 있는 동안 당기고 떼면 쏜다. 자판과 화면 읽기는 한 번에 당기고 한 번 더에 쏜다
      bow.addEventListener('pointerdown', (e) => { if (e.button || press.bow !== null) return; press.bow = e.pointerId; press.at = e.timeStamp; bow.setPointerCapture?.(e.pointerId); act('pull'); });
      bow.addEventListener('pointerup', (e) => { if (e.pointerId !== press.bow) return; press.bow = null; press.at = e.timeStamp; act('loose'); }); bow.addEventListener('pointercancel', (e) => { if (e.pointerId !== press.bow) return; press.bow = null; if (hunt) letGo(hunt); });
      bow.addEventListener('click', (e) => { if (e.detail || e.timeStamp - press.at < 400) return; /* 손가락이 뗀 뒤에 따라오는 것 */ act(hunt?.bow ? 'loose' : 'pull'); }); holder.replaceChildren(stop, watch, bow); holder.hidden = false;
    }
    const [stop, watch, bow] = holder.children, p = target((q) => aimable(hunt, q)), can = !!p && aimable(hunt, p), q = target(), seen = !!q && visible(hunt, q), set = (b, off, on, text) => { if (b.disabled !== off) b.disabled = off; if (b.classList.contains('primary') !== on) b.classList.toggle('primary', on); if (text && b.textContent !== text) b.textContent = text; };
    // 활을 당기는 중에는 끄지 않는다. 꺼진 단추는 손을 떼는 것을 알리지 않는다
    set(stop, !hunt.self.goal, false); set(watch, !seen, !!hunt.watch, hunt.watch ? '그만 보기' : '지켜보기'); set(bow, !can && !hunt.bow && press.bow === null, can || !!hunt.bow, hunt.bow ? '놓기' : '활');
  }
  function act(go) {
    if (!idle()) return; homeward = false;
    if (go === 'stop') halt(hunt);
    else if (go === 'pull') { const p = target((q) => aimable(hunt, q)); if (!p) { say('가까이에 짐승이 없습니다.'); return; } const why = pull(hunt, p.no); if (why) say(why); else choose(p.no); }
    else if (go === 'loose') { if (hunt.bow && !loose(hunt)) say('누르고 있다가 놓으면 쏩니다.'); }
    else if (go === 'look') { if (hunt.watch) { lookAway(hunt); say('그만 봅니다.'); } else { const p = target(); const why = p ? look(hunt, p.no) : '가까이에 짐승이 없습니다.'; if (why) say(why); else { choose(p.no); say(`${josa(PREY[p.id].label, '을', '를')} 지켜봅니다.`); } } }
    bar();
  }

  // ---- 걷기 ---- 한 번 누르면 그곳까지, 누르고 있으면 손가락을 따라간다
  const lead = createLead(), rest = () => { if (lead.cancel() && hunt) halt(hunt); };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !idle() || lead.id !== null || hunt.bow) return; const at = view.hit(e.clientX, e.clientY); if (!at) return; homeward = false;
    const solid = at.no !== undefined || !!at.gate; // 짐승을 오래 눌러도 고르기만 한다. 걸어가면 달아난다
    if (at.no !== undefined) { choose(at.no); const p = preyOf(at.no); say(p.who === 'fawn' ? '새끼 사슴입니다.' : `${PREY[p.id].label}입니다.`); } // 이어서 끌면 걷는다
    else if (at.gate) { homeward = true; walkTo(hunt, 0, 99); } else walkTo(hunt, at.x, at.z);
    lead.down(e.pointerId, e.clientX, e.clientY, { ms: e.timeStamp, solid }); canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => lead.move(e.pointerId, e.clientX, e.clientY));
  canvas.addEventListener('pointerup', (e) => { if (lead.up(e.pointerId, e.clientX, e.clientY, e.timeStamp)?.kind === 'stop' && hunt) halt(hunt); });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === lead.id) rest(); });
  function follow(dt) {
    if (lead.id === null || hunt.bow) return; const to = lead.step(dt), g = to && view.ground(to.x, to.y), s = hunt.self; if (!g) return; homeward = false;
    const d = Math.hypot(g.x - s.x, g.z - s.z); if (d < 0.35) halt(hunt); else walkTo(hunt, g.x, g.z, d <= NEAR_TAP ? 'sneak' : 'run');
  }

  // ---- 일어난 일 ----
  // 요령은 말하지 않는다. 아직 아무것도 잡거나 적지 못한 사람에게만 무엇에 놀랐는지 일어난 대로 알린다
  const WHY = { ear: '발소리에 놀라 ', eye: '눈이 마주쳐 ', nose: '냄새를 맡고 ' }, newcomer = () => PREY_ORDER.every((id) => !metPrey(state(), id));
  const list = (loot) => Object.entries(loot).map(([id, n]) => `${FINDS[id].label} ${n}${FINDS[id].unit}`).join(', ');
  function keep(cmd, done, undo) { queue = queue.then(() => book.record(cmd)).then((r) => { if (r.ok) done?.(); else { undo?.(r); if (!r.again) say(r.reason); } }, () => { undo?.({}); say('사냥 기록을 저장하지 못했습니다.'); }); }
  function hear() {
    const s = hunt.self; let fled = false; for (const e of hunt.events.splice(0)) { // fled: 무리가 함께 달아나면 먼저 놀란 짐승의 까닭만 알린다
      const p = e.no === undefined ? null : preyOf(e.no);
      if (e.type === 'step') { sound('step', { gain: e.dry ? 1.25 : e.pace === 'run' ? 1 : 0.35, pitch: e.dry ? 1.6 : 1 }); if (e.dry) view.burst(s.x, 0.08, s.z, FALLEN, 3, 0.45); }
      else if (e.type === 'look') sound('nibble', { gain: 0.5 });
      else if (e.type === 'flee') { sound('rush', { gain: 0.7, pitch: p?.id === 'hare' ? 1.5 : 0.9 }); if (p) { view.burst(p.x, 0.1, p.z, DUST, 6, 0.6); if (!fled && !p.hurt && hunt.time > quiet && Math.hypot(p.x - s.x, p.z - s.z) < 13) { fled = true; say(`${(newcomer() && WHY[e.why]) || ''}${josa(name(e.no), '이', '가')} 달아났습니다.`); } } }
      else if (e.type === 'left') { if (p && p.who !== 'fawn' && hunt.time > quiet) say(`${josa(name(e.no), '이', '가')} 숲을 떠났습니다.`); }
      else if (e.type === 'pull') { sound('pick', { gain: 0.6, pitch: 0.7 }); haptics?.pulse(8); }
      else if (e.type === 'loose') { sound('cast', { pitch: 1.3 }); haptics?.pulse(14); }
      else if (e.type === 'miss') { sound(e.wood ? 'bump' : 'land', { gain: 0.7 }); view.burst(e.x, e.wood ? 1 : 0.1, e.z, e.wood ? [0xd9b483, 0xa87848] : DUST, 6, 0.7); say(e.wood ? '나무에 맞았습니다.' : e.tired ? '손이 떨려 빗나갔습니다.' : e.draw < 0.9 ? '덜 당겨 빗나갔습니다.' : '빗나갔습니다.', 1.6); }
      else if (e.type === 'graze') { sound('land', { pitch: 1.3 }); haptics?.pulse(20); if (p) view.burst(p.x, 0.9, p.z, FALLEN, 10, 1); say('스쳤습니다. 붉은 잎이 떨어져 있습니다.', 2.5); }
      else if (e.type === 'hit') { sound('chime'); haptics?.pulse([14, 40, 22], { ticks: 2 }); view.burst(e.x, 0.6, e.z, FALLEN, 26, 1.5); chosen = null; view.choose(null); say('맞혔습니다. 꾸러미를 주우세요.', 2.5); }
      else if (e.type === 'bag') { const loot = lootOf(e.who), h = hunt; // 적은 뒤에 얻었다고 알린다. 적지 못했으면 꾸러미를 되돌려 놓는다(기록의 규칙에 맞지 않으면 다시 주워도 같으므로 두지 않는다)
        keep({ type: 'catch', day: h.day, no: e.no }, () => { sound('find'); haptics?.pulse(12); view.burst(e.x, 0.8, e.z, 0xffe07a, 9, 1.2); if (hunt === h) quota(); say(`${josa(list(loot), '을', '를')} 얻었습니다.`); }, (r) => { if (hunt !== h) return; if (r.why !== 'rule') putBack(h, { no: e.no, who: e.who, x: e.x, z: e.z }); quota(); }); }
      else if (e.type === 'seen') { const word = POSES[e.id][e.pose], at = { x: p.x, z: p.z }; keep({ type: 'see', day: hunt.day, id: e.id, pose: e.pose }, () => { sound('chime', { pitch: 1.2 }); haptics?.pulse(10); view.burst(at.x, 1.2, at.z, 0xffe07a, 8, 1.2); say(`${PREY[e.id].label}의 ‘${word}’를 수첩에 적었습니다.`.replace(`’를`, `’${josa(word, '을', '를').slice(word.length)}`)); }); }
    }
  }
  view.onFrame((dt) => {
    if (!hunt || hidden || leaving || dialog.open) { rest(); return; } follow(dt); stepHunt(hunt, dt); hear(); if (chosen !== null && !preyOf(chosen)) choose(null);
    if (homeward && !hunt.self.goal) { homeward = false; if (hunt.self.z > GATE.z - 1.5 && Math.abs(hunt.self.x) < 4) { home(); return; } } bar();
  });

  // ---- 수첩 ----
  function notes() {
    if (!idle()) return; homeward = false; halt(hunt); letGo(hunt); dialog.replaceChildren(); dialog.dataset.panel = 'craft'; const heading = el('h2', '사냥 수첩'), body = el('div', null, 'market-body'), close = el('button', '닫기', 'life-close'); heading.id = 'hunt-heading'; close.type = 'button'; close.addEventListener('click', () => dialog.close()); dialog.append(heading, body, close);
    const s = state(), bag = el('div', null, 'hunt-bag'), rows = el('div', null, 'hunt-book'), pic = (id, dim) => { const i = el('i'); i.setAttribute('aria-hidden', 'true'); i.paint = (ctx, r) => { ctx.save(); if (dim) ctx.globalAlpha = 0.25; huntArt(ctx, id, r.left + r.width / 2, r.top + r.height / 2, r.height * 0.46); ctx.restore(); return { own: true }; }; return i; };
    for (const id of FIND_ORDER) { const c = el('span'), n = huntLeft(s, id); c.dataset.find = id; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${FINDS[id].label} ${n}${FINDS[id].unit}`); c.append(pic(id, !n), el('b', String(n))); bag.append(c); }
    for (const id of PREY_ORDER) { const met = metPrey(s, id), poses = seenPoses(s, id), all = Object.keys(POSES[id]).length, c = el('div'); c.dataset.prey = id; c.append(pic(id, !met), el('strong', met ? PREY[id].label : '아직 모르는 짐승'), el('small', met ? `잡은 수 ${caughtCount(s, id)}` : '아직 만나지 못했습니다'), el('small', met ? `본 모습 ${poses.length}/${all}${poses.length ? ` · ${poses.map((q) => POSES[id][q]).join(', ')}` : ''}` : '')); rows.append(c); }
    body.append(el('p', '하루에 셋까지 잡습니다.', 'market-board'), bag, rows); dialog.showModal();
  }
  $('book-open').addEventListener('click', notes);
  dialog.addEventListener('close', () => { dialog.replaceChildren(); if (document.activeElement === document.body) $('book-open').focus({ preventScroll: true }); });
  async function home() { if (leaving) return; leaving = true; await queue; onHome(); }
  $('home').addEventListener('click', (e) => { e.preventDefault(); home(); });
  // 다른 탭이 기록을 적었거나 날이 바뀌었으면 맞춘다. 하던 것이 있으면(당긴 활, 줍지 않은 꾸러미) 그대로 둔다
  function sync() { if (!idle() || hunt.bow || hunt.arrow || hunt.bags.length) return; if (today() !== day) { queue.then(() => { if (idle() && today() !== day) open('날이 밝았습니다. 새 발자국이 보입니다.'); }); return; } queue.then(() => { book.reload(); const gone = takenOn(state(), day); for (const no of gone) { const p = preyOf(no); if (p) p.state = 'left'; } hunt.left = DAILY - gone.length; quota(); }); }
  return { begin() { open(); }, view, book, act, sync, notes, home, dialog, WATCH, pause(v) { hidden = v; if (v) { press.bow = null; rest(); homeward = false; if (hunt) { letGo(hunt); halt(hunt); } } }, get hunt() { return hunt; }, get day() { return day; }, get chosen() { return chosen; }, settled: () => queue };
}
