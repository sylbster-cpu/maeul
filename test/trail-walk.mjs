// 숲길 전체 왕복 (2026-12-01, PR #58 GPT 검토 "전체 왕복에서 길 막힘·음악·시점 전환·모바일 가로 화면을 검증할 별도 한 번의 전체 동선").
// 숲 공터에서 쉼터 집까지 숲길 전체를 눌러 걸어 들어가 집으로 들어가고, 돌아와 숲길 전체를 눌러 걸어 나온다. 쉼터 화면은 가짜 쪽.
// 자세한 조작 검사는 test/trail.mjs 가 맡는다. 이 시험은 끊김 없이 한 바퀴를 도는지만 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 844 390 test/trail-walk.mjs   (가로 화면)
// 걸음마다 진행(숲길 s, 걸린 시간, 그린 화면 수)을 바로 찍는다. 시간 한도에 잘려도 느린 그리기인지 실제로 멈춘 것인지 가를 수 있다
// (게임 시계는 한 화면에 0.05초까지만 세므로 초당 20장 아래에서는 게임 시간도 느려진다, PR #58 GPT 검토)
import { TRAIL, SHELTER_HOUSE } from '../src/parts.js';
import { trailPoint, trailNearest, TRAIL_LENGTH, TRAIL_CHASE_S } from '../src/forest.js';

export default async function trailWalk(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const origin = new URL(page.url()).origin;
  // 가로로 눕힌 휴대폰에서도 조작법 판은 처음에 닫혀 있다. 전에는 너비(844)만 보아 열린 채 숲길 왼쪽 약 1/3을 가렸다
  // (GPT 재검토 PR #62, 2026-12-03). ☰ 메뉴의 "조작법"으로 열고 닫을 수 있다
  const helpOpen = () => g(() => !document.getElementById('help').hidden);
  const closedAtStart = !(await helpOpen());
  await page.tap('#menu-toggle');
  await page.tap('#help-toggle');
  const opened = await helpOpen();
  await page.tap('#help-close');
  say('가로 터치 화면에서는 조작법 판이 처음에 닫혀 있고, 메뉴로 열고 닫는다', closedAtStart && opened && !(await helpOpen()), JSON.stringify({ closedAtStart, opened }));
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  // 카메라가 거의 멈춘 뒤의 화면 자리. 느린 CI 에서 오래 걸리지 않게 1.5px 안이면 멈춘 것으로 본다(길 띠 안이면 충분하다)
  const settledPoint = async (x, z, y = 0) => {
    let p = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
    for (let i = 0; i < 25; i++) {
      await frames(3);
      const q = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 1.5;
      p = q;
      if (still) break;
    }
    return p;
  };
  const t0 = Date.now();
  const progress = (label, info) => console.log(`진행  ${label} ${JSON.stringify({ ...info, t: Math.round((Date.now() - t0) / 1000) })}`);
  const state = () => g(() => ({ on: window.__game.trail.on, dir: window.__game.trail.dir, chasing: window.__game.view.chasing, pos: { ...window.__game.character.pos },
    music: window.__game.trailMusic.state.playing, pace: window.__game.character.pace }));
  const notFading = () => page.waitForFunction(() => !document.getElementById('scene').classList.contains('fading'));
  // 사람처럼 화면에 보이는 길을 누른다. 원하는 자리가 화면 밖이면(굽은 길) 1칸씩 가까운 자리로 줄인다.
  // 위쪽 버튼 줄과 아래 막대에 걸리지 않는 곳만 본다
  const visibleTarget = async (s, st) => {
    const here = trailNearest(st.pos.x, st.pos.z).s, step = Math.sign(s - here) || 1;
    const size = await g(() => ({ w: innerWidth, h: innerHeight }));
    let at = null;
    for (let want = s; Math.abs(want - here) >= 1.5; want -= step) {
      const q = trailPoint(want);
      at = await settledPoint(q.x, q.z);
      if (at.x > 12 && at.x < size.w - 12 && at.y > 70 && at.y < size.h - 150) return at;
    }
    if (!at) { const q = trailPoint(s); at = await settledPoint(q.x, q.z); } // 1.5칸도 안 남았으면 그 자리를 그대로 누른다
    return at;
  };
  // 숲길의 s 자리를 눌러 걸어가 멈출 때까지. 걷는 동안 띠에서 가장 멀어진 거리와 그린 화면 수도 잰다
  let worst = 0;
  const line = Array.from({ length: Math.ceil(TRAIL_LENGTH / 0.25) + 1 }, (_, i) => { const q = trailPoint(i * 0.25); return [q.x, q.z]; });
  const walkTo = async (s, label) => {
    const started = Date.now();
    const from = trailNearest(...Object.values((await state()).pos));
    await notFading();
    const at = await visibleTarget(s, (await state()));
    await tap(at.x, at.y);
    const walked = await g((pts) => new Promise((done) => {
      let d = 0, n = 0;
      const step = () => {
        const c = window.__game.character;
        // 중심선 위의 촘촘한 점들 가운데 가장 가까운 것까지의 거리로 띠에서 벗어난 정도를 어림한다
        let best = Infinity;
        for (const [x, z] of pts) best = Math.min(best, Math.hypot(c.pos.x - x, c.pos.z - z));
        d = Math.max(d, best);
        if ((c.walking || n < 3) && ++n < 6000) requestAnimationFrame(step); else done({ d, frames: n });
      };
      requestAnimationFrame(step);
    }), line);
    worst = Math.max(worst, walked.d);
    const pos = (await state()).pos;
    const to = trailNearest(pos.x, pos.z);
    const secs = (Date.now() - started) / 1000;
    progress(label, { from: +from.s.toFixed(1), to: +to.s.toFixed(1), secs: +secs.toFixed(1), frames: walked.frames, fps: +(walked.frames / Math.max(0.1, secs)).toFixed(1) });
    return to;
  };
  await page.context().route(/\/shelter\.html/, (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>쉼터</title><script>window.__ready=true</script>',
  }));

  // 들어가기: 숲 공터에서 쉼터 집 몇 걸음 앞까지 7칸씩 눌러 걷는다(길 끝을 누르면 집이 눌려 먼저 들어가므로 2칸 앞에서 멈춘다)
  await g(() => { window.__game.character.setPlace('yard', -8.4, -3, 0); window.__game.view.snapFocus(-8.4, -3); });
  await frames(10);
  let n = trailNearest(-8.4, -3), steps = 0, musicOn = false, chaseOn = false;
  while (n.s < TRAIL_LENGTH - 3.5 && steps < 40) {
    const before = n.s;
    n = await walkTo(Math.min(TRAIL_LENGTH - 2, n.s + 7), `들어가기 ${steps + 1}`);
    const st = await state();
    if (st.chasing && st.dir !== 1) { await page.tap('#cam-left'); await notFading(); } // 혹시 돌아섰으면 집 쪽을 보게
    musicOn ||= st.music && st.pace < 1;
    chaseOn ||= st.chasing;
    steps++;
    if (n.s < before + 0.5) break;
  }
  await page.screenshot({ path: `${out}-1-in.png` });
  say('가로 화면에서 숲 공터부터 쉼터 집 앞까지 눌러 걸어 들어간다', n.s >= TRAIL_LENGTH - 3.5, JSON.stringify({ s: +n.s.toFixed(1), steps }));
  say('들어가는 동안 뒤따르는 카메라와 숲길 음악, 느린 걸음이 켜진다', chaseOn && musicOn);
  // 쉼터로 넘어간 것은 주소 이동 기록으로 본다(쉼터 화면이 뜨면 주소의 from=forest 를 지운다)
  const navigated = [];
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) navigated.push(f.url()); });
  const housePt = await settledPoint(SHELTER_HOUSE.x + SHELTER_HOUSE.w / 2, SHELTER_HOUSE.z, 1.5);
  await tap(housePt.x, housePt.y);
  // 실제 시간이 아니라 게임 상태로 기다린다. 걷는 중이거나 문으로 가는 중이면 계속 기다린다(최대 5분, trail.mjs 와 같은 까닭)
  const went = () => navigated.some((u) => /\/shelter\.html\?from=forest$/.test(u));
  for (const t0 = Date.now(); !went() && Date.now() - t0 < 300000;) {
    const st = await g(() => ({ walking: window.__game.character.walking, pending: window.__game.travel.pending })).catch(() => null);
    if (st && !st.walking && !st.pending) { await page.waitForURL(/\/shelter\.html/, { timeout: 10000 }).catch(() => {}); break; }
    await page.waitForTimeout(500);
  }
  if (went()) await page.waitForLoadState().catch(() => {});
  say('쉼터 집을 눌러 들어간다', went(), page.url());

  // 돌아와 걸어 나오기. 걷기 전에 돌아온 자리와 시점부터 확인한다(0번 걸어도 마지막 검사를 통과하는 일이 없게, GPT 검토)
  await page.goto(origin + '/');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await frames(10);
  let back = await state();
  say('쉼터에서 돌아오면 문에서 몇 걸음 나온 자리에서 마을 쪽을 보는 뒤따르는 카메라로 시작한다',
    back.chasing && back.dir === -1 && Math.hypot(back.pos.x - SHELTER_HOUSE.out.x, back.pos.z - SHELTER_HOUSE.out.z) < 0.01, JSON.stringify(back));
  n = trailNearest(back.pos.x, back.pos.z);
  const returnFrom = n.s;
  steps = 0;
  while ((await state()).chasing && steps < 40) {
    const before = n.s;
    const st = await state();
    if (st.dir !== -1) { await page.tap('#cam-left'); await notFading(); }
    n = await walkTo(Math.max(0, n.s - 7), `나오기 ${steps + 1}`);
    steps++;
    if (n.s > before - 0.5) break;
  }
  await frames(20);
  back = await state();
  await page.screenshot({ path: `${out}-2-out.png` });
  say('돌아와서 쉼터 집 앞부터 숲길 어귀 밖까지 눌러 걸어 나오고, 내려다보는 카메라와 원래 걸음으로 돌아오며 음악이 멈춘다',
    steps > 0 && returnFrom - n.s > TRAIL_LENGTH - 15 && !back.chasing && !back.on && back.pace === 1 && !back.music && n.s < TRAIL_CHASE_S,
    JSON.stringify({ from: +returnFrom.toFixed(1), s: +n.s.toFixed(1), steps, ...back }));
  say('왕복하는 동안 숲길 띠 밖으로 나가지 않는다', worst <= TRAIL.walk + 0.05, worst.toFixed(2));
}
