// 따라 치기: 곡 고르기, 내려오는 음을 보고 누르기(쉬움·보통), 판정과 점수와 연속, 끊긴 연주, 기록, 그만두기, 화면이 가려졌을 때. 흉내 낸 터치이며 실제 휴대폰의 소리와 박자는 따로 봐야 한다
export default async function follow(page, { out, logs }) {
  const say = (name, ok, more) => logs.push(`${ok ? '통과  ' : '실패  '}${name}${more === undefined ? '' : ` ${JSON.stringify(more)}`}`), g = (fn, arg) => page.evaluate(fn, arg);
  const ready = () => page.waitForFunction(() => window.__ready === true), base = new URL('/music.html', page.url()).href;
  // 화면의 시계를 보고 맞는 때에 진짜 pointerdown 을 낸다. skip: 누르지 않을 자리, where: 어디를 누를지
  const perform = (skip, where) => g(([skip, where]) => new Promise((done) => {
    const f = window.__music.follow, hit = new Set(), go = () => {
      const d = f.debug; if (!d) { done([...hit]); return; }
      d.chart.forEach((b, i) => { if (hit.has(i) || skip.includes(i) || d.t < b.at) return; hit.add(i);
        const el = document.getElementById(where === 'keys' ? `note-${b.n}` : where === 'wrong' ? `note-${(b.n + 4) % 8}` : 'lanes'), key = document.getElementById(`note-${where === 'left' ? 0 : b.n}`).getBoundingClientRect(), r = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX: key.left + key.width / 2, clientY: r.top + r.height / 2 })); });
      requestAnimationFrame(go);
    }; go();
  }), [skip, where]);
  const text = (id) => page.locator(id).textContent(), best = () => g(() => JSON.parse(localStorage.getItem('maeul:follow') || '{}').best || {});
  // 화면에 적힌 판정의 수와 가장 긴 연속으로 점수와 등급을 다시 셈해 견준다. 누른 때는 기계의 빠르기에 따라 달라진다
  const adds = (x) => { const [exact, good, close, miss, chain] = x.count.match(/\d+/g).map(Number), n = exact + good + close + miss; return x.score === Math.round((9000 * (exact + good * 0.7 + close * 0.4) + 1000 * chain) / n) && x.grade === (x.score >= 9500 ? 'S' : x.score >= 8500 ? 'A' : x.score >= 7000 ? 'B' : 'C'); };
  const told = async () => { const grade = await page.locator('#result-grade').isVisible() ? await text('#result-grade') : null, said = await text('#result-text'); return { grade, text: said, score: Number(said.replace(/[^0-9]/g, '')) || 0, count: await text('#result-count'), best: await text('#result-best') }; };

  await page.addInitScript(() => { const Real = window.AudioContext; window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__context = this; } }; });
  say('처음 열면 따라 칠 곡을 고른다', await page.locator('#follow-layer').isVisible() && await page.locator('.tune').count() === 4);
  const small = await g(() => [...document.querySelectorAll('#follow-layer button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length); say('고르는 단추가 손가락으로 누를 만하다', small === 0, small);
  const overflow = await g(() => [...document.querySelectorAll('.tune')].some((r) => [...r.querySelectorAll('*')].some((e) => { const a = e.getBoundingClientRect(), b = r.getBoundingClientRect(); return a.right > b.right + 1 || a.left < b.left - 1; }))); say('곡의 줄 밖으로 넘치지 않는다', !overflow);
  await page.waitForTimeout(400); await page.screenshot({ path: `${out}-pick.png` });

  // 보통: 진짜 손가락으로 시작한다
  await page.tap('#mode-full'); say('고른 어려움이 켜져 보인다', await page.locator('#mode-full').getAttribute('aria-pressed') === 'true'); await page.getByRole('button', { name: '꽃길 치기' }).tap(); await page.waitForFunction(() => window.__music.follow.active);
  const lay = await g(() => { const k = [...document.querySelectorAll('.key')].map((b) => b.getBoundingClientRect()), l = document.getElementById('lanes').getBoundingClientRect(), s = document.getElementById('follow-stop').getBoundingClientRect(); return { row: new Set(k.map((r) => Math.round(r.top))).size, w: Math.min(...k.map((r) => r.width)), h: Math.min(...k.map((r) => r.height)), lanes: l.height, over: l.bottom <= k[0].top + 1, fits: Math.max(s.bottom, ...k.map((r) => r.bottom)) <= innerHeight && document.documentElement.scrollWidth <= innerWidth }; });
  say('건반 여덟이 한 줄로 서고 그 위로 음이 내려올 자리가 있다', lay.row === 1 && lay.w >= 42 && lay.h >= 44 && lay.lanes >= 120 && lay.over && lay.fits, lay);
  // 화면이 바뀐 뒤 캔버스가 다시 그려질 때까지 기다린다(느린 기계)
  const bars = () => g(() => { const c = document.querySelector('.ui-canvas'), s = c.width / c.clientWidth; return [...document.querySelectorAll('.key')].map((b) => { const r = b.getBoundingClientRect(), p = c.getContext('2d').getImageData(Math.round((r.left + r.width / 2) * s), Math.round(r.top * s), 1, Math.round(r.height * s)).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.min(p[i], p[i + 1], p[i + 2]) > 205) n = i / 4; return Math.round(n / s); }); }), long = (m) => m.every((h, i) => h > 25 && (!i || h < m[i - 1])); let metal = await bars(); for (let i = 0; i < 40 && !long(metal); i++) { await page.waitForTimeout(100); metal = await bars(); }
  say('건반이 쇠막대로 그려지고 낮은 음일수록 길다', long(metal), metal); say('건반의 이름은 읽어 주는 기능에 남는다', await page.locator('#note-0').getAttribute('aria-label') !== null || /도/.test(await text('#note-0')));
  say('녹음과 재생은 감춘다', await page.locator('#record').isHidden() && await page.locator('#play').isHidden());
  // 첫 음이 가는 자리에 노란 음이 그려지고, 시간이 지난 만큼 아래로 내려간다. 느린 기계에서도 맞게 게임의 시계로 잰다
  const seen = await g(() => new Promise((done) => {
    const c = document.querySelector('.ui-canvas'), k = document.getElementById('note-2').getBoundingClientRect(), l = document.getElementById('lanes').getBoundingClientRect(), s = c.width / c.clientWidth, x = Math.round((k.left + k.width / 2) * s), all = [];
    const low = () => { const p = c.getContext('2d').getImageData(x, 0, 1, Math.round((l.bottom - 34) * s)).data; let y = -1; for (let i = 0; i < p.length / 4; i++) if (p[i * 4] > 250 && Math.abs(p[i * 4 + 1] - 217) < 8 && Math.abs(p[i * 4 + 2] - 128) < 12) y = i / s; return y; };
    const look = () => { const t = window.__music.follow.debug.t; if (t > 1000) all.push([Math.round(t), Math.round(low())]); if (t < 2100 || all.length < 2) requestAnimationFrame(look); else done([all[0], all.at(-1), l.height]); }; look();
  })), pace = (seen[1][1] - seen[0][1]) / (seen[1][0] - seen[0][0]), want = (seen[2] - 6) / 1800; say('음이 그려지고 시간만큼 아래로 내려온다', seen[0][1] > 0 && seen[1][0] - seen[0][0] > 200 && seen[1][1] > seen[0][1] && Math.abs(pace - want) * (seen[1][0] - seen[0][0]) < want * 250 /* 그린 것은 많아야 한두 화면 전의 것이다 */, { seen, pace, want });
  await page.screenshot({ path: `${out}-lanes.png` });
  await page.waitForFunction(() => { const d = window.__music.follow.debug; return d.t > d.chart[0].at + 300; }, null, { timeout: 15000 }); say('누르지 않으면 울리지 않고 놓친 것으로 세며 기운이 준다', await g(() => { const d = window.__music.follow.debug; return window.__music.audio.played === 0 && d.last?.id === 'miss' && d.gauge < 100 && d.gauge > 0 && d.score === 0; }), await g(() => { const { last, gauge, score } = window.__music.follow.debug || {}; return { last, gauge, score }; }));
  await page.tap('#follow-stop'); say('그만두면 자유 연주로 돌아온다', !(await g(() => window.__music.follow.active)) && await page.locator('#record').isVisible() && await page.locator('#result-layer').isHidden() && Object.keys(await best()).length === 0);
  await page.tap('#note-0'); await page.waitForFunction(() => window.__music.audio.played === 1); say('그만둔 뒤 건반은 그대로 울린다', true);

  // 친구의 곡을 보통으로
  const song = { title: '친구의 노래', notes: [[0, 4], [600, 2], [800, 3], [1400, 7], [2000, 0]], createdAt: 1 }, link = await g(async (s) => (await import('/src/music-state.js')).musicLink(s, location.href), song);
  const visit = async (n) => { await page.goto(`${base}?n=${n}${link.slice(link.indexOf('#'))}`); await ready(); await page.locator('#listen-layer').waitFor(); };
  await visit(1); say('공유 주소로 오면 고르는 창이 가리지 않는다', await page.locator('#follow-layer').isHidden());
  await page.tap('#follow-friend'); await page.waitForFunction(() => window.__music.follow.active); await perform([], 'left'); const first = await told(); say('등급과 점수를 읽어 준다', await text('#status') === `등급 ${first.grade}, ${first.text}` && await g(() => document.querySelector('#result-layer [role=dialog]').getAttribute('aria-describedby').split(' ').every((id) => document.getElementById(id)))); say('쉬움은 아무 데나 눌러도 맞고 등급과 점수가 나온다', /놓침 0\n가장 긴 연속 4$/.test(first.count) && adds(first) && first.best === '', first);
  say('붙여 둔 음까지 다섯 음이 울린다', await g(() => window.__music.audio.played) === 5, await g(() => window.__music.audio.played)); await page.waitForTimeout(300); await page.screenshot({ path: `${out}-result.png` });
  await page.tap('#follow-other'); await page.tap('#mode-full'); const names = await page.locator('.tune strong').allTextContents(); say('친구의 곡도 고를 수 있다', names.length === 5 && names[4] === '친구의 노래', names);
  await page.getByRole('button', { name: '친구의 노래 치기' }).tap(); await page.waitForFunction(() => window.__music.follow.active); await perform([1], 'keys'); const four = await told(); say('놓치면 연속이 끊기고 점수가 준다', /놓침 1\n가장 긴 연속 [23]$/.test(four.count) && adds(four) && four.score <= 7800, four);
  await page.tap('#follow-again'); await page.waitForFunction(() => window.__music.follow.active); await perform([], 'wrong'); const out0 = await told(), kept0 = Object.values(await best())[0]; say('다른 건반만 누르면 연주가 끊기고 기록하지 않는다', out0.text === '연주가 끊겼습니다' && out0.grade === null && kept0.full.score === four.score, [out0, kept0]); await page.waitForTimeout(700); await page.screenshot({ path: `${out}-fail.png` });
  // 끊기는 순간에도 누르고 있던 손가락이 막 뜬 창의 단추를 누르지 않는다
  await page.tap('#follow-again'); await page.waitForFunction(() => window.__music.follow.active); const spot = await g(async () => { const f = window.__music.follow; f.debug.chart; return new Promise((done) => { const go = () => { if (f.active) { requestAnimationFrame(go); return; } const r = document.getElementById('follow-again').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y); done({ early: !!e?.closest('button, .key'), status: document.getElementById('status').textContent }); }; go(); }); });
  await page.waitForTimeout(700); say('막 뜬 결과 창은 잠깐 누름을 받지 않고, 곧 다시 치기로 초점이 간다', !spot.early && await g(() => document.activeElement?.id === 'follow-again' && !window.__music.follow.active), spot);

  await page.tap('#follow-again'); await page.waitForFunction(() => window.__music.follow.active); await perform([], 'column'); const five = await told(); say('내려오는 자리를 눌러도 되고, 더 잘 치면 새 기록이라고 알린다', /놓침 0\n가장 긴 연속 5$/.test(five.count) && adds(five) && five.best === (five.score > four.score ? '새 기록입니다' : `가장 좋은 점수 ${four.text}`), five);
  const kept = Object.values(await best()); say('쉬움과 보통의 가장 잘 친 것을 따로 남긴다', kept.length === 1 && kept[0].easy.hit === 4 && kept[0].easy.score === first.score && kept[0].full.hit === 5 && kept[0].full.score === Math.max(four.score, five.score), kept);
  await visit(2); await page.tap('#close-listen'); await page.tap('#follow'); await page.tap('#mode-full'); say('다시 와도 기록이 보인다', (await page.locator('.tune-name span').allTextContents())[4] === (five.score > four.score ? `${five.grade} · ${five.text}` : `${four.grade} · ${four.text}`), await page.locator('.tune-name span').allTextContents());

  // 진짜 탭 한 번은 한 번만 울린다. 소리가 멎어 있었어도 그렇다
  const played = () => g(() => window.__music.audio.played), one = async (id) => { const n = await played(); await page.tap(id); await page.waitForTimeout(500); return (await played()) - n; };
  // 누르지 않는 동안 기운이 다해 끝날 수 있으므로(느린 기계) 확인마다 새로 시작한다. 첫 음 앞의 셋을 세는 동안에는 헛쳐도 괜찮다
  const fresh = async () => { await g(() => { if (window.__music.follow.active) document.getElementById('follow-stop').click(); }); if (await page.locator('#result-layer').isVisible()) { await page.waitForTimeout(700); await page.tap('#close-result'); } if (await page.locator('#follow-layer').isHidden()) await page.tap('#follow'); await page.getByRole('button', { name: '눈 내리는 지붕 치기' }).tap(); await page.waitForFunction(() => window.__music.follow.active); };
  await fresh(); say('탭 한 번에 한 번 울린다', await one('#lanes') === 1 && await one('#note-0') === 1);
  await g(() => window.__music.audio.unlock()); await fresh(); await g(() => window.__context.suspend()); const quiet = await one('#note-0'); await fresh(); await g(() => window.__context.suspend()); say('소리가 멎어 있었어도 한 번만 울린다', quiet === 1 && await one('#lanes') === 1, quiet);
  // 화면이 0.6초 멎은 바로 뒤에 맞혀도 음이 계속 보인다
  await fresh(); await g(() => new Promise((done) => { const f = window.__music.follow, go = () => { const d = f.debug; if (!d) { done(); return; } const b = d.chart.find((x, i) => !d.lit.includes(i) && x.at > d.t); if (b.at - d.t > 40) { requestAnimationFrame(go); return; } const until = performance.now() + 600; while (performance.now() < until); document.getElementById(`note-${b.n}`).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch' })); done(); }; go(); }));
  await page.waitForTimeout(500); say('화면이 멎었다 돌아와도 음이 계속 보인다', await g(() => document.body.classList.contains('canvas-ui') && !!document.querySelector('.ui-canvas') && window.__music.follow.debug.lit.length > 0));
  await fresh(); await page.tap('#follow-stop'); say('그만두면 초점이 따라 치기 단추로 간다', await g(() => document.activeElement?.id) === 'follow');
  // 소리를 여는 동안 다른 일을 고르면 뒤늦게 끼어들지 않고, 소리가 끝내 열리지 않아도 시작한다
  await g(() => { window.__resume = window.__context.resume; window.__context.resume = () => new Promise(() => {}); return window.__context.suspend(); });
  // 소리를 기다리는 0.5초 안에 이어 누른다
  await page.tap('#follow'); await g(() => { document.querySelector('.tune .primary').click(); document.getElementById('close-follow').click(); document.getElementById('record').click(); }); await page.waitForTimeout(800); say('녹음을 시작했으면 뒤늦게 끼어들지 않는다', await g(() => window.__music.recording && !window.__music.follow.active));
  await page.tap('#record'); await page.tap('#follow'); await page.getByRole('button', { name: '꽃길 치기' }).tap(); await page.waitForFunction(() => window.__music.follow.active, null, { timeout: 3000 }); say('소리가 열리지 않아도 시작한다', true);
  await page.tap('#follow-stop'); await g(() => { window.__context.resume = window.__resume; }); await page.tap('#follow'); await page.tap('#mode-full');

  // 화면이 가려지면 멈춘다
  await page.getByRole('button', { name: '달마중 치기' }).tap(); await page.waitForFunction(() => window.__music.follow.active);
  await g(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); say('화면이 가려지면 멈추고 기록하지 않는다', !(await g(() => window.__music.follow.active)) && Object.keys(await best()).length === 1);
  // 저장하지 않은 녹음은 묻고 나서 지운다
  await page.tap('#record'); await page.tap('#note-3'); await page.tap('#record'); await page.tap('#follow'); await page.tap('.ask-no'); say('저장하지 않은 녹음을 말없이 지우지 않는다', await g(() => !!window.__music.draft) && await page.locator('#follow-layer').isHidden());
  await page.tap('#follow'); await page.tap('.ask-yes'); await page.locator('#follow-layer').waitFor(); say('지우겠다고 하면 곡을 고른다', !(await g(() => window.__music.draft)) && await page.locator('#follow-layer').isVisible());
  await page.getByRole('button', { name: '달마중 듣기' }).tap(); await page.waitForFunction(() => window.__music.playing && window.__music.audio.played > 0); say('치기 전에 들어 볼 수 있다', await page.locator('#follow-layer').isHidden());
  await page.tap('#play'); say('듣기를 멈추면 목록으로 돌아온다', await page.locator('#follow-layer').isVisible() && !(await g(() => window.__music.playing)));
  await page.getByRole('button', { name: '달마중 듣기' }).tap(); await page.waitForFunction(() => window.__music.playing); await page.tap('#note-3'); say('듣다가 건반을 누르면 곡이 멈추고 멈췄다고 적는다', !(await g(() => window.__music.playing)) && await page.locator('#follow-layer').isHidden() && !/재생 중/.test(await page.textContent('#status')), await page.textContent('#status'));
}
