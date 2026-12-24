// 캔버스에 그린 화면(2026-12-24 사용자 결정 "모두 캔버스"). 보이는 것이 캔버스의 그림인지, 누르는 자리와 그림이 같은지 본다.
//   TOUCH=1 node tools/shot.mjs / shots/canvas-ui 390 844 test/canvas-ui.mjs
export default async function canvasUI(page, { logs }) {
  let failed = 0;
  const say = (name, ok, info = '') => { if (!ok) failed++; console.log(`${ok ? '통과' : '실패'}  ${name}`, typeof info === 'string' ? info : JSON.stringify(info)); };
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  await frames(6);
  // 요소가 차지한 자리에 캔버스가 칠한 몫(0~1)과, 요소 자신과 그 위의 투명한 정도
  const drawn = (sel) => g((sel) => {
    const el = document.querySelector(sel), r = el.getBoundingClientRect(), c = document.getElementById('ui-canvas'), k = c.width / innerWidth, d = c.getContext('2d').getImageData(Math.round(r.left * k), Math.round(r.top * k), Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k))).data;
    let n = 0, dark = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 200) { n++; if (d[i - 3] + d[i - 2] + d[i - 1] < 330) dark++; } }
    let see = 1; for (let e = el; e; e = e.parentElement) see *= Number(getComputedStyle(e).opacity);
    return { fill: +(n / (d.length / 4)).toFixed(2), dark: +(dark / (d.length / 4)).toFixed(3), see, w: Math.round(r.width), h: Math.round(r.height) };
  }, sel);
  const painted = (d) => d.fill > 0.6 && d.dark > 0.005 && d.see === 0;

  for (const [sel, name] of [['#place-toggle', '있는 곳 간판'], ['#menu-toggle', '메뉴 단추'], ['#cam-left', '카메라 단추'], ['#mode-build', '꾸미기 단추'], ['#fish-log', '수첩 단추']]) { const d = await drawn(sel); say(`캔버스가 그리고 HTML 은 보이지 않는다: ${name}`, painted(d), d); }
  const idle = await g(async () => { const c = document.getElementById('ui-canvas'), ctx = c.getContext('2d'), real = ctx.clearRect; let n = 0; ctx.clearRect = function (...a) { n++; return real.apply(this, a); }; const runs = [];
    for (let i = 0; i < 5 && runs.at(-1) !== 0; i++) { n = 0; await new Promise((r) => setTimeout(r, 500)); runs.push(n); } ctx.clearRect = real; return runs; });
  say('바뀐 것이 없으면 다시 그리지 않는다', idle.at(-1) === 0, `500ms 마다 그린 수 ${idle}`); // 막 열린 때에는 글꼴처럼 늦게 오는 변화가 한 번쯤 있다. 변화가 없는 구간에서는 한 번도 그리지 않아야 한다

  // 글자가 그 요소의 자리 안에 그려지는지: fillText 를 받아 적고 한 번 다시 그리게 한다
  const written = (sels) => g(async (sels) => {
    const ctx = document.getElementById('ui-canvas').getContext('2d'), k = ctx.canvas.width / innerWidth; let got = [];
    ctx.clearRect = function (...a) { got = []; return CanvasRenderingContext2D.prototype.clearRect.apply(this, a); }; // 마지막 한 번만 본다
    ctx.fillText = function (t, x, y) { const m = this.getTransform(); got.push({ t, x: (m.a * x + m.e) / k, y: (m.d * y + m.f) / k }); return CanvasRenderingContext2D.prototype.fillText.call(this, t, x, y); };
    document.querySelector('.overlay').dataset.look = Math.random(); await new Promise((r) => { let n = 4; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }); delete ctx.fillText; delete ctx.clearRect;
    return sels.map((s) => { const el = document.querySelector(s), r = el.getBoundingClientRect(), want = el.textContent.replace(/\s/g, ''); const inside = got.filter((l) => l.x >= r.left - 1 && l.x <= r.right && l.y >= r.top && l.y <= r.bottom + 1).map((l) => l.t).join('').replace(/\s/g, ''); return { s, want, inside }; });
  }, sels);
  const labels = await written(['#place-toggle', '#mode-build', '#fish-log', '#hint']);
  say('글자가 그 단추의 자리 안에 빠짐없이 그려진다', labels.every((l) => l.want && l.inside === l.want), labels.filter((l) => l.inside !== l.want));

  await page.locator('#menu-toggle').tap(); await frames(6);
  const tiles = await written(['#share-house', '#online-action', '#sound', '#help-toggle']); say('메뉴 타일의 글자도 제자리에 그려진다', tiles.every((l) => l.want && l.inside === l.want), tiles.filter((l) => l.inside !== l.want));
  const menu = await g(() => [...document.querySelectorAll('#menu > button')].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent, h: r.height, w: r.width, ok: r.left >= 0 && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1 }; }));
  say('메뉴는 그림 타일이고 모두 누를 크기이며 글이 넘치지 않는다', menu.length >= 10 && menu.every((b) => b.h >= 60 && b.w >= 60 && b.ok), menu.filter((b) => !b.ok || b.w < 60));
  say('메뉴 판과 타일을 캔버스가 그린다', painted(await drawn('#menu')) && painted(await drawn('#sound')));
  await page.locator('#menu-toggle').tap(); await frames(6);
  say('닫으면 그림도 지워진다', await g(() => { const c = document.getElementById('ui-canvas'), k = c.width / innerWidth, d = c.getContext('2d').getImageData(Math.round(innerWidth * 0.6 * k), Math.round(150 * k), 20, 20).data; return d.every((v) => v === 0); }));

  // 수첩과 이야기 창(브라우저의 dialog 는 맨 위 층에 뜬다. 투명해야 아래의 캔버스가 보인다)
  await page.locator('#fish-log').tap(); await frames(6);
  say('수첩을 캔버스가 그린다', painted(await drawn('#fish-layer .share-panel')) && painted(await drawn('#log-tab-gather')));
  const rubbed = await g(() => { const s = document.querySelector('#fish-layer .share-panel'); return getComputedStyle(s).display !== 'none' && s.getAttribute('role') !== 'presentation'; });
  say('화면을 읽어 주는 기능이 읽을 글은 HTML 에 그대로 있다', rubbed && (await page.getByRole('button', { name: '닫기', exact: true }).count()) >= 1);
  await page.locator('#fish-close').tap();
  await g(() => { const G = window.__game, p = G.neighbors.people[0].pos; G.character.setPlace('yard', p.x + 1.3, p.z, 0); G.view.snapFocus(p.x, p.z); }); await page.waitForFunction(() => window.__game.neighbors.people[0].shown); await frames(4);
  await g(() => window.__game.neighbors.visit(window.__game.neighbors.people[0].who)); await page.waitForSelector('#village-life-panel[open]'); await frames(6);
  const talk = await drawn('#village-life-panel'); say('이야기 창을 캔버스가 그린다', painted(talk), talk);
  const tag = await g(() => { const t = [...document.querySelectorAll('#friend-tags > *')].find((e) => !e.hidden); if (!t) return null; const r = t.getBoundingClientRect(), c = document.getElementById('tag-canvas'), k = c.width / innerWidth, d = c.getContext('2d').getImageData(Math.round((r.left + r.width / 2) * k), Math.round((r.top + 3) * k), 1, 1).data; return { a: d[3], text: t.textContent }; });
  say('머리 위 이름표도 캔버스가 그린다', tag?.a > 200, tag);
  for (let i = 0; i < 6 && await g(() => document.getElementById('village-life-panel').hasAttribute('data-speaking')); i++) { await page.waitForTimeout(380); await page.locator('.talk-next').tap(); }
  await page.waitForTimeout(350); await page.locator('.life-close').tap(); await frames(4);

  // 꾸미기 목록을 옆으로 넘기면 그림도 따라간다
  await page.locator('#mode-build').tap(); await frames(6); const at = () => g(() => { const r = document.getElementById('tool-chair').getBoundingClientRect(); return r.left; });
  // 의자 단추의 그림을 떠 두고, 넘긴 뒤 옮겨 간 자리의 그림과 같은지 본다(다시 그리지 않으면 다르다)
  const snap = () => g(() => { const r = document.getElementById('tool-chair').getBoundingClientRect(), c = document.getElementById('ui-canvas'), k = c.width / innerWidth, d = c.getContext('2d').getImageData(Math.round((r.left + 8) * k), Math.round((r.top + 6) * k), Math.round((r.width - 16) * k), Math.round((r.height - 12) * k)).data; return Array.from(d); });
  const same = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < 40) n++; return +(n / (a.length / 4)).toFixed(3); };
  await g(() => { document.getElementById('tool-chair').scrollIntoView({ inline: 'end' }); document.getElementById('tools').scrollLeft = 20; }); await frames(6);
  const x0 = await at(), before = await snap(); await g(() => { document.getElementById('tools').scrollLeft += 24; }); await frames(6);
  const moved = x0 - (await at()), alike = same(before, await snap()); say('꾸미기 목록을 넘기면 그림이 누르는 자리를 따라간다', Math.abs(moved - 24) < 2 && alike > 0.97, { moved, alike });
  // 안전 영역(위아래 여백)이 있어도 그림이 누르는 자리에 있다. index.html 의 :root 가 여백을 준다
  await page.locator('#mode-walk').tap(); await g(() => { document.documentElement.style.padding = '47px 0 34px'; }); await page.waitForTimeout(400);
  const safe = await written(['#place-toggle', '#mode-build', '#fish-log']); const sq = await g(() => { const c = document.getElementById('ui-canvas'), r = c.getBoundingClientRect(); return Math.abs(c.width / r.width - c.height / r.height) < 0.01; });
  say('화면 위아래에 여백이 있어도 글자가 누르는 자리 안에 있다', sq && safe.every((l) => l.inside === l.want), safe);
  const hit = await g(() => { const r = document.getElementById('menu-toggle').getBoundingClientRect(), c = document.getElementById('ui-canvas'), k = c.width / innerWidth, at = c.getBoundingClientRect(), y = r.top + r.height / 2 - at.top, x = r.left + r.width / 2 - at.left, px = (dy) => c.getContext('2d').getImageData(Math.round(x * k), Math.round((y + dy) * k), 1, 1).data[3]; return [px(-r.height / 2 - 6), px(0), px(r.height / 2 + 12)]; });
  say('둥근 단추의 그림 가운데가 누르는 자리의 가운데다', hit[1] > 200 && hit[0] < 60 && hit[2] < 60, hit);
  await g(() => { document.documentElement.style.padding = ''; }); await page.waitForTimeout(300);
  // 접힌 이야기는 그리지 않고, 펼치면 그린다
  const fold = async (open) => { await g((open) => { let d = document.getElementById('fold-test'); if (!d) { d = document.createElement('details'); d.id = 'fold-test'; d.innerHTML = '<summary>제목</summary><p>속의 글</p>'; document.querySelector('#fish-layer .share-panel').prepend(d); } d.open = open; }, open); await frames(4); return (await written(['#fish-layer .share-panel h2'])).length && g(async () => { const ctx = document.getElementById('ui-canvas').getContext('2d'); let seen = ''; ctx.fillText = function (t, x, y) { seen += t; return CanvasRenderingContext2D.prototype.fillText.call(this, t, x, y); }; document.querySelector('.overlay').dataset.look = Math.random(); await new Promise((r) => { let n = 4; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }); delete ctx.fillText; return seen; }); };
  await page.locator('#fish-log').tap(); const shut = await fold(false), wideOpen = await fold(true); await g(() => document.getElementById('fold-test').remove()); await page.locator('#fish-close').tap(); await page.locator('#mode-build').tap();
  say('접힌 이야기는 제목만, 펼치면 속까지 그린다', shut.includes('제목') && !shut.includes('속의 글') && wideOpen.includes('속의 글'));
  // 화면 크기가 바뀌어도 맞는다
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500);
  const wide = await g(() => { const c = document.getElementById('ui-canvas'); return Math.abs(c.width / c.height - innerWidth / innerHeight) < 0.01; }); say('휴대폰을 눕혀도 캔버스가 화면에 맞고 단추가 그려진다', wide && painted(await drawn('#mode-walk')));
  // 그리다가 오류가 나면 HTML 화면으로 되돌아가고 게임은 이어진다
  const back = await g(async () => {
    const c = document.getElementById('ui-canvas'); c.getContext('2d').fillText = () => { throw new Error('시험'); }; document.getElementById('mode-walk').click();
    await new Promise((r) => { let n = 8; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); });
    return { plain: !document.body.classList.contains('canvas-ui'), see: getComputedStyle(document.querySelector('.overlay')).opacity, hidden: getComputedStyle(c).display === 'none' && getComputedStyle(document.getElementById('tag-canvas')).display === 'none', running: window.__game.input.state.mode };
  });
  say('그리지 못하면 HTML 화면이 보이고 게임은 멈추지 않는다', back.plain && back.see === '1' && back.hidden && back.running === 'walk', back);
  const errors = logs.filter((l) => /^\[pageerror\]/.test(l)); say('오류가 없다', errors.length === 0, errors.join(' | '));
  if (failed) process.exitCode = 1;
}
