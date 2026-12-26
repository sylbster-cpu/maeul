// 멈춘 것과 움직이는 것을 나눠 그린 그림자가 한 번에 다 그린 것과 같은지 본다(src/shadow-split.js). 마을과 따로 여는 네 쪽에서 걸어 보고 같은 화면을 두 가지로 그려 견준다
export default async function shadowSplitTour(page, { out }) {
  const say = (name, ok, info = '') => console.log(`${ok ? '통과' : '실패'}  ${name} ${typeof info === 'string' ? info : JSON.stringify(info)}`), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/src\/shadow-split\.js/, async (route) => { const r = await route.fetch(), text = await r.text(); await route.fulfill({ response: r, body: text.replace('map.render = (lights, scene, camera) => {', 'map.render = (lights, scene, camera) => { if (scene.isScene) window.__split = { renderer, scene, camera, count };') }); });
  const base = new URL('/', page.url()).href, near = (want, timeout = 40000) => page.waitForFunction(want, null, { timeout }).then(() => true, () => false);
  // 나눠 그린 화면과 한 번에 그린 화면에서 눈에 띄게 다른 점의 몫
  const compare = () => page.evaluate(() => { const { renderer: R, scene, camera, count } = window.__split, sh = R.shadowMap, c = R.domElement, snap = () => { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const x = k.getContext('2d'); x.drawImage(c, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
    sh.needsUpdate = true; R.render(scene, camera); const a = snap(); sh.autoUpdate = true; R.render(scene, camera); const b = snap(); sh.autoUpdate = false; let d = 0, ink = 0; for (let i = 0; i < a.length; i += 4) { if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) d++; if (a[i + 3]) ink++; }
    return { off: d / (a.length / 4), ink: ink > 0, ...count }; });
  const look = async (name, steps) => { let worst = null; for (const go of steps) { if (Array.isArray(go)) { const r = await page.locator('canvas').first().boundingBox(); await page.touchscreen.tap(r.x + r.width / 2 + go[0], r.y + r.height / 2 + go[1]); } else await page.evaluate(go); await page.waitForTimeout(700); for (let i = 0; i < 3; i++) { const r = await compare(); if (!worst || r.off > worst.off) worst = r; await page.waitForTimeout(250); } } say(`${name}: 걷는 동안 나눠 그린 그림자가 한 번에 그린 것과 같다`, worst.ink && worst.off < 0.002 && worst.movers > 0, worst); return worst; };

  await page.goto(`${base}?hour=12&weather=clear`); await near(() => window.__ready === true && window.__game && window.__split);
  const walk = (x, z, a, b) => new Function(`window.__game.character.setPlace('yard',${x},${z},0);window.__game.view.snapFocus(${x},${z});window.__game.character.goTo(${a},${b});`);
  const w = await look('마을', [walk(9, -40, 12, -22), walk(14, -47, 20, -52), walk(-6, 2, -12, 3), walk(10, 15, 16, 15)]); await page.screenshot({ path: `${out}-village.png` });
  const rest = await page.evaluate(async () => { const s = () => ({ ...window.__split.count }), g = window.__game, a = s(); g.character.setPlace('yard', 14, -50, 0); g.view.snapFocus(14, -50); await new Promise((r) => setTimeout(r, 1500)); const b = s(); g.character.goTo(20, -54); await new Promise((r) => setTimeout(r, 1500)); const c = s(); return { all: c.all - b.all, movers: c.movers - b.movers, before: b.all - a.all }; });
  say('마을: 걷는 동안 대부분의 화면은 움직이는 것만 덧그린다', rest.movers > rest.all * 2 && w.movers > w.all, rest);
  const inside = await page.evaluate(() => { const { mid, r, seen } = window.__game.view.shadowSpan; return mid.every((m, i) => seen[i * 2] >= m - r - 2 && seen[i * 2 + 1] <= m + r + 2); }); say('마을: 화면에 보이는 땅이 그림자의 범위 안에 있다', inside);

  // 따로 여는 쪽은 화면의 가운데에서 벗어난 땅을 눌러 걷는다
  for (const [name, path, ready] of [['깊은 숲', 'hunt.html?day=2026-12-26', '__hunt'], ['그늘숲', 'wood.html', '__wood'], ['조개섬', 'island.html', '__isle']]) {
    await page.goto(base + path); await page.waitForFunction((k) => window[k] && window.__split, ready, { timeout: 40000 }); await page.waitForTimeout(600); await look(name, [[40, -110], [-60, -40], [50, 60]]); await page.screenshot({ path: `${out}-${ready.slice(2)}.png` });
  }
  // 그래픽이 옮겨 그리기를 받지 않으면 전처럼 한 번에 다 그린다
  await page.addInitScript(() => { const G = WebGL2RenderingContext.prototype, blit = G.blitFramebuffer, error = G.getError; let bad = false; G.blitFramebuffer = function (...a) { bad = true; }; G.getError = function () { if (bad) { bad = false; return 1282; } return error.call(this); }; });
  await page.goto(`${base}hunt.html?day=2026-12-26`); await page.waitForFunction(() => window.__hunt && window.__split, null, { timeout: 40000 }); await page.waitForTimeout(800);
  const box = await page.locator('canvas').first().boundingBox(); await page.touchscreen.tap(box.x + box.width / 2 + 40, box.y + box.height / 2 - 110); await page.waitForTimeout(600); const plain = await compare();
  say('나눠 그리지 못하는 기기에서는 한 번에 다 그린다', plain.ink && plain.off < 0.002 && plain.movers === 0 && plain.all === 0, plain);
  say('페이지 오류가 없다', !errors.length, errors);
}
