// 처음 온 사람이 길을 찾는 것들(2026-12-25 다듬기). 새 브라우저로 열어 손가락으로 누른다.
// 실행: TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/first-steps.mjs
// 확인하는 것: 첫 알림이 안내 단추를 가리킨다, 안내는 쟁반에서 연다, 첫 농원의 글, 다가가기로 곤충 곁까지 간다,
// 쉼터에만 놓는 것은 작업대의 뒤에 있다, 수첩의 칸을 바꿔도 단추가 움직이지 않는다, 동굴 입구에서 바람을 일러 준다, 주민이 가 볼 곳을 권한다.
export default async function firstSteps(page, { out, logs }) {
  const g = (fn, arg) => page.evaluate(fn, arg), shot = (name) => page.screenshot({ path: `${out}-${name}.png` });
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const until = (fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const put = async (x, z) => { await g(([a, b]) => { const G = window.__game; G.character.setPlace('yard', a, b, 0); G.view.snapFocus(a, b); }, [x, z]); await page.waitForTimeout(300); };
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));

  // 1) 첫 알림과 쟁반의 안내
  await g(() => { for (const k of ['maeul:guide-hint-seen', 'maeul:forest-hint-seen', 'maeul:commons-hint-seen']) window.localStorage.removeItem(k); });
  await page.reload(); await until(() => window.__ready === true);
  const first = await until(() => { const t = document.getElementById('toast'); return !t.hidden && t.textContent.includes('「안내」'); });
  say('첫 알림은 안내 단추를 가리킨다', first, await g(() => document.getElementById('toast').textContent));
  const menu = await g(() => [...document.querySelectorAll('#menu button')].map((b) => b.textContent));
  await page.locator('#open-guide').tap(); await until(() => !!document.querySelector('dialog[open] .guide-places'));
  say('쟁반의 안내를 누르면 갈 곳이 열두 곳 나온다. 메뉴에는 겹쳐 두지 않는다', await g(() => document.querySelectorAll('dialog[open] .guide-places button:not(:disabled)').length) === 12 && !menu.includes('마을 안내'), menu.join());
  await page.locator('.life-close').tap(); await until(() => !document.querySelector('dialog[open]'));
  say('닫으면 안내 단추로 초점이 돌아온다', await g(() => document.activeElement?.id) === 'open-guide');

  // 2) 수첩: 칸을 바꿔도 창의 크기와 단추의 자리가 같다. 낚은 것이 없으면 모르는 물고기 이야기를 하지 않는다
  await page.locator('#fish-log').tap(); const spots = [];
  for (const t of ['gather', 'fish', 'insect', 'farm', 'people', 'prints']) { await page.locator(`#log-tab-${t}`).tap(); await page.waitForTimeout(80); spots.push(await g(() => { const a = document.getElementById('log-tab-fish').getBoundingClientRect(), b = document.querySelector('#fish-layer .share-panel').getBoundingClientRect(); return `${Math.round(a.top)},${Math.round(b.height)}`; })); }
  say('수첩의 칸을 바꿔도 창과 칸 단추가 그 자리다', new Set(spots).size === 1, spots);
  await page.locator('#log-tab-fish').tap();
  say('한 마리도 낚지 않았으면 어디를 누를지만 알린다', await g(() => document.getElementById('fish-today').hidden && document.getElementById('fish-now').hidden && !document.getElementById('fish-summary').hidden));
  await page.locator('#fish-close').tap();

  // 3) 농원의 첫 사과: 기다리면 더 달린다고 하지 않는다. 둘째 나무도 같다
  const notes = []; for (const i of [0, 1]) { const at = await g(async (k) => (await import('/src/care.js')).TREE_SPOTS[k], i); await put(at.x + 1.3, at.z + 1.3); await g((k) => window.__game.travel.lifeAction(`life:tree:${k}`), i); await until(() => !!document.querySelector('.care-actions:not([hidden]) button[data-act=harvest]')); notes.push(await g(() => document.querySelector('.care-actions button[data-act=harvest]')?.textContent || '')); if (i === 0) { await page.locator('.care-actions button[data-act=harvest]').tap(); await until(() => window.__game.care.store.state.got.apple?.count === 2); } }
  say('아직 따지 않은 나무마다 첫 사과라고 적는다', notes.every((t) => t.includes('첫 사과입니다')), notes);

  // 4) 초원: 다가가기를 누르면 살금살금 걸어가 잡을 수 있다. 잡고 나면 걸음이 돌아온다
  await put(31.5, -26.5); let caught = false; const seen = [];
  const bugButton = () => g(() => [...document.querySelectorAll('.life-actions:not(.farm-actions):not([hidden]) button')].at(-1)?.textContent || '');
  for (let n = 0; n < 6 && !caught; n++) {
    const no = await g((k) => { const G = window.__game, list = G.life.insects, i = list.findIndex((b, j) => j >= k % list.length && !b.cooldown && b.species.kind !== 'hop'); if (i < 0) return -1; const b = list[i], a = b.face + 2.2; G.character.setPlace('yard', b.x + Math.sin(a) * 4.2, b.z + Math.cos(a) * 4.2, 0); G.view.snapFocus(b.x, b.z); return i; }, n); if (no < 0) continue;
    await page.waitForTimeout(300); await g((i) => window.__game.life.action(`life:bug:${i}`), no);
    const end = Date.now() + 25000; let asked = null;
    while (Date.now() < end) {
      const label = await bugButton(); if (seen.at(-1) !== label) seen.push(label);
      if (label === '다가가기') { asked = asked || await g(() => ({ ...window.__game.character.pos })); await page.locator('.life-actions:not(.farm-actions):not([hidden]) button').last().tap({ timeout: 3000 }).catch(() => {}); }
      else if (label === '잡기') { await page.locator('.life-actions:not(.farm-actions):not([hidden]) button').last().tap({ timeout: 3000 }).catch(() => {}); if (await until(() => Object.keys(window.__game.life.book.entries).length > 0, null, 3000)) { caught = !!asked; break; } }
      else if (label === '가까운 곤충 찾기') break;
      await page.waitForTimeout(120);
    }
  }
  say('다가가기로 곤충 곁까지 걸어가 잡는다', caught && seen.includes('다가가기') && seen.includes('멈추기'), seen);
  say('잡고 나면 살금살금이 꺼진다', await until(() => !window.__game.life.sneak, null, 5000)); await shot('1-bug');

  // 5) 작업대: 공동 쉼터에만 놓는 것은 맨 뒤에 있고 그렇게 적혀 있다
  await put(16.5, -30.5); await page.locator('.life-actions button', { hasText: '만들기' }).tap(); await until(() => !!document.querySelector('dialog[open] .bench-list'));
  const crates = await g(() => [...document.querySelectorAll('.bench-list button')].map((b) => ({ id: b.dataset.craft || '', only: b.querySelector('small')?.textContent || '' })));
  const from = crates.findIndex((c) => c.only); say('쉼터에만 놓는 것은 작업대의 뒤에 모여 있다', from > 0 && crates.slice(from).every((c) => c.only === '쉼터에만' && c.id) && crates.slice(0, from).every((c) => !c.id), crates.slice(-3)); await page.locator('.life-close').tap();

  // 6) 주민은 가 보지 않은 곳을 권한다
  const invited = await g(async () => { const { inviteLine } = await import('/src/neighbor-talk.js'); const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); return inviteLine('haesol', day, { isle: true, stage: true }); });
  await g(() => window.localStorage.setItem('maeul:neighbors', JSON.stringify({ version: 1, met: { haesol: { first: '2026-12-20', last: '2026-12-23', days: 2 } } })));
  await page.reload(); await until(() => window.__ready === true);
  const at = await g(() => { const p = window.__game.neighbors.people.find((q) => q.who === 'haesol').pos; return { x: p.x, z: p.z }; });
  await put(at.x + 1.2, at.z + 1.2);
  const heard = []; if (await until(() => !!document.querySelector('.life-actions [data-act=neighbor]'))) { await page.locator('.life-actions [data-act=neighbor]').tap(); for (let i = 0; i < 14; i++) { await page.waitForTimeout(350); heard.push(await g(() => document.getElementById('neighbor-line')?.textContent || '')); const more = page.locator('dialog[open] .talk-choices button', { hasText: '이야기 더 하기' }), next = page.locator('dialog[open] .talk-next'); if (await more.isVisible().catch(() => false)) await more.tap().catch(() => {}); else if (await next.isVisible().catch(() => false)) await next.tap().catch(() => {}); } }
  const flat = heard.join(' ').replace(/\s+/g, ' '), key = invited.split(/[.?!]/)[0]; say('주민이 가 보지 않은 곳을 권한다', !!key && flat.includes(key), { key, heard: [...new Set(heard)].slice(0, 8) }); await shot('2-talk');

  // 7) 조개섬: 동굴 입구에서 바람이 무엇인지 일러 준다. 별돌을 캐 본 사람에게는 말하지 않는다
  const root = new URL(page.url()).origin, gate = async () => { await page.goto(`${root}/island.html`); await until(() => !!document.querySelector('#actions [data-go=mouth]')); await page.locator('#actions [data-go=mouth]').tap(); await until(() => document.getElementById('where').textContent === '동굴 입구' && !document.getElementById('stage').classList.contains('dim')); return g(() => document.getElementById('message').textContent); };
  const novice = await gate(); await shot('3-gate');
  await g(async () => { const I = await import('/src/isle.js'), s = I.createIsleState(); s.found = { star: { count: 1, first: '2026-12-01' } }; window.localStorage.setItem(I.ISLE_KEY, I.serializeIsle(s)); }); const veteran = await gate();
  say('동굴 입구에서 바람이 무엇인지 처음에만 일러 준다', novice.startsWith('바람을 따라가면') && !veteran.includes('따라가면') && veteran.length > 3, { novice, veteran });

  say('쪽 오류가 없다', errors.length === 0, errors.join(' / '));
  const passed = logs.filter((l) => l.startsWith('통과')).length, failed = logs.filter((l) => l.startsWith('실패')).length;
  logs.push(`처음 걸음 확인: ${passed} 통과, ${failed} 실패`);
}
