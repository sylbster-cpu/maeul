// 공동 쉼터에서 만들기 (2026-12-06 사용자 결정 "재료를 써서 만듦").
// 기기 안의 채집 기록(gathering.js)을 읽어 주운 것을 쓰고 만든 수를 적는다. 쉼터 서버(Firebase)에는 아무것도 보내지 않는다.
// 쉼터에는 놓은 가구의 종류만 간다(AGENTS.md 규칙 6: 채집 기록을 Firebase 와 섞지 않는다).
// 기록을 바꾸는 것은 채집 규칙의 명령(craft)을 거친다. three.js 를 부르지 않는다.
import { CRAFT, GATHER, GATHER_KEY, createGatherSaver, createGatherStore, craftCheck, craftCostText, madeCount, placedFound } from './gathering.js';
import { parse as parseHouse, SAVE_KEY } from './save.js';

// storage: 기기 저장소(없으면 만들 수 없다). trial: { 종류: 수 } 를 주면 저장소 대신 체험용 재료로 만든다(조작 체험 화면)
export function createCrafting({ storage = null, trial = null } = {}) {
  const saver = trial ? null : createGatherSaver(storage);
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
    items: Object.keys(CRAFT),
    costText: craftCostText,
    // 이 기기에서 만든 수
    made(item) { const r = read(); return r.ok ? madeCount(r.state, item) : 0; },
    // 지금 만들 수 있는가
    check(item) { const { state, ...can } = checkNow(item); return can; },
    // 만든다. 결과를 약속(Promise)으로 돌려준다. 저장하지 못하면 만들지 않은 것이다.
    // 줍기(gathering-play.js 의 record)와 같은 웹 잠금 안에서 읽고 저장한다. 다른 탭의 줍기와 차례를 지켜, 그사이에 주운 것을
    // 덮어쓰지 않는다(2026-12-07 GPT 검토). 웹 잠금이 없는 브라우저에서는 잠금 없이 한 번에 읽고 저장한다(그 틈은 남는다)
    craft(item) {
      if (trialStore) return Promise.resolve(craftNow(item));
      const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
      if (!locks?.request) return Promise.resolve(craftNow(item));
      let ran = false;
      const run = () => { ran = true; return craftNow(item); };
      // 잠금을 얻지 못했을 때만 잠금 없이 한다. 이미 했으면 다시 하지 않는다
      return Promise.resolve(locks.request(globalThis.window?.__maeulPreviewLockName?.(GATHER_KEY)??GATHER_KEY, run)).catch(() => (ran ? { ok: false, reason: '만든 것을 저장하지 못했습니다 · 다시 해 주세요' } : craftNow(item)));
    },
  };
}
