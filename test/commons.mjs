// 광장과 초원 걷기 확인 (src/commons.js, src/commons-view.js, 10단계 "마을 넓히기" 첫 묶음).
// 실행: TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/commons.mjs
// 확인하는 것: 집 북쪽 길로 광장에, 광장에서 초원에, 초원에서 기존 바깥으로 걸어서 닿는다. 길 밖의 틈으로는 가지 않는다.
// 분수는 지나가지 못한다. 그림자가 캐릭터를 따라온다. 서 있던 자리에서 다시 시작한다. 집과 기록은 바뀌지 않는다.
// 시간이 아니라 게임 상태를 보고 기다린다(이 컨테이너는 화면을 느리게 그린다).
export default async function commons(page, { out, logs }) {
  const cdp = await page.context().newCDPSession(page);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const until = (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const tap = async (x, z) => {
    const p = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]), pt = [{ x: Math.round(p.x), y: Math.round(p.y), id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(70);
  };
  const pos = () => g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  const put = (x, z) => g(([a, b]) => { const w = window.__game; w.character.setPlace('yard', a, b, 0); w.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  const toast = () => g(() => document.getElementById('toast').textContent);
  const records = () => g(() => JSON.stringify(['house-lab-web:fishing', 'maeul:gathering', 'maeul:music'].map((k) => localStorage.getItem(k))));
  // 집 상태는 열쇠 차례와 상관없이 견준다(다시 열면 저장에서 읽어 와 열쇠 차례가 달라질 수 있다)
  const house = () => g(() => { const sort = (v) => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v); return JSON.stringify(sort(window.__game.store.state)); });
  const house0 = await house(), records0 = await records();

  // 1) 그려진 것과 처음의 길 안내
  const counts = await g(() => window.__game.view.commons.counts);
  say('광장과 초원이 그려져 있다', counts.flowers > 150 && counts.blades > 200 && counts.bushes > 40 && counts.rocks === 5 && counts.grove === 6 && counts.signs === 8 && counts.benches === 3, JSON.stringify(counts));
  // 첫 접속에는 「안내」 단추를, 그다음에는 숲을, 그다음에는 광장과 초원을 한 번씩 알린다
  const told = await until(() => document.getElementById('toast').textContent) && await toast();
  const again = async () => { await page.reload(); await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }); await until(() => document.getElementById('toast').textContent); return toast(); };
  const first = await again(), second = await again();
  say('숲 안내를 본 다음 접속에 광장과 초원으로 가는 길을 한 번 알린다', told.includes('「안내」') && first.includes('숲길') && second.includes('광장과 초원'), JSON.stringify([told, first, second]));

  // 걷는 동안 지나간 자리를 적는다. 걸을 수 있는 땅(기존 바깥, 광장, 초원, 잇는 길) 밖을 밟은 적이 있는지 본다
  await g(async () => {
    const { inCommons, nearCommonSolid } = await import('./src/commons.js');
    const { OUTDOOR } = await import('./src/parts.js');
    const w = window; w.__walk = { off: [], solid: [], n: 0 };
    setInterval(() => {
      const p = w.__game.character.pos; if (w.__game.character.place !== 'yard') return;
      w.__walk.n++;
      const old = p.x >= OUTDOOR.x0 && p.x <= OUTDOOR.x1 && p.z >= OUTDOOR.z0 && p.z <= OUTDOOR.z1;
      if (!old && !inCommons(p.x, p.z)) w.__walk.off.push([+p.x.toFixed(2), +p.z.toFixed(2)]);
      if (nearCommonSolid(p.x, p.z, 0.2)) w.__walk.solid.push([+p.x.toFixed(2), +p.z.toFixed(2)]);
    }, 30);
  });
  // 2) 집 북쪽 길 → 광장 (손가락으로 땅을 눌러 간다)
  await put(10.5, -12.5);
  await page.waitForTimeout(300);
  await tap(11.5, -17.5);
  say('집 북쪽에서 땅을 눌러 광장으로 걸어 들어간다', await until(() => window.__game.areaAt(window.__game.character.pos.x, window.__game.character.pos.z) === 'plaza' && !window.__game.character.walking), JSON.stringify(await pos()));
  say('있는 곳 버튼이 광장이라고 적는다', await until(() => document.getElementById('place-name').textContent === '광장', null, 3000) && await g(() => document.getElementById('place-go').textContent.includes('집 안으로')), await g(() => document.getElementById('place-toggle').getAttribute('aria-label')));
  say('광장에 들어서면 곳 이름을 알린다', await until(() => document.getElementById('toast').textContent.includes('광장에 왔습니다'), null, 8000), await toast());
  const covered = () => { const { mid, r, seen } = window.__game.view.shadowSpan; return mid.every((m, i) => seen[i * 2] >= m - r - 2 && seen[i * 2 + 1] <= m + r + 2); }, shadowPlaza = await g(() => window.__game.view.shadowCenter);
  say('광장에서는 그림자가 캐릭터 둘레로 옮겨 온다', shadowPlaza.z < -4 && await g(covered), JSON.stringify([shadowPlaza, await g(() => window.__game.view.shadowSpan)]));
  await page.screenshot({ path: out.replace(/\.png$/, '') + '-plaza.png' });

  // 3) 분수는 지나가지 못한다: 분수 한가운데를 누르면 가장 가까운 데까지만 간다
  await put(12, -21.5);
  await g(() => window.__game.character.goTo(12, -26));
  await until(() => !window.__game.character.walking);
  const byFountain = await pos();
  say('분수 한가운데로는 들어가지 않는다', Math.hypot(byFountain.x - 12, byFountain.z + 26) > 1.7 + 0.3 && Math.hypot(byFountain.x - 12, byFountain.z + 26) < 3.2, JSON.stringify(byFountain));

  // 4) 광장 → 초원. 길목이 아닌 북동쪽에서 떠나도 잇는 길로 돌아간다
  await put(22.5, -19.5);
  const routed = await g(() => window.__game.character.goTo(31.5, -19.5));
  say('광장에서 초원으로 가는 길이 있다', routed && !(await g(() => window.__game.character.routeBlocked)));
  say('잇는 길을 지나 초원에 닿는다', await until(() => { const p = window.__game.character.pos; return !window.__game.character.walking && Math.hypot(p.x - 31.5, p.z + 19.5) < 0.6; }, null, 60000), JSON.stringify(await pos()));
  say('초원에 들어서면 곳 이름을 알린다', (await toast()).includes('초원에 왔습니다') || await until(() => document.getElementById('toast').textContent.includes('초원에 왔습니다'), null, 3000), await toast());

  // 4-2) 잇는 길의 어귀 양옆에 바짝 붙어 서 있어도 길을 지난다(2026-12-24 사용자 보고: 농원 어귀의 오른쪽 울타리 곁에서 광장을 눌러도 움직이지 않았다)
  const stuckAt = await g(async () => {
    const C = window.__game.character, { LINKS } = await import('/src/commons.js'), out = []; let n = 0;
    // 동서로 난 길은 광장과 초원 사이의 것뿐이고 나머지는 남북으로 났다. a 는 길을 가로지르는 쪽, b 는 길을 따라가는 쪽
    for (const l of LINKS) { const east = l.x0 === 24, [a0, a1, b0, b1] = east ? [l.z0, l.z1, l.x0, l.x1] : [l.x0, l.x1, l.z0, l.z1], put = (a, b) => (east ? [b, a] : [a, b]);
      for (const side of [-1, 1]) for (let k = -0.9; k <= 0.91; k += 0.3) for (const go of [a0 - 2.5, a0 + 0.5, (a0 + a1) / 2, a1 - 0.5, a1 + 2.5]) for (const edge of [a0, a1]) {
        const from = put(edge + k, side < 0 ? b0 - 0.35 : b1 + 0.35), to = put(go, side < 0 ? b1 + 2.5 : b0 - 2.5);
        C.setPlace('yard', from[0], from[1], 0); C.goTo(to[0], to[1]); n++; if (C.routeBlocked) { out.push([...from, ...to, '길 없음']); continue; }
        for (let i = 0; i < 400 && C.walking; i++) C.update(0.05);
        const far = east ? C.pos.x : C.pos.z; if (side < 0 ? far < b1 : far > b0) out.push([...from, ...to, C.pos.x, C.pos.z].map((v) => +v.toFixed(2)));
      } }
    return { n, stuck: out.length, out: out.slice(0, 6) };
  });
  say('잇는 길 어귀의 어느 옆에 서서 어디를 눌러도 건너편에 닿는다', stuckAt.n === 560 && !stuckAt.stuck, JSON.stringify(stuckAt));

  // 5) 틈(광장과 초원 사이, 길 밖)을 누르면 가장 가까운 걸을 수 있는 데까지만 간다
  await g(() => window.__game.character.goTo(26, -19.5));
  await until(() => !window.__game.character.walking);
  const byGap = await pos();
  say('길 밖의 틈으로는 들어가지 않는다', byGap.x >= 28 || byGap.x <= 24 || (byGap.z <= -24 && byGap.z >= -28), JSON.stringify(byGap));

  // 6) 초원의 군락: 나무 뒤에 서면 그 나무의 잎이 비친다
  await put(53.3, -33.3);
  say('군락의 나무 뒤에 서면 잎이 비친다', await until(() => Math.min(...window.__game.view.commons.groveSee) < 0.6, null, 8000), JSON.stringify(await g(() => window.__game.view.commons.groveSee)));
  await put(46, -28);
  say('비켜서면 잎이 다시 또렷해진다', await until(() => Math.min(...window.__game.view.commons.groveSee) > 0.95, null, 8000));
  await page.screenshot({ path: out.replace(/\.png$/, '') + '-meadow.png' });

  // 걸은 자리: 걸을 수 있는 땅 밖이나 지나가지 못하는 것 안을 밟은 적이 없다
  const walk = await g(() => window.__walk);
  say('걷는 동안 길 밖이나 분수·바위 안을 밟지 않았다', walk.n > 60 && walk.off.length === 0 && walk.solid.length === 0, JSON.stringify({ n: walk.n, off: walk.off.slice(0, 4), solid: walk.solid.slice(0, 4) }));

  // 7) 초원에 서 있다가 화면을 다시 열면 그 자리에서 시작한다
  await put(46.5, -28.5);
  const saved = await g(() => window.__game.saveNow());
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  const back = await pos();
  say('초원에 서 있던 자리에서 다시 시작한다', saved !== false && Math.hypot(back.x - 46.5, back.z + 28.5) < 0.2 && await g(() => window.__game.character.place === 'yard'), JSON.stringify(back));

  // 8) 초원 남쪽 길 → 기존 바깥. 돌아오면 그림자도 따라 돌아온다
  await put(32, -18.5);
  await g(() => window.__game.character.goTo(32.5, -12.5));
  say('초원 남쪽 길로 기존 바깥에 닿는다', await until(() => { const p = window.__game.character.pos; return !window.__game.character.walking && p.z > -13.2 && p.z < -11.8; }), JSON.stringify(await pos()));
  say('기존 바깥에서는 곳 이름이 없다', await g(() => window.__game.areaAt(window.__game.character.pos.x, window.__game.character.pos.z)) === null);
  say('기존 바깥에서는 있는 곳 버튼이 마당이라고 적는다', await until(() => document.getElementById('place-name').textContent === '마당', null, 3000), await g(() => document.getElementById('place-name').textContent));
  await put(12, 14);
  say('마당으로 돌아오면 그림자도 캐릭터를 따라 돌아온다', await until(covered, null, 8000) && await g(() => window.__game.view.shadowCenter.z > 0), JSON.stringify(await g(() => window.__game.view.shadowCenter)));

  // 9) 보존
  say('집과 낚시·채집·음악 기록은 바뀌지 않았다', await house() === house0 && await records() === records0);
  say('화면 오류가 없다', !logs.some((l) => l.startsWith('[pageerror]')), logs.filter((l) => l.startsWith('[pageerror]')).join(' | '));

  const passed = logs.filter((l) => l.startsWith('통과')).length, failed = logs.filter((l) => l.startsWith('실패')).length;
  logs.push(`광장과 초원 걷기 확인: ${passed} 통과, ${failed} 실패`);
}
