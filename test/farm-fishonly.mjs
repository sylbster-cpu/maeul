// 낚시만 해도 남는 것(2026-12-22 사용자 결정 "요리 추가", 13단계, 농사 기록 7판)의 확인: 밭을 가꾸지 않고 낚은 물고기만으로 만든다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/farm-fishonly.mjs
// 1. 농사 기록이 없어도 작업대에 구이와 어항 단추가 있고, 낚은 수가 모자라면 잠긴다. 단추가 늘어도 창을 끝까지 내려 닫을 수 있다
// 2. 송사리를 세 마리째 낚으면 어항을 만들 수 있다고 알리고, 만들면 농사 기록(7판)에만 적힌다. 낚시 기록과 집은 바뀌지 않는다
// 3. 감성돔 한 마리로 구이를 만든다
// 4. 수첩: 낚시 칸은 물고기마다 작업대에서 만들 것을 적고, 농사 칸은 만든 것과 만들 것을 적는다(거둔 것이 없어도)
// 5. 꾸미기 소품 탭에 구이와 어항이 그림과 함께 보이고 마당에 놓인다
import { uiClick } from './helpers/menu.mjs';
import { finishCook } from './helpers/cook.mjs';
import { FARM_KEY, FARM_VERSION } from '../src/farming.js';
import { FISHING_KEY } from '../src/fishing.js';
import { FACILITIES } from '../src/village-life-rules.js';

export default async function fishOnlyTour(page, { out, logs }) {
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
  const stored = (key) => g((k) => localStorage.getItem(k), key);

  // 농사 기록은 없고, 송사리 두 마리와 망둥어만 낚은 낚시 기록으로 시작한다
  await g(([farmKey, fishKey, fish]) => { localStorage.removeItem(farmKey); localStorage.setItem(fishKey, fish); }, [FARM_KEY, FISHING_KEY,
    JSON.stringify({ format: 'fishing-log', version: 2, log: { medaka: { best: 5, first: '2026-12-20', count: 2 }, goby: { best: 12.5, first: '2026-12-16', count: 3 } } })]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  await watchToasts();
  const home = await g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  const houseBefore = await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'maeul:insects'].map((k) => localStorage.getItem(k))]));

  // 1. 작업대
  const openBench = async () => {
    await place(FACILITIES.work.stand.x, FACILITIES.work.stand.z); await frames(20);
    await page.locator('.life-actions:not(.farm-actions) button', { hasText: '만들기' }).tap(); await frames(4);
  };
  const closeBench = async () => { await page.locator('#village-life-panel .life-close').tap(); await frames(3); };
  const bench = () => g(() => {
    const d = document.getElementById('village-life-panel'), box = d.getBoundingClientRect();
    const fonts = [...d.querySelectorAll('h2, p, button, small')].map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { open: d.open, minFont: Math.min(...fonts), overflow: d.scrollWidth - d.clientWidth, text: d.textContent, top: box.top, bottom: box.bottom, vh: innerHeight,
      makes: [...d.querySelectorAll('button[data-make]')].map((b) => ({ id: b.dataset.make, text: b.getAttribute('aria-label'), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', h: b.getBoundingClientRect().height })) };
  });
  await openBench();
  let w = await bench();
  const byId = (id) => w.makes.find((m) => m.id === id) || {};
  say('농사 기록이 없어도 작업대에 구이와 어항 단추가 여섯째·일곱째로 있고 드는 것이 적힌다', w.open && w.makes.length === 20 && w.makes[5].id === 'porgy_grill' && w.makes[6].id === 'medaka_bowl'
    && byId('porgy_grill').text.includes('감성돔 구이 · 감성돔 1마리') && byId('medaka_bowl').text.includes('송사리 어항 · 송사리 3마리') && w.makes.every((m) => m.h >= 44), w.makes.slice(5));
  say('낚은 수가 모자라면 잠기고 어디서 낚는지 적힌다', byId('porgy_grill').disabled === true && byId('porgy_grill').text.includes('감성돔 1마리가 필요합니다 (가진 것 0마리) · 바다에서 낚습니다')
    && byId('medaka_bowl').disabled === true && byId('medaka_bowl').text.includes('송사리 3마리가 필요합니다 (가진 것 2마리) · 연못에서 낚습니다'), w.makes.slice(5));
  const lockedBefore = await g(() => [localStorage.getItem('maeul:farming'), localStorage.getItem('maeul:fishing')].join('|'));
  await page.locator('button[data-make=porgy_grill]').tap({ force: true }); await page.waitForTimeout(150); // 흐린 단추도 누르면 까닭을 알려 준다
  say('재료가 모자란 것을 누르면 까닭을 알리고 아무것도 줄지 않는다', (await page.locator('#bench-note').textContent()).includes('바다에서 낚습니다') && (await g(() => [localStorage.getItem('maeul:farming'), localStorage.getItem('maeul:fishing')].join('|'))) === lockedBefore);
  say('단추가 늘어도 창이 화면 안에 있고 글자는 12px 이상이며 가로로 넘치지 않는다', w.top >= 0 && w.bottom <= w.vh && w.minFont >= 12 && w.overflow <= 0, { 위: w.top, 아래: w.bottom, 화면: w.vh, 가장작은글자: w.minFont, 넘침: w.overflow });
  await page.screenshot({ path: `${out}-1-locked.png` });
  // 맨 아래 닫기 단추까지 내려 누를 수 있다
  await closeBench();
  say('창을 끝까지 내려 닫기를 누를 수 있다', (await g(() => document.getElementById('village-life-panel').open)) === false);

  // 2. 송사리를 세 마리째 낚는다(낚는 연출 없이 낚시 규칙의 명령으로 적는다)
  const catchFish = async (fish, size) => { await g(([f, s]) => window.__game.fishing.store.dispatch({ type: 'recordCatch', fish: f, size: s, day: '2026-12-22' }), [fish, size]); await frames(6); };
  await catchFish('medaka', 4);
  say('송사리를 세 마리째 낚으면 작업대에서 어항을 만들 수 있다고 알린다', (await toasts()).includes('광장 작업대에서 송사리 어항을 만들 수 있어요.'), await toasts());
  const fishBefore = await stored(FISHING_KEY);
  await openBench();
  w = await bench();
  say('송사리가 세 마리가 되면 어항 단추가 열린다', byId('medaka_bowl').disabled === false && byId('medaka_bowl').text.includes('만든 것 0개') && byId('porgy_grill').disabled === true, w.makes.slice(5));
  await page.locator('button[data-make=medaka_bowl]').tap();
  await page.waitForFunction(() => window.__game.farm.store.state.made.medaka_bowl === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await bench();
  const saved = JSON.parse(await stored(FARM_KEY));
  say('어항을 만들면 지금 판의 농사 기록에 만든 수만 적힌다(거둔 것은 없다)', saved.version === FARM_VERSION && saved.made.medaka_bowl === 1 && Object.keys(saved.crops).length === 0 && !('caught' in saved), { 판: saved.version, 만든것: saved.made, 거둔것: saved.crops });
  say('알림이 집 꾸미기나 공동 쉼터에서 놓는다고 알린다', (await toasts()).includes('송사리 어항을 만들었습니다. 집 꾸미기나 공동 쉼터에서 놓을 수 있습니다.'), (await toasts()).slice(-80));
  say('만든 뒤에는 가진 송사리가 0마리라 다시 잠긴다', byId('medaka_bowl').disabled === true && byId('medaka_bowl').text.includes('송사리 3마리가 필요합니다 (가진 것 0마리)'), byId('medaka_bowl'));
  say('만들어도 낚시 기록과 집, 채집·곤충 기록은 바뀌지 않는다', (await stored(FISHING_KEY)) === fishBefore
    && (await g(() => JSON.stringify([window.__game.store.state, ...['maeul:gathering', 'maeul:insects'].map((k) => localStorage.getItem(k))]))) === houseBefore);
  await closeBench();

  // 3. 감성돔
  await watchToasts();
  await catchFish('porgy', 41);
  say('감성돔을 낚으면 작업대에서 구이를 만들 수 있다고 알린다', (await toasts()).includes('광장 작업대에서 감성돔 구이를 만들 수 있어요.'), await toasts());
  await openBench();
  await page.locator('button[data-make=porgy_grill]').tap();
  await finishCook(page); // 요리는 손질을 거쳐 만든다(2026-12-23)
  await page.waitForFunction(() => window.__game.farm.store.state.made.porgy_grill === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await bench();
  say('감성돔 구이가 만들어지고 다시 잠긴다', (await g(() => window.__game.farm.store.state.made.porgy_grill)) === 1 && byId('porgy_grill').disabled === true && (await toasts()).includes('감성돔 구이를 만들었습니다.'), byId('porgy_grill'));
  await page.screenshot({ path: `${out}-3-made.png` });
  await closeBench();

  // 4. 수첩
  await page.locator('#fish-log').tap(); await frames(3);
  await page.locator('#log-tab-fish').tap(); await frames(3);
  const fishRows = await g(() => ({ rows: [...document.querySelectorAll('#fish-list li')].map((li) => li.textContent),
    minFont: Math.min(...[...document.querySelectorAll('#fish-list strong, #fish-list span, #fish-list small')].map((e) => parseFloat(getComputedStyle(e).fontSize))),
    overflow: document.getElementById('fish-list').scrollWidth - document.getElementById('fish-list').clientWidth }));
  const fishRow = (name) => fishRows.rows.find((text) => text.includes(name)) || '';
  say('낚시 칸이 물고기마다 작업대에서 만들 것을 적는다', fishRow('송사리').includes('연못 · 3마리') && fishRow('송사리').includes('작업대에서 만들 것: 송사리 어항(3마리)')
    && fishRow('감성돔').includes('작업대에서 만들 것: 감성돔 구이(1마리)'), fishRows.rows);
  say('쓸 곳이 없는 물고기에는 적지 않고, 글자는 12px 이상이며 넘치지 않는다', fishRow('망둥어') && !fishRow('망둥어').includes('작업대') && fishRows.minFont >= 12 && fishRows.overflow <= 0, { 망둥어: fishRow('망둥어'), 가장작은글자: fishRows.minFont, 넘침: fishRows.overflow });
  await page.screenshot({ path: `${out}-4-fish-book.png` });
  await page.locator('#log-tab-farm').tap(); await frames(3);
  const farmBook = await g(() => ({ made: [...document.querySelectorAll('#log-farm li[data-made]')].map((li) => li.textContent),
    recipes: [...document.querySelectorAll('#farm-recipes li')].map((li) => `${li.dataset.recipe}:${li.dataset.ready}:${li.textContent}`),
    overflow: document.getElementById('log-farm').scrollWidth - document.getElementById('log-farm').clientWidth }));
  say('농사 칸에 거둔 것이 없어도 만든 구이와 어항이 적힌다', farmBook.made.length === 2 && farmBook.made[0].includes('감성돔 구이') && farmBook.made[1].includes('송사리 어항') && farmBook.made.every((text) => text.includes('집 꾸미기와 공동 쉼터에 놓을 수 있습니다')), farmBook.made);
  say('만들 것에는 낚아 본 물고기가 드는 것만 적히고 모자란 수가 적힌다', farmBook.recipes.length === 2 && farmBook.recipes[0].startsWith('porgy_grill:false') && farmBook.recipes[0].includes('감성돔 1마리 더 필요합니다')
    && farmBook.recipes[1].startsWith('medaka_bowl:false') && farmBook.recipes[1].includes('송사리 3마리 더 필요합니다') && farmBook.overflow <= 0, farmBook.recipes);
  await page.screenshot({ path: `${out}-4-farm-book.png` });
  await page.locator('#fish-close').tap(); await frames(3);

  // 5. 집에 놓는다
  await place(home.x, home.z); await frames(20);
  await page.click('#mode-build');
  await uiClick(page, '#tab-props');
  const tile = (id) => g((key) => {
    const b = document.getElementById(`tool-${key}`);
    return b ? { label: b.querySelector('.tool-label').textContent, count: b.querySelector('.tool-count')?.textContent || '', img: !!b.querySelector('img'), group: b.closest('.tool-group')?.querySelector('.tool-group-name')?.textContent || '' } : null;
  }, id);
  const tiles = { grill: await tile('porgy_grill'), bowl: await tile('medaka_bowl') };
  say('소품 탭의 작업대에서 만든 것 칸에 구이와 어항이 그림과 함께 보인다', tiles.grill?.img && tiles.grill.label === '감성돔 구이' && tiles.grill.count === '남은 1개' && tiles.bowl?.img && tiles.bowl.label === '송사리 어항' && tiles.bowl.count === '남은 1개'
    && tiles.grill.group.includes('작업대에서 만든 것'), tiles);
  await page.screenshot({ path: `${out}-5-list.png` });
  // 놓을 것을 고르면 목록이 접혀 땅이 보인다. 그 뒤에 빈 칸을 찾는다
  await uiClick(page, '#tool-medaka_bowl');
  const cells = await g(() => {
    const { store, view, character } = window.__game;
    const list = [], c = character.pos;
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
  const count = (part) => g((key) => Object.values(window.__game.store.state.spaces.yard.objects).filter((o) => o.part === key).length, part);
  const drawn = (part) => g((key) => { let n = 0; window.__game.view.outside?.traverse?.((o) => { if (o.name === `Made:${key}`) n++; }); return n; }, part);
  say('마당에 놓을 빈 칸 둘을 찾는다', cells.length === 2, cells);
  await groundTap(cells[0].x + 0.5, cells[0].y + 0.5);
  await uiClick(page, '#tab-props');
  await uiClick(page, '#tool-porgy_grill');
  await groundTap(cells[1].x + 0.5, cells[1].y + 0.5);
  say('마당에 어항과 구이가 놓이고 그려진다', (await count('medaka_bowl')) === 1 && (await count('porgy_grill')) === 1 && (await drawn('medaka_bowl')) >= 1 && (await drawn('porgy_grill')) >= 1,
    { 어항: await count('medaka_bowl'), 구이: await count('porgy_grill') });
  await frames(30);
  await page.screenshot({ path: `${out}-5-placed.png` });
  // 새로 열어도 남는다
  await g(() => window.__game.saveNow());
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  const kept = { bowl: await count('medaka_bowl'), grill: await count('porgy_grill'), made: await g(() => window.__game.farm.store.state.made) };
  say('새로 열어도 놓인 것과 만든 수가 그대로다', kept.bowl === 1 && kept.grill === 1 && kept.made.medaka_bowl === 1 && kept.made.porgy_grill === 1, kept);
  say('쪽 오류가 없다', errors.length === 0, errors);
}
