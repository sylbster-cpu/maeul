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
// 10. 광장 작업대에서 거둔 것으로 만든다. 가진 작물이 줄고 거둔 수는 그대로다. 모자라면 단추가 잠기고 까닭이 적힌다. 수첩에 만든 것이 적힌다
// 11. 친구 집을 구경하는 동안에는 씨앗이 놓이지 않고 밭 칸을 눌러도 아무 일이 없다. 수첩의 농사 칸은 내 기록을 보여 준다
import { CROPS, PLOTS, SLOT_SEEDS, SEED_YIELD, FARM_KEY, FARM_VERSION, growMs } from '../src/farming.js';
import { leftText } from '../src/farming-ui.js';
import { FACILITIES } from '../src/village-life-rules.js';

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
  const toasts = () => g(() => [...window.__toasts, document.getElementById('bench-note')?.textContent || ''].join(' / ')); // 작업대가 열려 있으면 창 안에 적힌다
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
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
  say('처음 주우면 밭에 심어 보라고 알린다', (await toasts()).includes(`${CROPS[s1.crop].label} 씨앗을 주웠습니다. 안내의 「초원의 밭」에 심어 보세요`), await toasts());
  say('농사 기록은 집과 다른 열쇠에 저장되고 집 저장은 바뀌지 않는다', !!stored.farm && JSON.parse(stored.farm).format === 'farm-log' && stored.house === houseBefore);

  // 3. 밭 칸을 누르면 그 앞으로 걸어가고 심기 단추가 뜬다
  await place(46, -32.2); await frames(12);
  await groundTap(PLOTS[1].x, PLOTS[1].z);
  await page.waitForFunction(() => window.__game.farm.focused, null, { timeout: 90000 });
  await frames(4);
  f = await farm();
  const pos = await g(() => ({ ...window.__game.character.pos }));
  say('밭 칸을 누르면 그 칸 앞에 서고 칸이 골라진다', f.selected === 1 && f.art.chosen === 1 && Math.hypot(pos.x - PLOTS[1].stand.x, pos.z - PLOTS[1].stand.z) < 0.9, { 고른칸: f.selected, 자리: pos });
  say('가진 씨앗의 심기 단추가 뜬다', f.farmBar && !f.farmBar.hidden && f.farmBar.text.length === 1 && f.farmBar.text[0] === `${CROPS[s1.crop].label} 심기씨앗 1개 · ${leftText(growMs(s1.crop))}`, f.farmBar);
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
  say('심은 뒤에는 남은 시간이 단추에 보인다', f.farmBar?.text.length === 1 && f.farmBar.text[0].includes('남음') && (await toasts()).includes('뒤에 거둘 수 있습니다'), f.farmBar);
  const grow = growMs(s1.crop);
  await advance(Math.ceil(grow * 0.5)); await page.waitForFunction((key) => window.__game.farmArt.state.plots[1] === key, `${s1.crop}:1`, { timeout: 30000 }).catch(() => {});
  f = await farm();
  say('시간의 절반이 지나면 싹이 나고 아직 거둘 수 없다', f.art.plots[1] === `${s1.crop}:1` && !f.farmBar.text.some((t) => t.includes('거두기')), { 그림: f.art.plots[1], 단추: f.farmBar.text });
  const bar = await g(() => {
    const b = document.querySelector('.farm-actions [data-act=wait]');
    return b && [b.style.getPropertyValue('--grown'), getComputedStyle(b, '::after').backgroundImage];
  });
  say('절반 자란 작물은 남은 시간 아래 막대도 절반이다', bar?.[0] === '50%' && bar[1].includes('linear-gradient'), bar);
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
  say('수첩의 칸은 채집·낚시·곤충·농사·이웃·발자취이고 단추는 누를 크기다', tabs.map((t) => t.text).join(',') === '채집,낚시,곤충,농사,이웃,발자취' && tabs.every((t) => t.h >= 44), tabs);
  await page.locator('#log-tab-farm').tap(); await frames(3);
  const book = () => g(() => {
    const panel = document.querySelector('#fish-layer .share-panel'), body = document.getElementById('log-farm');
    const fonts = [...body.querySelectorAll('strong, span, small, p')].map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { hidden: body.hidden, pressed: [...document.querySelectorAll('.log-tabs button[aria-pressed=true]')].map((b) => b.textContent).join(','),
      rows: [...body.querySelectorAll('#farm-list li')].map((li) => ({ kind: li.dataset.kind, text: li.textContent })), summary: body.querySelector('#farm-summary')?.textContent || '',
      minFont: Math.min(...fonts), overflow: panel.scrollWidth - panel.clientWidth };
  });
  let b = await book();
  const expectRows = [...new Set([s1.crop, s2.crop, s3.crop])];
  say('농사 칸에 길러 본 작물만 줄로 보인다', !b.hidden && b.pressed === '농사' && b.rows.length === expectRows.length && expectRows.every((id) => b.rows.some((r) => r.kind === id)), { 줄: b.rows });
  // 실제 기록은 그대로 두고 수첩만 별도 요소에 그려 씨앗 받기 조건을 확인한다.
  const hints = await g(async () => {
    const { drawFarmTab } = await import('./src/farming-ui.js');
    const { createFarmState } = await import('./src/farming.js');
    const body = document.createElement('div'), now = Date.now();
    const state = createFarmState();
    state.crops.turnip = { count: 1, first: '2026-12-16' };
    const read = (extra) => {
      drawFarmTab(body, { ...state, ...extra }, now);
      return body.querySelector('#farm-seed-hint')?.textContent || '';
    };
    return { empty: read({}), full: read({ plots: state.plots.map(() => ({ crop: 'turnip', at: now })) }),
      spare: read({ seeds: { turnip: 1 } }), spent: read({ seeded: { turnip: 1 } }) };
  });
  say('씨앗이 떨어지고 작물이 남으면 빈 칸 여부에 맞게 씨앗 받기를 안내한다',
    hints.empty.includes('빈 밭 칸에서') && hints.empty.includes('순무 1개') && hints.empty.includes(`씨앗 ${SEED_YIELD}개`)
    && hints.full.includes('한 칸을 비운 뒤') && !hints.spare && !hints.spent, hints);
  // 만들 것(2026-12-22, 13단계): 실제 기록은 그대로 두고 수첩만 따로 그려 조건마다 본다
  const plans = await g(async () => {
    const { drawFarmTab } = await import('./src/farming-ui.js');
    const { createFarmState } = await import('./src/farming.js');
    const body = document.createElement('div'), now = Date.now();
    const read = (extra, caught = null, note = null) => {
      drawFarmTab(body, { ...createFarmState(), ...extra }, now, note, caught);
      return { rows: [...body.querySelectorAll('#farm-recipes li')].map((li) => `${li.dataset.recipe}:${li.dataset.ready}:${li.textContent}`), choice: body.querySelector('#farm-recipes-choice')?.textContent || '', title: !!body.querySelector('#farm-recipes-title') };
    };
    const turnip = (count) => ({ crops: { turnip: { count, first: '2026-12-16' } } });
    return { none: read({}), seedsOnly: read({ seeds: { turnip: 2 } }), fishOnly: read({}, { mackerel: 2 }), four: read(turnip(4), { mackerel: 1 }), five: read(turnip(5), { mackerel: 1 }),
      three: read(turnip(4), { mackerel: 1, crucian: 1 }),
      spent: read({ ...turnip(5), made: { turnip_basket: 1 }, seeded: { turnip: 1 } }, { mackerel: 1 }), unread: read(turnip(4), { mackerel: 1 }, '읽지 못했습니다') };
  });
  say('거둔 적도 낚은 적도 없으면 만들 것을 적지 않는다', plans.none.rows.length === 0 && !plans.none.title && plans.seedsOnly.rows.length === 0, plans.none);
  say('고등어만 낚아도 조림이 적히고 순무가 모자란다고 알린다', plans.fishOnly.rows.length === 1 && plans.fishOnly.rows[0].startsWith('mackerel_stew:false') && plans.fishOnly.rows[0].includes('순무 2개 더 필요합니다'), plans.fishOnly);
  say('순무 4개와 고등어 1마리면 둘 다 만들 수 있다고 적고 하나만 된다고 알린다', plans.four.rows.length === 3 && plans.four.rows.slice(0, 2).every((row) => row.includes(':true:')) && plans.four.rows[2].startsWith('crucian_stew:false')
    && plans.four.choice.includes('순무 4개로는 순무 바구니, 고등어 조림 가운데 하나만 만들 수 있습니다'), plans.four);
  say('순무 5개면 둘 다 만들 수 있어 고르라는 안내가 없다', plans.five.rows.slice(0, 2).every((row) => row.includes(':true:')) && !plans.five.choice, plans.five);
  say('바구니·조림·붕어찜이 순무 4개를 두고 겨루면 일부만 된다고 알린다', plans.three.rows.every((row) => row.includes(':true:')) && plans.three.choice.includes('순무 4개로는 순무 바구니, 고등어 조림, 붕어찜 가운데 일부만 만들 수 있습니다'), plans.three);
  say('만드는 데 쓴 순무와 씨앗으로 돌린 순무는 세지 않는다', plans.spent.rows[0].includes('turnip_basket:false') && plans.spent.rows[0].includes('순무 2개 더 필요합니다') && plans.spent.rows[0].includes('가진 것 1개')
    && plans.spent.rows[1].includes('mackerel_stew:false') && plans.spent.rows[1].includes('순무 1개 더 필요합니다'), plans.spent);
  say('기록을 읽지 못했을 때는 고르라는 안내를 숨긴다', !plans.unread.choice && plans.unread.rows.length === 3, plans.unread);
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
  // 씨앗은 없고 거둔 것이 둘 있다(s1, s2). 거둔 것 하나를 씨앗으로 돌릴 수 있다(2026-12-20 씨앗 받기)
  const backCrops = [...new Set([s1.crop, s2.crop])];
  // 0번 칸에 다 자란 작물(s3)이 있어 그리로 가는 단추도 함께 뜬다(#111)
  const goLabel = `${CROPS[s3.crop].label} 거두러 가기`;
  const backLabels = backCrops.map((id) => `${CROPS[id].label} 씨앗 받기${CROPS[id].label} 1${CROPS[id].unit} → 씨앗 ${SEED_YIELD}개`);
  say('씨앗이 없고 거둔 것이 있으면 씨앗 받기 단추와 익은 칸으로 가는 단추가 뜬다', f.farmBar.text.length === backCrops.length + 1 && backLabels.every((t) => f.farmBar.text.includes(t)) && f.farmBar.text.at(-1) === goLabel && (await toasts()).includes(`거둔 것 하나로 씨앗 ${SEED_YIELD}개를 받을 수 있습니다`), { 단추: f.farmBar.text, 알림: (await toasts()).slice(-60) });
  const backSize = await g(() => [...document.querySelectorAll('.farm-actions:not([hidden]) button')].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, left: r.left, right: r.right, vw: window.innerWidth, font: parseFloat(getComputedStyle(b.querySelector('small') || b).fontSize) }; }));
  say('씨앗 받기 단추는 누를 크기이고 화면 안에 있다', backSize.length > 0 && backSize.every((b) => b.h >= 44 && b.left >= 0 && b.right <= b.vw && b.font >= 11), backSize);
  await page.screenshot({ path: `${out}-8-seed-back.png` });
  const leftBefore = f.crops[s1.crop].count;
  // 씨앗을 받은 직후에는 잠깐(350ms) 단추를 잠가, 두 번 닿은 손가락이 바로 심거나 다른 작물까지 씨앗으로 돌리지 않게 한다.
  // 시계를 붙잡아 잠긴 동안을 보고, 놓아서 풀리는 것을 본다
  await g(() => { const real = performance.now.bind(performance), t = real(); window.__realNow = real; performance.now = () => t; });
  await page.locator(`.farm-actions button[data-seed=${s1.crop}]`).tap();
  await page.waitForFunction((crop) => (window.__game.farm.store.state.seeds[crop] || 0) === 2, s1.crop, { timeout: 30000 });
  await frames(6);
  const lockedBar = await g(() => [...document.querySelectorAll('.farm-actions:not([hidden]) button')].map((b) => [b.textContent, b.disabled]));
  await g(() => { performance.now = window.__realNow; });
  await page.waitForFunction(() => [...document.querySelectorAll('.farm-actions:not([hidden]) button')].every((b) => !b.disabled), null, { timeout: 30000 }).catch(() => {});
  const openBar = await g(() => [...document.querySelectorAll('.farm-actions:not([hidden]) button')].map((b) => [b.textContent, b.disabled]));
  say('씨앗을 받은 직후에는 단추가 잠겼다가 풀린다', lockedBar.length >= 2 && lockedBar.every(([, off]) => off) && openBar.length === lockedBar.length && openBar.every(([, off]) => !off), { 잠김: lockedBar, 풀림: openBar });
  await frames(6);
  f = await farm();
  const savedFarm = JSON.parse(await g((key) => localStorage.getItem(key), FARM_KEY));
  say('씨앗 받기를 누르면 씨앗 둘이 생기고 거둔 수는 그대로이며 기록에 적힌다', f.seeds[s1.crop] === SEED_YIELD && f.crops[s1.crop].count === leftBefore && savedFarm.version === FARM_VERSION && savedFarm.seeded[s1.crop] === 1 && savedFarm.seeds[s1.crop] === SEED_YIELD
    && (await toasts()).includes(`${CROPS[s1.crop].label} 1${CROPS[s1.crop].unit}에서 씨앗 ${SEED_YIELD}개를 받았습니다`), { 씨앗: f.seeds, 거둔것: f.crops, 저장: savedFarm.seeded, 알림: (await toasts()).slice(-70) });
  say('받은 씨앗의 심기 단추가 바로 뜬다', f.farmBar.text.some((t) => t.startsWith(`${CROPS[s1.crop].label} 심기씨앗 ${SEED_YIELD}개`)), f.farmBar.text);
  // 심기와 씨앗 받기가 함께 뜨는 기록으로 바꿔 배치를 본다(2026-12-20: 한 줄에 섞여 심기 단추 폭이 18px 로 줄던 것을 고침)
  const mixCrops = Object.keys(CROPS);
  await g(([key, plantable, backs]) => {
    const data = JSON.parse(localStorage.getItem(key));
    window.__farmBefore = JSON.stringify(data);
    data.seeds = { [plantable]: 1 }; data.seeded = {};
    for (const crop of backs) data.crops[crop] = { count: (data.crops[crop]?.count || 0) + 3, first: data.crops[crop]?.first || '2026-12-16' };
    localStorage.setItem(key, JSON.stringify(data)); window.dispatchEvent(new StorageEvent('storage', { key }));
  }, [FARM_KEY, mixCrops[1], [mixCrops[0], mixCrops[2]]]);
  await page.waitForFunction(() => document.querySelectorAll('.farm-actions [data-act=seed]').length === 2 && document.querySelectorAll('.farm-actions [data-crop]').length === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  const mixed = await g(() => {
    const dock = document.querySelector('.bottom .dock').getBoundingClientRect();
    return [...document.querySelectorAll('.farm-actions:not([hidden]) button')].map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent, w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), top: Math.round(r.top), vw: window.innerWidth, dockTop: Math.round(dock.top) }; });
  });
  say('심기, 씨앗 받기, 거두러 가기가 함께 떠도 단추마다 누를 폭이 있고 화면 안에 있다', mixed.length === 4 && mixed.at(-1).text === goLabel && mixed.every((b) => b.w >= 44 && b.h >= 44 && b.h <= 96 && b.left >= 0 && b.right <= b.vw && b.top >= 0 && b.bottom <= b.dockTop + 1), mixed);
  await page.screenshot({ path: `${out}-8-seed-mixed.png` });
  await g((key) => { localStorage.setItem(key, window.__farmBefore); window.dispatchEvent(new StorageEvent('storage', { key })); }, FARM_KEY);
  await page.waitForFunction(() => document.querySelectorAll('.farm-actions [data-crop]').length >= 1 && window.__game.farm.store.state.seeds && !document.querySelector('.farm-actions .farm-break ~ [data-act=seed] ~ [data-act=seed]'), null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  await farmButton(`${CROPS[s1.crop].label} 심기`).tap();
  await page.waitForFunction(() => !!window.__game.farm.store.state.plots[2], null, { timeout: 30000 });
  await frames(6);
  f = await farm();
  say('받은 씨앗을 심으면 씨앗 하나가 남는다', f.plots[2]?.crop === s1.crop && f.seeds[s1.crop] === SEED_YIELD - 1, { 칸: f.plots[2], 씨앗: f.seeds });
  // 씨앗도 가진 것도 없는 기록으로 바꾼다(다른 탭에서 저장한 것처럼 적고 알린다): 남은 씨앗을 비우고 거둔 것을 모두 씨앗으로 돌린 것으로 적는다
  await g((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.seeds = {}; data.seeded = Object.fromEntries(Object.entries(data.crops).map(([crop, e]) => [crop, e.count]));
    localStorage.setItem(key, JSON.stringify(data)); window.dispatchEvent(new StorageEvent('storage', { key }));
  }, FARM_KEY);
  await frames(6);
  await place(46, -32.2); await frames(12);
  const empty = await g(() => window.__game.farm.store.state.plots.findIndex((p) => !p));
  await g(() => { window.__toasts = []; });
  await groundTap(PLOTS[empty].x, PLOTS[empty].z);
  await page.waitForFunction(() => window.__game.farm.focused, null, { timeout: 90000 });
  await frames(4);
  f = await farm();
  say('씨앗도 거둔 것도 없으면 씨앗 안내와 익은 작물 이동 단추가 함께 뜬다', f.farmBar.text.join() === `심을 씨앗이 없어요,${goLabel}` && (await toasts()).includes('초원에서 주워 오세요'), { 단추: f.farmBar.text, 알림: (await toasts()).slice(-60), 씨앗: f.seeds, 거둔것: f.crops });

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

  // 10. 광장 작업대에서 거둔 것으로 만든다. 거둔 수를 기록에 적어 두고 새로 연다(순무 3, 딸기 1, 해바라기 1). 끝나면 기록을 되돌린다
  const farmBefore = await g((key) => localStorage.getItem(key), FARM_KEY);
  await g((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.crops = { turnip: { count: 3, first: '2026-12-16' }, strawberry: { count: 1, first: '2026-12-16' }, sunflower: { count: 1, first: '2026-12-16' } };
    data.made = {}; data.seeded = {};
    localStorage.setItem(key, JSON.stringify(data));
  }, FARM_KEY);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await setup(T0 + 6 * 3600000);
  // 집은 내용만 견준다(작업대 창을 열 때 집을 저장하며 서 있는 자리가 함께 적힌다)
  const homeBefore = await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'house-lab-web:fishing', 'maeul:insects'].map((k) => localStorage.getItem(k))]));
  await place(FACILITIES.work.stand.x, FACILITIES.work.stand.z); await frames(20);
  await page.locator('.life-actions:not(.farm-actions) button', { hasText: '만들기' }).tap(); await frames(4);
  const bench = () => g(() => {
    const d = document.getElementById('village-life-panel');
    const fonts = [...d.querySelectorAll('h2, p, button, small')].map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { open: d.open, minFont: Math.min(...fonts), overflow: d.scrollWidth - d.clientWidth,
      makes: [...d.querySelectorAll('button[data-make]')].map((b) => ({ id: b.dataset.make, text: b.getAttribute('aria-label'), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', h: b.getBoundingClientRect().height })) };
  });
  let w = await bench();
  const byId = (id) => w.makes.find((m) => m.id === id) || {};
  say('작업대에 거둔 것과 낚은 것으로 만드는 단추 일곱과 농원의 다섯, 조개섬의 다섯, 그늘숲의 셋이 있고 누를 크기다', w.open && w.makes.length === 20 && w.makes.every((m) => m.h >= 44) && byId('turnip_basket').text.includes('순무 바구니 · 순무 3개') && !byId('turnip_basket').disabled && !byId('sunflower_vase').disabled, w.makes);
  say('낚은 고등어가 없으면 조림 단추가 잠기고 까닭이 적힌다(test/farm-fish.mjs 가 만드는 데까지 본다)', byId('mackerel_stew').disabled === true && byId('mackerel_stew').text.includes('고등어 1마리가 필요합니다 (가진 것 0마리)'), byId('mackerel_stew'));
  say('작물이 모자라면 단추가 잠기고 까닭이 적힌다', byId('berry_basket').disabled === true && byId('berry_basket').text.includes('딸기 2개가 필요합니다 (가진 것 1개)'), byId('berry_basket'));
  say('작업대 창의 글자는 12px 이상이고 가로로 넘치지 않는다', w.minFont >= 12 && w.overflow <= 0, { 가장작은글자: w.minFont, 넘침: w.overflow });
  await page.screenshot({ path: `${out}-5-bench.png` });
  await page.locator('button[data-make=turnip_basket]').tap();
  await page.waitForFunction(() => window.__game.farm.store.state.made.turnip_basket === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await bench();
  const afterMake = await g((key) => { const s = window.__game.farm.store.state, saved = JSON.parse(localStorage.getItem(key)); return { made: s.made, turnip: s.crops.turnip, savedMade: saved.made, version: saved.version }; }, FARM_KEY);
  say('순무 바구니를 만들면 만든 수가 저장되고 거둔 수는 그대로다', afterMake.made.turnip_basket === 1 && afterMake.turnip.count === 3 && afterMake.savedMade.turnip_basket === 1 && afterMake.version === FARM_VERSION && (await toasts()).includes('순무 바구니를 만들었습니다'), { ...afterMake, 알림: (await toasts()).slice(-60) });
  say('만든 뒤에는 작물이 모자라 단추가 잠기고 만든 수가 적힌다', byId('turnip_basket').disabled === true && byId('turnip_basket').text.includes('가진 것 0개') && w.open, byId('turnip_basket'));
  await page.locator('button[data-make=sunflower_vase]').tap();
  await page.waitForFunction(() => window.__game.farm.store.state.made.sunflower_vase === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  say('해바라기 화병도 만들어지고 알림의 조사가 맞다', (await g(() => window.__game.farm.store.state.made.sunflower_vase)) === 1 && (await toasts()).includes('해바라기 화병을 만들었습니다'), (await toasts()).slice(-60));
  const homeAfter = await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'house-lab-web:fishing', 'maeul:insects'].map((k) => localStorage.getItem(k))]));
  say('만들어도 집과 채집·낚시·곤충 기록은 바뀌지 않는다', homeAfter === homeBefore);
  await page.locator('#village-life-panel .life-close').tap(); await frames(3);
  await page.locator('#fish-log').tap(); await frames(3);
  await page.locator('#log-tab-farm').tap(); await frames(3);
  const madeRows = await g(() => ({ made: [...document.querySelectorAll('#log-farm li[data-made]')].map((li) => li.textContent), turnip: document.querySelector('#log-farm li[data-kind=turnip]')?.textContent || '' }));
  say('수첩에 만든 것과 쓴 작물이 적힌다', madeRows.made.length === 2 && madeRows.made[0].includes('순무 바구니') && madeRows.made[0].includes('만든 것 1개') && madeRows.turnip.includes('가진 것 0개') && madeRows.turnip.includes('거둔 것 3개') && madeRows.turnip.includes('만드는 데 쓴 것 3개'), madeRows);
  b = await book();
  say('만든 것이 적힌 농사 칸도 글자가 12px 이상이고 넘치지 않는다', b.minFont >= 12 && b.overflow <= 0, { 가장작은글자: b.minFont, 넘침: b.overflow });
  await page.screenshot({ path: `${out}-6-book-made.png` });
  // 나눔 바구니(2026-12-16): 만든 것 줄에 쉼터에 놓으면 친구가 씨앗을 나눠 받는다고 적는다. 쉼터에서 나눠 받은 씨앗과 그 수가 수첩에 보인다
  say('만든 것 줄에 쉼터에 놓으면 친구가 씨앗을 나눠 받는다고 적고, 아직 받은 것이 없으면 받은 수는 적지 않는다',
    madeRows.made.every((text) => text.includes('공동 쉼터에 놓으면 친구가 하루 한 번 씨앗을 나눠 받습니다')) && !(await g(() => document.getElementById('farm-shared'))), madeRows.made);
  await page.locator('#fish-close').tap(); await frames(3);
  // 쉼터 화면이 쓰는 것과 같은 길(shelter-craft.js)로 이 브라우저의 농사 기록에 나눠 받는다. 시각은 게임 시계와 맞춘다
  const seedsBefore = await g((key) => JSON.parse(localStorage.getItem(key)).seeds, FARM_KEY);
  const took = await g(async () => {
    const { createCrafting } = await import('./src/shelter-craft.js');
    const crafting = createCrafting({ storage: localStorage, now: () => new Date(window.__farmNow) });
    const piece = (slot, kind) => ({ room: 'Room0000000000000001', mark: 'wind', slot, kind });
    return [await crafting.takeShare(piece('2', 'berry_basket')), await crafting.takeShare(piece('3', 'sunflower_vase')), await crafting.takeShare(piece('2', 'berry_basket'))];
  });
  const seedsAfter = await g((key) => JSON.parse(localStorage.getItem(key)).seeds, FARM_KEY);
  say('쉼터에서 나눠 받으면 이 브라우저의 농사 기록에 씨앗이 는다(같은 바구니는 한 번만)', took[0].ok && took[1].ok && !took[2].ok &&
    (seedsAfter.strawberry || 0) === (seedsBefore.strawberry || 0) + 1 && (seedsAfter.sunflower || 0) === (seedsBefore.sunflower || 0) + 1, { 받음: took, 전: seedsBefore, 뒤: seedsAfter });
  await page.locator('#fish-log').tap(); await frames(3);
  await page.locator('#log-tab-farm').tap(); await frames(3);
  b = await book();
  const sharedLine = await g(() => document.getElementById('farm-shared')?.textContent || '');
  say('수첩의 농사 칸에 오늘 나눠 받은 수와 받은 씨앗이 보이고 넘치지 않는다', sharedLine === '오늘 쉼터에서 씨앗을 2번 나눠 받았습니다.' &&
    b.rows.some((r) => r.kind === 'strawberry' && r.text.includes(`씨앗 ${seedsAfter.strawberry}개`)) && b.minFont >= 12 && b.overflow <= 0, { 줄: sharedLine, 칸: b.rows });
  await page.screenshot({ path: `${out}-7-book-shared.png` });
  await page.locator('#fish-close').tap(); await frames(3);
  await g(([key, text]) => localStorage.setItem(key, text), [FARM_KEY, farmBefore]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await setup(T0 + 6 * 3600000);
  await frames(20);
  f = await farm();

  // 11. 친구 집 구경 중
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
