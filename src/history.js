// 되돌리기와 다시 하기. 플레이어 한 명이 한 번 접속해 있는 동안의 기록이다.
// 기록하는 것은 명령이다: 앞으로 가는 명령(forward)과 그것을 되돌리는 명령(backward).
// 되돌릴 때는 반대 명령을 보통 명령처럼 다시 검증한다. 그사이 상태가 바뀌어 맞지 않으면
// 아무것도 바꾸지 않고 거절하며, 그 기록은 버린다. (나중에 공동 마을에서도 같은 규칙을 쓴다)
// guard(cmds) 를 주면 새 조작(run)을 보내기 전에 한 번 더 본다. 집 규칙 밖의 제한(가진 만큼만 놓는 주운 것, gathering.js)이다.
// 되돌리기·다시 하기에는 걸지 않는다. 이번 접속에서 이미 있었던 상태로만 돌아가므로 새로 늘어나는 것이 없고,
// 가져온 친구 집처럼 처음부터 가진 것보다 많이 놓인 집도 치운 뒤 원래대로 되돌릴 수 있어야 하기 때문이다(PR #42 GPT 검토 2).
// 그 전제가 깨지는 때가 하나 있다: 치운 것을 그사이 써 버렸을 때(주민에게 건넴, 만들기). guardBack(cmds) 가 다시 놓을 수 없는
// 물건의 id 를 알려 주면(skip) 그것만 빼고 나머지를 되돌린다(모두 치운 뒤 솔방울 하나를 건넸다고 가구까지 잃지 않는다. 2026-12-24).
// three.js 를 불러오지 않는다.

export function createHistory(store, { limit = 100, guard = null, guardBack = null } = {}) {
  const undoStack = [];
  const redoStack = [];
  let open = null; // 끌기처럼 여러 번에 걸친 조작을 한 묶음으로 모으는 중
  const listeners = new Set();

  const blank = () => ({ forward: [], backward: [] });
  const notify = () => { const st = api.status(); for (const fn of listeners) fn(st); };
  function push(entry) {
    undoStack.push(entry);
    if (undoStack.length > limit) undoStack.shift();
    redoStack.length = 0; // 새 조작을 하면 다시 하기 기록은 사라진다
    notify();
  }

  // 집터 전체를 갈아 끼우면 (불러오기 등) 기록이 맞지 않으므로 비운다
  store.subscribe((cmd) => {
    if (cmd.type !== 'replace') return;
    undoStack.length = 0;
    redoStack.length = 0;
    open = null;
    notify();
  });

  // 쓸 수 없는 물건의 명령을 기록의 양쪽에서 뺀다. 빼고 나니 할 것이 없으면 거절한다.
  // 그 물건은 다시 놓이지 않으므로 남은 기록에서도 뺀다(두면 그 물건이 낀 묶음이 통째로 어긋난다)
  function usable(entry, cmds) {
    const g = guardBack?.(cmds);
    if (!g?.skip?.length) return { entry, note: null };
    const keep = (c) => !g.skip.includes(c.id);
    const without = (e) => ({ forward: e.forward.filter(keep), backward: e.backward.filter(keep) });
    const alive = (e) => e.forward.length > 0 && e.backward.length > 0;
    for (const stack of [undoStack, redoStack]) stack.splice(0, stack.length, ...stack.map(without).filter(alive));
    const left = without(entry);
    return alive(left) ? { entry: left, note: g.note } : { entry: null, note: g.note };
  }

  const spacesOf = (cmds) => [...new Set(cmds.map((c) => c.space).filter(Boolean))]; // 어디의 것이 바뀌었는지(다른 곳의 것이면 화면이 알린다, input.js)
  const api = {
    // 명령들을 보내고 하나의 기록으로 남긴다. 통과하지 못한 명령은 건너뛴다.
    run(cmds) {
      const g = guard?.(cmds);
      if (g && !g.ok) return { ok: false, done: 0, reason: g.reason };
      const entry = open || blank();
      let done = 0;
      let failure = null;
      cmds.forEach((cmd, i) => {
        const r = store.dispatch(cmd, { batch: cmds.length > 1, last: i === cmds.length - 1 });
        if (!r.ok) { failure ||= r; return; }
        done++;
        entry.forward.push(cmd);
        entry.backward.unshift(...r.inverse);
      });
      if (!open && done) push(entry);
      return done ? { ok: true, done } : { ok: false, done: 0, reason: failure?.reason };
    },
    begin() { if (!open) open = blank(); },
    end() {
      const entry = open;
      open = null;
      if (entry && entry.forward.length) push(entry);
    },
    undo() {
      api.end();
      const entry = undoStack.pop();
      if (!entry) return { ok: false, reason: '되돌릴 것이 없습니다' };
      const { entry: back, note } = usable(entry, entry.backward);
      if (!back) { notify(); return { ok: false, reason: note }; }
      const r = store.transact(back.backward, { history: 'undo' });
      if (!r.ok) { notify(); return { ok: false, reason: '그사이 바뀐 것이 있어 되돌리지 못했습니다' }; }
      redoStack.push(back);
      notify();
      return { ok: true, ...(note && { note }), spaces: spacesOf(back.backward) };
    },
    redo() {
      api.end();
      const entry = redoStack.pop();
      if (!entry) return { ok: false, reason: '다시 할 것이 없습니다' };
      const { entry: again, note } = usable(entry, entry.forward);
      if (!again) { notify(); return { ok: false, reason: note }; }
      const r = store.transact(again.forward, { history: 'redo' });
      if (!r.ok) { notify(); return { ok: false, reason: '그사이 바뀐 것이 있어 다시 하지 못했습니다' }; }
      undoStack.push(again);
      notify();
      return { ok: true, ...(note && { note }), spaces: spacesOf(again.forward) };
    },
    status: () => ({ canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 }),
    // 보내기 전에 guard 로만 본다 (미리보기의 색)
    check: (cmds) => guard?.(cmds) || { ok: true },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
}
