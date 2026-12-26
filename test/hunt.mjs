// 깊은 숲(사냥): 초원 북쪽 끝의 어귀에서 들어가 걷고, 활로 맞히고, 꾸러미를 줍고, 지켜보고, 하루 셋이 차고, 마을 수첩에 적힌다(2026-12-26).
//   TOUCH=1 node tools/shot.mjs / shots/hunt 390 844 test/hunt.mjs
import { HUNT_KEY, createHuntState, lootOf, serializeHunt } from '../src/hunt.js';
import { DAILY, WATCH, preyOfDay } from '../src/prey.js';

export default async function huntTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const until = (fn, arg, timeout = 25000) => page.waitForFunction(fn, arg, { timeout, polling: 'raf' }).then(() => true, () => false);
  const ready = (kind) => page.waitForFunction((k) => window.__ready === true && !!window[k], kind, { timeout: 60000 });
  const saved = async () => { await g(() => window.__hunt?.settled()); return g((k) => JSON.parse(window.localStorage.getItem(k)), HUNT_KEY); }, text = () => page.locator('#message').textContent();
  const cdp = await page.context().newCDPSession(page), down = (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }), slide = (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }), up = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const middle = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await ready('__game');

  // 1. 초원의 어귀를 누르면 그 앞으로 걸어가고, 단추로 들어간다
  await g((k) => { window.localStorage.removeItem(k); const G = window.__game; G.character.setPlace('yard', 58, -36, 0); G.view.snapFocus(59, -37); }, HUNT_KEY);
  const seen = await until(() => window.__game.view.outside.getObjectByName('Deepwood')?.visible); await g(() => window.__game.travel.lifeAction('life:deepwood')); const enter = '.deepwood-actions:not([hidden]) [data-act=enter]';
  say('어귀를 누르면 그 앞으로 걸어가 들어가는 단추가 나온다', seen && await until((s) => !!document.querySelector(s), enter)); await page.waitForTimeout(500); await shot('mouth');
  await page.locator(enter).tap(); await page.waitForURL(/hunt\.html/, { timeout: 20000 }); await ready('__hunt'); say('깊은 숲의 들머리에 선다', await g(() => window.__hunt.hunt.self.z > 20 && window.__hunt.hunt.prey.length >= 4) && /발자국/.test(await text()), await text());

  // 날을 정해 두고 본다. 짐승은 저마다 움직이므로 볼 짐승 하나만 정한 자리에 세운다
  const day = '2026-12-26', list = preyOfDay(day).list, hare = list.findIndex((p) => p.who === 'hare'), url = new URL(`/hunt.html?day=${day}`, page.url()).href; await page.goto(url); await ready('__hunt'); await page.waitForTimeout(500); await shot('gate');
  const fits = await g(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#actions button, #home, #book-open')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }).map((b) => b.id || b.dataset.go), off: [...document.querySelectorAll('#actions button')].filter((b) => b.disabled).length }));
  say('단추가 화면 안에 있고 누를 크기이며, 처음에는 모두 꺼져 있다', fits.over <= 0 && !fits.small.length && fits.off === 3, fits);
  await page.waitForTimeout(400); const cost = await g(() => ({ calls: window.__hunt.view.calls.calls, triangles: window.__hunt.view.calls.triangles })); say('그리기 명령이 예산 안이다', cost.calls > 0 && cost.calls <= 60 && cost.triangles <= 200000, cost);

  // 2. 걷기: 가까운 곳은 살금살금, 먼 곳은 뛴다. 누르고 있으면 손가락을 따라가고 떼면 멈춘다
  const alone = () => g(() => { const h = window.__hunt.hunt; for (const p of h.prey) { p.state = 'left'; } }); await alone();
  const tapAt = async (dx, dz) => { const p = await g(([x, z]) => { const s = window.__hunt.hunt.self; return window.__hunt.view.point(s.x + x, 0, s.z + z); }, [dx, dz]); await page.touchscreen.tap(p.x, p.y); return g(() => window.__hunt.hunt.self.pace); };
  const slow = await tapAt(0, -2); await g(() => window.__hunt.act('stop')); const fast = await tapAt(0, -5); const stop = await until(() => !document.querySelector('#actions [data-go=stop]').disabled); await page.locator('#actions [data-go=stop]').tap();
  say('가까운 곳을 누르면 살금살금, 먼 곳을 누르면 뛰고, 멈추기로 멈춘다', slow === 'sneak' && fast === 'run' && stop && await g(() => window.__hunt.hunt.self.goal === null), { slow, fast, stop });
  const from = await g(() => { const s = window.__hunt.hunt.self; return { ...window.__hunt.view.point(s.x, 0, s.z - 1.6), z: s.z }; }); await down(from.x, from.y); await page.waitForTimeout(500); await slide(from.x + 4, from.y - 30); await page.waitForTimeout(400); await until((z) => window.__hunt.hunt.self.z < z - 0.8, from.z); /* 느린 검사 기계에서는 게임 시간이 천천히 흐른다 */ const held = await g(() => ({ goal: !!window.__hunt.hunt.self.goal, z: window.__hunt.hunt.self.z })); await up(); const rested = await until(() => window.__hunt.hunt.self.goal === null, null, 3000);
  say('누르고 있으면 손가락을 따라가고 떼면 멈춘다', held.goal && held.z < from.z - 0.8 && rested, { held, from: from.z });
  // 짐승을 조금 오래 눌러도 고르기만 한다. 걸어가면 달아난다(독립 검토)
  const longPress = await g(async () => {
    const H = window.__hunt, h = H.hunt, s = h.self, p = h.prey[0], was = { x: p.x, z: p.z, state: p.state }, W = (ms) => new Promise((r) => setTimeout(r, ms)); s.goal = null; Object.assign(p, { x: s.x + 1, z: s.z - 5, state: 'calm', goal: null }); await W(300);
    // 가로 화면에서 7만큼 앞은 화면 맨 위라, 화면이 늦게 따라오는 기계에서는 찾지 못했다(2026-12-27 CI). 가까이 두고, 화면이 멎은 뒤 누를 수 있는 자리의 한가운데를 누른다
    let hit = null, was2 = null; for (let n = 0; n < 40 && !hit; n++, await W(150)) {
      const all = []; for (let y = 60; y < innerHeight - 90; y += 6) for (let x = 10; x < innerWidth; x += 6) if (H.view.hit(x, y)?.no === 0 && document.elementFromPoint(x, y)?.matches('canvas')) all.push([x, y]);
      const mid = all.length ? [0, 1].map((k) => all.reduce((t, p) => t + p[k], 0) / all.length) : null; if (mid && was2 && Math.hypot(mid[0] - was2[0], mid[1] - was2[1]) < 3) hit = mid; was2 = mid;
    }
    if (!hit) return null; const c = document.elementFromPoint(...hit); c.setPointerCapture = () => {}; const ev = (t) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: hit[0], clientY: hit[1], button: 0, bubbles: true }));
    ev('pointerdown'); await W(520); ev('pointerup'); await W(60); const goal = s.goal; s.goal = null; delete c.setPointerCapture; Object.assign(p, was); return { goal };
  });
  say('짐승을 조금 오래 눌러도 걸어가지 않는다', !!longPress && longPress.goal === null, longPress);

  // 3. 산토끼 하나를 앞이 트인 자리에 세우고 활을 쓴다. 손을 떼는 때는 흔들림을 멈춰 두고 정한다(느린 화면에서도 같은 결과가 나오게)
  const stand = (no, d, act = 'graze') => g(async ([no, d, act]) => {
    const m = await import('/src/prey.js'), h = window.__hunt.hunt, free = (x, z, r) => [...m.TRUNKS, ...m.COVERS, m.POND].every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r); let at = null;
    for (let x = -14; x < 14 && !at; x += 0.5) for (let z = -6; z < 16 && !at; z += 0.5) if ([0, 1, 2, 3, 4, 5, 6].every((i) => free(x, z - i, 0.7))) at = { x, z };
    m.halt(h); m.letGo(h); m.lookAway(h); h.bags.length = 0; h.wind = { x: 0, z: 1 }; Object.assign(h.self, at); let p = h.prey.find((q) => q.no === no); if (!p) { p = { ...h.prey[0], no }; h.prey.push(p); }
    Object.assign(p, { x: at.x, z: at.z - d, home: { x: at.x, z: at.z - d }, face: Math.PI, state: 'calm', act, t: 0, long: 1e9, to: null, alarm: 0, hurt: false }); return at;
  }, [no, d, act]);
  const still = (off) => g((off) => { const b = window.__hunt.hunt.bow; if (!b) return false; let best = [9, 0]; for (let i = 0; i < 6000; i++) { const f = i * 0.01, d = Math.abs(Math.hypot(Math.sin(2.7 + f), Math.sin(3.9 + f * 1.7) * 0.6) - off); if (d < best[0]) best = [d, f]; } b.phase = best[1]; Object.defineProperty(b, 't', { get: () => 1, set() {} }); return true; }, off);
  await stand(hare, 4.5); await until(() => !document.querySelector('#actions [data-go=bow]').disabled); await page.waitForTimeout(900); await shot('near'); const [bx, by] = await middle('#actions [data-go=bow]');
  await down(bx, by); await page.waitForTimeout(60); const quick = await g(() => { const b = window.__hunt.hunt.bow; if (b) b.t = 0.1; return !!b; }); await up(); await page.waitForTimeout(80); say('살짝 눌렀다 떼면 화살이 나가지 않고 어떻게 쏘는지 알린다', quick && await g(() => !window.__hunt.hunt.arrow && !window.__hunt.hunt.bow) && /누르고 있다가 놓으면/.test(await text()), await text());
  await down(bx, by); await page.waitForTimeout(200); const aimed = await still(0.02); await page.waitForTimeout(150); const label = await page.locator('#actions [data-go=bow]').textContent(); await shot('aim'); await up(); const hit = await until(() => window.__hunt.hunt.bags.length === 1, null, 8000); await page.waitForTimeout(150); await shot('hit');
  say('누르고 있으면 당기고 떼면 쏜다. 맞으면 꾸러미가 남는다', aimed && label === '놓기' && hit && /꾸러미/.test(await text()), { aimed, label, hit, 말: await text() });
  say('줍기 전에는 적지 않는다', (await saved())?.taken?.length !== 1); const bag = await g(() => { const b = window.__hunt.hunt.bags[0]; return window.__hunt.view.point(b.x, 0, b.z); }); await page.touchscreen.tap(bag.x, bag.y); await until(() => window.__hunt.hunt.bags.length === 0, null, 12000); let log = await saved();
  say('걸어가 주우면 얻은 것과 오늘 잡은 수가 적힌다', JSON.stringify(log?.found) === JSON.stringify(lootOf('hare')) && log.taken.join() === String(hare) && log.caught.hare.n === 1 && await page.locator('#quota').textContent() === `1/${DAILY}` && /얻었습니다/.test(await text()), { log, 말: await text() });

  // 3-1. 저장하지 못하면 얻었다고 하지 않고 꾸러미가 그대로 남는다. 다시 저장할 수 있으면 물러났다 와서 줍는다
  const spareNo = list.findIndex((p, i) => p.who === 'hare' && i > hare + 1); const lost = await g(async ([no]) => { const h = window.__hunt.hunt, s = h.self, real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('가득 참'); }; h.bags.push({ no, who: 'hare', x: s.x, z: s.z }); await new Promise((r) => setTimeout(r, 500)); await window.__hunt.settled(); Storage.prototype.setItem = real; return { bags: h.bags.length, say: document.getElementById('message').textContent, quota: document.getElementById('quota').textContent }; }, [spareNo]);
  say('저장하지 못하면 얻었다고 하지 않고 꾸러미가 남는다', lost.bags === 1 && /저장하지 못했습니다/.test(lost.say) && lost.quota === `1/${DAILY}` && (await saved()).taken.length === 1, lost); await g(() => { window.__hunt.hunt.bags.length = 0; });

  // 4. 지켜보기: 한 모습을 이어서 보면 수첩에 남는다. 잡은 수는 그대로다
  const second = list.findIndex((p, i) => p.who === 'hare' && i !== hare); await stand(second, 6, 'wash'); await until(() => !document.querySelector('#actions [data-go=look]').disabled); await page.locator('#actions [data-go=look]').tap(); await page.waitForTimeout(300); const watching = await page.locator('#actions [data-go=look]').textContent();
  const noted = await until(() => /수첩에 적었습니다/.test(document.getElementById('message').textContent), null, (WATCH + 10) * 1000); log = await saved(); say('지켜보면 본 모습이 수첩에 남는다', watching === '그만 보기' && noted && log.seen.hare?.wash === day && log.taken.length === 1, { watching, noted, seen: log.seen }); await shot('watch');

  // 4-1. 화면 밖의 짐승으로는 단추가 켜지지 않는다(지켜볼 수 있는 거리 안이라도)
  await stand(second, 5); await until(() => !document.querySelector('#actions [data-go=look]').disabled); const outside = await g(async (no) => { const H = window.__hunt, h = H.hunt, p = h.prey.find((q) => q.no === no), x = p.x, z = p.z; /* 느린 기계에서는 단추가 늦게 따라온다. 시간이 아니라 바뀔 때까지 기다린다 */ const look = () => document.querySelector('#actions [data-go=look]').disabled, W = async (want) => { for (let i = 0; i < 160 && look() !== want; i++) await new Promise((r) => setTimeout(r, 50)); }; p.x = h.self.x + 6.2; p.z = h.self.z + 7.2; await W(true); const seen = H.view.sees(p), off = document.querySelector('#actions [data-go=look]').disabled; p.x = x; p.z = z; await W(false); return { seen, off, back: !document.querySelector('#actions [data-go=look]').disabled }; }, second);
  say('화면 밖의 짐승으로는 지켜보기가 켜지지 않는다', !outside.seen && outside.off && outside.back, outside);

  // 5. 화면이 가려지면 멈추고 당긴 활은 내려놓는다
  await stand(second, 5); await page.waitForTimeout(200); const frozen = await g(async () => { const H = window.__hunt; H.act('pull'); const had = !!H.hunt.bow; H.pause(true); const t = H.hunt.time; await new Promise((r) => setTimeout(r, 400)); const same = H.hunt.time === t && !H.hunt.bow; H.pause(false); return { had, same }; }); say('화면이 가려지면 멈추고 활을 내려놓는다', frozen.had && frozen.same, frozen);

  // 5-1. 새끼 곁의 사슴을 골라 두어도 곁의 산토끼는 겨눈다. 손가락이 단추 밖으로 나가도 당김이 이어지고, 맞은 글을 함께 달아난 짐승의 글이 덮지 않는다
  await stand(second, 4.5); await g(([no]) => { const h = window.__hunt.hunt, p = h.prey.find((q) => q.no === no), w = h.prey.find((q) => q.no !== no); Object.assign(w, { who: 'doe', id: 'deer', safe: true, x: p.x + 2.5, z: p.z, home: { x: p.x + 2.5, z: p.z }, state: 'calm', act: 'graze', t: 0, long: 1e9, to: null, alarm: 0, face: Math.PI }); }, [second]); await page.waitForTimeout(500);
  const doe = await g(([no]) => { const w = window.__hunt.hunt.prey.find((q) => q.no !== no && q.state !== 'left'); return window.__hunt.view.point(w.x, 0.5, w.z); }, [second]); await page.touchscreen.tap(doe.x, doe.y); await until(() => /사슴/.test(document.getElementById('message').textContent), null, 5000); const named = await text(), lit = await g(() => !document.querySelector('#actions [data-go=bow]').disabled);
  await down(bx, by); await page.waitForTimeout(150); await slide(bx, by - 160); const kept = await still(0.02); await page.waitForTimeout(120); const before = await g(() => window.__hunt.hunt.bow?.no); await up(); await until(() => window.__hunt.hunt.bags.length === 1, null, 8000); await page.waitForTimeout(500); const after = await text();
  say('겨눌 수 없는 짐승을 골라도 곁의 짐승을 겨누고, 손가락이 밖으로 나가도 떼면 쏜다', /사슴/.test(named) && lit && kept && before === second, { named, lit, before }); say('맞은 글을 달아난 짐승의 글이 덮지 않는다', /맞혔습니다/.test(after) && await g(() => window.__hunt.hunt.prey.some((p) => p.state === 'flee' || p.spooks > 0)), after);
  await g(() => { const h = window.__hunt.hunt; h.bags.length = 0; for (const p of h.prey) p.state = 'left'; });

  // 5-2. 문을 누르고 가다가 수첩을 열면 나가지 않는다. 끝까지 가면 마을로 나간다(7번 뒤에서 본다)
  const toGate = () => g(() => { const h = window.__hunt.hunt; h.self.x = 0; h.self.z = 24; h.self.goal = null; });
  // 카메라가 멈춘 뒤에 누를 자리를 구한다. 느린 기계에서는 시간으로 기다리면 아직 움직인다
  const settled = () => g(() => new Promise((done) => { let last = null, calm = 0, n = 0; const look = () => { const p = window.__hunt.view.point(0, 0, 26.6); calm = last && Math.hypot(p.x - last.x, p.y - last.y) < 0.2 ? calm + 1 : 0; last = p; if ((++n > 5 && calm > 4) || n > 900) done(calm > 4); else requestAnimationFrame(look); }; look(); }));
  await toGate(); await settled(); const door = await g(() => window.__hunt.view.point(0, 0, 26.6)); await page.touchscreen.tap(door.x, door.y); await page.waitForTimeout(150); const going = await g(() => !!window.__hunt.hunt.self.goal);
  await page.locator('#book-open').tap(); await page.waitForTimeout(300); await page.locator('#hunt-panel .life-close').tap(); await page.waitForTimeout(500); say('문으로 가다가 수첩을 열면 나가지 않는다', going && /hunt\.html/.test(page.url()), { going, url: page.url() });

  // 6. 하루 셋이 차면 활은 꺼지고 지켜보기는 된다. 새로 열어도 그대로다
  const full = serializeHunt({ ...createHuntState(), day, taken: list.map((p, i) => i).filter((i) => !list[i].safe).slice(0, DAILY), caught: { hare: { n: 5, first: '2026-12-20' }, deer: { n: 1, first: day } }, seen: { hare: { graze: '2026-12-20', wash: day } }, found: { game: 7, fur: 5, hide: 1, antler: 1 } });
  await g(([k, v]) => window.localStorage.setItem(k, v), [HUNT_KEY, full]); await page.goto(url); await ready('__hunt'); const rest = await g(() => window.__hunt.hunt.prey.map((p) => p.no)); await stand(rest[0], 5); await until(() => !document.querySelector('#actions [data-go=look]').disabled); /* 보는 곳이 먼 어귀에서 따라온다. 화면에 든 짐승만 지켜본다 */
  say('셋을 잡은 날에는 활이 꺼지고 지켜볼 수는 있다', await page.locator('#quota').textContent() === `${DAILY}/${DAILY}` && await g(() => document.querySelector('#actions [data-go=bow]').disabled && !document.querySelector('#actions [data-go=look]').disabled) && /그만 잡습니다/.test(await text()), await text());

  // 7. 수첩
  await page.locator('#book-open').tap(); await until(() => document.getElementById('hunt-panel').open); await page.waitForTimeout(400); await shot('book'); const note = await page.locator('#hunt-panel').textContent();
  const box = await g(() => { const r = document.getElementById('hunt-panel').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), t0 = await g(() => window.__hunt.hunt.time); await page.waitForTimeout(300);
  say('수첩에 잡은 수와 본 모습과 가진 것이 적히고, 펼친 동안 숲이 멈춘다', /산토끼/.test(note) && /잡은 수 5/.test(note) && /본 모습 2\/3/.test(note) && box && await g((t) => window.__hunt.hunt.time === t, t0), note.slice(0, 200)); await page.locator('#hunt-panel .life-close').tap(); await until(() => !document.getElementById('hunt-panel').open);

  // 8. 문까지 걸어가면 마을로 돌아온다. 수첩, 발자취, 장터가 안다
  await toGate(); await settled(); const way = await g(() => window.__hunt.view.point(0, 0, 26.6)); await page.touchscreen.tap(way.x, way.y); await page.waitForURL((u) => !/hunt\.html/.test(u.href), { timeout: 20000 }); await ready('__game'); await page.locator('#fish-log').tap(); await page.locator('#log-tab-gather').tap(); const rows = await g(() => [...document.querySelectorAll('#hunt-list li')].map((x) => x.textContent)); say('마을의 수첩에 만난 짐승과 얻은 것이 적힌다', rows.length === 6 && /산토끼/.test(rows[0]) && /들고기/.test(rows[2]), rows); say('문을 누르면 걸어가 마을로 나온다', !/hunt\.html/.test(page.url()));
  await page.locator('#fish-close').tap(); const sold = await g(async () => { const r = await window.__game.deepwood.give({ type: 'sell', id: 'game', n: 2, day: '2026-12-26' }); return { ok: r.ok, earned: window.__game.deepwood.state.earned }; }); say('얻은 것을 판 것이 사냥 기록에 적힌다', sold.ok && sold.earned > 0 && (await g((k) => JSON.parse(window.localStorage.getItem(k)).sold.game, HUNT_KEY)) === 2, sold);
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
