// 4단계 채집(2026-11-24 사용자 결정)의 확인. 숲에서 줍고, 기록 창의 채집 칸에서 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/gather.mjs
// 1. 오늘 숲에는 주울 거리 6개와 오늘의 발견(금빛 고리)이 있다
// 2. 주울 거리를 누르면 그 곁으로 걸어가 줍는다. 그것만 줍고, 사라지고, 알림이 뜬다
// 3. 기록은 웹 잠금을 거쳐 집과 다른 열쇠에 저장되고, 집 저장은 바뀌지 않는다
// 4. 기록 창: 처음엔 낚시 칸, 채집 칸으로 바꾸면 주운 것이 보인다. 남은 수·다음 시각·남은 종류 수는 알려 주지 않는다 (2026-11-26 사용자 "너무 다 가르쳐주면 재미 없어요")
// 5. 새로 열어도 주운 것은 기록에 남고 숲에서 사라진 채다
// 6. 주울 거리가 아닌 곳을 누르면 아무것도 줍지 않는다
// 7. 3시간 뒤(다음 시간대)에는 새 것(숲 6개, 숲길 4개)이 놓이고, 오늘의 발견은 그대로다 (2026-11-25 사용자 결정 "같은 날 다시 놓이게")
// 8. 저장하지 못하면 곁에 서 있어도 다시 줍지 않고, 주울 거리는 제 모습으로 돌아온다. 떠났다 오면 다시 줍는다 (2026-11-26 GPT 점검)
import { DAILY_FINDS, DAILY_TRAIL_FINDS, GATHER_VERSION } from '../src/gathering.js';
// 한 시간대에 놓이는 보통 주울 거리: 숲 6개와 쉼터로 가는 숲길 4개(2026-12-01)
const ALL = DAILY_FINDS + DAILY_TRAIL_FINDS;
export default async function gatherTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const groundTap = async (x, z) => {
    let p = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
    for (let i = 0; i < 40; i++) {
      await frames(4);
      const q = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    await tap(p.x, p.y);
  };
  await page.waitForTimeout(300);
  // 시험 도중 시간대가 바뀌지 않게 시각을 붙잡는다. 새로 연 뒤에도 다시 붙잡는다
  const T0 = await g(() => Date.now());
  const pin = (t) => g((t) => window.__game.gathering.setClock(() => new Date(t)), t);
  await pin(T0);

  // 1. 오늘 숲의 주울 거리
  const today = await g(() => ({ left: window.__game.gathering.left.map((f) => ({ ...f })), forest: window.__game.view.forest.state }));
  const ordinary = today.left.filter((f) => !f.special);
  say(`오늘 숲과 숲길에 주울 거리 ${ALL}개와 오늘의 발견이 있다`, ordinary.length === ALL && today.left.some((f) => f.special) && today.forest.items.length === ALL && today.forest.special,
    JSON.stringify({ ordinary: ordinary.length, items: today.forest.items.length, special: today.forest.special }));

  // 2. 주울 거리 하나를 누르면 걸어가 줍는다. 다른 것과 오늘의 발견을 지나치지 않는 출발점을 고른다
  const plan = await g(async (finds) => {
    const { TREES, TREE_RADIUS, OUTDOOR } = await import('./src/parts.js');
    const segClear = (a, b, p, r) => { for (let k = 0; k <= 1; k += 0.05) if (Math.hypot(a.x + (b.x - a.x) * k - p.x, a.z + (b.z - a.z) * k - p.z) < r) return false; return true; };
    for (const f of finds.filter((x) => !x.special)) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, s = { x: f.x + Math.cos(a) * 2.4, z: f.z + Math.sin(a) * 2.4 };
        if (s.x < OUTDOOR.x0 + 0.5 || s.z < OUTDOOR.z0 + 0.5) continue;
        if (TREES.some(([x, z]) => !segClear(s, f, { x, z }, TREE_RADIUS + 0.45))) continue;
        if (finds.some((o) => o.id !== f.id && !segClear(s, f, o, o.special ? 2.0 : 1.3))) continue;
        return { f, s };
      }
    }
    return null;
  }, today.left);
  const houseBefore = await g(() => localStorage.getItem('house-lab-web:save'));
  const lockable = await g(() => {
    if (!navigator.locks?.request) return false;
    const orig = navigator.locks.request.bind(navigator.locks);
    window.__locks = [];
    navigator.locks.request = (name, ...rest) => { window.__locks.push(name); return orig(name, ...rest); };
    return true;
  });
  const { f, s } = plan;
  await g((p) => { window.__game.character.teleport(p.x, p.z); window.__game.view.snapFocus(p.x, p.z); }, s);
  await page.waitForTimeout(400);
  // 주울 때 몸을 숙였다 일어나는지 화면마다 잰다(정돈 셋째 묶음, 2026-12-04). 숙이기 시작한 화면에 이미 주워져 있어야 한다
  await g(() => {
    window.__bowProbe = new Promise((done) => {
      const began = performance.now();
      let max = 0, picksAtStart = null, n = 0;
      const step = () => {
        const bow = window.__game.character.bowAmount;
        if (bow > 0) { n++; max = Math.max(max, bow); if (picksAtStart === null) picksAtStart = window.__game.view.forest.state.picks; }
        else if (n > 0 || performance.now() - began > 30000) { done({ max, picksAtStart, frames: n }); return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  });
  await groundTap(f.x, f.z);
  const picked = await page.waitForFunction((id) => window.__game.gathering.store.state.picked.includes(id), f.id, { timeout: 20000 }).then(() => true).catch(() => false);
  const bow = await g(() => window.__bowProbe);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 20000 }).catch(() => {});
  // 줍는 연출(0.32초)이 끝나기를 게임 상태로 기다린다. 실제 시간 0.6초로 기다리면 느린 실행에서 흔들렸다(2026-12-02 PR #59)
  await page.waitForFunction((id) => !window.__game.view.forest.state.items.includes(id) &&
    (document.getElementById('toast')?.textContent || '').includes('주웠습니다'), f.id, { timeout: 20000 }).catch(() => {});
  const after = await g((id) => ({
    log: window.__game.gathering.store.state, forest: window.__game.view.forest.state, toast: document.getElementById('toast')?.textContent || '',
    pos: { ...window.__game.character.pos },
  }), f.id);
  say('주울 거리를 누르면 걸어가 그것만 줍고, 사라지며, 알림이 뜬다',
    picked && after.log.picked.length === 1 && after.log.log[f.kind]?.count === 1 && after.log.log[f.kind]?.best === f.size &&
    !after.forest.items.includes(f.id) && after.forest.picks === 1 && after.toast.includes(`${f.size}cm를 주웠습니다`),
    JSON.stringify({ id: f.id, kind: f.kind, size: f.size, picked: after.log.picked, toast: after.toast.slice(0, 40) }));
  await page.screenshot({ path: `${out}-1-picked.png` });
  say('주울 때 몸을 숙였다 일어난다. 숙이기 시작한 화면에 이미 주워져 있다(연출이 줍기를 늦추지 않는다)',
    bow.max > 0.9 && bow.picksAtStart === 1 && bow.frames >= 3 && (await g(() => window.__game.character.bowAmount)) === 0, JSON.stringify(bow));
  // 숙이는 동안에도 걸음을 막지 않는다: 숙이게 하고 같은 때에 걷게 해, 숙인 채로 자리가 바뀌는지 본다
  const walk = await g((to) => new Promise((done) => {
    const c = window.__game.character, from = { ...c.pos }, began = performance.now();
    let moved = 0, n = 0;
    c.bow(); c.goTo(to.x, to.z);
    const step = () => {
      const bowNow = c.bowAmount;
      if (bowNow > 0) { n++; moved = Math.max(moved, Math.hypot(c.pos.x - from.x, c.pos.z - from.z)); }
      else if (n > 0 || performance.now() - began > 10000) { done({ moved, frames: n }); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), s);
  say('숙이는 동안에도 걸을 수 있다(입력을 늦추지 않는다)', walk.frames >= 3 && walk.moved > 0.3, JSON.stringify(walk));
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 20000 }).catch(() => {});

  // 3. 저장
  const saved = await g(() => ({ text: localStorage.getItem('maeul:gathering'), house: localStorage.getItem('house-lab-web:save'), locks: window.__locks || [] }));
  const data = JSON.parse(saved.text || '{}');
  say(`채집 기록은 웹 잠금을 거쳐 따로 된 열쇠에 ${GATHER_VERSION}판으로 저장된다`, lockable && saved.locks.includes('maeul:gathering') && data.format === 'gather-log' && data.version === GATHER_VERSION && data.picked?.includes(f.id),
    JSON.stringify({ lockable, locks: saved.locks, format: data.format, version: data.version }));
  say('줍기는 집 저장을 바꾸지 않는다', saved.house === houseBefore, '');

  // 4. 수첩 (6단계에서 기록 창의 이름을 바꾸었다. 가진 것 칸은 채집 칸과 겹쳐 2026-11-27 사용자 결정으로 합쳤다)
  await page.click('#fish-log');
  const first = await g(() => ({ open: !document.getElementById('fish-layer').hidden, fish: !document.getElementById('log-fish').hidden, gather: !document.getElementById('log-gather').hidden, label: document.getElementById('fish-log').textContent,
    tabs: [...document.querySelectorAll('.log-tabs button')].map((b) => b.textContent), owned: !!document.getElementById('log-tab-owned') }));
  await page.click('#log-tab-fish');
  await page.click('#log-tab-gather');
  const gatherTab = await g(() => ({
    fish: !document.getElementById('log-fish').hidden, gather: !document.getElementById('log-gather').hidden,
    rows: [...document.querySelectorAll('#gather-list li strong')].map((e) => e.textContent),
    row: document.querySelector('#gather-list li')?.textContent || '',
    owned: document.querySelector('#gather-list li span')?.textContent || '',
    text: document.getElementById('log-gather').innerText,
    pressed: document.getElementById('log-tab-gather').getAttribute('aria-pressed'),
  }));
  const label = { pinecone: '솔방울', mushroom: '작은 버섯', feather: '새 깃털' }[f.kind];
  say('수첩 버튼은 "수첩"이고, 칸은 채집·낚시·곤충·농사·발자취이며 처음 열면 채집 칸이 먼저 보인다',
    first.open && first.gather && !first.fish && first.label === '수첩' && first.tabs.join() === '채집,낚시,곤충,농사,이웃,발자취' && !first.owned, JSON.stringify(first));
  say('채집 칸 한 줄에 가진 수·놓은 수·더 놓을 수 있는 수·가장 큰 크기·처음 주운 날이 함께 보인다',
    !gatherTab.fish && gatherTab.gather && gatherTab.pressed === 'true' && gatherTab.rows.join() === label && gatherTab.owned === '가진 것 1개' &&
    ['집에 놓은 것 0개', '더 놓을 수 있는 것 1개', `가장 큰 것 ${f.size}cm`, '처음 주운 날'].every((t) => gatherTab.row.includes(t)),
    JSON.stringify(gatherTab));
  say('채집 칸은 숲에 남은 수, 다음에 놓이는 시각, 남은 종류 수를 알려 주지 않는다',
    !/남았습니다|새로 놓이고|종 더|모두 주워|금빛 고리/.test(gatherTab.text), JSON.stringify(gatherTab.text));
  await page.screenshot({ path: `${out}-2-log.png` });
  await page.click('#fish-close');

  // 5. 새로 열어도 남는다 (주운 자리 곁에서 열면 다른 것을 줍지 않게 집 앞으로 옮겨 연다)
  await g(() => { window.__game.character.teleport(12, 12.6); window.__game.view.snapFocus(12, 12.6); });
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await pin(T0);
  await page.waitForTimeout(300);
  const reloaded = await g((id) => ({ items: window.__game.view.forest.state.items, left: window.__game.gathering.left.length, count: Object.values(window.__game.gathering.store.state.log).reduce((n, e) => n + e.count, 0) }), f.id);
  say('새로 열어도 주운 것은 기록에 남고 숲에서 사라진 채다', !reloaded.items.includes(f.id) && reloaded.items.length === ALL - 1 && reloaded.left === ALL && reloaded.count === 1, JSON.stringify(reloaded));

  // 6. 주울 거리가 아닌 곳(길 위의 빈 곳)을 누르면 줍지 않는다
  const empty = await g(async () => {
    const finds = window.__game.gathering.left;
    for (const [x, z] of [[-1.5, -3], [0.5, -3], [-3.5, -3]]) if (finds.every((f) => Math.hypot(f.x - x, f.z - z) > 2)) return { x, z };
    return null;
  });
  await g(() => { window.__game.character.teleport(1.5, -3); window.__game.view.snapFocus(1.5, -3); });
  await page.waitForTimeout(300);
  await groundTap(empty.x, empty.z);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 20000 }).catch(() => {});
  const still = await g(() => window.__game.gathering.left.length);
  say('주울 거리가 아닌 곳을 누르면 줍지 않는다', still === ALL, JSON.stringify({ left: still, at: empty }));

  // 7. 3시간 뒤: 새로 놓이고, 앞 시간대에 주운 것과 상관없이 6개, 오늘의 발견은 그대로
  // 기록 창의 채집 칸을 연 채로 시간대를 넘긴다. 창은 그대로 열려 있고 시간대 이야기는 나오지 않는다
  await page.click('#fish-log');
  await page.click('#log-tab-gather');
  const before = await g(() => ({ slot: window.__game.gathering.slot, items: window.__game.view.forest.state.items, special: window.__game.view.forest.state.special, rows: document.querySelectorAll('#gather-list li').length }));
  await pin(T0 + 3 * 3600 * 1000);
  await page.waitForTimeout(200);
  const later = await g(() => ({ slot: window.__game.gathering.slot, day: window.__game.gathering.day, items: window.__game.view.forest.state.items, left: window.__game.gathering.left.length, special: window.__game.view.forest.state.special, rows: document.querySelectorAll('#gather-list li').length, text: document.getElementById('log-gather').innerText, open: !document.getElementById('fish-layer').hidden }));
  const sameDay = later.day === today.forest.day;
  say(`3시간 뒤에는 새 ${ALL}개가 놓이고 오늘의 발견은 그대로다`,
    later.slot !== before.slot && later.items.length === ALL && later.items.every((id) => !before.items.includes(id)) && (sameDay ? later.special === before.special : later.special),
    JSON.stringify({ before: before.slot, after: later.slot, items: later.items.length, sameDay, special: later.special }));
  say('기록 창을 연 채 시간대가 바뀌어도 창은 그대로이고, 남은 수나 다음 시각은 나오지 않는다',
    later.open && later.rows === before.rows && later.left === ALL + 1 && !/남았습니다|새로 놓이고/.test(later.text), // 숲과 숲길에 새 것 + 아직 줍지 않은 오늘의 발견
    JSON.stringify({ rows: [before.rows, later.rows], left: later.left, text: later.text.slice(0, 60) }));
  await page.click('#fish-close');

  // 8. 채집 기록을 저장하지 못하게 해 두고 주울 거리 위에 선다
  const target = await g(() => window.__game.gathering.left.find((f) => !f.special));
  const before8 = await g(() => ({ picks: window.__game.view.forest.state.picks, looks: window.__game.view.forest.state.looks }));
  await g(() => {
    const orig = Storage.prototype.setItem;
    window.__restoreSet = () => { Storage.prototype.setItem = orig; };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'maeul:gathering') throw new DOMException('가득 참', 'QuotaExceededError');
      return orig.call(this, key, value);
    };
  });
  await g((f) => { window.__game.character.teleport(f.x, f.z); window.__game.view.snapFocus(f.x, f.z); }, target);
  await page.waitForTimeout(2000);
  // 줍는 움직임(게임 시계로 0.32초)은 화면마다 0.05초까지만 나아가므로 느린 기계에서는 2초를 넘긴다. 끝나 제 크기로 돌아올 때까지 기다린다. 돌아오지 않으면 아래가 실패한다
  await page.waitForFunction(([id, look]) => JSON.stringify(window.__game.view.forest.state.looks[id]) === look, [target.id, JSON.stringify(before8.looks[target.id])], { timeout: 15000, polling: 100 }).catch(() => {});
  const failed8 = await g((id) => ({
    picks: window.__game.view.forest.state.picks, visible: window.__game.view.forest.state.items.includes(id),
    look: window.__game.view.forest.state.looks[id], picked: window.__game.gathering.store.state.picked.includes(id),
    toast: document.getElementById('toast')?.textContent || '',
  }), target.id);
  say('저장하지 못하면 곁에 서 있어도 한 번만 줍고, 주울 거리가 남는다',
    failed8.picks - before8.picks === 1 && failed8.visible && !failed8.picked && failed8.toast.includes('저장하지 못해'), JSON.stringify({ tries: failed8.picks - before8.picks, visible: failed8.visible, toast: failed8.toast.slice(0, 30) }));
  say('되살아난 주울 거리는 제자리·제 크기다', JSON.stringify(failed8.look) === JSON.stringify(before8.looks[target.id]),
    JSON.stringify({ before: before8.looks[target.id], after: failed8.look }));
  // 저장이 다시 되면, 한 번 떠났다 돌아올 때 줍는다
  await g(() => window.__restoreSet());
  await g((f) => { window.__game.character.teleport(f.x + 3, f.z); }, target);
  await page.waitForTimeout(500);
  await g((f) => { window.__game.character.teleport(f.x, f.z); }, target);
  const again = await page.waitForFunction((id) => window.__game.gathering.store.state.picked.includes(id), target.id, { timeout: 10000 }).then(() => true).catch(() => false);
  say('저장이 되면 떠났다 돌아올 때 다시 줍는다', again, '');
}
