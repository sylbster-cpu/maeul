// 한 해 돌아보기의 흐름(2026-12-24, 21단계 "마을의 역사와 첫해 엔딩"). 광장의 돌등 앞이나 수첩의 발자취 칸에서 연다.
// 계절마다 한 장면씩, 흔적이 가장 많은 곳으로 가서 그 계절의 풍경과 그때 처음 만난 것을 본다. 내가 지은 곡이 흐른다. 마지막에는 돌등 앞에 주민이 모이고 등불이 떠오른다.
// 넘기는 때는 보는 사람이 정한다(시간으로 넘어가지 않는다). 끝까지 보면 그해를 적고(maeul:year) 있던 자리로 돌아와 그대로 이어서 지낸다. three.js 를 부르지 않는다
import { AREAS, YEAR_KEY, chapters, createYearBook, farewell, firstDay, lanternCount, seenOn, seenYears, tunesFor, yearLabel, yearsDone } from './year.js';
import { STONE_LAMP } from './commons.js';
import { DOCK } from './dock.js';
import { FEST_LABELS, VILLAGE_TUNES } from './festival.js';
import { NEIGHBORS } from './neighbors.js';
import { SEASON_LABELS, YEAR_DAYS } from './season.js';
import { createKalimbaAudio } from './music-audio.js';
import { drawInsectPortrait } from './insect-art.js';
import { footprintDay } from './footprints.js';
import { kstSlot } from './gathering.js';
import { el } from './shelf-ui.js';

const FADE = 190, REST = 1800; // 장면을 바꿀 때 어두워지는 시간, 곡을 다시 틀기까지 쉬는 시간(밀리초)
export const PICTURES = 6; // 한 장면에 보이는 그림의 수
// 장면마다 서는 자리와 보는 곳
const view2 = (x, z, fx, fz) => Object.freeze({ x, z, face: Object.freeze({ x: fx, z: fz }) });
export const SCENES = Object.freeze({
  forest: view2(-8.5, -3.5, -9.5, 0), pond: view2(24.2, 17.5, 27.5, 18), sea: view2(14.5, 29.5, 15, 33), meadow: view2(36.5, -26.5, 36, -22), farm: view2(46, -33.2, 46, -36),
  orchard: view2(12.5, -45.5, 5, -46), dock: view2(DOCK.boat.stand.x, DOCK.boat.stand.z, DOCK.boat.x, DOCK.boat.z), wood: view2(-7, -14, -7, -18), deepwood: view2(60.5, -39.5, 60.5, -43), stage: view2(8.5, -30.5, 8.5, -34), home: view2(12, 16.5, 13, 20),
});
// 계절마다의 때와 날씨. 봄 아침에서 겨울 낮의 눈까지. 마무리는 밤이다
const MOODS = Object.freeze({ spring: { hour: 9, weather: 'clear' }, summer: { hour: 14, weather: 'clear' }, autumn: { hour: 17.8, weather: 'clear' }, winter: { hour: 12, weather: 'rain' } });
const lampSpot = (x, z, fromX, fromZ) => Object.freeze({ x, z, from: Object.freeze({ x: fromX, z: fromZ }) });
export const YEAR_SPOTS = Object.freeze({ dani: lampSpot(12.5, -19.5, 14.5, -17.5), haesol: lampSpot(8.5, -19.5, 6.5, -17.5), boreum: lampSpot(8.5, -21.5, 5.5, -23.5) });
export const YEAR_STYLE = `
  .life-panel[data-panel=year]{width:min(96vw,560px);max-width:none;margin:auto auto calc(env(safe-area-inset-bottom,0px) + 12px);padding:0;border:0;background:none;box-shadow:none;overflow:visible}
  .life-panel[data-panel=year]::backdrop{background:#2b1a0c00}
  .life-panel[data-panel=year]>p{display:none}
  .life-panel[data-panel=year] .life-close{position:absolute;right:8px;top:-48px;width:auto;min-height:44px;margin:0;padding:4px 16px 8px;font-size:14px;text-align:center}
  .life-panel[data-panel=year] .talk-box{min-height:150px;margin:0;padding:24px 36px 18px 20px}
  .life-panel[data-panel=year] .talk-next{display:block}
  .year-line{margin:0!important;font-size:16px!important;line-height:1.5;white-space:pre-line;word-break:keep-all;overflow-wrap:anywhere}
  .year-line+.year-line{margin-top:4px!important}
  .year-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:0 0 8px;padding:0;list-style:none}
  .year-row li{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:12px;line-height:1.25;text-align:center;word-break:keep-all}
  .life-panel .year-row :is(.market-art,.year-art){position:static;flex:none;display:block;width:100%;height:46px;margin:0}
  body:has(.life-panel[data-panel=year][open]) :is(.hint,.life-actions){visibility:hidden}
  .year-play{min-height:44px;min-width:72px}
  @media(max-height:480px) and (orientation:landscape){.life-panel[data-panel=year] .talk-box{min-height:112px;padding:20px 36px 10px 20px}.life-panel .year-row :is(.market-art,.year-art){height:36px}.year-line{font-size:15px!important}}
`;

export function createYear({ character, view, life, neighbors = () => null, ui, art, shelf, records, unread = () => false, seasonBook = () => null, storage, guest = false, calm = false, canUse = () => true, walk = () => {}, keep = () => null, muted = () => false, sound = null, haptics = null, fade = () => {}, now = () => new Date() }) {
  const none = { bookTab() {}, update() {}, choice: () => null, get playing() { return false; }, home: null };
  const book = guest ? null : createYearBook(storage), music = createKalimbaAudio();
  const style = el('style'); style.textContent = YEAR_STYLE; document.head.append(style);
  if (!book) { art.set({ state: 'dark', years: 0 }); return none; }
  let show = null, date = now, clock = 9, first = null, done = 0, told = false, leaving = null; // leaving: 끝난 뒤 어두워지는 동안 돌아갈 자리
  const today = () => kstSlot(date()).day;
  // 지난 해의 수와 돌등의 불. 기록을 읽어야 하므로 이따금만 다시 셈한다
  function look() {
    try { first = book.state.first || firstDay(records(), seasonBook()); } catch { first = null; }
    done = first ? yearsDone(first, today()) : 0; const seen = seenYears(book.state).length;
    art.set({ state: done && !seenOn(book.state, done) ? 'ready' : done || seen ? 'lit' : 'dark', years: seen });
  }
  const reload = () => { book.reload(); look(); };
  window.addEventListener('storage', (e) => { if (e.key === YEAR_KEY) reload(); });
  look();

  // ---- 장면 ----
  const later = (work) => { if (calm) { work(); return; } const mine = show; fade(true); setTimeout(() => { if (show !== mine || !mine.panel.open) return; work(); fade(false); }, FADE); }; // 그사이 그만두었으면 end 가 돌아온 뒤에 밝힌다. 창의 닫힘 알림은 늦게 올 수 있어 창이 열려 있는지도 본다
  function stand(area, mood) { const s = SCENES[area]; character.teleport(s.x, s.z); character.face(s.face.x, s.face.z); view.snapFocus(s.x, s.z); view.setMood(mood); }
  // 곡이 끝나면 조금 쉬었다 다시 튼다. 창을 닫거나 장면이 바뀌면 멈춘다
  function playTune(i) {
    const mine = show; if (show.tune === i) return; show.tune = i; clearTimeout(show.rest); const again = () => { if (show !== mine || mine.tune !== i || document.hidden) return; music.play(mine.tunes[i].notes, { onEnd: () => { mine.rest = setTimeout(again, REST); } }); }; again();
  }
  const pictureOf = (t) => {
    if (t.kind !== 'insect') return shelf.artOf(t.id);
    const e = el('span', null, 'year-art'), pic = document.createElement('canvas'); pic.width = 128; pic.height = 96; drawInsectPortrait(pic, t.id); e.setAttribute('aria-hidden', 'true');
    e.paint = (ctx, r) => { const w = Math.min(r.width, r.height * 4 / 3), h = w * 3 / 4; ctx.drawImage(pic, r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h); return { own: true }; };
    setTimeout(() => { e.dataset.ready = '1'; }, 700); return e; // 그림판을 늦게 읽었으면 한 번 더 그린다
  };
  // 그 계절에 남긴 것: 처음 만난 것의 그림, 지은 곡, 연 잔치
  function season(box, c) {
    if (c.seen.length) {
      const row = el('ul', null, 'year-row'), shown = c.seen.slice(0, PICTURES); for (const t of shown) { const li = el('li'); li.dataset.id = t.id; li.append(pictureOf(t), el('span', t.label)); row.append(li); }
      box.append(row, el('p', c.seen.length > PICTURES ? `처음 만난 것 ${c.seen.length}가지` : '처음 만났습니다.', 'year-line'));
    }
    const lines = []; if (c.songs.length) lines.push(`새로 지은 곡 ♪ ${c.songs.at(-1).title}${c.songs.length > 1 ? ` 외 ${c.songs.length - 1}곡` : ''}`); if (c.fest) lines.push(`${FEST_LABELS[c.fest.season]}를 열었습니다.`);
    if (!c.seen.length && !lines.length) lines.push('조용히 지나간 계절입니다.'); for (const text of lines) box.append(el('p', text, 'year-line'));
  }
  function draw() {
    const { page, list, words, box, title, next } = show, last = page === list.length + words.length; box.replaceChildren();
    if (page < list.length) { const c = list[page]; title.textContent = `${SEASON_LABELS[c.season]} · ${footprintDay(c.from)}`; season(box, c); }
    else if (!last) { const w = words[page - list.length]; title.textContent = NEIGHBORS[w.who].label; box.append(el('p', w.text, 'year-line')); }
    else { title.textContent = yearLabel(show.no); box.append(el('p', `${yearLabel(show.no)}를 함께 보냈습니다.\n내일도 이 마을에서 만나요.`, 'year-line')); if (show.note) box.append(el('p', show.note, 'year-line')); }
    show.panel.dataset.page = page; next.setAttribute('aria-label', last ? '마을로 돌아가기' : '다음'); show.close.textContent = last ? '마을로' : '그만 보기'; next.hidden = last;
    if (last) show.close.focus({ preventScroll: true }); else next.focus({ preventScroll: true });
  }
  function turn() {
    const { page, list, words } = show;
    if (page < list.length) { const c = list[page]; stand(c.area, { ...MOODS[c.season], season: c.season }); playTune(page); }
    else if (page === list.length) {
      const { x, z } = STONE_LAMP.stand; character.teleport(x, z); character.face(STONE_LAMP.x, STONE_LAMP.z); view.snapFocus(STONE_LAMP.x, STONE_LAMP.z + 1); view.setMood({ hour: 21.5, weather: 'clear', season: show.season });
      show.gathered = true; neighbors()?.gather({ spots: YEAR_SPOTS, face: { x: STONE_LAMP.x, z: STONE_LAMP.z } }); art.rise(lanternCount(list)); sound?.('chime'); playTune(page);
    } else if (page === list.length + words.length) { neighbors()?.cheer(true); character.wave(); haptics?.pulse([12, 40, 18], { ticks: 2 }); }
    draw();
  }
  async function forward() {
    if (!show || show.busy) return; const mine = show, { list, words } = mine; mine.busy = true; mine.page++;
    if (mine.page === list.length + words.length) {
      let r; const before = seenOn(book.state, mine.no); try { r = await book.see(mine.no, mine.day, unread() ? null : mine.first); /* 읽지 못한 기록이 있으면 첫날을 굳히지 않는다. 더 이른 흔적이 거기 있을 수 있다 */ } catch { r = { ok: false, reason: '돌아본 해를 저장하지 못했습니다' }; }
      mine.note = !r.ok ? r.reason : r.saved === false ? '이번 접속 동안만 남습니다.' : before ? '' : '돌등 곁에 돌을 하나 놓았습니다.'; look(); if (show !== mine) return;
    }
    const place = mine.page <= list.length, go = () => { if (show !== mine) return; turn(); mine.busy = false; }; if (place) later(go); else go();
  }
  function start(no) {
    if (show || leaving || !canUse()) return false;
    if (character.place !== 'yard') { ui.toast('집 밖에서 볼 수 있습니다.'); return false; }
    look(); if (!first || no > done || no < 1) return false;
    const panel = life.panel(yearLabel(no), '', 'year', '그만 보기'); if (!panel) return false;
    const dialog = panel.closest('dialog'), wrap = el('div', null, 'talk-box'), said = el('div'), box = el('div'), next = el('button', null, 'talk-next'), title = dialog.querySelector('h2'), all = records(), list = chapters(all, first, no); box.id = 'year-body'; said.setAttribute('aria-live', 'polite'); said.setAttribute('aria-atomic', 'true'); said.append(title, box); // 계절과 말하는 주민의 이름도 함께 읽는다
    next.type = 'button'; next.addEventListener('click', forward); wrap.append(said, next); panel.append(wrap);
    walk(); show = { no, first, day: today(), restore: keep(), list, words: farewell(list), tunes: tunesFor(list, VILLAGE_TUNES), page: 0, tune: -1, season: view.season, from: { x: character.pos.x, z: character.pos.z }, box, title, next, panel: dialog, close: dialog.querySelector('.life-close'), note: '', busy: true };
    music.setMuted(muted()); music.note(show.tunes[0].notes[0][1]); // 손가락으로 누른 이때 소리를 켜야 뒤의 곡이 들린다
    const mine = show; box.append(el('p', `${yearLabel(no)}를 돌아봅니다.`, 'year-line')); later(() => { if (show !== mine) return; turn(); mine.busy = false; }); return true;
  }
  function end() {
    if (!show) return; const { from, rest, gathered, restore } = show; show = null; clearTimeout(rest); music.stop();
    const back = () => { art.rise(0); if (gathered) neighbors()?.gather(null); view.setMood(null); character.teleport(from.x, from.z); view.snapFocus(from.x, from.z); restore?.(); };
    if (calm) back(); else { leaving = from; fade(true); setTimeout(() => { leaving = null; back(); fade(false); }, FADE); } look();
  }
  // 화면을 떠나면 곡만 멈춘다. 돌아오면 그 장면의 곡을 처음부터 튼다
  document.addEventListener('visibilitychange', () => { if (!show) return; if (document.hidden) { music.stop(); clearTimeout(show.rest); } else { const i = show.tune; show.tune = -1; if (i >= 0) playTune(i); } });

  function ask() {
    look(); if (done) { start(seenOn(book.state, done) ? done : oldestUnseen()); return; }
    ui.toast(first ? `네 계절을 지내면 돌등에 불이 켜집니다. ${left()}일 남았습니다.` : '네 계절을 지내면 돌등에 불이 켜집니다.');
  }
  const oldestUnseen = () => { for (let n = 1; n <= done; n++) if (!seenOn(book.state, n)) return n; return done; };
  const left = () => { for (let n = 1; n <= YEAR_DAYS; n++) if (yearsDone(first, new Date(Date.parse(`${today()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)) > 0) return n; return YEAR_DAYS; };
  // 수첩의 발자취 칸 아래: 지난 해들. close 는 수첩을 닫는 함수
  function bookTab(body, close) {
    body.querySelector('#year-log')?.remove(); reload(); if (!done) return;
    const box = el('div'), title = el('p', '지나온 해'), list = el('ul', null, 'log-list'), note = el('p', ''); box.id = 'year-log'; title.id = 'year-log-title'; list.setAttribute('aria-labelledby', title.id); note.setAttribute('role', 'status');
    for (let n = done; n >= 1 && n > done - 12; n--) {
      const li = el('li'), b = el('button', '돌아보기', 'year-play'), right = el('span'), on = seenOn(book.state, n); b.type = 'button'; b.setAttribute('aria-label', `${yearLabel(n)} 돌아보기`); li.dataset.year = n;
      b.addEventListener('click', () => { if (character.place !== 'yard') { note.textContent = '집 밖에서 볼 수 있습니다.'; return; } close?.(); start(n); });
      right.append(b); li.append(el('strong', yearLabel(n)), right, el('small', on ? `${footprintDay(on)}에 돌아봄` : '아직 돌아보지 않음')); list.append(li);
    }
    box.append(title, list, note); body.append(box);
  }
  const near = () => character.place === 'yard' && Math.hypot(character.pos.x - STONE_LAMP.x, character.pos.z - STONE_LAMP.z) < 2.3;
  function update(dt) {
    const { x, z } = character.pos; art.update(dt, character.place === 'yard' ? character.pos : null, view.viewSize, Math.abs(view.screenPoint(x, z, 1).y - view.screenPoint(x, z, 0).y) * 1.2);
    clock += dt; if (clock > 20) { clock = 0; if (!show) look(); }
    if (!told && !show && character.place === 'yard' && art.state === 'ready' && canUse() && document.getElementById('toast')?.hidden !== false && !document.querySelector('dialog[open]')) { told = true; ui.toast(`${yearLabel(oldestUnseen())}가 지났습니다. 광장의 돌등에 불이 켜졌습니다.`); }
    if (show) { music.setMuted(muted()); if (life.panelType !== 'year') end(); } // 그만 보기를 눌렀다
  }
  return {
    bookTab, update, start, choice: () => (show || !near() ? null : { label: done ? '한 해 돌아보기' : '돌등 보기', run: ask }), get playing() { return !!(show || leaving); },
    // 돌아보는 동안에도 저장하고 친구에게 보이는 자리는 시작한 자리다(장면의 자리가 아니다). 돌아보지 않으면 null
    get home() { return show?.from || leaving; }, store: { get state() { return book.state; } },
    // 자동 시험이 읽는다
    get show() { return show && { no: show.no, page: show.page, pages: show.list.length + show.words.length + 1, busy: show.busy, areas: show.list.map((c) => c.area), tune: show.tune, tunes: show.tunes.map((t) => t.title) }; },
    get music() { return music; }, get done() { return done; }, get first() { return first; }, setClock(fn) { date = fn || now; told = false; look(); },
  };
}
export const yearScenesFit = () => AREAS.every((a) => Object.hasOwn(SCENES, a));
