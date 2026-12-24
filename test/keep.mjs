// 마을 보관(22단계): 담아서 다른 브라우저에서 열고, 바꾸기 전으로 되돌린다. 끊긴 것을 되돌리는지도 본다
//   TOUCH=1 node tools/shot.mjs / shots/keep 390 844 test/keep.mjs
import fs from 'node:fs';
import { menuClick, menuVisible } from './helpers/menu.mjs';
import { FISH, FISH_ORDER, FISHING_VERSION } from '../src/fishing.js';

export default async function keepTour(page, { out, logs }) {
  const say = (name, ok, info = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`);
  const ready = (p) => p.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const get = (p, key) => p.evaluate((k) => localStorage.getItem(k), key), shown = (p, sel) => p.locator(sel).isVisible(), status = (p) => p.locator('#keep-status').textContent();
  const until = (p, text) => p.waitForFunction((t) => document.getElementById('keep-status').textContent.includes(t), text, { timeout: 20000 }).then(() => true, () => false);
  const panel = (p) => p.evaluate(() => { const r = document.querySelector('#keep-layer .share-panel'), b = document.getElementById('keep-close').getBoundingClientRect(), q = r.getBoundingClientRect(); return { h: Math.round(q.height), close: Math.round(b.top - q.top), over: r.scrollHeight - r.clientHeight, in: q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth }; });
  const fish = FISH_ORDER[0], log = JSON.stringify({ format: 'fishing-log', version: FISHING_VERSION, log: { [fish]: { count: 4, best: +((FISH[fish].min + FISH[fish].max) / 2).toFixed(1), first: '2026-12-01' } } });
  page.setDefaultNavigationTimeout(90000);
  await ready(page);
  await page.evaluate((log) => { localStorage.setItem('house-lab-web:fishing', log); localStorage.setItem('maeul:shelter:abcdefgh:recent', 'Z'.repeat(20)); window.__game.store.dispatch({ type: 'setExterior', slot: 'roof', value: 'slate' }); }, log);

  // 담기
  await menuClick(page, '#keep-action'); await page.waitForTimeout(700);
  const size = await panel(page); say('창이 화면 안에 들고 넘치지 않는다', size.in && size.over <= 0, size);
  say('처음에는 바꾸기 전 마을로 돌아가는 단추가 없다', !(await shown(page, '#keep-back')));
  await page.screenshot({ path: `${out}-home.png` });
  const [down] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#keep-file')]);
  const text = fs.readFileSync(await down.path(), 'utf8');
  say('파일로 저장된다', /^maeul-\d{4}-\d\d-\d\d\.txt$/.test(down.suggestedFilename()) && /maeul-keep:g:[\w-]+:end/.test(text), `${down.suggestedFilename()} ${text.length}자`);
  say('쉼터 주소는 담기지 않는다', !(await page.evaluate(async (t) => JSON.stringify((await (await import('./src/keep.js')).readPack(t)).pack), text)).includes('ZZZZ'));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('#keep-copy'); await until(page, '복사했어요');
  say('글로 복사하면 같은 것이 담긴다', (await page.evaluate(async () => { const { readPack } = await import('./src/keep.js'), r = await readPack(await navigator.clipboard.readText()); return r.ok && r.pack.parts['house-lab-web:fishing']; })) === log, await status(page));
  await page.click('#keep-open'); say('여는 칸으로 바꿔도 창의 크기와 닫기의 자리가 같다', JSON.stringify(await panel(page)) === JSON.stringify(size), await panel(page));
  await page.screenshot({ path: `${out}-read.png` });
  await page.fill('#keep-text', text.slice(0, -30)); await page.click('#keep-next');
  say('잘린 글은 까닭을 알리고 열지 않는다', await until(page, '끝까지') && await shown(page, '#keep-read'), await status(page));
  // 창 뒤의 게임이 키를 받지 않는다
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('b'); say('창이 떠 있으면 키보드가 뒤의 게임에 닿지 않는다', await page.evaluate(() => document.body.dataset.mode !== 'build'));
  await page.click('#keep-cancel');
  // 복사가 막힌 브라우저, 단추가 가장 많을 때
  // 공유가 되는 브라우저인 척하면 게임이 「보내기」를 보인다(시험이 직접 켜면 담기를 마친 게임이 다시 숨긴다)
  await page.evaluate(() => { navigator.canShare = () => true; });
  await page.click('#keep-close'); await menuClick(page, '#keep-action'); await page.waitForFunction(() => !document.getElementById('keep-send').hidden, null, { timeout: 20000 });
  await page.evaluate(() => { document.getElementById('keep-back').hidden = false; navigator.clipboard.writeText = () => Promise.reject(new Error('막힘')); window.__exec = document.execCommand; document.execCommand = () => false; });
  const seen = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(), q = document.querySelector('#keep-layer .share-panel').getBoundingClientRect(); return r.height > 0 && r.top >= q.top && r.bottom <= Math.min(q.bottom, innerHeight); }, sel);
  say('단추가 가장 많아도 닫기가 보인다', await seen('#keep-close') && await seen('#keep-status')); await page.screenshot({ path: `${out}-many.png` });
  await page.click('#keep-copy'); await page.waitForFunction(() => !document.getElementById('keep-out').hidden, null, { timeout: 20000 }).catch(() => {});
  say('복사가 막히면 글을 보여 주고 어떻게 할지 알린다', await seen('#keep-out p') && await seen('#keep-code') && await seen('#keep-close') && (await page.locator('#keep-code').inputValue()).includes(':end')); await page.waitForTimeout(400); await page.screenshot({ path: `${out}-out.png` });
  await page.evaluate(() => { document.execCommand = window.__exec; }); await page.click('#keep-done'); await page.keyboard.press('Escape'); say('Esc 로 닫힌다', !(await shown(page, '#keep-layer')));
  // 공유가 끝나지 않거나 고른 파일이 오지 않아도 닫고 다시 쓸 수 있다
  await menuClick(page, '#keep-action'); await page.evaluate(() => { navigator.share = () => new Promise(() => {}); }); await page.click('#keep-send'); await page.click('#keep-close'); await menuClick(page, '#keep-action');
  const [again] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), page.click('#keep-file')]); say('끝나지 않은 공유가 있어도 다시 열면 담을 수 있다', !!again);
  await page.evaluate(() => { File.prototype.text = () => new Promise(() => {}); }); await page.click('#keep-open'); await page.setInputFiles('#keep-input', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await until(page, '여는 중'); await page.click('#keep-close'); say('파일이 오지 않아도 닫을 수 있다', !(await shown(page, '#keep-layer'))); say('닫으면 창이 사라진다', !(await shown(page, '#keep-layer')));

  // 다른 브라우저(저장소가 따로다)
  const other = await page.context().browser().newContext({ viewport: page.viewportSize(), hasTouch: true, isMobile: true, colorScheme: process.env.SCHEME || 'light' });
  await other.addInitScript(() => { window.__when = { hour: 12, weather: 'clear', season: 'summer' }; });
  // 알림이 뜬 순간에 불러오는 화면이 걷혀 있었는지 적는다(글은 숨은 뒤에도 남으므로 나중에 보면 알 수 없다)
  await other.addInitScript(() => new MutationObserver(() => { const t = document.getElementById('toast'), l = document.getElementById('loading'); if (!window.__told && t && !t.hidden && t.textContent.includes('보관한 마을을 열었어요')) window.__told = { loaded: !!l?.hidden }; }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] }));
  const p2 = await other.newPage(); p2.setDefaultNavigationTimeout(90000); p2.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await p2.goto(page.url()); await ready(p2);
  await p2.evaluate(() => { localStorage.setItem('maeul:fps', '0'); window.__game.store.dispatch({ type: 'setExterior', slot: 'roof', value: 'moss' }); window.__game.saveNow(); });
  const state = async () => JSON.stringify(JSON.parse(await get(p2, 'house-lab-web:save')).state), was = await state();
  await menuClick(p2, '#keep-action'); await p2.click('#keep-open');
  await p2.setInputFiles('#keep-input', { name: '마을.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await p2.waitForFunction(() => !document.getElementById('keep-ask').hidden, null, { timeout: 20000 }); await p2.waitForTimeout(400);
  const lines = await p2.evaluate(() => ['keep-when', 'keep-what', 'keep-now'].map((id) => document.getElementById(id).textContent));
  say('바꾸기 전에 두 마을을 견주어 보인다', /에 담은 마을/.test(lines[0]) && lines[1].includes('낚시 1종') && !lines[2].includes('낚시'), lines);
  say('묻는 칸도 크기가 같고 넘치지 않는다', (await panel(p2)).h === size.h && (await panel(p2)).over <= 0, await panel(p2)); await p2.screenshot({ path: `${out}-ask.png` });
  await p2.click('#keep-no'); say('그만두면 아무것도 바뀌지 않는다', (await state()) === was && (await get(p2, 'maeul:before-keep')) === null);
  await p2.fill('#keep-text', text.replace(/(.{50})/g, '$1\n')); await p2.click('#keep-next'); await p2.waitForFunction(() => !document.getElementById('keep-ask').hidden);
  await Promise.all([p2.waitForEvent('load', { timeout: 60000 }), p2.click('#keep-yes')]); await ready(p2);
  say('줄이 바뀐 글로도 열리고, 집과 낚시 기록이 옮겨 온다', await p2.evaluate(() => window.__game.store.state.house.roof) === 'slate' && (await get(p2, 'house-lab-web:fishing')) === log);
  await p2.waitForFunction(() => window.__told, null, { timeout: 30000 }).catch(() => {}); const told = await p2.evaluate(() => window.__told || null);
  say('새로 연 뒤 첫 화면이 나온 다음에 알린다', !!told && told.loaded, JSON.stringify(told));
  await p2.click('#fish-log'); await p2.click('#log-tab-fish'); await p2.waitForTimeout(300);
  say('수첩에 옮겨 온 물고기가 보인다', (await p2.locator('#fish-list').textContent()).includes(FISH[fish].label)); await p2.click('#fish-close');

  // 되돌리기
  await menuClick(p2, '#keep-action'); say('바꾼 뒤에는 바꾸기 전 마을로 돌아가는 단추가 있다', await shown(p2, '#keep-back')); const more = await panel(p2); say('단추가 늘어도 창이 넘치지 않는다', more.over <= 0 && more.h === size.h, more); await p2.screenshot({ path: `${out}-back.png` });
  await p2.click('#keep-back'); await p2.waitForFunction(() => !document.getElementById('keep-ask').hidden);
  await Promise.all([p2.waitForEvent('load', { timeout: 60000 }), p2.click('#keep-yes')]); await ready(p2);
  say('바꾸기 전 마을로 돌아온다', await p2.evaluate(() => window.__game.store.state.house.roof) === 'moss' && (await get(p2, 'house-lab-web:fishing')) === null && (await get(p2, 'maeul:fps')) === '0');

  // 바꾸다 끊긴 것
  await p2.goto('about:blank'); await p2.goto(new URL('assets/village-style.css', page.url()).href);
  const kept = await p2.evaluate(() => { const d = JSON.parse(localStorage.getItem('maeul:before-keep')), now = localStorage.getItem('house-lab-web:save'); localStorage.setItem('maeul:before-keep', JSON.stringify({ ...d, busy: 1, parts: { 'house-lab-web:save': now } })); localStorage.removeItem('house-lab-web:save'); localStorage.setItem('maeul:farming', '{"half":1}'); return now; });
  await p2.goto(new URL('island.html', page.url()).href).catch(() => {}); await p2.waitForURL((u) => !u.pathname.includes('island'), { timeout: 20000 }).catch(() => {}); say('바꾸다 끊겼으면 섬으로 바로 가도 마을이 먼저 열린다', !p2.url().includes('island'), p2.url());
  await ready(p2);
  say('바꾸다 끊겼으면 열 때 바꾸기 전으로 돌린다', await p2.evaluate(() => window.__game.store.state.house.roof) === JSON.parse(kept).state.house.roof && (await get(p2, 'maeul:farming')) !== '{"half":1}' && (await get(p2, 'maeul:before-keep')) === null);

  // 하던 거래가 있으면 바꾸지 않는다
  await p2.evaluate(() => localStorage.setItem('maeul:trades', JSON.stringify({ format: 'trade-book', version: 1, lines: { ['B'.repeat(20)]: { room: 'A'.repeat(20), uid: 'abcdef', side: 'post', mark: 'tree', give: { id: 'carrot', n: 1 }, want: null, claim: '', posted: true } } })));
  const before = await get(p2, 'house-lab-web:save');
  await menuClick(p2, '#keep-action'); say('내놓은 것이 있으면 담기지 않는다고 알린다', await until(p2, '나눔 좌판')); await p2.click('#keep-open'); await p2.fill('#keep-text', text); await p2.click('#keep-next');
  await p2.waitForFunction(() => !document.getElementById('keep-ask').hidden); await p2.click('#keep-yes');
  say('하던 거래가 있으면 바꾸지 않고 까닭을 알린다', await until(p2, '하던 거래가 있어요') && JSON.parse(await get(p2, 'house-lab-web:save')).state.house.roof === JSON.parse(before).state.house.roof, await status(p2));
  await p2.click('#keep-no'); await p2.click('#keep-close');
  await p2.evaluate(() => window.__game.store.dispatch({ type: 'setExterior', slot: 'roof', value: 'slate' }));
  // 저장은 0.4초 뒤에 하지만 느린 기계에서는 2초도 걸린다. 끝내 저장되지 않으면 실패다
  say('바꾸지 못한 뒤에도 집이 계속 저장된다', await p2.waitForFunction(() => JSON.parse(localStorage.getItem('house-lab-web:save')).state.house.roof === 'slate', null, { timeout: 30000, polling: 100 }).then(() => true, () => false));
  // 저장 공간이 꽉 차 집을 저장하지 못할 때: 화면의 집을 담고, 바꾸지는 않는다
  await p2.evaluate(() => { localStorage.removeItem('maeul:trades'); window.__real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'house-lab-web:save') throw new Error('full'); return window.__real.call(this, k, v); }; window.__game.store.dispatch({ type: 'setExterior', slot: 'roof', value: 'moss' }); });
  await menuClick(p2, '#keep-action'); say('저장되지 않는다고 알린다', await until(p2, '저장 공간이 차서'), await status(p2));
  const [full] = await Promise.all([p2.waitForEvent('download', { timeout: 20000 }), p2.click('#keep-file')]);
  say('저장하지 못한 화면의 집을 담는다', await p2.evaluate(async (t) => { const { readPack } = await import('./src/keep.js'); return JSON.parse((await readPack(t)).pack.parts['house-lab-web:save']).state.house.roof; }, fs.readFileSync(await full.path(), 'utf8')) === 'moss');
  await p2.click('#keep-open'); await p2.fill('#keep-text', text); await p2.click('#keep-next'); await p2.waitForFunction(() => !document.getElementById('keep-ask').hidden); await p2.click('#keep-yes');
  say('집을 저장하지 못하면 바꾸지 않고 까닭을 알린다', await until(p2, '저장하지 못해'), await status(p2));
  await other.close();

  // 구경하는 집에서는 보이지 않는다
  const hash = await page.evaluate(async () => { const { makeShareLink, PUBLIC_SHARE_URL } = await import('./src/share.js'); return new URL(await makeShareLink(window.__game.store.state, PUBLIC_SHARE_URL)).hash; });
  await Promise.all([page.waitForEvent('load', { timeout: 60000 }), page.evaluate((h) => { location.hash = h; }, hash)]); await ready(page);
  say('친구 집을 구경할 때는 마을 보관이 없다', await shown(page, '#my-home') && !(await menuVisible(page, '#keep-action')));
}
