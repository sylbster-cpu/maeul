// 마을 주민과 만나는 흐름 (2026-12-23, 15단계). 주민이 때에 따라 나와 서성이고, 다가가면 손을 흔들고, 누르거나 단추로 이야기한다.
// 이야기 창에서 가진 것을 하나 건넬 수 있다. 규칙은 neighbors.js, 글은 neighbor-talk.js, 건넨 것의 셈은 농사·채집 기록(gifts.js)에 있다.
// 건네기는 주민 기록의 잠금 안에서 농사나 채집 기록의 명령(give) 하나로 적는다. 가진 수와 건넨 수가 같은 기록에 한 번에 적히므로 반만 적히지 않는다
import { NEIGHBORS, TALK_RADIUS, GIFT_ORDER, BONDS, giftKind, giftInfo, giftsOf, bondPoints, bondOf, loves, neighborPlace, talkedOn } from './neighbors.js';
import { NEIGHBOR_IDS, giftedOn } from './gifts.js';
import { COIN } from './market.js';
import { PARTS } from './parts.js';
import { speechPages, talkLine, giftLine, againLine, thanksLine, newsLine, inviteLine, storiesAt, andWith, josa } from './neighbor-talk.js';
import { createNeighborBook, withNeighborLock } from './neighbors-book.js';
import { createNeighborTargets, createNeighborFigure } from './neighbors-view.js';
import { drawNeighborTab } from './neighbors-ui.js';
import { careLeft } from './care.js';
import { isleLeft } from './isle.js';
import { woodLeft } from './wood.js';
import { huntLeft } from './hunt.js';
import { cropLeft, fishLeft, caughtFrom, plotGrowth } from './farming.js';
import { availableFound, placedFound, kstSlot } from './gathering.js';
import { nearCommonSolid } from './commons.js';
import { inWater } from './fishing.js';
import { INSECTS, bugOftenNow } from './village-life-rules.js';
import { phaseNow } from './daylight.js';
import { weatherNow } from './weather.js';
import { seasonNow } from './season.js';

const SHOW = 40, HIDE = 44; // 이만큼 가까우면 보이고, 이만큼 멀어지면 감춘다(화면 밖에서 나타나고 사라진다)
const GREET = 5, TAG = 10; // 손을 흔드는 거리, 이름표가 보이는 거리
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export function createNeighbors({ character, view, store, assets, ui, life, farm, gathering, fishing, care = null, dock = null, thicket = null, deepwood = null, storage, market = () => null, guest = false, canUse = () => true, outThen = () => {}, begin = () => {}, idle = () => true, songs = () => false, unseen = () => ({}), sound = null, haptics = null, tags = null, now: clock = () => new Date() }) {
  let now = clock;
  const book = createNeighborBook({ storage });
  const gifts = () => [farm?.store?.state?.gifts, gathering?.store?.state?.gifts, care?.store?.state?.gifts, dock?.store?.state?.gifts, thicket?.state?.gifts, deepwood?.state?.gifts];
  const reread = () => { for (const r of [farm, gathering, care, dock, thicket, deepwood]) r?.refreshFromStorage?.(); };
  const search = () => globalThis.location?.search || '';
  const when = () => { const at = now(); return { phase: phaseNow(search(), at), weather: weatherNow(search(), at), season: seasonNow(search(), at) }; };
  const today = () => kstSlot(now()).day;
  const itemsOf = (who) => giftsOf(who, ...gifts());
  const bond = (who) => bondOf(bondPoints(book.state, who, itemsOf(who)));

  if (guest) return { update() {}, action() {}, near: null, book, bookTab(body) { book.load(); drawNeighborTab(body, { state: book.state, gifts: gifts(), problem: book.problem }); }, subscribe() {} };

  const targets = createNeighborTargets(view.outside, NEIGHBOR_IDS);
  view.addLifeTargets(Object.values(targets));
  const people = Object.fromEntries(NEIGHBOR_IDS.map((who, i) => [who, { who, character: null, tag: null, shown: false, phase: null, at: { ...NEIGHBORS[who].spots.day[0] }, spot: 0, rest: 6 + i * 4, greeted: -Infinity }]));
  const listeners = new Set(), emit = () => { for (const fn of listeners) fn(); };
  let party = null; // 잔치에 모인 동안: { spots, face } (festival-play.js)
  let time = 0, phaseClock = 0, phase = when().phase, pending = null, talking = null, busy = false;

  const where = (p) => (p.character ? p.character.pos : p.at);
  const spotsOf = (p) => NEIGHBORS[p.who].spots[phase] || NEIGHBORS[p.who].spots.day;
  // 때가 바뀌면 그때의 자리로 간다. 보이는 동안에는 걸어가고, 보이지 않으면 바로 옮긴다
  function settle(p) {
    p.phase = phase; p.spot = 0; p.rest = 10 + Math.random() * 10;
    const to = spotsOf(p)[0]; p.at = { x: to.x, z: to.z };
    if (!p.character) return;
    if (p.shown && p.character.goTo(to.x, to.z) && !p.character.routeBlocked) return;
    p.leaving = false;
    p.character.teleport(to.x, to.z);
  }
  function show(p) {
    if (!p.character) {
      p.character = createNeighborFigure({ view, store, assets, who: p.who, at: p.at });
      if (tags) { p.tag = document.createElement('span'); p.tag.className = 'friend-tag'; p.tag.dataset.neighbor = p.who; p.tag.hidden = true; tags.append(p.tag); }
    }
    p.shown = true; p.character.figure.visible = true; targets[p.who].visible = true;
  }
  function hide(p) {
    p.shown = false; p.character.figure.visible = false;
    p.leaving = false; const to = spotsOf(p)[p.spot]; if (dist(p.character.pos, to) > 0.5) p.character.teleport(to.x, to.z); // 가던 곳, 있을 곳에 가 있는다
    targets[p.who].visible = false;
    if (p.tag) p.tag.hidden = true;
  }
  // 화면 밖이면 그리지 않는다(주민 하나가 삼각형 7,500개다). 그림자와 모자가 갑자기 끊기지 않게 넉넉히 본다
  function inSight(c) {
    const y = c.figure.position.y, a = view.screenPoint(c.pos.x, c.pos.z, y), b = view.screenPoint(c.pos.x, c.pos.z, y + 2), { width: w, height: h } = view.screen; // window.innerWidth 는 물을 때마다 배치를 다시 셈하게 한다
    return Math.max(a.x, b.x) > -90 && Math.min(a.x, b.x) < w + 90 && Math.max(a.y, b.y) > -90 && Math.min(a.y, b.y) < h + 90;
  }
  // 잔치에 모은다. plan = { spots: { 주민: { x, z, from } }, face: 바라볼 곳 }. 멀리 있던 주민은 들어오는 자리에서 걸어온다. null 이면 하던 곳으로 돌아간다
  function gather(plan) {
    party = plan; pending = null;
    for (const p of Object.values(people)) {
      p.leaving = !plan; if (!plan) { settle(p); continue; } // 잔치에서 돌아가는 주민은 내가 곁에 있어도 멈추지 않는다
      const { x, z, from } = plan.spots[p.who], far = dist(where(p), { x, z }) > 14; p.at = far ? { x: from.x, z: from.z } : { ...where(p) };
      if (!p.character) show(p); else { if (!p.shown) show(p); if (far) p.character.teleport(from.x, from.z); }
      p.character.goTo(x, z); if (p.character.routeBlocked) p.character.teleport(x, z);
    }
  }
  // 잔치에서 박수를 친다. all 이면 모두가 손을 흔든다
  let turnToClap = 0;
  function cheer(all = false) { const list = Object.values(people).filter((p) => p.shown && !p.character.walking); if (!list.length) return; if (all) for (const p of list) p.character.wave(); else list[turnToClap++ % list.length].character.clap(); }
  const held = (p) => talking === p.who || pending?.who === p.who;

  // ---- 다가가기 ----
  // 주민 곁(1.3칸)의 빈자리. 화면에서 나란히 보이는 왼쪽과 오른쪽 가운데 가까운 곳을 먼저 고른다(앞에 서면 내 몸이 주민을 가린다)
  function beside(p) {
    const c = where(p), me = character.pos, f = view.basis().forward, side = Math.atan2(-f.z, f.x);
    const start = Math.sin(side) * (me.x - c.x) + Math.cos(side) * (me.z - c.z) >= 0 ? side : side + Math.PI;
    for (const turn of [0, 0.5, -0.5, Math.PI, Math.PI + 0.5, Math.PI - 0.5, 1.2, -1.2]) {
      const at = { x: c.x + Math.sin(start + turn) * 1.3, z: c.z + Math.cos(start + turn) * 1.3 };
      if (!nearCommonSolid(at.x, at.z, 0.4) && !inWater(at.x, at.z, 0.4)) return at;
    }
    return { x: c.x, z: c.z };
  }
  const usable = () => canUse() && character.place === 'yard';
  // 주민을 눌렀거나 수첩에서 찾아가기를 눌렀다
  function visit(who) {
    const p = people[who];
    if (!p) return;
    // 집 안에서 골랐으면 밖으로 나간 뒤 찾아간다(마을 안내와 같다)
    if (character.place !== 'yard' && canUse()) { outThen(() => visit(who)); return; }
    if (!usable()) return;
    const here = dist(character.pos, where(p)) < TALK_RADIUS && !character.walking;
    begin();
    if (here) { open(who); return; }
    p.character?.stop();
    const at = beside(p), moved = character.goTo(at.x, at.z);
    if (!moved && !character.routeBlocked && dist(character.pos, where(p)) < TALK_RADIUS) { open(who); return; }
    if (character.routeBlocked || !moved) { pending = null; ui.toast('그곳까지 이어진 길을 찾지 못했습니다', 'error'); return; }
    pending = { who, dest: character.destination };
    view.showMarker?.(at.x, at.z);
  }
  function action(key) { visit(key.split(':')[2]); }
  function follow() {
    if (!pending) return;
    if (character.place !== 'yard' || character.seated) { pending = null; return; }
    if (!canUse()) return; // 숲길을 나오며 화면이 잠깐 어두워지는 동안에는 기다린다
    if (character.walking) { // 다른 곳을 눌러 걸으면 그만둔다
      const d = character.destination;
      if (!d || !pending.dest || dist(d, pending.dest) > 0.05) pending = null;
      return;
    }
    // 닿기 전에 멈췄거나(다른 것을 시작했다) 그사이 다른 창을 열었으면 이야기를 열지 않는다
    const { who, dest } = pending; pending = null;
    if (!dest || dist(character.pos, dest) > 0.3 || !idle()) return;
    if (dist(character.pos, where(people[who])) < TALK_RADIUS) open(who);
  }

  // ---- 이야기 ----
  const el = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  const btn = (text, note, run) => { const b = el('button', text); b.type = 'button'; if (note) b.append(el('small', note)); b.addEventListener('click', run); return b; };
  // 해 본 생활. 주민의 말에 섞인다
  function seen() {
    const has = (map) => Object.keys(map || {}).length > 0;
    let played = false; try { played = !!songs(); } catch { /* 음악 기록을 읽지 못하면 말하지 않을 뿐이다 */ }
    return { crops: has(farm?.store?.state?.crops), fish: has(fishing?.store?.state?.log), found: has(gathering?.store?.state?.log), insects: has(life?.book?.entries), songs: played };
  }
  function news(who) {
    if (bond(who) < 2) return '';
    const at = when(), ms = now().getTime();
    const insect = INSECTS.find((s) => life?.book?.entries?.[s.id] && bugOftenNow(s.id, at.phase, at.weather))?.label || '';
    return newsLine(who, { fish: fishing?.todayLabel?.('sea') || '', ripe: (farm?.store?.state?.plots || []).filter((plot) => plotGrowth(plot, ms)?.ripe).length, insect });
  }
  const caught = () => caughtFrom(fishing?.store?.state?.log);
  // 지금 건넬 수 있는 것: [{ id, have }]
  function giftables() {
    const farmState = farm?.store?.state, found = availableFound(store.state, gathering?.store?.state), fish = caught();
    return GIFT_ORDER.map((id) => { const kind = giftKind(id); return { id, have: kind === 'found' ? found[id] : kind === 'care' ? careLeft(care?.store?.state, id) : kind === 'isle' ? (dock?.store ? isleLeft(dock.store.state, id) : 0) : kind === 'wood' ? (thicket?.state ? woodLeft(thicket.state, id) : 0) : kind === 'hunt' ? (deepwood?.state ? huntLeft(deepwood.state, id) : 0) : !farmState ? 0 : kind === 'crop' ? cropLeft(farmState, id) : fishLeft(farmState, fish, id) }; }).filter((g) => g.have >= 1);
  }
  const giftedToday = (who) => gifts().some((g) => giftedOn(g, who, today()));

  let tapped = null, wired = false; // 이야기 창(하나를 돌려 쓴다)을 누른 것을 지금 이야기에 건넨다
  async function open(who) {
    const p = people[who], label = NEIGHBORS[who].label;
    if (talking || !usable() || !p.character) return;
    const body = life.panel(label, '', 'neighbor', '그만 이야기하기'); if (!body) return;
    talking = who; pending = null;
    p.character.stop(); character.face(p.character.pos.x, p.character.pos.z);
    const line = body.previousElementSibling; line.id = 'neighbor-line'; line.setAttribute('aria-live', 'polite');
    const status = el('p'), choices = el('div'); status.id = 'neighbor-status'; status.setAttribute('role', 'status'); choices.id = 'neighbor-choices';
    // 말하는 상자(이름표, 말, 넘기는 표시)는 아래에, 고를 것은 그 위 오른쪽에 둔다
    const dialog = body.closest('dialog'), box = el('div'), next = el('button'); box.className = 'talk-box'; next.className = 'talk-next'; next.type = 'button'; next.setAttribute('aria-label', '다음'); next.setAttribute('aria-describedby', 'neighbor-line');
    const closer = dialog.querySelector('.life-close'); body.append(choices, closer); body.className = 'talk-choices'; box.append(dialog.querySelector('h2'), line, status, next); dialog.append(body, box);
    // 말은 한 번에 읽을 만큼씩 보인다. 어디를 눌러도 넘어가고, 다 말하면 고를 것이 나온다
    // 상태 글은 말이 끝난 뒤에 적는다(말하는 동안에는 보이지 않아, 그때 적으면 화면을 읽어 주는 기능이 알리지 못한다)
    let pages = [], quiet = 0, held = '';
    const tell = (text) => { held = text; if (!dialog.hasAttribute('data-speaking')) status.textContent = text; };
    // 화면이 바뀐 뒤 잠깐은 손가락을 받지 않는다. 잇달아 누른 손가락이 첫 말을 건너뛰거나 막 나온 단추로 물건을 건네지 않게 한다
    const hush = (ms = 350) => { quiet = Math.max(quiet, performance.now() + ms); };
    function turn() {
      line.textContent = pages.shift() || '';
      const more = pages.length > 0; dialog.toggleAttribute('data-speaking', more);
      hush(more ? 220 : 350);
      if (more) { status.textContent = ''; next.focus({ preventScroll: true }); } else { status.textContent = held; refocus(true); }
    }
    const speak = (text) => { pages = speechPages(text); turn(); hush(); };
    // 말하는 동안 누르면 넘어간다(자판으로 누른 것은 detail 이 0 이라 늘 받는다)
    tapped = (e) => {
      if (!alive()) return;
      if (e.detail && performance.now() < quiet) { e.stopPropagation(); return; }
      if (dialog.hasAttribute('data-speaking')) { e.stopPropagation(); turn(); }
    };
    if (!wired) { wired = true; dialog.addEventListener('click', (e) => tapped?.(e), true); }
    // 창이 닫히거나 다른 창으로 바뀌었으면 늦게 온 결과를 그리지 않는다
    const alive = () => talking === who && choices.isConnected;
    const met = !!book.state.met[who] || Object.keys(itemsOf(who)).length > 0, was = bond(who);
    const context = { day: today(), now: when(), seen: seen(), news: news(who), invite: inviteLine(who, today(), unseen()), met };
    let nth = 0;
    speak(talkLine(who, { ...context, nth }));
    if (!talkedOn(book.state, who, context.day)) p.character.wave();
    const bondText = () => `${andWith(label)} ${BONDS[bond(who)].label}입니다.`;
    // 사이가 달라졌으면 알리고, 새로 들을 이야기를 꺼낸다
    let story = null;
    function grew(before, text) {
      const at = bond(who);
      if (at > before && at >= 2) { story = storiesAt(who, at).at(-1); sound?.('find'); tell(`${andWith(label)} ${josa(BONDS[at].label, '이', '가')} 되었습니다.`); }
      else tell(text);
    }
    // 누른 단추가 다시 그려져 사라졌으면 첫 단추로 초점을 옮긴다(창 밖으로 떨어지지 않게)
    function refocus(always = false) { const at = document.activeElement; if (always || !at || at === document.body || at === dialog || !at.isConnected || at.disabled) choices.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }
    function menu() {
      const given = giftedToday(who), have = giftables().length;
      const kids = [];
      if (story) kids.push(btn(`${label}의 이야기 듣기`, story[0], () => { const [, text] = story; story = null; speak(text); tell('수첩의 이웃 칸에서 다시 읽을 수 있습니다.'); menu(); }));
      // 가까워진 주민의 답례(market.js THANKS). 받을 것이 있을 때만 보이고, 무엇인지는 받아야 안다
      if (market()?.thanks(who, bond(who))) { const b = btn('답례 받기', null, thank); b.dataset.act = 'thanks'; kids.push(b); }
      kids.push(btn('이야기 더 하기', null, () => { nth++; speak(talkLine(who, { ...context, nth })); tell(bondText()); }));
      const g = btn('가진 것 건네기', given ? '오늘은 이미 건넸습니다' : have ? '하루에 하나' : '아직 가진 것이 없습니다', choose);
      g.disabled = given || !have; g.dataset.act = 'gift'; kids.push(g);
      choices.className = ''; choices.replaceChildren(...kids); hush(); refocus();
    }
    function choose() {
      const kids = giftables().map(({ id, have }) => { const b = btn(giftInfo(id).label, `가진 것 ${have}${giftInfo(id).unit}`, () => give(id)); b.dataset.gift = id; return b; });
      const back = btn('건네지 않기', null, () => { tell(bondText()); menu(); }); back.dataset.act = 'back';
      tell('건넨 것은 돌려받지 않습니다.'); hush();
      choices.className = 'life-grid'; choices.replaceChildren(...kids, back); refocus();
    }
    async function thank() {
      if (busy) return;
      busy = true; for (const b of choices.querySelectorAll('button')) b.disabled = true;
      let r, ready = null;
      try { r = await withNeighborLock(async () => { reread(); const at = bond(who); ready = market()?.thanks(who, at); return ready ? market().thank(who, at) : { ok: false, reason: '이미 받았습니다' }; }); } catch { r = { ok: false, reason: '받은 것을 저장하지 못했습니다. 다시 해 주세요' }; }
      busy = false; emit();
      if (r.ok) { p.character.bow(); character.bow?.(); haptics?.pulse(8); sound?.('find'); }
      if (!alive()) { if (!r.ok) ui.toast(r.reason, 'error'); return; }
      if (r.ok) {
        speak(thanksLine(who, ready.step));
        tell(`${ready.item ? `${josa(PARTS[ready.item].label, '을', '를')} 받았습니다. 꾸미기의 소품에 있습니다.` : `${COIN} ${ready.coins}개를 받았습니다.`}${r.saved === false ? ' 이 브라우저에서는 저장되지 않아 이번 접속 동안만 남습니다.' : ''}`);
      } else tell(r.reason);
      menu();
    }
    async function give(id) {
      if (busy) return;
      busy = true; for (const b of choices.querySelectorAll('button')) b.disabled = true;
      const before = bond(who);
      let r; try { r = await handOver(who, id); } catch { r = { ok: false, reason: '건넨 것을 저장하지 못했습니다. 다시 해 주세요' }; }
      busy = false; emit();
      if (r.ok) { p.character.bow(); character.bow?.(); haptics?.pulse(8); if (bond(who) <= before || bond(who) < 2) sound?.('pick'); }
      if (!alive()) { if (!r.ok) ui.toast(r.reason, 'error'); return; }
      if (r.ok) {
        speak(giftLine(who, id));
        grew(before, `${giftInfo(id).label} 하나를 건넸습니다. ${loves(who, id) ? '무척 기뻐합니다.' : '조금 더 가까워졌습니다.'}${r.saved === false ? ' 이 브라우저에서는 저장되지 않아 이번 접속 동안만 남습니다.' : ''}`);
      } else { if (r.again) speak(againLine(who)); tell(r.reason); }
      menu();
    }
    tell(bondText()); menu();
    const r = await book.talk(who, context.day).catch(() => ({ fresh: false, saved: false }));
    emit();
    if (!alive()) return;
    grew(was, r.fresh ? (met ? '오늘 처음 나눈 이야기입니다. 조금 더 가까워졌습니다.' : `${andWith(label)} 인사를 나누었습니다.`) : bondText());
    if (!r.saved && storage) tell(`${held} 이웃 기록을 저장하지 못해 이번 접속 동안만 남습니다.`);
    if (story) menu();
  }
  // 하나를 건넨다. 주민 기록의 잠금 안에서 두 기록을 다시 읽어 오늘 이미 건넸는지 보고, 가진 것이 적힌 기록에 명령 하나를 적는다.
  // 잠금의 차례는 늘 주민 → 농사나 채집이다(서로 기다리다 멈추지 않는다)
  function handOver(who, id) {
    return withNeighborLock(async () => {
      reread();
      const day = today();
      if (giftedToday(who)) return { ok: false, again: true, reason: '오늘은 이미 건넸습니다' };
      const kind = giftKind(id);
      if (kind === 'isle') return dock.give({ type: 'give', who, id, day });
      if (kind === 'wood') return thicket.give({ type: 'give', who, id, day });
      if (kind === 'hunt') return deepwood.give({ type: 'give', who, id, day });
      if (kind === 'care') return care.give({ type: 'give', who, id, day });
      if (kind === 'found') return gathering.give({ type: 'give', who, id, day, placed: placedFound(store.state) });
      return farm.give(kind === 'fish' ? { type: 'give', who, id, day, caught: caught() } : { type: 'give', who, id, day });
    });
  }

  // ---- 화면마다 ----
  let nearest = null;
  function update(dt) {
    time += dt; phaseClock += dt;
    if (phaseClock > 5) { phaseClock = 0; phase = when().phase; }
    if (talking && life.panelType !== 'neighbor') { talking = null; emit(); }
    const outdoors = character.place === 'yard', me = character.pos;
    follow();
    nearest = null; let nearD = TALK_RADIUS, built = false;
    for (const p of Object.values(people)) {
      if (p.phase !== phase && !held(p) && !party) settle(p);
      const d = dist(me, where(p));
      // 한 화면에 한 사람씩만 새로 만든다
      if (!p.shown && outdoors && d < SHOW && (p.character || !built)) { if (!p.character) built = true; show(p); }
      else if (p.shown && d > HIDE) hide(p);
      if (!p.shown) continue;
      const c = p.character;
      if (outdoors) {
        const close = d < 3.4;
        if (party) { if (!c.walking) c.face(party.face.x, party.face.z); }
        else if (!c.walking && !held(p) && !close) {
          p.rest -= dt;
          if (p.rest <= 0) { p.rest = 14 + Math.random() * 18; p.spot = 1 - p.spot; const to = spotsOf(p)[p.spot]; c.goTo(to.x, to.z); }
        }
        // 다가오면 멈춰 돌아보고, 한동안 만에 만났으면 손을 흔든다
        if (!party && d < GREET && !c.walking && time - p.greeted > 90) { p.greeted = time; c.wave(); }
        if (p.leaving && !c.walking) p.leaving = false;
        if (!party && !p.leaving && close && c.walking && !character.walking) c.stop();
        if (!party && (close || held(p)) && !c.walking) {
          const want = Math.atan2(me.x - c.pos.x, me.z - c.pos.z), at = turnTo(c.figure.rotation.y, want, Math.min(1, dt * 6));
          if (d > 0.05) c.face(c.pos.x + Math.sin(at), c.pos.z + Math.cos(at));
        }
        c.update(dt, null);
        c.figure.visible = inSight(c);
        targets[p.who].position.set(c.pos.x, 0, c.pos.z);
        if (d < nearD) { nearD = d; nearest = p.who; }
      }
    }
  }
  // 이름표. 카메라가 움직인 뒤에 놓는다(main.js 의 view.update 뒤)
  function placeTags() {
    if (!tags) return;
    let box = null;
    for (const p of Object.values(people)) {
      if (!p.tag) continue;
      const c = p.character, on = p.shown && !party && c.figure.visible && character.place === 'yard' && dist(character.pos, c.pos) < TAG;
      if (p.tag.hidden !== !on) p.tag.hidden = !on;
      if (!on) continue;
      const name = book.state.met[p.who] ? NEIGHBORS[p.who].label : '주민'; if (p.tag.textContent !== name) p.tag.textContent = name;
      box ||= tags.getBoundingClientRect();
      const s = view.screenPoint(c.pos.x, c.pos.z, c.figure.position.y + 2.35);
      p.tag.style.transform = `translate(${(s.x - box.left).toFixed(1)}px,${(s.y - box.top).toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
  return {
    update, placeTags, action, visit, book, gather, cheer,
    // 곁에 있어 이야기할 수 있는 주민(village-life.js 의 단추 줄)
    get near() { return nearest && !party && !talking && !character.walking && !character.seated ? { who: nearest, label: book.state.met[nearest] ? `${andWith(NEIGHBORS[nearest].label)} 이야기하기` : '주민과 이야기하기', run: () => open(nearest) } : null; },
    bookTab(body, close) {
      if (!talking) book.load();
      const places = Object.fromEntries(NEIGHBOR_IDS.map((who) => [who, neighborPlace(who, phase)]));
      drawNeighborTab(body, { state: book.state, gifts: gifts(), places: guest && character.place !== 'yard' ? null : places, visit: (who) => { close?.(); visit(who); }, problem: book.problem });
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // 자동 시험이 읽고 옮긴다
    get people() { return Object.values(people).map((p) => ({ who: p.who, shown: p.shown, drawn: p.shown && p.character.figure.visible, walking: !!p.character?.walking, phase: p.phase, pos: { ...where(p) }, tag: p.tag && !p.tag.hidden ? p.tag.textContent : null, wave: p.character?.waveAmount || 0 })); },
    get talking() { return talking; }, get pending() { return pending?.who ?? null; }, bond, giftables, handOver,
    setClock(fn) { now = fn || clock; phase = when().phase; },
  };
}
