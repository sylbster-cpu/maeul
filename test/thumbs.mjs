// 목록의 그림: 여는 동안에는 그리지 않고, 볼 때 보이는 것부터 채운다(2026-12-25)
//   TOUCH=1 node tools/shot.mjs / shots/thumbs 390 844 test/thumbs.mjs
export default async function thumbs(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 }).then(() => true, () => false);
  const count = () => g(() => { const all = [...document.querySelectorAll('#sheet img')], shown = all.filter((i) => i.getClientRects().length); return { all: all.length, done: all.filter((i) => i.naturalWidth).length, shown: shown.length, shownDone: shown.filter((i) => i.naturalWidth).length }; });
  await page.waitForTimeout(1500); const before = await count();
  say('여는 동안에는 목록의 그림을 그리지 않는다', before.all > 40 && before.done === 0, before);
  await g(() => { document.getElementById('mode-build').click(); if (document.getElementById('sheet').hidden) document.getElementById('open-catalog').click(); });
  // 보이는 것이 다 찰 때까지 센다. 안 보이는 것보다 먼저 차야 한다
  const first = await g(() => new Promise((done) => { const t0 = performance.now(), step = () => { const all = [...document.querySelectorAll('#sheet img')], shown = all.filter((i) => i.getClientRects().length), ready = shown.filter((i) => i.src).length; if ((shown.length > 3 && ready === shown.length) || performance.now() - t0 > 60000) done({ shown: shown.length, ready, hidden: all.filter((i) => !i.getClientRects().length && i.src).length }); else requestAnimationFrame(step); }; step(); }));
  say('목록을 열면 보이는 그림부터 채운다', first.shown > 3 && first.ready === first.shown && first.hidden <= 4, first);
  await page.waitForTimeout(500); await page.screenshot({ path: `${out}.png` });
  const all = await until(() => [...document.querySelectorAll('#sheet img')].every((i) => i.naturalWidth > 0)); say('보는 동안 나머지도 모두 채운다', all, await count());
  const blank = await g(() => { const c = document.createElement('canvas'); c.width = c.height = 112; const x = c.getContext('2d', { willReadFrequently: true }); return [...document.querySelectorAll('#sheet img')].filter((i) => { x.clearRect(0, 0, 112, 112); x.drawImage(i, 0, 0); return !x.getImageData(0, 0, 112, 112).data.some((v) => v); }).map((i) => i.closest('button')?.id); });
  say('빈 그림이 없다', blank.length === 0, blank);
  // 같은 물건을 여러 번 만들어도 모양을 나눠 쓴다. 치운 뒤에 다시 놓아도 보인다
  const shared = await g(async () => { const G = window.__game, put = (id, x) => G.store.dispatch({ type: 'placeObject', space: 'yard', id, part: 'telescope', x, y: 17, rot: 0, by: 'p1' }), geo = () => { const s = []; G.view.outside.traverse((o) => { if (o.name === 'Good:telescope') s.push(o.children[0].geometry.uuid); }); return s; }; const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const a = [put('t1', 9).ok, put('t2', 14).ok]; await wait(); const two = geo(); const gone = G.store.dispatch({ type: 'removeObject', space: 'yard', id: 't1' }); for (let i = 0; i < 60 && geo().length > 1; i++) await wait(); const one = geo(); return { a, gone, two, one }; });
  say('같은 물건은 모양을 나눠 쓰고, 하나를 치워도 남은 것이 보인다', shared.two.length === 2 && shared.two[0] === shared.two[1] && shared.one.length === 1 && shared.one[0] === shared.two[0], shared);
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
