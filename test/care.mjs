// 농원(16단계) 브라우저 시험: 나무를 눌러 걸어가 사과를 따고, 벌통을 옮겨 꿀을 뜨고, 양을 손으로 빗고 깎는다. 거둔 것으로 만들고 팔고 수첩에서 본다.
//   TOUCH=1 node tools/shot.mjs / shots/care 390 844 test/care.mjs
// 자라는 시간은 게임의 시계(setClock)를 옮겨 본다. 흉내 낸 손가락이며 실제 휴대폰의 확인이 아니다
import { CARE_KEY, createCareState, serializeCare } from '../src/care.js';
const T0 = '2026-12-24T12:00:00+09:00', HOUR = 3600000;
export default async function care(page, { out, logs }) {
  page.setDefaultTimeout(9000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const saved = () => g(() => JSON.parse(window.localStorage.getItem('maeul:care') || 'null'));
  const shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const boot = async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 }); };
  const clock = (hours) => g(([t, h]) => { const at = new Date(Date.parse(t) + h * 3600000); for (const k of ['care', 'market', 'neighbors']) window.__game[k].setClock?.(() => at); }, [T0, hours]);
  const stand = async (x, z) => { await g(([a, b]) => { const G = window.__game; G.character.setPlace('yard', a, b, Math.PI); G.view.snapFocus(a, b); }, [x, z]); await frames(25); };
  const act = (name) => `.care-actions button[data-act=${name}]:not(:disabled)`;
  const press = async (name) => { await page.waitForTimeout(400); await page.locator(act(name)).first().tap(); };
  const tapAt = async (x, z, y = 0) => { const p = await g(([a, b, h]) => window.__game.view.screenPoint(a, b, h), [x, z, y]); await page.touchscreen.tap(p.x, p.y); return p; };
  await g(() => window.localStorage.clear()); await boot(); await clock(0);

  // 1. 사과나무: 누르면 걸어가고, 첫 사과를 딴다
  await stand(8.5, -44);
  await tapAt(4.5, -43.5, 1.2);
  say('나무를 누르면 그 앞까지 걸어가 단추가 뜬다', await until((s) => !!document.querySelector(s) && window.__game.care.focused === 'tree:0', act('harvest')), await g(() => ({ f: window.__game.care.focused, p: window.__game.character.pos })));
  say('처음 온 날에도 딸 것이 있다', /사과 2개 따기/.test(await page.locator(act('harvest')).textContent()));
  await shot('tree'); await press('harvest');
  say('사과 둘을 따고 기록에 적는다', await until(() => window.__game.care.store.state.got.apple?.count === 2) && (await saved())?.got.apple.count === 2, await saved());
  say('딴 나무에는 남은 시간이 보인다', await until(() => /남음/.test(document.querySelector('.care-actions button[data-act=wait]')?.textContent || '')) && await g(() => window.__game.careArt.state.stages[0]) === 0);
  await clock(5); await frames(80);
  say('네 시간이 지나면 붉고, 더 두라고 알린다', /사과 2개 따기더 두면/.test(await page.locator(act('harvest')).textContent()) && await g(() => window.__game.careArt.state.stages[0]) === 2);
  await clock(11); await frames(80);
  say('더 두면 넷이 된다', /사과 4개 따기단물/.test(await page.locator(act('harvest')).textContent()));
  await shot('sweet'); await press('harvest');
  say('모두 여섯을 땄다', await until(() => window.__game.care.store.state.got.apple?.count === 6));

  // 2. 벌통: 꿀이 찼으면 먼저 뜨고, 벌이 많은 자리로 옮기면 더 찬다
  await stand(14, -52.8);
  say('빈 자리 앞에 서면 옮기는 단추가 뜨고, 꿀이 찼으면 먼저 뜨라고 한다', await until((s) => /꿀을 먼저/.test(document.querySelector(s)?.textContent || ''), act('move')));
  await press('move'); await frames(30);
  say('꿀이 찬 벌통은 옮겨지지 않는다', await g(() => window.__game.care.store.state.hive.spot) === 'wood');
  await stand(20.5, -53.3); await until((s) => !!document.querySelector(s), act('harvest'));
  say('벌이 적은 자리의 꿀은 두 병이다', /꿀 2병 뜨기벌이 적게/.test(await page.locator(act('harvest')).textContent())); await press('harvest');
  await until(() => window.__game.care.store.state.got.honey?.count === 2);
  await tapAt(14, -54.5, 0.3);
  say('다른 자리를 누르면 걸어간다', await until((s) => !!document.querySelector(s) && window.__game.care.focused === 'hive:flower', act('move')), await g(() => window.__game.care.focused));
  await press('move');
  say('벌통이 옮겨 가고 그림도 옮겨 간다', await until(() => window.__game.care.store.state.hive.spot === 'flower' && window.__game.careArt.state.hive.x === 14));
  await clock(18); await frames(80); await shot('hive');
  say('여름의 꽃밭에서는 세 병이다', /꿀 3병 뜨기벌이 많이/.test(await page.locator(act('harvest')).textContent())); await press('harvest'); await until(() => window.__game.care.store.state.got.honey?.count === 5);

  // 3. 양: 눌러 다가가 손으로 빗고 깎는다
  await stand(16.5, -44.5);
  const sheep = await g(() => window.__game.care.flock[0]); await tapAt(sheep.x, sheep.z, 0.7);
  say('양을 누르면 곁으로 걸어가고 양이 멈춰 선다', await until((s) => !!document.querySelector(s) && /^sheep:/.test(window.__game.care.focused), act('brush')), await g(() => window.__game.care.focused));
  const who = Number((await g(() => window.__game.care.focused)).split(':')[1]); // 두 양이 겹쳐 보이면 앞의 양이 눌린다
  await frames(40); say('선 양은 걷지 않는다', !(await g((i) => window.__game.care.flock[i].walking, who))); await shot('sheep');
  await press('brush'); await page.waitForSelector('#brush-stage'); await page.waitForTimeout(300);
  const size = await g(() => { const r = document.getElementById('village-life-panel').getBoundingClientRect(); return [r.width, r.height, r.top, r.bottom, window.innerHeight].map(Math.round); });
  say('빗는 창이 화면 안에 든다', size[2] >= 0 && size[3] <= size[4], size);
  const box = await page.locator('#brush-stage').boundingBox(), cdp = await page.context().newCDPSession(page), pt = (x, y) => ({ x: box.x + box.width * x, y: box.y + box.height * y, id: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(0.3, 0.4)] });
  for (let i = 0; i < 14; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(i % 2 ? 0.3 : 0.6, 0.35 + (i % 5) * 0.09)] });
  const half = Number(await page.locator('#brush-stage').getAttribute('data-progress')); await shot('brush');
  say('문지른 만큼 빗긴다', half > 0.3 && half < 1, String(half));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  for (let i = 0; i < 6 && await page.locator('#brush-assist:not(:disabled)').count(); i++) await page.locator('#brush-assist').tap();
  say('다 빗으면 창이 닫히고 오늘 빗은 것으로 적힌다', await until((i) => !document.getElementById('village-life-panel').open && window.__game.care.store.state.sheep[i].brushed === 1, who));
  say('오늘 빗었으면 내일 한 번 더 빗으라고 한다', await until((s) => /내일 한 번 더/.test(document.querySelector(s)?.textContent || ''), act('harvest')));
  say('빗은 양의 털은 두 뭉치다', await until((s) => /양털 2뭉치 깎기/.test(document.querySelector(s)?.textContent || ''), act('harvest')) && !(await page.locator(act('brush')).count()));
  await press('harvest'); say('양털 둘을 깎고 양이 홀쭉해진다', await until((i) => window.__game.care.store.state.got.wool?.count === 2 && window.__game.careArt.state.fluffs[i] === 0, who));

  // 4. 쓰임: 작업대에서 만들고, 장터에서 팔고, 수첩에서 본다
  await g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), s = FACILITIES.work.stand, G = window.__game; G.character.setPlace('yard', s.x, s.z, Math.PI); G.view.snapFocus(s.x, s.z); G.life.action('life:work'); });
  await page.waitForSelector('[data-make=apple_pie]'); await page.locator('[data-make=apple_pie]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await shot('bench');
  await page.locator('[data-make=apple_pie]').tap();
  say('작업대에서 꿀사과 파이를 만든다', await until(() => window.__game.care.store.state.made.apple_pie === 1));
  const kept = await g(async () => { const { madeCounts } = await import('./src/farm-goods.js'), G = window.__game; return { count: madeCounts(G.store.state, G.farm.store.state, G.care.store.state).apple_pie, hidden: document.getElementById('tool-apple_pie').hidden, other: document.getElementById('tool-wool_rug').hidden }; });
  say('만든 것만 꾸미기 목록에 보이고 하나를 놓을 수 있다', kept.count.available === 1 && !kept.hidden && kept.other, kept);
  await g(() => window.__game.life.closePanel());
  const trade = await g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), s = FACILITIES.market.stand, G = window.__game; G.character.setPlace('yard', s.x, s.z, Math.PI); const list = G.market.sellables().map((x) => [x.id, x.have]), before = G.market.coins(), r = await G.market.sell('wool', 1); return { list, r, gained: G.market.coins() - before, left: G.market.sellables().find((x) => x.id === 'wool')?.have }; });
  say('장터에 농원의 것이 나오고 판 만큼 잎전이 는다', JSON.stringify(trade.list) === '[["apple",4],["honey",4],["wool",2]]' && trade.r.ok && trade.gained === trade.r.coins && trade.gained >= 8 && trade.left === 1, trade);
  await boot();
  say('다시 열어도 그대로다', await g((i) => { const s = window.__game.care.store.state; return s.got.apple.count === 6 && s.hive.spot === 'flower' && s.made.apple_pie === 1 && s.sold.wool === 1 && s.sheep[i].brushed === 0 && s.sheep[i].at > 0; }, who));
  await page.locator('#fish-log').tap(); await page.locator('#log-tab-farm').tap();
  say('수첩의 농사 칸 아래에 농원에서 거둔 것이 보인다', await g(() => [...document.querySelectorAll('#care-list li')].map((x) => x.dataset.kind || x.dataset.made).join()) === 'apple,honey,wool,apple_pie'); await page.locator('#care-list').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await shot('book');
  await page.locator('#log-tab-prints').tap(); say('발자취에 농원 줄이 있다', /농원/.test(await page.locator('#log-prints').textContent()) && /13개 거둠/.test(await page.locator('#log-prints').textContent()));
  // 5. 농원에서만 번 잎전으로 사고, 주민에게 하루 하나만 건네고, 두 탭에서 따도 한 번만 적힌다
  await g(([k, v]) => { window.localStorage.clear(); window.localStorage.setItem(k, v); }, [CARE_KEY, serializeCare({ ...createCareState(), got: { apple: { count: 40, first: '2026-12-20' }, honey: { count: 5, first: '2026-12-20' } }, sold: { apple: 30 }, earned: 180 })]); await boot();
  const bought = await g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), at = FACILITIES.market.stand, G = window.__game; G.character.setPlace('yard', at.x, at.z, Math.PI); const before = G.market.coins(), item = G.market.stall()[0], r = await G.market.buy(item.id ?? item); return { before, ok: r.ok, after: G.market.coins(), reason: r.reason }; });
  say('농원에서 번 잎전으로 장터의 물건을 산다', bought.before === 180 && bought.ok && bought.after < 180, bought);
  const gave = await g(async () => { const N = window.__game.neighbors; await N.book.talk?.('dani'); const a = await N.handOver('dani', 'honey'), b = await N.handOver('dani', 'apple'); return { a: a.ok, b: b.ok, why: b.reason, left: N.giftables().filter((x) => ['apple', 'honey'].includes(x.id)).map((x) => [x.id, x.have]), at: window.__game.care.store.state.gifts.dani?.last }; });
  say('주민에게 꿀을 건네고, 같은 날 사과는 더 건네지 못한다', gave.a && !gave.b && JSON.stringify(gave.left) === '[["apple",10],["honey",4]]' && !!gave.at, gave);
  const twin = await page.context().newPage(); await twin.goto(page.url()); await twin.waitForFunction(() => window.__ready === true, null, { timeout: 90000 }); // CI 기계가 느린 날에는 두 화면을 함께 그리느라 40초를 넘겼다(2026-12-24)
  const cut = { type: 'shear', sheep: 0, at: Date.now(), day: '2026-12-24' }, both = await Promise.all([page, twin].map((p) => p.evaluate((c) => window.__game.care.give(c).then((r) => r.ok), cut)));
  say('두 탭에서 같은 양을 깎아도 한 번만 된다', both.filter(Boolean).length === 1 && (await saved()).got.wool.count === 1, both); await twin.close();
  // 6. 저장하지 못하면 따기 전으로 돌아간다. 앞선 시계로 적힌 때는 지금으로 당긴다
  const failed = await g(async (k) => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (key === k) throw new Error('가득'); return real.call(this, key, v); }; const G = window.__game, r = await G.care.give({ type: 'pickApple', tree: 0, at: Date.now(), day: '2026-12-24' }); Storage.prototype.setItem = real; return { ok: r.ok, n: G.care.store.state.got.apple.count }; }, CARE_KEY);
  say('저장 공간이 없으면 따기 전으로 돌아가고 까닭을 알린다', !failed.ok && failed.n === 40, failed);
  await g(([k, v]) => window.localStorage.setItem(k, v), [CARE_KEY, serializeCare({ ...createCareState(), trees: [Date.now() + 90 * 24 * HOUR, 0, 0] })]); await boot();
  say('앞선 시계로 딴 나무는 지금부터 다시 자란다', await until(() => { const at = JSON.parse(window.localStorage.getItem('maeul:care')).trees[0]; return at > 0 && at <= Date.now(); }));
  say('쪽 오류가 없다', !errors.length, errors.slice(0, 3));
}
