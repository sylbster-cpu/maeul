// 숲 공터에서 서쪽으로 길게 이어지는 숲길과 그 끝의 공동 쉼터 집 (2026-12-01 사용자 결정, 코드 Claude).
// 쉼터 화면은 가짜 쪽으로 대신 응답한다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/trail.mjs
// 1. 숲 공터에서 길을 눌러 걸어 들어가면, 걷는 범위 밖의 숲길에서 캐릭터 뒤를 따라가는 카메라로 바뀐다. 그 카메라로도 길을 눌러 걷는다
// 2. 숲길 띠 밖은 걷지 못한다. 쉼터 집은 지나가지 못한다
// 3. 쉼터 집에 처음 다가가면 한 번 알리고, 집을 누르면 문 앞까지 걸어가 shelter.html?from=forest 로 간다.
//    내 집은 문에서 몇 걸음 나온 자리로 저장되어, 돌아오면 그 자리에서 마을 쪽을 보는 카메라로 시작한다
// 4. 카메라 돌리기 버튼은 숲길에서 앞뒤를 바꾼다. 마을 쪽으로 걸어 나오면 내려다보는 카메라로 돌아온다
// 5. 걷는 중 다른 곳을 누르거나 꾸미기로 바꾸면 들어가지 않는다. 두 손가락 확대는 가던 길을 그만두지 않는다
// 6. 집을 저장하지 못하면 들어가지 않고 알리며 제자리에 있다. 친구 집을 구경하는 중(#home=)이면 들어가지 않고 알린다
import { TRAIL, SHELTER_HOUSE } from '../src/parts.js';
import { trailPoint, trailNearest, TRAIL_LENGTH, TRAIL_CHASE_S } from '../src/forest.js';

export default async function trailTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const origin = new URL(page.url()).origin;
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  // 카메라가 멈춘 뒤의 화면 자리 (y 는 높이)
  const settledPoint = async (x, z, y = 0) => {
    let p = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
    for (let i = 0; i < 60; i++) {
      await frames(4);
      const q = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    return p;
  };
  const toastText = () => g(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  const open = async (path = '/') => {
    await page.goto('about:blank');
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    await page.waitForTimeout(300);
  };
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]);
  const untilStopped = () => page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 90000 });
  const state = () => g(() => ({ on: window.__game.trail.on, dir: window.__game.trail.dir, chasing: window.__game.view.chasing, pos: { ...window.__game.character.pos } }));
  const onVillage = () => new URL(page.url()).pathname === '/';
  const atShelter = () => /\/shelter\.html\?from=forest$/.test(page.url());
  // 숲길의 s 자리를 눌러 걸어가 멈출 때까지 기다린다. 들어선 자리의 s 를 돌려준다
  const walkTo = async (s) => {
    await page.waitForFunction(() => !document.getElementById('scene').classList.contains('fading'));
    const p = trailPoint(s);
    const at = await settledPoint(p.x, p.z);
    await tap(at.x, at.y);
    await frames(3);
    await untilStopped();
    const pos = (await state()).pos;
    return trailNearest(pos.x, pos.z);
  };
  const house = { x: SHELTER_HOUSE.x, z: SHELTER_HOUSE.z };
  const settled = () => page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  // 앞 걸음에 따라 카메라가 마을 쪽을 보고 있을 수 있다. 사람처럼 카메라 돌리기 버튼으로 쉼터 집 쪽을 보게 한 뒤 집을 누른다
  const tapHouse = async () => {
    await settled();
    if ((await state()).dir !== 1) { await page.tap('#cam-left'); await page.waitForFunction(() => window.__game.trail.dir === 1); await settled(); }
    const p = await settledPoint(house.x + SHELTER_HOUSE.w / 2, house.z, 1.5);
    await tap(p.x, p.y);
  };

  await page.context().route(/\/shelter\.html/, (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>쉼터</title><script>window.__ready=true</script>',
  }));

  // 1. 숲 공터에서 걸어 들어간다
  await open();
  await g(() => localStorage.removeItem('maeul:shelter-house-seen'));
  await open();
  await place(-8.4, -3);
  await frames(10);
  say('숲 공터에서는 내려다보는 카메라다', !(await state()).chasing);
  let n = await walkTo(TRAIL_CHASE_S + 3);
  await page.waitForFunction(() => window.__game.view.chasing, null, { timeout: 10000 }).catch(() => {});
  const entered = await state();
  say('걷는 범위 밖의 숲길에 들어서면 캐릭터 뒤를 따라가는 카메라로 바뀐다', entered.chasing && entered.on && entered.dir === 1, JSON.stringify({ s: n.s.toFixed(1), ...entered }));
  await page.screenshot({ path: `${out}-1-enter.png` });
  let deepest = n.s, steps = 0, worstD = 0;
  while (deepest < TRAIL_LENGTH - 6 && steps < 12) {
    n = await walkTo(Math.min(TRAIL_LENGTH - 4, n.s + 6));
    worstD = Math.max(worstD, n.d);
    steps++;
    if (n.s <= deepest + 0.5) break; // 더 나아가지 못했다
    deepest = n.s;
  }
  say('뒤따르는 카메라에서도 길을 눌러 쉼터 집 앞까지 걸어간다', deepest >= TRAIL_LENGTH - 6.5, JSON.stringify({ deepest: deepest.toFixed(1), steps }));
  say('걷는 동안 숲길 띠를 벗어나지 않는다', worstD <= TRAIL.walk, worstD.toFixed(2));
  await page.screenshot({ path: `${out}-2-house.png` });
  const hint = await toastText();
  say('쉼터 집에 처음 다가가면 한 번 알린다', hint.includes('공동 쉼터'), hint.slice(0, 30));

  // 2. 띠 밖과 집 벽
  const outside = await g(([x, z]) => new Promise((done) => {
    const ch = window.__game.character;
    ch.goTo(x, z);
    const wait = () => (ch.walking ? requestAnimationFrame(wait) : done({ ...ch.pos }));
    requestAnimationFrame(wait);
  }), [trailPoint(deepest).x - trailPoint(deepest).tz * 6, trailPoint(deepest).z + trailPoint(deepest).tx * 6]);
  const offD = trailNearest(outside.x, outside.z).d;
  say('숲길 옆의 나무 사이를 누르면 띠 가장자리까지만 간다', offD <= TRAIL.walk, offD.toFixed(2));
  const blocked = await g(([x, z]) => new Promise((done) => {
    const ch = window.__game.character;
    ch.goTo(x, z);
    const wait = () => (ch.walking ? requestAnimationFrame(wait) : done({ ...ch.pos }));
    requestAnimationFrame(wait);
  }), [house.x, house.z]);
  const inside = Math.abs(blocked.x - house.x) < SHELTER_HOUSE.w / 2 && Math.abs(blocked.z - house.z) < SHELTER_HOUSE.d / 2;
  say('쉼터 집 안쪽 땅을 눌러도 벽을 지나가지 못한다', !inside && onVillage(), JSON.stringify(blocked));

  // 3. 집을 누르면 문 앞으로 걸어가 들어간다 (앞 시험에서 문 곁에 섰으므로 몇 걸음 떨어진 곳에서 시작한다)
  const before = trailPoint(TRAIL_LENGTH - 5);
  await place(before.x, before.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await tapHouse();
  const walking = await g(() => window.__game.character.walking);
  await page.waitForURL(/\/shelter\.html\?from=forest$/, { timeout: 60000 }).catch(() => {});
  say('쉼터 집을 누르면 문 앞까지 걸어가 쉼터로 간다', walking && atShelter(), page.url());
  const saved = await g(() => JSON.parse(localStorage.getItem('house-lab-web:save') || 'null'));
  const outOk = saved?.pos && Math.hypot(saved.pos.x - SHELTER_HOUSE.out.x, saved.pos.z - SHELTER_HOUSE.out.z) < 0.01;
  say('떠나기 전에 문에서 몇 걸음 나온 자리로 내 집을 저장한다', saved?.place === 'yard' && !!outOk, JSON.stringify(saved?.pos));
  await open();
  await frames(10);
  const back = await state();
  say('쉼터에서 돌아오면 그 자리에서 마을 쪽을 보는 뒤따르는 카메라로 시작한다',
    back.chasing && back.dir === -1 && Math.hypot(back.pos.x - SHELTER_HOUSE.out.x, back.pos.z - SHELTER_HOUSE.out.z) < 0.01, JSON.stringify(back));
  await page.screenshot({ path: `${out}-3-return.png` });

  // 4. 앞뒤 바꾸기와 걸어 나오기
  await page.tap('#cam-left');
  await page.waitForFunction(() => window.__game.trail.dir === 1 && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  say('숲길에서 카메라 돌리기 버튼은 앞뒤를 바꾼다', (await state()).dir === 1);
  await page.tap('#cam-right');
  await page.waitForFunction(() => window.__game.trail.dir === -1 && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  n = trailNearest(back.pos.x, back.pos.z);
  steps = 0;
  while ((await state()).chasing && steps < 12) { n = await walkTo(Math.max(0, n.s - 6)); steps++; }
  await frames(20);
  const left = await state();
  say('마을 쪽으로 걸어 나오면 내려다보는 카메라로 돌아온다', !left.chasing && !left.on && left.pos.x > -14.5, JSON.stringify({ steps, ...left }));
  await page.screenshot({ path: `${out}-4-out.png` });

  // 걷는 쪽과 반대로 걸으면 카메라가 돌아선다
  await place(trailPoint(TRAIL_CHASE_S + 8).x, trailPoint(TRAIL_CHASE_S + 8).z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  const dir0 = (await state()).dir;
  await g(([x, z]) => window.__game.character.goTo(x, z), [trailPoint(TRAIL_CHASE_S + 8 - dir0 * 4).x, trailPoint(TRAIL_CHASE_S + 8 - dir0 * 4).z]);
  await untilStopped();
  await page.waitForFunction(() => !document.getElementById('scene').classList.contains('fading'));
  say('걷던 쪽과 반대로 걸어가면 카메라가 돌아서 뒤를 따른다', (await state()).dir === -dir0, JSON.stringify({ dir0, now: (await state()).dir }));

  // 5. 그만두기
  const near = trailPoint(TRAIL_LENGTH - 9);
  await place(near.x, near.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await tapHouse();
  await frames(6);
  const elsewhere = await g(() => { const p = window.__game.character.pos; return window.__game.view.screenPoint(p.x, p.z); });
  await tap(elsewhere.x, elsewhere.y + 40);
  await untilStopped();
  await frames(20);
  say('걷는 중 다른 곳을 누르면 쉼터로 가지 않는다', onVillage());
  await place(near.x, near.z);
  await frames(30);
  await tapHouse();
  await frames(6);
  await page.tap('#mode-build');
  await untilStopped();
  await frames(20);
  say('걷는 중 꾸미기로 바꾸면 쉼터로 가지 않는다', onVillage());
  await page.tap('#mode-walk');
  await place(near.x, near.z);
  await frames(30);
  await tapHouse();
  await frames(6);
  const c = await g(() => ({ x: innerWidth / 2, y: innerHeight / 2 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x - 40, y: c.y, id: 1 }, { x: c.x + 40, y: c.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c.x - 80, y: c.y, id: 1 }, { x: c.x + 80, y: c.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForURL(/\/shelter\.html\?from=forest$/, { timeout: 60000 }).catch(() => {});
  say('두 손가락 확대는 가던 길을 그만두지 않는다', atShelter());

  // 6. 저장 실패와 구경
  await open();
  const door = SHELTER_HOUSE.door;
  await place(door.x, door.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await g(() => {
    const original = Storage.prototype.setItem;
    window.__restoreSetItem = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'house-lab-web:save') throw new Error('가득 참');
      return original.call(this, key, value);
    };
  });
  await tapHouse();
  await frames(20);
  const failed = await toastText();
  const stay = (await state()).pos;
  say('집을 저장하지 못하면 쉼터로 가지 않고 알리며 제자리에 있다',
    onVillage() && failed.includes('저장하지 못했습니다') && Math.hypot(stay.x - door.x, stay.z - door.z) < 0.6, failed.slice(0, 30));
  await g(() => window.__restoreSetItem());

  const link = await g(async () => (await import('/src/share.js')).makeShareLink(window.__game.store.state, location.origin + '/'));
  await open('/' + new URL(link).hash);
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 20000 });
  const near2 = trailPoint(TRAIL_LENGTH - 4);
  await place(near2.x, near2.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await tapHouse();
  await frames(10);
  const guestText = await toastText();
  await untilStopped();
  await frames(20);
  say('친구 집을 구경하는 중에는 쉼터로 가지 않고 알린다', onVillage() && guestText.includes('구경하는 동안'), guestText.slice(0, 30));
}
