import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GATHER, GATHER_ORDER, DAILY_FINDS, DAILY_TRAIL_FINDS, SPECIAL_ID, findsForDay, findById, createGatherState, createGatherStore, pickedOn,
  validate, apply, inverseOf, serializeGather, parseGather, createGatherSaver, GATHER_KEY, GATHER_VERSION, validDay,
  CRAFT, CRAFT_ORDER, ownedFound, spentFound, madeCount, craftCheck, craftCostText, craftSpend,
  kstSlot, nextSlotHour, specialForDay, SLOTS, SLOT_HOURS,
} from '../src/gathering.js';
import { createGathering } from '../src/gathering-play.js';
import { GATHER_SPOTS, discoveryForDay, discoverySiteForDay, TRAIL_GATHER_SPOTS, trailNearest } from '../src/forest.js';
import { TREES, TREE_RADIUS } from '../src/parts.js';

const DAY = '2026-11-24';
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }; };

test('같은 날·시간대면 주울 거리가 같고, 숲 6곳·숲길 4곳과 오늘의 발견 하나다', () => {
  const a = findsForDay(DAY, 0), b = findsForDay(DAY, 0);
  assert.deepEqual(a, b);
  assert.equal(a.length, DAILY_FINDS + DAILY_TRAIL_FINDS + 1);
  assert.equal(new Set(a.map((f) => f.id)).size, a.length);
  const special = a.find((f) => f.special);
  assert.equal(special.id, SPECIAL_ID);
  assert.equal(special.kind, discoveryForDay(DAY).id);
  assert.deepEqual({ x: special.x, z: special.z }, discoverySiteForDay(DAY));
  const forest = a.filter((x) => !x.special && /:s\d+$/.test(x.id)), trail = a.filter((x) => /:t\d+$/.test(x.id));
  assert.equal(forest.length, DAILY_FINDS);
  assert.equal(trail.length, DAILY_TRAIL_FINDS);
  for (const f of forest) assert.ok(GATHER_SPOTS.some((s) => s.x === f.x && s.z === f.z));
  for (const f of trail) assert.ok(TRAIL_GATHER_SPOTS.some((s) => s.x === f.x && s.z === f.z));
});
// 쉼터로 가는 숲길의 주울 거리(2026-12-01). 숲길이 생기기 전과 같은 날·시간대면 숲의 것은 그대로다(main 의 코드로 뽑아 둔 값).
// 2026-12-23(14단계): 때에 따라 종류의 몫이 달라졌다. 2026-12-24: 계절에 따라서도 달라진다(GATHER_SEASONS).
// 그래서 보기는 어느 배수도 붙지 않는 때에서 고른다: 계절을 곱하지 않는 여름 주(2026-12-07 주, 2027-01-04 주)의 맑은 밤과 늦은 낮.
// 2026-12-24에 main(272c4e6)의 코드로 뽑았다. 자리와 id 는 어느 때에도 전과 같다
test('숲길 주울 거리가 생겨도 숲의 주울 거리는 전과 같은 자리·종류·크기다', () => {
  const before = {
    '2026-12-08#0': [['0:s0', 'mushroom', 2.1], ['0:s1', 'mushroom', 2.1], ['0:s7', 'pinecone', 4.9], ['0:s9', 'pinecone', 3.9], ['0:s10', 'mushroom', 4.3], ['0:s11', 'feather', 10.8]],
    '2026-12-12#5': [['5:s3', 'feather', 6.3], ['5:s4', 'mushroom', 3.5], ['5:s6', 'pinecone', 7.4], ['5:s7', 'mushroom', 3.3], ['5:s9', 'pinecone', 5.8], ['5:s11', 'pinecone', 8]],
    '2027-01-09#0': [['0:s0', 'pinecone', 3.9], ['0:s1', 'pinecone', 8.2], ['0:s4', 'pinecone', 4.9], ['0:s7', 'pinecone', 8.3], ['0:s10', 'pinecone', 4.5], ['0:s11', 'feather', 8.4]],
  };
  for (const [key, want] of Object.entries(before)) {
    const [day, slot] = key.split('#');
    assert.deepEqual(findsForDay(day, Number(slot)).filter((f) => /:s\d+$/.test(f.id)).map((f) => [f.id, f.kind, f.size]), want, key);
  }
});
test('숲길 주울 거리는 걷는 띠 안 길 가장자리에 서로 떨어져 있고, 찾을 수 있고 주울 수 있다', () => {
  assert.equal(TRAIL_GATHER_SPOTS.length, 10);
  for (const s of TRAIL_GATHER_SPOTS) {
    const n = trailNearest(s.x, s.z);
    assert.ok(n.d > 0.6 && n.d < 1.2, JSON.stringify({ s, d: n.d }));
  }
  for (let i = 1; i < TRAIL_GATHER_SPOTS.length; i++) {
    const a = TRAIL_GATHER_SPOTS[i - 1], b = TRAIL_GATHER_SPOTS[i];
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2.5);
  }
  const t = findsForDay(DAY, 2).find((f) => /:t\d+$/.test(f.id));
  assert.deepEqual(findById(DAY, t.id), t);
  assert.equal(findById(DAY, '2:t99'), null);
  const store = createGatherStore();
  assert.ok(store.dispatch({ type: 'pick', day: DAY, id: t.id }).ok);
  assert.ok(pickedOn(store.state, DAY).includes(t.id));
});
test('날이 바뀌면 자리나 크기가 달라진다 (같은 시간대끼리)', () => {
  const days = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'];
  const keys = days.map((d) => JSON.stringify(findsForDay(d, 0).map((f) => [f.id, f.kind, f.size])));
  assert.equal(new Set(keys).size, days.length);
});
test('크기는 범위 안이고, 오늘의 발견은 그날 어느 시간대의 같은 종류 보통 것보다 언제나 크다 (100일 × 8시간대)', () => {
  for (let d = 0; d < 100 * SLOTS; d++) {
    const day = new Date(Date.UTC(2026, 0, 1) + Math.floor(d / SLOTS) * 864e5).toISOString().slice(0, 10);
    const finds = findsForDay(day, d % SLOTS);
    const special = finds.find((f) => f.special);
    for (const f of finds) {
      assert.ok(f.size >= GATHER[f.kind].min && f.size <= GATHER[f.kind].max, `${day} ${f.kind} ${f.size}`);
      if (!f.special && f.kind === special.kind) assert.ok(f.size < special.size, `${day} ${f.size} < ${special.size}`);
    }
  }
});
test('주울 자리는 나무줄기에서 떨어져 있어 걸어가 닿을 수 있다', () => {
  for (const s of GATHER_SPOTS) assert.ok(TREES.every(([x, z]) => Math.hypot(s.x - x, s.z - z) > TREE_RADIUS + 0.9), JSON.stringify(s));
});
test('줍기: 종류별 가장 큰 것·처음 주운 날·수를 남기고, 같은 자리는 하루에 한 번만', () => {
  const store = createGatherStore();
  const finds = findsForDay(DAY, 0);
  const pine = finds.filter((f) => f.kind === finds[0].kind);
  for (const f of pine) assert.ok(store.dispatch({ type: 'pick', day: DAY, id: f.id }).ok);
  const entry = store.state.log[finds[0].kind];
  assert.equal(entry.count, pine.length);
  assert.equal(entry.best, Math.max(...pine.map((f) => f.size)));
  assert.equal(entry.first, DAY);
  assert.deepEqual(pickedOn(store.state, DAY), pine.map((f) => f.id));
  assert.equal(store.dispatch({ type: 'pick', day: DAY, id: finds[0].id }).ok, false);
});
test('날이 바뀌면 주운 자리가 비워지고, 처음 주운 날은 그대로다', () => {
  const store = createGatherStore();
  const a = findsForDay('2026-11-24', 0)[0];
  store.dispatch({ type: 'pick', day: '2026-11-24', id: a.id });
  const b = findsForDay('2026-11-25', 0)[0];
  assert.ok(store.dispatch({ type: 'pick', day: '2026-11-25', id: b.id }).ok);
  assert.deepEqual(pickedOn(store.state, '2026-11-25'), [b.id]);
  assert.deepEqual(pickedOn(store.state, '2026-11-24'), []);
  if (b.kind === a.kind) assert.equal(store.state.log[a.kind].first, '2026-11-24');
});
test('명령에는 종류와 크기가 없어 지어낼 수 없고, 잘못된 명령은 거절한다', () => {
  const s = createGatherState();
  assert.equal(validate(s, { type: 'pick', day: DAY, id: 's99' }).ok, false);
  assert.equal(validate(s, { type: 'pick', day: '2026/11/24', id: 's0' }).ok, false);
  assert.equal(validate(s, { type: 'nope' }).ok, false);
  assert.equal(validate(s, { type: 'setGatherEntry', kind: 'pinecone', entry: { best: 99, first: DAY, count: 1 } }).ok, false);
  assert.equal(validate(s, { type: 'setPicked', day: DAY, picked: ['s0', 's0'] }).ok, false);
});
test('줍기를 되돌리는 명령은 앞 상태를 그대로 되살린다', () => {
  let s = createGatherState();
  for (const f of findsForDay(DAY, 0)) {
    const cmd = { type: 'pick', day: DAY, id: f.id };
    const before = s;
    const back = inverseOf(s, cmd);
    s = apply(s, cmd);
    assert.ok(validate(s, back).ok);
    assert.deepEqual(apply(s, back), before);
    s = apply(before, cmd);
  }
});
test('저장 글자를 되읽으면 같고, 맞지 않는 항목은 빼며, 더 새 판은 읽지 않는다', () => {
  const store = createGatherStore();
  for (const f of findsForDay(DAY, 0).slice(0, 3)) store.dispatch({ type: 'pick', day: DAY, id: f.id });
  const back = parseGather(serializeGather(store.state));
  assert.ok(back.ok);
  assert.deepEqual(back.state, store.state);
  const broken = JSON.parse(serializeGather(store.state));
  broken.log.mushroom = { best: 999, first: DAY, count: 1 };
  broken.picked = ['s99'];
  const fixed = parseGather(JSON.stringify(broken));
  assert.ok(fixed.ok && fixed.dropped === 2 && !fixed.state.log.mushroom && fixed.state.picked.length === 0);
  assert.equal(parseGather(JSON.stringify({ format: 'gather-log', version: GATHER_VERSION + 1, log: {} })).newer, true);
  assert.equal(parseGather('{').ok, false);
});
test('저장소: 처음엔 빈 기록, 망가진 기록은 옆에 남기고, 더 새 판 위에는 쓰지 않는다', () => {
  const st = memory();
  const saver = createGatherSaver(st);
  assert.deepEqual(saver.load().state, createGatherState());
  st.setItem(GATHER_KEY, 'not json');
  assert.equal(saver.load().ok, false);
  assert.equal(st.getItem(`${GATHER_KEY}:broken`), 'not json');
  st.setItem(GATHER_KEY, JSON.stringify({ format: 'gather-log', version: GATHER_VERSION + 1, log: {} }));
  assert.equal(saver.save(createGatherState()), false);
  assert.equal(saver.newerStored(), true);
  assert.equal(createGatherSaver(null).load(), null);
});
test('종류는 숲의 발견물 세 가지다', () => {
  assert.deepEqual(GATHER_ORDER, ['pinecone', 'mushroom', 'feather']);
  assert.equal(findById(DAY, SPECIAL_ID).special, true);
});

// ---- PR #41 GPT 검토 2·3 ----
test('달력에 없는 날짜는 거절하고, 손상된 날짜가 든 기록을 읽어도 예외로 끝나지 않는다', () => {
  assert.equal(validDay('2026-13-01'), false);
  assert.equal(validDay('2026-02-30'), false);
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(validate(createGatherState(), { type: 'pick', day: '2026-02-30', id: 's0' }).ok, false);
  const r = parseGather(JSON.stringify({ format: 'gather-log', version: 2, log: { pinecone: { best: 5, first: '2026-02-30', count: 1 } }, day: '2026-13-01', picked: ['0:s0'] }));
  assert.ok(r.ok && r.dropped === 2 && !r.state.log.pinecone && r.state.day === null);
  assert.equal(parseGather(JSON.stringify({ format: 'gather-log', version: 2, log: { pinecone: null }, picked: 5, day: 7 })).ok, true);
  assert.doesNotThrow(() => parseGather('{"format":"gather-log","version":2,"log":{"__proto__":{"best":1}}}'));
  const st = memory();
  st.setItem(GATHER_KEY, JSON.stringify({ format: 'gather-log', version: 2, log: {}, day: '2026-13-01', picked: ['0:s0'] }));
  assert.doesNotThrow(() => createGatherSaver(st).load());
});
test('저장소에 쓰지 못하면 줍기 전으로 되돌려, 다음 줍기가 앞의 것을 소리 없이 지우지 않는다', async () => {
  let fail = true;
  const st = memory();
  const setItem = st.setItem;
  st.setItem = (k, v) => { if (k === GATHER_KEY && fail) { fail = false; throw new Error('가득 참'); } setItem(k, v); };
  const toasts = [];
  const character = { place: 'yard', pos: { x: 99, z: 99 } };
  const view = { forest: { setPicked() {}, found() {}, pick() {} } };
  const g = createGathering({ character, view, ui: { toast: (t, k) => toasts.push(k || 'info') }, audio: { play() {} }, storage: st, now: () => new Date('2026-11-24T03:00:00Z') });
  const [a, b] = findsForDay(DAY, kstSlot(new Date('2026-11-24T03:00:00Z')).slot).filter((f) => !f.special);
  const visit = async (f) => { character.pos = { x: f.x, z: f.z }; g.update(0.016); await new Promise((r) => setTimeout(r, 10)); character.pos = { x: 99, z: 99 }; g.update(0.016); };
  await visit(a);
  assert.deepEqual(g.store.state.picked, [], '저장 실패면 줍지 않은 상태로 돌아간다');
  assert.ok(toasts.includes('error'));
  assert.ok(g.left.some((f) => f.id === a.id), '숲에 다시 보인다');
  await visit(b);
  await visit(a);
  const saved = JSON.parse(st.getItem(GATHER_KEY));
  assert.deepEqual([...saved.picked].sort(), [a.id, b.id].sort());
  assert.deepEqual([...g.store.state.picked].sort(), [a.id, b.id].sort());
});
test('저장소가 아예 없는 브라우저에서는 이번 접속 동안만 줍기가 남는다', async () => {
  const character = { place: 'yard', pos: { x: 99, z: 99 } };
  const toasts = [];
  const g = createGathering({ character, view: { forest: { setPicked() {}, found() {}, pick() {} } }, ui: { toast: (t, k) => toasts.push(t) }, audio: { play() {} }, storage: null, now: () => new Date('2026-11-24T03:00:00Z') });
  const f = findsForDay(DAY, kstSlot(new Date('2026-11-24T03:00:00Z')).slot).find((x) => !x.special);
  character.pos = { x: f.x, z: f.z }; g.update(0.016); await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(g.store.state.picked, [f.id]);
  assert.ok(toasts.some((t) => t.includes('이번 접속 동안만')));
});

// ---- 2026-11-25 사용자 결정: 같은 날에도 3시간마다 다시 놓인다 ----
test('한국 시각으로 시간대를 가른다 (3시간씩 8개, 자정에 날이 바뀐다)', () => {
  assert.equal(SLOT_HOURS, 3);
  assert.equal(SLOTS, 8);
  assert.deepEqual(kstSlot(new Date('2026-11-24T17:59:59Z')), { day: '2026-11-25', slot: 0 });
  assert.deepEqual(kstSlot(new Date('2026-11-24T18:00:00Z')), { day: '2026-11-25', slot: 1 });
  assert.deepEqual(kstSlot(new Date('2026-11-24T14:59:59Z')), { day: '2026-11-24', slot: 7 });
  assert.deepEqual(kstSlot(new Date('2026-11-24T15:00:00Z')), { day: '2026-11-25', slot: 0 });
  assert.equal(nextSlotHour(0), 3);
  assert.equal(nextSlotHour(7), 0);
});
test('시간대마다 새로 놓이고, 오늘의 발견은 하루 내내 같다', () => {
  const all = Array.from({ length: SLOTS }, (_, s) => findsForDay(DAY, s));
  const keys = all.map((f) => JSON.stringify(f.filter((x) => !x.special).map((x) => [x.x, x.z, x.kind, x.size])));
  assert.ok(new Set(keys).size >= SLOTS - 1, '시간대마다 거의 다 다르다');
  for (const [s, finds] of all.entries()) {
    assert.ok(finds.filter((f) => !f.special).every((f) => f.id.startsWith(`${s}:`)));
    assert.deepEqual(finds.find((f) => f.special), specialForDay(DAY));
  }
});
test('앞 시간대에 주운 것은 다음 시간대의 것을 막지 않고, 오늘의 발견은 하루에 한 번만', () => {
  const store = createGatherStore();
  const a = findsForDay(DAY, 2).find((f) => !f.special);
  const b = findsForDay(DAY, 3).find((f) => !f.special && f.x === a.x && f.z === a.z) || findsForDay(DAY, 3).find((f) => !f.special);
  assert.ok(store.dispatch({ type: 'pick', day: DAY, id: a.id }).ok);
  assert.ok(store.dispatch({ type: 'pick', day: DAY, id: b.id }).ok);
  assert.ok(store.dispatch({ type: 'pick', day: DAY, id: SPECIAL_ID }).ok);
  assert.equal(store.dispatch({ type: 'pick', day: DAY, id: SPECIAL_ID }).ok, false);
  assert.equal(validate(store.state, { type: 'pick', day: DAY, id: 's3' }).ok, false, '시간대 없는 옛 id 는 받지 않는다');
  assert.equal(validate(store.state, { type: 'pick', day: DAY, id: '9:s3' }).ok, false);
});
test('1판 기록(미리 보기)은 종류별 기록을 남기고, 그날 주운 자리만 비워 2판으로 옮긴다', () => {
  const old = JSON.stringify({ format: 'gather-log', version: 1, log: { pinecone: { best: 9.5, first: '2026-11-24', count: 2 } }, day: '2026-11-24', picked: ['special', 's0'] });
  const r = parseGather(old);
  assert.ok(r.ok && r.dropped === 0);
  assert.deepEqual(r.state.log, { pinecone: { best: 9.5, first: '2026-11-24', count: 2 } });
  assert.equal(r.state.day, null);
  assert.ok(GATHER_VERSION >= 4);
});
test('모르는 자리 id 가 섞인 기록은 아는 자리만 남긴다(숲길 자리를 늘이기 전 미리 보기 기록)', () => {
  const day = DAY, forest = findsForDay(day, 0).filter((f) => /:s\d+$/.test(f.id)).slice(0, 2).map((f) => f.id);
  const text = JSON.stringify({ format: 'gather-log', version: 3, log: {}, day, picked: ['special', ...forest, '0:t99', '1:t42'] });
  const r = parseGather(text);
  assert.ok(r.ok);
  assert.deepEqual(r.state.picked, ['special', ...forest]);
  assert.equal(r.dropped, 2);
});
test('2판 기록은 그대로 3판을 거쳐 4판이 된다(숲길 주울 거리가 생기며 판 번호만 올렸다)', () => {
  const day = DAY, id = findsForDay(day, 0).find((f) => /:s\d+$/.test(f.id)).id;
  const old = JSON.stringify({ format: 'gather-log', version: 2, log: { pinecone: { best: 9.5, first: '2026-11-24', count: 2 } }, day, picked: ['special', id] });
  const r = parseGather(old);
  assert.ok(r.ok && r.dropped === 0);
  assert.equal(r.state.version, GATHER_VERSION);
  assert.deepEqual(r.state.picked, ['special', id]);
  // 3판 게임이 쓴 숲길 것도 다시 읽힌다
  const t = findsForDay(day, 0).find((f) => /:t\d+$/.test(f.id)).id;
  const again = parseGather(serializeGather({ ...r.state, picked: [...r.state.picked, t] }));
  assert.ok(again.ok && again.dropped === 0 && again.state.picked.includes(t));
});
test('시간대가 바뀌면 알려서, 열린 기록 창이 남은 수와 다음 시각을 고칠 수 있다 (PR #41 GPT 재검토 3)', () => {
  let t = Date.parse('2026-11-24T03:00:00Z');
  const seen = [];
  const g = createGathering({ character: { place: 'house', pos: { x: 0, z: 0 } }, view: { forest: { setPicked: (d, s) => seen.push(s) } }, ui: { toast() {} }, audio: { play() {} }, storage: null, now: () => new Date(t) });
  let calls = 0;
  g.subscribe(() => calls++);
  const slot = g.slot;
  t += 3 * 3600 * 1000;
  g.update(5);
  assert.equal(g.slot, (slot + 1) % SLOTS);
  assert.equal(calls, 1);
  assert.equal(seen.at(-1), g.slot, '숲 화면에도 새 시간대를 알린다');
  g.update(5);
  assert.equal(calls, 1, '바뀌지 않으면 알리지 않는다');
});

// ---- 만들기 (2026-12-06 사용자 결정 "재료를 써서 만듦") ----
const withLog = (counts) => {
  const store = createGatherStore();
  for (const [kind, count] of Object.entries(counts)) {
    assert.ok(store.dispatch({ type: 'setGatherEntry', kind, entry: { best: GATHER[kind].min, first: DAY, count } }).ok);
  }
  return store;
};
test('만들 것마다 드는 수가 있고, 아는 주운 것만 쓴다', () => {
  assert.deepEqual(CRAFT_ORDER, ['campfire', 'mushroom_lamp']);
  for (const item of CRAFT_ORDER) {
    const cost = Object.entries(CRAFT[item].cost);
    assert.ok(cost.length >= 1);
    for (const [kind, n] of cost) assert.ok(GATHER_ORDER.includes(kind) && Number.isInteger(n) && n >= 1);
  }
  assert.equal(craftCostText('campfire'), '솔방울 4개');
});
test('만들면 주운 것이 드는 만큼 줄고 만든 수가 는다. 모자라면 만들지 못한다', () => {
  const store = withLog({ pinecone: 5, mushroom: 2 });
  assert.equal(store.can({ type: 'craft', item: 'mushroom_lamp' }).ok, false, '버섯 2개로는 버섯 등불을 만들지 못한다');
  assert.equal(store.can({ type: 'craft', item: 'nothing' }).ok, false);
  assert.equal(store.can({ type: 'craft', item: 'constructor' }).ok, false);
  const before = store.state;
  const r = store.dispatch({ type: 'craft', item: 'campfire' });
  assert.ok(r.ok);
  assert.deepEqual(before.spent, {}, '받은 상태는 고치지 않는다');
  assert.deepEqual(store.state.spent, { pinecone: 4 });
  assert.deepEqual(store.state.made, { campfire: 1 });
  assert.equal(store.state.log.pinecone.count, 5, '주운 수(기록)는 그대로다');
  assert.deepEqual(ownedFound(store.state), { pinecone: 1, mushroom: 2, feather: 0 });
  assert.deepEqual(spentFound(store.state), { pinecone: 4, mushroom: 0, feather: 0 });
  assert.equal(madeCount(store.state, 'campfire'), 1);
  assert.equal(madeCount(store.state, 'mushroom_lamp'), 0);
  assert.equal(store.dispatch({ type: 'craft', item: 'campfire' }).ok, false, '남은 솔방울 1개로는 하나 더 만들지 못한다');
  // 되돌리는 명령
  assert.deepEqual(r.inverse, { type: 'setCrafted', spent: {}, made: {} });
  assert.ok(store.dispatch(r.inverse).ok);
  assert.deepEqual(store.state.spent, {});
  assert.deepEqual(store.state.made, {});
  assert.deepEqual(ownedFound(store.state), { pinecone: 5, mushroom: 2, feather: 0 });
});
test('쓴 수는 주운 수를 넘지 못하고, 쓴 뒤에는 그보다 적게 고치지 못한다', () => {
  const store = withLog({ pinecone: 4 });
  assert.equal(store.can({ type: 'setCrafted', spent: { pinecone: 5 }, made: {} }).ok, false);
  assert.equal(store.can({ type: 'setCrafted', spent: { pinecone: 0 }, made: {} }).ok, false, '0 은 적지 않는다');
  assert.equal(store.can({ type: 'setCrafted', spent: { rock: 1 }, made: {} }).ok, false);
  assert.equal(store.can({ type: 'setCrafted', spent: {}, made: { throne: 1 } }).ok, false);
  assert.equal(store.can({ type: 'setCrafted', spent: [], made: {} }).ok, false);
  assert.ok(store.dispatch({ type: 'craft', item: 'campfire' }).ok);
  assert.equal(store.can({ type: 'setGatherEntry', kind: 'pinecone', entry: { best: 5, first: DAY, count: 3 } }).ok, false);
  assert.equal(store.can({ type: 'setGatherEntry', kind: 'pinecone', entry: null }).ok, false);
  assert.ok(store.can({ type: 'setGatherEntry', kind: 'pinecone', entry: { best: 5, first: DAY, count: 4 } }).ok);
});
test('집에 놓아 둔 것은 만드는 데 쓰지 못한다(craftCheck)', () => {
  const store = withLog({ pinecone: 5 });
  assert.ok(craftCheck(store.state, 'campfire').ok);
  assert.ok(craftCheck(store.state, 'campfire', { pinecone: 1 }).ok);
  const held = craftCheck(store.state, 'campfire', { pinecone: 2 });
  assert.equal(held.ok, false);
  assert.deepEqual(held.lack, { pinecone: { need: 4, free: 3, placed: 2 } });
  assert.match(held.reason, /집에 놓은 것을 치우면/);
  const none = craftCheck(createGatherState(), 'campfire');
  assert.equal(none.ok, false);
  assert.match(none.reason, /솔방울이 4개 필요합니다.*숲에서/);
  assert.equal(craftCheck(store.state, 'nothing').ok, false);
});
test('3판 기록은 쓴 것도 만든 것도 없는 4판이 되고, 4판은 쓴 수와 만든 수를 그대로 되읽는다', () => {
  const old = JSON.stringify({ format: 'gather-log', version: 3, log: { pinecone: { best: 9.5, first: DAY, count: 6 } }, day: null, picked: [] });
  const r = parseGather(old);
  assert.ok(r.ok && r.dropped === 0);
  assert.equal(r.state.version, GATHER_VERSION);
  assert.deepEqual(r.state.spent, {});
  assert.deepEqual(r.state.made, {});
  const store = createGatherStore(r.state);
  assert.ok(store.dispatch({ type: 'craft', item: 'campfire' }).ok);
  const text = serializeGather(store.state);
  assert.equal(JSON.parse(text).version, GATHER_VERSION);
  const again = parseGather(text);
  assert.ok(again.ok && again.dropped === 0);
  assert.deepEqual(again.state.spent, { pinecone: 4 });
  assert.deepEqual(again.state.made, { campfire: 1 });
  assert.deepEqual(again.state.log, store.state.log);
});
test('맞지 않는 만들기 기록은 만든 수를 믿고 쓴 수를 그에 맞춘다. 주운 수로 치를 수 없는 만큼은 만든 수에서 뺀다', () => {
  const read = (log, spent, made) => parseGather(JSON.stringify({ format: 'gather-log', version: 4, day: null, picked: [], spent, made,
    log: Object.fromEntries(Object.entries(log).map(([k, count]) => [k, { best: GATHER[k].min, first: DAY, count }])) }));
  // 쓴 수가 빠진 기록: 만든 것을 잃지 않고 쓴 수를 채운다(2026-12-07 GPT 검토: 쓰지 않고 만든 기록이 그대로 읽혔다)
  let r = read({ pinecone: 9 }, {}, { campfire: 2 });
  assert.ok(r.ok && r.repaired);
  assert.equal(r.dropped, 1);
  assert.deepEqual(r.state.made, { campfire: 2 });
  assert.deepEqual(r.state.spent, { pinecone: 8 });
  // 쓴 수가 더 많이 적힌 기록: 만든 것에 든 만큼만 쓴 것으로 한다
  r = read({ pinecone: 9, mushroom: 3 }, { pinecone: 9, mushroom: 3 }, { campfire: 1 });
  assert.deepEqual(r.state.spent, { pinecone: 4 });
  assert.deepEqual(r.state.made, { campfire: 1 });
  // 주운 수로 치를 수 없는 만든 수(있을 수 없는 기록)는 치를 수 있는 만큼만 남긴다. 모르는 것과 맞지 않는 수는 뺀다
  r = read({ pinecone: 5 }, { pinecone: 8, rock: 2, mushroom: -1 }, { campfire: 7, throne: 1, mushroom_lamp: 0.5 });
  assert.ok(r.ok && r.repaired);
  assert.deepEqual(r.state.made, { campfire: 1 });
  assert.deepEqual(r.state.spent, { pinecone: 4 });
  // 글자가 아닌 것이 와도 읽기가 예외로 끝나지 않는다
  const odd = parseGather(JSON.stringify({ format: 'gather-log', version: 4, log: {}, day: null, picked: [], spent: 'x', made: [1] }));
  assert.ok(odd.ok && odd.dropped === 1);
  assert.deepEqual(odd.state.spent, {});
  assert.deepEqual(odd.state.made, {});
  // 고쳐 읽은 기록은 다시 적어 읽으면 맞는 기록이다
  const again = parseGather(serializeGather(r.state));
  assert.ok(again.ok && again.dropped === 0 && !again.repaired);
});
test('쓴 수는 만든 것에 든 수와 같아야 한다', () => {
  const store = createGatherStore();
  assert.ok(store.dispatch({ type: 'setGatherEntry', kind: 'pinecone', entry: { best: GATHER.pinecone.min, first: DAY, count: 9 } }).ok);
  assert.deepEqual(craftSpend({ campfire: 2, mushroom_lamp: 1 }), { pinecone: 8, mushroom: 3 });
  assert.deepEqual(craftSpend({ throne: 3 }), {});
  assert.deepEqual(craftSpend(null), {});
  for (const cmd of [
    { spent: {}, made: { campfire: 7 } },              // 쓰지 않고 만든 기록
    { spent: { pinecone: 4 }, made: {} },              // 만들지 않고 쓴 기록
    { spent: { pinecone: 5 }, made: { campfire: 1 } }, // 수가 다르다
    { spent: { pinecone: 12 }, made: { campfire: 3 } }, // 주운 수(9)보다 많이 썼다
  ]) assert.equal(store.dispatch({ type: 'setCrafted', ...cmd }).ok, false, JSON.stringify(cmd));
  assert.ok(store.dispatch({ type: 'setCrafted', spent: { pinecone: 8 }, made: { campfire: 2 } }).ok);
  assert.ok(store.dispatch({ type: 'setCrafted', spent: {}, made: {} }).ok);
});
test('만들기 기록을 고쳐 읽으면 저장기가 원문을 따로 남긴다', () => {
  const text = JSON.stringify({ format: 'gather-log', version: 4, day: null, picked: [], spent: {}, made: { campfire: 1 },
    log: { pinecone: { best: GATHER.pinecone.min, first: DAY, count: 4 } } });
  const map = new Map([[GATHER_KEY, text]]);
  const storage = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
  const saver = createGatherSaver(storage);
  const r = saver.load();
  assert.ok(r.ok && r.repaired);
  assert.equal(map.get(`${GATHER_KEY}:crafted`), text);
  assert.equal(map.get(GATHER_KEY), text, '읽기만으로 기록을 고쳐 쓰지 않는다');
  // 맞는 기록은 따로 남기지 않는다
  const fine = new Map([[GATHER_KEY, serializeGather(r.state)]]);
  createGatherSaver({ getItem: (k) => (fine.has(k) ? fine.get(k) : null), setItem: (k, v) => fine.set(k, String(v)) }).load();
  assert.deepEqual([...fine.keys()], [GATHER_KEY]);
});
test('4판 기록은 3판까지만 아는 게임에서 더 새로운 판으로 읽힌다(판 번호가 올라 저장을 멈춘다)', () => {
  const text = JSON.stringify({ format: 'gather-log', version: GATHER_VERSION + 1, log: {}, day: null, picked: [] });
  const r = parseGather(text);
  assert.equal(r.ok, false);
  assert.equal(r.newer, true);
});
