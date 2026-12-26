// 숲의 다람쥐(2026-12-23, 14단계)의 확인. 확인용 주소 ?hour= 와 ?weather= 로 때를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/squirrels.mjs
// 맑은 낮에는 두 마리가 숲의 나무 밑에 나와 있다. 가까이 가면 나무로 달려가 줄기를 타고 올라가고, 멀어지면 조금 뒤에 다시 나온다.
// 비가 오거나 밤이면 없고, 새벽과 저녁에는 한 마리다. 움직임 줄이기(CALM=1)에서는 달리는 모습 없이 사라진다.
// 다람쥐는 누름을 가로채지 않는다(다람쥐를 눌러도 그곳으로 걸어간다).
// 세 자리 가운데 어디에 나오는지는 날마다 다르다. 이 시험은 오늘의 차례(state.ranks)를 읽어서 본다
export default async function squirrelTour(page, { out, logs }) {
  const calm = process.env.CALM === '1';
  const cdp = process.env.TOUCH === '1' ? await page.context().newCDPSession(page) : null;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const tap = async (x, y) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
  };
  const at = (hour, weather) => g(([h, w]) => history.replaceState(null, '', `?hour=${h}&weather=${w}`), [hour, weather]);
  const look = () => g(() => window.__game.squirrels.state);
  const put = (x, z) => g(([px, pz]) => { window.__game.character.teleport(px, pz); window.__game.view.snapFocus(px, pz); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  // 나와 있어야 하는 수가 n 이고, 차례가 n 보다 작은 자리에만 앉아 있고, 드나드는 중인 다람쥐가 없을 때까지 기다린다
  const waitFor = (n, timeout = 150000) => page.waitForFunction((k) => { const s = window.__game.squirrels.state; return s.want === k && s.squirrels.every((c, i) => c.state === (s.ranks[i] < k ? 'sit' : 'away')); }, n, { timeout }).then(() => true, () => false);

  // 자동 시험은 낮 12시·맑음으로 열린다(tools/shot.mjs). 주민은 집 앞에서 시작한다
  const start = await look();
  const first = start.ranks.indexOf(0), second = start.ranks.indexOf(1), rest = start.ranks.indexOf(2);
  say('맑은 낮: 다람쥐 두 마리가 숲의 나무 밑에 나와 있고 한 자리는 비어 있다', start.want === 2 && [first, second].every((i) => start.squirrels[i].state === 'sit' && start.squirrels[i].visible) && start.squirrels[rest].state === 'away' && !start.squirrels[rest].visible, start);
  // 오늘 첫째 차례인 다람쥐의 남쪽 2.8칸에 선다(달아나는 거리 2칸 밖이다)
  const spot = start.squirrels[first];
  await put(spot.x, spot.z + 2.8); await frames(10); await page.waitForTimeout(400);
  const calmly = await look();
  say('2.8칸 떨어져 있으면 달아나지 않는다', calmly.squirrels[first].state === 'sit' && calmly.squirrels[second].state === 'sit' && calmly.runs === 0, calmly);
  await page.screenshot({ path: `${out}-1-squirrels.png` });
  // 다람쥐의 몸을 누른다. 다람쥐는 누름을 가로채지 않으므로 그쪽 땅으로 걸어가고, 가까워지면 다람쥐가 나무로 달아난다.
  // 달아나는 동안의 모습(보였는지, 얼마나 높이 올랐는지)을 화면마다 적어 둔다
  await g((i) => { window.__watch = new Promise((done) => { let high = 0, shown = false; const t0 = performance.now(); const step = () => { const c = window.__game.squirrels.state.squirrels[i]; if (c.state === 'jump' && c.visible) { shown = true; high = Math.max(high, c.y); } if (c.state === 'away' || performance.now() - t0 > 90000) return done({ high, shown, state: c.state }); requestAnimationFrame(step); }; step(); }); }, first);
  const p = await g(([x, z]) => window.__game.view.screenPoint(x, z, 0.3), [spot.x, spot.z]);
  await tap(p.x, p.y);
  const walking = await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 10000 }).then(() => true, () => false);
  say('다람쥐를 눌러도 그쪽으로 걸어간다(다람쥐가 누름을 가로채지 않는다)', walking, p);
  const seen = await g(() => window.__watch);
  say(calm ? '움직임 줄이기: 달리고 오르는 모습을 그리지 않고 바로 사라진다' : '가까이 가면 나무로 달려가 줄기를 타고 올라간다', seen.state === 'away' && (calm ? !seen.shown : seen.shown && seen.high > 0.6), seen);
  const after = await look();
  say('달아난 다람쥐는 보이지 않고, 다른 다람쥐는 그대로 있다', after.runs === 1 && !after.squirrels[first].visible && after.squirrels[second].state === 'sit', after);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 30000 }).catch(() => {});
  // 멀어지면 조금 뒤(게임 시계 12초)에 다시 나온다
  await put(12, 8);
  say('멀어지면 조금 뒤에 다시 나온다', await waitFor(2), await look());

  await at(22, 'clear');
  say('맑은 밤에는 다람쥐가 없다', (await waitFor(0)) && (await look()).squirrels.every((c) => !c.visible), await look());
  await at(6, 'clear');
  const dawn = await waitFor(1);
  say('새벽에는 오늘 첫째 차례인 자리에 한 마리가 나온다', dawn && (await look()).squirrels[first].state === 'sit', await look());
  await at(6, 'rain');
  say('비가 오면 다람쥐가 없다', (await waitFor(0)) && (await look()).squirrels.every((c) => !c.visible), await look());
  await at(13, 'clear');
  say('맑은 낮이 되면 다시 두 마리다', await waitFor(2), await look());
  // 같은 때 연못에는 개구리가 없다(낮의 숲과 밤의 연못이 서로 다르다)
  say('맑은 낮의 연못가에는 개구리가 없다', (await g(() => window.__game.frogs.state)).want === 0);
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
