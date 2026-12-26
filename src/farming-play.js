// 초원의 밭에서 농사짓는 흐름 (11단계 "공동생활 알파", 2026-12-16 사용자 결정).
// 씨앗 주머니에 다가가면 줍는다. 밭 칸을 누르면 그 앞으로 걸어가, 빈 칸이면 심을 씨앗을 고르고 다 자란 칸이면 거둔다.
// 기록은 farming.js 의 명령으로만 바꾸고(AGENTS.md 규칙 4), 집 저장·낚시·채집 기록과 다른 열쇠(maeul:farming)에 둔다.
// three.js 를 부르지 않는다. 그림은 건네받은 art(farming-view.js)가 그린다. 단추 줄의 모양은 village-life.js 의 .life-actions 를 함께 쓴다.
import { recordCommand } from './records.js';
import {
  CROPS, CROP_ORDER, FARM, PLOTS, SEED_RADIUS, growMs, seedsForDay, pickedOn, seedCount, cropCount, cropLeft, plotGrowth,
  MAKES, MAKE_ORDER, madeCount, makeCheck, makeNeeds, makeCostText, caughtFrom, fishLeft, harvestHint, SEED_YIELD, makePlan,
  createFarmState, createFarmStore, createFarmSaver, FARM_KEY,
} from './farming.js';
import { kstSlot } from './gathering.js';
import { areaAt } from './commons.js';
import { drawFarmTab, leftText, choiceText } from './farming-ui.js';

const REACH = 0.9; // 서는 자리에 이만큼 가까우면 그 칸 앞에 선 것으로 본다
const LEAVE = 1.3; // 고른 칸에서 이만큼 멀어지면 푼다. 같은 줄 옆 칸 앞(1.37)보다 작아야 방향 키로 옮겨도 옆 칸의 단추가 나온다
const EDGE = 0.6; // 칸의 가운데까지의 거리에서 이만큼을 뺀다. 서는 자리가 아니어도 칸 곁이면 그 칸 앞에 선 것으로 본다
export const plotGap = (i, p) => Math.min(dist(p, PLOTS[i].stand), dist(p, PLOTS[i]) - EDGE);
const NEAR_FARM = 36; // 밭에서 이만큼 안에 있을 때만 그린다
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 받침이 있으면 '을', 없으면 '를'
const closed = (word) => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code <= 11171 && code % 28 > 0; };
const eul = (word) => (closed(word) ? '을' : '를');
const iga = (word) => (closed(word) ? '이' : '가');
const ina = (word) => (closed(word) ? '이나' : '나');
const eun = (word) => (closed(word) ? '은' : '는');
const WHY = {
  read: '농사 기록을 읽지 못해 저장하지 않았습니다. 새로 고쳐 주세요',
  none: '기록되지 않았습니다',
  newer: '더 새로운 판의 농사 기록이 있어 저장하지 못했습니다. 새로 고쳐 주세요',
  full: '농사 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요',
};

export function createFarming({ character, view, input, ui, art, storage, fishing = null, guest = false, canUse = () => true, hunting = () => false, sound = null, haptics = null, now: clock = () => new Date() }) {
  let now = clock;
  const saver = createFarmSaver(storage);
  const first = saver.load();
  const store = createFarmStore(first?.ok ? first.state : createFarmState());
  const loadProblem = first?.newer ? '더 새로운 판에서 저장한 농사 기록이 있어, 이 화면에서는 농사 기록을 저장하지 않습니다. 새로 고쳐 주세요'
    : first && !first.ok ? `${first.reason}. 새 기록으로 시작합니다`
    : first?.dropped ? `농사 기록 가운데 ${first.dropped}개는 맞지 않아 빼고 불러왔습니다` : '';
  const ms = () => now().getTime();
  // 낚은 수(물고기가 드는 것을 만들 때와 수첩에서 본다). 낚시 기록은 읽기만 한다. 낚시가 없는 화면에서는 낚은 것이 없다고 본다
  const caught = () => caughtFrom(fishing?.store?.state?.log);
  // 수첩의 농사 칸. 친구 집을 구경하는 동안에도 내 기록을 읽어 보여 준다(읽기만 한다)
  function bookTab(body) {
    // 다른 탭에서 심거나 거둔 것이 보이게 저장된 기록을 다시 읽는다. 여기서는 들고 있는 기록을 바꾸지 않는다(바꾸는 것은 명령을 적을 때다)
    const latest = saver.load();
    const note = latest && !latest.ok && saver.available ? '저장된 농사 기록을 지금 읽지 못했습니다. 이 화면을 열기 전까지의 기록을 보여 줍니다.' : null;
    drawFarmTab(body, latest?.ok ? latest.state : store.state, ms(), note, caught());
  }
  // 친구 집을 구경하는 동안에는 빈 밭만 보이고 줍거나 심지 않는다(내 밭은 내 마을에 있다)
  if (guest) {
    art.setPlots([]); art.setSeeds([]); art.update(0, true);
    return { store, loadProblem, update() { art.update(0, character.place === 'yard' && dist(character.pos, FARM) < NEAR_FARM); }, action() {}, bookTab, goods: null, subscribe() { return () => {}; }, get focused() { return false; } };
  }

  let { day, slot } = kstSlot(now());
  let time = 0, checkT = 9, drawT = 9, selected = null, beside = null, intent = false, dest = null, busy = false, sign = '', actionSign = null; // beside: 고르지 않고 곁에 선 칸
  const pending = new Set(), failed = new Set();
  const listeners = new Set();
  const emit = () => { for (const fn of listeners) fn(); };

  const seedsLeft = () => { const done = pickedOn(store.state, day); return seedsForDay(day, slot).filter((s) => !done.includes(s.id) && !pending.has(s.id)); };
  const growth = () => store.state.plots.map((p) => plotGrowth(p, ms()));
  // 그림과 수첩을 지금 기록에 맞춘다. 자란 정도나 남은 분이 바뀐 때만 알린다
  function sync(force = false) {
    const list = growth();
    art.setPlots(list); art.setSeeds(seedsLeft()); art.select(selected ?? beside);
    const next = list.map((g) => (g ? `${g.crop}${g.stage}${Math.ceil(g.left / 60000)}` : '-')).join('|');
    if (next !== sign || force) { sign = next; actionSign = null; emit(); }
  }
  store.subscribe(() => sync(true));
  sync(true);

  // 다른 탭이 저장한 기록을 먼저 읽고 명령을 더한다. 웹 잠금이 있으면 탭끼리 차례를 지킨다(채집 기록과 같다).
  // 저장소가 있는데 쓰지 못했으면 명령 전으로 되돌린다. 저장소가 아예 없는 브라우저에서는 이번 접속 동안만 남는다
  const record = (cmd) => recordCommand({ key: FARM_KEY, saver, store }, cmd).then((r) => (r.ok || r.why === 'rule' ? r : { ok: false, reason: WHY[r.why] }));
  const reload = () => { const latest = saver.load(); if (latest?.ok) store.replace(latest.state); };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => { if (event.key === FARM_KEY) reload(); });
    window.addEventListener('pageshow', (event) => { if (event.persisted) reload(); });
  }
  const unsavedNote = (r) => (r.saved === false ? ' (이번 접속 동안만 남습니다)' : '');

  function pickSeed(s) {
    const label = CROPS[s.crop].label;
    // 처음 주운 씨앗이면 어디에 심는지 알려 준다
    const fresh = !CROP_ORDER.some((id) => seedCount(store.state, id) || cropCount(store.state, id)) && !store.state.plots.some(Boolean);
    pending.add(s.id); sync();
    character.bow?.(); sound?.('pick'); haptics?.pulse(8);
    record({ type: 'pickSeed', day, id: s.id }).then((r) => {
      pending.delete(s.id);
      if (r.ok) ui.toast(`${label} 씨앗을 주웠습니다.${fresh ? ' 안내의 「초원의 밭」에 심어 보세요.' : ''}${unsavedNote(r)}`);
      else if (r.reason !== '이미 주웠습니다') { failed.add(s.id); ui.toast(r.reason, 'error'); }
      sync(true);
    });
  }
  // 심은 직후에는 같은 자리에 「빈 칸으로」가 나온다. 연달아 누른 손가락이 다른 칸으로 데려가지 않게 모든 단추를 잠깐 받지 않는다
  let plantedUntil = 0;
  async function plant(index, crop) {
    if (busy || !canUse()) return;
    busy = true;
    const r = await record({ type: 'plant', plot: index, crop, at: ms() });
    busy = false;
    if (r.ok) {
      plantedUntil = performance.now() + 800;
      character.bow?.(); sound?.('pick'); haptics?.pulse(8);
      ui.toast(`${CROPS[crop].label} 씨앗을 심었습니다. ${leftText(CROPS[crop].minutes * 60000)} 뒤에 거둘 수 있습니다.${unsavedNote(r)}`);
    } else ui.toast(r.reason, 'error');
    sync(true);
  }
  const solo = (seeds, backs) => seeds.length === 1 && !backs.length;
  // 수확 단추가 사라진 자리를 연달아 건드려 바로 심거나 씨앗으로 돌리거나 다음 칸으로 가지 않게 한다. 씨앗을 받은 직후에도 같다.
  let guardUntil = 0;
  // 거둔 작물 하나를 씨앗으로 돌린다(farming.js saveSeed). 씨앗 주머니를 기다리지 않고 밭을 이어 갈 수 있다
  async function saveSeed(crop) {
    if (busy || !canUse()) return;
    busy = true;
    const r = await record({ type: 'saveSeed', crop });
    busy = false;
    if (r.ok) {
      guardUntil = performance.now() + 800;
      const { label, unit } = CROPS[crop];
      character.bow?.(); sound?.('pick'); haptics?.pulse(8);
      ui.toast(`${label} 1${unit}에서 씨앗 ${SEED_YIELD}개를 받았습니다. 남은 ${label}${eun(label)} ${cropLeft(store.state, crop)}${unit}입니다.${unsavedNote(r)}`);
    } else ui.toast(r.reason, 'error');
    sync(true);
  }
  async function harvest(index) {
    if (busy || !canUse()) return;
    const plot = store.state.plots[index];
    if (!plot) return;
    busy = true;
    const was = cropCount(store.state, plot.crop);
    const r = await record({ type: 'harvest', plot: index, at: ms(), day: kstSlot(now()).day });
    busy = false;
    if (r.ok) {
      guardUntil = performance.now() + 800; // 같은 자리의 단추가 심기나 씨앗 받기로 바뀐다. 거두던 손가락이 이어서 쓰지 않게 한다
      const { label, unit } = CROPS[plot.crop];
      character.bow?.(); sound?.(was ? 'pick' : 'find'); haptics?.pulse(12);
      art.celebrate?.(index, plot.crop);
      // 낚아 둔 물고기까지 쳐서, 지금 만들 수 있는 것을 모두 알린다(farming.js harvestHint)
      const hint = harvestHint(store.state, plot.crop, caught());
      const names = hint.ready.map((id) => MAKES[id].label);
      const tip = names.length ? `광장 작업대에서 ${names.slice(0, -1).map((name) => `${name}${ina(name)} `).join('')}${names.at(-1)}${eul(names.at(-1))} 만들 수 있어요.`
        : hint.near ? `${MAKES[hint.near.item].label}까지 ${hint.near.left}${unit} 더 필요해요.` : '';
      ui.toast(`${label}${eul(label)} 거두었습니다.${was ? ` 모두 ${was + 1}${unit} 거두었습니다.` : ` 처음 거둔 ${label}입니다.`} ${tip}${unsavedNote(r)}`);
    } else ui.toast(r.reason, 'error');
    sync(true);
  }

  // 거둔 것으로 만든다(광장 작업대, village-life.js). 결과를 약속으로 돌려준다. 저장하지 못하면 만들지 않은 것이다
  async function make(item) {
    if (busy || !canUse()) return { ok: false, reason: '지금은 만들 수 없습니다' };
    busy = true;
    const r = await record(MAKES[item]?.fish ? { type: 'make', item, caught: caught() } : { type: 'make', item });
    busy = false;
    sync(true);
    const where = MAKES[item]?.homeOnly ? '집 꾸미기의 소품 목록에서 놓을 수 있습니다.' : '집 꾸미기나 공동 쉼터에서 놓을 수 있습니다.';
    return r.ok ? { ok: true, made: madeCount(store.state, item), text: `${MAKES[item].label}${eul(MAKES[item].label)} 만들었습니다. ${where}${unsavedNote(r)}` } : r;
  }
  // 낚은 물고기로 만들 것이 생겼을 때 알린다(2026-12-19 사용자 결정 "조림 보완"). 그 물고기가 드는 수를 막 채운 때만 알려, 낚을 때마다 되풀이하지 않는다.
  // 낚는 연출(끌어올리기, 낚은 카드)이 끝난 뒤에 띄운다(update 가 낚시가 쉬는 때를 본다)
  let fishTip = null;
  function tipFor(fish) {
    const item = MAKE_ORDER.find((id) => MAKES[id].fish?.[fish]);
    if (!item || fishLeft(store.state, caught(), fish) !== MAKES[item].fish[fish]) return null;
    const { label } = MAKES[item];
    const short = Object.entries(MAKES[item].cost).map(([crop, need]) => [crop, need - cropLeft(store.state, crop)]).find(([, n]) => n > 0);
    return short ? `${label}${eul(label)} 만들려면 ${CROPS[short[0]].label} ${short[1]}${CROPS[short[0]].unit}가 더 필요해요. 초원의 밭에서 길러 보세요.`
      : `광장 작업대에서 ${label}${eul(label)} 만들 수 있어요.`;
  }
  fishing?.store?.subscribe?.((cmd) => { if (cmd?.type === 'recordCatch') fishTip = { fish: cmd.fish }; });
  const goods = Object.freeze({
    items: MAKE_ORDER, label: (item) => MAKES[item].label, costText: makeCostText,
    // 집에만 놓는 것을 알리는 글(작업대 안내에 적는다). 없으면 빈 글
    homeOnlyNote: (() => { const names = MAKE_ORDER.filter((item) => MAKES[item].homeOnly).map((item) => MAKES[item].label); return names.length ? `${names.join(', ')}${eun(names.at(-1))} 집에만 놓습니다.` : ''; })(),
    needs: (item) => makeNeeds(store.state, item, caught()).parts, // 재료마다 드는 수와 가진 수(작업대의 재료 표)
    check: (item) => makeCheck(store.state, item, caught()), made: (item) => madeCount(store.state, item), make,
    // 지금 만들 수 있는 것들이 같은 재료를 두고 겨룰 때 알릴 글(없으면 빈 글). 어느 것도 가리지 않고 고르게 한다
    choice: () => choiceText(makePlan(store.state, caught()).contested),
  });

  // 고른 칸 앞에 섰을 때
  function arrive() {
    intent = false;
    const index = selected, g = growth()[index];
    character.face?.(PLOTS[index].x, PLOTS[index].z);
    if (!g) {
      // 씨앗이 없을 때: 거둔 것이 있으면 씨앗으로 돌릴 수 있다고, 없으면 주워 오라고 알린다
      if (!CROP_ORDER.some((id) => seedCount(store.state, id))) {
        ui.toast(CROP_ORDER.some((id) => cropLeft(store.state, id) >= 1) ? `심을 씨앗이 없습니다. 거둔 것 하나로 씨앗 ${SEED_YIELD}개를 받을 수 있습니다` : '심을 씨앗이 없습니다. 초원에서 주워 오세요');
      }
    }
    else if (g.ripe) harvest(index);
    else { const { label } = CROPS[g.crop]; ui.toast(`${label}${iga(label)} 자라고 있습니다. ${leftText(g.left)} 뒤에 거둘 수 있습니다`); }
    actionSign = null;
  }
  // 안내로 밭에 온 경우에도 단추를 누르기 전에는 수확하거나 심지 않는다.
  function guideChoice() {
    const plots = growth();
    const order = PLOTS.map((_, i) => i).sort((a, b) =>
      dist(character.pos, PLOTS[a].stand) - dist(character.pos, PLOTS[b].stand));
    const ripe = order.find(i => plots[i]?.ripe);
    if (ripe != null) return { index: ripe, kind: 'ripe', crop: plots[ripe].crop, label: CROPS[plots[ripe].crop].label + ' 거두기' };
    const empty = order.find(i => !plots[i]);
    if (empty != null && CROP_ORDER.some(id => seedCount(store.state, id) || cropLeft(store.state, id)))
      return { index: empty, kind: 'empty', label: '빈 칸으로 가기' };
    if (plots.some(Boolean)) return { tip: '작물이 자라고 있습니다. 칸을 누르면 남은 시간이 보입니다' };
    return { tip: '초원에서 씨앗 주머니를 주워 빈 칸에 심어 보세요' };
  }
  // 안내가 권한 칸이 누르는 순간에도 그대로인가(거둘 칸에는 그 작물이 아직 다 자라 있고, 빈 칸은 아직 비어 있다). 읽기만 한다
  function guideStill(choice) {
    const g = growth()[choice?.index];
    return choice?.kind === 'ripe' ? !!g?.ripe && g.crop === choice.crop : choice?.kind === 'empty' ? !g : false;
  }

  // 밭 칸을 눌렀다(input.js → main.js). 그 칸 앞으로 걸어간다
  function action(key) {
    if (!canUse() || character.place !== 'yard') return;
    const index = Number(key.split(':')[2]);
    if (!PLOTS[index]) return;
    const stand = PLOTS[index].stand;
    selected = index; art.select(selected); actionSign = null;
    if (plotGap(index, character.pos) < REACH && !character.walking) { arrive(); return; }
    input?.setMode?.('walk');
    const moved = character.goTo(stand.x, stand.z);
    if (character.routeBlocked) { selected = null; art.select(null); ui.toast('밭까지 이어진 길을 찾지 못했습니다', 'error'); return; }
    intent = true; dest = character.destination || null;
    if (moved) view.showMarker?.(stand.x, stand.z);
  }

  // 밭 앞에서 쓰는 단추 줄. 바뀐 때만 다시 그린다
  const el = (text, onClick) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', onClick); return b; };
  const actions = document.createElement('div'); actions.className = 'life-actions farm-actions'; actions.hidden = true;
  document.getElementById('deeds')?.append(actions);
  let focused = false;
  // 칸을 누르지 않고 곁에 서기만 해도 할 일이 있으면(거둘 것, 심을 것) 그 칸의 단추를 보인다. 자라는 중이거나 심을 것이 없으면 곤충 단추를 가리지 않는다
  function besidePlot() {
    let best = null, near = REACH, list = null;
    for (let i = 0; i < PLOTS.length; i++) {
      const d = plotGap(i, character.pos); if (d >= near) continue; list ??= growth();
      if (list[i] ? list[i].ripe : CROP_ORDER.some((id) => seedCount(store.state, id) || cropLeft(store.state, id) >= 1)) { best = i; near = d; }
    }
    return best;
  }
  // 단추를 쓰면 그 칸을 고른 것이 된다(칸을 눌러 고른 때와 같이 이어 간다)
  const take = (index) => { if (selected === null) { selected = index; intent = false; character.face?.(PLOTS[index].x, PLOTS[index].z); art.select(index); actionSign = null; } };
  function drawActions(active) {
    const was = beside; beside = active && selected === null && !character.walking && !hunting() ? besidePlot() : null; if (was !== beside) { art.select(selected ?? beside); if (beside !== null) guardUntil = Math.max(guardUntil, performance.now() + 350); } // 막 나타난 단추: 같은 자리의 곤충 단추를 연달아 누르던 손가락을 잠깐 받지 않는다
    const at = selected ?? beside; focused = active && at !== null && !character.walking && plotGap(at, character.pos) < REACH;
    const g = focused ? growth()[at] : null;
    const seeds = focused && !g ? CROP_ORDER.filter((id) => seedCount(store.state, id)) : [];
    // 씨앗이 떨어진 작물 가운데 거둔 것을 가진 것. 하나를 씨앗으로 돌릴 수 있다
    const backs = focused && !g ? CROP_ORDER.filter((id) => !seedCount(store.state, id) && cropLeft(store.state, id) >= 1) : [];
    const locked = busy || performance.now() < plantedUntil || ((!g || selected === null) && performance.now() < guardUntil);
    const next = !focused ? '' : [at, locked, g ? `${g.crop}${g.ripe}${leftText(g.left)}`
      : `${seeds.map((id) => id + seedCount(store.state, id)).join(',')}/${backs.map((id) => id + cropLeft(store.state, id)).join(',')}`].join('|');
    if (next === actionSign) return;
    actionSign = next; actions.replaceChildren(); actions.hidden = !focused;
    if (!focused) return;
    const index = at;
    // 빈 칸에서도 다음 수확을 이어 간다. 이동은 누른 뒤에만 시작한다.
    const list = growth();
    const nearest = (match) => PLOTS.map((_, i) => i).filter((i) => match(list[i]))
      .sort((a, b) => dist(character.pos, PLOTS[a].stand) - dist(character.pos, PLOTS[b].stand))[0];
    const ripe = nearest((v) => v?.ripe);
    // 거둘 칸을 먼저 찾고, 없으면 자라는 칸 앞에서 심을 것(씨앗이나 씨앗으로 돌릴 거둔 것)이 있을 때만 가까운 빈 칸으로 안내한다
    const target = g?.ripe ? undefined
      : ripe ?? (g && CROP_ORDER.some((id) => seedCount(store.state, id) || cropLeft(store.state, id) >= 1) ? nearest((v) => !v) : undefined);
    if (!g && !seeds.length && !backs.length) { const none = el('심을 씨앗이 없어요', () => ui.toast('초원에 놓인 씨앗 주머니에 다가가면 줍습니다')); none.dataset.act = 'none'; actions.append(none); }
    else if (!g) {
      for (const id of seeds) {
        const b = el(`${CROPS[id].label} 심기`, () => { take(index); plant(index, id); });
        const detail = document.createElement('small');
        detail.textContent = `씨앗 ${seedCount(store.state, id)}개 · ${leftText(CROPS[id].minutes * 60000)}`;
        b.append(detail);
        // 심을 것이 하나뿐이면 견줄 것이 없으므로 다른 할 일과 같은 자리에 둔다
        b.dataset.crop = id; if (solo(seeds, backs)) b.dataset.solo = ''; b.disabled = locked; actions.append(b);
      }
      // 심기 단추는 한 줄에 나란히 두고(village-style.css), 씨앗 받기는 다음 줄로 내린다. 한 줄에 섞이면 심기 단추가 눌리지 않을 만큼 좁아진다.
      // 이동 단추는 스타일(next-harvest 의 flex-basis)이 아랫줄로 내린다
      if (seeds.length && backs.length) { const br = document.createElement('i'); br.className = 'farm-break'; actions.append(br); }
      for (const id of backs) {
        const b = el(`${CROPS[id].label} 씨앗 받기`, () => { take(index); saveSeed(id); });
        const detail = document.createElement('small');
        detail.textContent = `${CROPS[id].label} 1${CROPS[id].unit} → 씨앗 ${SEED_YIELD}개`;
        b.append(detail);
        b.dataset.act = 'seed'; b.dataset.seed = id; b.disabled = locked; actions.append(b);
      }
    }
    else if (g.ripe) {
      const b = el(`${CROPS[g.crop].label} 거두기`, () => { take(index); harvest(index); });
      b.dataset.act = 'harvest'; b.disabled = locked; actions.append(b);
    } else {
      const b = el(`${CROPS[g.crop].label} · ${leftText(g.left)} 남음`, () => ui.toast('게임을 닫아도 자랍니다. 다 자라면 황금빛 고리가 생겨요.'));
      b.dataset.act = 'wait';
      const percent = Math.floor(100 * (1 - g.left / growMs(g.crop)));
      b.style.setProperty('--grown', `${percent}%`);
      actions.append(b);
    }
    if (target != null) {
      const go = el(ripe != null ? `${CROPS[list[target].crop].label} 거두러 가기` : '빈 칸으로', () => action(`life:plot:${target}`));
      go.dataset.act = ripe != null ? 'next-harvest' : 'next-empty';
      go.disabled = locked; actions.append(go);
    }
  }

  function update(dt) {
    time += dt; checkT += dt; drawT += dt;
    if (fishTip && fishing.phase === 'idle') { const text = tipFor(fishTip.fish); fishTip = null; if (text && canUse()) ui.toast(text); }
    if (checkT >= 5) { checkT = 0; const at = kstSlot(now()); if (at.day !== day || at.slot !== slot) { ({ day, slot } = at); failed.clear(); sync(true); } }
    if (drawT >= 0.5) { drawT = 0; sync(); }
    const p = character.pos, yard = character.place === 'yard';
    const active = canUse() && yard && input.state.mode === 'walk' && (!fishing || fishing.phase === 'idle');
    if (canUse() && yard && areaAt(p.x, p.z) === 'meadow') {
      for (const s of seedsLeft()) {
        const d = dist(p, s);
        if (failed.has(s.id)) { if (d > SEED_RADIUS + 0.5) failed.delete(s.id); continue; }
        if (d < SEED_RADIUS) pickSeed(s);
      }
    }
    if (selected !== null) {
      // 걸어가는 중이면 기다린다. 다른 곳을 눌러 길이 바뀌었거나 멈췄는데 그 칸 앞이 아니면 고른 것을 푼다.
      // 닿은 뒤에는 걷기 시작하면 푼다. 풀지 않으면 옆 칸 앞에 서도 그 칸의 단추가 나오지 않는다(농원과 같다, care-play.js)
      const d = plotGap(selected, p), to = character.destination, turned = intent && character.walking && dest && to && dist(to, dest) > 0.05;
      const drop = !active || turned || (intent ? !character.walking && d >= REACH : character.walking || d > LEAVE);
      if (drop) { selected = null; intent = false; art.select(null); actionSign = null; }
      else if (intent && !character.walking) arrive();
    }
    drawActions(active);
    art.update(time, yard && dist(p, FARM) < NEAR_FARM);
  }

  return {
    store, loadProblem, update, action, bookTab, goods, guideChoice, guideStill,
    // 주민에게 하나를 건넨다(15단계, neighbors-play.js). 명령 give 하나로 가진 수와 건넨 수를 함께 적는다
    give: record, refreshFromStorage: reload,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // 밭 칸 앞에 서서 단추 줄을 쓰는 중인가. 그동안 초원의 곤충 단추는 숨긴다(village-life.js)
    get focused() { return focused; },
    // 자동 시험이 읽는다
    setClock(fn) { now = fn || clock; checkT = 9; drawT = 9; },
    get day() { return day; }, get slot() { return slot; }, get seedsLeft() { return seedsLeft(); }, get selected() { return selected; },
    get growth() { return growth(); },
    get ripe() { return growth().filter((g) => g?.ripe).length; }, // 지금 거둘 수 있는 칸(마을 안내와 열 때의 알림)
  };
}
