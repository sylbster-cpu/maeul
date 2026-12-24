// 낚시하는 모습(2026-12-24 사용자 화면): 줄이 물 쪽으로 뻗는지, 앞을 가린 나무가 비는지, 두 손으로 쥐는지, 잠자리가 사람을 가리지 않는지, 연못이 계절을 따르는지 본다.
//   TOUCH=1 node tools/shot.mjs / shots/fishing-look 390 844 test/fishing-look.mjs
export default async function fishingLook(page, { out, logs }) {
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`), g = (fn, arg) => page.evaluate(fn, arg), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const until = (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 'raf' }).then(() => true, () => false);
  // 물가의 네 자리에서 발밑 가까운 물을 누른다
  const cast = async (from, to) => { await g(([a, b]) => { const G = window.__game; G.fishing.cancel(); G.character.setPlace('yard', a[0], a[1], 0); G.view.snapFocus(a[0], a[1]); G.fishing.setRandom(() => 0.55); G.fishing.start({ x: b[0], z: b[1] }); }, [from, to]); return until(() => window.__game.fishing.phase === 'wait' && window.__game.fishing.elapsed > 1); };
  const look = () => g(() => { const G = window.__game, f = G.fishing.fx, p = G.character.pos, at = f.bob; return { tip: Math.hypot(f.tip[0] - p.x, f.tip[2] - p.z), bob: Math.hypot(at.x - p.x, at.z - p.z), hands: f.rodGrip.map((h) => h.closed), slip: Math.max(...f.rodGrip.map((h) => h.error)), watching: f.watching }; });
  const spots = [['서쪽', [25, 18.9], [25.6, 18.9]], ['북쪽', [26.5, 14.2], [26.8, 15.4]], ['남쪽', [27.2, 21.9], [27.2, 20.6]]], seen = [];
  for (const [name, from, to] of spots) { const ok = await cast(from, to); seen.push({ name, ok, ...(ok ? await look() : {}) }); }
  say('가까운 물을 눌러도 찌가 낚싯대 끝보다 바깥에 떨어진다', seen.every((s) => s.ok && s.bob > s.tip + 0.4), seen);
  say('기다리는 동안 두 손으로 낚싯대를 쥔다', seen.every((s) => s.ok && s.hands.every(Boolean) && s.slip < 0.04 && s.watching > 0.8));
  // 앞을 가린 나무: 찌와 사람을 덮는 나무는 잎도 줄기도 거의 빈다. 낚시가 끝나면 돌아온다
  await cast(...spots[0].slice(1)); await page.waitForTimeout(900);
  const trees = () => g(() => { const out = []; window.__game.view.outside.traverse((o) => { if (o.name === 'leaf') out.push([o.material.opacity, o.parent.children[0].material.opacity]); }); return { thin: out.filter(([a]) => a < 0.12).length, wood: out.filter(([, b]) => b < 0.5).length, half: out.filter(([a]) => a > 0.12 && a < 0.9).length }; });
  // 카메라를 한 바퀴 돌려도 뒤로 간 나무가 비친 채 남지 않는다
  const around = []; for (let i = 0; i < 4; i++) { await g(() => window.__game.view.rotateCamera(1)); await page.waitForTimeout(1100); const t = await trees(); around.push([t.thin, t.wood]); }
  say('카메라를 돌리면 비울 나무를 새로 고른다', new Set(around.map(String)).size > 1 && around.some(([n]) => n < 2), around);
  const during = await trees(); say('앞을 가린 나무는 잎도 줄기도 거의 비친다', during.thin >= 2 && during.wood === during.thin && during.half === 0, during); await page.screenshot({ path: `${out}-summer.png` });
  // 잠자리: 한동안 지켜본다
  await cast(...spots[0].slice(1));
  const flies = await g(() => new Promise((done) => { const G = window.__game, f = G.fishing, from = f.elapsed, px = (p) => G.view.screenPoint(p.x, p.z, p.y); let over = 0, n = 0, flown = f.fx.dragonflies.length; const step = () => { if (f.phase !== 'wait') { done({ over, n, flown }); return; } n++; 
    // 구현의 셈을 빌리지 않고 화면 좌표로 잰다: 몸의 가운데 줄, 낚싯대 끝에서 찌까지의 줄과 잠자리 사이의 거리(칸)
    const c = G.character.pos, unit = Math.abs(px({ x: c.x, y: 1, z: c.z }).y - px({ x: c.x, y: 0, z: c.z }).y) / 0.91, t = f.fx.tip, gap = (p, a, b) => { const x = b.x - a.x, y = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1))); return Math.hypot(p.x - a.x - x * k, p.y - a.y - y * k) / unit; };
    const lines = [[px({ x: c.x, y: 0.2, z: c.z }), px({ x: c.x, y: 1.7, z: c.z }), 0.6], [px({ x: t[0], y: t[1], z: t[2] }), px(f.fx.bob), 0.35]]; if (f.fx.dragonflies.some((d) => lines.some(([a, b, near]) => gap(px(d), a, b) < near))) over++; if (f.elapsed - from > 5) done({ over, n, flown }); else requestAnimationFrame(step); }; step(); }));
  say('잠자리가 기다리는 사람과 줄을 가리지 않는다', flies.flown === (await g(() => matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 2) && flies.n > 10 && flies.over <= flies.n * 0.05, flies);
  await g(() => window.__game.fishing.cancel()); await page.waitForTimeout(1200); const after = await trees(); say('낚시를 그만두면 줄기가 돌아온다', after.wood === 0 && after.thin === 0, after);
  // 겨울: 연꽃과 들꽃, 잠자리가 없고 살얼음이 있다
  const pond = () => g(() => { const G = window.__game, out = { ice: 0, flowers: 0, pads: 0, flies: G.fishing.fx.dragonflies.length }; G.view.outside.traverse((o) => { if (o.name === 'PondIce' && o.visible) out.ice++; if (o.userData.shore === 'flower' && o.visible) out.flowers++; if (/^(LilyPad|Lotus)$/.test(o.name) && o.visible) out.pads++; }); return out; });
  const summer = await pond();
  const shine = await g(() => new Promise((done) => { const f = window.__game.fishing, seen = []; const step = () => { seen.push(...f.fx.glints.map((m) => m.y)); if (seen.length > 5) done(Math.min(...seen)); else requestAnimationFrame(step); }; step(); })), face = await g(async () => (await import('./src/villager-art.js')).FACE_FILL);
  say('물의 반짝임이 물 위로 다 나오고, 얼굴에 빛을 채운다', shine > 0.15 && face >= 0.1 && face <= 0.3, { shine, face });
  await page.goto(new URL('/?season=winter&hour=16', page.url()).href); await until(() => window.__ready === true, null, 60000); await cast(...spots[0].slice(1));
  const winter = await pond(); say('겨울 연못에는 꽃과 잠자리가 없고 살얼음이 낀다', summer.ice === 0 && summer.flowers > 0 && winter.ice === 1 && winter.flowers === 0 && summer.pads > 0 && winter.pads === 0 && winter.flies === 0, { summer, winter }); await page.screenshot({ path: `${out}-winter.png` });
  // 바닷가: 배와 나루를 피해 물에 떨어진다
  const sea = []; for (const [from, to] of [[[20.9, 30], [20.9, 31.6]], [[22.5, 30.4], [22.5, 31.8]], [[12.5, 30], [12.5, 31.6]]]) { const ok = await cast(from, to), at = ok ? await g(() => window.__game.fishing.fx.bob) : {}; sea.push({ ok, x: at.x, clear: at.x < 19.9 || at.x > 23.5 }); }
  await page.screenshot({ path: `${out}-sea.png` }); say('바닷가에서는 배와 나루를 피해 던진다', sea.every((s) => s.ok && s.clear), sea);
  say('쪽 오류가 없다', errors.length === 0, errors);
}
