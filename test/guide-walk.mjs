// 마을 안내를 따라 걷기: 걷는 동안 어디로 가는지와 진행 막대, 멈추기가 보이고, 도착하면 거기서 할 수 있는 일을 단추로 고른다.
// 단추를 누르기 전에는 아무것도 시작하지 않는다(낚시, 수확, 쉼터 입장).
// 실행: node tools/serve.mjs 를 띄워 두고
//   TOUCH=1 node tools/shot.mjs / shots/guide-walk 390 844 test/guide-walk.mjs
// 2026-12-20 GPT 초안(#114)의 시험을 옮기고(2026-12-23), 막대의 크기와 자리, 이미 있는 곳을 눌렀을 때, 집 안으로 들어갔을 때를 더했다.
export default async function guideWalk(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const bar = page.locator('.guide-walk');
  const begin = async (id) => {
    await page.tap('#menu-toggle');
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
    await frames(3);
  };
  const state = () => g(() => {
    const box = document.querySelector('.guide-walk'), c = window.__game.character, hint = document.getElementById('hint');
    const r = box.getBoundingClientRect(), tray = document.querySelector('.bottom .tray, .bottom nav, #tray')?.getBoundingClientRect();
    const buttons = [...box.querySelectorAll('button')];
    return {
      shown: !box.hidden && r.width > 0, title: box.querySelector('strong')?.textContent || '', buttons: buttons.map((b) => b.textContent),
      progress: box.querySelector('progress') ? { value: box.querySelector('progress').value, max: box.querySelector('progress').max } : null,
      inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, width: Math.round(r.width),
      minButton: buttons.length ? Math.min(...buttons.map((b) => Math.min(b.offsetWidth, b.offsetHeight))) : null,
      clipped: buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
      // 다른 누르는 것(아래 쟁반의 단추, 메뉴)과 겹치지 않는다
      overlaps: [...document.querySelectorAll('.bottom button, #menu-toggle')].filter((b) => !box.contains(b) && b.getClientRects().length).filter((b) => { const q = b.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map((b) => b.textContent.trim().slice(0, 8)),
      hintShown: !!hint && !hint.hidden && hint.getClientRects().length > 0,
      walking: c.walking, place: c.place, toast: document.getElementById('toast').textContent, lifeActions: !!document.querySelector('.life-actions:not(.farm-actions):not([hidden])'),
      fishing: window.__game.fishing.phase, pending: window.__game.travel.pending,
    };
  });
  const start = page.viewportSize();

  // 1. 걷는 동안의 막대
  await begin('shelter');
  let s = await state();
  await page.screenshot({ path: `${out}-walk.png` });
  say('쉼터를 고르면 걷기 시작하고, 어디로 가는지와 진행 막대, 멈추기 단추가 보인다', s.shown && s.walking && s.title === '숲길과 공동 쉼터 가는 길' && s.buttons.join() === '멈추기' && s.progress && s.progress.max > 1, s);
  say('막대는 화면 안에 있고, 단추는 44px 이상이며 다른 단추와 겹치지 않고, 걷기 도움말은 그동안 숨는다', s.inView && s.minButton >= 44 && s.clipped.length === 0 && s.overlaps.length === 0 && !s.hintShown, { inView: s.inView, minButton: s.minButton, overlaps: s.overlaps, hintShown: s.hintShown, width: s.width });
  const before = s.progress.value;
  await g(() => { const { character: c, life } = window.__game; for (let n = 0; n < 240; n++) c.update(1 / 60); life.update(1 / 60); }); await frames(2);
  s = await state();
  say('걸어간 만큼 진행 막대가 찬다', s.shown && s.progress.value > before && s.progress.value < s.progress.max, { before, after: s.progress });
  for (const [width, height] of [[320, 568], [844, 390], [568, 320]]) {
    await page.setViewportSize({ width, height }); await frames(3);
    s = await state();
    await page.screenshot({ path: `${out}-walk-${width}.png` });
    say(`${width}×${height}: 걷는 동안의 막대가 화면 안에 있고 단추가 44px 이상이며 겹치지 않는다`, s.shown && s.inView && s.minButton >= 44 && s.clipped.length === 0 && s.overlaps.length === 0, { inView: s.inView, minButton: s.minButton, overlaps: s.overlaps, clipped: s.clipped, width: s.width });
  }
  await page.setViewportSize(start); await frames(3);
  await bar.getByText('멈추기').tap(); await frames(3);
  s = await state();
  say('멈추기를 누르면 그 자리에 서고 막대가 사라진다', !s.shown && !s.walking, { shown: s.shown, walking: s.walking });

  // 2. 다른 길을 고르거나 직접 걸으면 이전 안내가 사라진다
  await begin('farm');
  await g(() => { const { character: c, life } = window.__game; c.goTo(12, 12); life.update(0.02); }); await frames(2);
  s = await state();
  say('안내 중에 다른 곳을 눌러 걸으면 막대가 사라지고 그 걸음은 이어진다', !s.shown && s.walking, { shown: s.shown, walking: s.walking });
  await g(() => window.__game.character.stop());
  await begin('farm'); await begin('pond');
  s = await state();
  say('안내 중에 다른 곳을 다시 고르면 새 안내로 바뀐다', s.shown && s.title === '연못 가는 길', { title: s.title });
  await g(() => window.__game.travel.cancel()); await frames(2);

  // 3. 밭: 누르기 전에는 심거나 거두지 않는다
  await g(async () => {
    const { createFarmState } = await import('./src/farming.js');
    const st = createFarmState(); st.seeds.turnip = 1;
    window.__game.farm.store.replace(st);
    window.__game.character.setPlace('yard', 12, 12.6, 0);
  });
  await begin('farm'); await finish();
  s = await state();
  await page.screenshot({ path: `${out}-farm.png` });
  say('씨앗이 있으면 밭에 닿아 "빈 칸으로"와 닫기가 나오고, 초원의 곤충 단추는 그동안 숨는다', s.shown && s.buttons.join() === '빈 칸으로,닫기' && !s.lifeActions && s.minButton >= 44 && s.inView && s.overlaps.length === 0, { buttons: s.buttons, lifeActions: s.lifeActions, minButton: s.minButton, overlaps: s.overlaps });
  await bar.getByText('빈 칸으로').tap(); await finish();
  const sow = await g(() => ({ offer: !!document.querySelector('.farm-actions [data-crop="turnip"]'), seeds: window.__game.farm.store.state.seeds.turnip, planted: window.__game.farm.store.state.plots.filter(Boolean).length, bar: !document.querySelector('.guide-walk').hidden }));
  say('"빈 칸으로"를 누르면 빈 칸 앞으로 가 심을 씨앗을 고르게 하고, 고르기 전에는 씨앗이 그대로다', sow.offer && sow.seeds === 1 && sow.planted === 0 && !sow.bar, sow);
  await g(async () => {
    const { createFarmState, growMs } = await import('./src/farming.js');
    const st = createFarmState();
    st.plots[1] = { crop: 'turnip', at: Date.now() - growMs('turnip') - 1000 };
    window.__game.farm.store.replace(st);
    window.__game.character.setPlace('yard', 12, 12.6, 0);
  });
  await begin('farm'); await finish();
  s = await state();
  say('다 자란 작물이 있으면 "순무 거두기"가 나온다', s.shown && s.buttons.join() === '순무 거두기,닫기', { buttons: s.buttons });
  await g(() => window.__game.travel.cancel()); await frames(2);
  const kept = await g(() => ({ bar: !document.querySelector('.guide-walk').hidden, crop: window.__game.farm.store.state.plots[1]?.crop }));
  say('거두기를 누르지 않고 다른 곳을 누르면 단추가 사라지고 작물은 그대로다', !kept.bar && kept.crop === 'turnip', kept);
  await g(async () => { const { createFarmState } = await import('./src/farming.js'); window.__game.farm.store.replace(createFarmState()); window.__game.character.setPlace('yard', 12, 12.6, 0); });
  await begin('farm'); await finish();
  s = await state();
  say('씨앗도 작물도 없으면 단추 없이 씨앗을 주우라고 알린다', !s.shown && s.toast.includes('씨앗'), { shown: s.shown, toast: s.toast });

  // 4. 광장에서 연주대·작업대로
  await begin('plaza'); await finish();
  s = await state();
  await page.screenshot({ path: `${out}-plaza.png` });
  say('광장에 닿으면 "연주대로", "작업대로", 닫기가 나온다', s.shown && s.buttons.join() === '연주대로,작업대로,닫기' && s.minButton >= 44 && s.inView && s.overlaps.length === 0, { buttons: s.buttons, minButton: s.minButton, overlaps: s.overlaps });
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height }); await frames(3);
    const t = await state();
    await page.screenshot({ path: `${out}-plaza-${width}.png` });
    say(`${width}×${height}: 단추 셋이 화면 안에 있고 44px 이상이며 글이 넘치지 않는다`, t.shown && t.inView && t.minButton >= 44 && t.clipped.length === 0 && t.overlaps.length === 0, { inView: t.inView, minButton: t.minButton, clipped: t.clipped, overlaps: t.overlaps, width: t.width });
  }
  await page.setViewportSize(start); await frames(3);
  await bar.getByText('작업대로').tap(); await frames(2);
  s = await state();
  say('"작업대로"를 누르면 작업대 가는 길로 바뀐다', s.shown && s.title === '작업대 가는 길' && s.walking, { title: s.title, walking: s.walking });
  await finish();
  const bench = await g(() => ({ bar: !document.querySelector('.guide-walk').hidden, make: [...document.querySelectorAll('.life-actions:not([hidden]) button')].map((b) => b.textContent) }));
  say('작업대에 닿으면 안내 단추는 사라지고 작업대의 만들기 단추가 뜬다', !bench.bar && bench.make.includes('만들기'), bench);

  // 5. 이미 있는 곳을 눌렀을 때(안내 목록의 "현재 위치")
  await g(async () => { const { DESTINATIONS } = await import('./src/village-life-rules.js'); const d = DESTINATIONS.find((p) => p.id === 'plaza'); window.__game.character.setPlace('yard', d.x, d.z, 0); window.__game.view.snapFocus(d.x, d.z); }); await frames(3);
  const spot = await g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  await begin('plaza'); await frames(3);
  s = await state();
  const moved = await g((from) => Math.hypot(window.__game.character.pos.x - from.x, window.__game.character.pos.z - from.z), spot);
  say('광장에 서서 광장을 누르면 걷지 않고 바로 "연주대로", "작업대로"가 나온다', s.shown && !s.walking && moved < 0.01 && s.buttons.join() === '연주대로,작업대로,닫기', { buttons: s.buttons, walking: s.walking, moved });
  await g(() => window.__game.life.update(1 / 60)); await frames(2);
  say('그 단추는 서 있는 동안 남아 있다', (await state()).shown);
  await g(() => { const { character: c, life } = window.__game; c.goTo(12, 12); life.update(0.02); }); await frames(2);
  say('다른 곳으로 걸어가면 사라진다', !(await state()).shown);
  await g(async () => { const { DESTINATIONS } = await import('./src/village-life-rules.js'); const d = DESTINATIONS.find((p) => p.id === 'meadow'); window.__game.character.setPlace('yard', d.x, d.z, 0); window.__game.view.snapFocus(d.x, d.z); }); await frames(3);
  await begin('meadow'); await frames(3);
  s = await state();
  say('따로 고를 것이 없는 곳(초원)에 서서 그곳을 누르면 이미 그곳이라고만 알린다', !s.shown && !s.walking && s.toast === '이미 꽃과 풀의 초원 앞에 있습니다', { shown: s.shown, walking: s.walking, toast: s.toast });

  // 6. 물가: 누르기 전에는 낚시를 시작하지 않는다
  for (const [id, water, label] of [['pond', 'pond', '민물낚시 시작'], ['beach', 'sea', '바다낚시 시작']]) {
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

  // 7. 쉼터: 누르기 전에는 들어가지 않는다
  await begin('shelter'); await finish();
  await bar.getByText('쉼터 들어가기').waitFor({ timeout: 15000 }).catch(() => {});
  s = await state();
  say('쉼터 앞에 닿으면 "쉼터 들어가기"가 나오고, 누르기 전에는 들어가려 하지 않는다', s.shown && s.buttons.join() === '쉼터 들어가기,닫기' && s.pending === null, { buttons: s.buttons, pending: s.pending });
  await bar.getByText('닫기').tap(); await frames(2);
  s = await state();
  say('닫기를 누르면 사라지고 쉼터로 들어가지 않는다', !s.shown && s.pending === null, { shown: s.shown, pending: s.pending });

  // 8. 집 안으로 들어가면 안내가 끝난다
  await g(() => window.__game.character.setPlace('yard', 12, 12.6, 0));
  await begin('plaza');
  const walkingBar = (await state()).shown;
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.character.place !== 'yard', null, { timeout: 5000 }).catch(() => {});
  await g(() => window.__game.life.update(1 / 60)); await frames(3);
  s = await state();
  say('안내 중에 집 안으로 들어가면 막대가 사라진다', walkingBar && s.place !== 'yard' && !s.shown, { walkingBar, place: s.place, shown: s.shown });
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
