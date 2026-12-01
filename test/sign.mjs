// 숲 공터의 공동 쉼터 표지판 (2026-12-01 사용자 결정, 코드 Claude). 쉼터 화면은 가짜 쪽으로 대신 응답한다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/sign.mjs
// 1. 표지판에 처음 다가가면 누르는 법을 한 번만 알린다. 판과 기둥 사이를 누르면 표지판이고, 판 바로 위는 아니다
// 2. 카메라 네 방향 모두: 표지판을 누르면 곁까지 걸어가 shelter.html?from=sign 으로 간다.
//    내 집은 그 자리와 함께 저장되어, 마을로 돌아오면 표지판 곁에서 다시 걷는다
// 3. 걷는 중 다른 곳을 누르거나 꾸미기로 바꾸면 가지 않는다. 두 손가락 확대는 화면만 바꾸고 가던 길을 그만두지 않는다
// 4. 두 기둥과 판 밑은 지나가지 못한다
// 5. 집을 저장하지 못하면 가지 않고 알린다. 친구 집을 구경하는 중(#home=)이면 가지 않고 알린다
import { SHELTER_SIGN } from '../src/parts.js';

export default async function signTour(page, { out, logs }) {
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
    for (let i = 0; i < 40; i++) {
      await frames(4);
      const q = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    return p;
  };
  const tapSign = async () => { const p = await settledPoint(SHELTER_SIGN.x, SHELTER_SIGN.z, 1.55); await tap(p.x, p.y); };
  const toastText = () => g(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  // 주소의 # 만 바뀌면 같은 문서로 남으므로(공유 링크로 가기) 빈 쪽을 거쳐 새로 연다
  const open = async (path = '/') => {
    await page.goto('about:blank');
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    await page.waitForTimeout(200);
  };
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]);
  // 걸음이 멎을 때까지 (게임 시계가 느려 실제 시간으로 기다리지 않는다)
  const untilStopped = () => page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 });
  const onVillage = () => new URL(page.url()).pathname === '/';
  const stand = SHELTER_SIGN.stand;

  // 쉼터 화면 대신 아주 작은 쪽. 여기 닿았다는 것만 본다
  await page.context().route(/\/shelter\.html/, (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>쉼터</title><script>window.__ready=true</script>',
  }));

  // 1. 처음 다가가면 한 번만 알린다
  await open();
  await g(() => localStorage.removeItem('maeul:shelter-sign-seen'));
  await open();
  await place(stand.x + 0.6, stand.z + 0.4);
  await page.waitForFunction(() => document.getElementById('toast')?.textContent.includes('표지판을 누르면'), null, { timeout: 20000 }).catch(() => {});
  say('표지판에 처음 다가가면 누르는 법을 알린다', (await toastText()).includes('표지판을 누르면'));
  await open();
  await place(stand.x + 0.6, stand.z + 0.4);
  await frames(30);
  say('다시 열면 표지판 안내를 하지 않는다', !(await toastText()).includes('표지판을 누르면'));

  // 누르는 자리: 판과 기둥 사이는 표지판이고, 판 바로 위(너머에 보이는 땅)는 표지판이 아니다
  for (const [y, want, label] of [[1.55, true, '판을'], [0.5, true, '기둥 사이를'], [2.35, false, '판 바로 위를']]) {
    const p = await settledPoint(SHELTER_SIGN.x, SHELTER_SIGN.z, y);
    const hit = await g(([a, b]) => window.__game.view.pickFront(a, b), [p.x, p.y]);
    say(`${label} 누르면 표지판${want ? '이다' : '이 아니다'}`, (hit?.special === 'shelter') === want, JSON.stringify(hit));
  }

  // 2. 카메라 네 방향
  for (let turn = 0; turn < 4; turn++) {
    await open();
    for (let i = 0; i < turn; i++) await g(() => window.__game.view.rotateCamera(1));
    await place(-5, -3.1);
    await page.screenshot({ path: `${out}-turn${turn}.png` });
    await tapSign();
    const walking = await g(() => window.__game.character.walking);
    await page.waitForURL(/\/shelter\.html\?from=sign$/, { timeout: 60000 }).catch(() => {});
    const arrived = /\/shelter\.html\?from=sign$/.test(page.url());
    say(`카메라 ${turn}번 돌림: 표지판을 누르면 걸어가서 쉼터로 간다`, walking && arrived, page.url());
    if (turn === 0) {
      const saved = await g(() => JSON.parse(localStorage.getItem('house-lab-web:save') || 'null'));
      const near = saved?.pos && Math.hypot(saved.pos.x - SHELTER_SIGN.stand.x, saved.pos.z - SHELTER_SIGN.stand.z) < 0.7;
      say('떠나기 전에 내 집을 표지판 곁 자리와 함께 저장한다', saved?.place === 'yard' && !!near, JSON.stringify(saved?.pos));
      await open();
      const pos = await g(() => ({ ...window.__game.character.pos }));
      say('마을로 돌아오면 표지판 곁에서 다시 걷는다', Math.hypot(pos.x - stand.x, pos.z - stand.z) < 0.7, JSON.stringify(pos));
    }
  }

  // 3. 그만두기
  // 걷는 동안 카메라가 따라가므로 멈추기를 기다리지 않고 바로 누른다(어느 바닥이든 누르면 그만둔다)
  await open();
  await place(-1, -3.1);
  await tapSign();
  await frames(10);
  const elsewhere = await g(() => { const p = window.__game.character.pos; return window.__game.view.screenPoint(p.x + 1, p.z + 1.5); });
  await tap(elsewhere.x, elsewhere.y);
  await untilStopped();
  await frames(20);
  say('걷는 중 다른 곳을 누르면 쉼터로 가지 않는다', onVillage());

  await place(-1, -3.1);
  await tapSign();
  await frames(10);
  await page.tap('#mode-build');
  await untilStopped();
  await frames(20);
  say('걷는 중 꾸미기로 바꾸면 쉼터로 가지 않는다', onVillage());
  await page.tap('#mode-walk');

  await place(-4, -3.1);
  await tapSign();
  await frames(6);
  const c = await g(() => ({ x: innerWidth / 2, y: innerHeight / 2 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x - 40, y: c.y, id: 1 }, { x: c.x + 40, y: c.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c.x - 80, y: c.y, id: 1 }, { x: c.x + 80, y: c.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForURL(/\/shelter\.html\?from=sign$/, { timeout: 60000 }).catch(() => {});
  say('두 손가락 확대는 가던 길을 그만두지 않는다', /\/shelter\.html\?from=sign$/.test(page.url()));

  // 4. 기둥과 판 밑을 지나가지 못한다: 표지판 서쪽에서 동쪽 자리로 걸으면 둘러 간다
  await open();
  await place(SHELTER_SIGN.x - 0.8, SHELTER_SIGN.z);
  const crossing = await g(([sx, sz, half]) => new Promise((done) => {
    const ch = window.__game.character;
    ch.goTo(sx + 1, sz);
    let last = { ...ch.pos }, bad = null, n = 0;
    const step = () => {
      const p = ch.pos;
      // 판이 선 줄(x = sx)을 넘는 자리가 판 너비 안이면 지나간 것이다
      if ((last.x - sx) * (p.x - sx) < 0) {
        const z = last.z + (p.z - last.z) * (sx - last.x) / (p.x - last.x);
        if (Math.abs(z - sz) < half) bad = z;
      }
      last = { ...p };
      if (!ch.walking || ++n > 3000) { done({ bad, end: { ...p } }); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), [SHELTER_SIGN.x, SHELTER_SIGN.z, 0.82]);
  say('표지판 기둥과 판 밑은 지나가지 못하고 둘러 간다', crossing.bad === null && Math.hypot(crossing.end.x - SHELTER_SIGN.x - 1, crossing.end.z - SHELTER_SIGN.z) < 0.5, JSON.stringify(crossing));

  // 5. 저장 실패와 구경
  await place(stand.x, stand.z);
  await g(() => {
    const original = Storage.prototype.setItem;
    window.__restoreSetItem = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'house-lab-web:save') throw new Error('가득 참');
      return original.call(this, key, value);
    };
  });
  await tapSign();
  await frames(20);
  const failed = await toastText();
  say('집을 저장하지 못하면 쉼터로 가지 않고 알린다', onVillage() && failed.includes('저장하지 못했습니다'), failed.slice(0, 30));
  await g(() => window.__restoreSetItem());
  await page.screenshot({ path: `${out}-save-failed.png` });

  const link = await g(async () => (await import('/src/share.js')).makeShareLink(window.__game.store.state, location.origin + '/'));
  await open('/' + new URL(link).hash);
  // 구경은 방 안에서 시작한다. 마당으로 나간 뒤 표지판 곁에 선다
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 20000 });
  await page.waitForTimeout(300);
  await place(stand.x + 1.5, stand.z);
  await tapSign();
  await frames(10);
  const guestText = await toastText();
  await untilStopped();
  await frames(20);
  say('친구 집을 구경하는 중에는 쉼터로 가지 않고 알린다', onVillage() && guestText.includes('구경하는 동안'), guestText.slice(0, 30));
}
