// 맞은 계절의 기록을 읽고 쓴다(2026-12-23). 규칙과 명령은 season.js 에 있고 여기는 저장소만 다룬다. three.js 와 DOM 을 부르지 않는다.
// 기록은 이 브라우저에만 둔다(열쇠 maeul:seasons). 읽지 못한 기록(깨졌거나 더 새 판)에는 쓰지 않는다
import { SEASON_KEY, emptySeasonBook, readSeasonBook, validateSeason, applySeason, serializeSeasonBook, seasonToRecord, kstDayText } from './season.js';

export function createSeasonBook({ storage = null, now = () => Date.now(), search = () => globalThis.location?.search || '' } = {}) {
  let state = emptySeasonBook(), writable = false, problem = false;
  // 저장된 것을 다시 읽는다(다른 탭이 먼저 적었을 수 있다). 읽지 못하면 들고 있던 것을 그대로 두고 쓰지 않는다
  function load() {
    if (!storage) { writable = false; problem = false; return; }
    try {
      const r = readSeasonBook(storage.getItem(SEASON_KEY));
      if (r.ok) { state = r.state; writable = true; problem = false; } else { writable = false; problem = true; }
    } catch { writable = false; problem = true; }
  }
  // 지금의 계절을 아직 맞지 않았으면 오늘(한국 날짜) 맞았다고 적는다. 주소의 ?season= 으로 보는 동안에는 적지 않는다(season.js seasonToRecord).
  // 돌려주는 것: 새로 적었으면 { season, first: 이 마을의 첫 기록인가 }, 아니면 null
  function meet() {
    load();
    if (!writable) return null;
    let cmd;
    try { const date = new Date(now()), season = seasonToRecord(search(), date); if (!season) return null; cmd = { type: 'meet', season, day: kstDayText(date) }; } catch { return null; }
    if (!validateSeason(state, cmd)) return null;
    const next = applySeason(state, cmd), first = Object.keys(state.met).length === 0;
    try { storage.setItem(SEASON_KEY, serializeSeasonBook(next)); } catch { return null; } // 쓰지 못하면 들고 있는 것도 바꾸지 않는다
    state = next;
    return { season: cmd.season, first };
  }
  load();
  return { load, meet, get state() { return state; }, get problem() { return problem; }, get writable() { return writable; } };
}
