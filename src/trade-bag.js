// 거래할 때 내 기록을 읽고 고친다(농사·채집·농원). 셈은 trade-log.js, 차례는 trade-book.js 에 있다. 서버에는 아무것도 보내지 않는다.
// 고칠 때마다 그 기록의 웹 잠금 안에서 새로 읽고 저장한다(마을에서 거두고 파는 것과 차례를 지킨다). three.js 를 부르지 않는다.
import { CROPS, CROP_ORDER, FARM_KEY, caughtFrom, createFarmSaver, createFarmStore, cropLeft, fishLeft } from './farming.js';
import { GATHER, GATHER_KEY, GATHER_ORDER, createGatherSaver, createGatherStore, ownedFound, placedFound } from './gathering.js';
import { CARE_KEY, YIELDS, YIELD_ORDER, careLeft, createCareSaver, createCareStore } from './care.js';
import { FISH, FISH_ORDER, createFishingSaver } from './fishing.js'; // 낚은 수를 읽기만 한다
import { parse as parseHouse, SAVE_KEY } from './save.js';

const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
export const TRADE_KINDS = Object.freeze([...CROP_ORDER, ...FISH_ORDER, ...GATHER_ORDER, ...YIELD_ORDER]);
export const tradeInfo = (id) => (own(CROPS, id) ? { label: CROPS[id].label, unit: CROPS[id].unit } : own(FISH, id) ? { label: FISH[id].label, unit: '마리' } : own(GATHER, id) ? { label: GATHER[id].label, unit: GATHER[id].unit } : own(YIELDS, id) ? { label: YIELDS[id].label, unit: YIELDS[id].unit } : { label: id, unit: '개' });
export const goodsText = (g) => { const { label, unit } = tradeInfo(g.id); return `${label} ${g.n}${unit}`; };

function locked(key, work) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : null, failed = { ok: false, reason: '기록을 저장하지 못했습니다' };
  if (!locks?.request) return Promise.resolve(work());
  let ran = false; const run = () => { ran = true; return work(); };
  return Promise.resolve(locks.request(key, run)).catch(() => (ran ? failed : work()));
}

export function createTradeBag({ storage }) {
  const farm = { key: FARM_KEY, saver: createFarmSaver(storage), store: createFarmStore }, found = { key: GATHER_KEY, saver: createGatherSaver(storage), store: createGatherStore }, care = { key: CARE_KEY, saver: createCareSaver(storage), store: createCareStore };
  const homeOf = (kind) => (own(CROPS, kind) || own(FISH, kind) ? farm : own(GATHER, kind) ? found : own(YIELDS, kind) ? care : null);
  const read = (home) => { const r = home.saver.available ? home.saver.load() : null; return r?.ok ? { ok: true, state: r.state } : { ok: false, reason: r?.newer ? '더 새로운 판의 기록입니다 · 새로 고쳐 주세요' : '기록을 읽지 못했습니다' }; };
  const caught = () => { const saver = createFishingSaver(storage), r = saver.available ? saver.load() : null; return r?.ok ? caughtFrom(r.state.log) : {}; };
  // 집에 놓아 둔 것은 내보내지 못한다. 집 저장이 있는데 읽지 못하면 놓인 수를 알 수 없으므로 주운 것은 내보내지 않는다(null)
  const placed = () => { let text = null; try { text = storage.getItem(SAVE_KEY); } catch { return null; } if (text === null) return {}; try { const r = parseHouse(text); return r.ok ? placedFound(r.state) : null; } catch { return null; } };
  return {
    // 지금 내보낼 수 있는 수. { 종류: 수 } (가진 것만)
    have() {
      const out = {}, put = (id, n) => { if (n > 0) out[id] = n; }, f = read(farm), g = read(found), c = read(care);
      if (f.ok) { const fish = caught(); for (const id of CROP_ORDER) put(id, cropLeft(f.state, id)); for (const id of FISH_ORDER) put(id, fishLeft(f.state, fish, id)); }
      const down = placed(); if (g.ok && down) { const mine = ownedFound(g.state); for (const id of GATHER_ORDER) put(id, mine[id] - (down[id] || 0)); }
      if (c.ok) for (const id of YIELD_ORDER) put(id, careLeft(c.state, id));
      return out;
    },
    // 그 종류의 수를 아는가(기록을 읽었는가). 종류를 주지 않으면 네 기록 모두
    knows(kind) {
      if (!kind) return [CROP_ORDER[0], FISH_ORDER[0], GATHER_ORDER[0], YIELD_ORDER[0]].every((id) => this.knows(id));
      const home = homeOf(kind); if (!home || !read(home).ok) return false;
      return own(GATHER, kind) ? !!placed() : own(FISH, kind) ? createFishingSaver(storage).load()?.ok === true : true;
    },
    // 이 거래를 이 기기의 기록에 이미 적었는가. 기록 하나라도 읽지 못하면 null(모른다)
    wrote(id) { let any = false; for (const home of [farm, found, care]) { const r = read(home); if (!r.ok) return null; if (Object.prototype.hasOwnProperty.call(r.state.traded, id)) any = true; } return any; },
    move(cmd) {
      const home = homeOf(cmd.kind); if (!home) return Promise.resolve({ ok: false, reason: '주고받을 수 없는 것입니다' });
      return locked(home.key, () => {
        const r = read(home); if (!r.ok) return r;
        const more = {}; if (cmd.type === 'tradeOut' && own(FISH, cmd.kind)) more.caught = caught();
        if (cmd.type === 'tradeOut' && home === found) { more.placed = placed(); if (!more.placed) return { ok: false, reason: '집 저장을 읽지 못해 내보낼 수 없습니다' }; }
        const store = home.store(r.state), done = store.dispatch({ ...cmd, ...more }); if (!done.ok) return done;
        return home.saver.save(store.state) ? { ok: true } : { ok: false, reason: '기록을 저장하지 못했습니다' };
      });
    },
  };
}
