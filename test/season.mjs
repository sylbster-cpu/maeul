// 계절(14단계, 2026-12-23): 계절에 따라 풍경의 빛깔이 바뀌고, 겨울에는 비 대신 눈이 오며, 수첩의 발자취 칸이 계절과 맞은 계절을 알린다.
// 실행: node tools/serve.mjs 를 띄워 두고
//   TOUCH=1 node tools/shot.mjs / shots/season 390 844 test/season.mjs
// 자동 시험은 여름으로 열린다(tools/shot.mjs 의 window.__when.season). 여름의 빛깔은 계절이 생기기 전 그대로다.
// 계절은 그 값을 바꿔 가며 본다. 주소의 ?season= 은 확인용이라 풍경만 바꾸고 기록에는 적지 않는다(그것도 본다).
import { SEASON_KEY, seasonColor, kstDayText, FEATHER_ON_SNOW, dimGround } from '../src/season.js';
import { SNOW_SIZE } from '../src/snow-art.js';

export default async function seasonTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  const lum = (n) => 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  const red = (n) => ((n >> 16) & 255) > ((n >> 8) & 255);
  // 쪽을 다시 열지 않고 자동 시험이 정해 둔 계절(과 주소)만 바꾼다. 화면은 빛을 다시 셈할 때(게임 시계 5초마다) 계절을 다시 읽는다
  const turn = async (search, season, forced = season) => {
    await g(([s, f]) => { window.__when.season = f; window.history.replaceState(null, '', window.location.pathname + s); }, [search, forced]);
    await page.waitForFunction((want) => window.__game.view.season === want, season, { timeout: 90000 }); // 게임 시계 5초(느린 CI 에서는 한 화면에 0.05초까지만 간다)
    await frames(4);
  };
  const look = () => g(() => {
    const { view, puddles, fishing, character } = window.__game, t = view.seasonTones, living = view.living;
    // 땅 위의 표시: 씨앗 주머니의 고리, 곤충의 고리, 숲에 놓인 깃털
    const seedRings = [], bugRings = [], feathers = [];
    view.outside.traverse((o) => {
      if (o.name === 'FarmSeed') seedRings.push(o.children[o.children.length - 1].material.color.getHex());
      if (typeof o.userData?.special === 'string' && o.userData.special.startsWith('life:bug:')) bugRings.push(o.children[1].material.color.getHex());
      if (o.userData?.kind === 'feather' && o.userData?.id) feathers.push(o.children[0].material.color.getHex());
    });
    return {
      mark: t.mark, seedRings, bugRings, feathers, snowFloor: view.forest.snowFloor, snowSize: view.snow.size,
      season: view.season, grass: t.grass, lawn: t.lawn, leaves: t.leaves, trail: view.trail.tones, trailSeason: view.trail.season, commons: view.commons.tones, commonsSeason: view.commons.season, forestSeason: view.forest.season,
      snow: view.snow.on, flakes: view.snow.count, rain: living.rain, weather: living.weather, drops: puddles.state.raining, rainSound: fishing.rainSound, place: character.place,
      toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent, stored: window.localStorage.getItem('maeul:seasons'),
    };
  });
  // 눈빛을 덮는 재질(꽃, 덤불, src/season-veil.js)마다 덮은 몫
  const veils = () => g(() => { const seen = new Set(); window.__game.view.outside.traverse((o) => { for (const m of [o.material].flat()) if (m?.userData?.veil) seen.add(m); }); return [...seen].map((m) => m.userData.veil.value[3]); });
  const open = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g(() => document.getElementById('log-tab-prints').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-prints').tap(); await frames(3); }
  };
  const close = async () => { await page.locator('#fish-close').tap(); await frames(3); };
  const prints = () => g(() => {
    const box = document.getElementById('log-prints'), d = document.querySelector('#fish-layer .share-panel'), text = (id) => { const e = box.querySelector('#' + id); return e && !e.hidden ? e.textContent : ''; };
    const lines = ['prints-now', 'prints-season', 'prints-met'].map((id) => box.querySelector('#' + id)).filter((e) => e && !e.hidden);
    return { now: text('prints-now'), season: text('prints-season'), met: text('prints-met'), problem: text('prints-problem'),
      order: [...box.children].filter((e) => !e.hidden).map((e) => e.id), tiny: lines.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 14).length,
      sideways: d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  // 기록에 적힌 날은 쪽의 시계로 정해진다. 시험이 한국 자정을 걸쳐 돌아도 맞도록 시작한 날과 지금의 날을 모두 받는다
  const began = kstDayText(new Date());
  const met = (stored) => { try { return JSON.parse(stored).met; } catch { return {}; } };
  const metIs = (stored, seasons) => { const m = met(stored), now = kstDayText(new Date()); return JSON.stringify(Object.keys(m)) === JSON.stringify(seasons) && Object.values(m).every((d) => d === began || d === now) && JSON.parse(stored).version === 1; };
  const dotted = (stored, season) => met(stored)[season].replaceAll('-', '.');
  const start = page.viewportSize();

  // 1. 여름(자동 시험이 정해 둔 계절): 계절이 생기기 전의 빛깔 그대로다
  await frames(10);
  const summer = await look();
  const base = await g(() => { const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return { grass: css('--scene-grass'), lawn: css('--scene-lawn') }; });
  say('자동 시험은 여름으로 열리고, 마당의 땅은 테마가 정한 빛깔 그대로다', summer.season === 'summer' && hex(summer.grass) === base.grass.toLowerCase() && hex(summer.lawn) === base.lawn.toLowerCase(), { season: summer.season, grass: hex(summer.grass), lawn: hex(summer.lawn), base });
  say('여름: 나무 잎은 계절이 생기기 전의 세 초록이고, 숲길과 초원도 바탕 빛깔이다', JSON.stringify([...new Set(summer.leaves)].sort()) === JSON.stringify([0x6b9a59, 0x88b66c, 0x548b60].sort()) && summer.trail.floor === 0x5c8250 && summer.commons.ground === 0xa6d279 && summer.trailSeason === 'summer' && summer.commonsSeason === 'summer' && summer.forestSeason === 'summer',
    { leaves: [...new Set(summer.leaves)].map(hex), trail: hex(summer.trail.floor), commons: hex(summer.commons.ground) });
  say('여름: 눈이 오지 않는다', !summer.snow && summer.flakes === 0);
  say('여름: 땅 위의 표시(누른 자리, 씨앗 주머니와 곤충의 고리, 깃털)와 숲 바닥의 무늬가 그대로다', summer.mark === 0xffffff && summer.seedRings.length > 0 && summer.seedRings.every((c) => c === 0xfff2c4) && summer.bugRings.length === 4 && summer.bugRings.every((c) => c === 0xf5da89) && summer.feathers.every((c) => c === 0xe6e2cf) && summer.snowFloor === false,
    { mark: hex(summer.mark), seeds: summer.seedRings.map(hex), bugs: summer.bugRings.map(hex), feathers: summer.feathers.map(hex) });
  say('처음 연 마을은 지금의 계절을 말없이 적는다(이 브라우저에만)', metIs(summer.stored, ['summer']) && !summer.toast.includes('왔습니다'), { stored: summer.stored, toast: summer.toast });
  await page.screenshot({ path: `${out}-1-summer.png` });

  // 1-1. 확인용 주소(?season=)로 본 계절은 풍경만 바꾸고 기록에 적지 않으며 알리지도 않는다
  await turn('?season=spring', 'spring', 'summer');
  const preview = await look();
  say('확인용 주소로 본 계절은 풍경만 바꾼다(기록에 적지 않고 알리지 않는다)', preview.season === 'spring' && preview.leaves.some(red) && preview.stored === summer.stored && !preview.toast.includes('왔습니다'), { season: preview.season, stored: preview.stored, toast: preview.toast });

  // 2. 가을: 단풍이 들고 땅이 누레진다. 새 계절을 맞았다고 알린다
  const dim = dimGround(summer.grass); // 어두운 테마(SCHEME=dark): 마당 땅은 계절의 빛깔을 낮춰 넣는다(겨울에도 어둑하다)
  await turn('', 'autumn');
  const autumn = await look();
  say('가을: 나무 잎이 모두 붉거나 누런 단풍이고 그루마다 빛깔이 섞인다', autumn.leaves.every(red) && new Set(autumn.leaves).size >= 3 && red(autumn.trail.leaf) && red(autumn.commons.leaf), { leaves: [...new Set(autumn.leaves)].map(hex), trail: hex(autumn.trail.leaf), commons: hex(autumn.commons.leaf) });
  say('가을: 마당과 숲길, 초원의 땅이 여름과 다른 빛깔이다', autumn.grass !== summer.grass && autumn.lawn !== summer.lawn && autumn.trail.floor !== summer.trail.floor && autumn.commons.ground !== summer.commons.ground && (dim ? lum(autumn.grass) < 130 : autumn.grass === seasonColor('ground', summer.grass, 'autumn')),
    { grass: hex(autumn.grass), want: hex(seasonColor('ground', summer.grass, 'autumn')) });
  say('가을: 숲길, 초원, 숲, 연못가가 모두 같은 계절을 따른다', autumn.trailSeason === 'autumn' && autumn.commonsSeason === 'autumn' && autumn.forestSeason === 'autumn' && await g(() => window.__game.pondSeason?.() ?? null) === 'autumn');
  say('새 계절을 맞으면 알리고 처음 맞은 날을 적는다', autumn.toast === '마을에 가을이 왔습니다' && metIs(autumn.stored, ['summer', 'autumn']), { toast: autumn.toast, stored: autumn.stored });
  await page.screenshot({ path: `${out}-2-autumn.png` });

  // 3. 겨울: 눈 덮인 땅, 비 올 토막에는 빗줄기 대신 눈
  const bare = await veils(); await turn('', 'winter'); const covered = await veils();
  say('겨울에만 꽃과 덤불에 눈빛을 덮는다', bare.length >= 6 && bare.every((k) => k === 0) && covered.length === bare.length && covered.every((k) => k > 0.5), { bare, covered });
  const winter = await look();
  say(dim ? '겨울(어두운 테마): 마당 땅은 여름보다 밝되 어둑하게 남고, 숲길과 초원은 눈빛이며 나무에 눈이 얹힌다' : '겨울: 땅이 눈빛으로 밝고 나무에 눈이 얹힌다', (dim ? [winter.grass, winter.lawn].every((c, n) => lum(c) < 190 && lum(c) > lum([summer.grass, summer.lawn][n]) + 30) : lum(winter.grass) > 225 && lum(winter.lawn) > 225) && lum(winter.trail.floor) > 215 && lum(winter.commons.ground) > 225 && winter.leaves.every((c) => lum(c) > 180),
    { grass: hex(winter.grass), trail: hex(winter.trail.floor), commons: hex(winter.commons.ground), leaf: hex(winter.leaves[0]) });
  say('겨울의 맑은 때에는 눈이 오지 않는다', !winter.snow && winter.rain === 0);
  // 눈 덮인 땅에서는 밝은 표시가 묻힌다. 짙은 빛깔로 바뀌고, 숲 바닥은 눈빛 무늬로 갈아 끼운다(초록 무늬에 흰빛을 곱하면 흙빛 자리가 분홍이 된다)
  say(`겨울: 누른 자리와 씨앗 주머니·곤충의 고리가 짙은 빛깔이고, 숲에 놓인 깃털(오늘 ${winter.feathers.length}개)이 눈 위에서 보이는 빛깔이다`, lum(winter.mark) < 120 && winter.seedRings.every((c) => lum(c) < 160) && winter.bugRings.every((c) => lum(c) < 160) && winter.feathers.every((c) => c === FEATHER_ON_SNOW),
    { mark: hex(winter.mark), seeds: [...new Set(winter.seedRings)].map(hex), bugs: [...new Set(winter.bugRings)].map(hex), feathers: winter.feathers.map(hex) });
  say('겨울: 숲 바닥에 눈빛 무늬가 끼워진다', winter.snowFloor === true);
  const drift = () => g(() => { let on = null; window.__game.view.scene.traverse((o) => { if (o.name === 'plaza-snow') on = o.visible; }); return on; });
  say('겨울: 광장의 돌바닥에 눈이 쌓인다', await drift() === true);
  await g(() => window.history.replaceState(null, '', window.location.pathname + '?weather=rain'));
  await page.waitForFunction(() => window.__game.view.snow.on, null, { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => window.__game.puddles.state.target > 0, null, { timeout: 15000 }).catch(() => {});
  await frames(6);
  const snowy = await look();
  const reduced = await g(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduced) say('움직임 줄이기: 겨울의 비 올 토막에도 눈송이와 빗줄기를 그리지 않는다', !snowy.snow && snowy.flakes === 0 && snowy.rain === 0, { snow: snowy.snow, rain: snowy.rain });
  else say('겨울의 비 올 토막: 빗줄기 대신 눈송이가 내린다', snowy.weather === 'rain' && snowy.snow && snowy.flakes >= 40 && snowy.rain === 0 && snowy.snowSize === SNOW_SIZE, { weather: snowy.weather, snow: snowy.snow, flakes: snowy.flakes, rain: snowy.rain, size: snowy.snowSize });
  say('눈이 오는 때에는 웅덩이에 빗방울 물결이 없고 빗소리도 나지 않는다', snowy.drops === false && !(snowy.rainSound?.target > 0), { drops: snowy.drops, rainSound: snowy.rainSound });
  await page.screenshot({ path: `${out}-3-winter.png` });
  await open();
  let p = await prints();
  say('수첩: 겨울의 비 올 토막은 눈이 온다고 적고, 계절과 맞은 계절을 알린다', p.now.startsWith('지금은 눈 오는 낮입니다.') && p.now.endsWith('길에 눈 녹은 물이 고였습니다.') && p.season === '계절은 겨울입니다.' && p.met === `이 마을에서 맞은 계절: ${['summer', 'autumn', 'winter'].map((s) => `${{ summer: '여름', autumn: '가을', winter: '겨울' }[s]}(${dotted(snowy.stored, s)})`).join(', ')}`, p);
  say('수첩의 계절 글은 14px 이상이고 창이 옆으로 밀리지 않으며, 지금의 모습 바로 아래에 계절이 온다', p.tiny === 0 && !p.sideways && p.order.indexOf('prints-season') === p.order.indexOf('prints-now') + 1 && !p.problem, { order: p.order, tiny: p.tiny, sideways: p.sideways });
  await page.screenshot({ path: `${out}-4-prints.png` });
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    const q = await prints();
    say(`${width}×${height}: 수첩의 계절 글이 창 안에 들어가고 옆으로 밀리지 않는다`, !q.sideways && q.tiny === 0 && q.season && q.met, { sideways: q.sideways, tiny: q.tiny });
  }
  await page.setViewportSize(start); await frames(4);
  const insect = await g(async () => { document.getElementById('log-tab-insect').click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.querySelector('#log-insect .bug-now')?.textContent || ''; });
  const fish = await g(async () => { document.getElementById('log-tab-fish').click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return document.getElementById('fish-now')?.textContent || ''; });
  say('수첩의 곤충 칸과 낚시 칸도 눈이 온다고 적는다', insect.startsWith('지금은 눈 오는 낮입니다.') && fish.startsWith('지금(눈 오는 낮)'), { insect: insect.slice(0, 24), fish: fish.slice(0, 24) });
  await close();

  // 4. 봄: 꽃나무가 섞이고, 비는 다시 빗줄기다
  await turn('?weather=rain', 'spring');
  await page.waitForFunction(() => !window.__game.view.snow.on, null, { timeout: 15000 }).catch(() => {});
  await frames(6);
  const spring = await look();
  const pink = spring.leaves.filter(red).length;
  say('봄: 마당 나무 스무 그루 가운데 셋에 하나쯤이 꽃나무다', pink >= 5 && pink <= 8 && spring.leaves.length === 20, { pink, trees: spring.leaves.length });
  if (reduced) say('움직임 줄이기: 봄비에도 빗줄기를 그리지 않는다', !spring.snow && spring.rain === 0);
  else say('봄의 비는 눈이 아니라 빗줄기다', !spring.snow && spring.rain > 0, { snow: spring.snow, rain: spring.rain });
  await page.screenshot({ path: `${out}-5-spring.png` });

  // 5. 네 계절을 모두 맞은 기록. 여름으로 돌아오면 처음의 빛깔과 표시로 온전히 돌아온다
  // 깃털은 빛깔만 본다: 놓이는 수가 세 시간마다 바뀌어, 시험이 그 경계(한국 시각 12시 등)에 걸치면 수가 달라진다(2026-12-24 main 검사가 이 때문에 한 번 실패했다)
  say('네 계절을 모두 맞은 기록이 계절의 차례로 적힌다', metIs(spring.stored, ['spring', 'summer', 'autumn', 'winter']), spring.stored);
  const kept = spring.stored;
  await turn('', 'summer');
  { const back = await veils(); say('여름으로 돌아오면 눈빛을 걷는다', back.length >= 6 && back.every((k) => k === 0), back); }
  const back = await look(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), tones = (v) => [v.grass, v.lawn, v.leaves, v.trail, v.commons, v.mark, v.seedRings, v.bugRings, v.snowFloor, v.feathers.every((c) => c === 0xe6e2cf)];
  say('여름으로 돌아오면 땅, 잎, 숲길, 초원, 표시가 처음과 같고 다시 알리지 않는다', same(tones(back), tones(summer)) && back.stored === kept && !back.toast.includes('왔습니다'), { season: back.season, toast: back.toast });
  say('여름의 광장에는 눈이 없다', await drift() === false);
  await page.goto(page.url().split('?')[0] + '?season=autumn', { waitUntil: 'domcontentloaded' }); await ready(); await frames(8);
  const again = await look();
  say('확인용 주소로 다시 열면 처음부터 그 계절의 빛깔이고, 알리지 않으며 기록이 그대로다', again.season === 'autumn' && again.leaves.every(red) && again.stored === kept && !again.toast.includes('왔습니다'), { season: again.season, toast: again.toast });

  // 6. 다시 온 사람이 새 계절에 열었을 때: 첫 화면이 나온 뒤에 알린다(열자마자 띄우면 화면이 나오기 전에 지나가거나 첫 안내에 덮인다)
  const root = page.url().split('?')[0];
  const watch = () => page.evaluate(() => new Promise((done) => {
    // 알림 칸의 글이 바뀔 때마다 적는다: 글, 그때 로딩 화면이 걷혔는가
    const el = document.getElementById('toast'), seen = [];
    const note = () => { if (!el.hidden && el.textContent && seen[seen.length - 1]?.text !== el.textContent) seen.push({ text: el.textContent, drawn: document.getElementById('loading').hidden, at: Math.round(performance.now()) }); };
    new MutationObserver(note).observe(el, { attributes: true, childList: true, characterData: true, subtree: true }); note();
    const t0 = performance.now(), tick = () => { if (seen.some((s) => s.text.includes('왔습니다')) || performance.now() - t0 > 20000) done(seen); else setTimeout(tick, 100); }; tick();
  }));
  const before = JSON.stringify({ version: 1, met: { winter: '2026-12-16' } });
  for (const [name, hinted] of [['안내를 이미 본 사람', true], ['첫 안내가 남은 사람', false]]) {
    await g(([k, v, seen]) => { window.localStorage.setItem(k, v); for (const h of ['maeul:guide-hint-seen', 'maeul:forest-hint-seen', 'maeul:commons-hint-seen']) { if (seen) window.localStorage.setItem(h, '1'); else window.localStorage.removeItem(h); } }, [SEASON_KEY, before, hinted]);
    await page.goto(root, { waitUntil: 'domcontentloaded' });
    const seen = await watch(); await ready();
    const news = seen.find((s) => s.text === '마을에 여름이 왔습니다'), at = seen.indexOf(news);
    const stored = await g((k) => window.localStorage.getItem(k), SEASON_KEY);
    if (hinted) say(`${name}: 앞 계절이 적힌 채 새 계절에 열면 첫 화면이 나온 뒤에 알린다`, !!news && news.drawn && at === 0 && JSON.stringify(Object.keys(met(stored))) === JSON.stringify(['summer', 'winter']) && met(stored).winter === '2026-12-16' && [began, kstDayText(new Date())].includes(met(stored).summer), { seen, stored });
    else say(`${name}: 첫 안내를 먼저 보이고, 그것이 지나간 뒤에 새 계절을 알린다`, !!news && at === 1 && seen[0].text.includes('「안내」') && news.at - seen[0].at >= 2600, seen);
  }

  // 7. 읽지 못하는 기록: 그대로 두고 쓰지 않으며, 수첩이 읽지 못했다고 알린다. 발자취의 요약은 그대로 보인다
  for (const [name, raw] of [['깨진 기록', '{깨짐'], ['더 새 판의 기록', '{"version":2,"met":{"winter":"2026-12-23"},"more":true}']]) {
    await g(([k, v]) => window.localStorage.setItem(k, v), [SEASON_KEY, raw]);
    await page.goto(root, { waitUntil: 'domcontentloaded' }); await ready(); await frames(8);
    await open();
    p = await prints();
    const left = await g((k) => ({ raw: window.localStorage.getItem(k), spare: Object.keys(window.localStorage).filter((x) => x.startsWith(k + ':')), summary: document.getElementById('prints-summary')?.hidden === false }), SEASON_KEY);
    say(`${name}: 원문을 그대로 두고 쓰지 않으며, 수첩이 계절 기록을 읽지 못했다고 알린다(계절 글과 발자취의 요약은 그대로)`, left.raw === raw && left.spare.length === 0 && p.problem === '저장된 계절 기록을 지금 읽지 못했습니다. 그 기록은 그대로 있고, 여기에는 읽은 것만 적었습니다.' && p.season === '계절은 여름입니다.' && !p.met && left.summary, { raw: left.raw, problem: p.problem, met: p.met, summary: left.summary });
    await close();
  }
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
