// 마을 안내를 따라 걷기: 걷는 동안 어디로 가는지와 진행 막대, 멈추기가 보이고, 도착하면 거기서 할 수 있는 일을 단추로 고른다.
// 단추를 누르기 전에는 아무것도 시작하지 않는다(낚시, 수확, 쉼터 입장).
// 실행: node tools/serve.mjs 를 띄워 두고
//   TOUCH=1 node tools/shot.mjs / shots/guide-walk 390 844 test/guide-walk.mjs
// 2026-12-20 GPT 초안(#114)의 시험을 옮기고(2026-12-23), 막대의 크기와 자리, 걸은 거리와 막대, 숲길의 낮은 가로 화면,
// 이미 있는 곳을 눌렀을 때, 길을 바꾸지 않는 누름, 집 안으로 들어갔을 때를 더했다.
export default async function guideWalk(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const bar = page.locator('.guide-walk');
  // 알림은 다른 알림(예: "초원에 왔습니다")에 덮일 수 있어, 뜬 글을 모두 모아 두고 본다
  await g(() => { const ui = window.__game.ui, show = ui.toast; window.__toasts = []; ui.toast = (m, ...rest) => { window.__toasts.push(String(m)); return show.call(ui, m, ...rest); }; });
  const toasts = () => g(() => window.__toasts.splice(0));
  // 숲길의 화면 전환(0.17초) 동안에는 안내를 쓸 수 없다. 끝나기를 기다린다
  const settle = async () => { await frames(2); await page.waitForFunction(() => !window.__game.trail.fading, null, { timeout: 5000 }).catch(() => {}); await frames(2); };
  const home = async () => { await g(() => { window.__game.character.setPlace('yard', 12, 12.6, 0); window.__game.view.snapFocus(12, 12.6); }); await settle(); };
  const standAt = async (id) => { await g(async (dest) => { const { DESTINATIONS } = await import('./src/village-life-rules.js'); const d = DESTINATIONS.find((p) => p.id === dest); window.__game.character.setPlace('yard', d.x, d.z, 0); window.__game.view.snapFocus(d.x, d.z); }, id); await settle(); };
  const begin = async (id) => {
    await page.getByRole('button', { name: '마을 안내', exact: true }).tap();
    await page.locator('.guide-places').waitFor();
    await page.tap(`[data-destination="${id}"]`);
    await frames(3);
  };
  // 그리기를 기다리지 않고 걸음만 돌려 도착시킨다
  const finish = async () => {
    await g(() => {
      const { character: c, life, view } = window.__game;
      for (let n = 0; c.walking && n < 3000; n++) c.update(1 / 60);
      life.update(1 / 60);
      view.snapFocus(c.pos.x, c.pos.z);
    });
    await settle();
    await g(() => window.__game.life.update(1 / 60)); await frames(2);
  };
  const state = () => g(() => {
    const box = document.querySelector('.guide-walk'), c = window.__game.character, hint = document.getElementById('hint'), meter = box.querySelector('.guide-meter');
    const r = box.getBoundingClientRect(), buttons = [...box.querySelectorAll('button')];
    const hit = (q) => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
    // 단추의 한가운데를 누르면 그 단추가 받는가(다른 것에 덮이지 않았다)
    const covered = buttons.filter((b) => { const q = b.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !(top && b.contains(top)); }).map((b) => b.textContent);
    // 글 자리(단추가 아닌 곳)는 누름을 막지 않는다
    const titleBox = box.querySelector('strong')?.getBoundingClientRect(), under = titleBox && titleBox.width ? document.elementFromPoint(titleBox.left + titleBox.width / 2, titleBox.top + titleBox.height / 2) : null;
    // 주인공의 몸 가운데가 화면의 어디에 그려지는가
    const cam = window.__game.view.activeCamera, canvas = document.querySelector('canvas').getBoundingClientRect();
    const p = cam.position.clone().set(c.pos.x, 0.8, c.pos.z).project(cam);
    const body = { x: canvas.left + (p.x + 1) / 2 * canvas.width, y: canvas.top + (1 - p.y) / 2 * canvas.height };
    return {
      shown: !box.hidden && r.width > 0, title: box.querySelector('strong')?.textContent || '', buttons: buttons.map((b) => b.textContent),
      done: meter && meter.isConnected ? Number(meter.getAttribute('data-done')) : null, fill: meter && meter.isConnected ? Math.round(meter.firstChild.getBoundingClientRect().width / Math.max(1, meter.getBoundingClientRect().width) * 100) : null,
      inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, width: Math.round(r.width), height: Math.round(r.height),
      minButton: buttons.length ? Math.min(...buttons.map((b) => Math.min(b.offsetWidth, b.offsetHeight))) : null,
      // 글이 두 줄로 꺾인 단추(한 줄이면 44px 남짓)와 두 줄을 넘는 제목
      tall: buttons.filter((b) => b.offsetHeight > 50).map((b) => b.textContent), titleLines: box.querySelector('strong') ? Math.round(box.querySelector('strong').getBoundingClientRect().height / parseFloat(getComputedStyle(box.querySelector('strong')).lineHeight) || 1) : 0,
      covered, blocksTaps: !!under && box.contains(under),
      // 화면의 다른 단추(위쪽 줄, 아래 쟁반, 다른 단추 줄), 알림, 낚은 카드와 겹치지 않는다
      overlaps: [...document.querySelectorAll('button, #toast:not([hidden]), #catch-card:not([hidden])')].filter((b) => !box.contains(b) && !b.closest('dialog') && b.getClientRects().length).filter((b) => hit(b.getBoundingClientRect())).map((b) => (b.textContent.trim() || b.id).slice(0, 8)),
      others: [...document.querySelectorAll('button')].filter((b) => !box.contains(b) && !b.closest('dialog') && b.getClientRects().length).length,
      coversBody: body.x > r.left && body.x < r.right && body.y > r.top && body.y < r.bottom, body: { x: Math.round(body.x), y: Math.round(body.y) }, box: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) },
      hintShown: !!hint && !hint.hidden && hint.getClientRects().length > 0, live: document.querySelector('.guide-live')?.textContent || '', label: box.getAttribute('aria-label') || '',
      walking: c.walking, place: c.place, trail: window.__game.trail.on, lifeActions: !!document.querySelector('.life-actions:not(.farm-actions):not([hidden])'), farmActions: !!document.querySelector('.farm-actions:not([hidden])'),
      fishing: window.__game.fishing.phase, pending: window.__game.travel.pending,
    };
  });
  const fits = (s) => s.shown && s.inView && s.minButton >= 44 && s.tall.length === 0 && s.titleLines <= 2 && s.overlaps.length === 0 && s.covered.length === 0 && !s.blocksTaps && s.others >= 4;
  const brief = (s) => ({ inView: s.inView, minButton: s.minButton, tall: s.tall, titleLines: s.titleLines, overlaps: s.overlaps, covered: s.covered, blocksTaps: s.blocksTaps, others: s.others, size: [s.width, s.height] });
  const start = page.viewportSize();
  const SIZES = [[390, 844], [360, 640], [320, 568], [844, 390], [640, 360], [568, 320]];

  // 1. 걷는 동안의 막대
  await home();
  await begin('shelter');
  let s = await state();
  await page.screenshot({ path: `${out}-walk.png` });
  say('쉼터를 고르면 걷기 시작하고, 어디로 가는지와 진행 막대, 멈추기 단추가 보인다', s.shown && s.walking && s.title === '숲길과 공동 쉼터 가는 길' && s.buttons.join() === '멈추기' && s.done !== null && s.done <= 5, { title: s.title, buttons: s.buttons, done: s.done, walking: s.walking });
  say('읽기 프로그램에는 어디로 가는지를 알리고, 걷기 도움말은 그동안 숨는다', s.live === '숲길과 공동 쉼터 쪽으로 걸어갑니다' && s.label === '숲길과 공동 쉼터 가는 길' && !s.hintShown, { live: s.live, label: s.label, hintShown: s.hintShown });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height }); await frames(3);
    s = await state();
    await page.screenshot({ path: `${out}-walk-${width}.png` });
    say(`${width}×${height}: 걷는 동안의 막대가 화면 안에 있고 단추가 44px 이상이며 다른 단추와 겹치지 않는다`, fits(s), brief(s));
  }
  await page.setViewportSize(start); await frames(3);
  // 걸은 거리와 막대: 막대는 걸어온 거리 ÷ (걸어온 거리 + 남은 길)이다. 남은 지점의 수로 재면 트인 곳에서 몇 화면 만에 거의 차 버린다
  await home();
  await begin('pond');
  const early = (await state()).done;
  const mid = await g(() => {
    const { character: c, life } = window.__game, left = c.trackWalk(), total = left.distance();
    let n = 0; while (left.distance() > total / 2 && n++ < 3000) c.update(1 / 60);
    life.update(1 / 60);
    // 집 앞(12, 12.6)에서 연못까지는 거의 곧은 길이라 걸어온 거리를 곧은 거리로 잰다. 막대의 값은 여기서 바로 읽는다(그사이 화면이 더 그려지면 값이 더 찬다)
    const walked = Math.hypot(c.pos.x - 12, c.pos.z - 12.6), rest = left.distance();
    return { walked, rest, expected: Math.round(walked / (walked + rest) * 100), done: Number(document.querySelector('.guide-meter').getAttribute('data-done')) };
  });
  s = await state();
  say('연못으로 걷기 시작한 직후에는 막대가 거의 비어 있다(25% 이하)', early !== null && early <= 25, { early });
  say('길의 가운데쯤에서는 막대가 걸어온 몫만큼 차고(오차 8 이내, 30~80%), 그려진 너비가 그 값과 같다', s.shown && mid.rest > 0 && Math.abs(mid.done - mid.expected) <= 8 && mid.done >= 30 && mid.done <= 80 && Math.abs(s.fill - s.done) <= 3, { 길: mid, done: s.done, fill: s.fill });
  await bar.getByText('멈추기').tap(); await frames(3);
  s = await state();
  say('멈추기를 누르면 그 자리에 서고 막대가 사라진다', !s.shown && !s.walking, { shown: s.shown, walking: s.walking });

  // 2. 숲길(뒤따르는 카메라)의 낮은 가로 화면: 막대가 주인공을 가리지 않는다
  await home();
  await begin('shelter');
  await g(() => { const { character: c, life } = window.__game; for (let n = 0; n < 3000 && c.walking && !(c.pos.x < -30); n++) c.update(1 / 60); life.update(1 / 60); });
  await page.waitForFunction(() => window.__game.trail.on && !window.__game.trail.fading, null, { timeout: 8000 }).catch(() => {});
  for (const [width, height] of [[844, 390], [568, 320]]) {
    await page.setViewportSize({ width, height }); await frames(12);
    s = await state();
    await page.screenshot({ path: `${out}-trail-${width}.png` });
    say(`${width}×${height} 숲길: 걷는 동안의 막대가 주인공을 가리지 않고 화면 안에 있다`, s.trail && s.shown && s.walking && !s.coversBody && fits(s), { trail: s.trail, walking: s.walking, coversBody: s.coversBody, body: s.body, box: s.box, ...brief(s) });
  }
  await page.setViewportSize(start); await frames(3);

  // 3. 다른 길을 고르거나 직접 걸으면 이전 안내가 사라진다. 길을 바꾸지 않는 누름에는 남는다
  await home();
  await begin('farm');
  await g(() => { window.__game.travel.cancel(); window.__game.life.update(0.02); }); await frames(2);
  s = await state();
  say('걷는 중에 아무 일도 일어나지 않는 누름(쉬는 곤충, 설 자리 없는 의자)에는 안내와 걸음이 이어진다', s.shown && s.walking && s.title === '초원의 밭 가는 길', { shown: s.shown, walking: s.walking, title: s.title });
  // 초원에서 안내를 따라 걷다가 곤충을 고르면 안내를 끝내고 서서 곤충 단추를 보인다
  await g(() => window.__game.character.stop());
  await standAt('meadow');
  await begin('pond');
  const bug = await g(() => {
    const { life, travel, character: c } = window.__game, before = c.walking;
    const i = life.insects.findIndex((b) => !b.cooldown);
    travel.cancel(); travel.lifeAction('life:bug:' + i); life.update(1 / 60);
    return { i, before, walking: c.walking };
  });
  await frames(3);
  s = await state();
  say('안내를 따라 걷다가 초원의 곤충을 고르면 안내가 끝나고 서며 곤충 단추 줄이 뜬다', bug.i >= 0 && bug.before && !bug.walking && !s.shown && s.lifeActions, { bug, shown: s.shown, lifeActions: s.lifeActions });
  await g(() => window.__game.life.cancel());
  await home();
  await begin('farm');
  // 다른 곳: 광장(집 앞에서 멀다). 걷는지는 그 자리에서 읽는다
  const other = await g(async () => { const { DESTINATIONS } = await import('./src/village-life-rules.js'); const d = DESTINATIONS.find((p) => p.id === 'plaza'), { character: c, life } = window.__game; c.goTo(d.x, d.z); life.update(0.02); return c.walking; }); await frames(2);
  s = await state();
  say('안내 중에 다른 곳을 눌러 걸으면 막대가 사라지고 그 걸음은 이어진다', !s.shown && other, { shown: s.shown, walking: other });
  await g(() => window.__game.character.stop());
  await begin('farm'); await begin('pond');
  s = await state();
  say('안내 중에 다른 곳을 다시 고르면 새 안내로 바뀐다', s.shown && s.title === '연못 가는 길', { title: s.title });
  await g(() => window.__game.character.stop()); await frames(2);

  // 4. 밭: 누르기 전에는 심거나 거두지 않는다. 안내가 닿는 앞줄 가운데 칸(1번)은 자라는 중으로 두어 다른 칸을 권하는지 본다
  await g(async () => {
    const { createFarmState } = await import('./src/farming.js');
    const st = createFarmState(); st.seeds.turnip = 1; st.plots[1] = { crop: 'turnip', at: Date.now() };
    window.__game.farm.store.replace(st);
  });
  await home();
  await begin('farm'); await finish();
  s = await state();
  await page.screenshot({ path: `${out}-farm.png` });
  say('씨앗이 있으면 밭에 닿아 "빈 칸으로 가기"와 닫기가 나오고, 초원의 곤충 단추는 그동안 숨는다', s.buttons.join() === '빈 칸으로 가기,닫기' && !s.lifeActions && fits(s) && s.label === '초원의 밭에서 할 수 있는 일' && s.live.startsWith('초원의 밭에 도착했습니다'), { buttons: s.buttons, lifeActions: s.lifeActions, label: s.label, live: s.live, ...brief(s) });
  // 그사이 다른 칸이 다 자라도 고른 빈 칸이 그대로면 듣는다
  await g(async () => {
    const { growMs } = await import('./src/farming.js');
    const st = structuredClone(window.__game.farm.store.state);
    st.plots[5] = { crop: 'turnip', at: Date.now() - growMs('turnip') - 1000 };
    window.__game.farm.store.replace(st);
  });
  await toasts();
  await bar.getByText('빈 칸으로 가기').tap(); await finish();
  const sow = await g(() => ({ offer: !!document.querySelector('.farm-actions [data-crop="turnip"]'), seeds: window.__game.farm.store.state.seeds.turnip, planted: window.__game.farm.store.state.plots.filter(Boolean).length, bar: !document.querySelector('.guide-walk').hidden }));
  say('"빈 칸으로 가기"를 누르면(그사이 다른 칸이 다 자랐어도) 빈 칸 앞으로 가 심을 씨앗을 고르게 하고, 고르기 전에는 씨앗이 그대로다', sow.offer && sow.seeds === 1 && sow.planted === 2 && !sow.bar && !(await toasts()).some((t) => t.includes('달라졌')), sow);
  // 칸 앞에서 그 칸의 단추 줄을 쓰는 중에 "현재 위치"(밭)를 눌러도 단추 줄이 둘이 되지 않는다
  const focus = await g(async () => { const { DESTINATIONS } = await import('./src/village-life-rules.js'); const d = DESTINATIONS.find((p) => p.id === 'farm'), c = window.__game.character; return { near: Math.hypot(c.pos.x - d.x, c.pos.z - d.z) < 2.1, focused: window.__game.farm.focused }; });
  await begin('farm'); await frames(3);
  s = await state();
  say('밭 칸 앞에서 밭("현재 위치")을 눌러도 안내 단추를 겹쳐 띄우지 않는다', focus.near && focus.focused && !s.shown && !s.walking, { 전제: focus, shown: s.shown, walking: s.walking, toasts: await toasts() });
  await g(async () => {
    const { createFarmState, growMs } = await import('./src/farming.js');
    const st = createFarmState();
    st.plots[1] = { crop: 'turnip', at: Date.now() }; st.plots[0] = { crop: 'turnip', at: Date.now() - growMs('turnip') - 1000 };
    window.__game.farm.store.replace(st);
  });
  await home();
  await begin('farm'); await finish();
  s = await state();
  say('다 자란 작물이 있으면 "순무 거두기"가 나온다', s.shown && s.buttons.join() === '순무 거두기,닫기', { buttons: s.buttons });
  // 누르기 전에 그 칸이 달라지면(여기서는 비움) 듣지 않고 알린다
  await g(async () => { const { createFarmState } = await import('./src/farming.js'); const st = createFarmState(); st.plots[1] = { crop: 'turnip', at: Date.now() }; window.__game.farm.store.replace(st); });
  await toasts();
  await bar.getByText('순무 거두기').tap(); await frames(3);
  s = await state();
  say('거두기를 누르기 전에 그 칸이 달라졌으면 걷지 않고 밭이 달라졌다고 알린다', !s.shown && !s.walking && (await toasts()).some((t) => t.includes('밭이 달라졌습니다')), { shown: s.shown, walking: s.walking });
  await g(async () => {
    const { createFarmState, growMs } = await import('./src/farming.js');
    const st = createFarmState();
    st.plots[1] = { crop: 'turnip', at: Date.now() }; st.plots[0] = { crop: 'turnip', at: Date.now() - growMs('turnip') - 1000 };
    window.__game.farm.store.replace(st);
  });
  await home();
  await begin('farm'); await finish();
  await g(() => { window.__game.travel.cancel(); window.__game.life.update(1 / 60); }); await frames(2);
  const kept = await g(() => ({ bar: !document.querySelector('.guide-walk').hidden, crop: window.__game.farm.store.state.plots[0]?.crop }));
  say('거두기를 누르지 않고 다른 것을 누르면 단추가 사라지고 작물은 그대로다', !kept.bar && kept.crop === 'turnip', kept);
  await g(async () => { const { createFarmState } = await import('./src/farming.js'); window.__game.farm.store.replace(createFarmState()); });
  await home(); await toasts();
  await begin('farm'); await finish();
  s = await state();
  say('씨앗도 작물도 없으면 단추 없이 씨앗을 주우라고 알린다', !s.shown && (await toasts()).some((t) => t.includes('씨앗 주머니')), { shown: s.shown });

  // 닿은 곳의 칸에 할 일이 있으면 그 칸의 단추만 나온다. 같은 일을 하는 단추가 두 벌이 되지 않는다(2026-12-26)
  await g(async () => { const { createFarmState, growMs } = await import('./src/farming.js'); const st = createFarmState(); st.plots[1] = { crop: 'turnip', at: Date.now() - growMs('turnip') - 1000 }; window.__game.farm.store.replace(st); });
  await home();
  await begin('farm'); await finish(); await frames(4);
  s = await state();
  const own = await g(() => ({ words: [...document.querySelectorAll('#deeds > :not([hidden]) button')].map((b) => b.firstChild.textContent), crop: window.__game.farm.store.state.plots[1]?.crop }));
  say('밭에 닿은 곳의 칸이 다 자랐으면 그 칸의 「순무 거두기」 하나만 나온다', !s.shown && own.words.join() === '순무 거두기' && own.crop === 'turnip', { shown: s.shown, ...own });
  await g(async () => { const { createFarmState } = await import('./src/farming.js'); window.__game.farm.store.replace(createFarmState()); });

  // 5. 광장에서 연주대·작업대로
  await begin('plaza'); await finish();
  s = await state();
  await page.screenshot({ path: `${out}-plaza.png` });
  say('광장에 닿으면 "연주대 가기", "작업대 가기", "장터 가기", 닫기가 나온다', s.buttons.join() === '연주대 가기,작업대 가기,장터 가기,닫기' && fits(s), { buttons: s.buttons, ...brief(s) });
  for (const [width, height] of SIZES.slice(1)) {
    await page.setViewportSize({ width, height }); await frames(3);
    const t = await state();
    await page.screenshot({ path: `${out}-plaza-${width}.png` });
    say(`${width}×${height}: 도착 단추 넷이 화면 안에 있고 44px 이상이며 글이 한 줄이고 다른 단추와 겹치지 않는다`, fits(t), brief(t));
  }
  await page.setViewportSize(start); await frames(3);
  await bar.getByText('작업대 가기').tap(); await frames(2);
  s = await state();
  say('"작업대 가기"를 누르면 작업대 가는 길로 바뀐다', s.shown && s.title === '작업대 가는 길' && s.walking, { title: s.title, walking: s.walking });
  await finish();
  const bench = await g(() => ({ bar: !document.querySelector('.guide-walk').hidden, make: [...document.querySelectorAll('.life-actions:not([hidden]) button')].map((b) => b.textContent) }));
  say('작업대에 닿으면 안내 단추는 사라지고 작업대의 만들기 단추가 뜬다', !bench.bar && bench.make.includes('만들기'), bench);

  // 6. 이미 있는 곳을 눌렀을 때(안내 목록의 "현재 위치")
  await standAt('plaza');
  const spot = await g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  await begin('plaza'); await frames(3);
  s = await state();
  const moved = await g((from) => Math.hypot(window.__game.character.pos.x - from.x, window.__game.character.pos.z - from.z), spot);
  say('광장에 서서 광장을 누르면 걷지 않고 바로 "연주대 가기", "작업대 가기", "장터 가기"가 나온다', s.shown && !s.walking && moved < 0.01 && s.buttons.join() === '연주대 가기,작업대 가기,장터 가기,닫기' && !s.live.includes('도착'), { buttons: s.buttons, walking: s.walking, moved, live: s.live });
  await g(() => window.__game.life.update(1 / 60)); await frames(2);
  say('그 단추는 서 있는 동안 남아 있다', (await state()).shown);
  await g(() => { const { character: c, life } = window.__game; c.goTo(12, 12); life.update(0.02); }); await frames(2);
  say('다른 곳으로 걸어가면 사라진다', !(await state()).shown);
  await standAt('meadow'); await toasts();
  await begin('meadow'); await frames(3);
  s = await state();
  say('따로 고를 것이 없는 곳(초원)에 서서 그곳을 누르면 이미 그곳이라고만 알린다', !s.shown && !s.walking && (await toasts()).includes('이미 꽃과 풀의 초원 앞에 있습니다'), { shown: s.shown, walking: s.walking });

  // 7. 물가: 누르기 전에는 낚시를 시작하지 않는다
  for (const [id, water, label] of [['pond', 'pond', '민물낚시 시작'], ['beach', 'sea', '바다낚시 시작']]) {
    await home();
    await begin(id); await finish();
    s = await state();
    const idle = s.fishing === 'idle' && s.shown && s.buttons.join() === `${label},닫기`;
    await bar.getByText(label).tap();
    const cast = await g(() => {
      const { character: c, fishing: f } = window.__game;
      for (let n = 0; n < 500 && f.phase === 'walk'; n++) { c.update(1 / 60); f.update(1 / 60); }
      const result = { water: f.water, phase: f.phase }; f.cancel(); return result;
    });
    await frames(2);
    say(`${id === 'pond' ? '연못' : '바닷가'}에 닿으면 "${label}"이 나오고, 누르기 전에는 낚시가 시작되지 않으며 누르면 던진다`, idle && cast.water === water && ['cast', 'wait'].includes(cast.phase) && !(await state()).shown, { 닿았을때: { fishing: s.fishing, buttons: s.buttons }, 누른뒤: cast });
  }

  // 8. 쉼터: 안내의 단추 없이 문 앞의 「쉼터로」 하나만 나온다. 누르기 전에는 들어가지 않는다
  await home(); await toasts();
  await begin('shelter'); await finish(); await frames(4);
  const door = () => g(() => { const b = [...document.querySelectorAll('#deeds > :not([hidden]) button')], r = b.at(-1)?.getBoundingClientRect(); return { words: b.map((x) => x.firstChild.textContent), inView: !!r && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.height >= 44 }; });
  s = await state(); let at = await door();
  say('쉼터 앞에 닿으면 도착했다고 알리고 「쉼터로」 하나만 나오며, 누르기 전에는 들어가려 하지 않는다', !s.shown && s.pending === null && at.words.join() === '쉼터로' && at.inView && (await toasts()).includes('쉼터 앞에 도착했습니다'), { shown: s.shown, pending: s.pending, ...at });
  await page.setViewportSize({ width: 568, height: 320 }); await frames(12); at = await door();
  await page.screenshot({ path: `${out}-shelter-568.png` });
  say('568×320 쉼터 앞: 「쉼터로」가 화면 안에 있다', at.inView, at);
  await page.setViewportSize(start); await frames(3);

  // 문에서 한두 걸음 떨어져 안내의 쉼터("현재 위치")를 누르면 문 앞까지 걷는다. 단추 없이 멈춰 있지 않는다(독립 검토가 찾은 것)
  for (const [id, dx, dz, word] of [['shelter', 1.8, -0.4, '쉼터로'], ['wood', 1.7, 0, '그늘숲으로']]) {
    await standAt(id); await g(([dx, dz]) => { const c = window.__game.character; c.teleport(c.pos.x + dx, c.pos.z + dz); }, [dx, dz]); await settle(); const before = (await door()).words.join();
    await begin(id); const walks = (await state()).walking; await finish(); await frames(4); at = await door();
    say(`${id === 'shelter' ? '쉼터' : '숲 어귀'}에서 조금 떨어져 안내를 누르면 문 앞까지 걸어가 단추가 나온다`, !before.includes(word) && walks && at.words.includes(word), { before, walks, ...at });
  }

  // 9. 집 안으로 들어가면 안내가 끝난다
  await home();
  await begin('plaza');
  const walkingBar = (await state()).shown;
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.character.place !== 'yard', null, { timeout: 5000 }).catch(() => {});
  await g(() => window.__game.life.update(1 / 60)); await frames(3);
  s = await state();
  say('안내 중에 집 안으로 들어가면 막대가 사라진다', walkingBar && s.place !== 'yard' && !s.shown, { walkingBar, place: s.place, shown: s.shown });
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
