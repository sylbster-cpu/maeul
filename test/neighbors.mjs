// 마을 주민(15단계, 2026-12-23): 때에 따라 나와 있는 자리, 눌러서 다가가 이야기하기, 가진 것 건네기와 보유량, 수첩의 이웃 칸.
//   TOUCH=1 node tools/shot.mjs / shots/neighbors 390 844 test/neighbors.mjs
// 시험은 흉내 낸 손가락 입력이고 실제 휴대폰 확인이 아니다
import { FARM_KEY, FARM_VERSION, PLOTS } from '../src/farming.js';
import { GATHER_KEY } from '../src/gathering.js';
import { FISHING_KEY } from '../src/fishing.js';
import { NEIGHBORS, NEIGHBOR_KEY } from '../src/neighbors.js';

const D = '2026-12-20';
const RECORDS = {
  // 옛 판(건넨 것이 없던 농사 7판, 채집 4판)에서 시작한다
  [FARM_KEY]: JSON.stringify({ format: 'farm-log', version: 7, seeds: {}, plots: PLOTS.map(() => null), crops: { turnip: { count: 5, first: D }, strawberry: { count: 1, first: D } }, day: null, picked: [], made: { turnip_basket: 1 }, shareDay: null, shares: [], seeded: {} }),
  [GATHER_KEY]: JSON.stringify({ format: 'gather-log', version: 4, log: { pinecone: { best: 8, first: D, count: 2 } }, day: null, picked: [], spent: {}, made: {} }),
  [FISHING_KEY]: JSON.stringify({ format: 'fishing-log', version: 2, log: { mackerel: { best: 30, first: D, count: 1 } } }),
  [NEIGHBOR_KEY]: JSON.stringify({ version: 1, met: { dani: { first: D, last: '2026-12-22', days: 2 } } }),
};

export default async function neighbors(page, { out, logs }) {
  page.setDefaultTimeout(8000); // 누를 것이 없으면 오래 기다리지 않고 알린다
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const saved = (key) => g((k) => JSON.parse(window.localStorage.getItem(k)), key);
  const person = (who) => g((w) => window.__game.neighbors.people.find((p) => p.who === w), who);
  const stand = async (who, dx, dz) => { const { pos } = await person(who); await g(([x, z, ax, az]) => { const G = window.__game; G.character.setPlace('yard', x + ax, z + az, 0); G.view.snapFocus(x + ax, z + az); }, [pos.x, pos.z, dx, dz]); await until((w) => window.__game.neighbors.people.find((p) => p.who === w).shown, who); await frames(4); };
  const opened = () => until(() => document.querySelector('#village-life-panel[open][data-panel=neighbor] #neighbor-choices button') && window.__game.neighbors.talking);
  // 말을 끝까지 넘긴다. 넘긴 말을 모두 돌려준다
  const speaking = () => g(() => document.getElementById('village-life-panel').hasAttribute('data-speaking'));
  const hear = async () => { const heard = [await text('#neighbor-line')]; for (let i = 0; i < 9 && await speaking(); i++) { await page.waitForTimeout(380); await page.locator('.talk-next').tap(); await page.waitForTimeout(40); heard.push(await text('#neighbor-line')); } await page.waitForTimeout(400); return heard; };
  let heard = [];
  const openTalk = async () => { const ok = await opened(); heard = ok ? await hear() : []; return ok; };
  const text = (sel) => g((s) => document.querySelector(s)?.textContent || '', sel);
  const closeTalk = async () => { await page.locator('#village-life-panel .life-close').tap(); await until(() => !window.__game.neighbors.talking); };
  const start = async (records) => { await g((list) => { window.localStorage.clear(); for (const [k, v] of Object.entries(list)) window.localStorage.setItem(k, v); }, records); await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await frames(4); };

  await start(RECORDS);
  // 1. 멀리 있는 주민은 그리지 않고, 다가가면 보이며 이름표가 뜬다
  await g(() => window.__game.character.setPlace('yard', 30.5, 20.5, 0)); await frames(3);
  say('멀리 있는 주민은 세우지 않는다', !(await person('dani')).shown && !(await person('boreum')).shown);
  const d0 = NEIGHBORS.dani.spots.day[0];
  await stand('dani', 6, 3);
  const seen = await person('dani');
  say('낮의 단이는 광장 작업대 옆에 있다', Math.hypot(seen.pos.x - d0.x, seen.pos.z - d0.z) < 3, seen.pos);
  say('이야기해 본 주민은 이름이, 아닌 주민은 "주민"이 뜬다', seen.tag === '단이', seen.tag);

  // 2. 주민을 누르면 곁으로 걸어가 이야기가 열린다
  const at = await g((w) => { const G = window.__game, p = G.neighbors.people.find((x) => x.who === w).pos; return G.view.screenPoint(p.x, p.z, 1); }, 'dani');
  await page.touchscreen.tap(at.x, at.y);
  say('누르면 그리로 걷는다', await until(() => window.__game.neighbors.pending === 'dani' || window.__game.neighbors.talking === 'dani'));
  say('닿으면 이야기가 열린다', await openTalk(), await text('#neighbor-line'));
  const near = await g(() => { const G = window.__game, p = G.neighbors.people[0].pos, c = G.character.pos; return { d: Math.hypot(p.x - c.x, p.z - c.z), line: document.getElementById('neighbor-line').textContent.length }; });
  say('주민과 겹치지 않게 곁에 선다', near.d > 0.8 && near.d < 2.4 && near.line > 5, near);
  await until(() => /가까워/.test(document.getElementById('neighbor-status').textContent));
  const day = await g(() => window.__game.gathering.day);
  const met = await saved(NEIGHBOR_KEY);
  say('오늘 이야기한 것을 한 번 적는다(첫날은 그대로)', met.met.dani.days === 3 && met.met.dani.last === day && met.met.dani.first === D, met);
  const box = await g(() => { const r = document.getElementById('village-life-panel').getBoundingClientRect(), G = window.__game, p = G.neighbors.people[0].pos; const lap = [...document.querySelectorAll('.talk-box, .talk-choices')].some((e) => { const q = e.getBoundingClientRect(), f = G.view.screenPoint(p.x, p.z, 1.4); return f.x > q.left && f.x < q.right && f.y > q.top; }); return { lap, top: r.top, left: r.left, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight, head: G.view.screenPoint(p.x, p.z, 1.4).y, small: [...document.querySelectorAll('#village-life-panel button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).length }; });
  say('창이 화면 안에 있고 단추가 44칸 이상이다', box.left >= 0 && box.right <= box.w && box.top >= 0 && box.bottom <= box.h && box.small === 0, box);
  say('이야기하는 동안 주민의 얼굴이 창에 가리지 않는다', !box.lap, box);
  await page.screenshot({ path: `${out}-1-talk.png` });
  const line1 = heard.join(' '); await page.locator('#neighbor-choices button').first().tap(); const line2 = (await hear()).join(' ');
  say('더 이야기하면 다른 말을 한다', line2 && line1 !== line2, line2);

  // 3. 건네기: 가진 것만 보이고, 하나만 줄고, 하루 하나다
  // 같은 자리를 잇달아 두 번 누른다. 목록만 열리고, 손가락 아래에 막 나온 것을 건네지 않는다
  await g(() => { const r = document.querySelector('#neighbor-choices [data-act=gift]').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (let i = 0; i < 2; i++) document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y })); }); await page.waitForTimeout(400);
  say('건네기를 두 번 눌러도 목록만 열리고 아무것도 건네지 않는다', await g(() => !!document.querySelector('[data-gift]') && !document.getElementById('village-life-panel').hasAttribute('data-speaking')));
  const items = await g(() => [...document.querySelectorAll('[data-gift]')].map((b) => b.textContent));
  say('가진 것만 수와 함께 보인다(바구니를 만든 순무는 뺀다)', JSON.stringify(items) === JSON.stringify(['순무가진 것 2개', '딸기가진 것 1개', '고등어가진 것 1마리', '솔방울가진 것 2개']), items);
  await page.screenshot({ path: `${out}-2-choose.png` });
  // 같은 단추를 잇달아 누르고, 다른 것도 함께 누른 것으로 만든다
  await g(() => { const b = document.querySelector('[data-gift=strawberry]'), c = document.querySelector('[data-gift=turnip]'); b.click(); b.click(); c.click(); });
  await until(() => /이웃이 되었습니다/.test(document.getElementById('neighbor-status').textContent));
  const farm1 = await saved(FARM_KEY);
  say('잇달아 눌러도 하나만 건네고, 농사 기록 하나에 함께 적힌다', JSON.stringify(farm1.gifts) === JSON.stringify({ dani: { items: { strawberry: 1 }, last: day } }) && farm1.crops.strawberry.count === 1 && farm1.crops.turnip.count === 5 && farm1.version === FARM_VERSION, farm1.gifts);
  const thanks = await hear(); say('건네면 고맙다는 말도 끊어서 한다', thanks.length >= 2 && thanks.every((t) => t.length <= 46), thanks);
  say('가까운 이웃이 되면 이야기를 하나 꺼낸다', /이야기 듣기/.test(await text('#neighbor-choices')), await text('#neighbor-status'));
  say('오늘은 더 건넬 수 없다', await g(() => document.querySelector('[data-act=gift]').disabled));
  await page.locator('#neighbor-choices button').first().tap();
  const mid = await g(() => ({ choices: getComputedStyle(document.querySelector('.talk-choices')).display, line: document.getElementById('neighbor-line').textContent })); await page.screenshot({ path: `${out}-3-story.png` });
  say('말하는 동안에는 고를 단추가 보이지 않고 한 번에 짧게 말한다', mid.choices === 'none' && mid.line.length <= 46, mid);
  await page.touchscreen.tap(20, 120); say('상자 밖을 눌러도 다음 말로 넘어간다', (await text('#neighbor-line')) !== mid.line);
  await page.screenshot({ path: `${out}-3b-next.png` }); await hear();
  await closeTalk();
  const own = await g(() => window.__game.neighbors.giftables().map((x) => x.id + x.have));
  say('건넨 것은 가진 것에서 빠진다', own.join() === 'turnip2,mackerel1,pinecone2', own);

  // 4. 다른 탭: 이미 건넨 날에는 다시 건네지 못하고, 두 탭이 함께 건네도 하나만 적힌다
  const other = await page.context().newPage(); await other.goto(page.url()); await other.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const twice = await other.evaluate(() => window.__game.neighbors.handOver('dani', 'turnip'));
  say('다른 탭에서도 오늘 건넨 것을 안다', twice.ok === false && twice.again === true, twice);
  const both = await Promise.all([g(() => window.__game.neighbors.handOver('haesol', 'mackerel')), other.evaluate(() => window.__game.neighbors.handOver('haesol', 'pinecone'))]);
  const f2 = await saved(FARM_KEY), g2 = await saved(GATHER_KEY);
  say('두 탭이 함께 건네도 한쪽만 되고 하나만 적힌다', both.filter((r) => r.ok).length === 1 && (f2.gifts?.haesol ? 1 : 0) + (g2.gifts?.haesol ? 1 : 0) === 1, { both, 농사: f2.gifts, 채집: g2.gifts });
  await other.close();
  // 다른 탭이 집을 저장하면 이 탭은 집을 지키려고 스스로 멈춘다(main.js 의 stopStaleTab). 다시 열고 이어간다
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await frames(4); await stand('dani', 1.5, 0);

  // 5. 저장하지 못하면 건네지 않은 것이다
  const before = await g((k) => window.localStorage.getItem(k), FARM_KEY);
  const failed = await g(async (key) => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function set(k, v) { if (k === key) throw new Error('가득 참'); return real.call(this, k, v); };
    const r = await window.__game.neighbors.handOver('boreum', 'turnip'); Storage.prototype.setItem = real; return { r, left: window.__game.neighbors.giftables().find((x) => x.id === 'turnip')?.have }; }, FARM_KEY);
  say('저장하지 못하면 건네지 않은 것이고 가진 수도 그대로다', failed.r.ok === false && failed.left === 2 && before === await g((k) => window.localStorage.getItem(k), FARM_KEY), failed);

  // 6. 수첩: 만난 주민만, 좋아하는 것은 건네 본 것만. 찾아가기
  await page.locator('#fish-log').tap(); await frames(2); await page.locator('#log-tab-people').tap(); await frames(2);
  const tab = await g(() => ({ rows: [...document.querySelectorAll('#neighbor-list li')].map((li) => li.dataset.who), text: document.querySelector('#neighbor-list [data-who=dani]').textContent, note: document.getElementById('neighbor-note').textContent,
    over: document.querySelector('#fish-layer .share-panel').scrollWidth - document.querySelector('#fish-layer .share-panel').clientWidth, tabs: [...document.querySelectorAll('.log-tabs button')].every((b) => { const r = b.getBoundingClientRect(), p = b.closest('.share-panel').getBoundingClientRect(); return r.right <= p.right && r.height >= 43.5; }) }));
  say('수첩에 가까워진 주민과 좋아하는 것, 들은 이야기가 적힌다', tab.rows[0] === 'dani' && !tab.rows.includes('boreum') && /가까운 이웃/.test(tab.text) && /좋아하는 것: 딸기/.test(tab.text) && /첫 순무/.test(tab.text), tab);
  say('칸이 여섯이어도 창 밖으로 나가지 않는다', tab.over <= 0 && tab.tabs, tab.over);
  await page.screenshot({ path: `${out}-4-book.png` });
  await g(() => window.__game.character.setPlace('yard', 12.5, -21.5, 0)); await page.locator('[data-visit=dani]').tap();
  say('찾아가기를 누르면 수첩이 닫히고 그 주민에게 걸어가 이야기가 열린다', await openTalk() && await g(() => document.getElementById('fish-layer').hidden), await g(() => { const G = window.__game, c = G.character; return { 나: c.pos, 걷는중: c.walking, 막힘: c.routeBlocked, 기다림: G.neighbors.pending, 주민: G.neighbors.people[0], 알림: document.getElementById('toast')?.textContent }; }));
  say('오늘 두 번째 이야기는 세지 않는다', (await saved(NEIGHBOR_KEY)).met.dani.days === 3);
  await closeTalk();

  // 꾸미기 중에 찾아가면 걷기로 돌아온다. 닿기 전에 멈추거나 다른 창을 열면 이야기가 열리지 않는다
  await g(() => { const G = window.__game; G.character.setPlace('yard', 12.5, -21.5, 0); G.input.setMode('build'); G.neighbors.visit('dani'); });
  say('꾸미기 중에 찾아가면 걷기로 돌아온다', await g(() => window.__game.input.state.mode === 'walk' && window.__game.neighbors.pending === 'dani'));
  await until(() => { const G = window.__game, p = G.neighbors.people[0].pos, c = G.character.pos; if (Math.hypot(p.x - c.x, p.z - c.z) < 2.3) { G.character.stop(); return true; } return false; });
  await frames(6);
  say('닿기 전에 멈추면 이야기가 열리지 않는다', await g(() => !window.__game.neighbors.talking && !window.__game.neighbors.pending));
  await g(() => { const G = window.__game; G.character.setPlace('yard', 14.5, -24.5, 0); G.neighbors.visit('dani'); }); await page.locator('#fish-log').tap();
  await until(() => !window.__game.neighbors.pending); await frames(4);
  say('걷는 동안 연 창 위에 이야기를 덮지 않는다', await g(() => !window.__game.neighbors.talking && !document.getElementById('fish-layer').hidden)); await page.locator('#fish-close').tap();
  await stand('dani', 1.4, 0); await g(() => { const G = window.__game; G.input.setMode('build'); G.neighbors.visit('dani'); });
  say('꾸미기 중에 곁에서 찾아가도 걷기로 돌아온 뒤 이야기한다', await openTalk() && await g(() => window.__game.input.state.mode === 'walk')); await closeTalk();
  // 화면 밖의 주민은 그리지 않는다
  const from = (x, z) => g(async ([x, z]) => {
    const G = window.__game; G.character.setPlace('yard', x, z, 0); G.view.snapFocus(x, z); await new Promise((r) => setTimeout(r, 1200));
    const p = G.neighbors.people[0], at = G.view.screenPoint(p.pos.x, p.pos.z, 1); return { shown: p.shown, drawn: p.drawn, at: [Math.round(at.x), Math.round(at.y)], inside: at.x > 0 && at.x < innerWidth && at.y > 0 && at.y < innerHeight };
  }, [x, z]);
  const away = await from(12.5, 14), into = await from(17, -28);
  say('화면 밖의 주민은 그리지 않고, 화면 안이면 그린다', away.shown && !away.inside && !away.drawn && into.inside && into.drawn, { away, into });

  // 7. 다시 열어도 그대로다. 때가 바뀌면 다른 곳에 있다
  await page.goto(page.url().replace(/\/(\?.*)?$/, '/?hour=22')); await ready(); await frames(4);
  const night = await g(() => ({ bond: window.__game.neighbors.bond('dani'), items: window.__game.neighbors.giftables().map((x) => x.id), people: window.__game.neighbors.people.map((p) => [p.who, p.pos.x, p.pos.z]) }));
  say('다시 열어도 가까워진 정도와 가진 것이 그대로다', night.bond === 2 && !night.items.includes('strawberry'), night);
  const n0 = NEIGHBORS.haesol.spots.night[0], hs = night.people.find((p) => p[0] === 'haesol');
  say('밤의 해솔은 광장에 있다', Math.hypot(hs[1] - n0.x, hs[2] - n0.z) < 3, hs);
  await stand('boreum', 1.5, 0); await until(() => !document.querySelector('.life-actions [data-act=neighbor]')?.disabled && document.querySelector('.life-actions [data-act=neighbor]'));
  say('아직 모르는 주민은 이름을 밝히지 않는다', /^주민과/.test(await text('.life-actions [data-act=neighbor]')) && (await person('boreum')).tag === '주민');
  await page.locator('.life-actions [data-act=neighbor]').first().tap();
  say('곁에서는 단추로 이야기한다. 처음에는 이름을 소개한다', await openTalk() && /보름/.test(heard.join(' ')) && heard.length >= 2, heard);
  await page.screenshot({ path: `${out}-5-night.png` });
  await closeTalk();
  // 8. 집 안에서는 단추도 이름표도 없다
  await g(() => window.__game.travel.toggle()); await until(() => window.__game.character.place !== 'yard', null, 8000); await frames(5);
  say('집 안에서는 이름표와 단추가 없다', await g(() => window.__game.character.place !== 'yard' && ![...document.querySelectorAll('.friend-tag')].some((t) => !t.hidden) && !document.querySelector('.life-actions:not([hidden]) [data-act=neighbor]')));
  await g(() => window.localStorage.clear());
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
