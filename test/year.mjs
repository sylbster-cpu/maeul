// 한 해 돌아보기(21단계): 돌등에 불이 켜지고, 네 계절을 그때의 풍경에서 다시 보고, 주민이 모이고 등불이 떠오른다. 다 보면 적고 있던 자리로 돌아온다. 그만두면 적지 않는다
//   TOUCH=1 node tools/shot.mjs / shots/year 390 844 test/year.mjs
import { YEAR_KEY } from '../src/year.js';
import { MUSIC_KEY } from '../src/music-state.js';
import { STONE_LAMP } from '../src/commons.js';

const SONG = { title: '첫 노래', notes: [[0, 1], [600, 3], [1200, 4], [1800, 2], [2400, 0]], createdAt: Date.parse('2026-12-01T05:00:00Z') };
export default async function yearTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const until = (fn, arg, timeout = 25000) => page.waitForFunction(fn, arg, { timeout, polling: 60 }).then(() => true, () => false);
  const saved = () => g((k) => JSON.parse(window.localStorage.getItem(k)), YEAR_KEY), size = page.viewportSize();
  const boxOf = (sel) => g((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; }, sel);
  const fits = (b) => b.x >= 0 && b.y >= 0 && b.right <= size.width + 0.5 && b.bottom <= size.height + 0.5;
  const stand = () => g(({ x, z }) => { const G = window.__game; G.character.setPlace('yard', x, z, 0); G.view.snapFocus(x, z); }, STONE_LAMP.stand), act = '.life-actions:not([hidden]) [data-act=year]';
  await page.waitForFunction(() => window.__ready === true && !!window.__game, null, { timeout: 60000 });

  // 1. 아직 한 해가 지나지 않았다
  await stand(); await page.locator(act).waitFor();
  say('흔적이 없으면 돌등은 어둡고 「돌등 보기」가 나온다', await g((s) => document.querySelector(s).textContent === '돌등 보기' && window.__game.view.outside.getObjectByName('StoneLampLight').material.color.getHex() === 0x8b8778, act));
  await page.locator(act).tap(); say('언제 켜지는지 알린다', await until(() => /네 계절을 지내면/.test(document.getElementById('toast').textContent)));

  // 2. 11월 24일부터 지낸 마을. 오늘은 12월 24일이다
  await g(async ([key, song]) => {
    const G = window.__game, day = (d) => ({ count: 2, first: d }), F = await import('/src/fishing.js'), A = await import('/src/gathering.js'), fish = G.fishing.store.state, gather = G.gathering.store.state;
    window.localStorage.setItem(F.FISHING_KEY, F.serializeFishing({ ...fish, log: { crucian: { count: 3, best: 20, first: '2026-11-24' }, medaka: { count: 1, best: 4, first: '2026-11-25' }, mackerel: { count: 1, best: 30, first: '2026-12-08' } } }));
    window.localStorage.setItem(A.GATHER_KEY, A.serializeGather({ ...gather, log: Object.fromEntries(['pinecone', 'feather', 'mushroom'].map((id) => [id, { ...day('2026-12-15'), best: A.GATHER[id].min }])) }));
    window.localStorage.setItem(key, JSON.stringify({ version: 1, songs: { '0123456789abcdef': song } }));
    window.localStorage.setItem('maeul:insects', JSON.stringify({ version: 1, entries: { cabbage: { count: 1, best: 3, first: '2026-12-09' } } }));
    G.year.setClock(() => new Date('2026-12-24T03:00:00Z'));
  }, [MUSIC_KEY, SONG]);
  say('첫날과 지난 해를 셈한다', await g(() => window.__game.year.done === 1 && window.__game.year.first === '2026-11-24'), await g(() => [window.__game.year.done, window.__game.year.first]));
  say('돌등에 불이 켜지고 알린다', await until(() => /돌등에 불이 켜졌습니다/.test(document.getElementById('toast').textContent)));
  await until((s) => document.querySelector(s)?.textContent === '한 해 돌아보기', act); await page.waitForTimeout(400); await shot('lamp');
  const from = await g(() => ({ ...window.__game.character.pos }));

  // 3. 도중에 그만두면 적지 않고 돌아온다
  const ready = (n) => until((k) => { const s = window.__game.year.show; return s && !s.busy && s.page === k; }, n), next = async (n) => { await page.locator('.talk-next').tap(); return ready(n); };
  await page.locator(act).tap(); await ready(0); await next(1);
  const kept = await g(async () => { const S = await import('/src/save.js'), before = window.__game.year.home; window.dispatchEvent(new Event('pagehide')); const raw = Object.entries(window.localStorage).find(([k, v]) => /save$/.test(k) && /"pos"/.test(v)); void S; return { home: before, pos: raw && JSON.parse(raw[1]).pos || raw && JSON.parse(raw[1]).player?.pos, now: { ...window.__game.character.pos } }; });
  say('보는 중에 화면을 떠나도 시작한 자리가 저장된다', !!kept.pos && Math.hypot(kept.pos.x - from.x, kept.pos.z - from.z) < 0.1 && Math.hypot(kept.now.x - from.x, kept.now.z - from.z) > 3, kept);
  await g(() => { window.__toasts = []; new MutationObserver(() => window.__toasts.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true }); });
  await page.locator('.life-panel[data-panel=year] .life-close').tap();
  say('그만두면 있던 자리와 풍경으로 돌아오고 적지 않는다', await until((p) => { const G = window.__game; return !G.year.playing && G.view.mood === null && Math.hypot(G.character.pos.x - p.x, G.character.pos.z - p.z) < 0.1; }, from) && await saved() === null);
  await page.waitForTimeout(400);

  // 4. 끝까지 본다. 꾸미기 중에 열어도 걷기로 바뀐다
  await g(() => window.__game.input.setMode('build'));
  await g(() => window.__game.year.start(1)); await ready(0); say('꾸미기의 격자를 치우고 시작한다', await g(() => window.__game.input.state.mode === 'walk'));
  const plan = await g(() => window.__game.year.show); say('장면은 넷이고 흔적이 있던 곳을 간다', plan.areas.length === 4 && plan.areas[0] === 'pond' && plan.areas[1] === 'stage' && plan.areas[2] === 'sea' && plan.areas[3] === 'forest', plan);
  const bodies = []; for (let i = 0; i < 4; i++) {
    if (i) await next(i); await page.waitForTimeout(700); await shot(`season${i}`);
    bodies.push(await g(() => ({ title: document.querySelector('.life-panel h2').textContent, text: document.getElementById('year-body').innerText, pics: document.querySelectorAll('.year-row li').length, season: window.__game.view.season, mood: window.__game.view.mood.season })));
    const b = await boxOf('.life-panel[data-panel=year] .talk-box'), c = await boxOf('.life-panel[data-panel=year] .life-close'); if (!fits(b) || !fits(c) || c.h < 44) say(`장면 ${i}의 상자가 화면 안에 있다`, false, { b, c });
  }
  say('상자와 그만 보기가 네 장면 모두 화면 안에 있다', !logs.some((l) => /^실패.*상자가 화면/.test(l)));
  say('풍경이 그 계절로 바뀐다', bodies.every((b) => b.season === b.mood) && new Set(bodies.map((b) => b.season)).size === 4, bodies.map((b) => b.season));
  say('그 계절에 처음 만난 것과 지은 곡이 나온다', bodies[0].pics === 2 && /붕어/.test(bodies[0].text) && /첫 노래/.test(bodies[1].text) && bodies[2].pics === 2 && bodies[3].pics === 3, bodies);
  say('내가 지은 곡이 흐른다', await g(() => window.__game.year.show.tunes.includes('첫 노래') && window.__game.year.music.played > 0));
  const lying = await g(() => { const G = window.__game, spot = G.gathering.left.find((f) => !f.special), all = () => Object.values(G.gathering.store.state.log).reduce((n, e) => n + e.count, 0); window.__picked = all; G.character.teleport(spot.x, spot.z); return { n: all(), left: G.gathering.left.length }; });
  await page.waitForTimeout(1200); say('주울 것 곁에 서도 돌아보는 동안에는 줍지 않는다', await g((w) => window.__picked() === w.n && window.__game.gathering.left.length === w.left, lying), lying);
  say('계절과 말하는 주민의 이름도 함께 읽어 준다', await g(() => { const live = document.getElementById('year-body').closest('[aria-live=polite]'); return !!live && live.contains(document.querySelector('.life-panel h2')) && !live.contains(document.querySelector('.talk-next')); }));
  await next(4); await until(() => window.__game.view.outside.getObjectByName('YearLanterns').count >= 5); await until(() => window.__game.neighbors.people.every((p) => p.shown && !p.walking), null, 9000); await page.waitForTimeout(1500); await shot('gather');
  say('밤이 되고 등불이 떠오르고 주민 셋이 모인다', await g((l) => { const G = window.__game; return G.view.living.light.name === 'night' && G.neighbors.people.every((p) => p.shown && Math.hypot(p.pos.x - l.x, p.pos.z - l.z) < 4); }, STONE_LAMP), await g(() => [window.__game.view.living.light.name, window.__game.neighbors.people.map((p) => p.pos)]));
  const said = []; for (let i = 5; i <= 7; i++) { said.push(await g(() => document.querySelector('.life-panel h2').textContent)); await next(i); }
  say('주민 셋이 한마디씩 한다', new Set(said).size === 3, said); await page.waitForTimeout(500); await shot('last');
  say('끝까지 보면 적는다', (await saved())?.seen?.[1] === '2026-12-24', await saved());
  say('마지막 글과 「마을로」', await g(() => /내일도 이 마을에서/.test(document.getElementById('year-body').innerText) && /돌을 하나/.test(document.getElementById('year-body').innerText) && document.querySelector('.life-panel .life-close').textContent === '마을로'));
  await page.locator('.life-panel[data-panel=year] .life-close').tap();
  say('있던 자리와 지금의 풍경으로 돌아온다', await until((p) => { const G = window.__game; return !G.year.playing && G.view.mood === null && !G.view.outside.getObjectByName('YearLanterns').visible && Math.hypot(G.character.pos.x - p.x, G.character.pos.z - p.z) < 0.1; }, from));
  await page.waitForTimeout(500); await shot('after');

  // 5. 수첩에서 다시 본다
  await g(() => { window.__game.fishingUI.open(); window.__game.fishingUI.showTab('prints'); }); const inBook = await until(() => !!document.querySelector('#year-log .year-play'), null, 4000);
  say('수첩의 발자취 칸에 지나온 해가 있다', inBook && await g(() => /첫해/.test(document.getElementById('year-log').innerText) && /2026\.12\.24에 돌아봄/.test(document.getElementById('year-log').innerText)));
  await g(() => document.querySelector('#year-log').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await shot('book');
  await page.locator('.year-play').tap(); say('수첩에서 다시 볼 수 있다', await ready(0)); await page.locator('.life-panel[data-panel=year] .life-close').tap();
  await until(() => !window.__game.year.playing); say('첫 흔적의 기록이 없어져도 해의 번호가 밀리지 않는다', await g(async (k) => { const f = window.__game.year, F = await import('/src/fishing.js'); window.localStorage.removeItem(k); window.localStorage.setItem(F.FISHING_KEY, F.serializeFishing({ ...F.createFishingState(), log: { mackerel: { count: 1, best: 30, first: '2026-12-08' } } })); f.setClock(() => new Date('2026-12-24T03:00:00Z')); return f.first === '2026-11-24' && f.done === 1; }, MUSIC_KEY) && (await saved()).first === '2026-11-24', await saved());

  // 6. 숲길에서 수첩으로 열면 보던 쪽으로 돌아온다
  await g(async () => { const G = window.__game, { trailPoint } = await import('/src/forest.js'); G.character.setPlace('yard', trailPoint(20).x, trailPoint(20).z, 0); }); await until(() => window.__game.trail.on && !window.__game.trail.fading); await g(() => { window.__game.trail.dir = -1; }); await page.waitForTimeout(300);
  await g(() => { window.__toasts.length = 0; window.__game.year.start(1); }); await ready(0); await next(1);
  // 그만둔 뒤 어두워지는 동안에도 돌아보는 중으로 센다. 아니면 가지 않은 곳의 이름을 알리거나 줍는다(움직임 줄이기에서는 곧바로 돌아온다)
  const gap = await g(() => new Promise((done) => { const Y = window.__game.year, C = window.__game.character, home = Y.home; document.querySelector('.life-panel[data-panel=year] .life-close').click(); const look = () => { if (Y.show) { requestAnimationFrame(look); return; } const away = Math.hypot(C.pos.x - home.x, C.pos.z - home.z) > 1; done({ away, playing: Y.playing, kept: !away || Y.home?.x === home.x }); }; look(); }));
  say('어두워지는 동안에도 돌아보는 중이다', gap.away === gap.playing && gap.kept, gap);
  say('숲길에서 열었으면 보던 쪽으로 돌아온다', await until(() => window.__game.trail.on && !window.__game.trail.fading && !window.__game.year.playing, null, 9000) && await g(() => window.__game.trail.dir === -1), await g(() => [window.__game.trail.on, window.__game.trail.dir]));
  say('가지 않은 곳의 이름을 알리지 않는다', !(await g(() => window.__toasts)).some((t) => /에 왔습니다/.test(t)), await g(() => window.__toasts));
  // 7. 숲길 어귀(카메라가 켜지고 꺼지는 문턱 사이)에서 열었어도 돌아오고, 쓰지 않은 방향이 남지 않는다
  await g(async () => { const G = window.__game, { trailPoint } = await import('/src/forest.js'), p = trailPoint(20); G.character.setPlace('yard', p.x, p.z, 0); }); await until(() => window.__game.trail.on && !window.__game.trail.fading);
  await g(async () => { const G = window.__game, { trailPoint, TRAIL_CHASE_S } = await import('/src/forest.js'), p = trailPoint(TRAIL_CHASE_S + 0.1); G.character.setPlace('yard', p.x, p.z, 0); G.trail.dir = -1; }); await page.waitForTimeout(200); const edge = await g(() => window.__game.trail.on);
  await g(() => window.__game.year.start(1)); await ready(0); await page.locator('.life-panel[data-panel=year] .life-close').tap(); await until(() => !window.__game.year.playing && !window.__game.trail.fading);
  say('숲길 어귀에서 열었어도 보던 쪽으로 돌아온다', edge && await until(() => window.__game.trail.on && window.__game.trail.dir === -1 && window.__game.trail.back === null, null, 5000), await g(() => ({ ...window.__game.trail })));
  // 8. 넘기며 어두워지는 동안 그만두면 앞 장면이 다시 밝아지지 않는다. 방향 키를 누른 채여도 걷지 않는다
  await g(() => window.__game.character.setPlace('yard', 10.5, -18.5, 0)); await until(() => !window.__game.trail.on && !window.__game.trail.fading); await page.keyboard.down('ArrowUp'); await g(() => window.__game.year.start(1)); await ready(0);
  const p0 = await g(() => ({ ...window.__game.character.pos })); await page.waitForTimeout(600); const p1 = await g(() => ({ ...window.__game.character.pos })); await page.keyboard.up('ArrowUp'); say('돌아보는 동안 눌린 방향 키로 걷지 않는다', Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.05, [p0, p1]);
  // 밝아지는 순간마다 어디에 서 있는지 본다. 시작한 자리로 돌아온 뒤에 한 번만 밝아져야 한다
  const flash = await g(() => new Promise((done) => {
    const G = window.__game, C = G.character, home = { ...G.year.home }, dark = new Set(), lit = [];
    const watch = new MutationObserver((list) => { for (const { target: c } of list) { if (c.classList.contains('fading')) dark.add(c); else if (dark.delete(c)) lit.push(Math.round(Math.hypot(C.pos.x - home.x, C.pos.z - home.z))); } });
    // 게임은 그만둔 것을 다음 화면을 그릴 때 안다. 느린 기계에서는 장면을 넘기는 타이머(FADE)가 그보다 먼저 울린다. 늘 그 차례가 되게 그리기를 0.4초씩 늦춘다
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = (fn) => setTimeout(() => raf.call(window, fn), 400);
    const wait = () => { if (G.year.playing || document.querySelector('canvas.fading')) { raf.call(window, wait); return; } setTimeout(() => { window.requestAnimationFrame = raf; watch.disconnect(); done(lit); }, 400); };
    raf.call(window, () => setTimeout(() => {
      watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); document.querySelector('.talk-next').click();
      document.querySelector('.life-panel[data-panel=year] .life-close').click(); wait(); // 어두워지기 시작한 바로 그때 그만둔다
    }));
  }));
  say('넘기다가 그만두면 앞 장면이 밝아지지 않는다', flash.length === (await g(() => matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 1) && flash.every((d) => d < 1), flash);
  // 9. 읽지 못한 기록이 있으면 해를 세는 첫날을 굳히지 않는다
  await g(async () => { const F = await import('/src/fishing.js'), Y = window.__game.year; localStorage.removeItem('maeul:year'); localStorage.setItem(F.FISHING_KEY, F.serializeFishing({ ...F.createFishingState(), log: { crucian: { count: 1, best: 20, first: '2026-11-24' } } })); localStorage.setItem('maeul:isle', JSON.stringify({ format: 'isle-log', version: 99 })); window.dispatchEvent(new StorageEvent('storage', { key: 'maeul:year' })); Y.setClock(() => new Date('2026-12-24T03:00:00Z')); Y.start(1); });
  await ready(0); for (let i = 1; i <= 7; i++) await next(i); await until(() => !!localStorage.getItem('maeul:year')); const wrote = await saved(); say('읽지 못한 기록이 있으면 첫날을 적지 않는다', wrote?.first === null && !!wrote.seen[1], wrote);
  say('오류가 없다', errors.length === 0, errors);
}
