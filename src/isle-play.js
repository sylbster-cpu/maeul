// 조개섬과 동굴의 진행(2026-12-24, 17단계). 규칙과 기록은 isle.js, 장면은 isle-view.js, 벽 두드리기는 tap-ui.js 에 있다.
// 누르면 걸어가고, 닿으면 그 일을 한다. 갈림길에서는 두 길의 기척을 보고 고른다. 아래 단추로도 같은 일을 할 수 있다
import { createIsleView } from './isle-view.js';
import { createIsleBook, caveFor, caveOfDay, enterCheck, litOn, lightLeft, seenIn, roomFind, takenOn, foundCount, isleLeft, tapYield, windy, backOf, isLeft, FINDS, FIND_ORDER, findUse, GATE, LIGHT, NEEDS_TAP, ROOMS, SHELL_SPOTS, YIELD } from './isle.js';
import { openTap } from './tap-ui.js';
import { findArt } from './isle-art.js';
import { josa } from './neighbor-talk.js';
import { STALL_STYLE } from './stall-style.js';
import { createLead, leadStep } from './lead.js';

const KIND = Object.freeze({
  crystal: { room: '수정 방', hint: '반짝임', act: '캐기' }, fossil: { room: '화석 방', hint: '조개 무늬', act: '캐기' }, moss: { room: '이끼 방', hint: '초록빛', act: '뜯기' },
  pearl: { room: '샘이 있는 방', hint: '물소리', act: '줍기' }, star: { room: '가장 깊은 방', hint: '별빛', act: '캐기' },
});
const FRAME = `
  .life-panel{position:fixed;margin:auto;color:#4a2f1b;font:inherit;overflow:auto}
  .life-panel::backdrop{background:transparent}
  .life-panel .isle-map button{left:var(--x);top:var(--y)}
  .isle-map{position:relative;flex:1 1 0;min-height:180px;margin:6px 0}
  .life-panel .isle-map button{position:absolute;width:48px;height:48px;min-height:0;margin:-24px 0 0 -24px;padding:0;border:0;border-radius:50%;background:none}
  .isle-bag{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin:4px 0 6px}
  .life-panel .isle-bag button{min-height:52px;margin:0;padding:0;border:0;background:none;box-shadow:none;display:flex;flex-direction:column;align-items:center;font-size:13px;line-height:18px;color:#fff4d8}
  .isle-bag i{display:block;width:34px;height:34px}
  @media(max-height:480px) and (orientation:landscape){.life-panel[data-panel=craft] .isle-map{min-height:120px}.life-panel .isle-map button{left:var(--y);top:var(--x)}.isle-bag{grid-template-columns:repeat(6,1fr)}.life-panel .isle-bag button{min-height:44px;flex-direction:row;justify-content:center;gap:4px}.isle-bag i{width:24px;height:24px}}
  @media(max-height:376px) and (orientation:landscape){.life-panel[data-panel=craft] .isle-map{min-height:104px}.life-panel .isle-map button{height:36px;margin-top:-18px}.life-panel .isle-bag button{min-height:30px}}
`;
// 지도의 자리(0~1). 위가 입구, 아래가 깊은 방. 가로 화면에서는 눕혀 왼쪽이 입구다(세로로 두면 위아래 방의 누르는 자리가 겹친다)
const SPOT = Object.freeze({ gate: [0.5, 0.09], a1: [0.3, 0.29], a2: [0.7, 0.29], b1: [0.17, 0.49], b2: [0.5, 0.49], b3: [0.83, 0.49], c1: [0.17, 0.7], c2: [0.5, 0.7], c3: [0.83, 0.7], deep: [0.5, 0.91] });
const LYING = '(max-height:480px) and (orientation:landscape)', lying = () => window.matchMedia(LYING).matches, spotOf = (room) => (lying() ? [SPOT[room][1], SPOT[room][0]] : SPOT[room]);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

export function mountIsle({ canvas, assets, storage, today, calm = false, sound = () => {}, surf = () => {}, haptics = null, onHome = () => {} }) {
  const $ = (id) => document.getElementById(id), book = createIsleBook(storage), state = () => book.store.state;
  const sheet = el('style'); sheet.textContent = STALL_STYLE + FRAME; document.head.append(sheet);
  const dialog = el('dialog', null, 'life-panel'); dialog.id = 'isle-panel'; dialog.setAttribute('aria-labelledby', 'isle-heading'); document.body.append(dialog);
  const view = createIsleView({ canvas, assets, calm });
  let where = 'shore', trail = [], goal = null, busy = false, day = today(), noted = 0, shown = LIGHT;
  const cave = () => caveFor(caveOfDay(day)), exits = () => (where === 'shore' ? [] : cave().exits[where]), sideOf = (i) => (exits().length === 1 ? 'right' : ['left', 'right'][i]);
  // 별돌은 동굴 하나에 하나라 내일 와도 없다
  const empty = () => (where === 'deep' ? '별돌은 한 계절에 하나입니다. 다음 계절에 다시 자랍니다.' : '오늘은 이미 캔 자리입니다. 내일 다시 옵니다.');
  const taps = new Map(); // 두드리던 벽. 그만두었다 다시 열어도 두드린 수가 이어진다
  const say = (text) => { $('message').textContent = text; noted++; };

  function desc(at) {
    if (at === 'shore') return { id: 'shore', kind: null, seed: 1, exits: [], shells: Array.from({ length: SHELL_SPOTS }, (_, i) => !takenOn(state(), day).includes(`shell${i}`)) };
    const c = cave(), kind = c.kinds[at] || null;
    return { id: at, kind, seed: c.no * 31 + ROOMS.indexOf(at) + 2, taken: !!kind && !roomFind(state(), at, day), shells: [], exits: c.exits[at].map((to) => ({ kind: c.kinds[to], wind: windy(c, to) })) };
  }
  // 이곳에서 보이는 것을 짧게 적는다. 화면을 보지 않아도 길을 고를 수 있다
  function look() {
    if (where === 'shore') { const left = view.room.shells.filter(Boolean).length; return left ? `소라 껍데기가 ${left}개 보입니다.` : '오늘 소라는 다 주웠습니다. 내일 또 밀려옵니다.'; }
    const c = cave(), ways = exits(), signs = ways.map((to) => (to === 'deep' && !roomFind(state(), to, day) ? '깊은 방' : KIND[c.kinds[to]].hint)), winds = ways.map((to) => to !== 'deep' && windy(c, to));
    const seen = signs.length < 2 ? `다음은 ${signs[0]}입니다.` : signs[0] === signs[1] ? `두 길 모두 ${signs[0]}입니다.` : `왼쪽은 ${signs[0]}, 오른쪽은 ${signs[1]}입니다.`;
    const blow = !winds.some(Boolean) ? '' : winds.every(Boolean) ? '두 길 모두 바람이 붑니다.' : `${winds[0] ? '왼쪽' : '오른쪽'}에서 바람이 붑니다.`;
    if (lightLeft(state(), day) === 0 && exits().length) return '등불이 다 되었습니다. 찾은 것은 그대로 갖고 나갑니다.';
    if (where === 'deep') return '동굴의 가장 깊은 곳입니다.';
    // 깊은 방에 닿아 보기 전에는 바람이 무엇인지 입구에서 일러 준다(2026-12-25)
    const tip = where === GATE && !foundCount(state(), 'star') ? '바람을 따라가면 가장 깊은 방이 나옵니다.\n' : '';
    return ways.length ? `${tip}${seen}${blow && ways.length > 1 ? `\n${blow}` : ''}` : '막다른 방입니다.';
  }
  function title() {
    const kind = where === 'shore' || where === GATE ? null : cave().kinds[where];
    $('where').textContent = where === 'shore' ? '조개섬' : where === GATE ? '동굴 입구' : KIND[kind].room; $('sub').textContent = where === 'shore' ? '바닷가' : where === GATE ? ['오늘은 새 방을 더 밝힐 수 없습니다', ...['하나를', '둘을', '셋을', '넷을', '다섯을'].map((n) => `새 방 ${n} 밝힐 등불이 있습니다`)][lightLeft(state(), day)] : `등불 동굴 ${'abc'.indexOf(where[0]) + 1 || 4}층`;
    const left = shown = lightLeft(state(), day); $('lamp').hidden = where === 'shore'; $('lamp').textContent = `등불 ${left}/${LIGHT}`; $('lamp').setAttribute('aria-label', `등불로 새 방을 ${left}번 더 밝힙니다`);
  }
  const actions = () => {
    if (where === 'shore') return [['boat', '배 타기'], ['mouth', '동굴로'], ['shell', '소라 줍기', !view.room.shells.some(Boolean)]];
    const kind = view.room.kind, list = exits().map((to, i) => [sideOf(i), exits().length === 1 ? '더 깊이' : i ? '오른쪽 길' : '왼쪽 길', !enterCheck(state(), to, day).ok]); const act = kind ? [['vein', view.room.taken ? '캔 자리' : KIND[kind].act, view.room.taken]] : [];
    return [['back', where === GATE ? '밖으로' : '돌아가기'], ...list, ...act]; // 하는 일은 어디서나 맨 오른쪽이다
  };
  function bar() {
    const list = actions(), holder = $('actions'), was = document.activeElement?.closest?.('#actions') ? document.activeElement.dataset.go : null;
    holder.replaceChildren(...list.map(([key, label, off]) => { const b = el('button', label); b.type = 'button'; b.dataset.go = key; b.disabled = !!off; if (['vein', 'shell'].includes(key) && !off) b.className = 'primary'; b.addEventListener('click', () => go(key === 'shell' ? `shell${nearestShell()}` : key)); return b; })); holder.hidden = false;
    if (was) (holder.querySelector(`[data-go="${was}"]:not(:disabled)`) || holder.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  const nearestShell = () => view.room.shells.map((there, i) => (there ? [view.gap(`shell${i}`), i] : null)).filter(Boolean).sort((a, b) => a[0] - b[0])[0]?.[1] ?? 0;
  const refresh = (text = look()) => { title(); bar(); say(text); };

  // 걸어가서 하는 일. 다른 곳을 누르면 앞의 일은 그만둔다
  function go(key) { if (busy || dialog.open) return; goal = { key, wait: 0 }; if (view.gap(key) > 0.6) view.walkTo(key); }
  view.onFrame((dt) => { if (!goal || busy || dialog.open || view.character.walking) return; goal.wait += dt; if (goal.wait < 0.08) return; const { key } = goal; goal = null; if (view.gap(key) < 1.6) { view.face(key); reach(key); } });
  // 누른 채 끌면 손가락을 따라 걷는다(src/lead.js). 떼면 선다
  let aim = null; const lead = createLead(), rest = () => { if (lead.cancel()) view.character.stop(); };
  view.onFrame((dt) => {
    if (lead.id === null) return; if (busy || dialog.open || view.sailing) { rest(); return; } const to = lead.step(dt), p = to && view.groundAt(to.x, to.y); if (!p) return; goal = null;
    const c = view.character, act = leadStep(c.pos, p, { walking: c.walking, dest: to.first ? null : aim }); if (act === 'stop') c.stop(); if (act !== 'go') return; aim = { x: p.x, z: p.z }; c.goTo(p.x, p.z); if (c.routeBlocked) lead.blocked();
  });
  canvas.addEventListener('pointermove', (e) => lead.move(e.pointerId, e.clientX, e.clientY));
  canvas.addEventListener('pointerup', (e) => { if (lead.up(e.pointerId, e.clientX, e.clientY, e.timeStamp)?.kind === 'stop') view.character.stop(); });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === lead.id) rest(); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || lead.id !== null || busy || dialog.open || view.sailing) return; const at = view.hit(e.clientX, e.clientY); lead.down(e.pointerId, e.clientX, e.clientY, { ms: e.timeStamp, solid: !!at?.key }); canvas.setPointerCapture?.(e.pointerId); if (!at) return;
    if (at.key) { if (at.key === 'vein' && view.room.taken) { say(empty()); return; } go(at.key); } else { goal = null; view.character.goTo(at.x, at.z); }
  });
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // 화면을 어둡게 했다가 다음 곳을 보인다
  async function change(at, from, text = null) {
    busy = true; $('stage').classList.add('dim'); if (!calm) await wait(210);
    where = at; view.setRoom(desc(at), from); refresh(text ?? undefined); surf(at === 'shore' ? 1 : at === GATE ? 0.3 : 0); await wait(30); $('stage').classList.remove('dim'); busy = false;
  }
  // 기록이 끝날 때까지 다른 일을 받지 않는다(다른 탭이 기록을 잡고 있으면 기다릴 수 있다)
  async function write(cmd) { busy = true; try { return await book.record(cmd); } finally { busy = false; } }
  // 다른 탭이 등불을 쓰거나 캤거나, 두고 간 사이 날이 바뀌었으면 화면을 기록에 맞춘다
  function sync() {
    book.reload(); if (busy || dialog.open || view.sailing || !view.room) return; if (today() !== day) { dawn(); return; }
    const same = JSON.stringify(desc(where)) === JSON.stringify(view.room); if (!same) view.setRoom(desc(where)); if (!same || shown !== lightLeft(state(), day)) refresh();
  }
  // 섬에 있는 사이 날이 바뀌었으면 그 날로 적지 않고 바닷가에서 새 날을 시작한다. 지난 날로 적으면 다른 화면이 오늘 쓴 등불과 캔 자리가 지워진다
  async function dawn() {
    if (today() === day) return false; day = today(); goal = null; trail = []; book.reload(); if (dialog.open) dialog.close();
    await change('shore', 'boat', '날이 밝았습니다. 등불이 새로 찼습니다.'); return true;
  }
  async function reach(key) {
    if (key !== 'boat' && await dawn()) return;
    if (key === 'boat') { await leave(); return; }
    if (key === 'mouth') { trail = []; day = today(); await change(GATE, 'back'); return; }
    if (key === 'back') {
      if (where === GATE) { await change('shore', 'mouth'); return; }
      const from = where, to = trail.pop() ?? backOf(cave(), where)[0], i = cave().exits[to].indexOf(from); where = to; await change(to, sideOf(i)); return;
    }
    if (key === 'left' || key === 'right') {
      const to = exits()[key === 'left' || exits().length === 1 ? 0 : 1], fresh = !litOn(state(), day).includes(to), r = await write({ type: 'enter', room: to, day }); if (!r.ok) { refresh(`${r.reason}.`); return; }
      trail.push(where); if (fresh) sound('find'); else sound('step'); await change(to, 'back'); return;
    }
    if (key.startsWith('shell')) {
      const spot = Number(key[5]); if (!view.room.shells[spot]) return; const r = await write({ type: 'shell', spot, day }); if (!r.ok && !r.again) { say(r.reason); return; }
      view.character.bow(); sound('pick'); haptics?.pulse(8); view.dropShell(spot); refresh(r.ok ? foundCount(state(), 'shell') === 1 ? `소라 껍데기를 주웠습니다.\n${findUse('shell')}.` : `소라 껍데기를 주웠습니다. 모두 ${isleLeft(state(), 'shell')}개입니다.` : r.reason); return;
    }
    if (key === 'vein') { const kind = roomFind(state(), where, day); if (!kind) { view.setTaken(); refresh(empty()); return; } if (NEEDS_TAP.includes(kind)) tapping(kind); else { view.character.bow(); await took(kind, YIELD[kind][1]); } }
  }
  async function took(kind, n) {
    // 두드리는 사이 자정이 지났으면 찾은 것은 지난 날로 적는다. 다른 화면이 이미 새 날을 적었을 때만 적지 않는다
    book.reload(); if (state().day > day) { await dawn(); return { ok: false, reason: '날이 바뀌었습니다.' }; }
    const first = !foundCount(state(), kind), r = await write({ type: 'take', room: where, day, n }); taps.delete(`${day}:${where}`); if (!r.ok) { refresh(r.reason); return r; }
    view.setTaken(); sound('chime'); haptics?.pulse([12, 40, 18], { ticks: 2 }); const { label, unit } = FINDS[kind]; refresh(`${josa(`${label} ${n}${unit}`, '을', '를')} 얻었습니다.${first ? `\n${findUse(kind)}.` : ''}`); return r;
  }

  // ---- 창 ----
  function panel(kind, name) {
    dialog.replaceChildren(); dialog.dataset.panel = kind; const heading = el('h2', name), body = el('div', null, 'market-body'), close = el('button', '닫기', 'life-close'); heading.id = 'isle-heading'; close.type = 'button'; close.addEventListener('click', () => dialog.close()); dialog.append(heading, body, close); return { body, close };
  }
  function tapping(kind) {
    const { body, close } = panel('craft', KIND[kind].room); close.textContent = '그만두기';
    const spot = `${day}:${where}`; openTap({ body, kind, calm, sound, haptics, from: taps.get(spot), onTap: (tap) => taps.set(spot, tap), onDone: async (tap) => { const n = tapYield(tap, kind), r = await took(kind, n), line = body.querySelector('#tap-line'); if (line) line.textContent = r.ok ? `${josa(`${FINDS[kind].label} ${n}${FINDS[kind].unit}`, '을', '를')} 캤습니다.` : r.reason; close.textContent = '닫기'; if (dialog.open) close.focus({ preventScroll: true }); } });
    dialog.showModal();
  }
  // 지도: 가 본 방과 그 방에서 이어진 길. 오늘 밝힌 방은 눌러서 바로 간다. 아래에는 가진 것
  function map() {
    if (busy || view.sailing) return; goal = null; view.character.stop(); if (today() !== day) { dawn(); return; } const { body } = panel('craft', '동굴 지도'), c = cave(), seen = new Set([GATE, ...seenIn(state(), c.no)]), lit = new Set([...(where === 'shore' ? [] : [GATE]), ...litOn(state(), day)]), chart = el('div', null, 'isle-map'), known = new Set([...seen, ...[...seen].flatMap((r) => c.exits[r])]);
    const note = el('p', seen.size > 1 ? '물결 표시는 바람입니다. 길은 계절마다 바뀝니다.' : '동굴에 들어가면 길이 그려집니다.', 'market-board');
    note.setAttribute('role', 'status'); // 가진 것을 누르면 여기에 답한다
    for (const room of seen) { const b = el('button'), kind = c.kinds[room]; b.type = 'button'; b.dataset.room = room; b.style.setProperty('--x', `${SPOT[room][0] * 100}%`); b.style.setProperty('--y', `${SPOT[room][1] * 100}%`); const can = where !== 'shore' && lit.has(room) && room !== where; b.disabled = !can; b.setAttribute('aria-label', `${room === GATE ? '동굴 입구' : KIND[kind].room}${room === where ? ', 지금 있는 곳' : can ? ', 바로 가기' : ''}`); b.paint = () => ({ own: true }); b.addEventListener('click', () => { dialog.close(); if (today() !== day) { dawn(); return; } trail = pathTo(room); change(room, 'back'); }); chart.append(b); }
    chart.paint = (ctx, r) => {
      const at = (room) => [r.left + spotOf(room)[0] * r.width, r.top + spotOf(room)[1] * r.height]; ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.roundRect(r.left, r.top, r.width, r.height, 10); ctx.fillStyle = '#f3e3bd'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#b98a52'; ctx.stroke();
      for (const from of seen) for (const to of c.exits[from]) { const [x0, y0] = at(from), [x1, y1] = at(to), wind = windy(c, to); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = seen.has(to) ? 7 : 5; ctx.strokeStyle = '#a5794a'; ctx.setLineDash(seen.has(to) ? [] : [2, 10]); ctx.stroke(); ctx.setLineDash([]); if (wind) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; ctx.beginPath(); ctx.moveTo(mx - 9, my - 2); ctx.bezierCurveTo(mx - 4, my - 8, mx + 2, my + 4, mx + 9, my - 2); ctx.lineWidth = 5; ctx.strokeStyle = '#f3e3bd'; ctx.stroke(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#4a2f1b'; ctx.stroke(); } }
      for (const room of known) { const [x, y] = at(room), R = Math.min(22, r.height * (lying() ? 0.15 : 0.085)); ctx.beginPath(); ctx.arc(x, y, seen.has(room) ? R : R * 0.62, 0, 7); ctx.fillStyle = !seen.has(room) ? '#d9bf8c' : room === where ? '#f4b740' : lit.has(room) ? '#fff6dc' : '#dcc79c'; ctx.fill(); ctx.lineWidth = room === where ? 3.4 : 2; ctx.strokeStyle = '#4a2f1b'; ctx.stroke(); if (seen.has(room) && c.kinds[room]) { ctx.globalAlpha = roomFind(state(), room, day) ? 1 : 0.35; findArt(ctx, c.kinds[room], x, y, R * 0.72); ctx.globalAlpha = 1; } else if (room === GATE) { ctx.fillStyle = '#4a2f1b'; ctx.beginPath(); ctx.arc(x, y + R * 0.1, R * 0.42, Math.PI, 0); ctx.lineTo(x + R * 0.42, y + R * 0.5); ctx.lineTo(x - R * 0.42, y + R * 0.5); ctx.fill(); } else { ctx.fillStyle = '#4a2f1b'; ctx.font = `${Math.round(R * 0.9)}px 'Village Round', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x, y + 1); } }
      ctx.restore(); return { own: true };
    };
    const bag = el('div', null, 'isle-bag'); bag.setAttribute('aria-label', '가진 것'); for (const id of FIND_ORDER) { const cell = el('button'), pic = el('i'), n = isleLeft(state(), id); cell.dataset.find = id; pic.setAttribute('aria-hidden', 'true'); pic.paint = (ctx, r) => { ctx.save(); ctx.globalAlpha = n ? 1 : 0.35; findArt(ctx, id, r.left + r.width / 2, r.top + r.height / 2, r.height * 0.46); ctx.restore(); return { own: true }; }; cell.append(pic, el('b', String(n))); cell.type = 'button'; cell.setAttribute('aria-label', `${FINDS[id].label} ${n}${FINDS[id].unit}`); cell.paint = () => ({}); /* 단추 모양은 그리지 않고 안의 그림과 수만 그린다 */ cell.addEventListener('click', () => { note.textContent = foundCount(state(), id) ? `${FINDS[id].label} · ${findUse(id, isLeft(state(), id))}.` : '아직 찾지 못한 것입니다.'; }); bag.append(cell); }
    body.append(note, chart, bag); dialog.showModal();
  }
  // 입구에서 그 방까지 오늘 밝힌 방으로 이어지는 길(돌아갈 때 쓴다)
  function pathTo(room) {
    const lit = litOn(state(), day), out = []; let at = room; if (room === GATE) return out;
    const find = (r) => { if (r === GATE) return [GATE]; for (const from of backOf(cave(), r)) if (from === GATE || lit.includes(from)) { const p = find(from); if (p) return [...p, r]; } return null; }; const p = find(at); return p ? p.slice(0, -1) : out;
  }
  dialog.addEventListener('close', () => { dialog.replaceChildren(); if (document.activeElement === document.body) $('actions').querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); });
  $('map-open').addEventListener('click', map);
  async function leave() { if (busy) return; busy = true; $('actions').hidden = true; say('마을로 돌아갑니다.'); sound('splash'); await view.sail(true); onHome(); }
  $('home').addEventListener('click', (e) => { if (where === 'shore') { e.preventDefault(); if (busy) onHome(); else go('boat'); } });

  async function begin() {
    view.setRoom(desc('shore'), 'boat'); title(); say(book.problem || '조개섬에 닿았습니다.'); surf(1); const n = noted; busy = true; await view.sail(false); busy = false; bar(); if (noted === n) say(book.problem || look());
  }
  return { begin, view, book, go, map, change, sync, get where() { return where; }, get day() { return day; }, get busy() { return busy; }, get trail() { return trail; }, dialog };
}
