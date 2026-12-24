// 연못가 개구리, 빗소리, 때에 따라 달라지는 채집(2026-12-23, 14단계 둘째 묶음)의 확인. 확인용 주소 ?hour= 와 ?weather= 로 때를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/frogs.mjs
// 1. 비가 오면 개구리 세 마리가 연못가에 앉아 있다. 가까이 가면 물로 뛰어들고, 멀어지면 조금 뒤에 다시 나온다.
//    맑은 낮에는 없고, 맑은 밤에는 두 마리, 새벽에는 한 마리다. 움직임 줄이기(CALM=1)에서도 나오되 뛰는 모습 없이 사라진다
// 2. 소리를 켠 뒤(첫 조작) 개구리가 울고, 비가 오면 빗소리가 깔린다. 집 안에서는 작아지고 날이 개면 그친다
// 3. 수첩 채집 칸은 주워 본 것에만 더 많이 놓이는 때를 적는다
const GATHER_KEY = 'maeul:gathering';
const GATHER = JSON.stringify({ format: 'gather-log', version: 4, log: { mushroom: { best: 5.5, first: '2026-12-20', count: 3 }, pinecone: { best: 7, first: '2026-12-19', count: 2 } }, day: null, picked: [], spent: {}, made: {} });

export default async function frogTour(page, { out, logs }) {
  const calm = process.env.CALM === '1';
  const cdp = process.env.TOUCH === '1' ? await page.context().newCDPSession(page) : null;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const base = new URL(page.url()).origin;
  const tap = async (x, y) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
  };
  const at = (hour, weather) => g(([h, w]) => history.replaceState(null, '', `?hour=${h}&weather=${w}`), [hour, weather]);
  const frogs = () => g(() => window.__game.frogs.state);
  const sitting = (s) => s.frogs.filter((f) => f.state === 'sit').length;
  const put = (x, z) => g(([px, pz]) => { window.__game.character.teleport(px, pz); }, [x, z]);
  const look = (x, z) => g(([px, pz]) => window.__game.view.snapFocus(px, pz), [x, z]);
  const waitFrogs = (n, timeout = 150000) => page.waitForFunction((k) => { const s = window.__game.frogs.state; return s.want === k && s.frogs.filter((f) => f.state === 'sit').length === k && !s.frogs.some((f) => f.state === 'jump'); }, n, { timeout }).then(() => true, () => false);

  await g(([k, v]) => localStorage.setItem(k, v), [GATHER_KEY, GATHER]);
  await page.goto(`${base}/?hour=13&weather=rain`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await frames(6);

  // 1. 개구리
  const pond = await g(async () => (await import('./src/parts.js')).POND);
  await put(20.5, 12.5); await look(pond.x, pond.z); await frames(8);
  const wet = await frogs();
  say('비 오는 낮: 개구리 세 마리가 연못가에 앉아 있다', wet.want === 3 && sitting(wet) === 3 && wet.frogs.every((f) => f.visible), wet);
  const onBank = wet.frogs.every((f) => { const r = Math.hypot((f.x - pond.x) / pond.rx, (f.z - pond.z) / pond.rz); return r > 1.02 && r < 1.3; });
  say('앉는 자리는 물 밖의 연못가다', onBank, wet.frogs.map((f) => [f.x.toFixed(2), f.z.toFixed(2)]));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}-1-frogs-rain.png` });
  // 첫째 개구리 곁으로 간다: 그 한 마리만 물로 뛰어든다
  const first = wet.frogs[0], away = { x: first.x + (first.x - pond.x) * 0.35, z: first.z + (first.z - pond.z) * 0.35 };
  await put(away.x, away.z);
  // 보통 화면에서는 포물선을 그리며 뛴다(뛰는 동안 몸이 땅에서 뜬다). 움직임 줄이기에서는 뛰는 모습이 없다
  const air = await page.waitForFunction(() => { const f = window.__game.frogs.state.frogs[0]; return f.state === 'jump' && f.visible && f.y > 0.15; }, null, { timeout: 20000, polling: 'raf' }).then(() => true, () => false);
  say(calm ? '움직임 줄이기: 뛰어오르는 모습을 그리지 않는다' : '뛰어들 때 몸이 땅에서 뜬다', calm ? !air : air);
  const fled = await page.waitForFunction(() => { const s = window.__game.frogs.state; return s.frogs[0].state === 'away' && s.plops >= 1; }, null, { timeout: 60000 }).then(() => true, () => false);
  const after = await frogs();
  say('가까이 가면 그 개구리만 물로 뛰어든다', fled && !after.frogs[0].visible && after.frogs[1].state === 'sit' && after.frogs[2].state === 'sit', after);
  // 곁에 서 있는 동안에는 돌아오지 않고, 멀어지면 조금 뒤(게임 시계 10초)에 다시 나온다
  await put(20.5, 12.5);
  const back = await waitFrogs(3);
  say('멀어지면 조금 뒤에 다시 나와 앉는다', back, await frogs());

  await at(13, 'clear');
  const none = await waitFrogs(0);
  const dry = await frogs();
  say('맑은 낮에는 개구리가 없다(모두 물로 들어간다)', none && dry.frogs.every((f) => !f.visible), dry);
  say('때가 바뀌어 들어갈 때는 퐁 소리를 내지 않는다(놀라서 뛰어든 한 번뿐이다)', dry.plops === 4 && dry.splashes <= 1, { plops: dry.plops, splashes: dry.splashes });
  await at(22, 'clear');
  say('맑은 밤에는 두 마리가 나온다', await waitFrogs(2), await frogs());
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}-2-frogs-night.png` });
  await at(6, 'clear');
  say('새벽에는 한 마리가 나온다', await waitFrogs(1), await frogs());

  // 2. 소리. 첫 조작(땅을 누름) 뒤에 켜진다
  await at(22, 'rain');
  say('비 오는 밤에는 다시 세 마리가 나온다', await waitFrogs(3), await frogs());
  await look(20.5, 12.5); await frames(4);
  const spot = await g(() => window.__game.view.screenPoint(20.5, 14));
  await tap(spot.x, spot.y);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 30000 }).catch(() => {});
  const unlocked = await g(() => !!window.__game.audio.context);
  say('첫 조작 뒤에 소리가 켜진다', unlocked);
  const rainOn = await page.waitForFunction(() => { const r = window.__game.fishing.rainSound; return r && r.level === 1 && r.target > 0; }, null, { timeout: 30000 }).then(() => true, () => false);
  const loud = await g(() => window.__game.fishing.rainSound);
  say('비가 오면 밖에서 빗소리가 깔린다', rainOn, loud);
  const before = (await frogs()).croaks;
  await g(() => window.__game.frogs.croakSoon());
  const croaked = await page.waitForFunction((n) => window.__game.frogs.state.croaks > n, before, { timeout: 30000 }).then(() => true, () => false);
  say('연못 가까이에서 개구리가 운다', croaked, await frogs());
  await page.locator('#place-toggle').tap();
  const inside = await page.waitForFunction(() => { const r = window.__game.fishing.rainSound; return window.__game.character.place !== 'yard' && r.level > 0 && r.level < 0.5; }, null, { timeout: 30000 }).then(() => true, () => false);
  const soft = await g(() => window.__game.fishing.rainSound);
  say('집 안에서는 빗소리가 작아진다', inside && soft.target < loud.target, { 밖: loud, 안: soft });
  const insideCroaks = (await frogs()).croaks;
  await g(() => window.__game.frogs.croakSoon()); await frames(20);
  say('집 안에서는 개구리 울음이 들리지 않는다', (await frogs()).croaks === insideCroaks);
  await page.locator('#place-toggle').tap();
  await page.waitForFunction(() => window.__game.character.place === 'yard', null, { timeout: 30000 }).catch(() => {});
  // 화면을 숨기면 소리 상자가 멈추고 돌아오면 다시 켜진다(빗소리가 숨긴 동안 이어지지 않는다)
  const hide = (hidden) => g((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await hide(true);
  const paused = await page.waitForFunction(() => window.__game.audio.context.state === 'suspended', null, { timeout: 10000 }).then(() => true, () => false);
  await hide(false);
  const resumed = await page.waitForFunction(() => window.__game.audio.context.state === 'running', null, { timeout: 10000 }).then(() => true, () => false);
  await g(() => { delete document.hidden; });
  say('화면을 숨기면 소리가 멈추고 돌아오면 다시 켜진다', paused && resumed, { paused, resumed });
  await at(22, 'clear');
  const stopped = await page.waitForFunction(() => { const r = window.__game.fishing.rainSound; return r.level === 0 && r.target === 0; }, null, { timeout: 30000 }).then(() => true, () => false);
  say('날이 개면 빗소리가 그친다', stopped, await g(() => window.__game.fishing.rainSound));

  // 3. 수첩 채집 칸
  await page.locator('#fish-log').tap();
  await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
  if (await g(() => document.getElementById('log-tab-gather').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-gather').tap(); await frames(3); }
  const rows = await g(() => [...document.querySelectorAll('#gather-list li')].map((li) => ({ kind: li.dataset.kind, when: li.querySelector('small[data-when]')?.textContent || '', wide: li.scrollWidth - li.clientWidth })));
  say('주워 본 작은 버섯에는 더 많이 놓이는 때가 적히고, 때를 가리지 않는 솔방울과 줍지 않은 깃털에는 없다',
    rows.length === 2 && rows.find((r) => r.kind === 'mushroom')?.when === '이른 아침과 비나 눈이 올 때 더 많이 놓입니다' && rows.find((r) => r.kind === 'pinecone')?.when === '' && rows.every((r) => r.wide <= 0), rows);
  await page.screenshot({ path: `${out}-3-gather-log.png` });
  await page.locator('#fish-close').tap(); await frames(3);

  if (calm) {
    // 움직임 줄이기: 가까이 가면 뛰는 모습 없이 바로 사라진다
    await at(13, 'rain'); await put(20.5, 12.5);
    const ready = await waitFrogs(3);
    const f = (await frogs()).frogs[1];
    await put(f.x + (f.x - pond.x) * 0.35, f.z + (f.z - pond.z) * 0.35); await frames(3);
    const s = await frogs();
    say('움직임 줄이기: 뛰는 모습 없이 사라진다', ready && f.state === 'sit' && f.visible && !s.frogs[1].visible && s.frogs[1].state !== 'sit', { 전: f, 뒤: s.frogs[1] });
  }
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
