// 농원을 돌보는 흐름(2026-12-24, 16단계). 나무, 벌통 자리, 양을 누르면 그 앞으로 걸어가고, 앞에 서면 할 수 있는 일이 단추로 나온다. 가까이 멈춰 서기만 해도 나온다.
// 기록은 care.js 의 명령으로만 바꾸고 다른 기록과 다른 열쇠(maeul:care)에 둔다. 그림은 건네받은 art(care-view.js)가 그린다. three.js 를 부르지 않는다
import { recordCommand } from './records.js';
import { TREE_SPOTS, HIVE_SPOTS, HIVE_ORDER, SHEEP, APPLE, HONEY, WOOL, YIELDS, YIELD_ORDER, CARE_MAKES, CARE_MAKE_ORDER, CARE_KEY, beesAt, treeGrowth, hiveGrowth, sheepGrowth, careSpend, gotCount, careLeft, careMade, careSold, careNeeds, careCostText, careMakeCheck, settleClock, createCareState, createCareStore, createCareSaver } from './care.js';
import { giftCount } from './gifts.js';
import { kstSlot } from './gathering.js';
import { seasonNow } from './season.js';
import { areaAt, nearCommonSolid } from './commons.js';
import { leftText } from './farming-ui.js';
import { josa } from './neighbor-talk.js';
import { openBrush } from './brush-ui.js';

const EDGE = 0.9; // 나무와 벌통은 가운데까지의 거리에서 이만큼을 뺀다. 서는 자리가 아니어도 곁이면 어느 쪽에서나 단추가 나온다
const REACH = 0.9, LEAVE = 1.6, SHEEP_REACH = 1.85, GUARD = 350; // 서는 자리에 닿은 거리, 고른 것을 푸는 거리, 양 곁, 하나를 거둔 뒤 손가락을 받지 않는 시간(밀리초)
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

export function createCare({ character, view, input, ui, art, storage, guest = false, calm = false, panel = () => null, closePanel = () => {}, tones = [], canUse = () => true, idle = () => true, sound = null, haptics = null, now: clock = () => new Date() }) {
  let now = clock;
  const saver = createCareSaver(storage), first = saver.load(), store = createCareStore(first?.ok ? first.state : createCareState());
  const loadProblem = first?.newer ? '더 새로운 판에서 저장한 농원 기록이 있어, 이 화면에서는 농원 기록을 저장하지 않습니다. 새로 고쳐 주세요'
    : first && !first.ok ? `${first.reason}. 새 기록으로 시작합니다` : first?.dropped ? `농원 기록 가운데 ${first.dropped}개는 맞지 않아 빼고 불러왔습니다` : '';
  const ms = () => now().getTime(), today = () => kstSlot(now()).day, season = () => seasonNow(globalThis.location?.search || '', now());
  // 양은 제 자리 셋을 돌아다닌다. 고른 양과 곁에 온 양은 멈춰 주인공을 본다
  const flock = SHEEP.map((s, i) => ({ x: s.spots[0].x, z: s.spots[0].z, spot: 0, rest: 3 + i * 4, face: i * 2, walking: false }));

  let hiveSeason = 'summer';
  function ready() {
    const at = ms(), s = store.state, hive = hiveGrowth(s, at, season());
    return [...TREE_SPOTS.flatMap((_, i) => (treeGrowth(s, i, at).count ? [`tree:${i}`] : [])), ...(hive.ready ? [`hive:${hive.spot}`] : []), ...SHEEP.flatMap((_, i) => (sheepGrowth(s, i, at, today()).ready ? [`sheep:${i}`] : []))];
  }
  function show() {
    const at = ms(), day = today(), s = guest ? createCareState() : store.state, when = season(), trees = TREE_SPOTS.map((_, i) => treeGrowth(s, i, at)), hive = hiveGrowth(s, at, when), sheep = SHEEP.map((_, i) => sheepGrowth(s, i, at, day)); hiveSeason = when;
    art.setState({ stages: trees.map((t) => t.stage), hiveAt: hive.spot, beeCounts: Object.fromEntries(HIVE_ORDER.map((id) => [id, beesAt(id, when) + (id === hive.spot ? 1 : 0)])),
      fluffs: sheep.map((x) => (x.ready ? Math.min(3, x.count) : 0)), readyNow: guest ? [] : ready() });
  }
  const camSide = () => { const f = view.basis().forward, k = Math.hypot(f.x, f.z) || 1; return { x: -f.x / k, z: -f.z / k }; };
  let time = 0, drawT = 9;
  function roam(dt, held) {
    flock.forEach((f, i) => {
      const spots = SHEEP[i].spots, me = character.pos, close = character.place === 'yard' && dist(f, me) < 1.9;
      f.walking = false;
      if (held === i || close) { if (character.place === 'yard') f.face += Math.atan2(Math.sin(Math.atan2(me.x - f.x, me.z - f.z) - f.face), Math.cos(Math.atan2(me.x - f.x, me.z - f.z) - f.face)) * Math.min(1, dt * 5); f.rest = Math.max(f.rest, 2); }
      else if (f.rest > 0) { f.rest -= dt; if (f.rest <= 0) f.spot = (f.spot + 1) % spots.length; }
      else {
        const to = spots[f.spot], d = dist(f, to), step = Math.min(d, dt * 0.55);
        const nx = f.x + (to.x - f.x) / (d || 1) * step, nz = f.z + (to.z - f.z) / (d || 1) * step, meet = flock.some((o, k) => k !== i && Math.hypot(o.x - nx, o.z - nz) < Math.min(1.3, dist(o, f)));
        if (d < 0.05) f.rest = 6 + ((f.spot * 5 + i * 3) % 7); else if (meet) f.rest = 3; else { // 다른 양에게 바짝 다가가게 되면 잠깐 쉬었다가 다음 자리로 간다
          f.x += (to.x - f.x) / d * step; f.z += (to.z - f.z) / d * step; f.face = Math.atan2(to.x - f.x, to.z - f.z); f.walking = true;
        }
      }
      art.setSheep(i, f.x, f.z, f.face, f.walking, time);
    });
  }
  // 수첩의 농사 칸 아래에 이어 적는다. 거두어 본 것만 적는다(종류가 몇인지, 벌이 어디를 좋아하는지는 알리지 않는다)
  // 지금 거둘 것과 다음에 거둘 때까지 남은 시간. 농원까지 가 보지 않아도 알 수 있게 한다(2026-12-27)
  function soonText(s, id) {
    const at = ms(), rows = id === 'apple' ? TREE_SPOTS.map((_, i) => { const g = treeGrowth(s, i, at); return { n: g.count, left: g.left }; }) : id === 'honey' ? [hiveGrowth(s, at, season())].map((g) => ({ n: g.count, left: g.left })) : SHEEP.map((_, i) => { const g = sheepGrowth(s, i, at, today()); return { n: g.ready ? g.count : 0, left: g.left }; });
    const n = rows.reduce((sum, r) => sum + r.n, 0), wait = rows.filter((r) => !r.n).map((r) => r.left);
    return n ? `지금 ${n}${YIELDS[id].unit} 거둘 수 있습니다` : `${leftText(Math.min(...wait))} 뒤에 거둡니다`;
  }
  function bookTab(body) {
    const latest = saver.load(), s = latest?.ok ? latest.state : store.state, seen = YIELD_ORDER.filter((id) => gotCount(s, id)); if (!seen.length) return;
    const title = el('p', '농원 · 광장 북쪽에 있습니다'), list = el('ul', null, 'log-list'); title.id = 'care-title'; list.id = 'care-list'; list.setAttribute('aria-labelledby', title.id);
    for (const id of seen) {
      const { label, unit } = YIELDS[id], li = el('li'), used = careSpend(s.made)[id] || 0, given = giftCount(s.gifts, id), sold = careSold(s, id); li.dataset.kind = id;
      li.append(el('strong', label), el('span', `가진 것 ${careLeft(s, id)}${unit}`), el('small', soonText(s, id)), el('small', [`거둔 것 ${gotCount(s, id)}${unit}`, used && `만드는 데 쓴 것 ${used}${unit}`, given && `건넨 것 ${given}${unit}`, sold && `판 것 ${sold}${unit}`].filter(Boolean).join(' · '))); list.append(li);
    }
    for (const id of CARE_MAKE_ORDER.filter((x) => careMade(s, x))) { const li = el('li'); li.dataset.made = id; li.append(el('strong', CARE_MAKES[id].label), el('span', `만든 것 ${careMade(s, id)}개`)); list.append(li); }
    body.append(title, list);
  }
  show();
  // 친구 집을 구경하는 동안에는 처음 모습의 농원만 보이고 돌보지 않는다(내 농원은 내 마을에 있다)
  if (guest) return { store, loadProblem, update(dt) { time += dt; roam(dt, null); art.update(time, dt, character.place === 'yard' ? character.pos : null, camSide(), view.viewSize); }, action() {}, bookTab, goods: null, subscribe() { return () => {}; }, get focused() { return false; } };

  const listeners = new Set(), emit = () => { for (const fn of listeners) fn(); };
  let selected = null, intent = false, dest = null, busy = false, brushing = false, guard = 0, sign = null;
  const redraw = () => { show(); sign = null; emit(); };
  store.subscribe(redraw);
  // 다른 탭이 저장한 기록을 먼저 읽고 명령을 더한다(농사 기록과 같다). 저장소가 있는데 쓰지 못했으면 명령 전으로 되돌린다
  // cmd: 명령, 또는 막 읽은 기록을 보고 명령을 만드는 함수
  const WHY = { newer: '더 새로운 판의 농원 기록이 있어 저장하지 못했습니다. 새로 고쳐 주세요', full: '농원 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요', read: '농원 기록을 읽지 못해 저장하지 않았습니다. 새로 고쳐 주세요' };
  const record = (cmd) => recordCommand({ key: CARE_KEY, saver, store }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : { ok: false, reason: WHY[r.why] }));
  const reload = () => { const latest = saver.load(); if (latest?.ok) store.replace(latest.state); };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => { if (e.key === CARE_KEY) reload(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) reload(); });
  }
  const unsaved = (r) => (r.saved === false ? ' (이번 접속 동안만 남습니다)' : '');
  // 하나를 하고 알린다. text: 되었을 때의 글(전의 기록을 받는다)
  async function act(cmd, text) {
    if (busy || !canUse() || performance.now() < guard) return false;
    busy = true; const before = store.state, r = await record(cmd); busy = false; guard = performance.now() + GUARD;
    if (r.ok) { character.bow?.(); haptics?.pulse(10); sound?.(YIELD_ORDER.some((id) => !gotCount(before, id) && gotCount(store.state, id)) ? 'find' : 'pick'); ui.toast(text(before) + unsaved(r)); } else ui.toast(r.reason, 'error');
    redraw(); return r.ok;
  }
  const gained = (id, verb) => (before) => { const { label, unit } = YIELDS[id], n = gotCount(store.state, id) - gotCount(before, id); return `${label} ${n}${unit}${unit === '개' || unit === '뭉치' ? '를' : '을'} ${verb}.${gotCount(before, id) ? '' : ' 광장 작업대에서 쓸 수 있습니다.'}`; };
  const pick = (tree) => act({ type: 'pickApple', tree, at: ms(), day: today() }, gained('apple', '땄습니다'));
  const honey = () => act({ type: 'takeHoney', at: ms(), day: today(), season: season() }, gained('honey', '떴습니다'));
  const move = (spot) => act({ type: 'moveHive', spot, at: ms() }, () => `벌통을 옮겼습니다. ${HIVE_SPOTS[spot].label}입니다.`);
  const shear = (sheep) => act({ type: 'shear', sheep, at: ms(), day: today() }, gained('wool', '깎았습니다'));
  function brush(sheep) {
    if (busy || !canUse() || performance.now() < guard) return;
    const name = SHEEP[sheep].label, full = store.state.sheep[sheep].brushed >= WOOL.brushMax, body = panel(`${name} 빗기`, '', 'brush', '나가기'); if (!body) return;
    brushing = true; sign = null;
    openBrush({ body, name, tone: tones[sheep], short: !sheepGrowth(store.state, sheep, ms(), today()).ready, calm, sound, haptics, onDone: async () => {
      const r = await record({ type: 'brush', sheep, day: today() }); redraw();
      setTimeout(() => { if (body.isConnected) closePanel(); ui.toast(r.ok ? `${full ? `${name}, 기분이 좋아 보입니다.` : `${name}의 털이 더 풍성해집니다.`}${unsaved(r)}` : r.reason, r.ok ? undefined : 'error'); }, calm ? 200 : 800);
    } });
  }

  // ---- 고르기와 다가가기 ----
  const known = (key) => { const [kind, id] = key.split(':'); return kind === 'tree' ? !!TREE_SPOTS[id] : kind === 'hive' ? HIVE_ORDER.includes(id) : kind === 'sheep' && !!SHEEP[id]; };
  const placeOf = (key) => { const [kind, id] = key.split(':'); return kind === 'tree' ? TREE_SPOTS[id] : kind === 'hive' ? HIVE_SPOTS[id] : flock[id]; };
  // 그 앞에 서 있는가. 양은 움직이므로 몸까지의 거리로 본다
  const gap = (key) => (key.startsWith('sheep') ? dist(character.pos, placeOf(key)) - (SHEEP_REACH - REACH) : Math.min(dist(character.pos, placeOf(key).stand), dist(character.pos, placeOf(key)) - EDGE));
  // 양 곁의 설 자리: 화면에서 나란히 보이는 옆을 먼저 고른다(앞에 서면 몸이 양을 가린다)
  function beside(p) {
    const c = camSide(), me = character.pos, side = Math.atan2(c.z, -c.x), start = Math.sin(side) * (me.x - p.x) + Math.cos(side) * (me.z - p.z) >= 0 ? side : side + Math.PI;
    for (const turn of [0, 0.5, -0.5, Math.PI, 1.2, -1.2]) { const to = { x: p.x + Math.sin(start + turn) * 1.35, z: p.z + Math.cos(start + turn) * 1.35 }; if (areaAt(to.x, to.z) === 'orchard' && !nearCommonSolid(to.x, to.z, 0.4)) return to; }
    return { x: p.x, z: p.z };
  }
  const pickKey = (key) => { selected = key; art.select(key); sign = null; };
  function action(special) {
    const key = special.slice(5); if (!canUse() || character.place !== 'yard' || !known(key)) return;
    pickKey(key);
    if (gap(key) < REACH && !character.walking) { character.face?.(placeOf(key).x, placeOf(key).z); intent = false; return; }
    input?.setMode?.('walk');
    const to = key.startsWith('sheep') ? beside(placeOf(key)) : placeOf(key).stand, moved = character.goTo(to.x, to.z);
    if (character.routeBlocked) { pickKey(null); ui.toast('그곳까지 이어진 길을 찾지 못했습니다', 'error'); return; }
    intent = true; dest = character.destination || null; if (moved) view.showMarker?.(to.x, to.z);
  }

  // ---- 단추 줄 ----
  const actions = el('div', null, 'life-actions farm-actions care-actions'); actions.hidden = true; document.getElementById('deeds')?.append(actions);
  const button = (text, note, act_, run) => { const b = el('button', text); b.type = 'button'; b.dataset.act = act_; if (note) b.append(el('small', note)); b.addEventListener('click', run); return b; };
  // 막 거둔 손가락(guard)이 결과 알림을 덮지 않게 한다
  const waiting = (text, left, full, note) => { const b = button(`${text} · ${leftText(left)} 남음`, null, 'wait', () => { if (performance.now() >= guard) ui.toast(note); }); b.style.setProperty('--grown', `${Math.floor(100 * (1 - left / full))}%`); return b; };
  function buttons(key) {
    const [kind, id] = key.split(':'), s = store.state;
    if (kind === 'tree') {
      const g = treeGrowth(s, Number(id), ms());
      return [g.count ? button(`사과 ${g.count}개 따기`, g.stage === 3 ? '단물이 들었습니다' : s.trees[Number(id)] === 0 ? '이 나무의 첫 사과입니다' : '더 두면 더 달립니다', 'harvest', () => pick(Number(id))) : waiting(g.stage ? '풋사과' : '열매가 맺히는 중', g.left, APPLE.red, '게임을 닫아도 익습니다. 익은 사과는 떨어지지 않습니다.')];
    }
    if (kind === 'hive') {
      const g = hiveGrowth(s, ms(), season());
      if (g.spot !== id) return [button('벌통을 여기로 옮기기', g.ready ? `${HIVE_SPOTS[g.spot].label}의 꿀을 먼저 뜹니다` : `지금은 ${HIVE_SPOTS[g.spot].label}에 있습니다`, 'move', () => move(id))];
      return [g.ready ? button(`꿀 ${g.count}병 뜨기`, g.count === HONEY.many ? '벌이 많이 모였습니다' : '벌이 적게 모였습니다', 'harvest', honey) : waiting('꿀이 모이는 중', g.left, HONEY.full, '벌이 많이 모이는 자리에 두면 꿀이 더 찹니다.')];
    }
    const i = Number(id), g = sheepGrowth(s, i, ms(), today()), out = [];
    const comb = g.brushedToday ? null : button('빗어 주기', g.ready && g.brushed < WOOL.brushMax ? '깎기 전에 빗으면 더 많이 나옵니다' : SHEEP[i].label, 'brush', () => brush(i));
    const wool = g.ready ? button(`양털 ${g.count}뭉치 깎기`, g.brushed >= WOOL.brushMax ? '아주 풍성합니다' : g.brushed ? `${g.brushedToday ? '내일' : '지금'} 한 번 더 빗으면 훨씬 늘어납니다` : '빗어 줄수록 늘어납니다', 'harvest', () => shear(i)) : waiting('털이 자라는 중', g.left, WOOL.full, '하루 한 번 빗어 주면 털이 더 풍성해집니다.');
    out.push(...(g.ready && g.brushed >= WOOL.brushMax ? [comb, wool] : [wool, comb]).filter(Boolean)); // 줄의 끝이 먼저 할 일이다. 더 빗을 수 있으면 깎기보다 빗기가 먼저다
    return out;
  }
  // 단추 줄이 달라졌는지 견줄 짧은 글. 달라졌을 때만 요소를 새로 만든다
  function faceOf(key) {
    const [kind, id] = key.split(':'), s = store.state;
    if (kind === 'tree') { const g = treeGrowth(s, Number(id), ms()); return `${g.stage}|${g.stage === 3 ? '' : g.count ? '' : `${leftText(g.left)}${Math.floor(100 * (1 - g.left / APPLE.red))}`}|${gotCount(s, 'apple') > 0}`; }
    if (kind === 'hive') { const g = hiveGrowth(s, ms(), hiveSeason); return `${g.spot}|${g.count}|${g.ready ? '' : `${leftText(g.left)}${Math.floor(100 * g.share)}`}`; }
    const g = sheepGrowth(s, Number(id), ms(), today()); return `${g.brushedToday}|${g.count}|${g.ready ? '' : `${leftText(g.left)}${Math.floor(100 * (1 - g.left / WOOL.full))}`}`;
  }
  let focus = null, regain = false;
  function drawActions(active) {
    const all = [...TREE_SPOTS.map((_, i) => `tree:${i}`), ...HIVE_ORDER.map((id) => `hive:${id}`), ...SHEEP.map((_, i) => `sheep:${i}`)];
    // 고른 것이 없으면 멈춰 선 곳에서 가장 가까운 것을 본다
    focus = !active || character.walking || areaAt(character.pos.x, character.pos.z) !== 'orchard' ? null : selected ? (gap(selected) < REACH ? selected : null) : all.map((key) => [gap(key), key]).filter(([d]) => d < REACH).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
    if (!selected) art.select(focus);
    const locked = busy || performance.now() < guard, next = focus ? `${focus}|${locked}|${faceOf(focus)}` : '';
    if (next === sign) return; sign = next; if (actions.contains(document.activeElement)) regain = true; const kids = focus ? buttons(focus) : [];
    for (const b of kids) if (b.dataset.act !== 'wait') b.disabled = locked;
    actions.replaceChildren(...kids); actions.hidden = !kids.length; 
    // 자판으로 눌러 단추가 바뀌었거나 빗는 창을 다녀왔으면 초점을 돌려준다. 그 사이 다른 곳으로 갔으면 그대로 둔다
    if (regain && kids.length && !locked) { regain = false; if (!document.activeElement || document.activeElement === document.body) actions.querySelector('button')?.focus({ preventScroll: true }); }
  }

  // ---- 만들기(광장 작업대, village-life.js) ----
  const goods = Object.freeze({
    items: CARE_MAKE_ORDER, label: (id) => CARE_MAKES[id].label, costText: careCostText, homeOnlyNote: CARE_MAKE_ORDER.map((id) => CARE_MAKES[id].label).join(', '),
    needs: (id) => careNeeds(store.state, id), check: (id) => careMakeCheck(store.state, id), made: (id) => careMade(store.state, id),
    async make(item) {
      if (busy || !canUse()) return { ok: false, reason: '지금은 만들 수 없습니다' };
      busy = true; const r = await record({ type: 'make', item }); busy = false; redraw();
      return r.ok ? { ok: true, text: `${josa(CARE_MAKES[item].label, '을', '를')} 만들었습니다. 집 꾸미기의 소품에 있습니다.${unsaved(r)}` } : r;
    },
  });

  function update(dt) {
    time += dt; drawT += dt;
    if (drawT >= 1) { drawT = 0; show(); const back = !busy && settleClock(store.state, ms()); if (back) { busy = true; record(() => settleClock(store.state, ms())).finally(() => { busy = false; redraw(); }); } }
    const yard = character.place === 'yard', active = canUse() && yard && input.state.mode === 'walk' && idle();
    if (brushing && !document.querySelector('dialog[open] #brush-stage')) brushing = false; // 창은 닫혀도 내용이 남아 있다
    if (selected) {
      // 걸어가는 중이면 기다리고, 다른 곳을 눌러 걷거나 멀어지면 푼다
      const to = character.destination, turned = intent && character.walking && dest && to && dist(to, dest) > 0.05;
      if (!yard || input.state.mode !== 'walk' || turned || (!character.walking && (intent ? gap(selected) >= REACH : gap(selected) > LEAVE)) || (!intent && character.walking)) { selected = null; intent = false; art.select(null); sign = null; }
      else if (intent && !character.walking) { intent = false; character.face?.(placeOf(selected).x, placeOf(selected).z); sign = null; }
    }
    roam(dt, selected?.startsWith('sheep') ? Number(selected.split(':')[1]) : null);
    drawActions(active && !brushing);
    art.update(time, dt, yard ? character.pos : null, camSide(), view.viewSize);
  }
  return {
    store, loadProblem, update, action, bookTab, goods, give: record, refreshFromStorage: reload,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setClock(fn) { now = fn || clock; drawT = 9; sign = null; },
    get ripe() { return ready().length; }, // 지금 거둘 수 있는 나무와 벌통, 양의 수
    get focused() { return focus; }, get selected() { return selected; }, get flock() { return flock.map((f) => ({ ...f })); },
  };
}
