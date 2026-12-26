// 조개섬과 등불 동굴(17단계): 나루에서 배를 타고 가서 소라를 줍고, 갈림길을 골라 캐고, 지도로 돌아오고, 등불을 다 쓰고, 마을에서 돌단에 올리고 만들어 놓는다.
//   TOUCH=1 node tools/shot.mjs / shots/isle 390 844 test/isle.mjs
import { caveFor, caveOfDay, createIsleState, serializeIsle, backOf, windy, ISLE_KEY, LIGHT, ROOMS } from '../src/isle.js';
import { shadowsWhile, rested, kept, moveAround, tidy } from './shadow-rest.mjs';

export default async function isleTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const until = (fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout, polling: 80 }).then(() => true, () => false);
  const ready = (kind) => page.waitForFunction((k) => window.__ready === true && !!window[k], kind, { timeout: 60000 });
  const saved = () => g((k) => JSON.parse(window.localStorage.getItem(k)), ISLE_KEY);
  const act = (name) => `.dock-actions:not([hidden]) [data-act=${name}]:not(:disabled)`;
  await ready('__game');

  // 1. 배를 누르면 나루로 걸어가고, 집을 저장한 뒤 섬으로 간다
  await g(() => { window.localStorage.removeItem('maeul:isle'); const G = window.__game; G.character.setPlace('yard', 18.5, 28.5, 0); G.view.snapFocus(18.5, 28.5); });
  const target = await until(() => window.__game.view.outside?.getObjectByName ? window.__game.view.outside.getObjectByName('Dock')?.visible : true);
  await g(() => window.__game.travel.lifeAction('life:dock:boat'));
  say('배를 누르면 나루로 걸어가 떠나는 단추가 나온다', target && await until((s) => !!document.querySelector(s), act('sail')) && await g(() => window.__game.dock.focused === 'boat'));
  { const spots = []; for (const x of [20.6, 21.5, 23.5]) { await g((x) => window.__game.character.setPlace('yard', x, 30.4, 0), x); await page.waitForTimeout(120); spots.push(await g(() => window.__game.dock.focused)); } say('배 앞과 나루의 양옆 어디에 서도 떠나는 단추가 나온다', spots.every((k) => k === 'boat'), spots); await g(() => { window.__game.character.setPlace('yard', 22.5, 29.5, 0); }); await until((s) => !!document.querySelector(s), act('sail')); }
  await page.waitForTimeout(300); await shot('dock');
  await page.locator(act('sail')).tap(); await page.waitForURL(/island\.html/, { timeout: 20000 }); await ready('__isle');
  say('배를 타면 조개섬에 닿는다', await until(() => !window.__isle.busy && !window.__isle.view.sailing && document.querySelectorAll('#actions button').length === 3) && await g(() => window.__isle.where === 'shore'));
  const quiet = await shadowsWhile(page, 'window.__isle.view'); say('가만히 서 있으면 그림자를 쉰다', rested(quiet), quiet);
  const step = shadowsWhile(page, 'window.__isle.view', 6); await g(() => { const c = window.__isle.view.character; c.goTo(c.pos.x > 6 ? 4 : 8, 5); }); const walked = await step;
  say('걸으면 그림자가 화면마다 따라간다', kept(walked, 2), walked); await until(() => !window.__isle.view.character.walking);
  await shot('shore');

  // 여기부터는 날을 정해 두고 본다(동굴의 길이 주마다 달라 벽을 두드리지 않는 주가 있다)
  await page.goto(new URL('/island.html?day=2026-12-24', page.url()).href); await ready('__isle'); await until(() => !window.__isle.busy && document.querySelectorAll('#actions button').length === 3);

  // 2. 소라 껍데기 셋. 하나는 그 자리를 눌러 줍고 나머지는 단추로 줍는다
  const go = (key) => page.locator(`#actions [data-go=${key}]:not(:disabled)`).tap();
  const at = await g(() => { const { view } = window.__isle, seen = [0, 1, 2].map((i) => { const [x, z] = view.places[`shell${i}`].hit, p = view.point(x, 0.15, z); return { ...p, i, hit: view.hit(p.x, p.y)?.key }; }), r = document.getElementById('isle-canvas').getBoundingClientRect(); return seen.find((p) => p.hit === `shell${p.i}` && p.x > 10 && p.x < window.innerWidth - 10 && p.y > r.top + 50 && p.y < r.bottom - 10) || null; });
  if (at) await page.touchscreen.tap(at.x, at.y); else await go('shell');
  say('소라 껍데기를 눌러 줍는다', !!at && await until(() => window.__isle.book.store.state.found.shell?.count === 1), at);
  say('처음 얻은 것은 어디에 쓰는지 한마디 한다', await until(() => /작업대에서 재료로/.test(document.getElementById('message').textContent)), await page.locator('#message').textContent());
  for (const n of [2, 3]) { await until(() => !document.querySelector('[data-go=shell]').disabled); await go('shell'); await until((k) => window.__isle.book.store.state.found.shell?.count === k, n); }
  say('하루에 셋을 줍고 단추가 흐려진다', (await saved()).found.shell.count === 3 && await until(() => document.querySelector('[data-go=shell]').disabled), await page.locator('#message').textContent());

  // 3. 동굴. 바람을 따라 깊은 방까지 간다. 방마다 캔다
  const day = await g(() => window.__isle.day), cave = caveFor(caveOfDay(day)), calmRoom = (room) => until((r) => window.__isle.where === r && !window.__isle.busy && document.querySelectorAll('#actions button').length > 0, room);
  await go('mouth'); say('동굴 입구로 들어간다', await calmRoom('gate') && /등불 5\/5/.test(await page.locator('#lamp').textContent()));
  const first = await page.locator('#message').textContent(); say('갈림길에서 두 길의 기척과 바람을 한 번에 읽는다', /^바람을 따라가면 가장 깊은 방이 나옵니다\.\n(왼쪽은 .+, 오른쪽은 .+입니다|두 길 모두 .+입니다)\.\n.*바람이 붑니다\.$/.test(first) && first.split('\n').every((l) => l.length <= 34), first); await shot('gate');
  let here = 'gate'; const path = [], got = {};
  const enter = async (to) => { const out_ = cave.exits[here], key = out_.length === 1 ? 'right' : out_[0] === to ? 'left' : 'right'; await go(key); const ok = await calmRoom(to); here = to; path.push(to); return ok; };
  // 벽의 구석을 먼저 두드린다. 숨은 자리는 가장자리에서 0.14 안에 없으므로(isle.js TAP.edge) 한 번에 드러나지 않는다. 가운데를 두드리면 열 번에 한 번쯤 바로 캐져 다음 순서가 막혔다(2026-12-24 main)
  const wall = {}, dig = async (mode) => {
    const kind = cave.kinds[here], before = (await saved()).found[kind]?.count || 0; await go('vein');
    if (['crystal', 'fossil', 'star'].includes(kind)) {
      if (!await until(() => !!document.querySelector('#isle-panel[open] #tap-stage'))) return null;
      if (mode === 'wall') { const box = await page.locator('#tap-stage').boundingBox(); await page.touchscreen.tap(box.x + box.width * 0.03, box.y + box.height * 0.03); await page.waitForTimeout(350); await shot('tap'); wall.hit = await page.locator('#tap-stage').getAttribute('data-taps'); wall.plain = await page.locator('#tap-assist').evaluate((b) => !b.matches('.cook-assist') && b.textContent === '대신 두드려 주기');
        await page.locator('#isle-panel .life-close').tap(); await until(() => !document.getElementById('isle-panel').open); await go('vein'); await until(() => !!document.querySelector('#isle-panel[open] #tap-stage')); wall.again = await page.locator('#tap-stage').getAttribute('data-taps'); }
      for (let i = 0; i < 9 && await page.locator('#tap-assist:not(:disabled)').count(); i++) await page.locator('#tap-assist').tap();
      await until(() => /캤습니다/.test(document.getElementById('tap-line')?.textContent || '')); if (kind === 'crystal' || mode === 'wall') { await page.waitForTimeout(400); await shot('found'); } await page.locator('#isle-panel .life-close').tap(); wall.focus = await until(() => !!document.activeElement?.closest('#actions'), null, 3000);
    }
    await until(([k, n]) => (window.__isle.book.store.state.found[k]?.count || 0) > n, [kind, before]); const n = ((await saved()).found[kind]?.count || 0) - before; got[kind] = (got[kind] || 0) + n; return n;
  };
  // 걸어가는 사이 지도를 열면 걷던 일은 그만둔다(창 뒤에서 방이 바뀌거나 등불이 줄지 않는다)
  await go('left'); await page.locator('#map-open').tap(); await page.waitForTimeout(1500);
  say('걷는 중에 지도를 열면 하던 일을 그만둔다', await g(() => window.__isle.where === 'gate' && document.getElementById('isle-panel').open) && (await saved()).lit.length === 0); await page.locator('#isle-panel .life-close').tap();
  // 길을 화면에서 바로 눌러도 간다
  const lead = cave.exits.gate.findIndex((x) => windy(cave, x)), door = await g((right) => { const { view } = window.__isle, p = right ? view.point(4.9, 1, 0.2) : view.point(0.2, 1, 4.9); return { ...p, hit: view.hit(p.x, p.y)?.key }; }, lead); await page.touchscreen.tap(door.x, door.y);
  say('갈림길을 눌러서 들어가고, 돌아 나온다', door.hit === ['left', 'right'][lead] && await calmRoom(cave.exits.gate[lead]), door); await go('back'); await calmRoom('gate');
  let moved = true, dug = true;
  while (here !== 'deep') { moved = await enter(cave.exits[here].find((r) => windy(cave, r))) && moved; const n = await dig(path.length === 1 ? 'wall' : ''); dug = n >= 1 && n <= 2 && dug; if (path.length === 2) await shot('room'); }
  await shot('deep');
  say('바람을 따라가면 네 번째에 깊은 방이고, 방마다 하나나 둘을 얻는다', moved && dug && path.length === 4 && got.star === 1, { path, got });
  say('벽을 눌러 두드리고, 그만두었다 다시 열어도 두드린 수가 이어진다. 창을 닫으면 아래 단추로 초점이 돌아온다', wall.hit === '1' && wall.again === '1' && wall.focus && wall.plain, wall);
  say('등불이 하나 남고 캔 자리는 흐려진다', (await saved()).lit.length === 4 && /1\/5/.test(await page.locator('#lamp').textContent()) && await page.locator('[data-go=vein]').isDisabled());

  // 4. 지도로 앞의 방에 바로 가고, 남은 등불로 옆 방을 밝히면 새 방에는 더 못 간다
  await page.locator('#map-open').tap(); await until(() => document.getElementById('isle-panel').open); await page.waitForTimeout(400); await shot('map');
  const map = await g(() => { const p = document.getElementById('isle-panel').getBoundingClientRect(); return { rooms: document.querySelectorAll('.isle-map button').length, on: document.querySelectorAll('.isle-map button:not(:disabled)').length, apart: [...document.querySelectorAll('.isle-map button')].every((b) => { const r = b.getBoundingClientRect(); return [[0.5, 0.12], [0.5, 0.5], [0.5, 0.88]].every(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y) === b); }), fit: p.top >= 0 && p.bottom <= window.innerHeight && p.left >= 0 && p.right <= window.innerWidth, spill: [...document.querySelectorAll('.isle-map button, .isle-bag button, .life-close')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > p.bottom || r.right > p.right; }).length }; });
  say('지도에 가 본 방이 적히고 화면 안에 들고, 누르는 자리가 겹치지 않는다', map.rooms === 5 && map.on === 4 && map.apart && map.fit && !map.spill, map);
  // 누르는 자리만 있고 그림과 수가 그려지지 않던 적이 있다(독립 검토). 칸마다 여러 빛깔이 보이고, 「닫기」에 덮이지 않는다
  const bag = await g(() => { const lit = (n) => [...document.querySelectorAll('canvas.ui-canvas')].some((c) => { const base = c.getBoundingClientRect(), k = c.width / c.clientWidth; if (n.bottom > base.bottom || !n.width) return false; const d = c.getContext('2d').getImageData(Math.round(n.left * k), Math.round((n.top - base.top) * k), Math.max(1, Math.round(n.width * k)), Math.round(n.height * k)).data; let light = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 215 && d[i + 1] > 200 && d[i + 2] > 150) light++; return light > 4; }); return [...document.querySelectorAll('.isle-bag button')].map((b) => { const r = b.getBoundingClientRect(); return lit(b.querySelector('b').getBoundingClientRect()) && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === b; }); });
  say('지도의 가진 것에 그림과 수가 그려지고 다른 단추에 덮이지 않는다', bag.length === 6 && bag.every(Boolean), bag);
  await page.locator('.isle-bag [data-find=star]').tap(); const star = await page.locator('#isle-panel .market-board').textContent(); await page.waitForTimeout(250); await shot('bag'); await page.locator('.isle-bag [data-find=pearl]').tap(); const none = await page.locator('#isle-panel .market-board').textContent();
  say('가진 것을 누르면 이름과 쓸 곳을 알리고, 찾지 못한 것은 이름을 말하지 않는다', /^별돌 · .*돌단/.test(star) && (got.pearl ? /^진주/.test(none) : none === '아직 찾지 못한 것입니다.'), { star, none });
  await page.locator('.isle-map [data-room=gate]').tap(); say('지도에서 누르면 그 방으로 바로 간다', await calmRoom('gate')); here = 'gate';
  const other = cave.exits.gate.find((r) => r !== path[0]); const sub = await page.locator('#sub').textContent(); say('입구의 부제가 남은 등불의 수를 말한다', sub === '새 방 하나를 밝힐 등불이 있습니다', sub); say('등불을 다 쓴다', await enter(other) && (await saved()).lit.length === LIGHT);
  const dark = cave.exits[other].filter((r) => !path.includes(r)), shut = await g(() => [...document.querySelectorAll('#actions [data-go=left], #actions [data-go=right]')].map((b) => b.disabled));
  say('등불이 없으면 밝히지 않은 길만 흐려지고 까닭을 알린다', shut.filter(Boolean).length === dark.length && /등불이 다/.test(await page.locator('#message').textContent()), { shut, dark });
  await go('back'); await calmRoom('gate'); const spent = await page.locator('#sub').textContent(); say('등불을 다 쓰면 입구에서도 그렇게 말한다', spent === '오늘은 새 방을 더 밝힐 수 없습니다', spent); await go('back'); say('돌아 나오면 바닷가다', await calmRoom('shore'));
  const total = (await saved()).found;

  // 다른 탭이 등불을 쓰고 돌아오면 화면이 기록을 따른다. 다음 날 깊은 방에 가면 별돌은 다음 계절이라고 알린다
  const base = await saved(); await g(([k, v]) => { window.localStorage.setItem(k, v); window.dispatchEvent(new StorageEvent('storage', { key: k })); }, [ISLE_KEY, JSON.stringify({ ...base, taken: base.taken.filter((x) => x !== 'shell1') })]);
  say('다른 탭의 기록을 화면이 따른다', await until(() => !document.querySelector('[data-go=shell]').disabled) && await g(() => window.__isle.view.room.shells.join() === 'false,true,false')); await g(([k, v]) => { window.localStorage.setItem(k, v); window.__isle.sync(); }, [ISLE_KEY, JSON.stringify(base)]);
  await go('mouth'); await calmRoom('gate'); await g(() => window.__isle.change('deep', 'back')); await calmRoom('deep'); const rock = await g(() => { const { view } = window.__isle, p = view.point(1.15, 0.9, 1.15); return { ...p, hit: view.hit(p.x, p.y)?.key }; }); await page.touchscreen.tap(rock.x, rock.y);
  say('캔 별돌 자리를 누르면 다음 계절에 자란다고 알린다', rock.hit === 'vein' && await until(() => /다음 계절/.test(document.getElementById('message').textContent)), { ...rock, text: await page.locator('#message').textContent() });
  // 방을 바꾼 뒤 한 장도 그리기 전에 잰 자리가 그린 뒤에도 그 자리다
  say('방이 바뀌면 카메라도 바로 옮겨 있다', await g(async () => { const { view, change } = window.__isle; await change('shore', 'mouth'); await new Promise((d) => setTimeout(d, 600));
    // 섬은 20초마다 화면을 기록에 맞춘다(isle-entry.js). 그것이 이 사이에 끼면 가짜 방이 바닷가로 돌아가므로 다시 잰다(2026-12-26)
    for (let n = 0; n < 4; n++) { view.setRoom({ id: 'gate', kind: null, seed: 1, exits: [], shells: [] }, 'back'); const a = view.point(1.15, 0.9, 1.15); await new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))); if (view.room.id !== 'gate') continue; const b = view.point(1.15, 0.9, 1.15); return Math.hypot(a.x - b.x, a.y - b.y) < 1; } return false; })); await g(() => window.__isle.change('shore', 'mouth')); await calmRoom('shore');

  // 섬에 있는 사이 날이 바뀌면 지난 날로 적지 않고 새 날로 시작한다(다른 화면이 새 날에 쓴 등불이 지워지지 않는다)
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10), fresh = caveFor(caveOfDay(next));
  await go('mouth'); await calmRoom('gate'); const old = await saved(), other5 = { ...old, day: next, lit: ['a1', 'a2'], taken: ['a1'], cave: fresh.no, seen: ['a1', 'a2'] };
  await g(([k, v, d]) => { window.localStorage.setItem(k, v); window.history.replaceState(null, '', `?day=${d}`); document.querySelector('#actions [data-go=left]').click(); }, [ISLE_KEY, JSON.stringify(other5), next]); // 섬이 20초마다 스스로 날을 맞추므로, 그것이 사이에 끼지 않게 바꾼 그 순간에 누른다
  say('섬에서 날이 바뀌면 바닷가에서 새 날로 시작하고 다른 화면의 기록을 지우지 않는다', await calmRoom('shore') && await g((d) => window.__isle.day === d, next) && JSON.stringify(await saved()) === JSON.stringify(other5) && await g(() => window.__isle.view.room.shells.every(Boolean)), await page.locator('#message').textContent());

  // 5. 마을로 돌아온다. 나루 앞에 서고, 돌단에 올리고, 수첩에 적힌다
  const moves = await moveAround(page, '__isle', [['gate', 'back'], ['shore', 'mouth']]); say('방을 여러 번 옮겨도 버린 것이 쌓이지 않고 그림자를 바로 다시 그린다', tidy(moves), moves);
  await go('boat'); await page.waitForURL((u) => !/island/.test(String(u)), { timeout: 25000 }); await ready('__game');
  say('배를 타면 나루 앞으로 돌아온다', await until((s) => !!document.querySelector(s), act('sail')), await g(() => window.__game.character.pos));
  await g(() => window.__game.travel.lifeAction('life:dock:shelf')); const up = await until((s) => !!document.querySelector(s), act('leave')), id = up && await page.locator(act('leave')).first().getAttribute('data-find');
  if (up) await page.locator(act('leave')).first().tap(); say('돌단에 하나를 올리면 마을에 남고 다시 올리지 못한다', up && await until((k) => !!window.__game.dock.store.state.left[k] && !document.querySelector(`.dock-actions [data-find=${k}]`), id), id);
  await page.waitForTimeout(500); await shot('shelf');
  await page.locator('#fish-log').tap(); await page.locator('#log-tab-gather').tap(); const rows = await g(() => [...document.querySelectorAll('#isle-list li')].map((x) => x.dataset.kind || x.dataset.made));
  say('수첩의 채집 칸 아래에 섬에서 찾은 것이 보인다', rows.length === Object.keys(total).length && rows.every((k) => total[k]), rows); await page.locator('#log-tab-prints').tap(); say('발자취에 섬 줄이 있다', await page.locator('#prints-list [data-kind=isle]').count() === 1); await page.locator('#fish-close').tap();

  // 6. 작업대에서 만들어 집에 놓는다. 옛 화면이 연 채로 있어도 기록이 겹치지 않는다
  await g(([k, v]) => window.localStorage.setItem(k, v), [ISLE_KEY, serializeIsle({ ...createIsleState(), found: { shell: { count: 9, first: day }, moss: { count: 4, first: day }, crystal: { count: 3, first: day } } })]);
  await page.reload(); await ready('__game');
  await g(async () => { const { FACILITIES } = await import('./src/village-life-rules.js'), s = FACILITIES.work.stand, G = window.__game; G.character.setPlace('yard', s.x, s.z, Math.PI); G.view.snapFocus(s.x, s.z); G.life.action('life:work'); });
  await page.waitForSelector('[data-make=crystal_lamp]'); await page.locator('[data-make=crystal_lamp]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await shot('bench');
  const order = () => g(() => [...document.querySelectorAll('.bench-list button')].map((b) => [b.dataset.make || b.dataset.craft, b.getAttribute('aria-disabled') === 'false', !!b.querySelector('small')])), before = await order(), can = before.filter((b) => !b[2]).map((b) => b[1]);
  say('지금 만들 수 있는 것이 앞에 있다', can[0] && can.lastIndexOf(true) < can.indexOf(false), before.slice(0, 6));
  const lack = await page.locator('[data-make=pearl_box]').getAttribute('aria-label'); await page.locator('[data-make=crystal_lamp]').tap();
  say('작업대에서 수정 등을 만들고, 모자라는 것은 까닭을 읽는다', await until(() => window.__game.dock.store.state.made.crystal_lamp === 1) && /진주가 2알 모자랍니다/.test(lack), lack);
  say('만든 뒤에도 차례가 그대로이고 어디에 있는지 창에 적힌다', await until(() => /꾸미기의 소품/.test(document.getElementById('bench-note')?.textContent || '')) && (await order()).map((b) => b[0]).join() === before.map((b) => b[0]).join(), await page.locator('#bench-note').textContent()); await shot('made');
  const put = await g(() => { window.__game.life.closePanel(); const s = window.__game.store, b = document.getElementById('tool-crystal_lamp'), r = s.dispatch({ type: 'placeObject', space: 'yard', id: s.nextId(), part: 'crystal_lamp', x: 12, y: 15, rot: 0 }); return { ok: r.ok, shown: !b.hidden, other: document.getElementById('tool-shell_chime').hidden, count: b.querySelector('.tool-count').textContent }; });
  say('만든 것만 꾸미기 목록에 보이고 집에 놓인다', put.ok && put.shown && put.other && /다 놓음/.test(put.count), put);
  // 앞 탭의 집 저장(0.4초 뒤)을 먼저 끝낸다. 둘째 탭이 열린 뒤에 저장되면 둘째 탭은 집을 지키려고 잠겨 만들 수 없다(save-guard, 2026-12-24 PR #148 의 CI)
  await g(() => window.__game.saveNow());
  const twin = await page.context().newPage(); await twin.goto(page.url()); await twin.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const both = await Promise.all([page, twin].map((p) => p.evaluate(() => window.__game.dock.goods.make('shell_chime').then((r) => r.ok || r.reason)))), third = await g(() => window.__game.dock.goods.make('shell_chime').then((r) => r.ok));
  say('두 탭에서 함께 만들어도 가진 것만큼만 만든다', both.every((r) => r === true) && !third && (await saved()).made.shell_chime === 2, { both, third }); await twin.close();
  await page.reload(); await ready('__game'); // 다른 탭이 집을 저장했으면 이 탭은 멈추므로(옛 탭이 덮어쓰지 않게) 새로 연다
  const failed = await g(async (k) => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (key, v) { if (key === k) throw new Error('가득'); return real.call(this, key, v); }; const r = await window.__game.dock.goods.make('moss_jar'); Storage.prototype.setItem = real; return { ok: r.ok, why: r.reason, made: window.__game.dock.store.state.made.moss_jar || 0 }; }, ISLE_KEY);
  say('저장하지 못하면 만들기 전으로 돌아가고 까닭을 알린다', !failed.ok && failed.made === 0 && /저장/.test(failed.why), failed);
  say('쪽 오류가 없다', !errors.length, errors.slice(0, 3));
}
