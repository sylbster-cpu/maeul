// 계절(14단계, 2026-12-23): 계절에 따라 풍경의 빛깔이 바뀌고, 겨울에는 비 대신 눈이 오며, 수첩의 발자취 칸이 계절과 맞은 계절을 알린다.
// 실행: node tools/serve.mjs 를 띄워 두고
//   TOUCH=1 node tools/shot.mjs / shots/season 390 844 test/season.mjs
// 자동 시험은 여름으로 열린다(tools/shot.mjs). 여름의 빛깔은 계절이 생기기 전 그대로다. 주소의 ?season= 으로 계절을 바꿔 가며 본다.
import { SEASON_KEY, seasonColor, kstDayText } from '../src/season.js';

export default async function seasonTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  const lum = (n) => 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  const red = (n) => ((n >> 16) & 255) > ((n >> 8) & 255);
  // 쪽을 다시 열지 않고 주소만 바꾼다. 화면은 빛을 다시 셈할 때(게임 시계 5초마다) 계절을 다시 읽는다
  const turn = async (search, season) => {
    await g((s) => window.history.replaceState(null, '', window.location.pathname + s), search);
    await page.waitForFunction((want) => window.__game.view.season === want, season, { timeout: 30000 });
    await frames(4);
  };
  const look = () => g(() => {
    const { view, puddles, fishing, character } = window.__game, t = view.seasonTones, living = view.living;
    return {
      season: view.season, grass: t.grass, lawn: t.lawn, leaves: t.leaves, trail: view.trail.tones, trailSeason: view.trail.season, commons: view.commons.tones, commonsSeason: view.commons.season, forestSeason: view.forest.season,
      snow: view.snow.on, flakes: view.snow.count, rain: living.rain, weather: living.weather, drops: puddles.state.raining, rainSound: fishing.rainSound, place: character.place,
      toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent, stored: window.localStorage.getItem('maeul:seasons'),
    };
  });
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
  const today = kstDayText(new Date()), dotted = today.replaceAll('-', '.');
  const start = page.viewportSize();

  // 1. 여름(자동 시험이 정해 둔 계절): 계절이 생기기 전의 빛깔 그대로다
  await frames(10);
  const summer = await look();
  const base = await g(() => { const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return { grass: css('--scene-grass'), lawn: css('--scene-lawn') }; });
  say('자동 시험은 여름으로 열리고, 마당의 땅은 테마가 정한 빛깔 그대로다', summer.season === 'summer' && hex(summer.grass) === base.grass.toLowerCase() && hex(summer.lawn) === base.lawn.toLowerCase(), { season: summer.season, grass: hex(summer.grass), lawn: hex(summer.lawn), base });
  say('여름: 나무 잎은 세 가지 초록이고, 숲길과 초원도 바탕 빛깔이다', new Set(summer.leaves).size === 3 && summer.leaves.every((c) => !red(c)) && summer.trail.floor === 0x5c8250 && summer.commons.ground === 0xa6d279 && summer.trailSeason === 'summer' && summer.commonsSeason === 'summer' && summer.forestSeason === 'summer',
    { leaves: [...new Set(summer.leaves)].map(hex), trail: hex(summer.trail.floor), commons: hex(summer.commons.ground) });
  say('여름: 눈이 오지 않는다', !summer.snow && summer.flakes === 0);
  say('처음 연 마을은 지금의 계절을 말없이 적는다(이 브라우저에만)', summer.stored === JSON.stringify({ version: 1, met: { summer: today } }) && !summer.toast.includes('왔습니다'), { stored: summer.stored, toast: summer.toast });
  await page.screenshot({ path: `${out}-1-summer.png` });

  // 2. 가을: 단풍이 들고 땅이 누레진다. 새 계절을 맞았다고 알린다
  await turn('?season=autumn', 'autumn');
  const autumn = await look();
  say('가을: 나무 잎이 모두 붉거나 누런 단풍이고 그루마다 빛깔이 섞인다', autumn.leaves.every(red) && new Set(autumn.leaves).size >= 3 && red(autumn.trail.leaf) && red(autumn.commons.leaf), { leaves: [...new Set(autumn.leaves)].map(hex), trail: hex(autumn.trail.leaf), commons: hex(autumn.commons.leaf) });
  say('가을: 마당과 숲길, 초원의 땅이 여름과 다른 빛깔이다', autumn.grass !== summer.grass && autumn.lawn !== summer.lawn && autumn.trail.floor !== summer.trail.floor && autumn.commons.ground !== summer.commons.ground && autumn.grass === seasonColor('ground', summer.grass, 'autumn'),
    { grass: hex(autumn.grass), want: hex(seasonColor('ground', summer.grass, 'autumn')) });
  say('가을: 숲길, 초원, 숲, 연못가가 모두 같은 계절을 따른다', autumn.trailSeason === 'autumn' && autumn.commonsSeason === 'autumn' && autumn.forestSeason === 'autumn' && await g(() => window.__game.pondSeason?.() ?? null) === 'autumn');
  say('새 계절을 맞으면 알리고 처음 맞은 날을 적는다', autumn.toast === '마을에 가을이 왔습니다' && autumn.stored === JSON.stringify({ version: 1, met: { summer: today, autumn: today } }), { toast: autumn.toast, stored: autumn.stored });
  await page.screenshot({ path: `${out}-2-autumn.png` });

  // 3. 겨울: 눈 덮인 땅, 비 올 토막에는 빗줄기 대신 눈
  await turn('?season=winter', 'winter');
  const winter = await look();
  say('겨울: 땅이 눈빛으로 밝고 나무에 눈이 얹힌다', lum(winter.grass) > 225 && lum(winter.lawn) > 225 && lum(winter.trail.floor) > 215 && lum(winter.commons.ground) > 225 && winter.leaves.every((c) => lum(c) > 180),
    { grass: hex(winter.grass), trail: hex(winter.trail.floor), commons: hex(winter.commons.ground), leaf: hex(winter.leaves[0]) });
  say('겨울의 맑은 때에는 눈이 오지 않는다', !winter.snow && winter.rain === 0);
  await g(() => window.history.replaceState(null, '', window.location.pathname + '?season=winter&weather=rain'));
  await page.waitForFunction(() => window.__game.view.snow.on, null, { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => window.__game.puddles.state.target > 0, null, { timeout: 15000 }).catch(() => {});
  await frames(6);
  const snowy = await look();
  const reduced = await g(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduced) say('움직임 줄이기: 겨울의 비 올 토막에도 눈송이와 빗줄기를 그리지 않는다', !snowy.snow && snowy.flakes === 0 && snowy.rain === 0, { snow: snowy.snow, rain: snowy.rain });
  else say('겨울의 비 올 토막: 빗줄기 대신 눈송이가 내린다', snowy.weather === 'rain' && snowy.snow && snowy.flakes >= 40 && snowy.rain === 0, { weather: snowy.weather, snow: snowy.snow, flakes: snowy.flakes, rain: snowy.rain });
  say('눈이 오는 때에는 웅덩이에 빗방울 물결이 없고 빗소리도 나지 않는다', snowy.drops === false && !(snowy.rainSound?.target > 0), { drops: snowy.drops, rainSound: snowy.rainSound });
  await page.screenshot({ path: `${out}-3-winter.png` });
  await open();
  let p = await prints();
  say('수첩: 겨울의 비 올 토막은 눈이 온다고 적고, 계절과 맞은 계절을 알린다', p.now.startsWith('지금은 눈 오는 낮입니다.') && p.now.endsWith('길에 눈 녹은 물이 고였습니다.') && p.season === '계절은 겨울입니다.' && p.met === `이 마을에서 맞은 계절: 여름(${dotted}), 가을(${dotted}), 겨울(${dotted})`, p);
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
  say('수첩의 곤충 칸과 낚시 칸도 눈이 온다고 적는다', insect.startsWith('지금은 눈 오는 낮입니다.') && fish.startsWith('지금은 눈 오는 낮입니다.'), { insect: insect.slice(0, 24), fish: fish.slice(0, 24) });
  await close();

  // 4. 봄: 꽃나무가 섞이고, 비는 다시 빗줄기다
  await turn('?season=spring&weather=rain', 'spring');
  await page.waitForFunction(() => !window.__game.view.snow.on, null, { timeout: 15000 }).catch(() => {});
  await frames(6);
  const spring = await look();
  const pink = spring.leaves.filter(red).length;
  say('봄: 마당 나무 스무 그루 가운데 셋에 하나쯤이 꽃나무다', pink >= 5 && pink <= 8 && spring.leaves.length === 20, { pink, trees: spring.leaves.length });
  if (reduced) say('움직임 줄이기: 봄비에도 빗줄기를 그리지 않는다', !spring.snow && spring.rain === 0);
  else say('봄의 비는 눈이 아니라 빗줄기다', !spring.snow && spring.rain > 0, { snow: spring.snow, rain: spring.rain });
  await page.screenshot({ path: `${out}-5-spring.png` });

  // 5. 다시 열어도 맞은 계절이 남아 있고, 이미 맞은 계절은 다시 알리지 않는다
  const kept = JSON.stringify({ version: 1, met: { spring: today, summer: today, autumn: today, winter: today } });
  say('네 계절을 모두 맞은 기록이 계절의 차례로 적힌다', spring.stored === kept, spring.stored);
  await page.goto(page.url().split('?')[0] + '?season=autumn', { waitUntil: 'domcontentloaded' }); await ready(); await frames(8);
  const again = await look();
  say('다시 열면 처음부터 그 계절의 빛깔이고, 이미 맞은 계절은 다시 알리지 않으며 기록이 그대로다', again.season === 'autumn' && again.leaves.every(red) && again.stored === kept && !again.toast.includes('왔습니다'), { season: again.season, toast: again.toast });

  // 6. 읽지 못하는 기록: 그대로 두고 쓰지 않으며, 수첩이 읽지 못했다고 알린다
  for (const [name, raw] of [['깨진 기록', '{깨짐'], ['더 새 판의 기록', '{"version":2,"met":{"winter":"2026-12-23"},"more":true}']]) {
    await g(([k, v]) => window.localStorage.setItem(k, v), [SEASON_KEY, raw]);
    await page.goto(page.url().split('?')[0] + '?season=winter', { waitUntil: 'domcontentloaded' }); await ready(); await frames(8);
    await open();
    p = await prints();
    const left = await g((k) => ({ raw: window.localStorage.getItem(k), spare: Object.keys(window.localStorage).filter((x) => x.startsWith(k + ':')) }), SEASON_KEY);
    say(`${name}: 원문을 그대로 두고 쓰지 않으며, 수첩이 계절 기록을 읽지 못했다고 알린다(계절의 빛깔은 그대로 바뀐다)`, left.raw === raw && left.spare.length === 0 && p.problem.includes('계절') && p.season === '계절은 겨울입니다.' && !p.met && (await look()).season === 'winter', { raw: left.raw, problem: p.problem, met: p.met });
    await close();
  }
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
