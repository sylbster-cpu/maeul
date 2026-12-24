// 느티 장터(15단계, 2026-12-24): 좌판에 다가가 가진 것을 팔고, 그날의 물건을 사서 집에 놓고, 가까워진 주민의 답례를 받는다.
//   TOUCH=1 node tools/shot.mjs / shots/market 390 844 test/market.mjs
// 시험은 흉내 낸 손가락 입력이고 실제 휴대폰 확인이 아니다
import { FARM_KEY, FARM_VERSION, PLOTS } from '../src/farming.js';
import { GATHER_KEY } from '../src/gathering.js';
import { FISHING_KEY } from '../src/fishing.js';
import { NEIGHBOR_KEY } from '../src/neighbors.js';
import { ISLE_KEY } from '../src/isle.js';
import { WOOD_KEY } from '../src/wood.js';
import { BIG, BIG_IDS, PRICES, SHOP, priceOf, stallOn, wantedOn } from '../src/market.js';
import { giftInfo } from '../src/neighbors.js';
import { PARTS } from '../src/parts.js';

const D = '2026-12-10', TODAY = '2026-12-24', NEXT = '2026-12-25';
const farmLog = (more = {}, version = 8) => JSON.stringify({ format: 'farm-log', version, seeds: {}, plots: PLOTS.map(() => null), crops: { turnip: { count: 7, first: D }, strawberry: { count: 1, first: D } }, day: null, picked: [], made: {}, shareDay: null, shares: [], seeded: {}, gifts: {}, ...more });
const RECORDS = { // 옛 판(장터가 없던 농사 8판, 채집 5판)에서 시작한다
  [FARM_KEY]: farmLog(),
  [GATHER_KEY]: JSON.stringify({ format: 'gather-log', version: 5, log: { pinecone: { best: 8, first: D, count: 3 } }, day: null, picked: [], spent: {}, made: {}, gifts: {} }),
  [FISHING_KEY]: JSON.stringify({ format: 'fishing-log', version: 2, log: { goby: { best: 15, first: D, count: 2 } } }),
  [NEIGHBOR_KEY]: JSON.stringify({ version: 1, met: { dani: { first: D, last: '2026-12-22', days: 12 } } }),
};

export default async function market(page, { out, logs }) {
  page.setDefaultTimeout(8000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, arg, timeout = 12000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const saved = (key) => g((k) => JSON.parse(window.localStorage.getItem(k)), key);
  const text = (sel) => g((s) => document.querySelector(s)?.textContent || '', sel);
  const has = (sel) => g((s) => !!document.querySelector(s), sel);
  const settle = () => page.waitForTimeout(420); // 화면이 바뀐 뒤 손가락을 받지 않는 시간(market-play.js SETTLE)
  const tap = async (sel) => { await settle(); await page.locator(sel).first().tap(); };
  const start = async (records) => { await g((list) => { window.localStorage.clear(); for (const [k, v] of Object.entries(list)) window.localStorage.setItem(k, v); }, records); await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }); await day(TODAY); await frames(4); };
  const day = (d) => g((at) => window.__game.market.setClock(() => new Date(`${at}T12:00:00+09:00`)), d);
  const atStall = () => g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), s = FACILITIES.market.stand, G = window.__game; G.character.setPlace('yard', s.x, s.z, Math.PI); G.view.snapFocus(s.x, s.z); });
  const note = () => text('#market-note');
  // 창의 자리와 크기. 팔기, 사기, 고르기, 알림이 두 줄일 때 모두 같아야 한다
  const sizes = {}, measure = async (name) => { sizes[name] = await g(() => { const r = document.getElementById('village-life-panel').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }); };

  // 1. 좌판을 누르면 앞까지 걸어가고, 닿으면 단추가 뜬다
  await start(RECORDS);
  await g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), s = FACILITIES.market.stand, G = window.__game; G.character.setPlace('yard', s.x + 3, s.z + 1.5, Math.PI); G.view.snapFocus(s.x + 2, s.z); });
  await frames(40);
  const p = await g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), s = FACILITIES.market; return window.__game.view.screenPoint(s.x, s.z, 0.9); });
  await page.screenshot({ path: `${out}-1-stall.png` });
  await page.touchscreen.tap(p.x, p.y);
  say('좌판을 누르면 그 앞으로 걸어간다', await until(() => window.__game.character.walking));
  say('닿으면 "장터 보기" 단추가 뜬다', await until(() => !window.__game.character.walking && [...document.querySelectorAll('.life-actions:not([hidden]) button')].some((b) => b.textContent === '장터 보기')));
  await page.locator('.life-actions button', { hasText: '장터 보기' }).tap();
  say('누르면 장터가 열린다', await until(() => document.querySelector('#village-life-panel[open][data-panel=market] #market-list button')));

  // 2. 팔기
  const rows = await g(() => [...document.querySelectorAll('#market-list [data-sell]')].map((b) => [b.dataset.sell, b.getAttribute('aria-label')]));
  const wanted = wantedOn(TODAY), one = (id, have) => [id, `${giftInfo(id).label}, 하나에 잎전 ${priceOf(id, TODAY)}개, 가진 것 ${have}${giftInfo(id).unit}${wanted.includes(id) ? ', 오늘 2배' : ''}`];
  say('가진 것만 값과 함께 보인다', JSON.stringify(rows) === JSON.stringify([one('turnip', 7), one('strawberry', 1), one('goby', 2), one('pinecone', 3)]), rows);
  await measure('팔기'); await g(() => { document.getElementById('market-note').textContent = '알림이 길어 두 줄이 되는 때를 본다. '.repeat(3); }); await measure('긴 알림'); await g(() => { document.getElementById('market-note').textContent = ''; });
  say('오늘 찾는 것을 알린다', wanted.every((id) => rows.length && giftInfo(id)) && await g((names) => names.every((n) => document.getElementById('market-board').textContent.includes(n)), wanted.map((id) => giftInfo(id).label)));
  await tap('[data-sell=turnip]'); await settle();
  const counts = await g(() => [...document.querySelectorAll('#market-list [data-count]')].map((b) => b.dataset.count));
  await measure('몇 개');
  say('몇 개 팔지 고른다(1, 5, 모두)', counts.join() === '1,5,7', counts); await page.screenshot({ path: `${out}-2-count.png` });
  // 잇달아 두 번 눌러도 한 번만 팔린다
  const at = await g(() => { const r = document.querySelector('[data-count="5"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(at.x, at.y); await page.touchscreen.tap(at.x, at.y); await until(() => /받았습니다/.test(document.getElementById('market-note').textContent)); await page.waitForTimeout(200);
  let f = await saved(FARM_KEY), money = priceOf('turnip', TODAY) * 5;
  say('판 수와 받은 잎전이 농사 기록에 함께 적힌다. 두 번 눌러도 한 번이다', f.version === FARM_VERSION && f.sold.turnip === 5 && f.earned === money && f.crops.turnip.count === 7, { sold: f.sold, earned: f.earned });
  say('받은 것을 알리고 가진 잎전이 바뀐다', (await note()) === `순무 5개, 잎전 ${money}개를 받았습니다.` && (await text('#market-coins')) === String(money), [await note(), await text('#market-coins')]);
  await tap('[data-sell=goby]'); await tap('[data-count="2"]'); await until(() => /망둥어/.test(document.getElementById('market-note').textContent)); f = await saved(FARM_KEY); money += priceOf('goby', TODAY) * 2;
  say('물고기도 판다. 낚은 기록은 그대로다', f.sold.goby === 2 && f.earned === money && (await saved(FISHING_KEY)).log.goby.count === 2 && !(await has('[data-sell=goby]')));
  await tap('[data-sell=pinecone]'); await tap('[data-count="1"]'); await until(() => /솔방울/.test(document.getElementById('market-note').textContent)); const w = await saved(GATHER_KEY); money += priceOf('pinecone', TODAY);
  say('주운 것은 채집 기록에 적고 잎전은 합쳐 보인다', w.version === 7 && w.sold.pinecone === 1 && w.earned === priceOf('pinecone', TODAY) && (await text('#market-coins')) === String(money), { sold: w.sold, 잎전: await text('#market-coins') });
  // 창을 연 채 날이 바뀌면 옛 값으로 팔지 않는다
  await tap('[data-sell=turnip]'); await day(NEXT); await tap('[data-count="1"]'); await until(() => /날이 바뀌어/.test(document.getElementById('market-note').textContent));
  say('창을 연 채 날이 바뀌면 팔지 않고 새 값을 보인다', (await saved(FARM_KEY)).sold.turnip === 5 && (await has('[data-sell=turnip]'))); await day(TODAY);

  // 3. 사기
  await tap('[data-tab=buy]'); await settle();
  const stall = stallOn(TODAY), list = await g(() => [...document.querySelectorAll('[data-buy]')].map((b) => [b.dataset.buy, b.disabled, !!b.querySelector('.market-art')?.paint]));
  say('오늘 나온 셋이 그림과 함께 보이고, 모자라면 누를 수 없다', list.map((x) => x[0]).join() === stall.join() && list.every(([id, off, img]) => img && off === (SHOP[id] > money)), { list, money });
  await measure('사기'); await page.screenshot({ path: `${out}-3-buy.png` });
  await tap('.life-close');
  await start({ ...RECORDS, [FARM_KEY]: farmLog({ sold: {}, earned: 100, spent: 0, goods: {}, thanks: {} }, 9) });
  say('갖지 않은 장터 물건은 꾸미기 목록에 보이지 않는다', await g(() => ['pinwheel', 'scarecrow', 'telescope'].every((id) => document.getElementById('tool-' + id).hidden)));
  await atStall(); await frames(3); await g(() => window.__game.market.open()); const item = stall[0], label = PARTS[item].label;
  await tap('[data-tab=buy]'); await tap(`[data-buy=${item}]`); await settle(); await page.screenshot({ path: `${out}-4-ask.png` });
  const own = page.viewportSize();
  for (const [width, height] of [[844, 390], [667, 375], [320, 568], [own.width, own.height]]) {
    await page.setViewportSize({ width, height }); await frames(6);
    const seen = await g(() => { const l = document.getElementById('market-list').getBoundingClientRect(); return [...document.querySelectorAll('#market-list .market-plank')].map((b) => { const r = b.getBoundingClientRect(); return Math.round(Math.min(r.top - l.top, l.bottom - r.bottom)); }); });
    say(`${width}×${height}: 사기와 그만두기가 넘기지 않아도 보인다`, seen.length === 2 && seen.every((n) => n >= -1), seen);
  }
  await measure('살까요'); say('팔기, 사기, 고르기에서 창의 크기와 자리가 같다', new Set(Object.values(sizes)).size === 1 && Object.keys(sizes).length === 5, sizes);
  await tap('[data-act=back]'); say('그만두면 사지 않는다', (await saved(FARM_KEY)).earned === 100 && !(await saved(FARM_KEY)).goods[item]);
  await tap(`[data-buy=${item}]`); await tap('[data-act=buy]'); await until(() => /샀습니다/.test(document.getElementById('market-note').textContent)); f = await saved(FARM_KEY);
  say('산 것과 쓴 잎전이 함께 적힌다', f.goods[item] === 1 && f.spent === SHOP[item] && (await text('#market-coins')) === String(100 - SHOP[item]), { goods: f.goods, spent: f.spent });
  for (const [width, height] of [[320, 568], [844, 390], [390, 844], [own.width, own.height]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    const s = await g(() => { const d = document.getElementById('village-life-panel'), r = d.getBoundingClientRect(), b = [...d.querySelectorAll('button')]; return { view: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, over: d.scrollWidth - d.clientWidth, min: Math.min(...b.map((e) => Math.min(e.offsetHeight, e.offsetWidth))), clip: [...d.querySelectorAll('.market-crate strong, .market-crate small')].filter((e) => { const q = e.getBoundingClientRect(), c = e.parentElement.getBoundingClientRect(); return q.left < c.left + 2 || q.right > c.right - 2; }).length + b.filter((e) => !e.matches('.market-crate') && e.scrollWidth > e.clientWidth + 1).length }; });
    await page.screenshot({ path: `${out}-5-${width}.png` });
    say(`${width}×${height}: 창이 화면 안에 있고 단추가 44px 이상이며 글이 넘치지 않는다`, s.view && s.over <= 0 && s.min >= 44 && s.clip === 0, s);
  }
  await tap('.life-close');

  // 4. 산 것을 집에 놓는다. 가진 수만큼만 놓인다
  say('산 것이 꾸미기 목록에 남은 수와 함께 보인다', await g((id) => { const b = document.getElementById('tool-' + id); return !b.hidden && b.querySelector('.tool-count').textContent === '남은 1개'; }, item));
  await g(() => { const G = window.__game; G.character.setPlace('yard', 8.5, 20.5, 0); G.view.snapFocus(8.5, 18.5); }); await frames(4);
  await page.tap('#mode-build'); await page.tap('#tab-props'); await g((id) => document.getElementById('tool-' + id).scrollIntoView({ inline: 'center' }), item); await frames(3); await page.screenshot({ path: `${out}-6-list.png` });
  await page.tap(`#tool-${item}`); await frames(20);
  const placed = () => g((id) => Object.values(window.__game.store.state.spaces.yard.objects).filter((o) => o.part === id).length, item);
  const put = async (x, z) => { const s = await g(([a, b]) => window.__game.view.screenPoint(a, b, 0), [x, z]); await page.touchscreen.tap(s.x, s.y); await frames(6); };
  const was = await placed(); await put(8, 17.5); const now = await placed(); await put(6, 16.5); const more = await placed();
  say(`${label}: 마당에 하나 놓이고, 가진 것보다 더 놓이지 않는다`, was === 0 && now === 1 && more === 1, { was, now, more }); await page.screenshot({ path: `${out}-7-placed.png` });
  await page.tap('#mode-walk');

  // 5. 친구가 된 단이의 답례를 차례로 받는다
  const beside = await g(() => { const G = window.__game, d = G.neighbors.people.find((x) => x.who === 'dani').pos; G.character.setPlace('yard', d.x + 1.3, d.z, 0); G.view.snapFocus(d.x, d.z); return d; });
  await until(() => window.__game.neighbors.people.find((x) => x.who === 'dani').shown); await g(() => window.__game.travel.lifeAction('life:neighbor:dani'));
  const hear = async () => { for (let i = 0; i < 9 && await g(() => document.getElementById('village-life-panel').hasAttribute('data-speaking')); i++) { await page.waitForTimeout(380); await page.locator('.talk-next').tap(); await page.waitForTimeout(40); } };
  say('친구가 된 주민에게 "답례 받기"가 있다', await until(() => window.__game.neighbors.talking === 'dani') && (await hear(), await until(() => document.querySelector('[data-act=thanks]'))), beside);
  await settle(); await page.screenshot({ path: `${out}-8-thanks.png` });
  await tap('[data-act=thanks]'); await until((k) => JSON.parse(window.localStorage.getItem(k)).thanks.dani === 1, FARM_KEY); await hear(); f = await saved(FARM_KEY);
  say('첫 답례로 잎전을 받는다', f.earned === 115 && f.thanks.dani === 1 && /잎전 15개를 받았습니다/.test(await text('#neighbor-status')), [f.earned, await text('#neighbor-status')]);
  await tap('[data-act=thanks]'); await until((k) => JSON.parse(window.localStorage.getItem(k)).thanks.dani === 2, FARM_KEY); await hear(); f = await saved(FARM_KEY); await settle(); await page.screenshot({ path: `${out}-9-keepsake.png` });
  say('다음 답례로 하나뿐인 물건을 받고, 더는 받을 것이 없다', f.goods.scarecrow === 1 && /허수아비를 받았습니다/.test(await text('#neighbor-status')) && !(await has('[data-act=thanks]')), [f.goods, await text('#neighbor-status')]);
  await page.locator('#village-life-panel .life-close').tap(); await frames(3);
  say('받은 것도 꾸미기 목록에 보인다', await g(() => !document.getElementById('tool-scarecrow').hidden));
  // 6. 다시 열어도 그대로다
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  say('다시 열어도 잎전, 물건, 놓은 것이 그대로다', (await g(() => window.__game.market.coins())) === 115 - SHOP[item] && (await placed()) === 1 && JSON.stringify((await saved(FARM_KEY)).goods) === JSON.stringify(f.goods));
  // 7. 두 탭이 함께 팔거나 사도 한 번만 적힌다
  await start(RECORDS); await atStall();
  const other = await page.context().newPage(); await other.goto(page.url()); await other.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const deal = (tab, name, args) => tab.evaluate(async ([fn, list, at]) => { const { FACILITIES } = await import('./src/village-life-rules.js'), p = FACILITIES.market.stand, G = window.__game; G.character.setPlace('yard', p.x, p.z, Math.PI); G.market.setClock(() => new Date(`${at}T12:00:00+09:00`)); const r = await G.market[fn](...list); return { ok: r.ok, reason: r.reason || '' }; }, [name, args, TODAY]);
  const sold2 = await Promise.all([deal(page, 'sell', ['strawberry', 1]), deal(other, 'sell', ['strawberry', 1])]); f = await saved(FARM_KEY);
  say('두 탭이 하나뿐인 딸기를 함께 팔면 한쪽만 되고 잎전도 한 번만 는다', sold2.filter((r) => r.ok).length === 1 && f.sold.strawberry === 1 && f.earned === priceOf('strawberry', TODAY), { sold2, 번것: f.earned });
  const cheap = [...stall].sort((x, y) => SHOP[x] - SHOP[y])[0];
  await g(async ([key, coins]) => { const F = await import('./src/farming.js'), { state } = F.parseFarm(localStorage.getItem(key)); localStorage.setItem(key, F.serializeFarm({ ...state, earned: coins })); }, [FARM_KEY, SHOP[cheap]]);
  const bought2 = await Promise.all([deal(page, 'buy', [cheap]), deal(other, 'buy', [cheap])]); f = await saved(FARM_KEY);
  say('두 탭이 하나 값으로 함께 사면 하나만 산다', bought2.filter((r) => r.ok).length === 1 && f.goods[cheap] === 1 && f.spent === SHOP[cheap], { bought2, 산것: f.goods, 쓴것: f.spent });
  await other.close(); await start(RECORDS); await atStall(); // 다른 탭이 집을 저장했으면 이 탭의 장터는 닫힌다. 새로 연다
  // 8. 저장하지 못하면 판 것이 아니다
  const failed = await g(async ([keys, at]) => {
    const real = Storage.prototype.setItem, before = keys.map((k) => localStorage.getItem(k)), M = window.__game.market, coins = M.coins(), have = () => ['turnip', 'pinecone'].map((id) => M.sellables().find((x) => x.id === id)?.have), had = have();
    Storage.prototype.setItem = function set(k, v) { if (keys.includes(k)) throw new Error('가득 참'); return real.call(this, k, v); };
    let r; try { r = [await M.sell('turnip', 1, at), await M.sell('pinecone', 1, at)]; } finally { Storage.prototype.setItem = real; }
    return { ok: r.map((x) => x.ok), reason: r.map((x) => x.reason), same: keys.every((k, i) => localStorage.getItem(k) === before[i]), coins: M.coins() === coins, have: have().join() === had.join() };
  }, [[FARM_KEY, GATHER_KEY], TODAY]);
  say('저장하지 못하면 판 것이 아니고 가진 수와 잎전이 그대로다', failed.ok.every((x) => x === false) && failed.reason.every((x) => /저장/.test(x)) && failed.same && failed.coins && failed.have, failed);
  // 9. 집을 저장하지 못하는 때에는 주운 것을 팔지 않는다(집에 놓아 둔 것까지 팔 수 있어서다). 판 것은 수첩에 적힌다
  const locked = await g(async ([key, at]) => { const real = Storage.prototype.setItem, { SAVE_KEY } = await import('./src/save.js'); Storage.prototype.setItem = function set(k, v) { if (k === SAVE_KEY) throw new Error('가득 참'); return real.call(this, k, v); };
    let r; try { r = await window.__game.market.sell('pinecone', 1, at); } finally { Storage.prototype.setItem = real; } return { ok: r.ok, reason: r.reason, sold: JSON.parse(localStorage.getItem(key)).sold || {} }; }, [GATHER_KEY, TODAY]);
  say('집을 저장하지 못하면 주운 것을 팔지 않는다', locked.ok === false && /집을 저장하지 못해/.test(locked.reason) && !locked.sold.pinecone, locked);
  await g((at) => window.__game.market.sell('pinecone', 1, at), TODAY); await g((at) => window.__game.market.sell('turnip', 2, at), TODAY);
  await page.locator('#fish-log').tap(); await frames(3); await page.locator('#log-tab-farm').tap(); await frames(3); const farmText = await text('#log-farm li[data-kind=turnip]');
  await page.locator('#log-tab-gather').tap(); await frames(3); const gatherText = await text('#gather-list li[data-kind=pinecone]');
  say('수첩에 장터에서 판 수가 적힌다', /장터에서 판 것 2개/.test(farmText) && /장터에서 판 것 1개/.test(gatherText), [farmText, gatherText]);
  // 10. 조개섬과 그늘숲의 것을 팔아 큰 물건을 산다(2026-12-25). 두 기록은 옛 1판에서 시작한다
  const isle1 = JSON.stringify({ format: 'isle-log', version: 1, day: null, lit: [], taken: [], cave: null, seen: [], star: null, found: { shell: { count: 2, first: D }, star: { count: 1, first: D } }, left: {}, made: {} });
  const wood1 = JSON.stringify({ format: 'wood-log', version: 1, day: null, taken: [], met: { hare: { gone: 3, friend: 0, first: D } }, found: { shard: 3 }, gear: {}, made: {}, horn: null });
  await start({ ...RECORDS, [FARM_KEY]: farmLog({ sold: {}, earned: BIG.stone_lantern - PRICES.star - PRICES.shard, spent: 0, goods: {}, thanks: {} }, 9), [ISLE_KEY]: isle1, [WOOD_KEY]: wood1 });
  await atStall(); await frames(3); await g(() => window.__game.market.open());
  say('섬과 숲에서 얻은 것도 팔 것에 보인다', await g(() => ['shell', 'star', 'shard'].every((id) => document.querySelector(`[data-sell=${id}]`))));
  await tap('[data-tab=big]'); await settle(); await measure('큰 물건');
  const big = await g(() => [...document.querySelectorAll('[data-buy]')].map((b) => [b.dataset.buy, b.disabled]));
  say('큰 물건 여섯이 늘 보이고, 모자라면 누를 수 없다', big.map((x) => x[0]).join() === BIG_IDS.join() && big.every((x) => x[1]), big);
  await tap('[data-tab=sell]'); await tap('[data-sell=star]'); await tap('[data-count="1"]'); await until(() => /별돌/.test(document.getElementById('market-note').textContent));
  await tap('[data-sell=shard]'); await tap('[data-count="1"]'); await until(() => /그늘 조각/.test(document.getElementById('market-note').textContent));
  const si = await saved(ISLE_KEY), sw = await saved(WOOD_KEY);
  say('판 것은 섬과 숲의 기록에 새 판으로 적히고, 찾은 수는 그대로다', si.version === 2 && si.sold.star === 1 && si.earned === PRICES.star && si.found.star.count === 1 && sw.version === 2 && sw.sold.shard === 1 && sw.earned === PRICES.shard, { si: [si.sold, si.earned], sw: [sw.sold, sw.earned] });
  await tap('[data-tab=big]'); await tap('[data-buy=stone_lantern]'); await settle(); await page.screenshot({ path: `${out}-10-big.png` }); await tap('[data-act=buy]'); await until(() => /샀습니다/.test(document.getElementById('market-note').textContent)); f = await saved(FARM_KEY);
  say('섬과 숲에서 번 잎전을 합쳐 큰 물건을 산다', f.goods.stone_lantern === 1 && f.spent === BIG.stone_lantern && (await text('#market-coins')) === '0', { goods: f.goods, spent: f.spent });
  await tap('[data-tab=big]'); await settle(); say('큰 물건 화면에서도 창의 크기가 같다', new Set(Object.values(sizes)).size === 1, sizes);
  for (const [width, height] of [[320, 568], [360, 640], [568, 320], [667, 375], [844, 390], [own.width, own.height]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    const s = await g(() => { const w = document.getElementById('market-coins'); w.textContent = '9999'; const a = w.getBoundingClientRect(), b = [...document.querySelectorAll('.market-tabs button')].map((e) => ({ r: e.getBoundingClientRect(), over: e.scrollWidth - e.clientWidth })); const h = document.querySelector('#village-life-panel h2').getBoundingClientRect(), clear = b.every(({ r }) => h.right <= r.left || h.left >= r.right || h.bottom <= r.top || h.top >= r.bottom); return { clear, gap: Math.round(b[0].r.left - a.right), small: Math.min(...b.map((x) => Math.min(x.r.width, x.r.height))), over: Math.max(...b.map((x) => x.over)) }; });
    say(`${width}×${height}: 가진 잎전이 네 자리여도, 간판과도 단추가 겹치지 않는다`, s.clear && s.gap >= 0 && s.small >= 44 && s.over <= 0, s);
  }
  await tap('.life-close'); await page.locator('#fish-log').tap(); await frames(3); await page.locator('#log-tab-gather').tap(); await frames(3); const isleText = await text('#isle-list li[data-kind=star]'), woodText = await text('#wood-list li[data-kind=shard]');
  say('수첩에 섬과 숲에서 판 것이 적힌다', /가진 것 0개/.test(isleText) && /판 것 1개/.test(isleText) && /가진 것 2개/.test(woodText) && /판 것 1개/.test(woodText), [isleText, woodText]);
  await page.locator('#log-close, .log-close').first().tap().catch(() => {});
  // 주민에게 섬에서 찾은 것을 건넨다
  await g(() => window.__game.neighbors.handOver('haesol', 'shell')); const gave = await saved(ISLE_KEY), twice = await g(() => window.__game.neighbors.handOver('haesol', 'turnip'));
  say('주민에게 건넨 것이 섬 기록에 적히고, 그날은 다른 것도 더 건네지 못한다', gave.gifts.haesol?.items.shell === 1 && twice.ok === false && twice.again === true, { gave: gave.gifts, twice });
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
