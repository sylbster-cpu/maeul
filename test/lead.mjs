// 누른 채 끌면 손가락을 따라 걷는다(2026-12-26): 마을, 방, 숲길, 조개섬, 그늘숲, 쉼터. 깊은 숲은 test/hunt.mjs 가 본다
//   TOUCH=1 node tools/shot.mjs / shots/lead 390 844 test/lead.mjs
export default async function leadTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), until = (fn, arg, timeout = 25000) => page.waitForFunction(fn, arg, { timeout, polling: 'raf' }).then(() => true, () => false);
  const cdp = await page.context().newCDPSession(page), send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x: Math.round(x), y: Math.round(y), id })) });
  const open = async (path, kind) => { await page.goto(new URL(path, page.url()).href); await page.waitForFunction((k) => !!window[k], kind, { timeout: 60000 }); await page.waitForFunction(() => window.__ready !== false); };
  await page.waitForFunction(() => window.__ready === true && !!window.__game, null, { timeout: 60000 });

  // 1. 마을. 카메라가 멈춘 뒤에 구한 자리를 쓴다
  const put = async (place, x, z) => { await g(([p, x, z]) => { const G = window.__game; G.character.setPlace(p, x, z, 0); G.view.snapFocus(x, z); }, [place, x, z]); let was = '', same = 0; for (let i = 0; i < 200; i++) { const now = await g(([x, z]) => { const G = window.__game, v = new G.view.scene.position.constructor(x, 0, z).project(G.view.camera); return [v.x.toFixed(3), v.y.toFixed(3)].join(); }, [x, z]); if (now === was) { if (++same >= 3) break; } else same = 0; was = now; await g(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); } };
  const at = (x, z) => g(([x, z]) => { const G = window.__game, v = new G.view.scene.position.constructor(x, 0, z).project(G.view.camera), r = document.getElementById('scene').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, z]);
  const me = () => g(() => { const c = window.__game.character; return { x: c.pos.x, z: c.pos.z, walking: c.walking, place: c.place, lead: window.__game.input.leading }; });
  await put('yard', 10, -28); const from = await me(), a = await at(10, -28), b = await at(12.5, -28), c = await at(10, -25.5);
  await send('touchStart', a); await send('touchMove', b); const went = await until((x) => window.__game.character.pos.x > x + 1.5, from.x), mid = await me();
  await page.screenshot({ path: `${out}-village.png` });
  await send('touchMove', c); const turned = await until((z) => window.__game.character.pos.z > z + 1, mid.z); await send('touchEnd'); const rest = await until(() => !window.__game.character.walking && !window.__game.input.leading); const end = await me(); await page.waitForTimeout(400); const later = await me();
  say('끌면 따라 걷고, 손가락을 옮기면 방향이 바뀌고, 떼면 선다', went && mid.lead && turned && rest && Math.hypot(end.x - later.x, end.z - later.z) < 0.05, { from, mid, end });
  await put('yard', 10, -28); const tap = await at(8.5, -26.5); await send('touchStart', tap); await send('touchMove', [tap[0] + 10, tap[1] + 2]); await send('touchEnd');
  say('걷다가 손가락이 조금 밀려도 누른 곳으로 간다', await until(() => { const p = window.__game.character.pos; return Math.hypot(p.x - 8.5, p.z + 26.5) < 0.6 && !window.__game.character.walking; }), await me());
  // 두 손가락이면 따라 걷기를 그만둔다(확대)
  await put('yard', 10, -28); const [p0, p1] = [await at(10, -28), await at(12.5, -28)]; await send('touchStart', p0); await send('touchMove', p1); const began = await until(() => window.__game.input.leading); await send('touchStart', p1, [p1[0], p1[1] + 120]); const off = await until(() => !window.__game.input.leading && !window.__game.character.walking); await send('touchEnd');
  say('두 번째 손가락이 닿으면 그만둔다', began && off);
  // 끌면서 집 위로 지나가도 들어가지 않는다
  await put('yard', 3, 8); const s0 = await at(3, 8), roof = await at(3, 3); await send('touchStart', s0); await send('touchMove', roof); await page.waitForTimeout(1500); await send('touchEnd'); await page.waitForTimeout(500);
  say('끌다가 집 위에서 떼도 들어가지 않는다', (await me()).place === 'yard', await me());
  // 길 찾기가 화면을 붙잡지 않는다
  const cost = await g(() => { const c = window.__game.character; let worst = 0; for (const [x, z] of [[1, 9], [9, 0], [-9, 0], [0, -9]]) { const t = performance.now(); c.goTo(c.pos.x + x, c.pos.z + z); worst = Math.max(worst, performance.now() - t); } c.stop(); return +worst.toFixed(1); });
  say('갈 곳을 다시 정하는 셈이 짧다', cost < 40, `${cost}ms`);

  // 숲길로 끌고 들어가면 카메라가 바뀌어도 이어서 걷는다. 들어간 뒤 아래(뒤쪽)로 끌어도 카메라가 뒤집히지 않고 되돌아 걷는다(독립 검토)
  {
  await put('yard', -11, -22.5); const w = page.viewportSize(), toTrail = await g(async () => { const { trailNearest, TRAIL_LINE } = await import('/src/forest.js'); const p = TRAIL_LINE[0]; return { x: p.x, z: p.z, s: trailNearest(p.x, p.z).s }; });
  await put('yard', toTrail.x + 3, toTrail.z); const side = await at(toTrail.x - 5, toTrail.z); await send('touchStart', [w.width / 2, w.height / 2]); await send('touchMove', [side[0], side[1]]);
  const inTrail = await until(() => window.__game.view.chasing, null, 20000), px = await g(() => window.__game.character.pos.x), onward = await until((x) => window.__game.character.pos.x < x - 1.2, px, 20000), still = await g(() => window.__game.input?.leading ?? true);
  say('숲길로 끌고 들어가도 손을 떼지 않고 이어서 걷는다', inTrail && onward && still, { inTrail, onward, still, px });
  const s0 = await g(async () => { const { trailNearest } = await import('/src/forest.js'), p = window.__game.character.pos; window.__near = trailNearest; window.__yaw = () => { const m = window.__game.view.activeCamera.matrixWorld.elements; return Math.atan2(m[8], m[10]); }; window.__yaw0 = window.__yaw(); return trailNearest(p.x, p.z).s; });
  await send('touchMove', [w.width / 2, w.height * 0.86]); await send('touchMove', [w.width / 2, w.height * 0.9]);
  const back = await until((q) => { const p = window.__game.character.pos; return Math.abs(window.__near(p.x, p.z).s - q) > 1.8 || !window.__game.view.chasing; }, s0, 25000), turned = await g(() => Math.abs(Math.atan2(Math.sin(window.__yaw() - window.__yaw0), Math.cos(window.__yaw() - window.__yaw0)))); await send('touchEnd');
  say('숲길에서 아래로 끌면 카메라가 뒤집히지 않고 되돌아 걷는다', back && (turned < 1.2 || !(await g(() => window.__game.view.chasing))), { back, turned });
  }
  // 2. 조개섬
  await open('/island.html', '__isle'); await until(() => !window.__isle.view.sailing); await page.waitForTimeout(700); const isle = () => g(() => { const c = window.__isle.view.character; return { x: c.pos.x, z: c.pos.z, walking: c.walking }; });
  const i0 = await isle(), ip = await g(() => { const v = window.__isle.view, p = v.character.pos; return [v.point(p.x, 0, p.z), v.point(p.x + 2, 0, p.z - 1.5)].map((q) => [q.x, q.y]); }); await send('touchStart', ip[0]); await send('touchMove', ip[1]);
  const iw = await until((q) => { const p = window.__isle.view.character.pos; return Math.hypot(p.x - q.x, p.z - q.z) > 0.8; }, i0); await send('touchEnd'); say('조개섬에서도 끌면 따라 걷고 떼면 선다', iw && await until(() => !window.__isle.view.character.walking), { i0, 뒤: await isle() }); await page.screenshot({ path: `${out}-isle.png` });

  // 3. 그늘숲. 걷는 손과 다른 손가락으로 단추를 누를 수 있다
  await open('/wood.html', '__wood'); await page.waitForTimeout(700); const w0 = await g(() => { const s = window.__wood.meet.self; return { x: s.x, z: s.z }; }), wp = await g(() => { const v = window.__wood.view, s = window.__wood.meet.self; return [v.point(s.x, 0, s.z), v.point(s.x + 1.2, 0, s.z - 2)].map((q) => [q.x, q.y]); });
  await send('touchStart', wp[0]); await send('touchMove', wp[1]); const ww = await until((q) => { const s = window.__wood.meet.self; return Math.hypot(s.x - q.x, s.z - q.z) > 0.8; }, w0); await send('touchEnd');
  say('그늘숲에서도 끌면 따라 걷고 떼면 선다', ww && await until(() => window.__wood.meet.self.goal === null), w0);

  // 4. 쉼터. 친구에게 알리는 것은 화면마다가 아니다
  await open('/shelter.html?preview=1', '__shelterPreview'); await until(() => document.getElementById('loading').hidden); await page.waitForTimeout(500);
  const h0 = await g(() => { const c = window.__shelterPreview.view.character; return { x: c.pos.x, z: c.pos.z }; }); await g(() => { const t = window.__shelterPreview.together; window.__told = 0; const walk = t.walk; t.walk = (to) => { window.__told++; window.__last = { x: to.x, z: to.z }; return walk.call(t, to); }; const settle = t.settle; t.settle = () => { const at = window.__shelterPreview.view.character.pos; window.__told++; window.__last = { x: at.x, z: at.z }; return settle.call(t); }; });
  const b0 = await page.locator('#shelter-canvas').boundingBox(), sx = b0.x + b0.width / 2, sy = b0.y + b0.height / 2; await send('touchStart', [sx, sy]); await send('touchMove', [sx + 60, sy - 40]);
  const hw = await until((q) => { const p = window.__shelterPreview.view.character.pos; return Math.hypot(p.x - q.x, p.z - q.z) > 1; }, h0); await page.waitForTimeout(600); const told = await g(() => window.__told);
  // 손가락을 옮기고 가만히 있어도 마지막에 바뀐 곳은 친구에게 알린다(이미 다 왔으면 선 자리를 알린다)
  const old = await g(() => { window.__last = null; const c = window.__shelterPreview.view.character; return { ...(c.destination || c.pos) }; }); await send('touchMove', [sx - 60, sy + 30]);
  await until((q) => { const d = window.__shelterPreview.view.character.destination; return d && Math.hypot(d.x - q.x, d.z - q.z) > 0.5; }, { x: old.x, z: old.z }); await page.waitForTimeout(400); // 느린 기계에서도 새로 바뀐 곳을 본다
  const meant = await g(() => { const c = window.__shelterPreview.view.character; return c.destination || { x: c.pos.x, z: c.pos.z }; });
  const heard = await until((q) => window.__last && Math.hypot(window.__last.x - q.x, window.__last.z - q.z) < 0.6, { x: meant.x, z: meant.z }, 45000), sum = await g(() => window.__told); await send('touchEnd');
  say('쉼터에서도 끌면 따라 걷고, 친구에게는 드물게 알린다', hw && told >= 1 && told <= 3 && await until(() => !window.__shelterPreview.view.character.walking), { told }); await page.screenshot({ path: `${out}-shelter.png` });
  // 멀리 끌다가 내 몸 위로 되가져와 서도, 선 자리를 손을 떼기 전에 알린다(독립 검토)
  await until(() => !window.__shelterPreview.view.character.walking); const spot = await page.evaluate(() => { const v = window.__shelterPreview.view, c = v.character; return { x: c.pos.x, z: c.pos.z }; });
  const mine = await g((q) => { const v = window.__shelterPreview.view, r = document.getElementById('shelter-canvas').getBoundingClientRect(); let best = null; for (let y = r.top + 60; y < r.bottom - 60; y += 6) for (let x = r.left + 10; x < r.right - 10; x += 6) { const p = v.groundPoint(x, y); if (!p) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (!best || d < best[0]) best = [d, x, y]; } return best; }, spot);
  await send('touchStart', [mine[1], mine[2]]); await send('touchMove', [mine[1] + 70, mine[2] - 20]); await until((q) => { const p = window.__shelterPreview.view.character.pos; return Math.hypot(p.x - q.x, p.z - q.z) > 0.5; }, spot, 8000);
  await send('touchMove', [mine[1] + 12, mine[2]]); const near = await until(() => { const c = window.__shelterPreview.view.character; return !c.walking && window.__last && Math.hypot(window.__last.x - c.pos.x, window.__last.z - c.pos.z) < 0.3; }, null, 12000), hung = await g(() => ({ last: window.__last, at: { ...window.__shelterPreview.view.character.pos } })); await send('touchEnd');
  say('쉼터에서 손가락을 떼기 전에도 선 자리를 친구에게 알린다', near, hung);
  say('쉼터에서 손가락을 대고 가만히 있어도 마지막에 바뀐 곳을 친구에게 알린다', heard && sum <= 6, { heard, meant, sum });
  say('페이지 오류가 없다', !errors.length, errors.slice(0, 3));
}
