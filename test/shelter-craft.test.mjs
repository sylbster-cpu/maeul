// 주운 것으로 쉼터 가구 만들기 (2026-12-06 사용자 결정 "재료를 써서 만듦")
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCrafting } from '../src/shelter-craft.js';
import { CRAFT_ORDER, GATHER_KEY, GATHER_VERSION, parseGather } from '../src/gathering.js';
import { MAKE_ORDER, SHARE_MAKES, SHELTER_MAKES, MAKES, FARM_KEY, FARM_VERSION, parseFarm } from '../src/farming.js';
import { FISHING_KEY } from '../src/fishing.js';
import { SHELTER_KINDS, SHELTER_CRAFTED, createShelter, readShelter, validate, apply } from '../src/shelter-state.js';
import { PARTS, SHELTER_PARTS, partOf } from '../src/parts.js';
import { shelterProjection } from '../src/shelter-projection.js';
import { createState, createStore, layerOf, footprint } from '../src/state.js';
import { SAVE_KEY, serialize } from '../src/save.js';

const A = 'ownerAa123456789';
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }; };
const record = (counts, extra = {}) => JSON.stringify({ format: 'gather-log', version: 3, day: null, picked: [],
  log: Object.fromEntries(Object.entries(counts).map(([k, count]) => [k, { best: 5, first: '2026-12-01', count }])), ...extra });

test('주운 것으로 만드는 가구는 쉼터 가구 종류에 있고 집 꾸미기 목록에는 없다', () => {
  assert.deepEqual([...SHELTER_CRAFTED], [...CRAFT_ORDER, ...SHELTER_MAKES]);
  for (const kind of CRAFT_ORDER) {
    assert.ok(SHELTER_KINDS.includes(kind));
    assert.equal(Object.prototype.hasOwnProperty.call(PARTS, kind), false, '집 목록에 넣지 않는다');
    const part = partOf(kind);
    assert.equal(part, SHELTER_PARTS[kind]);
    assert.ok(part.crafted && part.label && part.bounds && !part.model);
    assert.equal(layerOf(kind), 'furniture');
    assert.deepEqual(footprint({ part: kind, x: 2, y: 3, rot: 1 }).cells, [[2, 3]]);
  }
  assert.equal(partOf('stool'), PARTS.stool);
  assert.equal(partOf('nothing'), undefined);
  assert.equal(partOf('constructor'), undefined);
});
test('집 규칙은 쉼터에서 만든 가구를 집에 놓게 두지 않는다', () => {
  const store = createStore(createState());
  const r = store.dispatch({ type: 'placeObject', id: 'o1', space: 'yard', part: 'campfire', x: 1, y: 1, rot: 0 });
  assert.equal(r.ok, false);
});
test('쉼터 규칙은 만든 가구를 다른 가구처럼 놓고 읽는다(만든 수는 보지 않는다)', () => {
  let s = createShelter(A);
  const cmd = { type: 'place', mark: 'tree', slot: '0', piece: { kind: 'campfire', cell: '6_6', rot: 0 } };
  assert.ok(validate(s, A, cmd).ok);
  s = apply(s, A, cmd);
  s = apply(s, A, { type: 'place', mark: 'tree', slot: '1', piece: { kind: 'mushroom_lamp', cell: '7_6', rot: 2 } });
  assert.deepEqual(readShelter(s), s);
  const p = shelterProjection(s);
  assert.equal(p.state.spaces.main.objects['tree-0'].part, 'campfire');
  assert.equal(p.derived.occ.main.furniture.get('7,6'), 'tree-1');
});
// ---- 밭에서 거둔 것으로 만든 것 (2026-12-16 사용자 결정 "집과 공동 쉼터 둘 다에 놓기") ----
const farmRecord = (crops, extra = {}) => JSON.stringify({ format: 'farm-log', version: 2, seeds: {}, plots: [null, null, null, null, null, null],
  crops: Object.fromEntries(Object.entries(crops).map(([k, count]) => [k, { count, first: '2026-12-16' }])), day: null, picked: [], made: {}, ...extra });
test('거둔 것과 낚은 것으로 만드는 것은 모두 쉼터 가구 종류이고 집 꾸미기 목록에도 있다', () => {
  // 집에만 놓는 것은 이제 없다(2026-12-22 운영 규칙 게시 뒤). 붕어찜·구이·어항도 쉼터 규칙이 받는다
  assert.deepEqual(MAKE_ORDER.filter((id) => !SHELTER_MAKES.includes(id)), []);
  for (const kind of ['crucian_stew', 'porgy_grill', 'medaka_bowl']) {
    assert.equal(validate(createShelter(A), A, { type: 'place', mark: 'tree', slot: '0', piece: { kind, cell: '6_6', rot: 0 } }).ok, true, kind);
  }
  for (const kind of SHELTER_MAKES) {
    assert.ok(SHELTER_KINDS.includes(kind) && SHELTER_CRAFTED.includes(kind));
    const part = partOf(kind);
    assert.equal(part, PARTS[kind]);
    assert.equal(part.made, kind);
    assert.equal(part.label, MAKES[kind].label);
    assert.ok(part.bounds && part.scale && !part.model && !part.crafted);
    assert.equal(layerOf(kind), 'furniture');
    assert.deepEqual(footprint({ part: kind, x: 2, y: 3, rot: 1 }).cells, [[2, 3]]);
  }
  let s = createShelter(A);
  s = apply(s, A, { type: 'place', mark: 'tree', slot: '0', piece: { kind: 'turnip_basket', cell: '6_6', rot: 0 } });
  s = apply(s, A, { type: 'place', mark: 'tree', slot: '1', piece: { kind: 'sunflower_vase', cell: '7_6', rot: 1 } });
  assert.deepEqual(readShelter(s), s);
  assert.equal(shelterProjection(s).state.spaces.main.objects['tree-1'].part, 'sunflower_vase');
});
test('쉼터에서 거둔 것으로 만들면 농사 기록에 만든 수를 적는다. 채집 기록과 집 저장은 건드리지 않는다', async () => {
  const gatherText = record({ pinecone: 4 });
  const storage = memory({ [FARM_KEY]: farmRecord({ turnip: 7, strawberry: 1 }), [GATHER_KEY]: gatherText });
  const crafting = createCrafting({ storage });
  assert.deepEqual([...crafting.items], [...CRAFT_ORDER], '광장 작업대의 주운 것 목록은 그대로다');
  assert.deepEqual([...crafting.farmItems], [...SHELTER_MAKES]);
  // 붕어찜·구이·어항도 쉼터에서 만든다. 낚은 것이 없으면 어디서 낚는지 알리고 만들지 않는다
  assert.equal(crafting.costText('medaka_bowl'), '송사리 3마리');
  assert.match(crafting.check('crucian_stew').reason, /붕어 1마리가 필요합니다 \(가진 것 0마리\) · 연못에서 낚습니다/);
  assert.match(crafting.check('porgy_grill').reason, /감성돔 1마리가 필요합니다 \(가진 것 0마리\) · 바다에서 낚습니다/);
  assert.equal((await crafting.craft('medaka_bowl')).ok, false);
  assert.equal(crafting.shares('medaka_bowl') || crafting.shares('porgy_grill') || crafting.shares('crucian_stew'), false);
  assert.equal(crafting.costText('turnip_basket'), '순무 3개');
  assert.equal(crafting.costText('sunflower_vase'), '해바라기 1송이');
  assert.equal(crafting.made('turnip_basket'), 0);
  assert.ok(crafting.check('turnip_basket').ok);
  const short = crafting.check('berry_basket');
  assert.equal(short.ok, false);
  assert.match(short.reason, /딸기 2개가 필요합니다 \(가진 것 1개\) · 밭에서 거둘 수 있습니다/);
  assert.deepEqual(await crafting.craft('turnip_basket'), { ok: true, made: 1 });
  assert.deepEqual(await crafting.craft('turnip_basket'), { ok: true, made: 2 });
  assert.equal((await crafting.craft('turnip_basket')).ok, false, '남은 순무는 하나다');
  assert.equal((await crafting.craft('berry_basket')).ok, false);
  assert.equal(crafting.made('turnip_basket'), 2);
  const saved = JSON.parse(storage.getItem(FARM_KEY));
  assert.equal(saved.version, FARM_VERSION);
  assert.deepEqual(saved.made, { turnip_basket: 2 });
  assert.equal(saved.crops.turnip.count, 7, '거둔 수는 그대로다');
  const again = parseFarm(storage.getItem(FARM_KEY));
  assert.ok(again.ok && again.dropped === 0);
  assert.equal(storage.getItem(GATHER_KEY), gatherText);
  assert.deepEqual([...storage.map.keys()].sort(), [FARM_KEY, GATHER_KEY].sort(), '다른 키를 만들지 않는다');
  // 주운 것으로 만드는 것은 전처럼 채집 기록으로 만든다
  assert.deepEqual(await crafting.craft('campfire'), { ok: true, made: 1 });
  assert.deepEqual(JSON.parse(storage.getItem(FARM_KEY)).made, { turnip_basket: 2 });
});
test('거둔 것으로 만들기는 농사 기록의 웹 잠금 안에서 읽고 저장한다', async () => {
  const storage = memory({ [FARM_KEY]: farmRecord({ turnip: 3 }) });
  const asked = [];
  let release;
  const held = new Promise((r) => { release = r; });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: async (name, fn) => { asked.push(name); await held; return fn(); } } } });
  try {
    const crafting = createCrafting({ storage });
    const first = crafting.craft('turnip_basket');
    // 잠금을 기다리는 동안 마을 화면에서 순무를 하나 더 거두어 저장했다
    storage.setItem(FARM_KEY, farmRecord({ turnip: 4 }));
    release();
    assert.deepEqual(await first, { ok: true, made: 1 });
    const saved = JSON.parse(storage.getItem(FARM_KEY));
    assert.equal(saved.crops.turnip.count, 4, '그사이 거둔 하나가 남는다');
    assert.deepEqual(saved.made, { turnip_basket: 1 });
    assert.deepEqual(asked, [FARM_KEY]);
    const [a, b] = await Promise.all([crafting.craft('turnip_basket'), crafting.craft('turnip_basket')]);
    assert.equal(a.ok, false);
    assert.equal(b.ok, false);
    // 잠금을 얻지 못하면 잠금 없이 한 번만 한다
    storage.setItem(FARM_KEY, farmRecord({ turnip: 3 }));
    globalThis.navigator.locks.request = async () => { throw new Error('잠금 없음'); };
    assert.deepEqual(await crafting.craft('turnip_basket'), { ok: true, made: 1 });
    assert.deepEqual(JSON.parse(storage.getItem(FARM_KEY)).made, { turnip_basket: 1 });
  } finally {
    if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator;
  }
});
test('농사 기록을 읽거나 쓰지 못하면 거둔 것으로 만들지 않고 까닭을 알린다', async () => {
  assert.equal(createCrafting({ storage: null }).check('turnip_basket').ok, false);
  assert.equal((await createCrafting({ storage: null }).craft('turnip_basket')).ok, false);
  assert.equal(createCrafting({ storage: null }).made('turnip_basket'), 0);
  const newer = memory({ [FARM_KEY]: JSON.stringify({ format: 'farm-log', version: FARM_VERSION + 1 }) });
  const r = await createCrafting({ storage: newer }).craft('turnip_basket');
  assert.equal(r.ok, false);
  assert.match(r.reason, /새로 고쳐/);
  assert.equal(JSON.parse(newer.getItem(FARM_KEY)).version, FARM_VERSION + 1, '더 새로운 판의 기록을 덮어쓰지 않는다');
  const broken = memory({ [FARM_KEY]: 'not json' });
  assert.equal(createCrafting({ storage: broken }).check('turnip_basket').ok, false);
  assert.equal(broken.getItem(FARM_KEY), 'not json', '읽지 못한 기록을 덮어쓰지 않는다');
  const text = farmRecord({ turnip: 3 });
  const readOnly = { getItem: (k) => (k === FARM_KEY ? text : null), setItem() { throw new Error('가득 참'); } };
  const blocked = createCrafting({ storage: readOnly });
  assert.equal((await blocked.craft('turnip_basket')).ok, false);
  assert.equal(blocked.made('turnip_basket'), 0);
});
test('체험용으로 거둔 것으로 만들면 저장소를 건드리지 않는다', async () => {
  const crafting = createCrafting({ trial: { pinecone: 5 }, trialCrops: { turnip: 3, sunflower: 1 } });
  assert.ok((await crafting.craft('turnip_basket')).ok);
  assert.equal((await crafting.craft('turnip_basket')).ok, false);
  assert.ok((await crafting.craft('sunflower_vase')).ok);
  assert.equal(crafting.check('berry_basket').ok, false);
  assert.equal(crafting.made('turnip_basket'), 1);
  // 체험용 재료만 주면 거둔 것은 없다
  assert.equal(createCrafting({ trial: { pinecone: 5 } }).check('turnip_basket').ok, false);
});

test('만들면 이 기기의 채집 기록에 쓴 수와 만든 수를 적어 저장한다', async () => {
  const storage = memory({ [GATHER_KEY]: record({ pinecone: 9, mushroom: 2 }) });
  const crafting = createCrafting({ storage });
  assert.equal(crafting.trial, false);
  assert.equal(crafting.made('campfire'), 0);
  assert.ok(crafting.check('campfire').ok);
  assert.equal(crafting.check('mushroom_lamp').ok, false);
  assert.equal(crafting.costText('campfire'), '솔방울 4개');
  assert.deepEqual(await crafting.craft('campfire'), { ok: true, made: 1 });
  assert.deepEqual(await crafting.craft('campfire'), { ok: true, made: 2 });
  assert.equal((await crafting.craft('campfire')).ok, false, '남은 솔방울은 하나다');
  assert.equal((await crafting.craft('mushroom_lamp')).ok, false);
  assert.equal(crafting.made('campfire'), 2);
  const saved = JSON.parse(storage.getItem(GATHER_KEY));
  assert.equal(saved.version, GATHER_VERSION);
  assert.deepEqual(saved.spent, { pinecone: 8 });
  assert.deepEqual(saved.made, { campfire: 2 });
  assert.equal(saved.log.pinecone.count, 9, '주운 수는 그대로다');
  const again = parseGather(storage.getItem(GATHER_KEY));
  assert.ok(again.ok && again.dropped === 0);
  // 마을에서 더 주워 오면(다른 화면이 기록을 고치면) 다시 읽어 만들 수 있다
  storage.setItem(GATHER_KEY, JSON.stringify({ ...saved, log: { ...saved.log, pinecone: { ...saved.log.pinecone, count: 12 } } }));
  assert.ok(crafting.check('campfire').ok);
});
test('집에 놓아 둔 주운 것은 쓰지 못한다. 집 저장은 읽기만 한다', async () => {
  const house = createStore(createState());
  for (const [id, x] of [['a', 1], ['b', 2]]) assert.ok(house.dispatch({ type: 'placeObject', id, space: 'yard', part: 'found_pinecone', x, y: 1, rot: 0 }).ok);
  const houseText = serialize(house.state);
  const storage = memory({ [GATHER_KEY]: record({ pinecone: 5 }), [SAVE_KEY]: houseText });
  const crafting = createCrafting({ storage });
  const can = crafting.check('campfire');
  assert.equal(can.ok, false);
  assert.match(can.reason, /집에 놓은 것을 치우면/);
  assert.equal((await crafting.craft('campfire')).ok, false);
  assert.equal(storage.getItem(SAVE_KEY), houseText);
  assert.equal(JSON.parse(storage.getItem(GATHER_KEY)).version, 3, '만들지 못하면 기록을 고쳐 쓰지 않는다');
});
test('집 저장이 있는데 읽지 못하면 만들지 않는다. 집 저장은 고치거나 지우지 않는다', async () => {
  // 놓아 둔 것을 셀 수 없으면 그것까지 써 버릴 수 있다(2026-12-07 GPT 검토)
  for (const [text, word] of [['broken', /집 저장을 읽지 못해/], [JSON.stringify({ format: 'house-lab', version: 9999, state: {} }), /새로 고쳐/]]) {
    const storage = memory({ [GATHER_KEY]: record({ pinecone: 4 }), [SAVE_KEY]: text });
    const crafting = createCrafting({ storage });
    const can = crafting.check('campfire');
    assert.equal(can.ok, false);
    assert.match(can.reason, word);
    const r = await crafting.craft('campfire');
    assert.equal(r.ok, false);
    assert.match(r.reason, word);
    assert.equal(storage.getItem(SAVE_KEY), text);
    assert.equal(JSON.parse(storage.getItem(GATHER_KEY)).version, 3, '만들지 못하면 기록을 고쳐 쓰지 않는다');
    assert.deepEqual([...storage.map.keys()].sort(), [GATHER_KEY, SAVE_KEY].sort(), '다른 키를 만들지 않는다');
  }
  // 읽다가 예외가 나는 저장소
  const text = record({ pinecone: 4 });
  const throwing = { getItem: (k) => { if (k === SAVE_KEY) throw new Error('막힘'); return k === GATHER_KEY ? text : null; }, setItem() {} };
  assert.equal(createCrafting({ storage: throwing }).check('campfire').ok, false);
  // 집 저장이 없으면 놓인 것이 없다
  assert.ok(createCrafting({ storage: memory({ [GATHER_KEY]: text }) }).check('campfire').ok);
});
test('만들기는 줍기와 같은 웹 잠금 안에서 읽고 저장한다', async () => {
  // 잠금을 기다리는 사이 다른 탭이 주운 것을 저장해도, 잠금을 얻은 뒤에 읽으므로 덮어쓰지 않는다(2026-12-07 GPT 검토)
  const storage = memory({ [GATHER_KEY]: record({ pinecone: 4 }) });
  const asked = [];
  let release;
  const held = new Promise((r) => { release = r; });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: async (name, fn) => { asked.push(name); await held; return fn(); } } } });
  try {
    const crafting = createCrafting({ storage });
    const first = crafting.craft('campfire');
    // 잠금을 기다리는 동안 다른 탭이 하나 더 주워 저장했다
    storage.setItem(GATHER_KEY, record({ pinecone: 5 }));
    release();
    assert.deepEqual(await first, { ok: true, made: 1 });
    const saved = JSON.parse(storage.getItem(GATHER_KEY));
    assert.equal(saved.log.pinecone.count, 5, '그사이 주운 하나가 남는다');
    assert.deepEqual(saved.spent, { pinecone: 4 });
    assert.deepEqual(asked, [GATHER_KEY]);
    // 두 번 눌러도 차례로 하므로 두 번째는 모자라다
    const [a, b] = await Promise.all([crafting.craft('campfire'), crafting.craft('campfire')]);
    assert.equal(a.ok, false);
    assert.equal(b.ok, false);
    assert.deepEqual(JSON.parse(storage.getItem(GATHER_KEY)).made, { campfire: 1 });
    // 잠금을 얻지 못하면 잠금 없이 한 번만 한다
    storage.setItem(GATHER_KEY, record({ pinecone: 8 }));
    globalThis.navigator.locks.request = async () => { throw new Error('잠금 없음'); };
    assert.deepEqual(await crafting.craft('campfire'), { ok: true, made: 1 });
    assert.deepEqual(JSON.parse(storage.getItem(GATHER_KEY)).spent, { pinecone: 4 });
  } finally {
    if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator;
  }
});
test('기록을 읽거나 쓰지 못하면 만들지 않고 까닭을 알린다', async () => {
  assert.equal(createCrafting({ storage: null }).check('campfire').ok, false);
  assert.equal((await createCrafting({ storage: null }).craft('campfire')).ok, false);
  assert.equal(createCrafting({ storage: null }).made('campfire'), 0);
  const newer = memory({ [GATHER_KEY]: JSON.stringify({ format: 'gather-log', version: GATHER_VERSION + 1, log: {}, day: null, picked: [] }) });
  const r = await createCrafting({ storage: newer }).craft('campfire');
  assert.equal(r.ok, false);
  assert.match(r.reason, /새로 고쳐/);
  const broken = memory({ [GATHER_KEY]: 'not json' });
  assert.equal(createCrafting({ storage: broken }).check('campfire').ok, false);
  assert.equal(broken.getItem(GATHER_KEY), 'not json', '읽지 못한 기록을 덮어쓰지 않는다');
  // 쓰기가 막힌 저장소: 만들지 않은 것이다
  const text = record({ pinecone: 4 });
  const readOnly = { getItem: (k) => (k === GATHER_KEY ? text : null), setItem() { throw new Error('가득 참'); } };
  const blocked = createCrafting({ storage: readOnly });
  assert.equal((await blocked.craft('campfire')).ok, false);
  assert.equal(blocked.made('campfire'), 0);
});
test('체험용 재료로 만들면 저장소를 건드리지 않는다', async () => {
  const crafting = createCrafting({ trial: { pinecone: 5, mushroom: 3 } });
  assert.equal(crafting.trial, true);
  assert.ok((await crafting.craft('campfire')).ok);
  assert.ok((await crafting.craft('mushroom_lamp')).ok);
  assert.equal((await crafting.craft('campfire')).ok, false);
  assert.equal(crafting.made('campfire'), 1);
  assert.equal(crafting.made('mushroom_lamp'), 1);
});

// ---- 나눔 바구니 (2026-12-16 사용자 결정) ----
const ROOM = 'Room0000000000000001';
const KST_NOON = new Date('2026-12-16T03:00:00Z'), KST_LATE = new Date('2026-12-16T14:59:00Z'), KST_NEXT = new Date('2026-12-16T15:01:00Z');
const basket = (mark, slot, kind = 'turnip_basket') => ({ room: ROOM, mark, slot, kind });
const fishRecord = (log) => JSON.stringify({ format: 'fishing-log', version: 2, log: Object.fromEntries(Object.entries(log).map(([k, count]) => [k, { best: k === 'mackerel' ? 30 : 12, first: '2026-12-17', count }])) });
test('쉼터에서 고등어 조림을 만든다: 낚시 기록의 고등어를 읽기만 하고 농사 기록에 만든 수를 적는다', async () => {
  const fishText = fishRecord({ mackerel: 1, goby: 2 });
  const storage = memory({ [FARM_KEY]: farmRecord({ turnip: 5 }), [FISHING_KEY]: fishText });
  const crafting = createCrafting({ storage });
  assert.equal(crafting.costText('mackerel_stew'), '순무 2개, 고등어 1마리');
  assert.deepEqual(crafting.check('mackerel_stew'), { ok: true, lack: {} });
  assert.deepEqual(await crafting.craft('mackerel_stew'), { ok: true, made: 1 });
  const again = await crafting.craft('mackerel_stew');
  assert.equal(again.ok, false);
  assert.equal(again.reason, '고등어 1마리가 필요합니다 (가진 것 0마리) · 바다에서 낚습니다', '물고기가 모자라면 밭 이야기를 덧붙이지 않는다');
  assert.equal(crafting.made('mackerel_stew'), 1);
  const saved = JSON.parse(storage.getItem(FARM_KEY));
  assert.deepEqual([saved.version, saved.made, saved.crops.turnip.count, 'caught' in saved], [FARM_VERSION, { mackerel_stew: 1 }, 5, false]);
  assert.equal(storage.getItem(FISHING_KEY), fishText, '낚시 기록은 글자 하나 바뀌지 않는다');
  assert.ok(crafting.check('turnip_basket').ok, '남은 순무 3개로 바구니는 만든다');
  // 순무가 모자라면 밭에서 거두라고 알린다
  const few = createCrafting({ storage: memory({ [FARM_KEY]: farmRecord({ turnip: 1 }), [FISHING_KEY]: fishText }) });
  assert.equal(few.check('mackerel_stew').reason, '순무 2개가 필요합니다 (가진 것 1개) · 밭에서 거둘 수 있습니다');
  // 낚시 기록이 없거나 읽히지 않으면 낚은 것이 없다고 본다. 망가진 낚시 기록을 옮기거나 지우지 않는다
  assert.match(createCrafting({ storage: memory({ [FARM_KEY]: farmRecord({ turnip: 5 }) }) }).check('mackerel_stew').reason, /가진 것 0마리/);
  const broken = memory({ [FARM_KEY]: farmRecord({ turnip: 5 }), [FISHING_KEY]: '{깨진' });
  assert.match(createCrafting({ storage: broken }).check('mackerel_stew').reason, /가진 것 0마리/);
  assert.equal(broken.getItem(FISHING_KEY), '{깨진');
  // 체험: 체험용으로 낚은 것이 있을 때만 만든다
  assert.equal(createCrafting({ trial: { pinecone: 5 }, trialCrops: { turnip: 3 } }).check('mackerel_stew').ok, false);
  const trial = createCrafting({ trial: { pinecone: 5 }, trialCrops: { turnip: 3 }, trialFish: { mackerel: 1 } });
  assert.deepEqual(await trial.craft('mackerel_stew'), { ok: true, made: 1 });
  assert.equal((await trial.craft('mackerel_stew')).ok, false);
});
test('쉼터에서 낚은 물고기만으로 만든다: 농사 기록이 없어도 어항과 구이를 만들고 지금 판의 농사 기록에 적는다', async () => {
  const fish = JSON.stringify({ format: 'fishing-log', version: 2, log: { medaka: { best: 5, first: '2026-12-20', count: 4 }, porgy: { best: 41, first: '2026-12-21', count: 1 }, crucian: { best: 20, first: '2026-12-21', count: 1 } } });
  const storage = memory({ [FISHING_KEY]: fish });
  const crafting = createCrafting({ storage });
  assert.ok(crafting.check('medaka_bowl').ok && crafting.check('porgy_grill').ok);
  assert.match(crafting.check('crucian_stew').reason, /순무 2개가 필요합니다 \(가진 것 0개\) · 밭에서 거둘 수 있습니다/, '붕어찜은 순무도 든다');
  assert.deepEqual(await crafting.craft('medaka_bowl'), { ok: true, made: 1 });
  assert.deepEqual(await crafting.craft('porgy_grill'), { ok: true, made: 1 });
  assert.equal((await crafting.craft('medaka_bowl')).ok, false, '남은 송사리는 한 마리다');
  assert.equal((await crafting.craft('porgy_grill')).ok, false);
  const saved = JSON.parse(storage.getItem(FARM_KEY));
  assert.deepEqual([saved.version, saved.made, saved.crops], [FARM_VERSION, { porgy_grill: 1, medaka_bowl: 1 }, {}]);
  assert.equal(parseFarm(storage.getItem(FARM_KEY)).dropped, 0);
  assert.equal(storage.getItem(FISHING_KEY), fish, '낚시 기록은 글자 하나 바뀌지 않는다');
  // 놓는 명령도 쉼터 규칙이 받는다
  let s = createShelter(A);
  s = apply(s, A, { type: 'place', mark: 'tree', slot: '0', piece: { kind: 'medaka_bowl', cell: '6_6', rot: 0 } });
  s = apply(s, A, { type: 'place', mark: 'tree', slot: '1', piece: { kind: 'porgy_grill', cell: '7_6', rot: 2 } });
  assert.deepEqual(readShelter(s), s);
  assert.equal(shelterProjection(s).state.spaces.main.objects['tree-0'].part, 'medaka_bowl');
});
test('친구 바구니에서 씨앗을 나눠 받으면 농사 기록에 씨앗과 받은 표시를 적는다. 다른 기록은 건드리지 않는다', async () => {
  const gatherText = record({ pinecone: 4 });
  const storage = memory({ [FARM_KEY]: farmRecord({ turnip: 3 }), [GATHER_KEY]: gatherText });
  let clock = KST_NOON;
  const crafting = createCrafting({ storage, now: () => clock });
  assert.deepEqual(SHELTER_KINDS.filter((kind) => crafting.shares(kind)), [...SHARE_MAKES], '나눠 주는 것은 바구니 둘과 화병이다(조림은 나눠 주지 않는다)');
  assert.equal(crafting.shareCheck(basket('wind', '4', 'mackerel_stew')).ok, false);
  assert.deepEqual(crafting.shareCheck(basket('wind', '2')), { ok: true, crop: 'turnip', label: '순무 씨앗' });
  assert.equal(JSON.parse(storage.getItem(FARM_KEY)).seeds.turnip, undefined, '살피기만 해서는 적지 않는다');
  assert.deepEqual(await crafting.takeShare(basket('wind', '2')), { ok: true, crop: 'turnip', label: '순무 씨앗' });
  assert.deepEqual(await crafting.takeShare(basket('moon', '0', 'sunflower_vase')), { ok: true, crop: 'sunflower', label: '해바라기 씨앗' });
  const again = await crafting.takeShare(basket('wind', '2'));
  assert.equal(again.ok, false);
  assert.equal(again.again, true);
  const saved = JSON.parse(storage.getItem(FARM_KEY));
  assert.equal(saved.version, FARM_VERSION);
  assert.deepEqual(saved.seeds, { turnip: 1, sunflower: 1 });
  assert.equal(saved.shareDay, '2026-12-16');
  assert.deepEqual(saved.shares, [`${ROOM}:wind:2`, `${ROOM}:moon:0`]);
  assert.equal(saved.crops.turnip.count, 3, '거둔 수는 그대로다');
  assert.deepEqual(saved.made, {});
  assert.ok(parseFarm(storage.getItem(FARM_KEY)).dropped === 0);
  assert.equal(storage.getItem(GATHER_KEY), gatherText);
  assert.deepEqual([...storage.map.keys()].sort(), [FARM_KEY, GATHER_KEY].sort(), '다른 키를 만들지 않는다');
  // 여러 바구니 가운데 받을 수 있는 것만 고른다
  const all = [basket('wind', '2'), basket('wind', '3'), basket('moon', '0', 'sunflower_vase'), basket('star', '1', 'stool')];
  assert.deepEqual(crafting.shareOpen(all), [basket('wind', '3')]);
  // 날은 한국 시각으로 센다. 자정 전에는 같은 날이고, 지나면 다시 받는다
  clock = KST_LATE;
  assert.equal(crafting.shareCheck(basket('wind', '2')).ok, false);
  clock = KST_NEXT;
  assert.equal(crafting.shareOpen(all).length, 3);
  assert.ok((await crafting.takeShare(basket('wind', '2'))).ok);
  assert.deepEqual(JSON.parse(storage.getItem(FARM_KEY)).shares, [`${ROOM}:wind:2`]);
  assert.equal(JSON.parse(storage.getItem(FARM_KEY)).seeds.turnip, 2);
});
test('나눠 받기는 농사 기록의 웹 잠금 안에서 읽고 저장한다', async () => {
  const storage = memory({ [FARM_KEY]: farmRecord({ turnip: 1 }) });
  const asked = [];
  let release;
  const held = new Promise((r) => { release = r; });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: async (name, fn) => { asked.push(name); await held; return fn(); } } } });
  try {
    const crafting = createCrafting({ storage, now: () => KST_NOON });
    // 두 번 눌러도 한 번만 받는다
    const both = Promise.all([crafting.takeShare(basket('wind', '2')), crafting.takeShare(basket('wind', '2'))]);
    // 잠금을 기다리는 동안 마을 화면에서 순무를 하나 더 거두어 저장했다
    storage.setItem(FARM_KEY, farmRecord({ turnip: 2 }));
    release();
    const [a, b] = await both;
    assert.deepEqual([a.ok, b.ok], [true, false]);
    const saved = JSON.parse(storage.getItem(FARM_KEY));
    assert.equal(saved.crops.turnip.count, 2, '그사이 거둔 하나가 남는다');
    assert.deepEqual(saved.seeds, { turnip: 1 });
    assert.deepEqual(asked, [FARM_KEY, FARM_KEY]);
  } finally {
    if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator;
  }
});
test('농사 기록을 읽거나 쓰지 못하면 나눠 받지 않고 까닭을 알린다', async () => {
  const none = createCrafting({ storage: null, now: () => KST_NOON });
  assert.equal(none.shareCheck(basket('wind', '2')).ok, false);
  assert.match((await none.takeShare(basket('wind', '2'))).reason, /씨앗을 받을 수 없습니다/);
  assert.deepEqual(none.shareOpen([basket('wind', '2')]), []);
  const newer = memory({ [FARM_KEY]: JSON.stringify({ format: 'farm-log', version: FARM_VERSION + 1 }) });
  const r = await createCrafting({ storage: newer, now: () => KST_NOON }).takeShare(basket('wind', '2'));
  assert.equal(r.ok, false);
  assert.match(r.reason, /새로 고쳐/);
  assert.equal(JSON.parse(newer.getItem(FARM_KEY)).version, FARM_VERSION + 1, '더 새로운 판의 기록을 덮어쓰지 않는다');
  const text = farmRecord({ turnip: 3 });
  const readOnly = { getItem: (k) => (k === FARM_KEY ? text : null), setItem() { throw new Error('가득 참'); } };
  const blocked = createCrafting({ storage: readOnly, now: () => KST_NOON });
  const failed = await blocked.takeShare(basket('wind', '2'));
  assert.equal(failed.ok, false);
  assert.match(failed.reason, /저장하지 못했습니다/);
  assert.equal(blocked.shareCheck(basket('wind', '2')).ok, true, '저장하지 못했으면 받지 않은 것이다');
  // 맞지 않는 바구니
  const ok = createCrafting({ storage: memory(), now: () => KST_NOON });
  assert.equal(ok.shareCheck({ room: '짧은방', mark: 'wind', slot: '2', kind: 'turnip_basket' }).ok, false);
  assert.equal(ok.shareCheck(basket('wind', '2', 'campfire')).ok, false);
  assert.equal(ok.shareCheck(null).ok, false);
});
test('체험에서 나눠 받으면 저장소를 건드리지 않는다', async () => {
  const crafting = createCrafting({ trial: { pinecone: 5 }, trialCrops: { turnip: 3 }, now: () => KST_NOON });
  const piece = { room: '0'.repeat(20), mark: 'wind', slot: '3', kind: 'turnip_basket' };
  assert.deepEqual(crafting.shareOpen([piece]), [piece]);
  assert.ok((await crafting.takeShare(piece)).ok);
  assert.equal((await crafting.takeShare(piece)).ok, false);
  assert.deepEqual(crafting.shareOpen([piece]), []);
  assert.ok(crafting.check('turnip_basket').ok, '받은 씨앗은 만드는 데 드는 작물과 따로다');
});
