// 계절 잔치(19단계): 연주대에서 곡을 고르고, 주민이 모이고, 곡에 맞춰 북을 쳐 등불을 켜고, 그 계절 동안 광장에 남고, 수첩에서 다시 듣는다. 그만두면 적지 않는다.
//   TOUCH=1 node tools/shot.mjs / shots/festival 390 844 test/festival.mjs
import { FEST_KEY, FEST_SPOTS, FEST_STAGE, VILLAGE_TUNES, festOfDay, lampsFor, seasonOfFest } from '../src/festival.js';
import { MUSIC_KEY } from '../src/music-state.js';

const MINE = { title: '내가 지은 노래', notes: [[0, 1], [600, 3], [1200, 4], [1800, 2], [2400, 0]] }, IDS = ['0123456789abcdef', '1123456789abcdef', '2123456789abcdef'];
export default async function festivalTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const until = (fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout, polling: 60 }).then(() => true, () => false);
  const saved = () => g((k) => JSON.parse(window.localStorage.getItem(k)), FEST_KEY);
  const stand = () => g(() => { const G = window.__game; G.character.setPlace('yard', 8.5, -30.5, 0); G.view.snapFocus(8.5, -30.5); });
  const boxOf = (sel) => g((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; }, sel);
  const size = page.viewportSize(), fits = (b) => b.x >= 0 && b.y >= 0 && b.right <= size.width + 0.5 && b.bottom <= size.height + 0.5;
  // 박자에 맞춰 북을 친다. every: 몇 번째마다 치는가
  const drumming = (every) => g((n) => { const done = new Set(); clearInterval(window.__drummer); window.__drummer = setInterval(() => { const s = window.__game.festival.show, el = document.getElementById('fest-drum'); if (!s || !el) return; s.beats.forEach((b, i) => { if (done.has(i) || s.at < b - 30 || s.at > b + 200) return; done.add(i); if (i % n === 0) el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })); }); }, 12); }, every);
  await page.waitForFunction(() => window.__ready === true && !!window.__game, null, { timeout: 60000 });
  await g(([key, songs]) => { window.localStorage.removeItem('maeul:festival'); window.localStorage.setItem(key, JSON.stringify({ version: 1, songs })); }, [MUSIC_KEY, Object.fromEntries(IDS.map((id, i) => [id, { ...MINE, title: i ? `${MINE.title} ${i + 1}` : MINE.title, createdAt: 1000 - i }]))]);

  // 1. 곡 고르기
  await stand(); const open = '.life-actions:not([hidden]) [data-act=fest]';
  say('연주대 앞에 서면 연주하기와 잔치 열기가 나온다', await until((s) => !!document.querySelector(s), open) && await g(() => [...document.querySelectorAll('.life-actions:not([hidden]) button')].map((b) => b.textContent).join().includes('연주하기')));
  say('잔치를 열지 않은 광장에는 등불이 없다', await g(() => window.__game.view.outside.getObjectByName('Festival').visible === false));
  await page.locator(open).tap(); await page.locator('#fest-start').waitFor(); await page.waitForTimeout(350); await shot('pick');
  const no = festOfDay(await g(async () => (await import('/src/gathering.js')).kstSlot(new Date()).day)), season = seasonOfFest(no), list = await g(() => [...document.querySelectorAll('.fest-song')].map((b) => [b.dataset.song, b.querySelector('strong').textContent, b.getAttribute('aria-pressed')]));
  say('마을의 노래가 먼저 골라져 있고 보관함의 곡이 이어진다', JSON.stringify(list) === JSON.stringify([['village', VILLAGE_TUNES[season].title, 'true'], ...IDS.map((id, i) => [id, i ? `${MINE.title} ${i + 1}` : MINE.title, 'false'])]), list);
  const panel = await boxOf('#village-life-panel'), start = await boxOf('#fest-start'); say('창과 시작 단추가 화면 안에 있다', fits(panel) && fits(start), { panel, start });
  if (size.width === 390 && size.height === 844) say('창의 크기가 장터와 같다(374×580)', panel.w === 374 && panel.h === 580, panel);
  for (const id of IDS.slice(0, 2)) await page.locator(`[data-song="${id}"]`).tap();
  await page.locator(`[data-song="${IDS[2]}"]`).tap();
  say('넷째 곡은 고르지 않고 알린다', await g(() => document.querySelectorAll('.fest-song[aria-pressed=true]').length === 3 && /3곡까지/.test(document.querySelector('.market-note').textContent)));
  await page.locator('[data-song=village]').tap(); await page.locator(`[data-song="${IDS[1]}"]`).tap();
  await page.locator(`[data-song="${IDS[0]}"]`).tap(); say('고른 곡이 없으면 시작하지 못한다', await page.locator('#fest-start').isDisabled());
  await page.locator(`[data-song="${IDS[0]}"]`).tap();

  // 2. 도중에 그만두면 아무것도 적지 않는다
  await page.locator('#fest-start').tap(); await page.locator('#fest-drum').waitFor(); await page.waitForTimeout(500);
  const drum = await boxOf('#fest-drum'), quit = await boxOf('.life-panel[data-panel=drum] .life-close'); say('북과 그만두기가 화면 안에 있고 누르기 넉넉하다', fits(drum) && fits(quit) && drum.h >= 120 && quit.h >= 44, { drum, quit });
  say('북이 주인공 앞에 놓이고 꺼진 등불이 걸린다', await g(() => window.__game.view.outside.getObjectByName('FestivalDrum').visible && window.__game.view.outside.getObjectByName('Festival').visible));
  await page.locator('.life-panel[data-panel=drum] .life-close').tap();
  say('그만두면 북이 치워지고 기록이 없다', await until(() => !window.__game.festival.playing && !window.__game.view.outside.getObjectByName('FestivalDrum').visible) && await saved() === null && await until(() => !window.__game.view.outside.getObjectByName('Festival').visible));

  // 3. 끝까지: 박자마다 친다
  const play = async (every) => { await g(() => { const G = window.__game; G.character.setPlace('yard', 8.5, -28.7, 0); G.view.snapFocus(8.5, -28.7); }); await until((s) => !!document.querySelector(s), open); await page.locator(open).tap(); await page.locator('#fest-start').waitFor(); await page.waitForTimeout(250); await page.locator('#fest-start').tap(); await page.locator('#fest-drum').waitFor(); await drumming(every); };
  await play(1);
  // 마친 창이 뜨는 바로 그때부터 누르도록 미리 걸어 둔다(아래에서 결과를 본다)
  await g(() => { window.__through = new Promise((done) => {
    let from = 0, last = 0, taps = 0, slow = 0; const id = setInterval(() => {
      const b = document.getElementById('fest-again'), at = performance.now(); if (!b) { if (from) { clearInterval(id); done({ kept: false, taps, slow }); } return; }
      from ||= at; slow = Math.max(slow, last ? at - last : 0); last = at; if (at - from > 1200) { clearInterval(id); done({ kept: true, taps, slow }); return; }
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); b.click(); taps++;
    }, 60); setTimeout(() => { clearInterval(id); done({ kept: false, taps, slow }); }, 40000);
  }); });
  // 그림과 첫 음과 제목도 쪽 안에서 미리 지켜본다. 곡은 5초 남짓이라, 느린 기계에서는 시험이 물으러 오가는 사이에 지나간다(2026-12-26 CI)
  // 캔버스에 그려지는 것: 북 가죽, 북통, 길, 등불의 종이, 켜진 등불
  await g((title) => { window.__watch = new Promise((done) => {
    const c = document.getElementById('ui-canvas'), found = new Set(), from = performance.now(); let gap = null, titled = false, looked = 0;
    const look = () => { const el = document.getElementById('fest-drum'); if (!el) return; const k = c.width / c.getBoundingClientRect().width, o = c.getBoundingClientRect(), r = el.getBoundingClientRect(), d = c.getContext('2d').getImageData((r.left - o.left) * k, (r.top - o.top) * k, r.width * k, r.height * k).data;
      for (let i = 0; i < d.length; i += 4) { const h = (d[i] << 16 | d[i + 1] << 8 | d[i + 2]).toString(16); if (['f7ead0', 'a8562f', 'dfc79b', 'fffdf4', 'ffd980'].includes(h)) found.add(h); } };
    const id = setInterval(() => { const f = window.__game.festival, s = f.show, at = performance.now();
      if (s?.song === 0) { if (f.music.startsIn !== null) gap = Math.round(s.at + f.music.startsIn - s.beats[0]); titled ||= document.querySelector('.life-panel h2')?.textContent === `♪ ${title}`; }
      if (s && found.size < 5 && at - looked > 120) { look(); looked = performance.now(); }
      if (!s || at - from > 40000) { clearInterval(id); done({ found: [...found], gap, titled }); } }, 30);
  }); }, MINE.title);
  // 첫 등불이 닿기 한참 전에 친 북. 쪽 안에서 때를 보고 바로 친다(기다렸다 치면 느린 기계에서 박자에 걸린다)
  const early = await g(() => { const s = window.__game.festival.show; document.getElementById('fest-drum').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })); return { at: s.at, first: s.beats[0], hits: window.__game.festival.show.hits }; });
  say('박자에서 벗어난 북은 등불을 켜지 않는다', early.at < early.first - 300 && early.hits === 0, early);
  // 진짜 손가락으로 친다(누르는 자리가 막히면 닿지 않는다). 북을 치면 캔버스의 북 가죽이 밝아진다
  const drumAt = await boxOf('#fest-drum'), strikes = () => g(() => window.__game.festival.show.strikes), was = await strikes(); await page.touchscreen.tap(drumAt.x + drumAt.w / 2, drumAt.y + drumAt.h * 0.7);
  say('손가락으로 띠를 누르면 북을 친다', await until((n) => window.__game.festival.show?.strikes === n, was + 1, 15000));
  const plaza = await strikes(); await page.touchscreen.tap(size.width / 2, Math.min(drumAt.y - 90, size.height * 0.35)); say('광장을 눌러도 북을 친다', await until((n) => (window.__game.festival.show?.strikes ?? 0) > n, plaza, 15000));
  await until(() => window.__game.festival.show?.hits >= 2); await shot('drum');
  const me = await g(() => ({ ...window.__game.character.pos })); say('남쪽에서 열어도 연주대 앞 자리로 와서 북을 친다', Math.hypot(me.x - FEST_STAGE.x, me.z - FEST_STAGE.z) < 0.6, me);
  const spots = await g(() => window.__game.neighbors.people.map((p) => ({ who: p.who, shown: p.shown, x: p.pos.x, z: p.pos.z })));
  say('주민 셋이 모두 와 있거나 걸어오고 있다', spots.length === 3 && spots.every((p) => p.shown && Math.hypot(p.x - FEST_SPOTS[p.who].x, p.z - FEST_SPOTS[p.who].z) < 14), spots);
  // 곡이 끝난 줄 모르고 이어 치는 손가락. 마친 창이 뜨는 바로 그때부터 「한 번 더」 자리를 1.2초 동안 누른다(쪽 안에서 센다)
  const watch = await g(() => window.__watch);
  say('북과 다가오는 등불과 켜진 등불이 그려진다', watch.found.length === 5, watch.found);
  say('곡의 첫 음과 첫 등불이 같은 때다', watch.gap !== null && Math.abs(watch.gap) < 40, watch.gap);
  say('곡이 시작되면 제목이 보인다', watch.titled);
  const through = await g(() => window.__through);
  say('북을 이어 치던 손가락이 마친 창의 단추를 누르지 않는다', through.kept && through.taps >= 3, through); await page.waitForTimeout(700); await shot('end');
  const one = (await saved()).held[no];
  say('마치면 곡과 날과 등불이 적힌다', !!one && one.season === season && one.songs.length === 1 && one.songs[0].title === MINE.title && JSON.stringify(one.songs[0].notes) === JSON.stringify(MINE.notes) && one.lamps > lampsFor(0, 5), one);
  say('마친 창에 켠 등불의 수와 주민의 말이 있다', await g((n) => { const t = document.getElementById('village-life-panel').innerText; return t.includes(n === 12 ? '모두 켰습니다' : `${n}개를 켰습니다`) && /(단이|해솔|보름) “/.test(t); }, one.lamps));
  say('곡 소리를 냈다', await g(() => window.__game.festival.music.played >= 5));

  // 4. 다시 열면 곡이 바뀌고 등불은 줄지 않는다
  await page.locator('#fest-again').tap(); await until(() => !!document.getElementById('fest-start'));
  say('다시 열 때 곡이 바뀌고 등불은 줄지 않는다고 알린다', await g(() => /곡이 바뀝니다. 켜 둔 등불은 줄지 않습니다/.test(document.querySelector('.market-note').textContent) && /3곡까지/.test(document.querySelector('.market-board').textContent)));
  await page.locator(`[data-song="${IDS[0]}"]`).tap(); await page.locator(`[data-song="${IDS[1]}"]`).tap(); await page.locator('#fest-start').tap(); await drumming(99); await page.locator('#fest-again').waitFor({ timeout: 30000 }); await page.waitForTimeout(700);
  say('덜 켜도 전에 켠 등불이 남는다고 말한다', await g((n) => { const t = document.getElementById('village-life-panel').innerText; return t.includes(`전에 켠 ${n}개가 그대로`) && /주민들이 (거들어 등불 3개를 켰습니다|등불 3개를 켜 주었습니다)/.test(t) /* 하나라도 켰으면 거들었다고 한다 */; }, one.lamps));
  const two = (await saved()).held; say('기록은 하나이고 곡이 바뀌며 등불은 그대로다', Object.keys(two).length === 1 && two[no].songs[0].title === `${MINE.title} 2` && two[no].lamps === one.lamps, two[no]);
  await page.locator('.life-panel[data-panel=fest] .life-close').tap(); await page.waitForTimeout(500); await shot('plaza');
  // 잔치 바로 뒤에 멀리 가면 주민은 하던 곳에 가 있는다(연주대 앞에 남지 않는다)
  await g(() => { const G = window.__game; G.character.setPlace('yard', 16.5, 30.5, 0); G.view.snapFocus(16.5, 30.5); });
  // 자리를 옮긴 것은 다음 장면을 그릴 때 드러난다. 느린 기계는 그 한 장면이 늦으므로 시간이 아니라 결과를 기다린다(2026-12-24 main 의 screens)
  await until((spots) => window.__game.neighbors.people.every((p) => Math.hypot(p.pos.x - spots[p.who].x, p.pos.z - spots[p.who].z) > 1.5), FEST_SPOTS); await until(() => !window.__game.view.outside.getObjectByName('Festival').visible);
  const left = await g(() => window.__game.neighbors.people.map((p) => ({ who: p.who, x: p.pos.x, z: p.pos.z }))); say('멀리 가면 주민이 연주대 앞에 남아 있지 않는다', left.every((p) => Math.hypot(p.x - FEST_SPOTS[p.who].x, p.z - FEST_SPOTS[p.who].z) > 1.5), left);
  await stand(); await until(() => window.__game.view.outside.getObjectByName('Festival').visible);
  const hung = await g(async () => { const { Color } = await import('/src/three.js'), F = window.__game.view.outside.getObjectByName('Festival'), lamps = F.getObjectByName('FestivalLamps'), c = new Color(); const kinds = Array.from({ length: lamps.count }, (_, i) => { lamps.getColorAt(i, c); return c.getHexString(); }); return { on: kinds.filter((k) => k !== kinds.at(-1)).length, kinds: new Set(kinds).size, glow: F.getObjectByName('FestivalGlow').geometry.drawRange.count, seen: F.getObjectByName('FestivalGlow').material.opacity > 0.1 }; });
  say('켠 수만큼 등불의 빛깔이 바뀌고 빛무리가 있다', hung.glow === one.lamps && hung.seen && (one.lamps === 12 ? hung.kinds === 1 : hung.on === one.lamps), { ...hung, lamps: one.lamps });
  say('광장에 켠 만큼의 등불이 걸려 있다', await g(() => window.__game.view.outside.getObjectByName('Festival').visible && !window.__game.view.outside.getObjectByName('FestivalDrum').visible));

  // 5. 다시 열어도 남아 있고, 수첩에서 다시 듣는다
  await page.reload(); await page.waitForFunction(() => window.__ready === true && !!window.__game, null, { timeout: 60000 }); await stand();
  say('새로 열어도 광장의 등불이 남아 있다', await until(() => window.__game.view.outside.getObjectByName('Festival').visible) && (await saved()).held[no].lamps === one.lamps);
  await page.locator('#fish-log').tap(); await page.locator('#log-tab-prints').tap(); await page.locator('.fest-play').waitFor(); await page.waitForTimeout(250);
  say('발자취에 잔치 줄과 지난 잔치가 있다', await g((n) => document.querySelector('#prints-list [data-kind=fest] span')?.textContent === '1번 엶' && document.querySelector('#fest-log li').innerText.includes(`등불 ${n}개`), one.lamps));
  await page.locator('.fest-play').scrollIntoViewIfNeeded(); await shot('log'); await page.locator('.fest-play').tap();
  say('듣기를 누르면 그날의 곡이 나온다', await until(() => window.__game.festival.music.playing && document.querySelector('.fest-play').textContent === '멈추기'));
  await page.locator('#fish-close').tap(); say('수첩을 닫으면 멈춘다', await until(() => !window.__game.festival.music.playing));

  // 6. 친구에게서 받은 곡을 보관하면 잔치에 올릴 수 있다
  const link = await g(async (song) => (await import('/src/music-state.js')).musicLink(song, window.location.href), { title: '친구의 노래', notes: [[0, 4], [700, 2]], createdAt: 1 });
  await page.goto(new URL(`/music.html${link.slice(link.indexOf('#'))}`, page.url()).href); await page.locator('#listen-layer').waitFor(); await page.waitForTimeout(300); await shot('friend');
  await page.locator('#listen').tap(); await page.locator('#listen-layer').waitFor({ state: 'hidden' });
  say('들어 본 뒤에 다시 보관할지 묻는다', await until(() => !document.getElementById('listen-layer').hidden && window.__music.audio.played > 0, null, 10000));
  await page.locator('#keep-friend').tap(); const kept = () => g((k) => Object.values(JSON.parse(window.localStorage.getItem(k)).songs).filter((s) => s.title === '친구의 노래').length, MUSIC_KEY);
  say('친구의 곡을 보관함에 둔다', await until(() => /보관했습니다/.test(document.getElementById('friend-status').textContent)) && await kept() === 1);
  await page.locator('#keep-friend').tap(); say('같은 곡을 두 번 두지 않는다', await until(() => /이미/.test(document.getElementById('friend-status').textContent)) && await kept() === 1);
  say('쪽의 오류가 없다', errors.length === 0, errors.join(' | '));
}
