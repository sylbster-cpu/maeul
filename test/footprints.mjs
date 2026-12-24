// 수첩의 발자취 칸(2026-12-23)을 실제 터치로 열어 본다.
//   TOUCH=1 node tools/shot.mjs / shots/footprints 320 568 test/footprints.mjs   (CI 는 가장 좁은 320×568 과 가로 844×390)
// 빈 기록, 심어 둔 기록(낚시·채집·곤충·음악), 읽지 못하는 기록에서 칸의 글과 배치를 보고, 저장을 건드리지 않는지 본다.
// 숲에서 하나를 실제로 주운 뒤 수가 느는지, 날씨가 바뀌면 지금 마을의 모습 글이 바뀌는지, 친구 집을 구경하는 동안에도 열리는지도 본다
import { FISH, FISHING_KEY, createFishingSaver } from '../src/fishing.js';
import { GATHER, GATHER_KEY, createGatherState, createGatherSaver } from '../src/gathering.js';
import { GATHER_SPOTS } from '../src/forest.js';

const BOOK_KEY = 'maeul:insects', MUSIC_KEY = 'maeul:music';
const fishIds = Object.keys(FISH), gatherIds = Object.keys(GATHER);
const mid = (o) => +((o.min + o.max) / 2).toFixed(1);
// 낚시와 채집 기록은 게임의 저장기가 쓰는 원문 그대로 심는다(가짜 저장소에 저장해 원문을 얻는다)
function rawOf(makeSaver, key, state) {
  const m = new Map(), storage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  if (makeSaver(storage).save(state) !== true || !m.has(key)) throw new Error(`심을 기록을 만들지 못했습니다: ${key}`);
  return m.get(key);
}
const SEEDS = {
  [FISHING_KEY]: rawOf(createFishingSaver, FISHING_KEY, { version: 2, log: { [fishIds[0]]: { best: mid(FISH[fishIds[0]]), first: '2026-11-25', count: 4 }, [fishIds[1]]: { best: mid(FISH[fishIds[1]]), first: '2026-12-02', count: 1 } } }),
  [GATHER_KEY]: rawOf(createGatherSaver, GATHER_KEY, { ...createGatherState(), log: { [gatherIds[0]]: { best: mid(GATHER[gatherIds[0]]), first: '2026-11-22', count: 7 } } }),
  [BOOK_KEY]: JSON.stringify({ version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, stag: { count: 2, best: 5.6, first: '2026-12-11' } } }),
  [MUSIC_KEY]: JSON.stringify({ version: 1, songs: { '0123456789abcdef': { title: '첫 곡', notes: [[0, 1], [400, 3]], createdAt: 1 } } }),
};

export default async function footprintsTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const put = (pairs) => g((list) => { for (const [k, v] of list) { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } }, Object.entries(pairs));
  // 저장소 전체(열쇠와 원문). 발자취 칸이 새 열쇠를 만들거나 다른 기록을 건드리지 않는지 본다
  const raws = () => g(() => Object.keys(window.localStorage).sort().map((k) => [k, window.localStorage.getItem(k)]));
  const reload = async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await frames(6); };
  const open = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g(() => document.getElementById('log-tab-prints').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-prints').tap(); await frames(3); }
  };
  const close = async () => { await page.locator('#fish-close').tap(); await frames(3); };
  const look = () => g(() => {
    const layer = document.getElementById('fish-layer'), d = layer.querySelector('.share-panel'), r = d.getBoundingClientRect(), box = document.getElementById('log-prints');
    const tabs = [...d.querySelectorAll('.log-tabs button')].map((b) => { const q = b.getBoundingClientRect(); return { text: b.textContent, w: Math.round(q.width), h: Math.round(q.height), left: q.left, right: q.right, top: q.top, bottom: q.bottom }; });
    // 창의 내용 상자(안쪽 여백을 뺀 곳). 단추가 여백으로 삐져나오면 안 된다
    const cs = getComputedStyle(d), inL = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), inR = r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
    return {
      open: !layer.hidden, shown: !box.hidden, pressed: d.querySelector('.log-tabs button[aria-pressed=true]')?.textContent, tabs,
      now: box.querySelector('#prints-now')?.textContent || '', rows: Object.fromEntries([...box.querySelectorAll('#prints-list li')].map((li) => [li.dataset.kind, li.textContent])),
      labels: [...box.querySelectorAll('#prints-list strong')].map((s) => s.textContent),
      summary: box.querySelector('#prints-summary')?.hidden ? '' : (box.querySelector('#prints-summary')?.textContent || ''), problem: box.querySelector('#prints-problem')?.textContent || '',
      others: ['gather', 'fish', 'insect', 'farm'].filter((n) => !document.getElementById(`log-${n}`).hidden),
      inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      sideways: d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1,
      tabsInside: tabs.every((t) => t.left >= inL - 0.5 && t.right <= inR + 0.5), apart: tabs.every((t, i) => !i || t.left >= tabs[i - 1].right - 0.5 || t.top >= tabs[i - 1].bottom - 0.5), // 아주 좁은 화면에서는 세 칸씩 두 줄이다
      tiny: [...box.querySelectorAll('p, span, strong')].map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 14).length,
    };
  });

  // 1. 빈 기록
  await put(Object.fromEntries(Object.keys(SEEDS).map((k) => [k, null]))); await reload();
  await open();
  const empty = await look();
  say('수첩에 발자취 칸이 있고, 누르면 그 칸만 보인다', empty.open && empty.shown && empty.pressed === '발자취' && empty.others.length === 0, { pressed: empty.pressed, others: empty.others });
  say('칸 단추 여섯이 창의 안쪽 여백 안에 겹치지 않고 들어가며 누를 크기다', empty.tabs.length === 6 && empty.tabsInside && empty.apart && empty.tabs.every((t) => t.h >= 44 && t.w >= 44) && !empty.sideways && empty.inside, empty.tabs);
  say('빈 기록: 아직 남긴 발자취가 없다고 알리고 줄이 없다', Object.keys(empty.rows).length === 0 && empty.summary.startsWith('아직 남긴 발자취가 없습니다') && !empty.problem, { summary: empty.summary });
  // 자동 시험은 낮 12시·맑음으로 열린다(tools/shot.mjs)
  say('지금 마을의 모습: 맑은 낮에는 숲과 숲길을 알린다(동물 이름은 밝히지 않는다)', empty.now === '지금은 낮입니다. 숲, 쉼터로 가는 숲길에 동물이 나와 있습니다.', empty.now);
  await page.screenshot({ path: `${out}-1-empty.png` });
  await close();

  // 2. 심어 둔 기록
  await put(SEEDS); await reload();
  const seeded = await raws();
  await open();
  const full = await look();
  say('심어 둔 기록: 채집·낚시·곤충·음악의 발자취가 적힌다', full.rows.gather === '채집1종 · 모두 7개 주움' && full.rows.fish === '낚시2종 · 모두 5마리 낚음' && full.rows.insect === '곤충2종 · 모두 5마리 만남' && full.rows.music === '음악1곡 남김', full.rows);
  say('해 보지 않은 생활(농사·만들기)의 줄은 없고, 차례는 채집·낚시·곤충·음악이다', full.labels.join() === '채집,낚시,곤충,음악', full.labels);
  say('처음 발자취를 남긴 날을 적는다', full.summary === '처음 발자취를 남긴 날은 2026.11.22입니다.' && !full.problem, full.summary);
  say('종류가 모두 몇 가지인지는 적지 않는다', !Object.values(full.rows).some((t) => /\/|가운데|남은/.test(t)), full.rows);
  say('글자가 작지 않고 창이 화면 안에 있다', full.tiny === 0 && full.inside && !full.sideways, { tiny: full.tiny });
  await page.screenshot({ path: `${out}-2-seeded.png` });
  say('발자취 칸은 저장을 건드리지 않는다(저장소 전체가 그대로다)', JSON.stringify(await raws()) === JSON.stringify(seeded));
  await close();

  // 3. 숲에서 하나를 주우면 채집의 수가 는다(수첩을 다시 열면 반영된다)
  const before = await g(() => Object.values(window.__game.gathering.store.state.log).reduce((n, e) => n + e.count, 0));
  for (const spot of GATHER_SPOTS) {
    await g(([x, z]) => { window.__game.character.setPlace('yard', x, z, 0); window.__game.view.snapFocus(x, z); }, [spot.x, spot.z]);
    // 닿으면 줍는다. 기록은 조금 뒤에 적히므로 수가 늘 때까지 기다린다(이 자리에 주울 것이 없으면 다음 자리로)
    const got = await page.waitForFunction((n) => Object.values(window.__game.gathering.store.state.log).reduce((a, e) => a + e.count, 0) > n, before, { timeout: 2500 }).then(() => true, () => false);
    if (got) break;
  }
  // 주민을 숲 밖으로 옮겨 더 줍지 않게 한다
  await g(() => { window.__game.character.setPlace('yard', 12, 14, 0); window.__game.view.snapFocus(12, 14); }); await frames(6);
  const picked = await g(() => { const log = window.__game.gathering.store.state.log; return { kinds: Object.keys(log).length, count: Object.values(log).reduce((n, e) => n + e.count, 0) }; });
  await open();
  const after = await look();
  say('숲에서 하나를 주우면 채집의 발자취가 는다', picked.count === before + 1 && after.rows.gather === `채집${picked.kinds}종 · 모두 ${picked.count}개 주움`, { picked, row: after.rows.gather });
  await close();

  // 4. 날씨가 바뀌면 지금 마을의 모습이 바뀐다(수첩을 열 때마다 다시 읽는다)
  await g(() => history.replaceState(null, '', '?hour=20&weather=rain'));
  await open();
  const rain = await look();
  say('비 오는 밤: 연못가와 숲길을 알리고 길에 물이 고였다고 적는다', rain.now === '지금은 비 오는 밤입니다. 연못가, 쉼터로 가는 숲길에 동물이 나와 있습니다. 길에 물이 고였습니다.', rain.now);
  await close();
  await g(() => history.replaceState(null, '', '?hour=13&weather=clear&wet=0.5'));
  await open();
  const wet = await look();
  say('비 갠 뒤: 길에 물웅덩이가 남아 있다고 적는다', wet.now.endsWith('비가 갠 지 얼마 되지 않아 길에 물웅덩이가 남아 있습니다.') && wet.now.startsWith('지금은 낮입니다.'), wet.now);
  await close();
  await g(() => history.replaceState(null, '', location.pathname));

  // 5. 읽지 못하는 기록: 0으로 보이지 않고 읽지 못했다고 알린다. 원문은 그대로다
  await put({ [MUSIC_KEY]: '{깨진 곡' }); await reload();
  let kept = await raws();
  await open();
  const badMusic = await look();
  say('읽지 못하는 음악 기록: 줄을 빼고 음악 기록을 읽지 못했다고 알린다', !('music' in badMusic.rows) && badMusic.problem.startsWith('저장된 음악 기록을 지금 읽지 못했습니다') && badMusic.rows.insect === '곤충2종 · 모두 5마리 만남', { problem: badMusic.problem, rows: badMusic.rows });
  say('읽지 못한 기록이 있으면 처음 남긴 날을 단정하지 않는다', badMusic.summary === '', badMusic.summary);
  await close();
  say('읽지 못하는 음악 기록의 원문을 덮어쓰지 않는다', JSON.stringify(await raws()) === JSON.stringify(kept));
  // 내 집 화면에서 곤충 기록이 더 새 판일 때(독립 검토 2026-12-23: 안내 없이 줄만 사라졌다)
  await put({ [MUSIC_KEY]: SEEDS[MUSIC_KEY], [BOOK_KEY]: JSON.stringify({ version: 9, entries: {} }) }); await reload();
  kept = await raws();
  await open();
  const badBook = await look();
  say('읽지 못하는 곤충 기록: 줄을 빼고 곤충 기록을 읽지 못했다고 알린다', !('insect' in badBook.rows) && badBook.problem.startsWith('저장된 곤충 기록을 지금 읽지 못했습니다') && badBook.rows.music === '음악1곡 남김', { problem: badBook.problem, rows: badBook.rows });
  say('읽지 못해도 다른 생활의 발자취는 그대로 보인다', badBook.rows.fish === '낚시2종 · 모두 5마리 낚음' && !!badBook.rows.gather, badBook.rows);
  await page.screenshot({ path: `${out}-3-problem.png` });
  await close();
  say('읽지 못하는 곤충 기록의 원문을 덮어쓰지 않는다', JSON.stringify(await raws()) === JSON.stringify(kept));
  // 다른 기록이 하나도 없고 읽지 못한 기록만 있을 때: "아직 없다"고 하지 않는다
  await put({ ...Object.fromEntries(Object.keys(SEEDS).map((k) => [k, null])), [MUSIC_KEY]: '{깨진 곡' }); await reload();
  await open();
  const only = await look();
  say('읽지 못한 기록만 있을 때: 아직 없다고 하지 않고 읽지 못했다고만 알린다', Object.keys(only.rows).length === 0 && only.summary === '' && only.problem.includes('음악'), { summary: only.summary, problem: only.problem });
  await close();

  // 6. 친구 집을 구경하는 동안(공유 링크)에도 발자취 칸이 열리고 내 기록을 읽기만 한다
  // (과거에 곤충 칸은 구경 중에 그릴 함수가 없어 예외가 났다. 구경용 life 에는 들고 있는 곤충 기록이 없다)
  await put(SEEDS); await reload();
  const link = await g(async () => {
    const { makeShareLink, PUBLIC_SHARE_URL } = await import('./src/share.js');
    const copy = structuredClone(window.__game.store.state); copy.house.roof = 'terracotta';
    return makeShareLink(copy, PUBLIC_SHARE_URL);
  });
  await Promise.all([page.waitForEvent('load'), g((hash) => { location.hash = hash; }, new URL(link).hash)]);
  await page.waitForFunction(() => window.__ready === true && document.getElementById('my-home').hidden === false, null, { timeout: 60000 }); await frames(6);
  kept = await raws();
  const errorsBefore = errors.length;
  await open();
  const guest = await look();
  say('친구 집 구경 중에도 발자취 칸이 열리고 내 기록이 보인다', guest.open && guest.pressed === '발자취' && guest.rows.insect === '곤충2종 · 모두 5마리 만남' && guest.rows.fish === '낚시2종 · 모두 5마리 낚음' && guest.rows.music === '음악1곡 남김' && !guest.problem && errors.length === errorsBefore, { rows: guest.rows, problem: guest.problem });
  await page.locator('#log-tab-insect').tap(); await frames(3); await page.locator('#log-tab-farm').tap(); await frames(3); await page.locator('#log-tab-prints').tap(); await frames(3);
  const back = await look();
  say('구경 중 다른 칸을 오가도 오류가 없다', back.pressed === '발자취' && !!back.rows.gather && errors.length === errorsBefore, errors.slice(errorsBefore, errorsBefore + 2));
  await close();
  say('구경 중 발자취 칸을 보아도 저장된 것이 바뀌지 않는다', JSON.stringify(await raws()) === JSON.stringify(kept));
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
