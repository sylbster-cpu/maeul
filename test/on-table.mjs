// 만든 음식을 손가락으로 탁자 위에 올리기(2026-12-27)와, 길게 내려도 칸과 닫기가 보이는 수첩, 막 깎은 양의 빗기.
//   TOUCH=1 node tools/shot.mjs / shots/on-table 390 844 test/on-table.mjs
// 흉내 낸 손가락이며 실제 휴대폰의 확인이 아니다
import { CARE_KEY, createCareState, serializeCare } from '../src/care.js';
import { FARM_KEY, createFarmState, serializeFarm } from '../src/farming.js';
import { uiClick } from './helpers/menu.mjs';
export default async function onTable(page, { out, logs }) {
  page.setDefaultTimeout(9000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const until = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const now = Date.now(), day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  const care = { ...createCareState(), got: { apple: { count: 9, first: day }, honey: { count: 5, first: day }, wool: { count: 2, first: day } }, made: { apple_pie: 2, honey_pot: 1 } };
  care.sheep[0] = { at: now - 60000, brushed: 0, last: null };
  const crops = Object.fromEntries(['turnip', 'berry', 'sunflower'].map((id) => [id, { count: 1, first: day }]));
  const farm = { ...createFarmState(), crops };
  await g((list) => { window.localStorage.clear(); for (const [k, v] of list) window.localStorage.setItem(k, v); }, [[CARE_KEY, serializeCare(care)], [FARM_KEY, serializeFarm(farm)]]);
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });

  // 1. 방에 들어가 파이를 들고 탁자의 윗면을 누른다
  await page.locator('#place-toggle').tap(); await until(() => window.__game.character.place === 'main'); await frames(40);
  const table = await g(() => { const s = window.__game.store.state.spaces.main.objects; return Object.values(s).find((o) => o.part === 'table'); });
  const items = () => g(() => Object.values(window.__game.store.state.spaces.main.objects).filter((o) => /apple_pie|honey_pot/.test(o.part)).map(({ part, x, y, on }) => ({ part, x, y, on: on || null })));
  // 탁자의 빈 칸
  const free = await g((t) => { const { store } = window.__game, top = store.derived.occ.main.top, out = []; for (const [k, id] of store.derived.occ.main.furniture) if (id === t.id && !top.has(k)) out.push(k.split(',').map(Number)); return out; }, table);
  const height = await g(async () => { const { PARTS } = await import('./src/parts.js'); return PARTS.table.surface * (PARTS.table.scale || 1); });
  const tapAt = async (x, z, y = 0) => { const p = await g(([a, b, h]) => window.__game.view.screenPoint(a, b, h), [x, z, y]); await page.touchscreen.tap(p.x, p.y); await frames(4); };
  const tapEl = (sel) => page.locator(sel).tap();
  await uiClick(page, '#tab-props', tapEl); await uiClick(page, '#tool-apple_pie', tapEl); await frames(30);
  const [a, b] = free; await tapAt(a[0] + 0.5, a[1] + 0.5, height);
  let list = await items();
  say('탁자의 윗면을 누르면 파이가 그 칸의 탁자 위에 놓인다', list.length === 1 && list[0].on === table.id && list[0].x === a[0] && list[0].y === a[1], { 칸: free, 놓은것: list });
  await frames(40); await shot('table');
  await tapAt(a[0] + 0.5, a[1] + 0.5, height); say('한 칸에 둘은 올라가지 않는다', (await items()).length === 1);
  if (b) { await tapAt(b[0] + 0.5, b[1] + 0.5, height); list = await items(); say('옆 칸에 하나 더 올린다', list.length === 2 && list.every((o) => o.on === table.id), list); }
  // 2. 빈 바닥에는 바닥에 놓인다
  const floor = await g(() => { const { store } = window.__game, occ = store.derived.occ.main.furniture, blocked = store.derived.blocked.main; for (let y = 5; y > 1; y--) for (let x = 5; x > 1; x--) if (!occ.has(`${x},${y}`) && !blocked.has(`${x},${y}`)) return [x, y]; return null; });
  await uiClick(page, '#tool-honey_pot', tapEl); await frames(30); await tapAt(floor[0] + 0.5, floor[1] + 0.5); list = await items(); const pot = list.find((o) => o.part === 'honey_pot');
  say('빈 바닥을 누르면 바닥에 놓인다', !!pot && pot.on === null && pot.x === floor[0] && pot.y === floor[1], { 칸: floor, 놓은것: pot });
  await frames(30); await shot('floor');
  // 2-1. 탁자에 올리자마자 되돌리면 바닥에 내려와 있다(공중에 뜬 채 남지 않는다). 가구의 앞면을 눌러도 그 가구 위에 놓인다
  const potId = await g(() => Object.values(window.__game.store.state.spaces.main.objects).find((o) => o.part === 'honey_pot').id), c = free[2];
  if (c) {
    await g(([id, x, y]) => { const G = window.__game; G.history.run([{ type: 'moveObject', space: 'main', id, x, y, rot: 0 }]); G.view.pop({ id }); }, [potId, c[0], c[1]]); await frames(3); await tapEl('#undo'); await page.waitForTimeout(1500); await frames(20);
    const low = await g((id) => { const G = window.__game; let y = null; G.view.scene.traverse((o) => { if (o.userData.ref?.id === id) y = o.position.y; }); return { y, on: G.store.state.spaces.main.objects[id].on || null }; }, potId); say('올리자마자 되돌리면 바닥에 놓여 있다', low.y === 0 && low.on === null, low);
  }
  const front = await g((t) => { // 탁자가 보이는 점 가운데 윗면이 아닌 곳
    const { view } = window.__game, r = document.getElementById('scene').getBoundingClientRect(), bad = []; let n = 0;
    for (let y = r.top + 60; y < r.bottom - 140; y += 5) for (let x = r.left + 4; x < r.right; x += 5) if (view.pick(x, y)?.id === t.id) { n++; const p = view.topPoint(x, y); if (!p || p.x < t.x || p.z < t.y || p.x >= t.x + 2 || p.z >= t.y + 2) bad.push([x, y]); }
    return { n, bad: bad.length };
  }, table); say('탁자의 앞면이나 다리를 눌러도 탁자 위의 칸이다', front.n > 20 && front.bad === 0, front);

  // 3. 다시 열어도 그대로다
  const want = JSON.stringify((await items()).sort((p, q) => p.x * 10 + p.y - q.x * 10 - q.y)); await g(() => window.__game.saveNow()); await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
  const back = JSON.stringify((await items()).sort((p, q) => p.x * 10 + p.y - q.x * 10 - q.y)); say('다시 열어도 탁자 위에 그대로 있다', want === back && /"on":"/.test(back), { want, back });

  // 4. 수첩의 농사 칸: 끝까지 내려도 칸과 닫기가 보이고, 농원의 남은 시간이 적혀 있다
  await g(() => { const G = window.__game; if (G.character.place !== 'yard') { document.getElementById('place-toggle').click(); } }); await until(() => window.__game.character.place === 'yard'); await frames(30);
  await tapEl('#fish-log'); await tapEl('#log-tab-farm'); await frames(4);
  const care1 = await g(() => Object.fromEntries([...document.querySelectorAll('#care-list li[data-kind]')].map((li) => [li.dataset.kind, li.textContent])));
  say('농원에서 거둘 것과 남은 시간이 적힌다', /지금 \d+개 거둘 수/.test(care1.apple || '') && /지금 \d+병 거둘 수/.test(care1.honey || '') && /지금 \d+뭉치 거둘 수/.test(care1.wool || ''), care1);
  const look = () => g(() => { const d = document.querySelector('#fish-layer .share-panel'), r = d.getBoundingClientRect(), seen = (sel) => { const b = document.querySelector(sel).getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1 && !!hit?.closest(sel); }; return { long: d.scrollHeight - d.clientHeight, tabs: seen('#log-tab-farm'), close: seen('#fish-close'), low: innerHeight <= 520 }; });
  const first = await look(); await shot('book-top'); await g(() => { const d = document.querySelector('#fish-layer .share-panel'); d.scrollTop = d.clientHeight / 2; }); await frames(4); const mid = await look(); await shot('book-mid');
  await g(() => { const d = document.querySelector('#fish-layer .share-panel'); d.scrollTop = d.scrollHeight; }); await frames(4); const end = await look(); await shot('book-end');
  say('길게 내려도 닫기와 칸이 보인다', first.long > 100 && [first, mid, end].every((v) => v.close && (v.tabs || (v.low && v !== first))), { first, mid, end });
  const last = await g(() => { const c = document.getElementById('fish-close').getBoundingClientRect(), li = [...document.querySelectorAll('#log-farm > *')].at(-1).getBoundingClientRect(); return li.bottom <= c.top + 1; }); say('마지막 줄이 닫기에 가리지 않는다', last);
  await tapEl('#fish-close');

  // 5. 막 깎은 양을 빗는다: 짧은 털로 보인다
  await g(() => { const G = window.__game, f = G.care.flock[0]; G.character.setPlace('yard', f.x + 1.3, f.z, Math.PI); G.view.snapFocus(f.x, f.z); G.travel.lifeAction('life:sheep:0'); });
  await until(() => !!document.querySelector('.care-actions [data-act=brush]:not(:disabled)')); await shot('sheep'); await page.locator('.care-actions [data-act=brush]').tap();
  say('막 깎은 양의 빗기 창은 짧은 털이라고 적는다', await until(() => /짧은 털/.test(document.getElementById('brush-line')?.textContent || ''))); await frames(6); await shot('brush');
  say('오류가 없다', errors.length === 0, errors);
}
