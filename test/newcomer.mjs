// 처음 하는 사람이 헷갈리던 곳(2026-12-27, 게임을 모르는 하위 에이전트가 화면만 보고 놀아 본 결과).
// 1. 마당에서 멀리 있을 때 꾸미기를 누르면 마당으로 걸어가서 연다. 멈추면 열리지 않는다. 마당에서는 바로 열린다.
// 2. 큰 가구는 벽 곁을 눌러도 방 안에 놓이고, 놓지 못하면 걸린 자리가 손가락을 뗀 뒤에도 잠깐 빨갛게 남는다.
// 3. 심을 씨앗이 하나면 다른 할 일과 같은 자리(오른쪽 아래)에 단추가 나온다. 거둔 직후에는 같은 자리의 씨앗 받기를 잠깐 받지 않는다.
// 4. 긴 알림은 더 오래 보인다. 수첩의 저장 안내는 발자취 칸에만 있다.
export default async function run(page, { logs, out }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, v) => logs.push(`${ok ? '통과' : '실패'} ${name}${ok || v === undefined ? '' : ' ' + JSON.stringify(v)}`);
  const g = (fn, a) => page.evaluate(fn, a), frames = (n = 4) => g((n) => new Promise((done) => { const t = () => (n-- ? requestAnimationFrame(t) : done()); t(); }), n);
  const until = (fn, a, ms = 60000) => page.waitForFunction(fn, a, { timeout: ms }).then(() => true, () => false);
  const mode = () => g(() => ({ mode: window.__game.input.state.mode, sheet: !document.getElementById('sheet').hidden, x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  await page.waitForTimeout(500);

  // 1. 꾸미기
  await page.locator('#mode-build').tap(); await frames(); let m = await mode();
  say('마당에서는 꾸미기가 바로 열린다', m.mode === 'build' && m.sheet, m);
  await g(() => window.__game.input.setMode('walk')); await g(() => window.__game.character.teleport(12.5, -21.5)); await frames(6);
  await page.locator('#mode-build').tap(); await frames(); m = await mode();
  const trip = () => g(() => ({ box: !!document.querySelector('.guide-walk:not([hidden])'), title: document.querySelector('.guide-walk strong')?.textContent, walking: window.__game.character.walking }));
  let t = await trip(); say('광장에서 누르면 열지 않고 마당으로 걸어간다', m.mode === 'walk' && !m.sheet && t.walking && t.title === '마당 가는 길', { m, t });
  await page.screenshot({ path: `${out}-way.png` });
  await page.getByRole('button', { name: '멈추기' }).tap(); await frames(20); m = await mode(); t = await trip();
  say('멈추면 꾸미기가 열리지 않는다', m.mode === 'walk' && !t.walking && !t.box, { m, t });
  await page.locator('#mode-build').tap(); const came = await until(() => window.__game.input.state.mode === 'build'); await frames(); m = await mode();
  say('마당에 닿으면 꾸미기와 목록이 열린다', came && m.sheet && m.x > 0 && m.x < 24 && m.z > 0 && m.z < 24, m);
  await g(() => window.__game.input.setMode('walk'));
  await g(() => window.__game.character.teleport(12.5, -21.5)); await frames(6); await page.keyboard.press('b'); await frames(); m = await mode(); t = await trip();
  say('자판의 B 도 멀리서는 마당으로 걸어간다', m.mode === 'walk' && t.walking, { m, t });
  await page.locator('#fish-log').tap(); await until(() => !window.__game.character.walking); await frames(12); m = await mode();
  say('수첩을 연 채 닿으면 창 뒤에서 꾸미기를 열지 않는다', m.mode === 'walk' && !m.sheet, m);
  await page.locator('#fish-close').tap(); say('수첩을 닫으면 열린다', await until(() => window.__game.input.state.mode === 'build', null, 8000)); await g(() => window.__game.input.setMode('walk'));
  await g(() => window.__game.character.teleport(-9, 12)); await frames(6); await page.locator('#mode-build').tap(); await until(() => window.__game.character.walking); await page.locator('#menu-toggle').tap();
  await until(() => !window.__game.character.walking); await frames(8); await page.locator('#share-house').tap(); const shared = await until(() => !document.getElementById('share-layer').hidden, null, 15000); await frames(20); m = await mode();
  say('메뉴를 연 채 닿아 다른 것을 고르면 꾸미기를 열지 않는다', shared && m.mode === 'walk' && !m.sheet, { shared, m }); await g(() => document.getElementById('share-close').click()); await frames(20); m = await mode();
  say('그 창을 닫은 뒤에도 열리지 않는다', m.mode === 'walk' && !m.sheet, m); await g(() => window.__game.input.setMode('walk'));

  // 2. 가구
  await page.locator('#place-toggle').tap(); await until(() => window.__game.character.place !== 'yard'); await page.waitForTimeout(500);
  await g(async () => { const k = window.__game; k.history.run((await import('/src/state.js')).clearCommands(k.store.state, 'main')); }); // 방을 비운다. 현관 깔개 앞은 늘 놓을 수 없다
  await g(() => window.__game.input.setTool('table')); await page.waitForTimeout(400);
  const spot = (x, z) => g(([x, z]) => window.__game.view.screenPoint(x, z), [x, z]);
  const tables = () => g(() => Object.values(window.__game.store.state.spaces.main.objects).filter((o) => o.part === 'table').map(({ x, y }) => [x, y]));
  const room = await g(async () => { const S = await import('/src/state.js'); return S.spaceSize('main', window.__game.store.state.house.level); });
  const ghost = () => g(() => window.__game.view.ghostCount);
  const was = (await tables()).length; let hit = null, far = null;
  for (let z = 0; z < room[1] && !(hit && far); z++) for (let x = 0; x < room[0] && !(hit && far); x++) {
    const edge = x === 0 || z === 0 || x === room[0] - 1 || z === room[1] - 1; const r = await g(async ([x, z]) => {
      const S = window.__game.store, P = (await import('/src/parts.js')).PARTS.table.size, W = (await import('/src/state.js')).spaceSize('main', S.state.house.level), c = (v, f, w) => Math.max(0, Math.min(w - f, Math.round(v + 0.5 - f / 2)));
      const raw = [Math.round(x + 0.5 - P[0] / 2), Math.round(z + 0.5 - P[1] / 2)], to = { x: c(x, P[0], W[0]), y: c(z, P[1], W[1]) }; return { out: raw[0] < 0 || raw[1] < 0 || raw[0] + P[0] > W[0] || raw[1] + P[1] > W[1], can: S.can({ type: 'placeObject', space: 'main', id: '-', part: 'table', rot: 0, ...to }) }; }, [x, z]);
    if (!far && !r.can.ok && !r.out) far = [x + 0.5, z + 0.5]; if (!hit && edge && r.out && r.can.ok) hit = [x + 0.5, z + 0.5];
  }
  if (far) {
    const p = await spot(...far); await page.touchscreen.tap(p.x, p.y); await frames(3); const kept = await ghost(); await page.screenshot({ path: `${out}-miss.png` });
    const gone = await until(() => window.__game.view.ghostCount === 0, null, 8000);
    say('놓지 못하면 걸린 자리가 잠깐 남았다가 사라진다', (await tables()).length === was && kept > 0 && gone, { kept, gone });
  } else say('놓지 못하는 자리를 찾는다', false, room);
  if (hit) { const p = await spot(...hit); await page.touchscreen.tap(p.x, p.y); await frames(3); say('벽 곁을 눌러도 방 안으로 맞춰 놓는다', (await tables()).length === was + 1, { hit, 글: await g(() => document.getElementById('toast').textContent), t: await tables() }); say('놓은 뒤에는 미리보기가 남지 않는다', await ghost() === 0, await ghost()); }
  else say('방에 큰 가구를 놓을 벽 곁의 자리가 있다', false, room);
  await g(() => window.__game.input.setMode('walk')); await g(async () => { const day = (await import('/src/gathering.js')).kstSlot(new Date()).day; localStorage.setItem('maeul:neighbors', JSON.stringify({ version: 1, met: { boreum: { first: day, last: day, days: 1 } } })); }); await page.locator('#fish-log').tap(); await page.locator('#log-tab-people').tap(); await frames();
  const visits = await page.locator('[data-visit]').count(); if (visits) await page.locator('[data-visit]').first().tap();
  const met = visits > 0 && await until(() => window.__game.character.place === 'yard' && window.__game.character.walking, null, 15000);
  say('집 안에서 연 수첩에서도 이웃을 찾아간다', met, { visits }); if (!met) { await g(() => { document.getElementById('fish-close').click(); if (window.__game.character.place !== 'yard') window.__game.travel.toggle(); }); }
  await until(() => window.__game.character.place === 'yard'); await g(() => window.__game.character.stop()); await page.waitForTimeout(500);

  // 3. 밭
  const field = (kind) => g(async (kind) => {
    const F = await import('/src/farming.js'), k = window.__game, st = F.createFarmState(), p = F.PLOTS[1];
    if (kind === 'ripe') st.plots = F.PLOTS.map((_, i) => (i === 1 ? { crop: 'turnip', at: 1 } : null)); else { st.seeds.turnip = 3; if (kind === 'two') st.seeds.strawberry = 2; }
    F.createFarmSaver(localStorage).save(st); k.farm.store.replace(st); k.character.teleport(p.x - 8, p.z + 3); await new Promise((r) => setTimeout(r, 300)); k.character.teleport(p.x, p.z + 1.15);
  }, kind);
  const box = (sel) => g((sel) => { const b = document.querySelector(sel), r = b?.getBoundingClientRect(); return r ? { l: r.left, t: r.top, w: r.width, b: r.bottom, off: b.disabled } : null; }, sel);
  await field('one'); await until(() => { const b = document.querySelector('.farm-actions [data-crop]'); return b && !b.disabled; });
  const one = await box('.farm-actions [data-crop]'), dock = await box('.dock'); await page.screenshot({ path: `${out}-sow.png` });
  say('심을 것이 하나면 단추가 막대 옆의 늘 있던 자리에 있다', !!one && one.w < 200 && one.l >= dock.l + dock.w - 1 && Math.abs(one.b - dock.b) < 12, { one, dock });
  await field('two'); await until(() => document.querySelectorAll('.farm-actions [data-crop]').length === 2); const two = await box('.farm-actions [data-crop]');
  say('둘이면 막대 위에 나란히 둔다', !!two && two.b <= dock.t + 1, { two, dock });
  await field('ripe'); await until(() => { const b = document.querySelector('.farm-actions [data-act=harvest]'); return b && !b.disabled; }); await page.locator('.farm-actions [data-act=harvest]').tap();
  await until(() => document.querySelector('.farm-actions [data-act=seed]')); const soon = await box('.farm-actions [data-act=seed]'); const later = await until(() => !document.querySelector('.farm-actions [data-act=seed]')?.disabled, null, 9000);
  say('거둔 직후에는 씨앗 받기를 잠깐 받지 않다가 곧 받는다', soon?.off === true && later, { soon, later });

  await page.locator('.farm-actions [data-act=seed]').tap(); await until(() => document.querySelector('.farm-actions [data-crop]')); const sow = await box('.farm-actions [data-crop]');
  const sowLater = await until(() => document.querySelector('.farm-actions [data-crop]')?.disabled === false, null, 9000); say('씨앗을 받은 직후에는 심기를 잠깐 받지 않는다', sow?.off === true && sowLater, { sow, sowLater });
  await page.locator('.farm-actions [data-crop]').tap(); await until(() => document.querySelector('.farm-actions [data-act=wait]')); const next = await box('.farm-actions [data-act=next-empty]');
  const nextLater = await until(() => document.querySelector('.farm-actions [data-act=next-empty]')?.disabled === false, null, 9000); say('심은 직후에는 「빈 칸으로」를 잠깐 받지 않는다', next?.off === true && nextLater, { next, nextLater });

  // 4. 알림과 수첩
  const lasts = (text) => g((text) => new Promise((done) => { const el = document.getElementById('toast'), t0 = performance.now(); window.__game.ui.toast(text); const t = setInterval(() => { if (el.hidden || el.textContent !== text) { clearInterval(t); done(performance.now() - t0); } }, 50); }), text);
  const short = await lasts('짧은 알림'), long = await lasts('순무를 거두었습니다. 처음 거둔 순무입니다. 붕어찜까지 1개 더 필요해요. 하나 더 심어 보세요.');
  say('긴 알림은 짧은 알림보다 오래 보인다', short > 2400 && short < 3600 && long > short + 1000, { short, long });
  const queue = await g(async () => { const ui = window.__game.ui, el = document.getElementById('toast'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    ui.toast('먼저 뜬 알림'); ui.toastNext('차례를 기다린 알림'); await wait(2300); ui.toast('기다리는 사이에 뜬 조금 긴 알림입니다. 끝까지 읽을 수 있어야 합니다.'); const t0 = performance.now(); let kept = 0;
    for (;;) { await wait(50); if (el.textContent === '차례를 기다린 알림') return { kept }; kept = performance.now() - t0; if (kept > 12000) return { kept, never: true }; } });
  say('차례를 기다리던 알림이 방금 뜬 알림을 덮지 않는다', queue.kept > 3000 && !queue.never, queue);
  await page.locator('#fish-log').tap(); await frames(); const keep = [];
  for (const id of ['gather', 'fish', 'farm', 'prints']) { await page.locator(`#log-tab-${id}`).tap(); await frames(2); keep.push(await g(() => !document.getElementById('log-keep').hidden)); }
  say('저장 안내는 발자취 칸에만 있다', keep.join() === 'false,false,false,true', keep);
  await page.locator('#fish-close').tap(); say('쪽 오류가 없다', errors.length === 0, errors);
}
