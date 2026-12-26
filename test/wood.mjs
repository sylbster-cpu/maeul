// 그늘숲(18단계): 숲 공터의 어귀에서 들어가 그늘을 등불로 흩고 방울로 달래고, 지나가고, 불씨를 다 쓰고, 도구를 고치고, 마을에서 만들어 놓는다.
//   TOUCH=1 node tools/shot.mjs / shots/wood 390 844 test/wood.mjs
import { WOOD_KEY, createWoodState, serializeWood, woodOfDay } from '../src/wood.js';
import { FLAME, KINDS } from '../src/shade.js';
import { shadowsWhile, rested, kept as followed, moveAround, tidy } from './shadow-rest.mjs';

export default async function woodTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const until = (fn, arg, timeout = 25000) => page.waitForFunction(fn, arg, { timeout, polling: 'raf' }).then(() => true, () => false);
  const ready = (kind) => page.waitForFunction((k) => window.__ready === true && !!window[k], kind, { timeout: 60000 });
  const saved = async () => { await page.waitForTimeout(250); return g((k) => JSON.parse(window.localStorage.getItem(k)), WOOD_KEY); }, text = () => page.locator('#message').textContent();
  const still = () => until(() => !window.__wood.busy && document.querySelectorAll('#actions button:not(:disabled)').length > 0);
  // 단추가 바뀐 뒤 0.4초는 잇달아 누르던 손을 막느라 누름을 받지 않는다(wood-play.js 의 press.until). 새 단추가 나온 다음 그만큼 지나고 누른다
  const go = async (key) => { const b = page.locator(`#actions [data-go=${key}]:not(:disabled)`); await b.waitFor(); if (['deep', 'again', 'back'].includes(key)) await page.waitForTimeout(450); await b.tap(); };
  await ready('__game');

  // 1. 어귀를 누르면 그 앞으로 걸어가고, 단추로 들어간다
  await g(() => { window.localStorage.removeItem('maeul:wood'); window.localStorage.setItem('maeul:neighbors', JSON.stringify({ version: 1, met: { dani: { first: '2026-12-20', last: '2026-12-23', days: 2 } } })); const G = window.__game; G.character.setPlace('yard', -7, -11.5, 0); G.view.snapFocus(-7, -12.5); });
  const seen = await until(() => window.__game.view.outside.getObjectByName('Thicket')?.visible); await g(() => window.__game.travel.lifeAction('life:thicket'));
  const enter = '.thicket-actions:not([hidden]) [data-act=enter]'; say('어귀를 누르면 그 앞으로 걸어가 들어가는 단추가 나온다', seen && await until((s) => !!document.querySelector(s), enter));
  // 문에 바짝 서도 단추가 나온다(2026-12-26 사용자 "그늘숲 입장이 안 돼요")
  await g(() => { window.__game.character.setPlace('yard', -7, -12, 0); }); await until((s) => !document.querySelector(s), enter); const sill = await g(() => window.__game.view.screenPoint(-7, -15, 0)); await page.touchscreen.tap(sill.x, sill.y);
  say('문 바로 앞의 땅을 눌러도 들어가는 단추가 나온다', await until((s) => !!document.querySelector(s), enter), await g(() => ({ ...window.__game.character.pos })));
  await page.waitForTimeout(500); await shot('mouth'); await page.locator(enter).tap(); await page.waitForURL(/wood\.html/, { timeout: 20000 }); await ready('__wood');
  say('그늘숲의 어귀에 선다', await still() && await g(() => window.__wood.where === -1 && document.querySelectorAll('#actions button').length === 3));
  const calmShade = await shadowsWhile(page, 'window.__wood.view'); say('어귀에 가만히 서 있으면 그림자를 쉰다', rested(calmShade), calmShade);
  const stepping = shadowsWhile(page, 'window.__wood.view', 6); await g(() => { const s = window.__wood.meet.self; s.goal = { x: 0, z: s.z > 0 ? -2 : 3 }; }); const stepped = await stepping; await g(() => { window.__wood.meet.self.goal = null; });
  say('어귀에서 걸으면 그림자가 화면마다 따라간다', followed(stepped, 2), stepped);

  // 날을 정해 두고 본다(그늘이 날마다 다르다)
  const day = '2026-12-24', wood = woodOfDay(day); await page.goto(new URL(`/wood.html?day=${day}`, page.url()).href); await ready('__wood'); await still();
  await go('friend'); say('인사한 주민과 함께 간다', await g(() => window.__wood.friend === 'dani' && window.__wood.meet.friend.help === 'ember') && /단이.*불씨/.test(await text()), await text()); await go('friend'); say('한 번 더 누르면 혼자 간다', await g(() => window.__wood.friend === null));

  // 2. 첫 빈터. 단추 셋만으로 그늘을 흩는다: 웅크리면 비키고, 숨을 고르면 비춘다
  await go('deep'); await until(() => window.__wood.where === 0); await still();
  say('빈터마다 그날의 그늘이 있다', await g((ids) => JSON.stringify(window.__wood.meet.foes.map((f) => f.id)) === ids, JSON.stringify(wood[0])), wood[0]);
  const movingShade = await shadowsWhile(page, 'window.__wood.view', 8); say('그늘이 움직이는 동안 그림자가 화면마다 따라간다', followed(movingShade), movingShade);
  const step = (state) => until((s) => window.__wood.meet.over || window.__wood.meet.foes.some((f) => !f.done && f.state === s), state);
  const lit = []; await step('tell'); await shot('tell'); lit.push(await page.locator('#actions [data-go=side]').evaluate((b) => b.classList.contains('primary')) || await page.locator('#actions [data-go=ring]').evaluate((b) => b.classList.contains('primary')));
  // 규칙대로 하는 사람을 흉내 낸다. 화면이 느려도 때를 놓치지 않도록 쪽 안에서 단추를 누른다(누르는 순간 움직이는 단추이므로 pointerdown)
  const play = (how, stop = 60000) => g(([mode, ms]) => new Promise((done) => {
    const W = window.__wood, end = performance.now() + ms, press = (k) => { const b = document.querySelector(`#actions [data-go=${k}]`); b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); window.dispatchEvent(new PointerEvent('pointerup')); }; let last = '';
    const tick = () => {
      const m = W.meet; if (!m || m.over || performance.now() > end) { done(m?.over || 'late'); return; }
      for (const f of m.foes.filter((q) => !q.done)) {
        const key = `${f.no}:${f.state}`; if (mode === 'ring') { if (document.querySelector('#actions [data-go=ring]')?.classList.contains('primary') && m.self.rest === 0) { press('ring'); break; } if (m.self.goal === null && f.state === 'roam' && Math.hypot(f.x - m.self.x, f.z - m.self.z) > 3.4) m.self.goal = { x: f.x * 0.6 + m.self.x * 0.4, z: f.z * 0.6 + m.self.z * 0.4 }; }
        else if (f.state === 'tell' && f.t > 0.35 && !f.feint && last !== key && m.self.dashRest === 0) { last = key; press('side'); break; } else if (f.state === 'dazed') { last = ''; if (m.self.rest === 0) press('shine'); break; } else if (f.state === 'roam') last = '';
      } requestAnimationFrame(tick); }; tick(); }), [how, stop]);
  // 켜진 단추와 글이 늘 같은 말을 한다: 두 번째로 덤비고 숨을 고를 때도 할 일을 말한다
  const told = await g(async () => { const W = window.__wood, m = document.getElementById('message'), f = W.meet.foes[0], out = [], frames = (n) => new Promise((d) => { const t = () => (n-- > 0 ? requestAnimationFrame(t) : d()); t(); }); for (const state of ['tell', 'dazed', 'tell', 'dazed']) { Object.assign(f, { state: 'roam', wait: 9, t: 0, aim: null }); await frames(4); m.textContent = ''; Object.assign(f, { state, t: 0 }); await frames(4); out.push([m.textContent, document.querySelector('#actions .primary')?.dataset.go]); } Object.assign(f, { state: 'dazed', t: 0 }); await frames(4); W.meet.events.push({ type: 'hurt', flame: W.meet.flame }); await frames(4); out.push([m.textContent, document.querySelector('#actions .primary')?.dataset.go]); Object.assign(f, { state: 'roam', wait: 0.6, t: 0 }); return out; });
  say('처음 만난 그늘에서는 덤빌 때마다, 숨을 고를 때마다 글이 할 일을 말한다', told.every(([t, lit], i) => (i === 4 ? /^불씨가 .+ 지금 등불을 비추세요/ : i % 2 ? /지금 등불을 비추세요/ : /자리에서 비키세요/).test(t) && lit === (i % 2 || i === 4 ? 'shine' : 'side')), told);
  const first = await play('lamp'); let log = await saved(); await still();
  say('비키고 비추면 그늘이 흩어지고 조각을 얻는다', first === 'clear' && log.found.shard === wood[0].length && log.met[wood[0][0]].gone >= 1 && lit[0], { first, found: log.found, 말: await text() }); await shot('clear');
  say('끝나면 더 깊이 가거나 돌아간다', await g(() => [...document.querySelectorAll('#actions button')].map((b) => b.dataset.go).join()) === 'back,again,deep' && await page.locator('#book-open').textContent() === '수첩');

  await page.waitForTimeout(100); const spot = await g(() => window.__wood.view.point(2.4, 0, 1.4)); await page.touchscreen.tap(spot.x, spot.y);
  say('그늘을 보낸 뒤에도 둘레를 걷는다', await until(() => Math.hypot(window.__wood.meet.self.x - 2.4, window.__wood.meet.self.z - 1.4) < 0.4 && window.__wood.where === 0, null, 6000), await g(() => [window.__wood.meet.self.x, window.__wood.meet.self.z]));
  // 연습을 한 번 하고 나서 더 깊이 가도 처음 만난 그늘에서는 얻는다
  // 마지막 한 번은 진짜 손가락으로 누르고 0.15초 뒤에 뗀다. 그 사이 단추 줄이 바뀌어도 새 단추가 눌리지 않아야 한다
  const kept = await g(() => Number(document.getElementById('lamp').dataset.n)); await go('again'); await until(() => window.__wood.meet.foes.some((f) => !f.done)); await still();
  const cdp = await page.context().newCDPSession(page), box = await page.locator('#actions [data-go=shine]').boundingBox(), finger = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await g(() => { const m = window.__wood.meet; m.foes.forEach((f, i) => { if (i) f.done = true; else Object.assign(f, { left: 1, state: 'dazed', t: -30, x: m.self.x, z: m.self.z - 1 }); }); });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] }); await page.waitForTimeout(150); const held = await g(() => [window.__wood.meet.over, document.querySelector('#actions button').dataset.go]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(700); await still(); const drill = await saved();
  say('마지막을 누른 손가락이 새 단추까지 누르지 않는다', held[0] === 'clear' && held[1] === 'ring' && await g(() => window.__wood.where === 0 && [...document.querySelectorAll('#actions button')].map((b) => b.dataset.go).join() === 'back,deep'), held);

  // 3. 둘째 빈터. 때맞춰 방울을 울려 달랜다
  await page.locator('#actions [data-go=deep]').focus(); await page.keyboard.press('Enter'); await until(() => window.__wood.where === 1); await still();
  say('연습에서 찬 불씨는 가져가지 않고, 옮긴 뒤 초점이 단추로 돌아온다', await g((n) => window.__wood.meet.flame === n && document.activeElement?.closest('#actions') !== null, kept), { kept, now: await g(() => [window.__wood.meet.flame, document.activeElement?.tagName]) });
  await g(() => { window.__wood.meet.flame = 4; }); const second = await play('ring'); log = await saved(); await still();
  say('연습 뒤에 더 깊이 가서 때맞춰 방울을 울리면 달래지고 달빛 실을 얻는다', drill.found.shard === wood[0].length && second === 'clear' && log.found.thread === wood[1].length && Object.values(log.met).some((e) => e.friend), { second, found: log.found });

  // 4. 셋째 빈터는 지나간다. 그늘을 눌러 비추기, 화면을 끄면 멈추기
  await go('deep'); await until(() => window.__wood.where === 2); await still(); await until(() => window.__wood.meet.time > 0.3);
  const at = await g(() => { const W = window.__wood, f = W.meet.foes[0], p = W.view.point(f.x, 0.5, f.z); return { ...p, foe: W.view.hit(p.x, p.y)?.foe }; }); await page.touchscreen.tap(at.x, at.y);
  say('그늘을 누르면 다가가 비춘다', at.foe !== undefined && await until(() => window.__wood.meet.self.act === 'shine' || !!window.__wood.meet.self.goal, null, 3000), at);
  await page.locator('#home').evaluate((b) => b.focus()); const t0 = await g(() => { window.__wood.pause(true); return window.__wood.meet.time; }); await page.waitForTimeout(400); say('화면이 가려지면 멈춘다', await g((t) => window.__wood.meet.time === t, t0)); await g(() => window.__wood.pause(false));
  say('마주할 때는 머리의 단추가 지나가기다', await page.locator('#book-open').textContent() === '지나가기'); await page.locator('#book-open').tap(); await until(() => window.__wood.where === 3); await still();
  const passed = await saved(); say('지나가면 다음 빈터로 가고 얻는 것은 없다', JSON.stringify(passed.found) === JSON.stringify(log.found), passed.found);

  // 5. 불씨를 다 쓰면 어귀로 돌아오고 얻은 것은 그대로다. 비키지 않고 가만히 있는다
  const before = await g(() => window.__wood.meet.flame), hurt = await g(() => new Promise((done) => { const W = window.__wood; W.meet.flame = 1; const end = performance.now() + 40000; const tick = () => (W.meet.over === 'out' || performance.now() > end ? done(W.meet.over) : requestAnimationFrame(tick)); tick(); })), lostBar = await g(() => ({ go: [...document.querySelectorAll('#actions button')].map((b) => b.dataset.go).join(), on: [...document.querySelectorAll('#actions button')].filter((b) => !b.disabled || b.classList.contains('primary')).length, book: document.getElementById('book-open').disabled, text: document.getElementById('message').textContent })); say('불씨가 다 꺼지면 이긴 화면의 단추가 켜지지 않는다', lostBar.go === 'ring,shine,side' && lostBar.on === 0 && lostBar.book && lostBar.text === '불씨가 다 꺼졌습니다.', lostBar);
  say('불씨가 다 꺼지면 어귀로 돌아오고 불씨가 다시 찬다', before > 0 && hurt === 'out' && await until(() => window.__wood.where === -1 && !window.__wood.busy) && /얻은 것은 그대로/.test(await text()) && await g((n) => window.__wood.meet.flame === n, FLAME) && JSON.stringify((await saved()).found) === JSON.stringify(log.found), await text());

  // 6. 같은 날 다시 가면 만난 그늘은 없고, 다시 만나기는 얻는 것이 없다
  await go('deep'); await until(() => window.__wood.where === 0); await still(); const quiet = await text(); await go('again'); await until(() => window.__wood.meet.foes.length > 0); await still(); const again = await play('lamp'); await page.waitForTimeout(200);
  say('다시 만나기는 연습이라 얻는 것이 없다', /조용/.test(quiet) && again === 'clear' && JSON.stringify((await saved()).met) === JSON.stringify(log.met), { quiet, again }); await go('back'); await until(() => window.__wood.where === -1); await still();

  // 7. 도구 고치기와 수첩(가진 것을 넉넉히 심고 본다)
  const rich = serializeWood({ ...createWoodState(), day, taken: ['0:0'], met: { hare: { gone: 9, friend: 9, first: day }, stag: { gone: 1, friend: 0, first: day } }, found: { shard: 20, thread: 20, horn: 1 }, horn: 2973 });
  await g(([k, v]) => { window.localStorage.setItem(k, v); window.__wood.book.reload(); }, [WOOD_KEY, rich]); await go('tools'); await until(() => document.getElementById('wood-panel').open); await page.waitForTimeout(400); await shot('tools');
  const twice = () => g(() => new Promise((done) => { const hit = () => document.querySelector('#wood-panel [data-make=lamp]').click(); hit(); setTimeout(() => { hit(); setTimeout(done, 500); }, 130); })), level = () => g((k) => JSON.parse(window.localStorage.getItem(k)).gear.lamp || 0, WOOD_KEY); await twice();
  say('처음 누르면 무엇이 나아지는지 보이고, 잇달아 눌러도 고치지 않는다', await level() === 0 && /한 번 더 누르면/.test(await page.locator('#wood-panel').textContent())); await twice();
  say('한 번 더 누르면 한 단계만 고친다', await level() === 1, { gear: (await saved()).gear }); await page.locator('#wood-panel .life-close').tap();
  await page.locator('#book-open').tap(); await until(() => document.getElementById('wood-panel').open); await page.waitForTimeout(400); await shot('book'); const note = await page.locator('#wood-panel').textContent();
  const fit = await g(() => { const r = document.getElementById('wood-panel').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
  say('수첩에 만난 그늘과 얻은 것이 적히고 모르는 그늘은 가린다', /토끼 그늘/.test(note) && /흩음 9 · 달램 9/.test(note) && !/부엉이/.test(note) && fit, note.slice(0, 160)); await page.locator('#wood-panel .life-close').tap(); await until(() => !document.getElementById('wood-panel').open);

  // 7-1. 등불로만 흩어 온 사람에게 방울의 쓰임을 한 번 일러 준다. 처음 보는 그늘이 있으면 말하지 않는다
  const only = async (kinds, seen) => {
    await g(([k, v, s]) => { window.localStorage.setItem(k, v); if (s) window.localStorage.setItem('maeul:bell-hint-seen', '1'); else window.localStorage.removeItem('maeul:bell-hint-seen'); },
      [WOOD_KEY, serializeWood({ ...createWoodState(), met: Object.fromEntries(kinds.map((k) => [k, { gone: 2, friend: 0, first: '2026-12-20' }])) }), seen]);
    await page.reload(); await ready('__wood'); await still(); await go('deep'); await until(() => window.__wood.where === 0); await still(); await page.locator('#book-open').tap();
    await until(() => window.__wood.where === 1); await still(); return text();
  };
  const allKinds = Object.keys(KINDS), heard = await only(allKinds, false), kept7 = await g(() => window.localStorage.getItem('maeul:bell-hint-seen')), later = await only(allKinds, true), fresh = await only(allKinds.filter((k) => !wood[1].includes(k)), false);
  say('등불로만 흩어 온 사람에게 방울의 쓰임을 한 번만 일러 준다', /방울로 달래면/.test(heard) && kept7 === '1' && !/방울로 달래면/.test(later), { heard, later });
  say('처음 보는 그늘이 있으면 방울 이야기를 하지 않는다', !/방울로 달래면/.test(fresh) && /그늘이 있습니다/.test(fresh), fresh);
  await g(([k, v]) => window.localStorage.setItem(k, v), [WOOD_KEY, rich]); await page.reload(); await ready('__wood'); await still();

  const moves = await moveAround(page, '__wood', [[0], [-1]]); say('여러 번 오가도 버린 것이 쌓이지 않고 그림자를 바로 다시 그린다', tidy(moves), moves); await still();
  // 8. 마을로 돌아와 작업대에서 만들고 집에 놓는다. 수첩의 발자취에도 적힌다
  await page.locator('#home').tap(); await page.waitForURL((u) => !/wood\.html/.test(u.href), { timeout: 20000 }); await ready('__game');
  const made = await g(() => window.__game.thicket.goods.make('moon_mobile')); say('작업대에서 달빛 모빌을 만든다', made.ok && /달빛 모빌/.test(made.text) && (await saved()).made.moon_mobile === 1, made);
  const put = await g(() => { const G = window.__game, cmd = (id, x) => ({ type: 'placeObject', space: 'yard', obj: null, id, part: 'moon_mobile', x, y: 4, rot: 0 }); const a = G.history.run([cmd('w1', 3)]), b = G.history.run([cmd('w2', 5)]); return [a?.ok ?? a, b?.ok ?? b, Object.values(G.store.state.spaces.yard.objects).filter((o) => o.part === 'moon_mobile').length]; });
  say('만든 수만큼만 집에 놓는다', put[2] === 1, put);
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3)); void KINDS;
}
