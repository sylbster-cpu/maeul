// 걷는 동안 화면이 튀지 않는지(2026-12-26 사용자 보고 "사과 나무 등을 누르고 다른 곳으로 걸을 때 끊겨요")
//   TOUCH=1 node tools/shot.mjs / shots/steady 390 844 test/steady.mjs
// 「따기」 단추가 나타나고 사라질 때 가려지는 높이가 바뀐다. 전에는 그때마다 화면이 한 번에 32픽셀 옮겨지고, 같은 크기의 그림판을 새로 만들었다
export default async function steady(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  await g(() => window.__game.view.renderer.setPixelRatio(0.2)); // 그림은 보지 않으므로 작게 그려 빨리 돈다
  await page.waitForFunction(() => window.__game.warmUp.state.left === 0, null, { timeout: 180000 });
  // 그림판의 크기를 정한 수와, 화면마다 카메라 가운데가 위아래로 옮겨진 만큼(픽셀)을 적는다
  await g(() => {
    const canvas = document.getElementById('scene'), own = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width'); window.__sized = 0; window.__steps = [];
    Object.defineProperty(canvas, 'width', { configurable: true, get() { return own.get.call(this); }, set(v) { window.__sized++; own.set.call(this, v); } });
    const rise = () => { const { view } = window.__game, m = view.activeCamera.projectionMatrix.elements; return (view.chasing ? m[9] : -m[13]) * canvas.clientHeight / 2; }; let was = rise(), chasing = window.__game.view.chasing;
    const look = () => { const now = rise(), c = window.__game.view.chasing; if (c === chasing && Math.abs(now - was) > 0.01) window.__steps.push(now - was); was = now; chasing = c; requestAnimationFrame(look); }; requestAnimationFrame(look);
  });
  const start = () => g(() => { window.__sized = 0; window.__steps.length = 0; });
  const seen = () => g(() => { const s = window.__steps; return { sized: window.__sized, all: Math.round(s.reduce((a, b) => a + b, 0) * 10) / 10, most: Math.round(Math.max(0, ...s.map(Math.abs)) * 10) / 10, steps: s.length }; });
  const button = (shown) => page.waitForFunction((want) => [...document.querySelectorAll('#life-actions button, .care-actions button')].some((b) => b.offsetParent && /따기/.test(b.textContent)) === want, shown, { timeout: 30000 });
  const settle = async () => { await g(() => { window.__still = 0; }); await page.waitForFunction(() => { const n = window.__steps.length; if (window.__n !== n) { window.__n = n; window.__still = 0; } return ++window.__still > 20; }, null, { timeout: 30000, polling: 'raf' }); };
  // 한 화면에 0.05초까지만 세므로 아무리 느려도 남은 몫의 0.3을 넘게 옮기지 않는다
  const smooth = (s) => s.sized === 0 && Math.abs(s.all) > 15 && s.steps > 4 && s.most <= Math.abs(s.all) * 0.35 + 0.5;

  await g(() => { window.__game.character.setPlace('yard', 9, -46, 0); window.__game.view.snapFocus(9, -46); }); await settle(); await start();
  await g(() => window.__game.character.goTo(5.5, -46.9)); await button(true); await settle(); const near = await seen();
  const same = (s) => s.sized === 0 && s.steps === 0; // 2026-12-26 부터 단추는 화면 위에 겹쳐 떠서 화면을 밀지 않는다
  say('나무 앞에서 「따기」가 나타나도 화면이 움직이지 않는다', same(near), near); await page.screenshot({ path: `${out}-tree.png` });
  await start(); await g(() => window.__game.character.goTo(11, -44)); await button(false); await settle(); const away = await seen();
  say('다른 곳으로 걸어 단추가 사라져도 움직이지 않는다', same(away), away);
  // 가려지는 높이가 바뀔 때(안내 글, 꾸미기)는 서서히 옮긴다
  const inset = await g(() => { const { view } = window.__game, b = document.getElementById('scene').getBoundingClientRect().bottom - document.querySelector('.dock').getBoundingClientRect().top; return { more: b + 64, base: b, has: !!view.setBottomInset }; });
  await start(); await g((px) => window.__game.view.setBottomInset(px), inset.more); await settle(); const up = await seen();
  await start(); await g((px) => window.__game.view.setBottomInset(px), inset.base); await settle(); const down = await seen();
  say('가려지는 높이가 바뀌면 화면이 서서히 옮겨진다', smooth(up) && smooth(down) && Math.sign(up.all) === -Math.sign(down.all), { up, down });
  await start(); await g(() => { for (let i = 0; i < 6; i++) window.__game.view.zoomBy(i < 3 ? 1.1 : 1 / 1.1); }); await page.waitForTimeout(400); const zoom = await seen();
  say('확대하고 축소해도 그림판을 새로 만들지 않는다', zoom.sized === 0, zoom);
  await start(); await g(() => { const { view } = window.__game; window.__close = view.setCloseUp; view.setCloseUp = () => {}; window.__close({ x: 11, z: -44 }); }); await page.waitForFunction(() => window.__game.view.closeAmount === 1, null, { timeout: 30000 }); await g(() => window.__close(null)); await page.waitForFunction(() => window.__game.view.closeAmount === 0, null, { timeout: 30000 });
  say('낚시처럼 가까이 당겨 보는 동안에도 새로 만들지 않는다', (await seen()).sized === 0, await seen());
  // 화면의 크기가 정말 바뀌면 새로 맞춘다
  await start(); const size = page.viewportSize(); await page.setViewportSize({ width: size.width, height: size.height - 90 }); await page.waitForFunction((h) => { const c = document.getElementById('scene'); return c.clientHeight === h && window.__sized > 0; }, size.height - 90, { timeout: 30000 });
  const fit = await g(() => { const c = document.getElementById('scene'); return { ratio: c.width / c.height, want: c.clientWidth / c.clientHeight }; }); await page.setViewportSize(size); await page.waitForTimeout(500);
  say('화면의 크기가 바뀌면 그림판을 그 크기로 맞춘다', Math.abs(fit.ratio - fit.want) < 0.02, fit);
  // 곳을 옮길 때는 바로 맞춘다(방의 뒤쪽 벽이 버튼에 가려진 채 시작하지 않게)
  await g(() => { window.__game.view.setBottomInset(300); window.__game.view.setPlace('main'); }); const room = await g(() => new Promise((done) => { window.__steps.length = 0; let n = 0; const next = () => (++n > 10 ? done(window.__steps.length) : requestAnimationFrame(next)); next(); }));
  say('방으로 옮길 때는 바로 제자리에서 시작한다', room <= 1, String(room));
  // 단추 줄은 옮긴 다음에 사라진다. 「따기」를 띄운 채 집에 들어가고 다른 곳으로 옮겨도 미끄러지지 않는다(독립 검토)
  const late = async (move) => {
    await g(() => { window.__game.view.setPlace('yard'); window.__game.character.setPlace('yard', 5.5, -46.9, 0); window.__game.view.snapFocus(5.5, -46.9); }); await button(true); await page.waitForTimeout(900); await start();
    await g(move); await button(false); await settle(); return seen();
  };
  const home = await late(() => { window.__game.character.setPlace('main', 5, 5, 0); window.__game.view.setPlace('main'); });
  const far = await late(() => { window.__game.character.setPlace('yard', 11, -44, 0); window.__game.view.snapFocus(11, -44); });
  say('단추를 띄운 채 옮겨도 화면이 미끄러지지 않는다', home.steps <= 2 && far.steps <= 2, { home, far });
  say('화면 오류가 없다', !errors.length, errors);
}
