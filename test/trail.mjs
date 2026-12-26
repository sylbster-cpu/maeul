import { paceTrail, settledRender } from './helpers/settled-render.mjs';
// 숲 공터에서 서쪽으로 길게 이어지는 숲길과 그 끝의 공동 쉼터 집 (2026-12-01 사용자 결정, 코드 Claude).
// 쉼터 화면은 가짜 쪽으로 대신 응답한다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/trail.mjs
// 1. 숲 공터에서 길을 눌러 걸어 들어가면, 걷는 범위 밖의 숲길에서 캐릭터 뒤를 따라가는 카메라로 바뀐다. 그 카메라로도 길을 눌러 걷는다
// 2. 숲길 띠 밖은 걷지 못한다. 쉼터 집은 지나가지 못한다
// 3. 쉼터 집에 처음 다가가면 한 번 알리고, 집을 누르면(땅과 만나지 않는 지붕을 눌러도) 문 앞까지 걸어가 shelter.html?from=forest 로 간다.
//    내 집은 문에서 몇 걸음 나온 자리로 저장되어, 돌아오면 그 자리에서 마을 쪽을 보는 카메라로 시작한다
// 4. 카메라 돌리기 버튼은 숲길에서 앞뒤를 바꾼다. 마을 쪽으로 걸어 나오면 내려다보는 카메라로 돌아온다.
//    눌러서 반대로 걸으면 돌아서지만, 순간 이동이나 방향 키로 걷는 것으로는 돌아서지 않는다
// 5. 걷는 중 다른 곳을 누르거나 꾸미기로 바꾸면 들어가지 않는다. 두 손가락 확대는 가던 길을 그만두지 않는다.
//    카메라가 바뀌며 화면이 어두운 동안 누른 것은 받지 않는다
// 6. 집을 저장하지 못하면 들어가지 않고 알리며 제자리에 있다. 친구 집을 구경하는 중(#home=)이면 들어가지 않고 알린다
// 7. 숲길에서는 천천히 걷고 숲길 음악이 흐른다(소리 버튼으로 끄면 함께 꺼진다). 숲길을 나오면 원래 걸음과 조용함으로 돌아온다.
//    숲길에도 주울 거리가 놓여, 눌러서 주울 수 있다
import { TRAIL, SHELTER_HOUSE } from '../src/parts.js';
import { trailPoint, trailNearest, TRAIL_LENGTH, TRAIL_CHASE_S } from '../src/forest.js';

export default async function trailTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const origin = new URL(page.url()).origin;
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  // 카메라가 멈춘 뒤의 화면 자리 (y 는 높이)
  const settledPoint = async (x, z, y = 0) => {
    let p = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
    for (let i = 0; i < 60; i++) {
      await frames(4);
      const q = await g(([a, b, c]) => window.__game.view.screenPoint(a, b, c), [x, z, y]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    return p;
  };
  const toastText = () => g(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  // 알림은 몇 초 뒤 사라지므로, 뜬 알림을 모두 적어 두고 본다(한 순간에 읽으면 기계 빠르기에 따라 놓친다. CI 에서 놓쳤다)
  const open = async (path = '/') => {
    await page.goto('about:blank');
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    await paceTrail(page);
    await g(() => {
      window.__toasts = [];
      const t = document.getElementById('toast');
      const note = () => { if (!t.hidden && t.textContent) window.__toasts.push(t.textContent); };
      new MutationObserver(note).observe(t, { childList: true, characterData: true, subtree: true, attributes: true });
      note();
    });
    await page.waitForTimeout(300);
  };
  const toastsSeen = () => g(() => window.__toasts.join(' / '));
  const shot = name => settledRender(page, name, () =>
    page.screenshot({ path: `${out}-${name}.png`, timeout: 15000 }));
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  const untilStopped = () => page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 90000 });
  const state = () => g(() => ({ on: window.__game.trail.on, dir: window.__game.trail.dir, chasing: window.__game.view.chasing, pos: { ...window.__game.character.pos } }));
  const onVillage = () => new URL(page.url()).pathname === '/';
  const atShelter = () => /\/shelter\.html\?from=forest$/.test(page.url());
  // 쉼터 집 문까지 걸어가 쉼터로 넘어가기를 기다린다. 실제 시간이 아니라 게임 상태로 기다린다.
  // CI 는 화면을 느리게 그려 게임 시계가 실제보다 느리게 간다. 60초만 기다리다 그 뒤에 도착해, 다음 검사가 페이지를 여는 중에
  // 쉼터로 넘어간 적이 있다(PR #58 8d4ad2a CI, GPT 검토). 걷는 중이거나 문으로 가는 중이면 계속 기다리고(최대 5분),
  // 둘 다 끝났으면 넘어가는 데 10초를 더 준다. 10초마다 문까지 거리를 찍는다. 넘어간 것은 주소 이동 기록으로 본다
  // (쉼터 화면이 뜨면 주소의 from=forest 를 지우므로 지금 주소만 보면 놓칠 수 있다)
  const navigated = [];
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) navigated.push(f.url()); });
  const doorState = () => g(([dx, dz]) => {
    const c = window.__game.character;
    return { walking: c.walking, pending: window.__game.travel.pending, dist: +Math.hypot(c.pos.x - dx, c.pos.z - dz).toFixed(2) };
  }, [SHELTER_HOUSE.door.x, SHELTER_HOUSE.door.z]);
  const untilShelter = async (label) => {
    const mark = navigated.length, t0 = Date.now();
    const went = () => navigated.slice(mark).some((u) => /\/shelter\.html\?from=forest$/.test(u));
    let said = 0;
    while (Date.now() - t0 < 300000) {
      if (went()) { await page.waitForLoadState().catch(() => {}); return true; }
      const st = await doorState().catch(() => null); // 넘어가는 중이면 읽지 못한다
      if (st && !st.walking && !st.pending) {
        await page.waitForURL(/\/shelter\.html/, { timeout: 10000 }).catch(() => {});
        console.log(`진행  ${label} 멈춤 ${JSON.stringify({ ...st, url: page.url() })}`);
        if (went()) await page.waitForLoadState().catch(() => {});
        return went();
      }
      if (st && Date.now() - said > 10000) { said = Date.now(); console.log(`진행  ${label} ${JSON.stringify(st)}`); }
      await page.waitForTimeout(500);
    }
    return went();
  };
  // 숲길의 s 자리를 눌러 걸어가 멈출 때까지 기다린다. 들어선 자리의 s 를 돌려준다
  // 사람처럼 화면에 보이는 길을 누른다. 원하는 자리가 화면 밖이면(굽은 길) 1칸씩 가까운 자리로 줄인다.
  // 위쪽 버튼 줄과 아래 막대에 걸리지 않는 곳만 본다
  const visibleTarget = async (s, st) => {
    const here = trailNearest(st.pos.x, st.pos.z).s, step = Math.sign(s - here) || 1;
    const size = await g(() => ({ w: innerWidth, h: innerHeight }));
    let at = null;
    for (let want = s; Math.abs(want - here) >= 1.5; want -= step) {
      const q = trailPoint(want);
      at = await settledPoint(q.x, q.z);
      if (at.x > 12 && at.x < size.w - 12 && at.y > 70 && at.y < size.h - 150) return at;
    }
    if (!at) { const q = trailPoint(s); at = await settledPoint(q.x, q.z); } // 1.5칸도 안 남았으면 그 자리를 그대로 누른다
    return at;
  };
  // 걸음마다 누른 자리와 그 자리에서 땅·드나드는 곳 판정, 시점, 들어선 자리를 바로 찍는다(CI 에서 걸음이 멈추면 원인을 가리려고)
  const walkTo = async (s, label = '') => {
    await page.waitForFunction(() => !document.getElementById('scene').classList.contains('fading'));
    const before = await state();
    const at = await visibleTarget(s, before);
    const probe = await g(([x, y]) => ({ ground: window.__game.view.groundPoint(x, y), pick: window.__game.view.pickFront(x, y), w: innerWidth, h: innerHeight }), [at.x, at.y]);
    await tap(at.x, at.y);
    await frames(3);
    await untilStopped();
    const pos = (await state()).pos;
    const to = trailNearest(pos.x, pos.z);
    console.log(`진행  ${label} ${JSON.stringify({ want: +s.toFixed(1), from: +trailNearest(before.pos.x, before.pos.z).s.toFixed(1), to: +to.s.toFixed(1), d: +to.d.toFixed(2), dir: before.dir,
      tap: { x: Math.round(at.x), y: Math.round(at.y) }, screen: [probe.w, probe.h], ground: probe.ground && { x: +probe.ground.x.toFixed(1), z: +probe.ground.z.toFixed(1) }, pick: probe.pick?.special || (probe.pick ? 'object' : null) })}`);
    return to;
  };
  const house = { x: SHELTER_HOUSE.x, z: SHELTER_HOUSE.z };
  const settled = async () => {
    await frames(5); // 자리를 옮긴 뒤 숲길 카메라가 판단할 틈
    await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  };
  // 앞 걸음에 따라 카메라가 마을 쪽을 보고 있을 수 있다. 사람처럼 카메라 돌리기 버튼으로 쉼터 집 쪽을 보게 한 뒤 집을 누른다
  const tapHouse = async () => {
    await settled();
    if ((await state()).dir !== 1) { await page.tap('#cam-left'); await page.waitForFunction(() => window.__game.trail.dir === 1); await settled(); }
    const p = await settledPoint(house.x + SHELTER_HOUSE.w / 2, house.z, 1.5);
    await tap(p.x, p.y);
  };

  await page.context().route(/\/shelter\.html/, (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>쉼터</title><script>window.__ready=true</script>',
  }));

  // 1. 숲 공터에서 걸어 들어간다
  await open();
  // 숲길 주울 거리는 시간대마다 자리가 바뀐다. CI 에서 실패한 그 날짜·시간대(2026-12-02 한국 14시대, 4번째 시간대)로 붙잡아
  // 늘 같은 자리에서 시험한다(PR #58 GPT 검토: 날짜·시간 고정 재현)
  await page.clock.setFixedTime(new Date('2026-12-02T05:45:00Z'));
  await g(() => localStorage.removeItem('maeul:shelter-house-seen'));
  await open();
  await place(-8.4, -3);
  await frames(10);
  say('숲 공터에서는 내려다보는 카메라다', !(await state()).chasing);
  let n = await walkTo(TRAIL_CHASE_S + 3);
  await page.waitForFunction(() => window.__game.view.chasing, null, { timeout: 10000 }).catch(() => {});
  const entered = await state();
  say('걷는 범위 밖의 숲길에 들어서면 캐릭터 뒤를 따라가는 카메라로 바뀐다', entered.chasing && entered.on && entered.dir === 1, JSON.stringify({ s: n.s.toFixed(1), ...entered }));
  await shot(`1-enter`);
  const onTrailNow = await g(() => ({ pace: window.__game.character.pace, music: window.__game.trailMusic.state }));
  say('숲길에서는 천천히 걷고 숲길 음악이 시작된다', onTrailNow.pace < 1 && onTrailNow.music.playing && onTrailNow.music.scheduled > 0, JSON.stringify(onTrailNow));
  // 숲길의 주울 거리 하나를 눌러 줍는다(뒤따르는 카메라에서)
  const trailFind = await g((s0) => window.__game.gathering.left.filter((f) => /:t\d+$/.test(f.id)).map((f) => ({ ...f })), n.s);
  const nextFind = trailFind.map((f) => ({ f, s: trailNearest(f.x, f.z).s })).filter((o) => o.s > n.s + 2).sort((a, b) => a.s - b.s)[0];
  if (nextFind) {
    // 굽은 길에서 멀리는 보이지 않으므로, 사람처럼 7칸씩 눌러 주울 거리 몇 걸음 앞까지 간다
    for (let k = 0; k < 6 && n.s < nextFind.s - 6; k++) n = await walkTo(Math.min(nextFind.s - 5, n.s + 7), `주울 거리 쪽 ${k + 1}`);
    const fp = await settledPoint(nextFind.f.x, nextFind.f.z, 0.1);
    await tap(fp.x, fp.y);
    await frames(3);
    await untilStopped();
    await page.waitForFunction((id) => window.__game.gathering.store.state.picked.includes(id), nextFind.f.id, { timeout: 15000 }).catch(() => {});
    const picked = await g((id) => window.__game.gathering.store.state.picked.includes(id), nextFind.f.id);
    const at = (await state()).pos;
    say('숲길에 놓인 주울 거리를 뒤따르는 카메라에서 눌러 줍는다', picked,
      JSON.stringify({ id: nextFind.f.id, kind: nextFind.f.kind, tap: fp, dist: +Math.hypot(at.x - nextFind.f.x, at.z - nextFind.f.z).toFixed(2), slot: await g(() => window.__game.gathering.slot) }));
    const pos = (await state()).pos;
    n = trailNearest(pos.x, pos.z);
  } else say('숲길에 놓인 주울 거리를 뒤따르는 카메라에서 눌러 줍는다', false, '앞쪽에 숲길 주울 거리가 없음 ' + JSON.stringify(trailFind.map((f) => f.id)));
  // 숲길은 약 130칸이라 다 걸으면 시험이 길다. 앞 45칸과 끝 25칸을 눌러 걷고, 그 사이는 옮겨 놓는다
  let deepest = n.s, steps = 0, worstD = 0, jumped = false;
  while (deepest < TRAIL_LENGTH - 6 && steps < 20) {
    if (!jumped && deepest > TRAIL_CHASE_S + 45) {
      jumped = true;
      const p = trailPoint(TRAIL_LENGTH - 25);
      await place(p.x, p.z);
      await settled();
      if ((await state()).dir !== 1) { await page.tap('#cam-left'); await page.waitForFunction(() => window.__game.trail.dir === 1); await settled(); }
      n = trailNearest(p.x, p.z);
      deepest = n.s;
    }
    n = await walkTo(Math.min(TRAIL_LENGTH - 4, n.s + 7), `들어가기 ${steps + 1}`);
    worstD = Math.max(worstD, n.d);
    steps++;
    if (n.s <= deepest + 0.5) break; // 더 나아가지 못했다
    deepest = n.s;
  }
  say('뒤따르는 카메라에서도 길을 눌러 쉼터 집 앞까지 걸어간다', deepest >= TRAIL_LENGTH - 6.5, JSON.stringify({ deepest: deepest.toFixed(1), steps }));
  say('걷는 동안 숲길 띠를 벗어나지 않는다', worstD <= TRAIL.walk, worstD.toFixed(2));
  await shot(`2-house`);
  const hint = await toastsSeen();
  say('쉼터 집에 처음 다가가면 한 번 알린다', hint.includes('숲길 끝의 집이 공동 쉼터'), hint.slice(0, 40));

  // 2. 띠 밖과 집 벽
  const outside = await g(([x, z]) => new Promise((done) => {
    const ch = window.__game.character;
    ch.goTo(x, z);
    const wait = () => (ch.walking ? requestAnimationFrame(wait) : done({ ...ch.pos }));
    requestAnimationFrame(wait);
  }), [trailPoint(deepest).x - trailPoint(deepest).tz * 6, trailPoint(deepest).z + trailPoint(deepest).tx * 6]);
  const offD = trailNearest(outside.x, outside.z).d;
  say('숲길 옆의 나무 사이를 누르면 띠 가장자리까지만 간다', offD <= TRAIL.walk, offD.toFixed(2));
  const blocked = await g(([x, z]) => new Promise((done) => {
    const ch = window.__game.character;
    ch.goTo(x, z);
    const wait = () => (ch.walking ? requestAnimationFrame(wait) : done({ ...ch.pos }));
    requestAnimationFrame(wait);
  }), [house.x, house.z]);
  const inside = Math.abs(blocked.x - house.x) < SHELTER_HOUSE.w / 2 && Math.abs(blocked.z - house.z) < SHELTER_HOUSE.d / 2;
  say('쉼터 집 안쪽 땅을 눌러도 벽을 지나가지 못한다', !inside && onVillage(), JSON.stringify(blocked));

  // 3. 집을 누르면 문 앞으로 걸어가 들어간다 (앞 시험에서 문 곁에 섰으므로 몇 걸음 떨어진 곳에서 시작한다)
  const before = trailPoint(TRAIL_LENGTH - 5);
  await place(before.x, before.z);
  await settled();
  if ((await state()).dir !== 1) { await page.tap('#cam-left'); await page.waitForFunction(() => window.__game.trail.dir === 1); await settled(); }
  // 박공 지붕 아래쪽(벽 위 0.8칸)을 누른다. 카메라보다 높은 곳이라 누른 선이 땅과 만나지 않는다
  const roof = await settledPoint(house.x + SHELTER_HOUSE.w / 2, house.z + 0.6, 3.3);
  const roofHit = await g(([x, y]) => ({ pick: window.__game.view.pickFront(x, y), ground: window.__game.view.groundPoint(x, y) }), [roof.x, roof.y]);
  await tap(roof.x, roof.y);
  const walking = await g(() => window.__game.character.walking);
  const roofIn = await untilShelter('지붕을 눌러 쉼터로');
  say('쉼터 집을 누르면 문 앞까지 걸어가 쉼터로 간다(땅과 만나지 않는 지붕을 눌러도)', walking && roofIn && roofHit.pick?.special === 'shelter' && !roofHit.ground,
    JSON.stringify({ url: page.url(), roofHit, roof }));
  const saved = await g(() => JSON.parse(localStorage.getItem('house-lab-web:save') || 'null'));
  const outOk = saved?.pos && Math.hypot(saved.pos.x - SHELTER_HOUSE.out.x, saved.pos.z - SHELTER_HOUSE.out.z) < 0.01;
  say('떠나기 전에 문에서 몇 걸음 나온 자리로 내 집을 저장한다', saved?.place === 'yard' && !!outOk, JSON.stringify(saved?.pos));
  await open();
  await frames(10);
  const back = await state();
  say('쉼터에서 돌아오면 그 자리에서 마을 쪽을 보는 뒤따르는 카메라로 시작한다',
    back.chasing && back.dir === -1 && Math.hypot(back.pos.x - SHELTER_HOUSE.out.x, back.pos.z - SHELTER_HOUSE.out.z) < 0.01, JSON.stringify(back));
  await shot(`3-return`);

  // 4. 앞뒤 바꾸기와 걸어 나오기
  await page.tap('#cam-left');
  await page.waitForFunction(() => window.__game.trail.dir === 1 && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  say('숲길에서 카메라 돌리기 버튼은 앞뒤를 바꾼다', (await state()).dir === 1);
  await page.tap('#cam-right');
  await page.waitForFunction(() => window.__game.trail.dir === -1 && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  n = trailNearest(back.pos.x, back.pos.z);
  steps = 0;
  // 소리 버튼으로 끄면 숲길 음악도 꺼진다
  // 쉼터에서 돌아온 쪽은 첫 조작 전이라 소리가 나지 않는다(브라우저 규칙). 한 걸음 눌러 걸은 뒤 음악이 시작되면 본다
  n = await walkTo(Math.max(0, trailNearest(back.pos.x, back.pos.z).s - 2));
  await page.waitForFunction(() => window.__game.trailMusic.state.playing, null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const sessions0 = await g(() => window.__game.trailMusic.state.sessions);
  await page.tap('#menu-toggle');
  await page.tap('#sound'); // 메뉴는 열린 채로 있다
  // 음악이 잦아들기를 상태로 기다린다. 실제 시간 1.5초로 기다리면 느린 실행에서 흔들렸다(2026-12-04 PR #65, 2026-12-06 PR #69)
  await page.waitForFunction(() => window.__game.audio.muted && window.__game.trailMusic.state.level < 0.05, null, { timeout: 20000 }).catch(() => {});
  // 곡이 막 시작된 때에는 크기가 이미 0에 가까워 위의 기다림이 바로 끝난다. 소리를 끊는 일(0.15초마다)이 한 번 돌 때까지 더 기다린다(2026-12-24 PR #147)
  await g(() => new Promise((done) => setTimeout(() => setTimeout(done, 200), 200)));
  const mutedMusic = await g(() => ({ muted: window.__game.audio.muted, level: window.__game.trailMusic.state.level }));
  // 누를 때마다 무엇이 바뀌었는지 적는다(2026-12-24 PR #147: CI 에서만 새 session 이 생기지 않아 까닭을 가리려 둔다)
  // 누른 그 자리에서 바로 끊고 켜는지 본다. 시계(0.15초마다)를 기다리면 바쁜 기계에서 1초 가까이 밀린다(2026-12-24 PR #148)
  const atOnce = await g(() => { const M = window.__game.trailMusic, b = document.getElementById('sound'), n = M.state.sessions, out = []; for (let i = 0; i < 2; i++) { b.click(); out.push(M.state.sessions - n); } b.click(); out.push(M.state.sessions - n); b.click(); return { out, muted: window.__game.audio.muted }; });
  say('소리 단추를 누르는 순간 음악이 끊기고 새로 시작한다', atOnce.out.join() === '1,1,2' && atOnce.muted, JSON.stringify(atOnce));
  const taps = [], note = async (name) => taps.push(await g((n) => ({ n, at: Math.round(performance.now()), off: window.__game.audio.muted, ses: window.__game.trailMusic.state.sessions, hid: document.hidden, ctx: window.__game.audio.context?.state, t: window.__game.audio.context?.currentTime }), name));
  await note('끔'); await page.tap('#sound'); await note('켬');
  // 빠르게 껐다 켜도 앞에 예약된 소리와 겹치지 않게, 새로 틀 때는 새 크기 조절(session)로 처음부터 튼다
  await page.tap('#sound'); await note('끔'); await page.tap('#sound'); await note('켬');
  await page.waitForTimeout(600); await note('0.6초 뒤');
  const resumed = await g(() => window.__game.trailMusic.state);
  say('빠르게 껐다 켜면 앞 소리를 끊고 새로 처음부터 튼다(겹치지 않게)', resumed.playing && resumed.sessions >= sessions0 + 1 && !(await g(() => window.__game.audio.muted)),
    JSON.stringify({ sessions0, ...resumed, taps }));
  await page.tap('#menu-toggle');
  say('소리를 끄면 숲길 음악도 꺼진다', sessions0 >= 1 && mutedMusic.muted && mutedMusic.level < 0.05, JSON.stringify({ sessions0, ...mutedMusic }));
  // 숲길 전체를 걸어 들어가는 것은 1에서 보았다. 시험 시간을 줄이려 숲길 어귀 가까이로 옮겨 놓고 걸어 나온다
  const nearMouth = trailPoint(TRAIL_CHASE_S + 6);
  await place(nearMouth.x, nearMouth.z);
  await settled();
  if ((await state()).dir !== -1) { await page.tap('#cam-left'); await page.waitForFunction(() => window.__game.trail.dir === -1); await settled(); }
  n = trailNearest(nearMouth.x, nearMouth.z);
  while ((await state()).chasing && steps < 8) { n = await walkTo(Math.max(0, n.s - 7)); steps++; }
  await frames(20);
  const left = await state();
  const leftMusic = await g(() => ({ pace: window.__game.character.pace, music: window.__game.trailMusic.state }));
  say('마을 쪽으로 걸어 나오면 내려다보는 카메라로 돌아온다', !left.chasing && !left.on && left.pos.x > -14.5, JSON.stringify({ steps, ...left }));
  say('숲길을 나오면 원래 걸음이 되고 숲길 음악이 멈춘다', leftMusic.pace === 1 && !leftMusic.music.playing, JSON.stringify(leftMusic));
  await shot(`4-out`);

  // 걷는 쪽과 반대로 걸으면 카메라가 돌아선다
  await place(trailPoint(TRAIL_CHASE_S + 8).x, trailPoint(TRAIL_CHASE_S + 8).z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  const dir0 = (await state()).dir;
  await g(([x, z]) => window.__game.character.goTo(x, z), [trailPoint(TRAIL_CHASE_S + 8 - dir0 * 4).x, trailPoint(TRAIL_CHASE_S + 8 - dir0 * 4).z]);
  await untilStopped();
  await page.waitForFunction(() => !document.getElementById('scene').classList.contains('fading'));
  say('걷던 쪽과 반대로 걸어가면 카메라가 돌아서 뒤를 따른다', (await state()).dir === -dir0, JSON.stringify({ dir0, now: (await state()).dir }));
  // 순간 이동(드나들기·저장된 자리)은 걸은 것으로 치지 않는다. CI 에서 이것 때문에 카메라가 돌아서 집 누르기가 빗나갔다
  const dir1 = (await state()).dir;
  const jump = trailPoint(TRAIL_CHASE_S + 8 + dir1 * 6);
  await g(([x, z]) => window.__game.character.teleport(x, z), [jump.x, jump.z]);
  const back2 = trailPoint(TRAIL_CHASE_S + 8 - dir1 * 3);
  await frames(10);
  await g(([x, z]) => window.__game.character.teleport(x, z), [back2.x, back2.z]);
  await frames(20);
  say('뒤로 순간 이동해도 카메라가 돌아서지 않는다', (await state()).dir === dir1 && !(await g(() => document.getElementById('scene').classList.contains('fading'))));
  // 방향 키로 뒤로 걸어도 돌아서지 않는다(방향 키는 화면 기준이라 돌아서면 다시 반대가 되어 왔다 갔다 한다)
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowDown');
  await frames(10);
  say('방향 키로 뒤로 걸어도 카메라가 돌아서지 않는다', (await state()).dir === dir1);

  // 카메라가 바뀌며 화면이 어두운 동안 누른 것은 받지 않는다.
  // 어두운 때는 0.17초뿐이라 이 컨테이너에서는 누르기가 닿기 전에 끝난다. 시험 동안만 밝아지기를 붙잡아 두고 누른다
  const mid = trailPoint(TRAIL_LENGTH / 2);
  await place(mid.x, mid.z);
  await settled();
  const ahead = trailPoint(TRAIL_LENGTH / 2 + 4 * (await state()).dir);
  const aheadAt = await settledPoint(ahead.x, ahead.z);
  await g(() => {
    const scene = document.getElementById('scene'), remove = DOMTokenList.prototype.remove;
    DOMTokenList.prototype.remove = function (...names) {
      if (this === scene.classList && names.includes('fading')) { window.__releaseDark = () => { DOMTokenList.prototype.remove = remove; remove.apply(this, names); }; return; }
      return remove.apply(this, names);
    };
    document.getElementById('cam-left').click();
  });
  await page.waitForFunction(() => !!window.__releaseDark);
  const dark = await g(() => document.getElementById('scene').classList.contains('fading'));
  await tap(aheadAt.x, aheadAt.y);
  await frames(3);
  const movedInFade = await g(() => window.__game.character.walking);
  await g(() => window.__releaseDark());
  await settled();
  const after = trailPoint(TRAIL_LENGTH / 2 + 4 * (await state()).dir);
  const afterAt = await settledPoint(after.x, after.z);
  await tap(afterAt.x, afterAt.y);
  await frames(3);
  const movedAfter = await g(() => window.__game.character.walking);
  await untilStopped();
  say('카메라가 바뀌며 화면이 어두운 동안 누른 것은 받지 않고, 밝아진 뒤에는 받는다', dark && !movedInFade && movedAfter, JSON.stringify({ dark, movedInFade, movedAfter }));

  // 5. 그만두기
  const near = trailPoint(TRAIL_LENGTH - 9);
  await place(near.x, near.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await tapHouse();
  await frames(6);
  const elsewhere = await g(() => { const p = window.__game.character.pos; return window.__game.view.screenPoint(p.x, p.z); });
  await tap(elsewhere.x, elsewhere.y + 40);
  await untilStopped();
  await frames(20);
  say('걷는 중 다른 곳을 누르면 쉼터로 가지 않는다', onVillage());
  await place(near.x, near.z);
  await frames(30);
  await tapHouse();
  await frames(6);
  await page.tap('#mode-build');
  await untilStopped();
  await frames(20);
  say('걷는 중 꾸미기로 바꾸면 쉼터로 가지 않는다', onVillage());
  await settledRender(page, '걷기 전환', () => page.tap('#mode-walk'));
  await page.waitForFunction(() => window.__game.input.state.mode === 'walk');
  await place(near.x, near.z);
  await frames(30);
  await tapHouse();
  await frames(6);
  // 쉼터 집으로 걸어가기 시작한 것을 먼저 확인하고 확대한다. 확대 앞뒤의 걷기, 가는 곳, 문까지 거리, 카메라 거리와
  // 손가락 이벤트를 남겨, 실패하면 확대가 걷기를 그만두게 했는지 걷기가 느렸는지 가린다(GPT 검토 PR #58 8d4ad2a)
  const zoomNow = () => g(() => window.__game.view.chaseDistance);
  const pinchBefore = { ...(await doorState()), zoom: await zoomNow() };
  await g(() => {
    window.__pointers = [];
    const scene = document.getElementById('scene');
    for (const type of ['pointerdown', 'pointerup', 'pointercancel']) scene.addEventListener(type, () => window.__pointers.push(type));
  });
  const c = await g(() => ({ x: innerWidth / 2, y: innerHeight / 2 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x - 40, y: c.y, id: 1 }, { x: c.x + 40, y: c.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c.x - 80, y: c.y, id: 1 }, { x: c.x + 80, y: c.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(3);
  const pinchAfter = { ...(await doorState()), zoom: await zoomNow(), events: await g(() => window.__pointers.join(',')) };
  console.log(`진행  두 손가락 확대 ${JSON.stringify({ before: pinchBefore, after: pinchAfter })}`);
  const pinchIn = await untilShelter('두 손가락 확대 뒤 쉼터로');
  say('두 손가락 확대는 가던 길을 그만두지 않는다',
    pinchBefore.walking && pinchBefore.pending === 'shelter' && pinchAfter.pending === 'shelter' && pinchAfter.zoom < pinchBefore.zoom && pinchIn,
    JSON.stringify({ before: pinchBefore, after: pinchAfter, entered: pinchIn }));

  // 6. 저장 실패와 구경
  await open();
  const door = SHELTER_HOUSE.door;
  await place(door.x, door.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await g(() => {
    const original = Storage.prototype.setItem;
    window.__restoreSetItem = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'house-lab-web:save') throw new Error('가득 참');
      return original.call(this, key, value);
    };
  });
  await g(() => { window.__toasts = []; });
  await tapHouse();
  await frames(20);
  const failed = await toastsSeen();
  const stay = (await state()).pos;
  say('집을 저장하지 못하면 쉼터로 가지 않고 알리며 제자리에 있다',
    onVillage() && failed.includes('저장하지 못했습니다') && Math.hypot(stay.x - door.x, stay.z - door.z) < 0.6, JSON.stringify({ toast: failed.slice(0, 30), stay }));
  await g(() => window.__restoreSetItem());

  const link = await g(async () => (await import('/src/share.js')).makeShareLink(window.__game.store.state, location.origin + '/'));
  await open('/' + new URL(link).hash);
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 20000 });
  const near2 = trailPoint(TRAIL_LENGTH - 4);
  await place(near2.x, near2.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await g(() => { window.__toasts = []; });
  await tapHouse();
  await frames(10);
  const guestText = await toastsSeen();
  await untilStopped();
  await frames(20);
  say('친구 집을 구경하는 중에는 쉼터로 가지 않고 알린다', onVillage() && guestText.includes('내 집으로 돌아간 뒤'), guestText.slice(0, 30));
}
