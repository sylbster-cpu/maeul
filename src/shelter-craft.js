// 공동 쉼터에서 만들기 (2026-12-06 사용자 결정 "재료를 써서 만듦").
// 기기 안의 채집 기록(gathering.js)을 읽어 주운 것을 쓰고 만든 수를 적는다. 쉼터 서버(Firebase)에는 아무것도 보내지 않는다.
// 쉼터에는 놓은 가구의 종류만 간다(AGENTS.md 규칙 6: 채집 기록을 Firebase 와 섞지 않는다).
// 기록을 바꾸는 것은 채집 규칙의 명령(craft)을 거친다. three.js 를 부르지 않는다.
import { CRAFT, GATHER, createGatherSaver, createGatherStore, craftCheck, craftCostText, madeCount, placedFound } from './gathering.js';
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
  // 집에 놓아 둔 주운 것은 쓰지 못한다. 집 저장은 읽기만 한다. 읽지 못하면 놓인 것이 없는 것으로 본다
  function placed() {
    if (trialStore || !storage) return null;
    try {
      const text = storage.getItem(SAVE_KEY);
      const house = text === null ? null : parseHouse(text);
      return house?.ok ? placedFound(house.state) : null;
    } catch { return null; }
  }
  return {
    trial: !!trialStore,
    items: Object.keys(CRAFT),
    costText: craftCostText,
    // 이 기기에서 만든 수
    made(item) { const r = read(); return r.ok ? madeCount(r.state, item) : 0; },
    // 지금 만들 수 있는가
    check(item) { const r = read(); return r.ok ? craftCheck(r.state, item, placed()) : { ok: false, reason: r.reason, lack: {} }; },
    // 만든다. 저장하지 못하면 만들지 않은 것이다
    craft(item) {
      const r = read();
      if (!r.ok) return r;
      const can = craftCheck(r.state, item, placed());
      if (!can.ok) return can;
      const store = trialStore || createGatherStore(r.state);
      const done = store.dispatch({ type: 'craft', item });
      if (!done.ok) return done;
      if (saver && !saver.save(store.state)) return { ok: false, reason: '만든 것을 저장하지 못했습니다 · 다시 해 주세요' };
      return { ok: true, made: madeCount(store.state, item) };
    },
  };
}
