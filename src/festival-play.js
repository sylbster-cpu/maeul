// 계절 잔치의 흐름(2026-12-24, 19단계). 광장 연주대 앞에서 곡을 고르고, 주민이 모이면 곡에 맞춰 북을 친다. 마치면 그 계절 동안 광장에 등불이 걸린다.
// 규칙과 기록은 festival.js, 북은 drum-ui.js, 광장의 등불은 festival-view.js(부르는 쪽이 art 로 준다). 도중에 그만두면 아무것도 적지 않는다. three.js 를 부르지 않는다
import { FEST_KEY, FEST_LABELS, FEST_MAX_SONGS, FEST_SPOTS, FEST_STAGE, LAMPS, LAMPS_MIN, VILLAGE_TUNES, beatAt, offBeat, createFestBook, createFestState, festList, festOfDay, festWord, heldOn, lampsFor, lastDayOf, lampsLit, parseFest, programOf, seasonOfFest } from './festival.js';
import { DRUM_STYLE, createDrum, paintLamps } from './drum-ui.js';
import { createKalimbaAudio } from './music-audio.js';
import { MUSIC_KEY, readMusic } from './music-state.js';
import { NEIGHBORS } from './neighbors.js';
import { footprintDay } from './footprints.js';
import { kstSlot } from './gathering.js';
import { phaseNow } from './daylight.js';

const EARLY = 60; // 소리를 내기까지 걸리는 만큼 일찍 곡을 튼다(music-audio.js 의 첫 음이 0.055초 뒤다)
const QUIET = 600; // 북을 치던 손가락이 이만큼 쉬어야 마친 뒤의 단추를 받는다
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const seconds = (notes) => Math.max(1, Math.round(notes.at(-1)[0] / 1000) + 1);

export function createFestival({ character, view, life, neighbors = () => null, ui, art, storage, guest = false, calm = false, canUse = () => true, muted = () => false, sound = null, haptics = null, now = () => new Date() }) {
  const music = createKalimbaAudio(), listeners = new Set();
  let book = null, show = null, busy = false, staying = false, phase = 'day', clock = 9, date = now, replay = null;
  const today = () => kstSlot(date()).day, seasonNow = () => seasonOfFest(festOfDay(today()));

  // ---- 수첩의 발자취 칸 아래: 지난 잔치를 다시 듣는다 ----
  function stopReplay() { if (!replay) return; music.stop(); replay.button.textContent = '듣기'; replay.button.setAttribute('aria-pressed', 'false'); replay = null; }
  async function playAll(entry, button) {
    stopReplay(); const mine = replay = { button, i: 0 }; button.textContent = '멈추기'; button.setAttribute('aria-pressed', 'true'); music.setMuted(muted()); hear(muted() ? '소리가 꺼져 있습니다. 메뉴에서 켤 수 있습니다.' : '');
    const next = async () => {
      if (replay !== mine) return; const song = entry.songs[mine.i++]; if (!song) { stopReplay(); return; }
      if (!(await music.play(song.notes, { onEnd: next })) && replay === mine) { stopReplay(); hear('소리를 켜지 못했습니다.'); }
    };
    await next();
  }
  // 수첩이 알림(toast)을 가리므로 칸 안에 적는다
  const hear = (text) => { const line = document.querySelector('#fest-log-note'); if (line) line.textContent = text; };
  function bookTab(body) {
    stopReplay(); body.querySelector('#fest-log')?.remove(); let state = book?.state;
    if (!state) { try { const r = parseFest(storage?.getItem(FEST_KEY)); state = r.ok ? r.state : null; } catch { state = null; } } else { book.reload(); state = book.state; }
    const held = festList(state || createFestState()); if (!held.length) return;
    const box = el('div'), title = el('p', '연주대에서 연 잔치'), list = el('ul', null, 'log-list'), told = el('p', ''); told.id = 'fest-log-note'; told.setAttribute('role', 'status'); box.id = 'fest-log'; title.id = 'fest-log-title'; list.setAttribute('aria-labelledby', title.id);
    for (const e of held) {
      const li = el('li'), b = el('button', '듣기'), right = el('span'); li.dataset.fest = e.no; b.type = 'button'; b.className = 'fest-play'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', `${FEST_LABELS[e.season]} 듣기`);
      b.addEventListener('click', () => { if (replay?.button === b) stopReplay(); else playAll(e, b); });
      right.append(b); li.append(el('strong', FEST_LABELS[e.season]), right, el('small', `${footprintDay(e.day)} · 등불 ${e.lamps}개 · ${e.songs.map((s) => s.title).join(', ')}`)); list.append(li);
    }
    box.append(title, list, told); body.append(box);
  }
  const style = el('style'); style.textContent = `${DRUM_STYLE}
  .fest-play{min-height:44px;min-width:72px}
  .life-panel[data-panel=fest] .market-list{grid-template-columns:minmax(0,1fr);gap:7px}
  .life-panel[data-panel=fest] .fest-song{display:flex;align-items:center;gap:10px;min-height:54px;text-align:left;padding-left:24px;padding-right:14px}
  .life-panel[data-panel=fest] .market-plank:is([aria-pressed=true],[data-act=buy]){background:#f7d684;color:#4a2f1b}
  .fest-song strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px;font-weight:bold}
  .fest-song small{flex:none;font-size:13px;opacity:1}
  .fest-song i{flex:none;width:24px;font-style:normal;text-align:center;font-size:16px}
  .fest-lamps{flex:none;height:96px;margin:0 0 8px}
  .life-panel[data-panel=fest] .market-list>p{margin:0;padding:3px 8px;overflow-wrap:anywhere}
  @media(max-width:350px){.life-panel[data-panel=fest] .fest-song{padding-left:14px;padding-right:10px;gap:6px}}
  @media(max-height:480px) and (orientation:landscape){.fest-lamps{height:62px;margin:0 0 4px}.fest-words{display:grid;grid-template-columns:1fr 1fr;gap:8px}.life-panel[data-panel=fest] .fest-words .market-board{margin:2px 0 4px;padding:6px 10px}}`; document.head.append(style);
  if (guest) return { store: null, choice: () => null, open() {}, bookTab, update() { if (replay && !replay.button.offsetParent) stopReplay(); }, subscribe: () => () => {}, get playing() { return false; } };

  book = createFestBook(storage);
  const emit = () => { for (const fn of listeners) fn(); };
  // 지금 광장에 걸린 등불
  const hang = () => { if (show) return; const e = heldOn(book.state, today()); art.set({ on: !!e, lit: e?.lamps || 0, season: seasonNow() }); };
  const reload = () => { book.reload(); hang(); emit(); };
  window.addEventListener('storage', (e) => { if (e.key === FEST_KEY) reload(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) reload(); });
  // 화면을 떠나면 곡과 북이 어긋나므로 그만둔다
  document.addEventListener('visibilitychange', () => { if (!document.hidden) return; stopReplay(); if (show) { const over = show.over; life.closePanel(); if (over) return; end(); ui.toast('잔치를 멈췄습니다. 다시 열 수 있습니다.'); } });
  hang();

  // ---- 곡 고르기 ----
  function library() {
    const tune = VILLAGE_TUNES[seasonNow()], list = [{ id: 'village', title: tune.title, notes: tune.notes.map((n) => [...n]), note: '마을' }];
    try { const text = storage?.getItem(MUSIC_KEY); if (text) for (const [id, s] of Object.entries(readMusic(JSON.parse(text)).songs).sort((a, b) => b[1].createdAt - a[1].createdAt)) list.push({ id, title: s.title, notes: s.notes, note: '보관함' }); } catch { /* 읽지 못한 곡은 보이지 않을 뿐이다. 기록은 그대로 있다 */ }
    return list;
  }
  let picked = null;
  function open() {
    if (show || busy || !canUse()) return;
    stopReplay(); book.reload(); if (book.newer) { ui.toast('더 새로운 판의 잔치 기록이 있습니다. 새로 고쳐 주세요.', 'error'); return; }
    const songs = library(), was = heldOn(book.state, today()); picked = (picked || ['village']).filter((id) => songs.some((s) => s.id === id)); if (!picked.length) picked = ['village'];
    const body = life.panel(FEST_LABELS[seasonNow()], '', 'fest', '나가기'); if (!body) return; body.className = 'market-body';
    const board = el('p', `들려줄 곡을 ${FEST_MAX_SONGS}곡까지 고르세요.`, 'market-board'), list = el('div', null, 'market-list'), note = el('p', '', 'market-note'), go = el('button', '잔치 시작', 'market-plank'); note.setAttribute('role', 'status'); go.type = 'button'; go.dataset.act = 'buy'; go.id = 'fest-start';
    const rows = songs.map((song) => {
      const b = el('button', null, 'market-plank fest-song'), mark = el('i'); b.type = 'button'; b.dataset.song = song.id; b.append(mark, el('strong', song.title), el('small', `${song.note} · ${seconds(song.notes)}초`));
      b.addEventListener('click', () => { if (picked.includes(song.id)) picked = picked.filter((id) => id !== song.id); else if (picked.length < FEST_MAX_SONGS) picked.push(song.id); else { note.textContent = `${FEST_MAX_SONGS}곡까지 고를 수 있습니다.`; return; } draw(); });
      return { b, mark, id: song.id };
    });
    const tip = was ? '다시 열면 곡이 바뀝니다. 켜 둔 등불은 줄지 않습니다.' : lastDayOf(today()) ? `오늘이 ${FEST_LABELS[seasonNow()]}의 마지막 날입니다.` : songs.length === 1 ? '연주대에서 지은 곡도 올릴 수 있습니다.' : '';
    function draw() { for (const { b, mark, id } of rows) { const n = picked.indexOf(id); mark.textContent = n < 0 ? '' : String(n + 1); b.setAttribute('aria-pressed', String(n >= 0)); } go.disabled = !picked.length; note.textContent = picked.length ? tip : '곡을 하나 이상 고르세요.'; }
    go.addEventListener('click', () => { const chosen = picked.map((id) => songs.find((s) => s.id === id)).map(({ title, notes }) => ({ title, notes })); if (chosen.length) start(chosen); });
    list.append(...rows.map((x) => x.b)); body.append(board, list, note, go); draw();
  }

  // ---- 잔치 ----
  function start(songs) {
    const body = life.panel(FEST_LABELS[seasonNow()], '', 'drum', '그만두기'); if (!body) return;
    const program = programOf(songs), t0 = performance.now(), line = el('p', '등불이 북에 닿을 때 치세요.'); line.id = 'fest-line'; line.setAttribute('role', 'status');
    show = { songs, program, day: today(), t0, song: -1, hits: 0, strikes: 0, line, title: body.closest('dialog').querySelector('h2'), drum: null };
    const mine = show, dialog = body.closest('dialog'); show.drum = createDrum({ beats: program.beats, calm, lamps: () => lampsLit(mine.hits, program.beats.length), now: () => performance.now() - mine.t0, onHit: (at) => { if (show === mine) strike(at); } });
    body.append(show.drum.el, line); show.drum.el.focus({ preventScroll: true });
    // 띠 밖을 쳐도 북을 친다. 광장의 북을 누르는 손가락도 받는다
    const outside = (e) => { if (show !== mine) { dialog.removeEventListener('pointerdown', outside); return; } if (e.target === dialog && !e.button) { e.preventDefault(); mine.drum.strike(); } }; dialog.addEventListener('pointerdown', outside);
    const { x, z } = FEST_STAGE; character.goTo(x, z); if (character.routeBlocked) character.teleport(x, z); art.placeDrum({ x, z: z + 0.78 }); art.set({ on: true, lit: 0, season: seasonNow() });
    neighbors()?.gather({ spots: FEST_SPOTS, face: { x, z } });
    music.setMuted(muted()); music.note(songs[0].notes[0][1]); // 손가락으로 누른 이때 소리를 켜야 뒤의 곡이 들린다
  }
  // 곡이 실제로 들리기 시작하는 때에 등불을 맞춘다. 화면이 멈췄다 돌아오거나 이어폰이 늦으면 곡과 등불이 어긋난다
  async function sync(mine, at, started) { if (await started && show === mine && music.startsIn !== null) mine.t0 = performance.now() + music.startsIn - at; }
  function strike(at) {
    show.strikes++; const { drum, program } = show, i = beatAt(program.beats, at, drum.lit); art.hit();
    if (i < 0) { drum.tell(offBeat(program.beats, at, drum.lit)); sound?.('drum', { gain: 0.45, pitch: 0.9 }); return; }
    drum.light(i); show.hits++; show.line.textContent = ''; sound?.('drum'); haptics?.pulse(10); if (!(character.clapAmount > 0)) character.clap(); if (show.hits % 6 === 3) neighbors()?.cheer();
    art.set({ on: true, lit: lampsLit(show.hits, program.beats.length), season: seasonNow() });
  }
  // stay: 마친 뒤의 창을 보는 동안 주민이 남아 있는다
  function end(stay = false) { if (!show) return; show = null; music.stop(); art.placeDrum(null); staying = stay; if (!stay) neighbors()?.gather(null); hang(); emit(); }
  // 곡이 끝난 줄 모르고 북을 치던 손가락이 새 창의 단추를 누르지 않게, 손이 잠깐 쉴 때까지 받지 않는다(길어도 4초)
  function settleHands(dialog) {
    let from = Infinity, until = Infinity; const kinds = ['pointerdown', 'click', 'keydown'];
    const guard = (e) => { const at = performance.now(); if (e.key === 'Escape') return; if (at >= until || at > from + 4000) { off(); return; } if (e.type !== 'click' && from < Infinity) until = at + QUIET; e.preventDefault(); e.stopImmediatePropagation(); };
    const off = () => { for (const k of kinds) dialog.removeEventListener(k, guard, true); }; for (const k of kinds) dialog.addEventListener(k, guard, true);
    requestAnimationFrame(() => requestAnimationFrame(() => { from = performance.now(); until = from + QUIET; })); // 창이 화면에 그려진 뒤부터 센다
  }
  async function finish() {
    const { songs, day, hits, program } = show, lamps = lampsFor(hits, program.beats.length); show.over = true; busy = true;
    let r; try { r = await book.record({ type: 'hold', day, songs, lamps }); } catch { r = { ok: false, reason: '잔치 기록을 저장하지 못했습니다' }; }
    busy = false; const gone = !heldOn(book.state, today()), hung = heldOn(book.state, day)?.lamps || 0; neighbors()?.cheer(true); const watching = life.panelType === 'drum'; end(watching);
    if (!watching) { ui.toast(r.ok ? gone ? '잔치를 마쳤습니다.' : '잔치를 마쳤습니다. 광장에 등불이 걸렸습니다.' : r.reason, r.ok ? undefined : 'error'); return; }
    const body = life.panel(FEST_LABELS[seasonOfFest(festOfDay(day))], '', 'fest', '나가기'); if (!body) { ui.toast(r.ok ? '잔치를 마쳤습니다.' : r.reason, r.ok ? undefined : 'error'); return; }
    sound?.('chime'); haptics?.pulse([12, 40, 18], { ticks: 2 }); body.className = 'market-body';
    const word = festWord(festOfDay(day), lamps), picture = el('div', null, 'fest-lamps'), said = el('p', `${NEIGHBORS[word.who].label} “${word.text}”`, 'market-board'), count = el('p', lamps === LAMPS ? '등불을 모두 켰습니다.' : !lampsLit(hits, program.beats.length) ? `주민들이 등불 ${lamps}개를 켜 주었습니다.` : lampsLit(hits, program.beats.length) < LAMPS_MIN ? `주민들이 거들어 등불 ${lamps}개를 켰습니다.` : `등불 ${LAMPS}개 가운데 ${lamps}개를 켰습니다.`, 'market-board'), note = el('p', !r.ok ? r.reason : r.saved === false ? '이번 접속 동안만 남습니다.' : gone ? '지난 계절의 잔치로 적었습니다.' : hung > lamps ? `전에 켠 ${hung}개가 그대로 걸려 있습니다.` : '이번 계절 동안 광장에 걸려 있습니다.', 'market-note'), again = el('button', '한 번 더', 'market-plank');
    picture.setAttribute('role', 'img'); picture.setAttribute('aria-label', `켜진 등불 ${lamps}개`); picture.paint = paintLamps(lamps); note.setAttribute('role', 'status'); again.type = 'button'; again.id = 'fest-again'; again.addEventListener('click', open);
    const words = el('div', null, 'fest-words'), space = el('div', null, 'market-list'); words.append(count, said); space.append(...songs.map((s) => el('p', `♪\u00a0${s.title}`))); body.append(picture, words, space, note, again);
    const head = body.closest('dialog').querySelector('h2'); head.tabIndex = -1; head.focus({ preventScroll: true }); settleHands(body.closest('dialog')); // 화면 읽기가 결과를 읽게 제목에 초점을 둔다
  }

  function update(dt) {
    const { x, z } = character.pos; art.update(dt, character.place === 'yard' ? character.pos : null, view.viewSize, Math.abs(view.screenPoint(x, z, 1).y - view.screenPoint(x, z, 0).y) * 1.2, phase);
    clock += dt; if (clock > 5) { clock = 0; phase = phaseNow(globalThis.location?.search || '', date()); if (!show) hang(); }
    if (replay) { if (replay.button.offsetParent) music.setMuted(muted()); else stopReplay(); } // 수첩을 닫으면 멈춘다
    if (staying && life.panelType !== 'fest') { staying = false; if (!show) neighbors()?.gather(null); }
    if (!show || show.over) return;
    if (life.panelType !== 'drum') { end(); return; } // 그만두기를 눌렀다
    if (!character.walking) character.face(FEST_STAGE.x, FEST_STAGE.z + 1); // 걸어온 뒤 북을 본다
    const at = performance.now() - show.t0, { program, songs } = show, next = program.songs[show.song + 1];
    if (next && at >= next.at - EARLY - music.latency) { show.song++; const s = songs[show.song]; sync(show, next.at, music.play(s.notes)); show.title.textContent = `♪ ${s.title}`; }
    if (at >= program.length) finish();
  }
  return {
    get used() { return festList(book.state).length > 0; }, // 잔치를 열어 본 적이 있는가
    store: { get state() { return book.state; } }, open, update, bookTab, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // 연주대 앞의 단추(village-life.js)
    choice: () => (show ? null : { label: '잔치 열기', run: open }),
    get playing() { return !!show; },
    // 자동 시험이 읽는다
    get show() { return show && { at: performance.now() - show.t0, beats: show.program.beats.map((b) => b.at), hits: show.hits, strikes: show.strikes, length: show.program.length, song: show.song }; },
    get music() { return music; }, setClock(fn) { date = fn || now; hang(); },
  };
}
