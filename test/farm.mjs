// 초원의 밭(11단계 농사, 2026-12-16 사용자 결정)의 확인. 씨앗을 줍고, 심고, 기다려 거두고, 수첩의 농사 칸에서 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/farm.mjs
// 1. 초원에 씨앗 주머니 넷과 빈 밭 여섯 칸이 있다
// 2. 씨앗 주머니를 누르면 걸어가 줍는다. 기록은 집과 다른 열쇠에 저장되고 집 저장은 바뀌지 않는다
// 3. 밭 칸을 누르면 그 앞으로 걸어가고, 가진 씨앗의 심기 단추가 뜬다(그동안 곤충 단추는 숨는다)
// 4. 심으면 씨앗이 줄고 칸에 싹이 난다. 시간이 흐르면 자라고, 다 자라면 거두기 단추로 거둔다
// 5. 다 자란 칸을 멀리서 누르면 걸어가 바로 거둔다
// 6. 수첩의 넷째 칸 농사에 씨앗·거둔 수·자라는 칸이 보인다. 글자와 단추 크기, 가로 넘침을 본다
// 7. 새로 열어도 기록과 자라는 작물이 남는다
// 8. 씨앗이 없으면 빈 칸 앞에서 심을 씨앗이 없다고 알린다
// 9. 저장하지 못하면 줍지 못했다고 알리고, 곁에 서 있어도 되풀이해 줍지 않는다
// 10. 친구 집을 구경하는 동안에는 씨앗이 놓이지 않고 밭 칸을 눌러도 아무 일이 없다. 수첩의 농사 칸은 내 기록을 보여 준다
import { CROPS, PLOTS, SLOT_SEEDS, FARM_KEY, growMs } from '../src/farming.js';

export default async function farmTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const groundTap = async (x, z) => {
    let p = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
    for (let i = 0; i < 40; i++) {
      await frames(4);
      const q = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    await tap(p.x, p.y);
  };
  // 시각을 붙잡고 필요한 만큼 앞으로 옮긴다. 뜬 알림은 모두 모아 둔다(곤충 알림에 가려도 찾게)
  const T0 = Date.UTC(2026, 11, 16, 4, 30); // 한국 13:30, 시간대의 한가운데
  const setup = (t) => g((t) => {
    window.__farmNow = t;
    window.__game.farm.setClock?.(() => new Date(window.__farmNow));
    window.__toasts = [];
    const toast = document.getElementById('toast');
    new MutationObserver(() => { if (!toast.hidden && toast.textContent) window.__toasts.push(toast.textContent); }).observe(toast, { childList: true, characterData: true, subtree: true, attributes: true });
  }, t);
  const advance = async (ms) => { await g((d) => { window.__farmNow += d; window.__game.farm.setClock(() => new Date(window.__farmNow)); }, ms); await frames(4); };
  const toasts = () => g(() => window.__toasts.join(' / '));
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]);
  const stopped = () => page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 90000 });
  const farm = () => g(() => {
    const { farm, farmArt } = window.__game, s = farm.store.state;
    const bars = [...document.querySelectorAll('.life-actions')].map((b) => ({ farm: b.classList.contains('farm-actions'), hidden: b.hidden, text: [...b.querySelectorAll('button')].map((x) => x.textContent) }));
    return { seeds: s.seeds, plots: s.plots, crops: s.crops, picked: s.picked, left: farm.seedsLeft?.map((x) => ({ ...x })) || [], art: farmArt.state, selected: farm.selected ?? null, focused: farm.focused,
      farmBar: bars.find((b) => b.farm) || null, lifeBar: bars.find((b) => !b.farm) || null };
  });
  const farmButton = (text) => page.locator('.farm-actions button', { hasText: text });
  const total = (map) => Object.values(map).reduce((a, b) => a + b, 0);

  await page.waitForTimeout(300);
  await setup(T0);
  await frames(8);

  // 1. 씨앗 주머니와 빈 밭
  let f = await farm();
  say(`초원에 씨앗 주머니 ${SLOT_SEEDS}개와 빈 밭 ${PLOTS.length}칸이 있다`, f.left.length === SLOT_SEEDS && f.art.seeds.length === SLOT_SEEDS && f.art.plots.length === PLOTS.length && f.art.plots.every((k) => k === ''),
    { 씨앗: f.left.length, 그린씨앗: f.art.seeds.length, 칸: f.art.plots });
  await place(46, -32.6); await frames(20);
  await page.screenshot({ path: `${out}-1-farm.png` });

  // 2. 씨앗 주머니를 눌러 줍는다
  const houseBefore = await g(() => localStorage.getItem('house-lab-web:save'));
  const pickSeed = async (seed) => {
    await place(seed.x + 1.8, seed.z + 0.4); await frames(12);
    await groundTap(seed.x, seed.z);
    await page.waitForFunction((id) => window.__game.farm.store.state.picked.includes(id), seed.id, { timeout: 90000 });
    await frames(6);
  };
  const s1 = f.left[0];
  await pickSeed(s1);
  f = await farm();
  const stored = await g((key) => ({ farm: localStorage.getItem(key), house: localStorage.getItem('house-lab-web:save') }), FARM_KEY);
  say('씨앗 주머니를 누르면 걸어가 줍고 그 씨앗이 하나 는다', f.seeds[s1.crop] === 1 && total(f.seeds) === 1 && f.left.length === SLOT_SEEDS - 1 && f.art.seeds.length === SLOT_SEEDS - 1, { 씨앗: f.seeds, 남은주머니: f.left.length });
  say('처음 주우면 밭에 심어 보라고 알린다', (await toasts()).includes(`${CROPS[s1.crop].label} 씨앗을 주웠습니다. 초원 북쪽의 밭에 심어 보세요`), await toasts());
  say('농사 기록은 집과 다른 열쇠에 저장되고 집 저장은 바뀌지 않는다', !!stored.farm && JSON.parse(stored.farm).format === 'farm-log' && stored.house === houseBefore);

  // 3. 밭 칸을 누르면 그 앞으로 걸어가고 심기 단추가 뜬다
  await place(46, -32.2); await frames(12);
  await groundTap(PLOTS[1].x, PLOTS[1].z);
  await page.waitForFunction(() => window.__game.farm.focused, null, { timeout: 90000 });
  await frames(4);
  f = await farm();
  const pos = await g(() => ({ ...window.__game.character.pos }));
  say('밭 칸을 누르면 그 칸 앞에 서고 칸이 골라진다', f.selected === 1 && f.art.chosen === 1 && Math.hypot(pos.x - PLOTS[1].stand.x, pos.z - PLOTS[1].stand.z) < 0.9, { 고른칸: f.selected, 자리: pos });
  say('가진 씨앗의 심기 단추가 뜬다', f.farmBar && !f.farmBar.hidden && f.farmBar.text.length === 1 && f.farmBar.text[0] === `${CROPS[s1.crop].label} 심기 · 씨앗 1개`, f.farmBar);
  say('밭 앞에서는 곤충 단추가 숨는다', !!f.lifeBar && (f.lifeBar.hidden || !f.lifeBar.text.some((t) => t.includes('살금살금'))), f.lifeBar);
  const size = await g(() => { const b = document.querySelector('.farm-actions button').getBoundingClientRect(); return { h: b.height, right: b.right, vw: window.innerWidth }; });
  say('심기 단추는 손가락으로 누를 크기이고 화면 안에 있다', size.h >= 44 && size.right <= size.vw, size);
  await page.screenshot({ path: `${out}-2-plant-button.png` });

  // 4. 심고, 자라고, 거둔다
  await farmButton('심기').tap();
  await page.waitForFunction(() => !!window.__game.farm.store.state.plots[1], null, { timeout: 30000 });
  await frames(6);
  f = await farm();
  say('심으면 씨앗이 줄고 칸에 심은 것이 그려진다', total(f.seeds) === 0 && f.plots[1]?.crop === s1.crop && f.plots[1].at === T0 && f.art.plots[1] === `${s1.crop}:0`, { 씨앗: f.seeds, 칸: f.plots[1], 그림: f.art.plots[1] });
  say('심은 뒤에는 남은 시간이 단추에 보인다', f.farmBar?.text.length === 1 && f.farmBar.text[0].includes('남음') && (await toasts()).includes('게임을 닫아도 자랍니다'), f.farmBar);
  const grow = growMs(s1.crop);
  await advance(Math.ceil(grow * 0.5)); await page.waitForFunction((key) => window.__game.farmArt.state.plots[1] === key, `${s1.crop}:1`, { timeout: 30000 }).catch(() => {});
  f = await farm();
  say('시간의 절반이 지나면 싹이 나고 아직 거둘 수 없다', f.art.plots[1] === `${s1.crop}:1` && !f.farmBar.text.some((t) => t.includes('거두기')), { 그림: f.art.plots[1], 단추: f.farmBar.text });
  await advance(Math.ceil(grow * 0.5)); await page.waitForFunction(() => document.querySelector('.farm-actions [data-act=harvest]'), null, { timeout: 30000 }).catch(() => {});
  f = await farm();
  say('다 자라면 그림이 바뀌고 거두기 단추가 뜬다', f.art.plots[1] === `${s1.crop}:3` && f.farmBar.text[0] === `${CROPS[s1.crop].label} 거두기`, { 그림: f.art.plots[1], 단추: f.farmBar.text });
  await page.screenshot({ path: `${out}-3-ripe.png` });
  await farmButton('거두기').tap();
  await page.waitForFunction(() => !window.__game.farm.store.state.plots[1], null, { timeout: 30000 });
  await frames(6);
  f = await farm();
  say('거두면 칸이 비고 거둔 수가 하나 는다', f.plots[1] === null && f.crops[s1.crop]?.count === 1 && f.art.plots[1] === '' && (await toasts()).includes(`처음 거둔 ${CROPS[s1.crop].label}입니다`), { 거둔것: f.crops, 알림: (await toasts()).slice(-80) });

  // 5. 다 자란 칸을 멀리서 누르면 걸어가 바로 거둔다. 뒷줄 칸(서는 곳이 북쪽)으로 본다
  const s2 = f.left[0];
  await pickSeed(s2);
  await place(46, -32.2); await frames(12);
  await groundTap(PLOTS[4].x, PLOTS[4].z);
  await page.waitForFunction(() => window.__game.farm.focused, null, { timeout: 90000 });
  await farmButton('심기').tap();
  await page.waitForFunction(() => !!window.__game.farm.store.state.plots[4], null, { timeout: 30000 });
  await advance(growMs(s2.crop) + 1000);
  await place(46, -31.4); await frames(12);
  f = await farm();
  say('자리를 떠나면 고른 칸이 풀리고 단추가 사라진다', f.selected === null && f.farmBar.hidden && f.art.chosen === -1, { 고른칸: f.selected, 단추: f.farmBar });
  const before = f.crops[s2.crop]?.count || 0;
  await groundTap(PLOTS[4].x, PLOTS[4].z);
  await page.waitForFunction(() => !window.__game.farm.store.state.plots[4], null, { timeout: 90000 }).catch(() => {});
  await stopped(); await frames(6);
  f = await farm();
  const at4 = await g(() => ({ ...window.__game.character.pos }));
  say('다 자란 칸을 누르면 걸어가 바로 거둔다', f.plots[4] === null && f.crops[s2.crop].count === before + 1 && Math.hypot(at4.x - PLOTS[4].stand.x, at4.z - PLOTS[4].stand.z) < 0.9, { 거둔것: f.crops, 자리: at4 });

  // 6. 수첩의 농사 칸. 자라는 칸이 보이게 하나 더 심어 둔다
  const s3 = f.left[0];
  await pickSeed(s3);
  await place(46, -32.2); await frames(12);
  await groundTap(PLOTS[0].x, PLOTS[0].z);
  await page.waitForFunction(() => window.__game.farm.focused, null, { timeout: 90000 });
  await farmButton('심기').tap();
  await page.waitForFunction(() => !!window.__game.farm.store.state.plots[0], null, { timeout: 30000 });
  await page.locator('#fish-log').tap(); await frames(3);
  const tabs = await g(() => [...document.querySelectorAll('.log-tabs button')].map((b) => ({ text: b.textContent, h: b.getBoundingClientRect().height })));
  say('수첩의 칸은 채집·낚시·곤충·농사이고 단추는 누를 크기다', tabs.map((t) => t.text).join(',') === '채집,낚시,곤충,농사' && tabs.every((t) => t.h >= 44), tabs);
  await page.locator('#log-tab-farm').tap(); await frames(3);
  const book = () => g(() => {
    const panel = document.querySelector('#fish-layer .share-panel'), body = document.getElementById('log-farm');
    const fonts = [...body.querySelectorAll('strong, span, small, p')].map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { hidden: body.hidden, pressed: [...document.querySelectorAll('.log-tabs button[aria-pressed=true]')].map((b) => b.textContent).join(','),
      rows: [...body.querySelectorAll('li')].map((li) => ({ kind: li.dataset.kind, text: li.textContent })), summary: body.querySelector('#farm-summary')?.textContent || '',
      minFont: Math.min(...fonts), overflow: panel.scrollWidth - panel.clientWidth };
  });
  let b = await book();
  const expectRows = [...new Set([s1.crop, s2.crop, s3.crop])];
  say('농사 칸에 길러 본 작물만 줄로 보인다', !b.hidden && b.pressed === '농사' && b.rows.length === expectRows.length && expectRows.every((id) => b.rows.some((r) => r.kind === id)), { 줄: b.rows });
  const row3 = b.rows.find((r) => r.kind === s3.crop)?.text || '';
  say('거둔 수와 자라는 칸, 처음 거둔 날이 적힌다', b.rows.some((r) => r.text.includes('거둔 것 1') || r.text.includes('거둔 것 2')) && row3.includes('자라는 칸 1칸') && b.rows.some((r) => r.text.includes('처음 거둔 날 12월 16일')) && b.summary.includes(`${PLOTS.length}칸 가운데 1칸`), { 줄: b.rows, 요약: b.summary });
  say('농사 칸의 글자는 12px 이상이고 가로로 넘치지 않는다', b.minFont >= 12 && b.overflow <= 0, { 가장작은글자: b.minFont, 넘침: b.overflow });
  await page.screenshot({ path: `${out}-4-book.png` });
  // 열어 둔 채 시간이 흘러 다 자라면 칸의 글이 바뀐다
  await advance(growMs(s3.crop) + 1000);
  await page.waitForFunction(() => document.getElementById('log-farm').textContent.includes('거둘 수 있는 칸 1칸'), null, { timeout: 30000 }).catch(() => {});
  b = await book();
  say('수첩을 연 채 다 자라면 거둘 수 있는 칸으로 바뀐다', b.rows.some((r) => r.text.includes('거둘 수 있는 칸 1칸')), { 줄: b.rows });
  for (const id of ['gather', 'fish', 'insect', 'farm']) { await page.locator(`#log-tab-${id}`).tap(); await frames(2); }
  say('네 칸을 오가도 오류가 없다', errors.length === 0 && (await book()).pressed === '농사', errors.slice(0, 2));
  await page.locator('#fish-close').tap(); await frames(3);

  // 7. 새로 열어도 남는다
  const kept = await g((key) => localStorage.getItem(key), FARM_KEY);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await setup(T0 + growMs(s1.crop) + growMs(s2.crop) + growMs(s3.crop) + 5000);
  await frames(40);
  f = await farm();
  say('새로 열어도 농사 기록이 그대로다', (await g((key) => localStorage.getItem(key), FARM_KEY)) === kept && f.plots[0]?.crop === s3.crop && total(Object.fromEntries(Object.entries(f.crops).map(([k, e]) => [k, e.count]))) === 2, { 칸: f.plots[0], 거둔것: f.crops });
  say('새로 열면 심어 둔 작물이 자란 모습으로 그려지고 주운 씨앗 자리는 비어 있다', f.art.plots[0] === `${s3.crop}:3` && f.left.length === SLOT_SEEDS - 3 && f.art.seeds.length === SLOT_SEEDS - 3, { 그림: f.art.plots[0], 남은주머니: f.left.length });

  // 8. 씨앗이 없으면 빈 칸 앞에서 알린다
  await place(46, -32.2); await frames(12);
  await groundTap(PLOTS[2].x, PLOTS[2].z);
  await page.waitForFunction(() => window.__game.farm.focused, null, { timeout: 90000 });
  await frames(4);
  f = await farm();
  say('씨앗이 없으면 심을 씨앗이 없다고 알린다', f.farmBar.text.join() === '심을 씨앗이 없어요' && (await toasts()).includes('심을 씨앗이 없습니다'), { 단추: f.farmBar.text, 알림: (await toasts()).slice(-60) });

  // 9. 저장하지 못하면 줍지 못한다. 곁에 서 있어도 되풀이하지 않는다
  await g((key) => { const real = Storage.prototype.setItem; window.__realSet = real; window.__failed = 0; Storage.prototype.setItem = function (k, v) { if (k === key) { window.__failed++; throw new Error('가득 참'); } return real.call(this, k, v); }; }, FARM_KEY);
  const s4 = f.left[0];
  await place(s4.x + 1.8, s4.z + 0.4); await frames(12);
  await groundTap(s4.x, s4.z);
  await page.waitForFunction(() => window.__failed > 0, null, { timeout: 90000 });
  await stopped(); await frames(40);
  f = await farm();
  const tries = await g(() => window.__failed);
  say('저장하지 못하면 줍지 못했다고 알리고 씨앗 주머니가 그대로 있다', total(f.seeds) === 0 && f.left.some((x) => x.id === s4.id) && f.art.seeds.length === SLOT_SEEDS - 3 && (await toasts()).includes('농사 기록을 저장하지 못했습니다'), { 씨앗: f.seeds, 알림: (await toasts()).slice(-60) });
  say('곁에 서 있는 동안 되풀이해 줍지 않는다', tries === 1, { 저장시도: tries });
  await g(() => { Storage.prototype.setItem = window.__realSet; });
  await place(s4.x + 3, s4.z); await frames(20);
  await groundTap(s4.x, s4.z);
  await page.waitForFunction((id) => window.__game.farm.store.state.picked.includes(id), s4.id, { timeout: 90000 }).catch(() => {});
  f = await farm();
  say('떠났다 다시 오면 줍는다', f.picked.includes(s4.id) && total(f.seeds) === 1, { 씨앗: f.seeds });

  // 10. 친구 집 구경 중
  const mine = await g((key) => localStorage.getItem(key), FARM_KEY);
  const link = await g(async () => {
    const { makeShareLink, PUBLIC_SHARE_URL } = await import('./src/share.js');
    const copy = structuredClone(window.__game.store.state); copy.house.roof = 'terracotta';
    return makeShareLink(copy, PUBLIC_SHARE_URL);
  });
  await Promise.all([page.waitForEvent('load'), g((hash) => { location.hash = hash; }, new URL(link).hash)]);
  await page.waitForFunction(() => window.__ready === true && document.getElementById('my-home').hidden === false, null, { timeout: 60000 });
  await frames(6);
  await place(46, -32.2); await frames(20);
  f = await farm();
  say('친구 집 구경 중에는 씨앗이 놓이지 않고 밭이 비어 보인다', f.art.seeds.length === 0 && f.art.plots.every((k) => k === '') && !f.farmBar, { 그림: f.art });
  await groundTap(PLOTS[1].x, PLOTS[1].z); await frames(30);
  const guestPos = await g(() => ({ ...window.__game.character.pos, focused: window.__game.farm.focused }));
  say('구경 중 밭 칸을 눌러도 고르거나 심지 않는다', !guestPos.focused && (await g((key) => localStorage.getItem(key), FARM_KEY)) === mine, guestPos);
  await page.locator('#fish-log').tap(); await frames(3);
  await page.locator('#log-tab-farm').tap(); await frames(3);
  b = await book();
  say('구경 중에도 수첩의 농사 칸은 내 기록을 보여 준다', b.pressed === '농사' && b.rows.length === expectRows.length + (expectRows.includes(s4.crop) ? 0 : 1), { 줄: b.rows });
  await page.locator('#fish-close').tap();
  say('구경 중 수첩을 보아도 농사 기록이 바뀌지 않는다', (await g((key) => localStorage.getItem(key), FARM_KEY)) === mine);
  await g(() => window.history.replaceState(null, '', window.location.pathname + window.location.search));
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
