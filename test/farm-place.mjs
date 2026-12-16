// 밭에서 거둔 것으로 만든 것을 집에 놓기(11단계, 2026-12-16 사용자 결정 "집과 공동 쉼터 둘 다에 놓기")의 확인.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/farm-place.mjs
// 1. 꾸미기 소품 탭에 "거둔 것으로 만든 것" 칸이 있고, 그림과 더 놓을 수 있는 수가 보인다 (만든 것 0 이면 흐리게)
// 2. 만든 만큼 마당에 놓고, 그 뒤로는 놓이지 않으며 왜 안 되는지 알린다. 고르면 안내 줄에 만든 수·놓인 수·남은 수가 나온다
// 3. 치우면 다시 놓을 수 있다
// 4. 더 만들면 목록의 수가 바로 는다
// 5. 놓아도 농사 기록은 바뀌지 않는다. 새로 열어도 놓인 것과 수가 그대로이고, 방에도 놓인다
import { uiClick, closeCatalog } from './helpers/menu.mjs';
import { FARM_KEY } from '../src/farming.js';

export default async function farmPlaceTour(page, { out, logs }) {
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
  const tile = (part) => g((id) => {
    const b = document.getElementById(`tool-${id}`);
    if (!b) return null;
    const c = b.querySelector('.tool-count'), br = b.getBoundingClientRect(), cr = c?.getBoundingClientRect();
    const group = b.closest('.tool-group');
    return {
      label: b.querySelector('.tool-label').textContent, count: c?.textContent || '', empty: b.classList.contains('empty'), img: !!b.querySelector('img'), hidden: !!group?.hidden,
      group: group?.querySelector('.tool-group-name')?.textContent || '',
      countInside: !!cr && cr.width > 0 && cr.left >= br.left - 1 && cr.right <= br.right + 1 && cr.bottom <= br.bottom + 1,
    };
  }, part);
  const hint = () => g(() => document.getElementById('hint')?.textContent || '');
  const placed = (space, part) => g(([s, p]) => Object.values(window.__game.store.state.spaces[s].objects).filter((o) => o.part === p).map((o) => ({ id: o.id, x: o.x, y: o.y })), [space, part]);
  const toast = () => g(() => document.getElementById('toast')?.textContent || '');
  const clearToast = () => g(() => { const t = document.getElementById('toast'); if (t) t.textContent = ''; });

  // 순무 9개와 해바라기 1송이를 거두어 순무 바구니 둘과 해바라기 화병 하나를 만든 기록으로 시작한다 (농사 기록은 집과 따로 된 열쇠)
  const record = JSON.stringify({ format: 'farm-log', version: 2, seeds: {}, plots: [null, null, null, null, null, null],
    crops: { turnip: { count: 9, first: '2026-12-16' }, sunflower: { count: 1, first: '2026-12-16' } }, day: null, picked: [], made: { turnip_basket: 2, sunflower_vase: 1 } });
  await g(([key, text]) => localStorage.setItem(key, text), [FARM_KEY, record]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await page.waitForTimeout(400);

  // 1. 꾸미기 → 소품 탭
  await page.click('#mode-build');
  await uiClick(page, '#tab-props');
  const basket = await tile('turnip_basket'), berry = await tile('berry_basket'), vase = await tile('sunflower_vase');
  say('소품 탭에 거둔 것으로 만든 것이 그림과 함께 보이고, 이름 아래에 남은 수가 적힌다',
    basket && !basket.hidden && basket.img && basket.label === '순무 바구니' && basket.count === '남은 2개' && !basket.empty && basket.countInside
    && vase.img && vase.count === '남은 1개' && basket.group.includes('거둔 것으로 만든 것'), { basket, vase });
  say('만든 적 없는 것은 "아직 없음"으로 흐리게 보인다', berry.label === '딸기 바구니' && berry.count === '아직 없음' && berry.empty && berry.countInside, berry);
  await page.screenshot({ path: `${out}-1-list.png` });
  await uiClick(page, '#tool-berry_basket');
  const berryHint = await hint();
  say('만든 적 없는 것을 고르면 안내 줄이 작업대에서 만들라고 알린다', berryHint.includes('아직 만든 딸기 바구니가 없습니다') && berryHint.includes('광장 작업대'), berryHint);

  // 2. 마당의 빈 칸 넷을 찾는다 (집 앞 화면 안, 놓을 수 있는 곳)
  const cells = await g(() => {
    const { store, view, character } = window.__game;
    const out = [];
    const c = character.pos;
    for (let r = 2; r < 7 && out.length < 4; r++) {
      for (let dx = -r; dx <= r && out.length < 4; dx++) {
        for (const dz of [r, -r]) {
          const x = Math.floor(c.x) + dx, y = Math.floor(c.z) + dz;
          const ok = store.can({ type: 'placeObject', space: 'yard', id: '-', part: 'chair', x, y, rot: 0 }).ok;
          const p = view.screenPoint(x + 0.5, y + 0.5);
          if (ok && p.x > 30 && p.x < innerWidth - 30 && p.y > 200 && p.y < innerHeight - 220 && !out.some((q) => Math.abs(q.x - x) < 2 && Math.abs(q.y - y) < 2)) out.push({ x, y });
          if (out.length >= 4) break;
        }
      }
    }
    return out;
  });
  await clearToast();
  await groundTap(cells[0].x + 0.5, cells[0].y + 0.5);
  const none = { n: (await placed('yard', 'berry_basket')).length, toast: await toast() };
  say('만든 적 없는 것은 놓이지 않고 왜 안 되는지 알린다', none.n === 0 && none.toast.includes('딸기 바구니를 아직 만든 적이 없습니다'), none);
  await uiClick(page, '#tool-turnip_basket');
  const before = await hint();
  say('고르면 안내 줄에 만든 수가 나온다', before === '만든 순무 바구니 2개를 놓을 수 있습니다.', before);
  await groundTap(cells[0].x + 0.5, cells[0].y + 0.5);
  const one = await hint();
  say('하나 놓으면 안내 줄이 만든 수·놓인 수·남은 수로 바뀐다', one === '만든 순무 바구니 2개 가운데 1개를 놓았습니다. 1개 더 놓을 수 있습니다.' && (await tile('turnip_basket')).count === '남은 1개', one);
  await groundTap(cells[1].x + 0.5, cells[1].y + 0.5);
  const two = await placed('yard', 'turnip_basket');
  say('만든 만큼(둘) 마당에 놓인다', two.length === 2, { cells: cells.slice(0, 2), two });
  const allDown = { tile: await tile('turnip_basket'), hint: await hint() };
  say('모두 놓으면 "다 놓음"으로 흐리게 보이고, 안내 줄이 치우면 다시 놓을 수 있다고 알린다',
    allDown.tile.count === '다 놓음' && allDown.tile.empty && allDown.hint.includes('만든 순무 바구니 2개를 모두 놓았습니다'), allDown);
  await clearToast();
  await groundTap(cells[2].x + 0.5, cells[2].y + 0.5);
  const third = { n: (await placed('yard', 'turnip_basket')).length, toast: await toast() };
  say('만든 것보다 많이는 놓이지 않고 왜 안 되는지 알린다', third.n === 2 && third.toast.includes('광장 작업대에서 더 만들어야'), third);
  await uiClick(page, '#tool-sunflower_vase');
  await groundTap(cells[2].x + 0.5, cells[2].y + 0.5);
  say('해바라기 화병도 놓인다', (await placed('yard', 'sunflower_vase')).length === 1 && (await tile('sunflower_vase')).count === '다 놓음', await tile('sunflower_vase'));
  await closeCatalog(page);
  await frames(10);
  await page.screenshot({ path: `${out}-2-yard.png` });

  // 3. 치우면 다시 놓을 수 있다
  await uiClick(page, '#tool-erase');
  await groundTap(two[0].x + 0.5, two[0].y + 0.5);
  const afterErase = await placed('yard', 'turnip_basket');
  say('치우면 하나 줄고 다시 놓을 수 있다', afterErase.length === 1 && (await tile('turnip_basket')).count === '남은 1개', afterErase);
  await page.click('#undo');
  await frames(3);
  say('치우기를 되돌리면 돌아온다', (await placed('yard', 'turnip_basket')).length === 2 && (await tile('turnip_basket')).count === '다 놓음');

  // 4. 더 만들면(광장 작업대의 만들기와 같은 길) 목록의 수와 안내 줄이 바로 바뀐다
  say('놓아도 농사 기록은 바뀌지 않는다', (await g((key) => localStorage.getItem(key), FARM_KEY)) === record);
  await uiClick(page, '#tool-turnip_basket');
  const made = await g(() => window.__game.farm.goods.make('turnip_basket'));
  await frames(4);
  const more = { made, tile: await tile('turnip_basket'), hint: await hint() };
  say('하나 더 만들면 목록의 수와 안내 줄이 바로 바뀐다', made.ok && more.tile.count === '남은 1개' && !more.tile.empty && more.hint.includes('만든 순무 바구니 3개 가운데 2개를 놓았습니다'), more);
  await groundTap(cells[3].x + 0.5, cells[3].y + 0.5);
  say('더 만든 것을 놓을 수 있다', (await placed('yard', 'turnip_basket')).length === 3, await placed('yard', 'turnip_basket'));

  // 5. 새로 열어도 그대로. 걸어 다녀도 오류가 없다(모델 없는 물건의 충돌 상자). 방에도 놓인다
  await g(() => window.__game.saveNow());
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const kept = await placed('yard', 'turnip_basket');
  await page.click('#mode-build');
  await uiClick(page, '#tab-props');
  say('새로 열어도 놓인 것과 수가 그대로다', kept.length === 3 && (await tile('turnip_basket')).count === '다 놓음' && (await placed('yard', 'sunflower_vase')).length === 1, { n: kept.length, count: (await tile('turnip_basket')).count });
  // 마당의 화병을 치우고 방에 놓는다. 목록이 열린 채로는 위쪽 버튼을 눌러도 목록만 접히므로 먼저 접는다
  const vaseAt = (await placed('yard', 'sunflower_vase'))[0];
  await uiClick(page, '#tool-erase');
  await groundTap(vaseAt.x + 0.5, vaseAt.y + 0.5);
  await closeCatalog(page);
  await page.click('#place-toggle');
  await page.waitForFunction(() => window.__game.character.place === 'main', null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await uiClick(page, '#tab-props');
  const room = await g(() => {
    const { store, view } = window.__game;
    for (let y = 1; y < 5; y++) for (let x = 1; x < 5; x++) {
      if (store.can({ type: 'placeObject', space: 'main', id: '-', part: 'sunflower_vase', x, y, rot: 0 }).ok) { const p = view.screenPoint(x + 0.5, y + 0.5); return { x, y, p }; }
    }
    return null;
  });
  await uiClick(page, '#tool-sunflower_vase');
  await groundTap(room.x + 0.5, room.y + 0.5);
  say('방에도 놓인다', (await placed('main', 'sunflower_vase')).length === 1, room);
  await closeCatalog(page);
  await frames(10);
  await page.screenshot({ path: `${out}-3-room.png` });
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
