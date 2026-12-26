// 파일 하나를 받지 못했을 때 여는 화면에서 말없이 멈추지 않는가(2026-12-25)
//   TOUCH=1 node tools/shot.mjs / shots/load-fail 390 844 test/load-fail.mjs
export default async function loadFail(page, { out, logs }) {
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const origin = new URL(page.url()).origin;
  for (const [path, file] of [['/', 'market-play.js'], ['/island.html', 'isle-play.js'], ['/wood.html', 'wood-play.js'], ['/shelter.html', 'shelter-play.js'], ['/music.html', 'music-play.js']]) {
    let blocked = 0; const stop = (route) => { blocked++; return route.abort(); };
    await page.route(`**/src/${file}`, stop);
    await page.goto(origin + path, { waitUntil: 'load' });
    const button = page.locator('#load-again'); await button.waitFor({ timeout: 20000 }).catch(() => {});
    const seen = await page.evaluate(() => { const b = document.getElementById('load-again'), r = b?.getBoundingClientRect(); return b && { text: b.parentElement.textContent, height: r.height, hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b, count: document.querySelectorAll('#load-again').length }; });
    say(`${path} 받지 못하면 알리고 다시 열 단추를 준다`, blocked > 0 && !!seen?.hit && seen.height >= 40 && seen.count === 1 && seen.text === '다 받지 못했습니다.다시 열기', { blocked, seen });
    if (path === '/') { await page.waitForTimeout(600); await page.screenshot({ path: `${out}.png` }); }
    await page.unroute(`**/src/${file}`, stop);
    if (path !== '/') continue;
    await Promise.all([page.waitForEvent('load'), button.tap()]);
    say('누르면 다시 열려 마을이 나온다', await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }).then(() => true, () => false));
  }
  // 받지 못했다는 소식도 없이 멈춘 때: 20초 뒤에 단추가 나오고, 뒤늦게 다 오면 사라진다. 시계를 빨리 돌려 본다
  let held = 0, release; const gate = new Promise((r) => { release = r; }), wait = async (route) => { held++; await gate; await route.continue(); };
  await page.addInitScript(() => { const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms === 20000 ? 1500 : ms, ...a); });
  await page.route('**/src/market-play.js', wait); await page.goto(`${origin}/`, { waitUntil: 'commit' });
  const late = await page.waitForSelector('#load-again', { timeout: 20000 }).then(() => page.evaluate(() => document.getElementById('loading').textContent), () => '');
  say('오래 걸리면 다시 열 단추를 준다', late === '여는 데 오래 걸립니다.다시 열기' && held > 0, { late, held });
  release();
  say('뒤늦게 다 받으면 단추가 사라지고 마을이 나온다', await page.waitForFunction(() => window.__ready === true && document.getElementById('loading').hidden, null, { timeout: 60000 }).then(() => true, () => false));
  // 여는 화면이 없는 작은 연주도 오래 걸리면 단추가 나온다
  let free; const shut = new Promise((r) => { free = r; }), keep = async (route) => { await shut; await route.continue().catch(() => {}); };
  await page.route('**/src/music-play.js', keep); await page.goto(`${origin}/music.html`, { waitUntil: 'commit' });
  say('작은 연주도 오래 걸리면 다시 열 단추를 준다', await page.waitForSelector('#load-again', { timeout: 15000 }).then(() => true, () => false)); free(); await page.unroute('**/src/music-play.js', keep);
  // 쪽이 스스로 알린 실패는 덮지 않는다
  await page.route('**/assets/models.json', (route) => route.abort()); await page.goto(`${origin}/island.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('loading').textContent.includes('못했습니다'), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(2500);
  const told = await page.evaluate(() => document.getElementById('loading').textContent); say('섬이 알린 실패를 덮지 않는다', told === '섬을 열지 못했습니다. 마을로 돌아가 주세요.', told); await page.unroute('**/assets/models.json');
  // 옛 파일과 새 파일이 섞여 이름이 맞지 않을 때: 저절로 한 번 새로 받아 연다. 그래도 섞여 있으면 알리고, 누르면 다시 받는다
  // 일부러 낸 오류라 다른 쪽에서 본다(shot.mjs 가 쪽 오류를 실패로 센다)
  const other = await page.context().newPage(); let mixed = true; const fetched = new Set(); other.on('request', (r) => { if (r.resourceType() === 'fetch' && r.url().endsWith('.js')) fetched.add(r.url()); });
  await other.route('**/src/market-play.js', async (route) => { if (!mixed) return route.continue(); const got = await route.fetch(); return route.fulfill({ response: got, body: (await got.text()).replace('export function createMarket(', 'export function createMarketOld(') }); });
  let opened = 0; other.on('framenavigated', () => { opened++; if (opened === 2 && !stay) mixed = false; }); let stay = false;
  await other.goto(`${origin}/`, { waitUntil: 'load' }); say('파일이 섞이면 저절로 새로 받아 연다', await other.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }).then(() => fetched.size > 100 && opened === 2, () => false), { opened, fetched: fetched.size });
  mixed = stay = true; opened = 0; fetched.clear(); await other.evaluate(() => sessionStorage.removeItem('maeul-renew')); await other.goto(`${origin}/`, { waitUntil: 'load' }).catch(() => {}); const odd = other.locator('#load-again');
  const text = await odd.waitFor({ timeout: 15000 }).then(() => other.evaluate(() => document.getElementById('loading').textContent), () => ''); say('새로 받아도 섞여 있으면 되풀이하지 않고 알린다', text === '다 받지 못했습니다.다시 열기' && opened === 2, { text, opened });
  mixed = false; await odd.tap(); say('누르면 파일을 새로 받아 연다', await other.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }).then(() => fetched.size > 100, () => false), String(fetched.size)); await other.close();
  // 없어도 되는 것(여는 화면의 그림)만 받지 못했으면 단추 없이 연다
  await page.route('**/src/loading-canvas.js', (route) => route.abort()); await page.addInitScript(() => { window.__again = 0; new MutationObserver(() => { if (document.getElementById('load-again')) window.__again++; }).observe(document, { subtree: true, childList: true }); });
  await page.goto(`${origin}/`, { waitUntil: 'load' }); say('여는 화면의 그림만 받지 못하면 그냥 연다', await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }).then(() => true, () => false) && await page.evaluate(() => window.__again === 0));
}
