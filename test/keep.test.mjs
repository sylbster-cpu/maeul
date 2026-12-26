// 마을 보관의 규칙(src/keep.js): 담기, 글로 바꾸고 읽기, 되살리기와 되돌리기, 끊겼을 때
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { packVillage, packText, readPack, checkPack, restoreVillage, swapBack, recoverKeep, beforeDay, beforeParts, villageLine, sameVillage, openTrades, KEEP_PARTS, BEFORE_KEY } from '../src/keep.js';
import { createState, createStore } from '../src/state.js';
import { SAVE_KEY, parse, serialize } from '../src/save.js';
import { sampleCommands } from '../src/sample.js';
import { TRANSFER_JOURNAL_KEY } from '../src/house-transfer.js';
import { FISH, FISH_ORDER, FISHING_KEY, FISHING_VERSION } from '../src/fishing.js';
import { FARM_KEY, createFarmState, serializeFarm } from '../src/farming.js';
import { keepBusy } from '../src/keep-busy.js';
import { trimTraded, tradedNet } from '../src/trade-log.js';
import { MUSIC_KEY } from '../src/music-state.js';
import { TRADES_KEY, serializeTrades } from '../src/trade-book.js';

// failAt: 그 번째 쓰기에서 던진다. deadAt: 그 번째 쓰기부터 모두 던진다(브라우저가 꺼진 것처럼)
function box(init = {}) {
  const map = new Map(Object.entries(init)); let n = 0;
  const s = { failAt: 0, deadAt: 0, writes: () => n, map, get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem(k, v) { n++; if (n === s.failAt || (s.deadAt && n >= s.deadAt)) throw new Error('QuotaExceeded'); map.set(k, String(v)); }, removeItem(k) { if (s.deadAt && n + 1 >= s.deadAt) throw new Error('dead'); map.delete(k); }, reset() { n = 0; s.failAt = 0; s.deadAt = 0; } };
  return s;
}
const all = (s) => Object.fromEntries([...s.map].sort(([a], [b]) => (a < b ? -1 : 1)));
const houseText = (roof = 'red') => { const st = createStore(createState(), 't'); if (roof !== 'red') st.dispatch({ type: 'setExterior', slot: 'roof', value: roof }); return serialize(st.state); };
const fishText = (count) => JSON.stringify({ format: 'fishing-log', version: FISHING_VERSION, log: { [FISH_ORDER[0]]: { count, best: +((FISH[FISH_ORDER[0]].min + FISH[FISH_ORDER[0]].max) / 2).toFixed(1), first: '2026-12-01' } } });
const songs = JSON.stringify({ version: 1, songs: { '0123456789abcdef': { title: '겨울 노래 🎵', notes: [[0, 1], [300, 2]], createdAt: 1 } } });
const mine = () => box({ [SAVE_KEY]: houseText('slate'), [FISHING_KEY]: fishText(3), [MUSIC_KEY]: songs, 'maeul:shelter:abcdef:recent': 'A'.repeat(20), 'firebase:authUser': 'secret', 'maeul:fps': '1' });
const now = new Date('2026-12-24T16:00:00Z'); // 한국은 25일

test('심은 낚시 기록과 집은 실제로 읽힌다', () => { for (const { key, check } of KEEP_PARTS) { const t = mine().getItem(key); if (t !== null) assert.equal(check(t), 'ok', key); } });

test('담은 글을 다시 읽으면 원문 그대로다. 계정과 쉼터는 담지 않는다', async () => {
  const s = mine(), r = packVillage(s, now); assert.ok(r.ok); assert.deepEqual(r.skipped, []);
  for (const zip of [true, false]) {
    const text = await packText(r.pack, { zip });
    assert.match(text, /^2026년 12월 25일에 보관한 마을/);
    const back = await readPack(text); assert.ok(back.ok, back.reason);
    assert.deepEqual(back.pack.parts, { [SAVE_KEY]: s.getItem(SAVE_KEY), [FISHING_KEY]: s.getItem(FISHING_KEY), [MUSIC_KEY]: songs });
  }
  assert.ok(!JSON.stringify(r.pack).includes('secret') && !JSON.stringify(r.pack).includes('A'.repeat(20)));
});

test('메신저가 줄을 바꾸고 앞뒤에 말을 붙여도 읽고, 잘리거나 고쳐진 글은 읽지 않는다', async () => {
  const text = await packText(packVillage(mine(), now).pack), long = text.replace(/(.{40})/g, '$1\n  ');
  assert.ok((await readPack(`나에게 보낸 글\r\n${long}\n잘 있어`)).ok);
  assert.match((await readPack(text.slice(0, -40))).reason, /끝까지/);
  const at = text.indexOf(':g:') + 60, ch = text[at] === 'A' ? 'B' : 'A';
  assert.equal((await readPack(text.slice(0, at) + ch + text.slice(at + 1))).ok, false);
  for (const odd of ['', '   ', '안녕', 'maeul-keep:', 'maeul-keep:g:!!!:end', 'maeul-keep:j:e30:end', 'maeul-keep:g:AAAA:end', null, 3, {}, 'x'.repeat(5_000_000)]) { const r = await readPack(odd); assert.equal(r.ok, false); assert.equal(typeof r.reason, 'string'); }
});

test('부풀린 압축은 풀다가 멈춘다', async () => {
  const zipped = Buffer.from(await new Response(new Blob([new Uint8Array(20_000_000)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()).toString('base64url');
  assert.equal((await readPack(`maeul-keep:g:${zipped}:end`)).ok, false);
});

test('읽히지 않는 것, 모르는 것, 새 판의 것은 통째로 거절한다', () => {
  const { pack } = packVillage(mine(), now), put = (parts, more = {}) => checkPack({ ...pack, ...more, parts });
  assert.ok(checkPack(pack).ok);
  assert.match(put({ ...pack.parts, [FISHING_KEY]: '{' }).reason, /낚시/);
  assert.match(put({ ...pack.parts, [FISHING_KEY]: 3 }).reason, /낚시/);
  assert.match(put({ ...pack.parts, [FISHING_KEY]: JSON.stringify({ format: 'fishing-log', version: 999, log: {} }) }).reason, /새로운 판/);
  assert.match(put({ ...pack.parts, 'maeul:later': '{}' }).reason, /새로운 판/);
  assert.match(put(pack.parts, { version: 2 }).reason, /새로운 판/);
  for (const bad of [null, [], {}, { ...pack, at: 'x' }, { ...pack, parts: {} }, { ...pack, parts: [] }, { ...pack, version: 0 }]) assert.equal(checkPack(bad).ok, false);
});

test('담을 때 읽지 못한 기록은 빼고 이름을 알리고, 새 판의 기록이 있으면 담지 않는다', () => {
  const s = mine(); s.map.set(FARM_KEY, '{');
  assert.deepEqual(packVillage(s, now).skipped, ['농사']);
  s.map.set(FARM_KEY, serializeFarm(createFarmState()).replace(/"version":\d+/, '"version":999'));
  assert.match(packVillage(s, now).reason, /새로운 판/);
  assert.equal(packVillage(box(), now).ok, false); assert.equal(packVillage(null, now).ok, false);
});

test('되살리면 담은 것만 남고, 바꾸기 전으로 되돌리면 글자까지 그대로다. 다른 열쇠는 건드리지 않는다', async () => {
  const { pack } = packVillage(mine(), now), s = box({ [SAVE_KEY]: houseText(), [FARM_KEY]: serializeFarm(createFarmState()), 'maeul:fps': '0', other: 'x' }), old = all(s);
  const r = await restoreVillage(s, pack, { now }); assert.ok(r.ok, r.reason);
  for (const { key } of KEEP_PARTS) assert.equal(s.getItem(key), pack.parts[key] ?? null, key);
  assert.equal(s.getItem('other'), 'x'); assert.equal(s.getItem('maeul:fps'), '0'); assert.equal(beforeDay(s), '2026년 12월 25일'); assert.equal(beforeParts(s)[SAVE_KEY], old[SAVE_KEY]);
  assert.ok((await swapBack(s, { now })).ok); const undone = all(s); delete undone[BEFORE_KEY]; assert.deepEqual(undone, old);
  assert.ok((await swapBack(s, { now })).ok); assert.equal(s.getItem(FISHING_KEY), pack.parts[FISHING_KEY]); assert.equal(s.getItem(FARM_KEY), null);
  assert.equal((await swapBack(box())).ok, false);
});

test('몇 번째 쓰기에서 막히든 마을은 그대로이거나, 다시 열면 그대로가 된다', async () => {
  const { pack } = packVillage(mine(), now), plain = houseText(), start = () => box({ [SAVE_KEY]: plain, [FARM_KEY]: serializeFarm(createFarmState()), [FISHING_KEY]: fishText(9) }), old = all(start());
  const probe = start(); probe.reset(); assert.ok((await restoreVillage(probe, pack, { now })).ok); const total = probe.writes(); assert.ok(total >= 5);
  for (let i = 1; i <= total; i++) {
    const a = start(); a.reset(); a.failAt = i; const r = await restoreVillage(a, pack, { now }); assert.equal(r.ok, false, `쓰기 ${i}`); assert.deepEqual(all(a), old, `쓰기 ${i}`);
    const b = start(); b.reset(); b.deadAt = i; const q = await restoreVillage(b, pack, { now }); assert.equal(q.ok, false); b.reset();
    assert.equal(await recoverKeep(b), i > 1); assert.deepEqual(all(b), old, `꺼짐 ${i}`); assert.equal(await recoverKeep(b), false);
  }
});

test('같은 글을 두 번 열어도 바꾸기 전 마을을 잃지 않는다. 집의 자리와 저장한 때만 달라도 같은 마을이다', async () => {
  const { pack } = packVillage(mine(), now), s = box({ [SAVE_KEY]: houseText() }); assert.ok((await restoreVillage(s, pack, { now })).ok); const first = beforeParts(s);
  s.map.set(SAVE_KEY, JSON.stringify({ ...JSON.parse(s.getItem(SAVE_KEY)), savedAt: '2026-12-30T00:00:00.000Z', pos: { x: 1, z: 2 } }));
  assert.match((await restoreVillage(s, pack, { now })).reason, /같아요/); assert.deepEqual(beforeParts(s), first);
  // 집을 다시 열어 저장하면 물건의 차례가 바뀐다. 처음 배치가 그렇다
  const st = createStore(createState(), 't'); for (const c of sampleCommands(st)) st.dispatch(c); const text = serialize(st.state), opened = serialize(parse(text).state);
  assert.notEqual(JSON.stringify(JSON.parse(opened).state), JSON.stringify(JSON.parse(text).state)); assert.ok(sameVillage({ [SAVE_KEY]: text }, { [SAVE_KEY]: opened }));
  st.dispatch({ type: 'setExterior', slot: 'roof', value: 'moss' }); assert.ok(!sameVillage({ [SAVE_KEY]: text }, { [SAVE_KEY]: serialize(st.state) }));
});

test('저장하지 못한 화면의 집은 저장소의 옛 집 대신 담는다', () => {
  const live = houseText('moss'), r = packVillage(mine(), now, { house: live }); assert.equal(r.pack.parts[SAVE_KEY], live); assert.ok(r.pack.parts[FISHING_KEY]);
});

test('바꾸다 끊긴 것을 다른 쪽도 안다', () => {
  assert.equal(keepBusy(box({ [BEFORE_KEY]: '{"version":1,"busy":1,"parts":{}}' })), true); for (const s of [box(), box({ [BEFORE_KEY]: '{"version":2,"busy":1,"parts":{}}' }), box({ [BEFORE_KEY]: '{"busy":1}' }), box({ [BEFORE_KEY]: '{"busy":0}' }), box({ [BEFORE_KEY]: '{' }), null]) assert.equal(keepBusy(s), false);
});

test('주고받은 기록이 길고 셈이 맞지 않아도 오래 멈추지 않는다', () => {
  const traded = {}; for (let i = 0; i < 20000; i++) traded[String(i).padStart(20, 'A')] = { carrot: -1 }; traded['Z'.repeat(20)] = { carrot: 3 };
  const at = Date.now(), r = trimTraded(traded, () => true, () => 5); assert.equal(tradedNet(r.traded, 'carrot'), -5); assert.equal(r.dropped, 19992); assert.ok(Date.now() - at < 3000);
});

test('하던 거래나 하던 집 교환이 있으면 바꾸지 않는다', async () => {
  const { pack } = packVillage(mine(), now), line = { room: 'A'.repeat(20), uid: 'abcdef', side: 'post', mark: 'tree', give: { id: 'carrot', n: 1 }, want: null, claim: '', posted: true };
  const s = box({ [SAVE_KEY]: houseText(), [TRADES_KEY]: serializeTrades({ lines: { ['B'.repeat(20)]: line } }) }), old = all(s);
  assert.equal(openTrades(s), 1); assert.match((await restoreVillage(s, pack, { now })).reason, /좌판/); assert.deepEqual(all(s), old);
  s.map.set(TRADES_KEY, '{'); assert.equal((await restoreVillage(s, pack, { now })).ok, false);
  s.map.delete(TRADES_KEY); s.map.set(TRANSFER_JOURNAL_KEY, '{}'); assert.equal((await restoreVillage(s, pack, { now })).ok, false);
  s.map.delete(TRANSFER_JOURNAL_KEY); assert.ok((await restoreVillage(s, pack, { now })).ok);
});

test('잠금은 모두 얻은 뒤에 바꾸고, 오래 얻지 못하면 멈춰 있지 않는다', async () => {
  const { pack } = packVillage(mine(), now), held = [], locks = { request: async (key, opt, run) => { held.push(key); return run(); } };
  const s = box({ [SAVE_KEY]: houseText() }); assert.ok((await restoreVillage(s, pack, { now, locks })).ok);
  assert.deepEqual(new Set(held), new Set([BEFORE_KEY, TRADES_KEY, ...KEEP_PARTS.map((p) => p.key)]));
  const stuck = { request: async (key, opt, run) => { if (key === FARM_KEY) throw new DOMException('시간이 지남', 'TimeoutError'); return run(); } };
  const t = box({ [SAVE_KEY]: houseText() }); assert.ok((await restoreVillage(t, pack, { now, locks: stuck })).ok);
});

test('마을 한 줄은 집 단계와 가짓수를 적는다', () => {
  assert.equal(villageLine(packVillage(mine(), now).pack.parts), '집 1단계, 낚시 1종'); assert.equal(villageLine({}), '집 없음'); assert.equal(villageLine(null), '집 없음');
});

// 새 기록을 더하고 여기에 담는 것을 잊으면, 휴대폰을 바꾼 사람이 그 기록만 잃는다
test('src 에 적힌 저장 열쇠는 모두 담기거나, 담지 않는 까닭이 적혀 있다', () => {
  const left = { 'maeul:trades': '내놓은 기기에서만 거둔다', 'maeul:quality': '기기의 성능', 'maeul:fps': '기기의 화면 표시', 'maeul:hand': '기기를 쥐는 손', 'maeul:keep-told': '새로 연 뒤의 알림', 'maeul:told-ripe': '이 탭에서 거둘 것을 알렸는지', 'maeul:before-keep': '바꾸기 전 마을', 'maeul:villager': '이 탭의 선택', 'maeul:shelter:': '쉼터 주소와 계정',
    'house-lab-web:transfer-pending': '집 교환의 자취', 'house-lab-web:probe': '저장되는지 보기', 'maeul.hints': '처음 안내', 'maeul:guide-hint-seen': '처음 안내', 'maeul:forest-hint-seen': '처음 안내', 'maeul:commons-hint-seen': '처음 안내', 'maeul:shelter-house-seen': '처음 안내', 'maeul:bell-hint-seen': '처음 안내',
    'maeul:quality-preview': '체험판', 'maeul:insect-preview-v1': '체험판', 'maeul:resident-look-preview-v1': '체험판' };
  const dir = new URL('../src/', import.meta.url), found = new Set();
  for (const f of readdirSync(dir)) if (f.endsWith('.js')) for (const line of readFileSync(new URL(f, dir), 'utf8').split('\n')) if (!line.trimStart().startsWith('//')) for (const m of line.matchAll(/['"`]((?:maeul|house-lab-web)[:.][A-Za-z0-9:.-]*)/g)) found.add(m[1]);
  assert.ok(found.size >= 30, [...found].join());
  const kept = new Set(KEEP_PARTS.map((p) => p.key));
  for (const key of found) assert.ok(kept.has(key) || left[key], `${key} 가 마을 보관에 없다(src/keep.js 의 KEEP_PARTS)`);
});
