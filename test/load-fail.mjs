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
}
