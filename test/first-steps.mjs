// 처음 온 사람이 길을 찾는 것들(2026-12-25 다듬기). 새 브라우저로 열어 손가락으로 누른다.
// 실행: TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/first-steps.mjs
// 확인하는 것: 첫 알림이 안내 단추를 가리킨다, 안내는 쟁반에서 연다, 첫 농원의 글, 다가가기로 곤충 곁까지 간다,
// 쉼터에만 놓는 것은 작업대의 뒤에 있다, 수첩의 칸을 바꿔도 단추가 움직이지 않는다, 동굴 입구에서 바람을 일러 준다, 주민이 가 볼 곳을 권한다.
export default async function firstSteps(page, { out, logs }) {
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const until = (fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const put = async (x, z) => { await g(([a, b]) => { const G = window.__game; G.character.setPlace('yard', a, b, 0); G.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]); await page.waitForTimeout(300); };
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));

  // 1) 첫 알림과 쟁반의 안내
  await g(() => { for (const k of ['maeul:guide-hint-seen', 'maeul:forest-hint-seen', 'maeul:commons-hint-seen']) window.localStorage.removeItem(k); });
  await page.reload(); await until(() => window.__ready === true);
  const first = await until(() => document.getElementById('toast').textContent.includes('「안내」')); // 느린 기계에서는 2.6초가 지나 이미 접혔을 수 있어 글만 본다
  say('첫 알림은 안내 단추를 가리킨다', first, await g(() => document.getElementById('toast').textContent));
  const menu = await g(() => [...document.querySelectorAll('#menu button')].map((b) => b.textContent));
  await page.locator('#open-guide').tap(); await until(() => !!document.querySelector('dialog[open] .guide-places'));
  say('쟁반의 안내를 누르면 갈 곳이 열세 곳 나온다. 메뉴에는 겹쳐 두지 않는다', await g(() => document.querySelectorAll('dialog[open] .guide-places button:not(:disabled)').length) === 13 && !menu.includes('마을 안내'), menu.join());
  await page.locator('.life-close').tap(); await until(() => !document.querySelector('dialog[open]'));
  say('닫으면 안내 단추로 초점이 돌아온다', await g(() => document.activeElement?.id) === 'open-guide');

  // 2) 수첩: 칸을 바꿔도 창의 크기와 단추의 자리가 같다. 낚은 것이 없으면 모르는 물고기 이야기를 하지 않는다
  await page.locator('#fish-log').tap(); const spots = [];
  for (const t of ['gather', 'fish', 'insect', 'farm', 'people', 'prints']) { await page.locator(`#log-tab-${t}`).tap(); await page.waitForTimeout(80); spots.push(await g(() => { const a = document.getElementById('log-tab-fish').getBoundingClientRect(), b = document.querySelector('#fish-layer .share-panel').getBoundingClientRect(); return [a.left, a.top, b.left, b.width, b.height].map(Math.round).join(); })); }
  say('수첩의 칸을 바꿔도 창과 칸 단추가 그 자리다', new Set(spots).size === 1, spots);
  await page.locator('#log-tab-fish').tap();
  say('한 마리도 낚지 않았으면 어디를 누를지만 알린다', await g(() => document.getElementById('fish-today').hidden && document.getElementById('fish-now').hidden && !document.getElementById('fish-summary').hidden));
  await page.locator('#fish-close').tap();

  // 3) 농원의 첫 사과: 기다리면 더 달린다고 하지 않는다. 둘째 나무도 같다
  const notes = []; for (const i of [0, 1]) { const at = await g(async (k) => (await import('/src/care.js')).TREE_SPOTS[k], i); await put(at.x + 1.3, at.z + 1.3); await g((k) => window.__game.travel.lifeAction(`life:tree:${k}`), i); await until(() => !!document.querySelector('.care-actions:not([hidden]) button[data-act=harvest]')); notes.push(await g(() => document.querySelector('.care-actions button[data-act=harvest]')?.textContent || '')); if (i === 0) { await page.locator('.care-actions button[data-act=harvest]').tap(); await until(() => window.__game.care.store.state.got.apple?.count === 2); } }
  say('아직 따지 않은 나무마다 첫 사과라고 적는다', notes.every((t) => t.includes('첫 사과입니다')), notes);

  // 초원 밖에서 보이는 곤충을 누르면 초원까지 걸어간다(전에는 아무 일도 없었다)
  await put(26.5, -26.5); const outside = await g(() => window.__game.areaAt(window.__game.character.pos.x, window.__game.character.pos.z));
  await g(() => { const G = window.__game, i = G.life.insects.findIndex((b) => !b.cooldown); G.life.action(`life:bug:${i}`); });
  const came = await until(() => { const G = window.__game, p = G.character.pos; return !G.character.walking && G.areaAt(p.x, p.z) === 'meadow'; }, null, 60000);
  say('초원 밖에서 곤충을 누르면 초원으로 걸어간다', outside !== 'meadow' && came, { outside, at: await g(() => ({ ...window.__game.character.pos })) });

  // 4) 초원: 다가가기를 누르면 살금살금 걸어가 잡을 수 있다. 잡고 나면 걸음이 돌아온다
  await put(31.5, -26.5); let caught = false; const seen = [];
  const bugButton = () => g(() => [...document.querySelectorAll('.life-actions:not(.farm-actions):not([hidden]) button')].at(-1)?.textContent || '');
  const until150 = Date.now() + 150000; // CI 한도(300초) 안에 까닭을 적고 끝나게
  for (let n = 0; n < 12 && !caught && Date.now() < until150; n++) {
    // 서는 자리는 초원 안에서 고른다: 가장자리의 곤충은 등 뒤 4.2칸이 초원 밖이라 고르지 못했다(24번에 3번)
    const no = await g(async (k) => { const { areaAt } = await import('/src/commons.js'), G = window.__game, list = G.life.insects, i = list.findIndex((b, j) => j >= k % list.length && !b.cooldown && b.species.kind !== 'hop'); if (i < 0) return -1; const b = list[i], a = [2.2, -2.2, 2.7, -2.7, 1.7, -1.7, 3.14].map((t) => b.face + t).find((t) => areaAt(b.x + Math.sin(t) * 4.2, b.z + Math.cos(t) * 4.2) === 'meadow'); if (a === undefined) return -1; G.character.setPlace('yard', b.x + Math.sin(a) * 4.2, b.z + Math.cos(a) * 4.2, 0); G.view.snapFocus(b.x, b.z); return i; }, n); if (no < 0) { await page.waitForTimeout(500); continue; }
    await page.waitForTimeout(300); await g((i) => window.__game.life.action(`life:bug:${i}`), no);
    // 단추의 글은 다음 화면에서 바뀐다. 화면 사이가 긴 기계(CI)에서 바로 읽으면 고르기 전의 글이라 물러나게 된다: 350ms 간격에서 8번에 6번이었다
    await until(() => { const t = [...document.querySelectorAll('.life-actions:not(.farm-actions):not([hidden]) button')].at(-1)?.textContent; return t && t !== '가까운 곤충 찾기'; }, null, 10000);
    const end = Date.now() + 25000; let asked = null;
    while (Date.now() < end) {
      const label = await bugButton(); if (seen.at(-1) !== label) seen.push(label);
      if (label === '다가가기') { asked = asked || await g(() => ({ ...window.__game.character.pos })); await page.locator('.life-actions:not(.farm-actions):not([hidden]) button').last().tap({ timeout: 3000 }).catch(() => {}); }
      else if (label === '잡기') { await page.locator('.life-actions:not(.farm-actions):not([hidden]) button').last().tap({ timeout: 3000 }).catch(() => {}); if (await until(() => Object.keys(window.__game.life.book.entries).length > 0, null, 3000)) { caught = !!asked; break; } }
      else if (label === '가까운 곤충 찾기') break;
      await page.waitForTimeout(120);
    }
  }
  say('다가가기로 곤충 곁까지 걸어가 잡는다', caught && seen.includes('다가가기') && seen.includes('멈추기'), { seen, now: await g(() => { const G = window.__game, p = G.character.pos; return { area: G.areaAt(p.x, p.z), bugs: G.life.insects.map((b) => `${b.species.kind} ${b.cooldown ? Math.round(b.cooldown) + '초 뒤' : Math.hypot(b.x - p.x, b.z - p.z).toFixed(1)}`) }; }) });
  say('잡고 나면 살금살금이 꺼진다', await until(() => !window.__game.life.sneak, null, 5000)); await shot('1-bug');

  // 5) 작업대: 공동 쉼터에만 놓는 것은 맨 뒤에 있고 그렇게 적혀 있다
  await put(16.5, -30.5); await page.locator('.life-actions button', { hasText: '만들기' }).tap(); await until(() => !!document.querySelector('dialog[open] .bench-list'));
  const crates = await g(() => [...document.querySelectorAll('.bench-list button')].map((b) => ({ id: b.dataset.craft || '', only: b.querySelector('small')?.textContent || '' })));
  const from = crates.findIndex((c) => c.only); say('쉼터에만 놓는 것은 작업대의 뒤에 모여 있다', from > 0 && crates.slice(from).every((c) => c.only === '쉼터에만' && c.id) && crates.slice(0, from).every((c) => !c.id), crates.slice(-3)); await page.locator('.life-close').tap();

  // 6) 주민은 가 보지 않은 곳을 권한다
  // 권하는 말은 날마다 바뀐다. 한국 자정에 걸쳐 돌아도 되게 이야기하기 전과 뒤의 말을 함께 본다(2026-12-26 CI)
  const invite = () => g(async () => { const { inviteLine } = await import('/src/neighbor-talk.js'); const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); return inviteLine('haesol', day, { isle: true, stage: true }); }), invited = [await invite()];
  await g(() => window.localStorage.setItem('maeul:neighbors', JSON.stringify({ version: 1, met: { haesol: { first: '2026-12-20', last: '2026-12-23', days: 2 } } })));
  await page.reload(); await until(() => window.__ready === true);
  const at = await g(() => { const p = window.__game.neighbors.people.find((q) => q.who === 'haesol').pos; return { x: p.x, z: p.z }; });
  await put(at.x + 1.2, at.z + 1.2);
  const heard = []; if (await until(() => !!document.querySelector('.life-actions [data-act=neighbor]'))) { await page.locator('.life-actions [data-act=neighbor]').tap(); for (let i = 0; i < 14; i++) { await page.waitForTimeout(350); heard.push(await g(() => document.getElementById('neighbor-line')?.textContent || '')); const more = page.locator('dialog[open] .talk-choices button', { hasText: '이야기 더 하기' }), next = page.locator('dialog[open] .talk-next'); if (await more.isVisible().catch(() => false)) await more.tap().catch(() => {}); else if (await next.isVisible().catch(() => false)) await next.tap().catch(() => {}); } }
  const flat = heard.join(' ').replace(/\s+/g, ' '), key = [...invited, await invite()].map((t) => t.split(/[.?!]/)[0].replace(/\s+/g, ' ')); say('주민이 가 보지 않은 곳을 권한다', key.every(Boolean) && key.some((k) => flat.includes(k)), { key, heard: [...new Set(heard)].slice(0, 8) }); await shot('2-talk');

  // 7) 조개섬: 동굴 입구에서 바람이 무엇인지 일러 준다. 별돌을 캐 본 사람에게는 말하지 않는다
  const root = new URL(page.url()).origin, gate = async () => { await page.goto(`${root}/island.html`); await until(() => !!document.querySelector('#actions [data-go=mouth]')); await page.locator('#actions [data-go=mouth]').tap(); await until(() => document.getElementById('where').textContent === '동굴 입구' && !document.getElementById('stage').classList.contains('dim')); return g(() => document.getElementById('message').textContent); };
  const novice = await gate(); await shot('3-gate');
  await g(async () => { const I = await import('/src/isle.js'), s = I.createIsleState(); s.found = { star: { count: 1, first: '2026-12-01' } }; window.localStorage.setItem(I.ISLE_KEY, I.serializeIsle(s)); }); const veteran = await gate();
  say('동굴 입구에서 바람이 무엇인지 처음에만 일러 준다', novice.startsWith('바람을 따라가면') && !veteran.includes('따라가면') && veteran.length > 3, { novice, veteran });


  // 8) 다가가기의 규칙을 화면을 세우고 1/30초씩 돌려 본다. 곤충마다 여러 번, 뛰는 곤충은 정면에서도
  await page.goto(root); await until(() => window.__ready === true); await g(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(300);
  const rule = await g(async () => {
    const G = window.__game, L = G.life, C = G.character; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const btn = () => [...document.querySelectorAll('.life-actions:not(.farm-actions):not([hidden]) button')].at(-1), step = (n = 1) => { for (let i = 0; i < n; i++) { C.update(1 / 30, null); L.update(1 / 30); } };
    const setup = (i, d, turn) => { L.setRandom(rnd); L.respawn(); C.stop(); C.setPlace('yard', 31.5, -26.5, 0); step(2 + Math.floor(rnd() * 80)); const b = L.insects[i], a = turn == null ? rnd() * 6.28 : b.face + turn, x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d; if (G.areaAt(x, z) !== 'meadow') return null; C.setPlace('yard', x, z, 0); step(1); L.action(`life:bug:${i}`); step(1); return L.insects[i]; };
    // 단추에 적힌 대로만 누른다
    const play = (i) => { for (let k = 0; k < 900; k++) { const l = btn()?.textContent; if (L.insects[i].cooldown) return 'flee'; if (l === '잡기') return 'ok'; if (l === '다가가기') btn().click(); step(3); } return 'stuck'; };
    const out = { front: { n: 0, ok: 0 }, any: { n: 0, ok: 0 }, stare: 0, stareWalk: 0, wary: 0, waryWalk: 0 };
    const hop = L.insects.findIndex((b) => b.species.kind === 'hop'), fly = L.insects.findIndex((b) => b.species.kind === 'fly');
    for (let t = 0; t < 30; t++) { const b = setup(hop, 2 + (t % 3), (rnd() - 0.5) * 0.8); if (!b) continue; if (btn()?.textContent === '이쪽을 보는 중') { out.stare++; btn().click(); if (C.walking) out.stareWalk++; } out.front.n++; if (play(hop) === 'ok') out.front.ok++; }
    for (let t = 0; t < 40; t++) { const i = t % L.insects.length, b = setup(i, 1.5 + rnd() * 4, null); if (!b) continue; out.any.n++; if (play(i) === 'ok') out.any.ok++; }
    for (let t = 0; t < 10; t++) { const b = setup(fly, 2.2, null); if (!b) continue; C.goTo(b.x, b.z); for (let k = 0; k < 60 && !L.insects[fly].cooldown && L.insects[fly].alert < 0.75; k++) step(); if (L.insects[fly].cooldown) continue; C.stop(); step(1); if (btn()?.textContent !== '경계하는 중') continue; out.wary++; btn().click(); if (C.walking) out.waryWalk++; }
    let b = null; while (!b) b = setup(fly, 3, 2.2); btn().click(); step(5); out.creep = L.sneak; G.travel.cancel(); C.goTo(b.x + (b.x > 34 ? -8 : 8), b.z); step(2); out.left = L.sneak;
    // 스스로 켠 살금살금은 떠나도 그대로다
    b = null; while (!b) b = setup(fly, 3, 2.2); [...document.querySelectorAll('.life-actions button')].find((x) => x.textContent === '살금살금').click(); step(1); btn().click(); step(5); G.travel.cancel(); C.goTo(b.x + (b.x > 34 ? -2.9 : 2.9), b.z); step(2); out.own = L.sneak;
    return out;
  });
  say('단추대로 누르면 정면에서 시작해도 뛰는 곤충을 놓치지 않는다', rule.front.n >= 20 && rule.front.ok >= rule.front.n * 0.9, rule);
  say('어느 쪽에서든 다가가기로 열에 아홉은 곁까지 간다', rule.any.n >= 25 && rule.any.ok >= rule.any.n * 0.85, rule.any);
  say('이쪽을 보거나 경계하는 동안에는 눌러도 걷지 않는다', rule.stare > 5 && rule.stareWalk === 0 && rule.wary > 3 && rule.waryWalk === 0, rule);
  say('다가가다 다른 곳으로 떠나면 살금살금이 꺼지고, 스스로 켠 것은 그대로다', rule.creep === true && rule.left === false && rule.own === true, rule);

  say('쪽 오류가 없다', errors.length === 0, errors.join(' / '));
  const passed = logs.filter((l) => l.startsWith('통과')).length, failed = logs.filter((l) => l.startsWith('실패')).length;
  logs.push(`처음 걸음 확인: ${passed} 통과, ${failed} 실패`);
}
