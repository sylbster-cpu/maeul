// 낚시와 농사 잇기(2026-12-17 사용자 결정)의 확인: 광장 작업대에서 낚은 고등어와 거둔 순무로 고등어 조림을 만들어 집에 놓는다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/farm-fish.mjs
// 1. 작업대에 조림 단추가 있고, 고등어를 낚은 적이 없으면 잠기고 어디서 낚는지 적힌다
// 2. 고등어를 낚은 기록이 생기면 단추가 열린다. 만들면 농사 기록(4판)에만 적히고 낚시 기록·집은 바뀌지 않는다
// 3. 만든 뒤에는 가진 고등어가 줄어 다시 잠긴다. 남은 순무로 바구니는 만들 수 있다
// 4. 수첩의 농사 칸에 만든 조림과 쓴 순무가 적힌다. 낚시 칸의 고등어 낚은 수는 그대로다
// 5. 꾸미기 소품 탭에 조림이 그림과 함께 보이고 마당에 놓인다. 새로 열어도 남는다
// 6. 고등어를 낚아 조림에 드는 수를 막 채웠을 때만 만들 수 있다고 알린다(2026-12-19 사용자 결정 "조림 보완")
// 9. 붕어찜(2026-12-22 사용자 결정, 농사 기록 6판): 5판 기록이 지금 판으로 읽히고, 연못의 붕어와 순무로 만들어 집에 놓는다. 공동 쉼터에도 놓는다고 알린다(같은 날 운영 규칙 게시 뒤)
// 8. 수첩 농사 칸에 지금 만들 수 있는 것과 모자란 재료가 적히고, 같은 순무를 두고 겨루면 수첩과 작업대가 하나만 된다고 알린다(2026-12-22, 13단계)
import { uiClick } from './helpers/menu.mjs';
import { finishCook } from './helpers/cook.mjs';
import { FARM_KEY, FARM_VERSION, PLOTS } from '../src/farming.js';
import { FISHING_KEY } from '../src/fishing.js';
import { FACILITIES } from '../src/village-life-rules.js';

export default async function farmFishTour(page, { out, logs }) {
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
    await frames(3);
  };
  const watchToasts = () => g(() => {
    window.__toasts = [];
    const toast = document.getElementById('toast');
    new MutationObserver(() => { if (!toast.hidden && toast.textContent) window.__toasts.push(toast.textContent); }).observe(toast, { childList: true, characterData: true, subtree: true, attributes: true });
  });
  const toasts = () => g(() => [...window.__toasts, document.getElementById('bench-note')?.textContent || ''].join(' / ')); // 작업대가 열려 있으면 창 안에 적힌다
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  const fishText = (log) => JSON.stringify({ format: 'fishing-log', version: 2, log });
  const goby = { best: 12.5, first: '2026-12-16', count: 3 };
  const stored = (key) => g((k) => localStorage.getItem(k), key);
  const farmSaved = async () => JSON.parse(await stored(FARM_KEY));

  // 순무 5개를 거둔 3판 농사 기록과, 망둥어만 낚은 낚시 기록으로 시작한다
  await g(([farmKey, farm, fishKey, fish]) => { localStorage.setItem(farmKey, farm); localStorage.setItem(fishKey, fish); }, [FARM_KEY,
    JSON.stringify({ format: 'farm-log', version: 3, seeds: {}, plots: [null, null, null, null, null, null], crops: { turnip: { count: 5, first: '2026-12-16' } }, day: null, picked: [], made: {}, shareDay: null, shares: [] }),
    FISHING_KEY, fishText({ goby })]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  await watchToasts();
  const home = await g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));

  // 1. 작업대
  const openBench = async () => {
    await place(FACILITIES.work.stand.x, FACILITIES.work.stand.z); await frames(20);
    await page.locator('.life-actions:not(.farm-actions) button', { hasText: '만들기' }).tap(); await frames(4);
  };
  const closeBench = async () => { await page.locator('#village-life-panel .life-close').tap(); await frames(3); };
  const bench = () => g(() => {
    const d = document.getElementById('village-life-panel');
    const fonts = [...d.querySelectorAll('h2, p, button, small')].map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { open: d.open, minFont: Math.min(...fonts), overflow: d.scrollWidth - d.clientWidth, text: d.textContent, choice: d.querySelector('#farm-make-choice')?.textContent || '',
      makes: [...d.querySelectorAll('button[data-make]')].map((b) => ({ id: b.dataset.make, text: b.getAttribute('aria-label'), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', h: b.getBoundingClientRect().height })) };
  });
  await openBench();
  let w = await bench();
  const byId = (id) => w.makes.find((m) => m.id === id) || {};
  say('작업대에 고등어 조림 단추가 넷째로 있고 드는 것이 적힌다', w.open && w.makes.length === 20 && w.makes[3].id === 'mackerel_stew' && w.makes[4].id === 'crucian_stew' && byId('mackerel_stew').text.includes('고등어 조림 · 순무 2개, 고등어 1마리') && w.makes.every((m) => m.h >= 44), w.makes);
  say('고등어를 낚은 적이 없으면 잠기고 어디서 낚는지 적힌다', byId('mackerel_stew').disabled === true && byId('mackerel_stew').text.includes('고등어 1마리가 필요합니다 (가진 것 0마리) · 바다에서 낚습니다'), byId('mackerel_stew'));
  // 농원에서 거둔 것으로 만드는 다섯(care.js)과 조개섬에서 찾은 것으로 만드는 다섯(isle.js), 그늘숲에서 얻은 것으로 만드는 셋(wood.js)은 공동 쉼터의 가구 종류가 아니어서 집에만 놓는다
  const homeOnly = ['apple_basket', 'honey_pot', 'apple_pie', 'wool_cushion', 'wool_rug', 'shell_chime', 'moss_jar', 'fossil_slab', 'crystal_lamp', 'pearl_box', 'shade_lantern', 'moon_mobile', 'horn_stand'];
  say('작업대 안내가 밭과 물고기로 만든 것은 집과 공동 쉼터에, 농원과 조개섬과 그늘숲의 것은 집에만 놓는다고 알린다', w.makes.filter((m) => m.text.includes('집에 놓습니다')).map((m) => m.id).join() === homeOnly.join() && w.makes.every((m) => homeOnly.includes(m.id) || m.text.includes('집과 쉼터에 놓습니다')), w.makes.map((m) => m.text));
  say('붕어를 낚은 적이 없으면 붕어찜이 잠기고 연못에서 낚는다고 적힌다', byId('crucian_stew').disabled === true && byId('crucian_stew').text.includes('붕어찜 · 순무 2개, 붕어 1마리') && byId('crucian_stew').text.includes('붕어 1마리가 필요합니다 (가진 것 0마리) · 연못에서 낚습니다'), byId('crucian_stew'));
  say('작업대 창의 글자는 12px 이상이고 가로로 넘치지 않는다', w.minFont >= 12 && w.overflow <= 0, { 가장작은글자: w.minFont, 넘침: w.overflow });
  await page.screenshot({ path: `${out}-1-locked.png` });
  await closeBench();

  // 6-가. 낚았을 때의 안내. 낚시 규칙의 명령으로 낚은 것을 적는다(낚는 연출 없이 기록만). 조림에 들지 않는 물고기는 알리지 않는다
  const catchFish = async (fish, size) => { await g(([f, s]) => window.__game.fishing.store.dispatch({ type: 'recordCatch', fish: f, size: s, day: '2026-12-17' }), [fish, size]); await frames(6); };
  await catchFish('goby', 12);
  say('조림에 들지 않는 물고기를 낚으면 알리지 않는다', !(await toasts()).includes('조림'), await toasts());
  await catchFish('mackerel', 31.5);
  say('고등어를 처음 낚으면 작업대에서 조림을 만들 수 있다고 알린다', (await toasts()).includes('광장 작업대에서 고등어 조림을 만들 수 있어요.'), await toasts());

  // 2. 고등어를 한 마리 낚은 기록이 생긴다(다른 탭에서 낚은 것처럼 저장하고 알린다)
  const withMackerel = fishText({ goby, mackerel: { best: 31.5, first: '2026-12-17', count: 1 } });
  await g(([key, text]) => { localStorage.setItem(key, text); window.dispatchEvent(new StorageEvent('storage', { key })); }, [FISHING_KEY, withMackerel]);
  await frames(3);
  const before = await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'maeul:insects'].map((k) => localStorage.getItem(k))]));
  await openBench();
  w = await bench();
  say('고등어를 낚으면 조림 단추가 열린다', byId('mackerel_stew').disabled === false && byId('mackerel_stew').text.includes('만든 것 0개'), byId('mackerel_stew'));
  say('순무 5개면 바구니와 조림을 모두 만들 수 있어 고르라는 안내가 없다', !w.choice && byId('turnip_basket').disabled === false, w.choice);
  await page.locator('button[data-make=mackerel_stew]').tap();
  await finishCook(page); // 요리는 손질을 거쳐 만든다(2026-12-23)
  await page.waitForFunction(() => window.__game.farm.store.state.made.mackerel_stew === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await bench();
  const saved = await farmSaved();
  say('조림을 만들면 농사 기록에 만든 수가 적히고 거둔 수는 그대로다', saved.version === FARM_VERSION && saved.made.mackerel_stew === 1 && saved.crops.turnip.count === 5 && !('caught' in saved),
    { 판: saved.version, 만든것: saved.made, 순무: saved.crops.turnip });
  say('알림이 집 꾸미기나 공동 쉼터에서 놓는다고 알린다', (await toasts()).includes('고등어 조림을 만들었습니다. 집 꾸미기나 공동 쉼터에서 놓을 수 있습니다.'), (await toasts()).slice(-80));
  say('만들어도 낚시 기록은 글자 하나 바뀌지 않는다', (await stored(FISHING_KEY)) === withMackerel);
  const after = await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'maeul:insects'].map((k) => localStorage.getItem(k))]));
  say('만들어도 집과 채집·곤충 기록은 바뀌지 않는다', after === before);

  // 3. 가진 고등어가 줄어 다시 잠긴다. 남은 순무 3개로 바구니는 만들 수 있다
  say('만든 뒤에는 가진 고등어가 0마리라 다시 잠긴다', byId('mackerel_stew').disabled === true && byId('mackerel_stew').text.includes('고등어 1마리가 필요합니다 (가진 것 0마리)'), byId('mackerel_stew'));
  say('남은 순무 3개로 순무 바구니는 만들 수 있다', byId('turnip_basket').disabled === false, byId('turnip_basket'));
  await page.screenshot({ path: `${out}-2-made.png` });
  await closeBench();

  // 4. 수첩
  await page.locator('#fish-log').tap(); await frames(3);
  await page.locator('#log-tab-farm').tap(); await frames(3);
  const rows = await g(() => ({ made: [...document.querySelectorAll('#log-farm li[data-made]')].map((li) => li.textContent), turnip: document.querySelector('#log-farm li[data-kind=turnip]')?.textContent || '',
    overflow: document.getElementById('log-farm').scrollWidth - document.getElementById('log-farm').clientWidth }));
  say('수첩 농사 칸에 만든 조림과 쓴 순무가 적힌다', rows.made.length === 1 && rows.made[0].includes('고등어 조림') && rows.made[0].includes('만든 것 1개') && rows.made[0].includes('집 꾸미기와 공동 쉼터에 놓을 수 있습니다')
    && rows.turnip.includes('가진 것 3개') && rows.turnip.includes('만드는 데 쓴 것 2개') && rows.overflow <= 0, rows);
  // 8-가. 만들 것: 남은 순무 3개로 바구니는 지금 만들 수 있고, 조림은 쓴 고등어를 빼고 한 마리가 모자란다. 길러 본 적 없는 딸기·해바라기의 것은 적지 않는다
  const recipes = () => g(() => ({ rows: [...document.querySelectorAll('#farm-recipes li')].map((li) => ({ id: li.dataset.recipe, ready: li.dataset.ready, text: li.textContent })),
    title: document.getElementById('farm-recipes-title')?.textContent || '', choice: document.getElementById('farm-recipes-choice')?.textContent || '',
    minFont: Math.min(...[...document.querySelectorAll('#farm-recipes strong, #farm-recipes span, #farm-recipes small, #farm-recipes-title')].map((e) => parseFloat(getComputedStyle(e).fontSize))),
    overflow: document.getElementById('log-farm').scrollWidth - document.getElementById('log-farm').clientWidth }));
  let r = await recipes();
  const recipe = (id) => r.rows.find((row) => row.id === id) || {};
  say('수첩에 얻어 본 재료가 드는 만들 것만 적힌다(순무가 드는 셋. 딸기·해바라기의 것은 없다)', r.rows.length === 3 && r.rows[0].id === 'turnip_basket' && r.rows[1].id === 'mackerel_stew' && r.rows[2].id === 'crucian_stew' && r.title.includes('광장 작업대'), r);
  say('순무 3개로 바구니는 지금 만들 수 있다고 적힌다', recipe('turnip_basket').ready === 'true' && recipe('turnip_basket').text.includes('지금 만들 수 있습니다') && recipe('turnip_basket').text.includes('순무 3개(가진 것 3개)'), recipe('turnip_basket'));
  say('조림은 이미 쓴 고등어를 빼고 한 마리가 더 필요하다고 적힌다', recipe('mackerel_stew').ready === 'false' && recipe('mackerel_stew').text.includes('고등어 1마리 더 필요합니다')
    && recipe('mackerel_stew').text.includes('순무 2개(가진 것 3개), 고등어 1마리(가진 것 0마리)') && recipe('mackerel_stew').text.includes('고등어: 바다에서 낚습니다'), recipe('mackerel_stew'));
  say('겨루는 재료가 없으면 고르라는 안내가 없고, 글자는 12px 이상이며 넘치지 않는다', !r.choice && r.minFont >= 12 && r.overflow <= 0, { 안내: r.choice, 가장작은글자: r.minFont, 넘침: r.overflow });
  await page.screenshot({ path: `${out}-3-book.png` });
  await page.locator('#log-tab-fish').tap(); await frames(3);
  const fishRow = await g(() => [...document.querySelectorAll('#fish-list li')].map((li) => li.textContent).find((text) => text.includes('고등어')) || '');
  say('수첩 낚시 칸의 고등어 낚은 수는 그대로 1마리다', fishRow.includes('바다 · 1마리'), fishRow);
  await page.locator('#fish-close').tap(); await frames(3);

  // 5. 집에 놓는다
  await place(home.x, home.z); await frames(20);
  await page.click('#mode-build');
  await uiClick(page, '#tab-props');
  const tile = () => g(() => {
    const b = document.getElementById('tool-mackerel_stew');
    if (!b) return null;
    const group = b.closest('.tool-group');
    return { label: b.querySelector('.tool-label').textContent, count: b.querySelector('.tool-count')?.textContent || '', empty: b.classList.contains('empty'), img: !!b.querySelector('img'),
      group: group?.querySelector('.tool-group-name')?.textContent || '', hidden: !!group?.hidden };
  });
  let t = await tile();
  say('소품 탭에 조림이 그림과 함께 보이고 남은 수가 적힌다', t && !t.hidden && t.img && t.label === '고등어 조림' && t.count === '남은 1개' && !t.empty && t.group.includes('작업대에서 만든 것'), t);
  await page.screenshot({ path: `${out}-4-list.png` });
  await uiClick(page, '#tool-mackerel_stew');
  const hint = await g(() => document.getElementById('hint')?.textContent || '');
  say('고르면 안내 줄이 만든 수를 알린다', hint === '만든 고등어 조림 1개를 놓을 수 있습니다.', hint);
  const cells = await g(() => {
    const { store, view, character } = window.__game;
    const list = [], c = character.pos;
    // 화면 안이고 단추나 목록에 가리지 않은 칸만 고른다(가로 화면에서는 목록이 놓이는 자리가 다르다)
    const free = (p) => p.x > 30 && p.x < innerWidth - 30 && p.y > 60 && p.y < innerHeight - 30 && document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS';
    for (let r = 2; r < 7 && list.length < 2; r++) {
      for (let dx = -r; dx <= r && list.length < 2; dx++) {
        for (const dz of [r, -r]) {
          const x = Math.floor(c.x) + dx, y = Math.floor(c.z) + dz;
          const ok = store.can({ type: 'placeObject', space: 'yard', id: '-', part: 'chair', x, y, rot: 0 }).ok;
          const p = view.screenPoint(x + 0.5, y + 0.5);
          if (ok && free(p) && !list.some((q) => Math.abs(q.x - x) < 2 && Math.abs(q.y - y) < 2)) list.push({ x, y });
          if (list.length >= 2) break;
        }
      }
    }
    return list;
  });
  const placed = () => g(() => Object.values(window.__game.store.state.spaces.yard.objects).filter((o) => o.part === 'mackerel_stew').length);
  await groundTap(cells[0].x + 0.5, cells[0].y + 0.5);
  t = await tile();
  const drawn = await g(() => { let n = 0; window.__game.view.outside?.traverse?.((o) => { if (o.name === 'Made:mackerel_stew') n++; }); return n; });
  say('마당에 조림이 놓이고 목록이 다 놓음으로 바뀐다', (await placed()) === 1 && t.count === '다 놓음', { 놓인수: await placed(), 목록: t.count, 그려진것: drawn });
  await page.screenshot({ path: `${out}-5-placed.png` });
  await groundTap(cells[1].x + 0.5, cells[1].y + 0.5);
  say('만든 것보다 많이는 놓이지 않는다', (await placed()) === 1, await placed());
  const farmAfterPlace = await farmSaved();
  say('놓아도 농사 기록은 바뀌지 않는다', JSON.stringify(farmAfterPlace) === JSON.stringify(saved));

  // 새로 열어도 남는다
  await g(() => window.__game.saveNow());
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  const kept = { placed: await placed(), made: await g(() => window.__game.farm.store.state.made), check: await g(() => window.__game.farm.goods.check('mackerel_stew')) };
  say('새로 열어도 놓인 조림과 만든 수가 그대로이고, 고등어는 쓴 것으로 남는다', kept.placed === 1 && kept.made.mackerel_stew === 1 && kept.check.ok === false && kept.check.reason.includes('가진 것 0마리'), kept);
  // 6-나. 조림에 쓴 뒤 다시 낚으면 또 알리고, 이미 넉넉하면 되풀이하지 않는다
  await watchToasts();
  await catchFish('mackerel', 30);
  const again = await toasts();
  say('조림에 쓴 뒤 다시 한 마리를 낚으면 또 알린다', again.includes('광장 작업대에서 고등어 조림을 만들 수 있어요.'), again);
  await watchToasts();
  await catchFish('mackerel', 30);
  say('이미 넉넉하면 낚을 때마다 되풀이해 알리지 않는다', !(await toasts()).includes('조림'), await toasts());

  // 7. 고등어를 먼저 낚고 순무를 나중에 채우는 순서(2026-12-19 GPT 지적: 거둘 때의 안내가 바구니만 보았다).
  // 고등어 한 마리를 낚아 둔 기록과 다 자란 순무 세 칸으로 시작해 하나씩 거둔다
  await g(([farmKey, farm, fishKey, fish]) => { localStorage.setItem(farmKey, farm); localStorage.setItem(fishKey, fish); }, [FARM_KEY,
    JSON.stringify({ format: 'farm-log', version: FARM_VERSION, seeds: { turnip: 1, strawberry: 1, sunflower: 1 }, plots: [{ crop: 'turnip', at: 1 }, { crop: 'turnip', at: 1 }, { crop: 'turnip', at: 1 }, null, null, null], crops: {}, day: null, picked: [], made: {}, shareDay: null, shares: [] }),
    FISHING_KEY, fishText({ mackerel: { best: 31.5, first: '2026-12-17', count: 1 } })]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  const harvestPlot = async (index) => {
    await watchToasts();
    await place(PLOTS[index].stand.x, PLOTS[index].stand.z + (PLOTS[index].stand.z > PLOTS[index].z ? 1.2 : -1.2)); await frames(12);
    await groundTap(PLOTS[index].x, PLOTS[index].z);
    await page.waitForFunction((i) => !window.__game.farm.store.state.plots[i], index, { timeout: 90000 });
    await frames(6);
    return toasts();
  };
  const first = await harvestPlot(0);
  say('고등어를 낚아 둔 채 순무를 하나 거두면 조림까지 모자란 수를 알린다', first.includes('고등어 조림까지 1개 더 필요해요.') && !first.includes('바구니'), first);
  const nextButton = page.locator('.farm-actions [data-act=next-harvest]');
  const size = await nextButton.boundingBox();
  say('수확 뒤 다음 순무로 가는 단추가 보인다', size && size.height >= 44 && size.x >= 0 && size.x + size.width <= page.viewportSize().width, size);
  const seeds = await g(() => [...document.querySelectorAll('.farm-actions [data-crop]')].map(b => {
    const r = b.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, width: r.width };
  }));
  say('씨앗 세 종류는 같은 줄에 놓이고 이동 단추는 아래에 있다', size && seeds.length === 3 &&
    seeds.every(r => r.top === seeds[0].top && r.width >= 90 && r.bottom < size.y), seeds);
  await watchToasts();
  await nextButton.tap();
  await page.waitForFunction(() => !window.__game.farm.store.state.plots[1], null, { timeout: 90000 });
  await frames(6);
  const second = await toasts();
  say('둘째 순무를 거두면 조림을 만들 수 있다고 알린다', second.includes('광장 작업대에서 고등어 조림을 만들 수 있어요.') && !second.includes('바구니'), second);
  const third = await harvestPlot(2);
  say('셋째 순무를 거두면 바구니와 조림을 함께 알린다', third.includes('광장 작업대에서 순무 바구니나 고등어 조림을 만들 수 있어요.'), third);
  say('마지막 수확 뒤 이동 단추가 사라진다', await nextButton.count() === 0);
  const box = await g(() => { const t = document.getElementById('toast'), r = t.getBoundingClientRect(); return { hidden: t.hidden, left: r.left, right: r.right, vw: window.innerWidth, font: parseFloat(getComputedStyle(t).fontSize) }; });
  say('긴 안내도 화면 안에 들어간다', box.hidden || (box.left >= 0 && box.right <= box.vw && box.font >= 12), box);
  await page.screenshot({ path: `${out}-7-harvest-tip.png` });
  await openBench();
  w = await bench();
  say('그 뒤 작업대에서 바구니와 조림 단추가 모두 열려 있다', byId('turnip_basket').disabled === false && byId('mackerel_stew').disabled === false, w.makes);
  // 8-나. 순무 3개로는 바구니(3개)와 조림(2개)을 함께 만들 수 없다. 작업대와 수첩이 그렇게 알리고, 단추는 둘 다 그대로 열려 있다
  say('작업대가 순무 3개로는 하나만 만들 수 있다고 알린다', w.choice === '순무 3개로는 순무 바구니, 고등어 조림 가운데 하나만 만들 수 있습니다. 만들 것을 골라 보세요.' && w.minFont >= 12 && w.overflow <= 0, { 안내: w.choice, 가장작은글자: w.minFont, 넘침: w.overflow });
  await page.screenshot({ path: `${out}-8-choice-bench.png` });
  await closeBench();
  const openBook = async () => { await page.locator('#fish-log').tap(); await frames(3); await page.locator('#log-tab-farm').tap(); await frames(3); };
  await openBook();
  r = await recipes();
  say('수첩도 둘 다 지금 만들 수 있다고 적고 하나만 된다고 알린다', recipe('turnip_basket').ready === 'true' && recipe('mackerel_stew').ready === 'true'
    && r.choice === '순무 3개로는 순무 바구니, 고등어 조림 가운데 하나만 만들 수 있습니다. 만들 것을 골라 보세요.' && r.minFont >= 12 && r.overflow <= 0, r);
  await page.screenshot({ path: `${out}-8-choice-book.png` });
  await page.locator('#fish-close').tap(); await frames(3);
  // 조림을 고르면 순무가 1개 남아 바구니까지 2개가 모자란다. 고르라는 안내는 사라진다
  await openBench();
  await page.locator('button[data-make=mackerel_stew]').tap();
  await finishCook(page); // 요리는 손질을 거쳐 만든다(2026-12-23)
  await page.waitForFunction(() => window.__game.farm.store.state.made.mackerel_stew === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await bench();
  say('조림을 만들면 작업대의 고르라는 안내가 사라지고 바구니가 잠긴다', !w.choice && byId('turnip_basket').disabled === true && byId('mackerel_stew').disabled === true, { 안내: w.choice, 단추: w.makes });
  await closeBench();
  await openBook();
  r = await recipes();
  say('수첩의 바구니 줄이 순무 2개가 더 필요하다고 바뀐다', recipe('turnip_basket').ready === 'false' && recipe('turnip_basket').text.includes('순무 2개 더 필요합니다') && recipe('turnip_basket').text.includes('순무 3개(가진 것 1개)')
    && recipe('mackerel_stew').text.includes('순무 1개, 고등어 1마리 더 필요합니다') && !r.choice, r);
  await page.locator('#fish-close').tap(); await frames(3);

  // 9. 붕어찜. 순무 2개를 거둔 5판 기록과 망둥어만 낚은 기록으로 다시 시작한다(5판 기록이 6판으로 읽히는지도 본다)
  const gobyOnly = fishText({ goby });
  await g(([farmKey, farm, fishKey, fish]) => { localStorage.setItem(farmKey, farm); localStorage.setItem(fishKey, fish); }, [FARM_KEY,
    JSON.stringify({ format: 'farm-log', version: 5, seeds: { turnip: 1 }, plots: [null, null, null, null, null, null], crops: { turnip: { count: 2, first: '2026-12-16' } }, day: null, picked: [], made: {}, shareDay: null, shares: [], seeded: {} }),
    FISHING_KEY, gobyOnly]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  await watchToasts();
  const moved = await g(() => { const s = window.__game.farm.store.state; return { version: s.version, turnip: s.crops.turnip?.count, seeds: s.seeds, made: s.made }; });
  say('5판 농사 기록이 지금 판으로 읽히고 거둔 것과 씨앗이 그대로다', moved.version === FARM_VERSION && moved.turnip === 2 && moved.seeds.turnip === 1 && Object.keys(moved.made).length === 0, moved);
  await catchFish('crucian', 20);
  say('붕어를 낚으면 작업대에서 붕어찜을 만들 수 있다고 알린다', (await toasts()).includes('광장 작업대에서 붕어찜을 만들 수 있어요.'), await toasts());
  const fishBefore = await stored(FISHING_KEY);
  const houseBefore = await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'maeul:insects'].map((k) => localStorage.getItem(k))]));
  await openBench();
  w = await bench();
  say('붕어를 낚으면 붕어찜 단추가 열리고 조림은 잠겨 있다', byId('crucian_stew').disabled === false && byId('crucian_stew').text.includes('만든 것 0개') && byId('mackerel_stew').disabled === true && !w.choice, w.makes);
  await page.screenshot({ path: `${out}-9-bench.png` });
  await page.locator('button[data-make=crucian_stew]').tap();
  await finishCook(page); // 요리는 손질을 거쳐 만든다(2026-12-23)
  await page.waitForFunction(() => window.__game.farm.store.state.made.crucian_stew === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await bench();
  const savedStew = await farmSaved();
  say('붕어찜을 만들면 지금 판의 농사 기록에 적히고 거둔 수는 그대로다', savedStew.version === FARM_VERSION && savedStew.made.crucian_stew === 1 && savedStew.crops.turnip.count === 2 && !('caught' in savedStew), { 판: savedStew.version, 만든것: savedStew.made });
  say('알림이 집 꾸미기나 공동 쉼터에서 놓는다고 알린다', (await toasts()).includes('붕어찜을 만들었습니다. 집 꾸미기나 공동 쉼터에서 놓을 수 있습니다.'), (await toasts()).slice(-80));
  say('만든 뒤에는 붕어와 순무를 다 써서 다시 잠긴다', byId('crucian_stew').disabled === true && byId('crucian_stew').text.includes('순무 2개, 붕어 1마리가 필요합니다'), byId('crucian_stew'));
  say('붕어찜을 만들어도 낚시 기록과 집, 채집·곤충 기록은 바뀌지 않는다', (await stored(FISHING_KEY)) === fishBefore
    && (await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'maeul:insects'].map((k) => localStorage.getItem(k))]))) === houseBefore);
  await closeBench();
  await openBook();
  r = await recipes();
  const madeStew = await g(() => [...document.querySelectorAll('#log-farm li[data-made]')].map((li) => li.textContent));
  say('수첩에 만든 붕어찜이 집과 공동 쉼터에 놓는다고 적히고, 만들 것 줄은 순무와 붕어가 더 필요하다고 적힌다', madeStew.length === 1 && madeStew[0].includes('붕어찜') && madeStew[0].includes('집 꾸미기와 공동 쉼터에 놓을 수 있습니다')
    && recipe('crucian_stew').ready === 'false' && recipe('crucian_stew').text.includes('순무 2개, 붕어 1마리 더 필요합니다') && recipe('crucian_stew').text.includes('붕어: 연못에서 낚습니다') && r.minFont >= 12 && r.overflow <= 0, { 만든것: madeStew, 줄: r.rows });
  await page.screenshot({ path: `${out}-9-book.png` });
  await page.locator('#fish-close').tap(); await frames(3);
  // 집에 놓는다. 앞에서 조림을 놓지 못한 둘째 칸이 비어 있다
  await place(home.x, home.z); await frames(20);
  await page.click('#mode-build');
  await uiClick(page, '#tab-props');
  const stewTile = () => g(() => {
    const b = document.getElementById('tool-crucian_stew');
    return b ? { label: b.querySelector('.tool-label').textContent, count: b.querySelector('.tool-count')?.textContent || '', img: !!b.querySelector('img'), group: b.closest('.tool-group')?.querySelector('.tool-group-name')?.textContent || '' } : null;
  });
  let st = await stewTile();
  say('소품 탭에 붕어찜이 그림과 함께 보이고 남은 수가 적힌다', st && st.img && st.label === '붕어찜' && st.count === '남은 1개' && st.group.includes('작업대에서 만든 것'), st);
  await page.screenshot({ path: `${out}-9-list.png` });
  await uiClick(page, '#tool-crucian_stew');
  await groundTap(cells[1].x + 0.5, cells[1].y + 0.5);
  st = await stewTile();
  const stewPlaced = await g(() => Object.values(window.__game.store.state.spaces.yard.objects).filter((o) => o.part === 'crucian_stew').length);
  const stewDrawn = await g(() => { let n = 0; window.__game.view.outside?.traverse?.((o) => { if (o.name === 'Made:crucian_stew') n++; }); return n; });
  say('마당에 붕어찜이 놓이고 그려지며 목록이 다 놓음으로 바뀐다', stewPlaced === 1 && stewDrawn >= 1 && st.count === '다 놓음', { 놓인수: stewPlaced, 그려진것: stewDrawn, 목록: st.count });
  await frames(30);
  await page.screenshot({ path: `${out}-9-placed.png` });
  say('쪽 오류가 없다', errors.length === 0, errors);
}
