// 마을 보관(2026-12-25, 22단계). 이 브라우저에만 있는 집과 기록을 글 하나로 꺼내고, 그 글로 되살린다.
// 휴대폰을 바꾸거나 방문 기록을 지우기 전에 옮겨 둘 길이 없었다. three.js 와 DOM 을 부르지 않는다. 서버로 보내지 않는다.
// 담는 것은 저장소의 원문 그대로다. 되살린 뒤의 변환(옛 판 읽기)은 각 기록의 저장기가 평소처럼 한다.
// 담지 않는 것: 구글·익명 계정, 공동 쉼터의 자리와 주소, 하고 있는 거래의 장부(내놓은 기기에서만 거둘 수 있다), 처음 안내를 본 표시
import { SAVE_KEY, parse, isNewerHouse } from './save.js';
import { PRE_IMPORT_KEY, TRANSFER_JOURNAL_KEY } from './house-transfer.js';
import { FISHING_KEY, parseFishing } from './fishing.js';
import { GATHER_KEY, parseGather } from './gathering.js';
import { FARM_KEY, parseFarm } from './farming.js';
import { CARE_KEY, parseCare } from './care.js';
import { ISLE_KEY, parseIsle } from './isle.js';
import { WOOD_KEY, parseWood } from './wood.js';
import { HUNT_KEY, parseHunt } from './hunt.js';
import { MUSIC_KEY, MUSIC_VERSION, readMusic } from './music-state.js';
import { BOOK_KEY, LOOK_KEY, readBook } from './village-life-rules.js';
import { SEASON_KEY, readSeasonBook } from './season.js';
import { NEIGHBOR_KEY, readNeighbors } from './neighbors.js';
import { FEST_KEY, parseFest } from './festival.js';
import { FOLLOW_KEY, parseFollow } from './follow.js';
import { YEAR_KEY, parseYear } from './year.js';
import { TRADES_KEY, parseTrades } from './trade-book.js';
import { withLock } from './records.js';
import { BEFORE_KEY } from './keep-busy.js';
import { footprints, readFootprintRecords } from './footprints.js';

export const KEEP_VERSION = 1;
export { BEFORE_KEY };
const MAX_CODE = 4_000_000, MAX_RAW = 5_000_000; // 저장소 하나의 한도(약 5MB)보다 큰 것은 우리 글이 아니다
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };

// 원문이 읽히는가: 'ok', 'newer'(더 새 판), 'bad'(읽지 못함)
const by = (read) => (text) => { const r = read(text); return r?.ok ? 'ok' : r?.newer ? 'newer' : 'bad'; };
const house = (text) => (isNewerHouse(text) ? 'newer' : by(parse)(text));
const spare = (text) => { const d = json(text); return plain(d) && d.version === 1 && (d.previous === null || typeof d.previous === 'string') ? 'ok' : 'bad'; };
const music = (text) => { const d = json(text); if (plain(d) && d.version > MUSIC_VERSION) return 'newer'; try { readMusic(d); return 'ok'; } catch { return 'bad'; } };
const look = (text) => (plain(json(text)) ? 'ok' : 'bad');
export const KEEP_PARTS = Object.freeze([
  [SAVE_KEY, '집', house], [PRE_IMPORT_KEY, '보관된 다른 집', spare], [GATHER_KEY, '채집', by(parseGather)], [FISHING_KEY, '낚시', by(parseFishing)], [BOOK_KEY, '곤충', by(readBook)],
  [FARM_KEY, '농사', by(parseFarm)], [CARE_KEY, '농원', by(parseCare)], [ISLE_KEY, '섬', by(parseIsle)], [WOOD_KEY, '그늘숲', by(parseWood)], [HUNT_KEY, '깊은 숲', by(parseHunt)], [MUSIC_KEY, '연주', music], [FEST_KEY, '잔치', by(parseFest)],
  [FOLLOW_KEY, '따라 치기', by(parseFollow)], [YEAR_KEY, '돌아본 해', by(parseYear)], [SEASON_KEY, '계절', by(readSeasonBook)], [NEIGHBOR_KEY, '이웃', by(readNeighbors)], [LOOK_KEY, '차림', look],
].map(([key, name, check]) => Object.freeze({ key, name, check })));
const KEYS = KEEP_PARTS.map((p) => p.key);

const NEWER = '더 새로운 판의 기록이 있어요. 새로 고친 뒤 다시 해 주세요';
const rawAll = (storage) => Object.fromEntries(KEYS.map((key) => [key, storage.getItem(key)]));

// 같은 마을인가. 집은 자리와 저장한 때가 열 때마다 달라지므로 배치만 견준다. 집을 열면 물건의 차례가 바뀌고 옛 판은 새 판으로 바뀌므로, 읽은 뒤 이름 차례로 늘어놓고 견준다
const even = (v) => (Array.isArray(v) ? v.map(even) : plain(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, even(v[k])])) : v);
const placed = (text) => { const r = text == null ? null : parse(text); return r?.ok ? JSON.stringify(even(r.state)) : text ?? null; };
export const sameVillage = (a, b) => KEYS.every((key) => (key === SAVE_KEY ? placed(a[key]) === placed(b[key]) : (a[key] ?? null) === (b[key] ?? null)));

// 지금 마을을 담는다. { ok, pack, raw, skipped: [읽지 못해 뺀 것의 이름] }
// house: 저장하지 못한 화면의 집(저장 공간이 찼을 때). 저장소의 옛 집 대신 담는다
export function packVillage(storage, now = new Date(), { house: live = null } = {}) {
  if (!storage) return { ok: false, reason: '이 브라우저에는 저장된 마을이 없어요' };
  let raw; try { raw = rawAll(storage); } catch { return { ok: false, reason: '저장된 마을을 읽지 못했어요' }; }
  const parts = {}, skipped = [], from = live === null ? raw : { ...raw, [SAVE_KEY]: live };
  for (const { key, name, check } of KEEP_PARTS) {
    if (from[key] === null) continue;
    const state = check(from[key]);
    if (state === 'newer') return { ok: false, reason: NEWER };
    if (state === 'ok') parts[key] = from[key]; else skipped.push(name);
  }
  if (!Object.keys(parts).length) return { ok: false, reason: '아직 담을 것이 없어요' };
  return { ok: true, pack: { format: 'maeul-keep', version: KEEP_VERSION, at: now.toISOString(), parts }, raw, skipped };
}

// 읽은 것이 되살려도 되는 것인지 본다. 하나라도 읽히지 않으면 통째로 거절한다(반쪽 마을로 바꾸지 않는다)
export function checkPack(pack) {
  if (!plain(pack) || pack.format !== 'maeul-keep') return { ok: false, reason: '마을을 보관한 글이 아니에요' };
  if (Number(pack.version) > KEEP_VERSION) return { ok: false, reason: '더 새로운 판에서 보관한 마을이에요. 새로 고친 뒤 다시 해 주세요' };
  if (pack.version !== KEEP_VERSION || !plain(pack.parts) || !Object.keys(pack.parts).length || typeof pack.at !== 'string' || Number.isNaN(Date.parse(pack.at))) return { ok: false, reason: '보관한 글이 망가졌어요' };
  for (const key of Object.keys(pack.parts)) if (!KEYS.includes(key)) return { ok: false, reason: '더 새로운 판에서 보관한 마을이에요. 새로 고친 뒤 다시 해 주세요' };
  for (const { key, name, check } of KEEP_PARTS) {
    if (!own(pack.parts, key)) continue;
    const state = typeof pack.parts[key] === 'string' ? check(pack.parts[key]) : 'bad';
    if (state === 'newer') return { ok: false, reason: '더 새로운 판에서 보관한 마을이에요. 새로 고친 뒤 다시 해 주세요' };
    if (state !== 'ok') return { ok: false, reason: `보관한 글의 「${name}」을 읽지 못했어요` };
  }
  return { ok: true, pack };
}

// 마을 한 벌을 한 줄로: 집 단계와 생활마다의 가짓수. 바꾸기 전에 지금 마을과 견주어 보게 한다. parts: { 열쇠: 원문 }
export function villageLine(parts) {
  const get = (key) => parts?.[key] ?? null, h = get(SAVE_KEY) === null ? null : parse(get(SAVE_KEY));
  const { rows } = footprints(readFootprintRecords({ getItem: get }).records);
  return [h?.ok ? `집 ${h.state.house.level}단계` : '집 없음', ...rows.filter((r) => ['gather', 'fish', 'insect', 'farm', 'care', 'isle', 'wood', 'hunt'].includes(r.id) && r.kinds > 0).map((r) => `${r.label} ${r.kinds}종`)].join(', ');
}

// ---- 글로 바꾸기 ----
// 사람이 읽을 첫 줄 + maeul-keep:g:…:end (g 는 gzip, j 는 그대로). 끝 표시가 없으면 붙여 넣다 잘린 것이다. 메신저가 넣은 줄바꿈과 빈칸은 무시한다
const encode = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const decode = (text) => { const s = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function through(bytes, stream, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), pieces = []; let size = 0;
  for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > limit) { reader.cancel().catch(() => {}); throw new Error('too big'); } pieces.push(value); }
  const out = new Uint8Array(size); let at = 0; for (const p of pieces) { out.set(p, at); at += p.byteLength; } return out;
}
export const keepDay = (at) => new Date(at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' });
export async function packText(pack, { zip = typeof CompressionStream === 'function' } = {}) {
  const raw = new TextEncoder().encode(JSON.stringify(pack));
  const body = zip ? `g:${encode(await through(raw, new CompressionStream('gzip'), MAX_RAW))}` : `j:${encode(raw)}`;
  return `${keepDay(pack.at)}에 보관한 마을. 마을의 메뉴 「마을 보관」에서 여세요.\nmaeul-keep:${body}:end\n`;
}
export async function readPack(text) {
  const no = (reason) => ({ ok: false, reason });
  if (typeof text !== 'string' || !text.trim()) return no('보관한 글이 비어 있어요');
  if (text.length > MAX_CODE) return no('마을을 보관한 글이 아니에요');
  const tight = text.replace(/[\s\u200b\ufeff]+/g, ''), at = tight.lastIndexOf('maeul-keep:');
  if (at < 0) return no('마을을 보관한 글이 아니에요');
  const found = /^maeul-keep:([gj]):([A-Za-z0-9_-]+)(:end)?/.exec(tight.slice(at));
  if (!found || !found[3]) return no('글이 끝까지 들어오지 않았어요. 처음부터 끝까지 옮겨 주세요');
  if (found[1] === 'g' && typeof DecompressionStream !== 'function') return no('이 브라우저에서는 열 수 없어요. 다른 브라우저로 열어 주세요');
  let pack;
  try { const bytes = decode(found[2]); pack = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(found[1] === 'g' ? await through(bytes, new DecompressionStream('gzip'), MAX_RAW) : bytes)); }
  catch { return no('보관한 글이 망가졌어요'); }
  return checkPack(pack);
}

// ---- 되살리기 ----
// 바꾸기 전의 마을을 먼저 옆에 적고(busy 1) 하나씩 바꾼 뒤 끝났다고 적는다(busy 0). 어디서 끊겨도 다음에 열 때 바꾸기 전으로 돌아간다(recoverKeep).
const before = (storage) => { const d = json(storage.getItem(BEFORE_KEY)); return plain(d) && d.version === 1 && plain(d.parts) && KEYS.every((k) => !own(d.parts, k) || typeof d.parts[k] === 'string') && [0, 1].includes(d.busy) ? d : null; };
// 지운 것부터 하고 쓴다: 저장소가 거의 찼을 때 두 벌이 겹치지 않게 한다
function put(storage, parts) {
  for (const key of KEYS) if (!own(parts, key)) storage.removeItem(key);
  for (const key of KEYS) if (own(parts, key) && storage.getItem(key) !== parts[key]) storage.setItem(key, parts[key]);
}
function rollBack(storage, parts) { for (const key of KEYS) if (storage.getItem(key) !== (parts[key] ?? null)) storage.removeItem(key); put(storage, parts); }
// 하고 있는 거래가 있으면 바꾸지 않는다: 장부는 기기에 남는데 기록이 바뀌면 물건이 두 배가 되거나 사라진다
export function openTrades(storage) { try { const text = storage.getItem(TRADES_KEY); if (text === null) return 0; const r = parseTrades(text); return r.ok ? Object.keys(r.state.lines).length : -1; } catch { return -1; } }

function swap(storage, parts, now) {
  const no = (reason) => ({ ok: false, reason });
  if (!storage) return no('이 브라우저에는 저장할 수 없어요');
  try {
    if (storage.getItem(TRANSFER_JOURNAL_KEY) !== null || before(storage)?.busy) return no('하던 일이 남아 있어요. 새로 고친 뒤 다시 해 주세요');
    if (openTrades(storage) !== 0) return no('나눔 좌판에 하던 거래가 있어요. 거두거나 마친 뒤 다시 해 주세요');
    const raw = rawAll(storage);
    if (KEEP_PARTS.some(({ key, check }) => raw[key] !== null && check(raw[key]) === 'newer')) return no(NEWER);
    if (sameVillage(raw, parts)) return no('지금 마을과 같아요. 바꿀 것이 없어요'); // 같은 글을 두 번 열어도 바꾸기 전 마을을 잃지 않게
    const old = Object.fromEntries(KEYS.filter((k) => raw[k] !== null).map((k) => [k, raw[k]])), slot = (busy) => JSON.stringify({ version: 1, at: now.toISOString(), busy, parts: old }), last = storage.getItem(BEFORE_KEY);
    try { storage.setItem(BEFORE_KEY, slot(1)); } catch { return no('지금 마을을 남겨 둘 자리가 없어요. 마을은 그대로예요'); }
    try {
      put(storage, parts);
      if (!KEYS.every((k) => storage.getItem(k) === (parts[k] ?? null))) throw new Error('not kept');
      storage.setItem(BEFORE_KEY, slot(0));
    } catch {
      try { rollBack(storage, old); } catch { return { ...no('바꾸다가 멈췄어요. 새로 고치면 바꾸기 전으로 돌아가요'), stuck: true }; }
      try { if (last === null) storage.removeItem(BEFORE_KEY); else storage.setItem(BEFORE_KEY, last); } catch { /* 남아 있어도 지금 마을과 같은 것이다 */ }
      return no('마을을 바꾸지 못했어요. 마을은 그대로예요');
    }
    return { ok: true };
  } catch { return no('저장된 마을을 읽지 못했어요. 마을은 그대로예요'); }
}
// 다른 탭이 기록을 고치는 사이에 끼어들지 않도록 기록마다의 잠금을 모두 얻은 뒤에 한 번에 바꾼다.
// 다른 탭이 잠금 둘을 다른 차례로 쥐면 서로 기다리므로, 잠금 하나를 2초 넘게 얻지 못하면 그것 없이 한다(withLock 이 그렇게 한다)
const WAIT_MS = 2000;
const patient = (locks) => (locks?.request ? { request: (key, run) => locks.request(key, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(WAIT_MS) } : {}, run) } : null);
const hold = (work, locks = typeof navigator !== 'undefined' ? navigator.locks : null) => { const slow = patient(locks); return [BEFORE_KEY, TRADES_KEY, ...KEYS].reduceRight((inner, key) => () => withLock(key, inner, { locks: slow }), work)(); };
export function restoreVillage(storage, pack, { now = new Date(), locks } = {}) {
  const r = checkPack(pack); if (!r.ok) return Promise.resolve(r);
  return hold(() => swap(storage, pack.parts, now), locks);
}
// 바꾸기 전의 마을과 맞바꾼다. 지금 마을이 다음의 「바꾸기 전」이 되므로 한 번 더 하면 제자리다
export function swapBack(storage, { now = new Date(), locks } = {}) {
  return hold(() => { let was; try { was = storage && before(storage); } catch { was = null; } return was ? swap(storage, was.parts, now) : { ok: false, reason: '바꾸기 전의 마을이 없어요' }; }, locks);
}
// 바꾸기 전 마을의 원문들과 바꾼 날. 없거나 읽지 못하면 null, ''
export function beforeParts(storage) { try { return before(storage)?.parts ?? null; } catch { return null; } }
export function beforeDay(storage) { try { const d = storage && before(storage); return d && !d.busy ? keepDay(d.at) : ''; } catch { return ''; } }
// 바꾸다 끊긴 것을 되돌린다. 마을을 열 때 집을 읽기 전에 한 번 한다. 돌려주는 것: 되돌렸는가
export function recoverKeep(storage, { locks } = {}) {
  try { if (!storage || !before(storage)?.busy) return Promise.resolve(false); } catch { return Promise.resolve(false); }
  return withLock(BEFORE_KEY, () => { const d = before(storage); if (!d?.busy) return false; rollBack(storage, d.parts); storage.removeItem(BEFORE_KEY); return true; }, { locks });
}
