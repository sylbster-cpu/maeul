// 숲길 전체 왕복 (2026-12-01, PR #58 GPT 검토 "전체 왕복에서 길 막힘·음악·시점 전환·모바일 가로 화면을 검증할 별도 한 번의 전체 동선").
// 숲 공터에서 쉼터 집까지 숲길 전체를 눌러 걸어 들어가 집으로 들어가고, 돌아와 숲길 전체를 눌러 걸어 나온다. 쉼터 화면은 가짜 쪽.
// 자세한 조작 검사는 test/trail.mjs 가 맡는다. 이 시험은 끊김 없이 한 바퀴를 도는지만 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 844 390 test/trail-walk.mjs   (가로 화면)
import { TRAIL, SHELTER_HOUSE } from '../src/parts.js';
import { trailPoint, trailNearest, TRAIL_LENGTH, TRAIL_CHASE_S } from '../src/forest.js';

export default async function trailWalk(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const origin = new URL(page.url()).origin;
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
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
  const state = () => g(() => ({ on: window.__game.trail.on, dir: window.__game.trail.dir, chasing: window.__game.view.chasing, pos: { ...window.__game.character.pos },
    music: window.__game.trailMusic.state.playing, pace: window.__game.character.pace }));
  const notFading = () => page.waitForFunction(() => !document.getElementById('scene').classList.contains('fading'));
  // 숲길의 s 자리를 눌러 걸어가 멈출 때까지. 걷는 동안 띠에서 가장 멀어진 거리도 잰다
  let worst = 0;
  const walkTo = async (s) => {
    await notFading();
    const p = trailPoint(s);
    const at = await settledPoint(p.x, p.z);
    await tap(at.x, at.y);
    const far = await g(([pts, half]) => new Promise((done) => {
      let d = 0, n = 0;
      const step = () => {
        const c = window.__game.character;
        // 화면 쪽에서 중심선까지의 거리를 잴 수 없으므로 점들 가운데 가장 가까운 것으로 어림한다
        let best = Infinity;
        for (const [x, z] of pts) best = Math.min(best, Math.hypot(c.pos.x - x, c.pos.z - z));
        d = Math.max(d, best);
        if ((c.walking || n < 3) && ++n < 4000) requestAnimationFrame(step); else done(d);
      };
      requestAnimationFrame(step);
    }), [Array.from({ length: Math.ceil(TRAIL_LENGTH / 0.25) + 1 }, (_, i) => { const q = trailPoint(i * 0.25); return [q.x, q.z]; }), TRAIL.half]);
    worst = Math.max(worst, far);
    const pos = (await state()).pos;
    return trailNearest(pos.x, pos.z);
  };
  await page.context().route(/\/shelter\.html/, (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>쉼터</title><script>window.__ready=true</script>',
  }));

  // 들어가기: 숲 공터에서 쉼터 집 문 앞까지 7칸씩 눌러 걷는다
  await g(() => { window.__game.character.setPlace('yard', -8.4, -3, 0); window.__game.view.snapFocus(-8.4, -3); });
  await frames(10);
  let n = trailNearest(-8.4, -3), steps = 0, musicOn = false, chaseOn = false;
  while (n.s < TRAIL_LENGTH - 3 && steps < 40) {
    const before = n.s;
    n = await walkTo(Math.min(TRAIL_LENGTH, n.s + 7));
    const st = await state();
    if (st.chasing && st.dir !== 1) { await page.tap('#cam-left'); await notFading(); } // 혹시 돌아섰으면 집 쪽을 보게
    musicOn ||= st.music && st.pace < 1;
    chaseOn ||= st.chasing;
    steps++;
    if (n.s < before + 0.5) break;
  }
  await page.screenshot({ path: `${out}-1-in.png` });
  say('가로 화면에서 숲 공터부터 쉼터 집 문 앞까지 눌러 걸어 들어간다', n.s >= TRAIL_LENGTH - 3, JSON.stringify({ s: +n.s.toFixed(1), steps }));
  say('들어가는 동안 뒤따르는 카메라와 숲길 음악, 느린 걸음이 켜진다', chaseOn && musicOn);
  const housePt = await settledPoint(SHELTER_HOUSE.x + SHELTER_HOUSE.w / 2, SHELTER_HOUSE.z, 1.5);
  await tap(housePt.x, housePt.y);
  await page.waitForURL(/\/shelter\.html\?from=forest$/, { timeout: 60000 }).catch(() => {});
  say('쉼터 집을 눌러 들어간다', /\/shelter\.html\?from=forest$/.test(page.url()), page.url());

  // 돌아와 걸어 나오기
  await page.goto(origin + '/');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await frames(10);
  let back = await state();
  n = trailNearest(back.pos.x, back.pos.z);
  steps = 0;
  while ((await state()).chasing && steps < 40) {
    const before = n.s;
    const st = await state();
    if (st.dir !== -1) { await page.tap('#cam-left'); await notFading(); }
    n = await walkTo(Math.max(0, n.s - 7));
    steps++;
    if (n.s > before - 0.5) break;
  }
  await frames(20);
  back = await state();
  await page.screenshot({ path: `${out}-2-out.png` });
  say('돌아와서 쉼터 집 앞부터 숲길 어귀 밖까지 눌러 걸어 나오고, 내려다보는 카메라와 원래 걸음으로 돌아오며 음악이 멈춘다',
    !back.chasing && !back.on && back.pace === 1 && !back.music && n.s < TRAIL_CHASE_S, JSON.stringify({ s: +n.s.toFixed(1), steps, ...back }));
  say('왕복하는 동안 숲길 띠 밖으로 나가지 않는다', worst <= TRAIL.walk + 0.05, worst.toFixed(2));
}
