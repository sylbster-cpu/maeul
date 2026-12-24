// 바닷가와 넓힌 바깥: 마당 남쪽으로 걸어 나가 모래사장에 서고, 바다에는 들어가지 않으며, 바다에 던져 바다 물고기를 낚는다.
// 둘레의 나무 곁까지 걸어가되 줄기는 지나가지 못한다.
// 실제 터치 흉내로 걷고 던지고 당긴다. 물고기와 입질은 setRandom 으로 정해 둔다. 실제 휴대폰의 손맛을 대신하지는 않는다.
//   TOUCH=1 node tools/shot.mjs / shots/beach 390 844 test/beach.mjs
export default async function beachTour(page, { out, logs }) {
  const cdp = process.env.TOUCH === '1' ? await page.context().newCDPSession(page) : null;
  const tap = async (x, y) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  const g = (fn, arg) => page.evaluate(fn, arg);
  const say = (name, ok, details = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${details}`);
  const screenOf = (x, z) => g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
  // 화면이 몇 번 새로 그려질 때까지 기다린다 (느린 CI 에서 움직이는 카메라를 멈췄다고 잘못 보지 않게)
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  // 카메라가 멈춘 뒤 땅(또는 물)의 한 점을 누른다
  const groundTap = async (x, z) => {
    let p = await screenOf(x, z);
    for (let i = 0; i < 40; i++) {
      await frames(4);
      const q = await screenOf(x, z);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    await tap(p.x, p.y);
  };
  const phase = () => g(() => window.__game.fishing.phase);
  const waitPhase = (name, timeout = 25000) => page.waitForFunction((n) => window.__game.fishing.phase === n, name, { timeout, polling: 'raf' }).then(() => true).catch(() => false);
  const ready = async () => { await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 }); await page.waitForTimeout(300); };
  const pos = () => g(() => ({ ...window.__game.character.pos }));
  const shore = (x) => g(async (v) => (await import('./src/parts.js')).shoreZ(v), x);
  const hint = () => g(() => document.getElementById('hint').textContent);
  // 낚시 중에는 화면 어디를 눌러도 줄을 당긴다. 손가락이면 두 번째 손가락이 오는지 0.07초 본 뒤 판정이 매듭지어진다
  const pull = async (at = null) => {
    const p = at || await screenOf(14, 33);
    await tap(p.x, p.y);
    await page.waitForFunction(() => !window.__game.fishing.pressPending, null, { timeout: 3000, polling: 'raf' }).catch(() => {});
  };
  // 물고기가 손에 떨어질 때까지 기다린다(게임 상태로 본다)
  const landed = () => page.waitForFunction(() => window.__game.fishing.fx.holdTime > 0, null, { timeout: 15000, polling: 'raf' }).then(() => true).catch(() => false);
  // 낚은 카드의 등급 표시와 불꽃 수
  const cardState = () => g(() => {
    const card = document.getElementById('catch-card'), grade = document.getElementById('catch-tier');
    return {
      tier: card.dataset.tier, grade: grade.textContent, gradeHidden: grade.hidden, landed: card.classList.contains('landed'),
      shake: getComputedStyle(card).animationName.includes('card-shake'),
      wide: matchMedia('(orientation:landscape) and (max-height:520px)').matches, pop: getComputedStyle(card).animationName.includes('catch-pop'),
      fireworks: window.__game.fishing.fx.fireworks, sparks: window.__game.view.fx.countOf('spark'),
    };
  });
  // 물고기가 솟아 손에 떨어질 때까지 화면마다 잰다. 등줄기(머리 끝~꼬리 끝)가 화면에서 캐릭터 얼굴 한가운데와 얼마나 떨어져 지나는지
  // (머리 반지름의 몇 배인지, 1보다 크면 얼굴 동그라미 밖), 나는 동안의 불씨 수와 불티가 터진 때(나는 정도 0~1)·그 수
  const startLeapProbe = () => g(() => {
    window.__leapProbe = new Promise((done) => {
      const { view, character } = window.__game;
      const began = performance.now();
      let seen = false, clear = Infinity, clearAt = null, n = 0, flying = 0, burst = 0, burstAt = null, tail = 0;
      const step = () => {
        const l = window.__game.fishing.fx.leaper;
        const sparks = view.fx.countOf('spark');
        if (l && l.k < 1) {
          seen = true; n++;
          if (l.k < 0.8) flying = Math.max(flying, sparks);
          if (sparks > 1 && burstAt === null) burstAt = l.k;
          burst = Math.max(burst, sparks);
          const { right } = view.basis();
          const p = character.pos;
          const head = view.screenPoint(p.x, p.z, 1.45), rim = view.screenPoint(p.x + right.x * 0.38, p.z + right.z * 0.38, 1.45);
          const r = Math.hypot(rim.x - head.x, rim.y - head.y);
          const end = (k) => view.screenPoint(l.x + l.nose[0] * k * l.length, l.z + l.nose[2] * k * l.length, l.y + l.nose[1] * k * l.length);
          const a = end(0.5), b = end(-0.7);
          const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
          const t = len2 ? Math.max(0, Math.min(1, ((head.x - a.x) * (b.x - a.x) + (head.y - a.y) * (b.y - a.y)) / len2)) : 0;
          const d = Math.hypot(a.x + (b.x - a.x) * t - head.x, a.y + (b.y - a.y) * t - head.y) / r;
          if (d < clear) { clear = d; clearAt = l.k; }
        } else if (seen) {
          if (sparks > 1 && burstAt === null) burstAt = 1;
          burst = Math.max(burst, sparks);
          if (++tail >= 4) { done({ seen, frames: n, clear: Math.round(clear * 100) / 100, clearAt, flying, burst, burstAt }); return; }
        } else if (performance.now() - began > 60000) { done({ seen, frames: n, clear: null, clearAt, flying, burst, burstAt }); return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  });

  await ready();
  const houseBefore = await g(() => JSON.stringify(window.__game.store.state));

  // 1) 마당에서 남쪽 모래사장을 누르면 걸어 나간다
  await g(() => { window.__game.character.teleport(14, 22); window.__game.view.snapFocus(14, 22); });
  await groundTap(14, 28.6);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 15000, polling: 200 }).catch(() => {});
  let p = await pos();
  say('마당에서 남쪽 모래사장까지 걸어 나간다', p.z > 27.5 && p.z < 30, JSON.stringify(p));
  const surf = await g(() => window.__game.fishing.surf);
  say('바닷가에 서면 파도 소리가 커진다', surf && surf.level > 0.5, JSON.stringify(surf));
  await page.screenshot({ path: `${out}-1-sand.png` });

  // 2) 바다에는 들어가지 않는다 (물속을 목표로 걸어도 물가에서 멈춘다)
  const into = await g(() => window.__game.character.goTo(14.5, 34.5));
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 15000, polling: 200 }).catch(() => {});
  p = await pos();
  const edge = await shore(p.x);
  say('바다 쪽으로 걸어도 물에 들어가지 않고 물가에서 멈춘다', into !== undefined && p.z < edge - 0.2 && p.z > edge - 2, JSON.stringify({ p, edge }));
  await frames(3);
  const nearHint = await hint();
  say('물가에 서면, 처음 온 사람에게는 바닷가에서도 기록이 남는다고 안내한다', nearHint.includes('물을 누르면') && nearHint.includes('낚시 기록에 남습니다'), nearHint);

  // 3) 바다를 누르면 물가로 가서 바다에 던진다. 바다 물고기가 온다
  await g(() => { window.__game.character.teleport(9, 27.5); window.__game.view.snapFocus(9, 27.5); window.__game.fishing.setRandom(() => 0.05); });
  await groundTap(10, 33.2);
  const walking = await page.waitForFunction(() => window.__game.fishing.phase === 'walk', null, { timeout: 3000, polling: 'raf' }).then(() => true).catch(() => false);
  const walkHint = await hint();
  say('바다로 걸어가는 동안 바닷가로 간다고 안내한다', walking && walkHint === '바닷가로 걸어가는 중입니다.', walkHint);
  const cast = await page.waitForFunction(() => ['cast', 'wait'].includes(window.__game.fishing.phase), null, { timeout: 20000 }).then(() => true).catch(() => false);
  const castInfo = await g(() => ({ water: window.__game.fishing.water, fish: window.__game.fishing.plan?.fish, pos: { ...window.__game.character.pos } }));
  say('바다를 누르면 물가로 걸어가 바다에 던진다', cast && castInfo.water === 'sea', JSON.stringify(castInfo));
  say('바다에서는 바다 물고기만 온다', ['goby', 'mackerel', 'porgy'].includes(castInfo.fish), castInfo.fish);
  await waitPhase('wait');
  const pullAt = await screenOf(14, 33); // 누를 자리는 입질 전에 구해 둔다
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}-2-cast.png` });
  const bit = await waitPhase('bite');
  await pull(pullAt);
  const reeled = await waitPhase('result', 15000);
  const caught = await g(() => ({ last: window.__game.fishing.last, log: window.__game.fishing.store.state.log, card: document.getElementById('catch-name').textContent }));
  say('찌가 잠길 때 누르면 바다 물고기를 낚아 기록한다', bit && reeled && caught.log.goby?.count === 1 && caught.card === '망둥어', JSON.stringify(caught));
  const gobyLanding = await g(() => window.__game.fishing.last?.landing);
  const gobyRare = await g(() => ({ dim: document.getElementById('rare-dim').classList.contains('on'), card: document.getElementById('catch-card').classList.contains('rare') }));
  say('흔한 물고기는 처음 낚아도 화면을 어둡게 하지 않는다', gobyLanding?.tier === 0 && !gobyLanding.rareFirst && !gobyRare.dim && !gobyRare.card, JSON.stringify({ gobyLanding, gobyRare }));
  // 순간의 연출(정돈 셋째 묶음, 2026-12-04): 흔한 물고기에는 불꽃도, 등급 글자도, 카드 흔들림도 없다
  await landed();
  const gobyCard = await cardState();
  say('흔한 물고기에는 작은 불꽃도, 등급 표시도, 카드 흔들림도 없다', gobyCard.fireworks === 0 && gobyCard.sparks === 0 && gobyCard.tier === '0' && gobyCard.gradeHidden && gobyCard.landed && !gobyCard.shake, JSON.stringify(gobyCard));
  await page.screenshot({ path: `${out}-3-caught.png` });
  await page.waitForFunction(() => window.__game.fishing.phase === 'idle', null, { timeout: 15000, polling: 200 }).catch(() => {});

  // 4) 한 마리라도 잡은 뒤에는 바닷가에서 오늘 바다에서 잘 잡히는 물고기를 알린다
  await frames(3);
  const todayHint = await hint();
  const todaySea = await g(async () => {
    const { FISH, todaysFish, kstDay } = await import('./src/fishing.js');
    const id = todaysFish(kstDay(), 'sea');
    return window.__game.fishing.store.state.log[id] ? `오늘 바다에서는 ${FISH[id].label}` : '오늘 바다에서는 아직 잡아 보지 못한 물고기가 잘 잡힙니다.';
  });
  say('잡아 본 뒤에는 바닷가에서 오늘 바다에서 잘 잡히는 물고기를 알린다', todayHint.includes(todaySea), JSON.stringify({ todayHint, todaySea }));

  // 5) 낚시 기록 창: 바다 물고기와 물 이름, 물마다 오늘의 물고기. 남은 종류 수는 알리지 않는다(2026-11-26 사용자 결정)
  await page.click('#fish-log');
  await page.click('#log-tab-fish');
  const panel = await g(() => ({
    rows: [...document.querySelectorAll('#fish-list li')].map((li) => li.textContent),
    text: document.getElementById('log-fish').innerText,
    today: document.getElementById('fish-today').textContent,
  }));
  say('기록 창에 바다 물고기가 바다라는 표시와 함께 나온다', panel.rows.some((r) => r.includes('망둥어') && r.includes('바다 ·')), JSON.stringify(panel.rows));
  say('못 잡은 물고기가 몇 종인지는 알리지 않는다', !/종 더|모두 잡아/.test(panel.text), panel.text);
  say('기록 창에 연못과 바다의 오늘 잘 잡히는 물고기가 모두 나온다', panel.today.startsWith('오늘 잘 잡히는 물고기는 연못에서 ') && panel.today.includes(', 바다에서 ') && panel.today.includes('한국 날짜로 날마다 바뀝니다'), panel.today);
  await page.screenshot({ path: `${out}-4-log.png` });
  await page.click('#fish-close');

  // 6) 파도가 밀려왔다 빠진다 (움직임 줄이기를 켜지 않은 기기)
  const w1 = await g(() => window.__game.view.beach);
  await page.waitForTimeout(700);
  const w2 = await g(() => window.__game.view.beach);
  say('파도가 움직인다', Math.abs(w1.crestZ - w2.crestZ) > 0.05 || Math.abs(w1.foamZ - w2.foamZ) > 0.02, JSON.stringify({ w1, w2 }));

  // 6-2) 가장 드문 바다 물고기(감성돔)를 처음 낚으면 주변을 약하게 어둡게 하고 이름을 강조한다.
  // 크기는 낮고 묵직한 소리, 드문 정도는 높은 종소리로 나눈다 (2026-11-23 사용자 결정). 두 번째부터는 어둡게 하지 않는다
  // 찌가 잠긴 1.3초 안에 시험이 누르지 못한 때(기계가 멈칫한 때)에만 다시 던진다. 세 번까지이고, 놓친 것은 결과에 함께 적는다
  const catchPorgy = async (missed = []) => {
    await page.waitForFunction(() => window.__game.fishing.phase === 'idle', null, { timeout: 15000, polling: 200 }).catch(() => {});
    await g(() => { window.__game.character.teleport(9, 27.5); window.__game.view.snapFocus(9, 27.5); window.__game.fishing.setRandom(() => 0.99); });
    await groundTap(10, 33.2);
    await startLeapProbe(); // 입질 뒤에 걸면 느린 기계에서 당길 때를 놓친다(2026-12-24 PR #148)
    await waitPhase('wait', 30000); const at0 = await screenOf(14, 33), bit2 = await waitPhase('bite', 30000);
    await pull(at0);
    const got = await waitPhase('result', 20000), verdict = await g(() => window.__game.fishing.last?.verdict);
    if (verdict === 'late' && missed.length < 2) { await g(() => window.__game.fishing.cancel()); return catchPorgy([...missed, verdict]); }
    await frames(2);
    const at = await g((ok) => ({
      ok,
      fish: window.__game.fishing.last?.fish,
      landing: window.__game.fishing.last?.landing,
      dim: document.getElementById('rare-dim').classList.contains('on'),
      card: document.getElementById('catch-card').classList.contains('rare'),
      name: document.getElementById('catch-name').textContent,
    }), bit2 && got);
    const leap = await g(() => window.__leapProbe);
    return { ...at, verdict, missed, leap, after: await cardState() };
  };
  const porgy1 = await catchPorgy();
  say('감성돔을 처음 낚으면 주변이 약하게 어두워지고 이름이 강조된다', porgy1.ok && porgy1.fish === 'porgy' && porgy1.landing?.rareFirst && porgy1.dim && porgy1.card && porgy1.name === '감성돔', JSON.stringify(porgy1));
  say('드문 물고기일수록 종소리가 높다(흔함 1.0, 아주 드묾 1.5)', gobyLanding?.chime.pitch === 1 && porgy1.landing?.chime.pitch === 1.5, JSON.stringify({ goby: gobyLanding?.chime, porgy: porgy1.landing?.chime }));
  say('큰 물고기일수록 철썩 소리가 낮고 크다', porgy1.landing?.land.pitch < gobyLanding?.land.pitch && porgy1.landing?.land.gain > gobyLanding?.land.gain, JSON.stringify({ goby: gobyLanding?.land, porgy: porgy1.landing?.land }));
  // 순간의 연출(정돈 셋째 묶음, 2026-12-04). 작은 불꽃은 물에서 불씨 하나로 올라 물고기가 손에 떨어질 때 머리 위에서 터진다
  say('가장 드문 물고기를 처음 낚으면 불씨 하나가 오르고, 손에 떨어지는 때에 머리 위에서 불꽃이 터진다',
    porgy1.after.fireworks === 1 && porgy1.leap.seen && porgy1.leap.flying === 1 && porgy1.leap.burst >= 15 && porgy1.leap.burstAt >= 0.9, JSON.stringify({ fireworks: porgy1.after.fireworks, leap: porgy1.leap }));
  say('낚은 카드에 등급이 색과 글자로 나오고, 물고기가 떨어지는 때에 카드가 흔들린다',
    porgy1.after.tier === '2' && porgy1.after.grade === '아주 드묾' && !porgy1.after.gradeHidden && porgy1.after.landed && porgy1.after.shake && porgy1.after.pop === !porgy1.after.wide, JSON.stringify(porgy1.after));
  // 바닷가에서는 물이 카메라와 캐릭터 사이에 있다. 솟는 물고기의 등줄기가 얼굴(머리 동그라미) 위를 지나지 않아야 한다(GPT 시각 의견 PR #62)
  say('솟는 큰 물고기가 캐릭터 얼굴을 가리지 않는다', porgy1.leap.seen && porgy1.leap.frames >= 3 && porgy1.leap.clear >= 1, JSON.stringify(porgy1.leap));
  await page.screenshot({ path: `${out}-3b-rare.png` });
  await page.waitForFunction(() => window.__game.fishing.phase === 'idle', null, { timeout: 15000, polling: 200 }).catch(() => {});
  say('카드가 사라지면 어둡게 한 것도 걷힌다', !(await g(() => document.getElementById('rare-dim').classList.contains('on'))));
  const porgy2 = await catchPorgy();
  say('두 번째 감성돔부터는 어둡게 하지 않는다', porgy2.ok && porgy2.fish === 'porgy' && !porgy2.landing?.rareFirst && !porgy2.dim && !porgy2.card, JSON.stringify(porgy2));
  say('두 번째부터는 불꽃이 없고, 등급 색과 글자는 그대로 나온다',
    porgy2.after.fireworks === 1 && porgy2.leap.flying === 0 && porgy2.leap.burst === 0 && porgy2.after.tier === '2' && porgy2.after.grade === '아주 드묾' && porgy2.after.shake, JSON.stringify({ after: porgy2.after, leap: porgy2.leap }));
  await page.waitForFunction(() => window.__game.fishing.phase === 'idle', null, { timeout: 15000, polling: 200 }).catch(() => {});

  // 7) 넓힌 바깥: 둘레의 나무 곁까지 걸어가고, 줄기는 지나가지 못한다 (2026-11-22 사용자 결정)
  // 좁은 휴대폰 화면에서도 나무가 화면 안에 들어오게, 캐릭터와 나무 사이를 본다
  await g(() => { window.__game.character.teleport(-1.5, 21); window.__game.view.snapFocus(-4, 22); });
  await g(() => {
    // 걷는 동안 나무줄기 (-6.5, 23.5) 에 가장 가까웠던 거리를 잰다
    window.__trunk = { min: Infinity };
    const step = () => {
      const p = window.__game.character.pos;
      window.__trunk.min = Math.min(window.__trunk.min, Math.hypot(p.x + 6.5, p.z - 23.5));
      if (!window.__trunk.done) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await groundTap(-6.5, 23.2);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 15000, polling: 200 }).catch(() => {});
  const trunk = await g(() => { window.__trunk.done = true; const p = window.__game.character.pos; const q = window.__game.view.screenPoint(-6.5, 23.2); return { min: window.__trunk.min, end: Math.hypot(p.x + 6.5, p.z - 23.5), p: { ...p }, screen: { x: Math.round(q.x), y: Math.round(q.y), w: innerWidth } }; });
  say('마당 둘레 밖의 나무 곁까지 걸어간다', trunk.end < 1.6, JSON.stringify(trunk));
  say('나무줄기는 지나가지 못한다', trunk.min > 0.5 + 0.34 - 0.06, JSON.stringify(trunk));
  await frames(20);
  const see = await g(() => window.__game.view.trees.find((t) => t.x === -6.5 && t.z === 23.5)?.see);
  const others = await g(() => Math.min(...window.__game.view.trees.filter((t) => !(t.x === -6.5 && t.z === 23.5)).map((t) => t.see)));
  say('나무 뒤에 서면 그 나무의 잎이 비쳐 캐릭터가 보인다', see < 0.6 && others > 0.95, JSON.stringify({ see, others }));
  await page.screenshot({ path: `${out}-5-tree.png` });

  // 8) 집은 바뀌지 않고, 낚시 기록은 2판으로 저장되며, 바닷가에서 새로 고쳐도 그 자리에서 시작한다
  say('바다 낚시는 집의 상태를 바꾸지 않는다', (await g(() => JSON.stringify(window.__game.store.state))) === houseBefore);
  const saved = await g(() => JSON.parse(localStorage.getItem('house-lab-web:fishing')));
  say('낚시 기록은 2판으로 저장된다', saved.version === 2 && saved.log.goby?.count === 1, JSON.stringify(saved));
  await g(() => { window.__game.character.teleport(20.5, 29); window.__game.saveNow(); });
  await page.reload();
  await ready();
  p = await pos();
  say('바닷가에서 새로 고쳐도 그 자리에서 시작한다', Math.abs(p.x - 20.5) < 0.01 && Math.abs(p.z - 29) < 0.01, JSON.stringify(p));
  say('새로 고쳐도 바다 물고기 기록이 남는다', (await g(() => window.__game.fishing.store.state.log.goby?.count)) === 1);
  say('작은 휴대폰 화면에서 가로 넘침이 없다', await g(() => document.documentElement.scrollWidth <= innerWidth));
  say('새로 고친 뒤 낚시는 쉬는 상태로 시작한다', (await phase()) === 'idle');
}
