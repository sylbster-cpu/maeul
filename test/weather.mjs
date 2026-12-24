// 날씨와 물고기의 때(2026-12-23, 14단계)의 확인. 확인용 주소 ?hour= 와 ?weather= 로 때를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs '/?weather=rain&hour=13' <출력> 390 844 test/weather.mjs
// 1. 비가 오면 밖에 빗줄기가 보이고 빛이 조금 흐려진다. 밤에는 더 어둡히지 않는다. 집 안에는 비가 오지 않는다.
//    빗줄기는 화면 전체를 덮는다. 움직임 줄이기를 켠 기기(CALM=1)에서는 빗줄기를 그리지 않는다. 가벼운 품질에서는 빗줄기 수를 절반으로 줄인다
// 2. 수첩 낚시 칸이 지금 더 자주 낚이는 물고기를 알린다. 잡아 보지 못한 물고기는 이름을 밝히지 않는다
// 3. 같은 주사위라도 밤에는 메기가, 낮에는 잉어가 온다(실제 터치로 찌를 던져 본다)
const FISH_KEY = 'house-lab-web:fishing';
const NAMES = ['송사리', '붕어', '잉어', '메기', '망둥어', '고등어', '감성돔'];
const LOG = JSON.stringify({ format: 'fishing-log', version: 2, log: { catfish: { best: 61.5, first: '2026-12-20', count: 2 }, medaka: { best: 4.2, first: '2026-12-19', count: 5 }, porgy: { best: 41, first: '2026-12-21', count: 1 } } });

export default async function weatherTour(page, { out, logs }) {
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
  const visit = async (hour, weather, log) => {
    await g(([k, v]) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v)), [FISH_KEY, log]);
    await page.goto(`${base}/?hour=${hour}&weather=${weather}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
    await frames(6);
  };
  const at = (hour, weather) => g(([h, w]) => history.replaceState(null, '', `?hour=${h}&weather=${w}`), [hour, weather]);
  const living = () => g(() => { const l = window.__game.view.living; return { weather: l.weather, rain: l.rain, sun: l.sunPower, light: l.light.name, sky: getComputedStyle(document.documentElement).getPropertyValue('--sky-top-now').trim() }; });
  // 빗줄기 상자의 네 모서리(땅 위)가 화면의 어디에 놓이는가. 상자가 화면을 덮으면 왼쪽 모서리는 화면 왼쪽 밖, 위쪽 모서리는 화면 위쪽 밖…에 놓인다
  const rainCover = () => g(() => {
    const { view } = window.__game, f = view.living.rainFrame;
    if (!f) return null;
    const at = (u, v) => view.screenPoint(f.at.x + f.right.x * u + f.forward.x * v, f.at.z + f.right.z * u + f.forward.z * v);
    const c = { topLeft: at(-f.half, f.front), topRight: at(f.half, f.front), bottomLeft: at(-f.half, -f.back), bottomRight: at(f.half, -f.back) };
    const r = document.getElementById('scene')?.getBoundingClientRect?.() || { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    return { covers: c.topLeft.x <= r.left && c.bottomLeft.x <= r.left && c.topRight.x >= r.right && c.bottomRight.x >= r.right && c.topLeft.y <= r.top && c.topRight.y <= r.top && c.bottomLeft.y >= r.bottom && c.bottomRight.y >= r.bottom,
      corners: Object.fromEntries(Object.entries(c).map(([k, p]) => [k, [Math.round(p.x), Math.round(p.y)]])), screen: [innerWidth, innerHeight] };
  });
  // 화면의 빛과 날씨는 게임 시계로 5초마다 다시 본다. 그 날씨와 시간대가 될 때까지 기다린다
  const settle = (weather, light) => page.waitForFunction(([w, l]) => { const v = window.__game.view.living; return v.weather === w && v.light.name === l; }, [weather, light], { timeout: 90000 }).then(() => true, () => false);
  const calm = await g(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const screenOf = (x, z) => g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
  const groundTap = async (x, z) => {
    let p = await screenOf(x, z);
    for (let i = 0; i < 40; i++) { await frames(4); const q = await screenOf(x, z); const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5; p = q; if (still) break; }
    await tap(p.x, p.y);
  };

  // 1. 비
  await visit(13, 'rain', null);
  await frames(10);
  const wet = await living();
  say(calm ? '움직임 줄이기: 비가 와도 빗줄기는 그리지 않는다' : '비 오는 낮: 밖에 빗줄기가 보인다(80~300줄)', wet.weather === 'rain' && wet.light === 'day' && (calm ? wet.rain === 0 : wet.rain >= 80 && wet.rain <= 300), wet);
  await page.screenshot({ path: `${out}-1-rain.png` });
  if (!calm) {
    const cover = await rainCover();
    say('빗줄기 상자가 화면 전체를 덮는다(모서리까지 비가 온다)', !!cover && cover.covers, cover);
    await g(() => window.__game.view.setQuality('light')); await frames(4);
    const few = (await living()).rain;
    await g(() => window.__game.view.setQuality('standard')); await frames(4);
    say('가벼운 품질에서는 빗줄기를 절반으로 줄인다', few === Math.round(wet.rain / 2) && (await living()).rain === wet.rain, { 보통: wet.rain, 가벼움: few });
    await page.locator('#place-toggle').tap();
    const inside = await page.waitForFunction(() => window.__game.character.place !== 'yard' && window.__game.view.living.rain === 0, null, { timeout: 30000 }).then(() => true, () => false);
    say('집 안에는 비가 오지 않는다', inside, await living());
    await page.locator('#place-toggle').tap();
    const outside = await page.waitForFunction(() => window.__game.character.place === 'yard' && window.__game.view.living.rain >= 80, null, { timeout: 30000 }).then(() => true, () => false);
    say('밖으로 나오면 다시 비가 보인다', outside, await living());
  }
  await at(13, 'clear');
  const cleared = await settle('clear', 'day');
  const dry = await living();
  say('날이 개면 빗줄기가 사라지고 빛이 밝아지며 하늘빛이 달라진다', cleared && dry.rain === 0 && dry.sun > wet.sun * 1.1 && dry.sky !== wet.sky, { 비: wet, 맑음: dry });
  await at(22, 'clear');
  const nightOk = await settle('clear', 'night');
  const night = await living();
  await at(22, 'rain');
  const nightRainOk = await settle('rain', 'night');
  const nightRain = await living();
  say('밤에는 비가 와도 해를 더 줄이지 않는다', nightOk && nightRainOk && Math.abs(night.sun - nightRain.sun) < 1e-6 && (calm ? nightRain.rain === 0 : nightRain.rain >= 80), { 밤: night, 비오는밤: nightRain });
  await at(18.4, 'clear');
  const duskOk = await settle('clear', 'dusk');
  const dusk = await living();
  await at(18.4, 'rain');
  const duskRainOk = await settle('rain', 'dusk');
  const duskRain = await living();
  say('저녁에도 비가 해를 더 줄이지 않는다(밝기의 하한을 지킨다)', duskOk && duskRainOk && Math.abs(dusk.sun - duskRain.sun) < 1e-6, { 저녁: dusk.sun, 비오는저녁: duskRain.sun });
  await at(22, 'rain');
  await settle('rain', 'night');
  await page.screenshot({ path: `${out}-2-night-rain.png` });

  // 2. 수첩 낚시 칸
  const openFish = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g(() => document.getElementById('log-tab-fish').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-fish').tap(); await frames(3); }
  };
  const close = async () => { await page.locator('#fish-close').tap(); await frames(3); };
  const fishLook = () => g(() => {
    const d = document.querySelector('#fish-layer .share-panel'), r = d.getBoundingClientRect(), now = document.getElementById('fish-now');
    return { now: now.textContent, shown: now.getClientRects().length > 0, font: parseFloat(getComputedStyle(now).fontSize), text: d.innerText,
      rows: [...document.querySelectorAll('#fish-list li')].map((li) => li.querySelector('small')?.textContent || ''),
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, sideways: d.scrollWidth > d.clientWidth + 1 };
  });
  await openFish();
  let v = await fishLook();
  say('빈 기록, 비 오는 밤: 잡아 보지 못한 물고기의 이름을 적지 않는다', v.now === '지금은 비 오는 밤입니다. 연못에서는 아직 잡아 보지 못한 물고기가 더 자주 낚입니다. 바다에서는 아직 잡아 보지 못한 물고기가 더 자주 낚입니다.' && NAMES.every((n) => !v.text.includes(n)), v.now);
  say('한 마리도 잡지 않았으면 그 글을 감춘다(이름을 모르는 물고기 이야기만 되풀이된다)', !v.shown, v.now);
  await close();
  await visit(22, 'clear', LOG);
  await openFish();
  v = await fishLook();
  say('잡아 본 메기는 이름으로 알린다(맑은 밤에는 바다에 더 자주 낚이는 물고기가 없다)', v.now === '지금은 밤입니다. 연못에서는 메기가 더 자주 낚입니다.', v.now);
  say('알림 글이 보이고 창이 화면 안에 있으며 가로로 넘치지 않는다', v.shown && v.font >= 13 && v.inside && !v.sideways, { 글자: v.font, 안: v.inside, 넘침: v.sideways });
  say('잡아 본 물고기의 줄에 더 자주 낚이는 때가 적힌다', v.rows.length === 3 && v.rows.some((t) => t.includes('저녁과 밤, 그리고 비나 눈이 올 때 더 자주 낚입니다')) && v.rows.some((t) => t.includes('낮에 더 자주 낚입니다')) && v.rows.some((t) => t.includes('새벽과 저녁, 그리고 비나 눈이 올 때 더 자주 낚입니다')), v.rows);
  await page.screenshot({ path: `${out}-3-fish-night.png` });
  await close();
  await at(6.5, 'rain');
  await openFish();
  v = await fishLook();
  say('비 오는 새벽: 연못과 바다를 함께 알린다', v.now === '지금은 비 오는 새벽입니다. 연못에서는 메기, 아직 잡아 보지 못한 물고기가 더 자주 낚입니다. 바다에서는 감성돔이 더 자주 낚입니다.', v.now);
  await close();
  await at(12, 'clear');
  await openFish();
  v = await fishLook();
  say('맑은 낮: 송사리와 잡아 보지 못한 바다 물고기를 알린다', v.now === '지금은 낮입니다. 연못에서는 송사리가 더 자주 낚입니다. 바다에서는 아직 잡아 보지 못한 물고기가 더 자주 낚입니다.', v.now);
  await close();
  say('수첩을 보는 것으로 낚시 기록이 바뀌지 않는다', (await g((k) => localStorage.getItem(k), FISH_KEY)) === LOG);

  // 3. 같은 주사위, 다른 때의 찌 던지기. 오늘 잘 잡히는 물고기가 무엇이든 낮에는 잉어, 밤에는 메기가 오는 값을 규칙에서 골라 쓴다
  const roll = await g(async () => {
    const { rollFish, todaysFish, kstDay } = await import('./src/fishing.js');
    const favored = todaysFish(kstDay()), rs = [];
    for (let i = 0; i < 1000; i++) { const r = (i + 0.5) / 1000; if (rollFish(() => r, favored, 'pond', { phase: 'night', weather: 'clear' }) === 'catfish' && rollFish(() => r, favored, 'pond', { phase: 'day', weather: 'clear' }) === 'carp') rs.push(r); }
    return { favored, r: rs[Math.floor(rs.length / 2)], room: rs.length / 1000 };
  });
  say('낮에는 잉어, 밤에는 메기가 오는 주사위가 있다', typeof roll.r === 'number' && roll.room > 0.01, roll);
  const cast = async (hour, weather) => {
    await at(hour, weather);
    await g((r) => window.__game.fishing.setRandom(() => r), roll.r);
    // 물가로 옮긴 뒤 누른다. 집 앞에서는 가로 화면의 연못이 쟁반 아래에 든다(물가에 서면 가리지 않는다)
    await g(() => { const G = window.__game; G.character.setPlace('yard', 24.5, 18.5, 0); G.view.snapFocus(24.5, 18.5); });
    await groundTap(26.6, 18.2);
    const waiting = await page.waitForFunction(() => window.__game.fishing.phase === 'wait', null, { timeout: 60000, polling: 'raf' }).then(() => true, () => false);
    const fish = await g(() => window.__game.fishing.plan?.fish);
    const when = await g(() => window.__game.fishing.when);
    // 그만두고 다음 던지기를 준비한다
    await page.locator('#mode-build').tap(); await frames(3); await page.locator('#mode-walk').tap(); await frames(3);
    return { waiting, fish, when, idle: (await g(() => window.__game.fishing.phase)) === 'idle' };
  };
  const byNight = await cast(22, 'clear');
  say('밤에 던지면 같은 주사위에서 메기가 온다', byNight.waiting && byNight.fish === 'catfish' && byNight.when.phase === 'night' && byNight.idle, byNight);
  const byDay = await cast(12, 'clear');
  say('낮에 던지면 같은 주사위에서 잉어가 온다', byDay.waiting && byDay.fish === 'carp' && byDay.when.phase === 'day' && byDay.when.weather === 'clear', byDay);
  say('쪽 오류가 없다', errors.length === 0, errors);
}
