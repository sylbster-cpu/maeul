// 공동 쉼터에서 만들기 (2026-12-06 사용자 결정 "재료를 써서 만듦").
// 기기 안의 채집 기록(gathering.js)을 읽어 주운 것을 쓰고 만든 수를 적는다. 쉼터 서버(Firebase)에는 아무것도 보내지 않는다.
// 쉼터에는 놓은 가구의 종류만 간다(AGENTS.md 규칙 6: 채집 기록을 Firebase 와 섞지 않는다).
// 기록을 바꾸는 것은 채집 규칙의 명령(craft)을 거친다. three.js 를 부르지 않는다.
// 밭에서 거둔 것으로 만드는 것(순무 바구니 등, 2026-12-16)은 농사 기록(farming.js)의 명령(make)으로 만든다. 광장 작업대에서 만든 것과 같은 기록이다
// 나눔 바구니(2026-12-16 사용자 결정): 친구가 놓은 바구니·화병에서 씨앗을 나눠 받는다. 농사 기록의 명령(takeShare)으로 적고,
// 이것도 쉼터 서버에는 아무것도 보내지 않는다(놓은 사람은 누가 받았는지 모른다)
import { CRAFT, GATHER, GATHER_KEY, createGatherSaver, createGatherStore, craftCheck, craftCostText, madeCount, placedFound, kstSlot, ownedFound } from './gathering.js';
import { MAKES, SHELTER_MAKES, SHARE_MAKES, FARM_KEY, createFarmSaver, createFarmStore, createFarmState, makeCheck, makeCostText, madeCount as farmMadeCount,
  CROPS, shareKey, shareCheck, caughtFrom } from './farming.js';
import { createFishingSaver } from './fishing.js'; // 낚은 수를 읽기만 한다(고등어 조림)
import { parse as parseHouse, SAVE_KEY } from './save.js';

const farmItem = (item) => SHELTER_MAKES.includes(item); // 쉼터에 놓는 것만(집에만 놓는 것은 여기서 만들지 않는다)
// 잠금 안에서 한 번에 읽고 저장한다. 잠금이 없거나 얻지 못하면 잠금 없이 한다(이미 했으면 다시 하지 않는다)
function locked(key, work, failed) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
  if (!locks?.request) return Promise.resolve(work());
  let ran = false;
  const run = () => { ran = true; return work(); };
  return Promise.resolve(locks.request(key, run)).catch(() => (ran ? failed : work()));
}

// storage: 기기 저장소(없으면 만들 수 없다). trial: { 종류: 수 } 를 주면 저장소 대신 체험용 재료로 만든다(조작 체험 화면).
// trialCrops: { 작물: 수 } 는 체험용으로 거둔 것, trialFish: { 물고기: 수 } 는 체험용으로 낚은 것(trial 과 함께 줄 때만 쓴다).
// now: 지금 시각(나눠 받은 날을 한국 시각으로 센다)
export function createCrafting({ storage = null, trial = null, trialCrops = null, trialFish = null, now = () => new Date() } = {}) {
  const saver = trial ? null : createGatherSaver(storage);
  const farmSaver = trial ? null : createFarmSaver(storage);
  const fishSaver = trial ? null : createFishingSaver(storage);
  // 낚은 수({ 물고기: 수 }). 낚시 기록은 읽기만 한다. 읽지 못하면 낚은 것이 없다고 본다(만들지 못할 뿐 기록은 건드리지 않는다)
  function readCaught() {
    if (trial) return caughtFrom(Object.fromEntries(Object.entries(trialFish || {}).map(([fish, count]) => [fish, { count }])));
    const result = fishSaver?.available ? fishSaver.load() : null;
    return result?.ok ? caughtFrom(result.state.log) : {};
  }
  let trialFarm = null;
  if (trial) {
    trialFarm = createFarmStore({ ...createFarmState(), crops: Object.fromEntries(Object.entries(trialCrops || {}).map(([crop, count]) => [crop, { count, first: '2026-12-16' }])) });
  }
  // 농사 기록. 볼 때마다 새로 읽는다(마을에서 거두거나 작업대에서 만든 것이 바로 보이게)
  function readFarm() {
    if (trialFarm) return { ok: true, state: trialFarm.state };
    if (!farmSaver.available) return { ok: false, reason: '이 브라우저에는 기록을 저장할 수 없어 만들 수 없습니다' };
    const result = farmSaver.load();
    if (!result) return { ok: false, reason: '농사 기록을 읽지 못했습니다' };
    if (!result.ok) return { ok: false, reason: result.newer ? '더 새로운 판의 농사 기록입니다 · 화면을 새로 고쳐 주세요' : '농사 기록을 읽지 못했습니다' };
    return { ok: true, state: result.state };
  }
  function farmCheck(item) {
    const r = readFarm();
    if (!r.ok) return { ok: false, reason: r.reason, lack: {} };
    const caught = MAKES[item].fish ? readCaught() : null;
    const can = makeCheck(r.state, item, caught);
    // 물고기가 모자랄 때의 까닭에는 어디서 낚는지가 이미 적혀 있다
    return can.ok ? { ok: true, lack: {}, state: r.state, caught } : { ok: false, reason: can.lack === 'fish' ? can.reason : `${can.reason} · 밭에서 거둘 수 있습니다`, lack: {} };
  }
  function farmMakeNow(item) {
    const can = farmCheck(item);
    if (!can.ok) return { ok: false, reason: can.reason, lack: can.lack };
    const store = trialFarm || createFarmStore(can.state);
    const done = store.dispatch(can.caught ? { type: 'make', item, caught: can.caught } : { type: 'make', item });
    if (!done.ok) return done;
    if (farmSaver && !farmSaver.save(store.state)) return { ok: false, reason: '만든 것을 저장하지 못했습니다 · 다시 해 주세요' };
    return { ok: true, made: farmMadeCount(store.state, item) };
  }
  // 나눔: piece = { room: 쉼터, mark: 놓은 사람의 표식, slot: 칸, kind: 종류 }. 받을 수 있으면 { ok, crop, label(씨앗 이름) }
  const shareArgs = (piece) => [kstSlot(now()).day, shareKey(piece?.room, piece?.mark, piece?.slot), piece?.kind];
  function shareNow(piece, take) {
    const r = readFarm();
    if (!r.ok) return { ok: false, reason: r.reason.replace('만들 수 없습니다', '씨앗을 받을 수 없습니다') };
    const [day, key, item] = shareArgs(piece);
    const can = shareCheck(r.state, day, key, item);
    if (!can.ok) return can;
    const seed = { ok: true, crop: can.crop, label: `${CROPS[can.crop].label} 씨앗` };
    if (!take) return seed;
    const store = trialFarm || createFarmStore(r.state);
    const done = store.dispatch({ type: 'takeShare', day, key, item });
    if (!done.ok) return done;
    if (farmSaver && !farmSaver.save(store.state)) {
      return { ok: false, reason: '받은 씨앗을 저장하지 못했습니다 · 다시 해 주세요' };
    }
    return seed;
  }
  let trialStore = null;
  if (trial) {
    trialStore = createGatherStore();
    for (const [kind, count] of Object.entries(trial)) {
      trialStore.dispatch({ type: 'setGatherEntry', kind, entry: { best: GATHER[kind].min, first: '2026-12-06', count } });
    }
  }
  // 다른 화면(마을)에서 주운 것이 바로 보이게 볼 때마다 새로 읽는다
  function read() {
    if (trialStore) return { ok: true, state: trialStore.state };
    if (!saver.available) return { ok: false, reason: '이 브라우저에는 기록을 저장할 수 없어 만들 수 없습니다' };
    const result = saver.load();
    if (!result) return { ok: false, reason: '채집 기록을 읽지 못했습니다' };
    if (!result.ok) return { ok: false, reason: result.newer ? '더 새로운 판의 채집 기록입니다 · 화면을 새로 고쳐 주세요' : '채집 기록을 읽지 못했습니다' };
    return { ok: true, state: result.state };
  }
  // 집에 놓아 둔 주운 것은 쓰지 못한다. 집 저장은 읽기만 한다(고치거나 지우지 않는다).
  // 집 저장이 없으면 놓인 것이 없다. 있는데 읽지 못하면 놓인 것을 셀 수 없으므로 만들지 않는다
  // (2026-12-07 GPT 검토: 읽지 못한 집을 빈 집으로 보아, 놓아 둔 것까지 쓸 수 있었다)
  function placed() {
    if (trialStore || !storage) return { ok: true, placed: null };
    let text = null;
    try { text = storage.getItem(SAVE_KEY); } catch { return { ok: false, reason: '집 저장을 읽지 못해 만들 수 없습니다' }; }
    if (text === null) return { ok: true, placed: null };
    let house = null;
    try { house = parseHouse(text); } catch { house = null; }
    if (house?.ok) return { ok: true, placed: placedFound(house.state) };
    return { ok: false, reason: house?.newer ? '더 새로운 판의 집 저장입니다 · 화면을 새로 고쳐 주세요' : '집 저장을 읽지 못해 만들 수 없습니다 · 집에 놓아 둔 것을 셀 수 없습니다' };
  }
  function checkNow(item) {
    const r = read();
    if (!r.ok) return { ok: false, reason: r.reason, lack: {} };
    const p = placed();
    if (!p.ok) return { ok: false, reason: p.reason, lack: {} };
    return { ...craftCheck(r.state, item, p.placed), state: r.state };
  }
  // 읽기 → 검사 → 저장을 한 번에 한다
  function craftNow(item) {
    const can = checkNow(item);
    if (!can.ok) return { ok: false, reason: can.reason, lack: can.lack };
    const store = trialStore || createGatherStore(can.state);
    const done = store.dispatch({ type: 'craft', item });
    if (!done.ok) return done;
    if (saver && !saver.save(store.state)) return { ok: false, reason: '만든 것을 저장하지 못했습니다 · 다시 해 주세요' };
    return { ok: true, made: madeCount(store.state, item) };
  }
  return {
    trial: !!trialStore,
    items: Object.keys(CRAFT), // 주운 것으로 만드는 것(광장 작업대의 목록). 거둔 것으로 만드는 것은 farmItems
    farmItems: SHELTER_MAKES,
    costText: (item) => (farmItem(item) ? makeCostText(item) : craftCostText(item)),
    // 이 기기에서 만든 수
    made(item) {
      if (farmItem(item)) { const r = readFarm(); return r.ok ? farmMadeCount(r.state, item) : 0; }
      const r = read(); return r.ok ? madeCount(r.state, item) : 0;
    },
    // 주운 것으로 만드는 것의 재료마다 드는 수와 쓸 수 있는 수(광장 작업대의 재료 표)
    needs(item) { const { lack = {} } = checkNow(item), r = read(), own = r.ok ? ownedFound(r.state) : {}, p = placed().placed || {}; return Object.entries(CRAFT[item].cost).map(([id, need]) => ({ id, need, have: lack[id] ? lack[id].free : Math.max(0, (own[id] || 0) - (p[id] || 0)) })); },
    // 지금 만들 수 있는가
    check(item) { const { state, caught, ...can } = farmItem(item) ? farmCheck(item) : checkNow(item); return can; },
    // 만든다. 결과를 약속(Promise)으로 돌려준다. 저장하지 못하면 만들지 않은 것이다.
    // 줍기(gathering-play.js 의 record)와 같은 웹 잠금 안에서 읽고 저장한다. 다른 탭의 줍기와 차례를 지켜, 그사이에 주운 것을
    // 덮어쓰지 않는다(2026-12-07 GPT 검토). 웹 잠금이 없는 브라우저에서는 잠금 없이 한 번에 읽고 저장한다(그 틈은 남는다)
    craft(item) {
      const failed = { ok: false, reason: '만든 것을 저장하지 못했습니다 · 다시 해 주세요' };
      // 거둔 것으로 만드는 것은 농사 기록의 잠금 안에서 한다(마을의 심기·거두기·만들기와 차례를 지킨다)
      if (farmItem(item)) return trialFarm ? Promise.resolve(farmMakeNow(item)) : locked(FARM_KEY, () => farmMakeNow(item), failed);
      if (trialStore) return Promise.resolve(craftNow(item));
      return locked(GATHER_KEY, () => craftNow(item), failed);
    },
    // 씨앗을 나눠 주는 가구인가(밭에서 거둔 것으로 만든 바구니와 화병. 조림은 나눠 주지 않는다)
    shares: (kind) => SHARE_MAKES.includes(kind),
    // 그 바구니에서 지금 나눠 받을 수 있는가
    shareCheck: (piece) => shareNow(piece, false),
    // 여러 바구니 가운데 지금 나눠 받을 수 있는 것만 고른다(기록을 한 번만 읽는다)
    shareOpen(pieces) {
      const r = readFarm();
      if (!r.ok) return [];
      return pieces.filter((piece) => shareCheck(r.state, ...shareArgs(piece)).ok);
    },
    // 나눠 받는다. 농사 기록의 잠금 안에서 읽고 저장한다(마을의 줍기·심기와 차례를 지킨다). 저장하지 못하면 받지 않은 것이다
    takeShare(piece) {
      const failed = { ok: false, reason: '받은 씨앗을 저장하지 못했습니다 · 다시 해 주세요' };
      return trialFarm ? Promise.resolve(shareNow(piece, true)) : locked(FARM_KEY, () => shareNow(piece, true), failed);
    },
  };
}
