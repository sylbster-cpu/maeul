// 주민과 이야기한 기록을 읽고 쓴다(2026-12-23, 15단계). 규칙과 명령은 neighbors.js 에 있고 여기는 저장소만 다룬다. three.js 와 DOM 을 부르지 않는다.
// 읽지 못한 기록(깨졌거나 더 새 판) 위에는 쓰지 않는다. 그때와 저장소가 없을 때는 이번 접속 동안만 들고 있는다
import { NEIGHBOR_KEY, emptyNeighbors, readNeighbors, validateNeighbor, applyNeighbor, serializeNeighbors } from './neighbors.js';

// 웹 잠금 안에서 한 번 한다. 잠금이 없거나 얻지 못하면 잠금 없이 한다. 이미 시작한 일은 다시 하지 않는다
export function withNeighborLock(work, locks = typeof navigator !== 'undefined' ? navigator.locks : null) {
  if (!locks?.request) return Promise.resolve().then(work);
  let ran = false;
  const run = () => { ran = true; return work(); };
  return Promise.resolve().then(() => locks.request(NEIGHBOR_KEY, run)).catch((error) => { if (ran) throw error; return work(); });
}

export function createNeighborBook({ storage = null, locks } = {}) {
  let state = emptyNeighbors(), writable = false, problem = false;
  const unsaved = {}; // 쓰지 못한 이야기. 이번 접속 동안 들고 있다가 다음에 쓸 때 함께 적는다
  function withUnsaved(saved) {
    const met = { ...saved.met };
    for (const [who, entry] of Object.entries(unsaved)) if (!met[who] || entry.days > met[who].days) met[who] = entry;
    return { ...saved, met };
  }
  function load() {
    if (!storage) { writable = false; problem = false; return; }
    try {
      const r = readNeighbors(storage.getItem(NEIGHBOR_KEY));
      if (r.ok) { state = withUnsaved(r.state); writable = true; problem = false; } else { writable = false; problem = true; }
    } catch { writable = false; problem = true; }
  }
  // 그날 처음 이야기했으면 적는다. 저장된 것을 먼저 읽는다(다른 탭에서 이미 이야기했을 수 있다).
  // 돌려주는 것: { fresh: 오늘 처음인가, saved: 저장했는가 }. 쓰지 못하면(저장 공간이 없는 등) 이번 접속 동안만 기억한다
  function talk(who, day) {
    return withNeighborLock(() => {
      load();
      const cmd = { type: 'talk', who, day };
      const fresh = validateNeighbor(state, cmd);
      if (fresh) state = applyNeighbor(state, cmd);
      if (!writable) return { fresh, saved: false };
      if (!fresh && !Object.keys(unsaved).length) return { fresh, saved: true };
      // 앞서 쓰지 못한 것이 있으면 새로 적을 것이 없어도 다시 써 본다
      try { storage.setItem(NEIGHBOR_KEY, serializeNeighbors(state)); } catch { unsaved[who] = state.met[who]; return { fresh, saved: false }; }
      for (const k of Object.keys(unsaved)) delete unsaved[k];
      return { fresh, saved: true };
    }, locks);
  }
  load();
  return { load, talk, get state() { return state; }, get problem() { return problem; }, get writable() { return writable; } };
}
