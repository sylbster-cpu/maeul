// 이 브라우저에 두는 기록을 다루는 공통 부분(2026-12-24). 농사, 채집, 낚시, 농원, 섬의 기록이 함께 쓴다.
// 전에는 같은 코드를 생활마다 따로 두었다. 무엇이 맞는 명령인지와 기록의 모양은 각 규칙 파일(farming.js 등)에 있다. three.js 를 부르지 않는다
const LOCKS = () => (typeof navigator !== 'undefined' ? navigator.locks : null);

// 알림을 듣는 쪽(화면)이 던져도 나머지에게 알리고 기록을 끝까지 저장한다. 던진 것은 숨기지 않고 페이지 오류로 알린다
function tell(listeners, what) {
  for (const fn of [...listeners]) {
    try { fn(what); } catch (error) { if (typeof reportError === 'function') reportError(error); else console.error(error); }
  }
}

// 기록 하나를 들고 명령으로만 바꾼다. rules: { validate, apply, inverseOf }
export function createRecordStore(initial, { validate, apply, inverseOf }) {
  let state = initial;
  const listeners = new Set();
  return {
    get state() { return state; },
    can: (cmd) => validate(state, cmd),
    // 검증하고 적용한다. 통과하면 되돌리는 명령(inverse)도 돌려준다
    dispatch(cmd) {
      const result = validate(state, cmd);
      if (!result.ok) return result;
      const inverse = inverseOf(state, cmd);
      state = apply(state, cmd);
      tell(listeners, cmd);
      return { ok: true, inverse };
    },
    // 다른 탭이 저장한 기록으로 바꾼다
    replace(next) { state = next; tell(listeners, { type: 'replace' }); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

// 저장소의 열쇠 하나에 읽고 쓴다. 저장소가 없거나 막혀 있으면 조용히 실패한다.
// 읽지 못한 기록의 원문은 옆(:broken)에, 몇 항목을 뺀 기록의 원문은 :dropped 에 남긴다. 서로 다른 원문은 다섯 벌까지 따로 남는다.
// 다섯 벌이 다 차면 더 남기지 않고 이어 간다. 거절하면 화면에서 자리를 비울 길이 없어 저장이 영영 막힌다.
// 저장소가 거절해 원문을 남기지 못했으면 그 위에 쓰지 않는다. 더 새 판의 기록 위에도 쓰지 않는다.
// aside(result): 몇 항목을 뺀 원문을 다른 이름으로 남기려면 그 이름을 돌려준다
export function createRecordSaver(storage, key, { format, version, empty, parse, serialize, aside = () => null }) {
  const newer = (text) => { try { const d = JSON.parse(text); return d?.format === format && Number(d.version) > version; } catch { return false; } };
  let lost = null; // 옆에 남기지 못한 원문. 남길 때까지 그 위에 쓰지 않는다
  function keep(name, text) {
    try {
      const spots = ['', 2, 3, 4, 5].map((n) => `${key}:${name}${n}`), free = spots.find((s) => storage.getItem(s) === null);
      if (free && !spots.some((s) => storage.getItem(s) === text)) storage.setItem(free, text);
      lost = null;
    } catch { lost = { name, text }; }
    return !lost;
  }
  return {
    available: !!storage,
    load() {
      if (!storage) return null;
      let text = null;
      try { text = storage.getItem(key); } catch { return null; }
      if (text === null) return { ok: true, state: empty(), dropped: 0 };
      const result = parse(text);
      if (!result.ok && !result.newer) keep('broken', text); else if (result.dropped > 0) keep(aside(result) || 'dropped', text);
      return result;
    },
    save(state) {
      if (!storage) return false;
      try {
        const now = storage.getItem(key);
        if (now !== null && newer(now)) return false;
        if (lost && lost.text === now && !keep(lost.name, lost.text)) return false;
        storage.setItem(key, serialize(state));
        return true;
      } catch { return false; }
    },
    // 지금 저장소에 더 새 판의 기록이 있는지 (저장하지 못한 까닭을 알리는 데 쓴다)
    newerStored() { try { const now = storage?.getItem(key) ?? null; return now !== null && newer(now); } catch { return false; } },
    // 저장하지 못한 까닭: 'read'(읽지 못함), 'newer'(더 새 판), 'full'(쓰지 못함)
    whyNot() { try { const now = storage?.getItem(key) ?? null; return now !== null && newer(now) ? 'newer' : 'full'; } catch { return 'read'; } },
  };
}

// 웹 잠금 안에서 한 번 한다. 탭끼리 차례를 지킨다. 잠금이 없거나 얻지 못하면 잠금 없이 한다.
// 이미 시작한 일은 다시 하지 않는다. 일을 마친 뒤 잠금이 거절하면 한 일의 결과를 돌려준다. 일하다 던졌으면 failed 를 돌려주고, failed 가 없으면 그 오류를 던진다
export function withLock(key, work, { locks = LOCKS(), failed } = {}) {
  if (!locks?.request) return Promise.resolve().then(work);
  let ran = false, done = null;
  const run = () => { ran = true; const out = work(); done = { out }; return out; };
  return Promise.resolve().then(() => locks.request(key, run)).catch((error) => { if (!ran) return work(); if (done) return done.out; throw error; })
    .catch((error) => { if (!ran || failed === undefined) throw error; return failed; });
}

// 다른 탭이 저장한 것을 먼저 읽고 명령 하나를 더해 저장한다. cmd 는 명령, 또는 막 읽은 기록을 보고 명령을 만드는 함수다(할 것이 없으면 null).
// 저장소가 있는데 쓰지 못했으면 명령 전으로 되돌린다. 메모리에만 남기면 다음 명령이 옛 기록을 읽어 앞의 것을 소리 없이 지운다.
// 저장소가 아예 없는 브라우저에서는 이번 접속 동안만 남는다.
// 돌려주는 것: { ok, saved, before, inverse } 또는 { ok: false, why, reason }. why: 'rule'(규칙에 맞지 않음), 'read'(읽지 못함), 'newer'(더 새 판), 'full'(쓰지 못함)
export function recordCommand({ key, saver, store, locks }, cmd) {
  return withLock(key, () => {
    const latest = saver.load();
    if (!latest && saver.available) return { ok: false, why: 'read' }; // 지금 저장된 것을 모르는 채로 덮어쓰지 않는다
    if (latest?.ok) store.replace(latest.state);
    const before = store.state, want = typeof cmd === 'function' ? cmd() : cmd;
    if (!want) return { ok: true, saved: true, before };
    const r = store.dispatch(want);
    if (!r.ok) return { ...r, why: 'rule' };
    const saved = saver.save(store.state);
    if (!saved && saver.available) { store.replace(before); return { ok: false, why: saver.whyNot() }; }
    return { ok: true, saved, before, inverse: r.inverse };
  }, { locks });
}
