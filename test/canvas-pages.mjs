// 남은 창과 딸린 화면도 캔버스에 그려지는지 본다(2026-12-24, src/page-canvas.js). 한 파일로 게임 화면, 쉼터 체험, 작은 연주를 차례로 연다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/canvas-pages.mjs
export default async function canvasPages(page, { out }) {
  let passed = 0, failed = 0;
  const say = (name, ok, more = '') => { ok ? passed++ : failed++; console.log(`${ok ? '통과' : '실패'}  ${name} ${ok ? '' : JSON.stringify(more)}`); };
  const g = (f, a) => page.evaluate(f, a);
  // 화면을 덮은 캔버스가 요소의 자리에 무엇을 그렸는지. 글: 자리 안에 적힌 글. 구멍: 입력칸의 가운데가 비어 있는가
  // 명암: 글이 놓인 자리의 화소에서 바탕(가장 많은 빛깔)과 글(바탕과 가장 다른 빛깔)의 명암비. 3 이 안 되면 읽기 어렵다
  const look = (sels, page2 = false) => g(async ([sels, page2]) => {
    // 위쪽 줄(#app > header, #notice)은 아래에 깐 캔버스(19)에 따로 그린다(2026-12-26). 고른 첫 것으로 어느 캔버스인지 정한다
    const all = [...document.querySelectorAll('canvas.ui-canvas')], low = all.find((c) => c.style.zIndex === '19'), canvas = low && document.querySelector(sels[0]).closest('#app > header, #notice') ? low : all.find((c) => (page2 ? c.style.zIndex === '20' : c.id === 'ui-canvas' || c.style.zIndex === '20')), ctx = canvas.getContext('2d'); let got = [];
    const proto = CanvasRenderingContext2D.prototype; let base = canvas.getBoundingClientRect(); // 창이 뜨면 캔버스의 높이가 달라지므로 그릴 때마다 다시 읽는다
    ctx.clearRect = function (...a) { if (a[0] === 0 && a[1] === 0) got = []; return proto.clearRect.apply(this, a); };
    ctx.fillText = function (t, x, y) { base = canvas.getBoundingClientRect(); const m = ctx.getTransform(), k = canvas.width / base.width; got.push([t, (m.a * x + m.e) / k + base.left, (m.d * y + m.f) / k + base.top]); return proto.fillText.apply(this, [t, x, y]); };
    document.body.dataset.look = String(Math.random());
    await new Promise((r) => { let n = 5; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }); delete ctx.fillText; delete ctx.clearRect;
    const squash = (t) => t.replace(/\s/g, ''), light = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const contrast = (e) => {
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; do n = w.nextNode(); while (n && !n.data.trim()); if (!n) return 0;
      const range = document.createRange(); range.selectNodeContents(n); const r = range.getBoundingClientRect(), k = canvas.width / base.width, d = ctx.getImageData(Math.round((r.left - base.left) * k), Math.round((r.top - base.top) * k), Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k))).data, seen = new Map();
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 250) continue; const key = `${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`; seen.set(key, (seen.get(key) || 0) + 1); }
      const list = [...seen].sort((a, b) => b[1] - a[1]); if (!list.length) return 0; const rgb = (key) => key.split(',').map((v) => v * 8 + 4), back = light(rgb(list[0][0])), least = d.length / 4 * 0.004;
      return Math.round(Math.max(...list.filter(([, c]) => c >= least).map(([key]) => { const l = light(rgb(key)); return (Math.max(l, back) + 0.05) / (Math.min(l, back) + 0.05); })) * 10) / 10;
    };
    return sels.map((s) => {
      const e = document.querySelector(s), r = e.getBoundingClientRect(), k = canvas.width / base.width;
      if (/INPUT|TEXTAREA/.test(e.tagName)) { const at = (x, y) => ctx.getImageData(Math.round((x - base.left) * k), Math.round((y - base.top) * k), 1, 1).data[3]; return { s, ok: at(r.left + r.width / 2, r.top + r.height / 2) === 0 && at(r.left - 5, r.top + r.height / 2) > 200 && getComputedStyle(e).filter === 'none' }; }
      const inside = got.filter(([, x, y]) => x >= r.left - 1 && x <= r.right && y >= r.top && y <= r.bottom + 1).map(([t]) => t).join('');
      // 창 뒤에 먼저 그린 글이 자리에 걸릴 수 있어 끝(나중에 그린 것)을 본다
      const want = squash(e.textContent), ratio = contrast(e); return { s, ok: !!want && squash(inside).endsWith(want) && r.width > 0 && ratio >= 3, inside, want, 명암: ratio };
    });
  }, [sels, page2]);
  const check = async (name, sels, page2) => { await page.waitForTimeout(250); const all = []; for (const s of sels) { await g((s) => document.querySelector(s).scrollIntoView({ block: 'nearest' }), s); all.push(...await look([s], page2)); if (await g(() => ['#app', '#stage', 'body'].some((q) => (document.querySelector(q)?.scrollTop || 0) > 0))) all.push({ s, ok: false, why: '손가락으로 밀 수 없는 상자가 밀렸다' }); } say(name, all.every((x) => x.ok), all.filter((x) => !x.ok)); };
  // HTML 이 사람 눈에 보이지 않는가: 캔버스를 잠깐 감추고 찍어도 단추가 있던 자리가 뒤의 색과 같은지 대신, 요소에서 body 까지 투명한 조상이 있는지 본다
  const veiled = (sels) => g((sels) => sels.filter((s) => { for (let e = document.querySelector(s); e; e = e.parentElement) { const c = getComputedStyle(e); if (Number(c.opacity) === 0 || c.filter === 'opacity(0)') return false; } return true; }), sels);
  const hidden = async (name, sels) => { const seen = await veiled(sels); say(name, !seen.length, seen); };
  const shot = (n) => page.screenshot({ path: `${out}-${n}.png` });

  // 1. 게임 화면의 남은 창
  await g(() => { window.__game.ui.openShare(`https://example.invalid/#home=${'a'.repeat(120)}`); });
  await check('집 공유 창: 글은 캔버스에, 주소 칸은 구멍으로 보인다', ['#share-title', '#share-copy', '#share-close', '#share-link']);
  await hidden('집 공유 창의 HTML 단추는 보이지 않는다', ['#share-title', '#share-copy']); await shot('1-share');
  await page.locator('#share-close').tap(); say('캔버스에 그린 닫기를 누르면 닫힌다', await g(() => document.getElementById('share-layer').hidden));
  await g(() => { for (const id of ['online-layer', 'online-visitor-controls']) document.getElementById(id).hidden = false; });
  await check('방명록: 적는 칸이 구멍으로 보이고 단추는 그려진다', ['#online-title', '#online-submit', '#online-note-text']);
  await page.locator('#online-note-text').fill('안녕하세요'); say('적는 칸에 글을 적을 수 있다', await g(() => document.getElementById('online-note-text').value === '안녕하세요'));
  await page.locator('#online-close').tap();
  await g(() => { document.getElementById('account-home-layer').hidden = false; });
  await check('계정 저장 창이 그려진다', ['#account-home-title', '#account-home-close']); await hidden('계정 저장 창의 HTML 은 보이지 않는다', ['#account-home-close']);
  await g(() => { document.getElementById('account-home-layer').hidden = true; window.__game.wreathUI.open({}); });
  await check('화환 창이 그려진다', ['#wreath-title', '#wreath-fills button', '#wreath-ribbons button:nth-child(2)', '#wreath-done']);
  const ring = async () => g(() => { const c = document.getElementById('ui-canvas'), b = c.getBoundingClientRect(), k = c.width / b.width, r = document.querySelector('.wreath-slot:not(.filled)').getBoundingClientRect(); return [...c.getContext('2d').getImageData(Math.round((r.left + r.width / 2 - b.left) * k) - 9, Math.round((r.top + r.height / 2 - b.top) * k) - 9, 18, 18).data].reduce((s, v) => s + v, 0); });
  const before = await ring(); const at = await page.locator('.wreath-slot:not(.filled)').first().boundingBox(); await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); await page.waitForTimeout(300);
  const after = await g(({ x, y }) => { const c = document.getElementById('ui-canvas'), b = c.getBoundingClientRect(), k = c.width / b.width; return [...c.getContext('2d').getImageData(Math.round((x - b.left) * k) - 9, Math.round((y - b.top) * k) - 9, 18, 18).data].reduce((s, v) => s + v, 0); }, { x: at.x + at.width / 2, y: at.y + at.height / 2 });
  say('고리의 칸을 누르면 꽂은 것이 캔버스에 나타난다', before !== after, { before, after }); await shot('2-wreath'); await page.locator('#wreath-cancel').tap();

  // 2. 요리 손질: 냄비 그림이 있고 저으면 달라진다
  await g(async () => { const { openCook } = await import('./src/cook-ui.js'), d = document.getElementById('village-life-panel'), b = document.createElement('div'); d.replaceChildren(b); d.dataset.panel = 'cook'; d.showModal(); window.__cook = openCook({ body: b, item: 'mackerel_stew', onDone() {}, onCancel() {} }); });
  await check('요리 손질 창의 글과 단추가 그려진다', ['#cook-line', '#cook-assist', '#cook-cancel']);
  const soup = () => g(() => { const c = document.getElementById('ui-canvas'), b = c.getBoundingClientRect(), k = c.width / b.width, r = document.getElementById('cook-stage').getBoundingClientRect(); return [...c.getContext('2d').getImageData(Math.round((r.left + r.width * 0.5 - b.left) * k), Math.round((r.top + r.height * 0.86 - b.top) * k), 1, 1).data]; });
  const raw = await soup(); for (let i = 0; i < 4; i++) await page.locator('#cook-assist').tap(); await page.waitForTimeout(200); const done = await soup();
  say('저으면 국물 빛깔이 짙어진다', raw[3] === 255 && raw[2] - done[2] > 30, { raw, done }); await hidden('요리 창의 HTML 은 보이지 않는다', ['#cook-stage', '#cook-assist']); await shot('3-cook');
  await g(() => { window.__cook.stop(); document.getElementById('village-life-panel').close(); });

  // 3. 쉼터 체험 화면
  const open = async (path) => { await page.goto(new URL(path, page.url()).href, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ready === true && document.body.classList.contains('canvas-ui'), null, { timeout: 30000 }); };
  await open('/shelter.html?preview=1'); await page.waitForFunction(() => document.getElementById('loading').hidden && document.querySelector('#actions button'), null, { timeout: 30000 });
  await check('쉼터: 제목, 돌아가기, 아래 단추가 그려진다', ['#app .back', '#app h1', '#message', '#actions button', '#wave']); await hidden('쉼터의 HTML 단추는 보이지 않는다', ['.back', '#actions button', '#wave', '#message']);
  say('3D 화면은 가려지지 않는다', (await veiled(['#shelter-canvas'])).length === 1);
  say('여는 화면의 캔버스는 치워졌다', await g(() => !document.body.classList.contains('canvas-loading') && document.querySelectorAll('canvas.ui-canvas').length === 2 && document.querySelectorAll('div.ui-canvas').length === 1));
  // 이름표만 움직이는 동안은 아무 캔버스도 다시 그리지 않고, 이름표의 캔버스가 자리만 따라간다(2026-12-26)
  await page.waitForTimeout(400); const once = () => g(async () => {
    // 재는 동안 이름표가 아닌 글이 바뀌면(쉼터는 가만히 있어도 몇 초마다 상태 글을 다시 적는다) 그 그림까지 세므로 다시 재야 한다
    let other = 0; const eye = new MutationObserver((list) => { for (const m of list) if (!m.target.closest?.('.ui-canvas') && !m.target.parentElement?.closest('#friend-tags') && m.target.id !== 'friend-tags') other++; }); eye.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    await new Promise((r) => setTimeout(r, 120)); const tag = document.querySelector('#friend-tags .friend-tag'), a = window.__canvas.screen.painted, b = window.__canvas.names.painted, was = tag?.style.transform; let off = 0; for (let i = 0; i < 8; i++) { tag.style.transform = `translate(${100 + i * 5}px,200px)`; for (let k = 0; k < 2; k++) await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => setTimeout(r)); const p = tag.getBoundingClientRect(), q = window.__canvas.names.canvasOf(tag).getBoundingClientRect(); off = Math.max(off, Math.abs(p.left - 16 - q.left), Math.abs(p.top - 16 - q.top)); } tag.style.transform = was; eye.disconnect(); return { 화면: window.__canvas.screen.painted - a, 이름표: window.__canvas.names.painted - b, 다른변화: other, 어긋남: Math.round(off) }; });
  let drawn = await once(); for (let i = 0; i < 5 && drawn.다른변화; i++) drawn = await once();
  say('이름표가 움직여도 다시 그리지 않고 자리만 따라간다', drawn.다른변화 === 0 && drawn.화면 <= 1 && drawn.이름표 <= 1 && drawn.어긋남 <= 1, drawn);
  await page.locator('#talk-open').tap(); await page.waitForTimeout(400); // 아래 check 는 body 를 건드려 모두 다시 그리게 하므로 그 앞에서 본다
  say('말하기: 아래에 깐 캔버스의 알림이 적는 칸으로 비치지 않는다', await g(() => { const c = [...document.querySelectorAll('canvas.ui-canvas')].find((x) => x.style.zIndex === '19'), b = c.getBoundingClientRect(), r = document.getElementById('talk-text').getBoundingClientRect(), k = c.width / b.width, top = Math.max(r.top + 12, b.top), h = Math.min(r.bottom, b.bottom) - top; /* 위 12px 은 머리말의 그림자가 닿는다 */ return h < 1 || c.getContext('2d').getImageData((r.left - b.left) * k, (top - b.top) * k, r.width * k, h * k).data.every((v) => v === 0); }));
  await check('말하기: 적는 칸이 구멍으로 보인다', ['#talk-send', '#talk-text']); await shot('4-shelter');
  await page.locator('#talk-close').tap();
  await page.locator('#actions button', { hasText: '꾸미기' }).tap(); await page.waitForTimeout(200); const pick = page.locator('#actions button', { hasText: '가구' }).first(); if (await pick.count()) { await pick.tap(); await check('쉼터의 가구 창이 읽힌다', ['.sheet-head strong', '#sheet-close', '#choices button']); await page.locator('#sheet-close').tap(); }
  // 들어가기 전의 고르는 화면(로비)과 초대 창. 온라인에 닿지 않으므로 숨긴 것을 풀어 모양만 본다
  await g(() => { for (const id of ['lobby', 'google-sign-in', 'create-room', 'resume-room']) document.getElementById(id).hidden = false; });
  await check('쉼터의 고르는 화면이 읽힌다', ['.lobby-panel h2', '#lobby-status', '#google-sign-in', '#create-room', '#resume-room', '.lobby-panel a']); await shot('4b-lobby');
  await g(() => { document.getElementById('lobby').hidden = true; document.getElementById('invite-layer').hidden = false; document.getElementById('invite-url').value = 'https://example.invalid/'; });
  await check('친구 초대 창이 읽히고 주소 칸이 보인다', ['#invite-layer h2', '#copy-invite', '#close-invite', '#invite-url']);

  // 4. 작은 연주
  await open('/music.html'); await check('따라 칠 곡을 고르는 창이 그려진다', ['#follow-layer h2', '#close-follow', '#mode-easy', '#mode-full', '.tune .primary']); await shot('5-follow'); await page.tap('#close-follow'); await check('작은 연주: 건반과 단추가 그려진다', ['#app h1', '#status', '#record', '#library']);
  // 건반은 이름 대신 칼림바의 쇠막대로 그린다(src/kalimba-keys.js). 낮은 음일수록 길고, 누르면 꿀빛이 된다
  const names = await look(['#note-0', '#note-7']), bars = () => g(() => { const c = document.querySelector('.ui-canvas'), s = c.width / c.clientWidth; return [...document.querySelectorAll('.key')].map((b) => { const r = b.getBoundingClientRect(), p = c.getContext('2d').getImageData(Math.round((r.left + r.width / 2) * s), Math.round(r.top * s), 1, Math.round(r.height * s)).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] > 205 && p[i + 1] > 205 && p[i + 2] > 180) n = i / 4; return Math.round(n / s); }); });
  const long = (m) => m.every((h, i) => h > 25 && (!i || h < m[i - 1])); let tines = await bars(); for (let i = 0; i < 40 && !long(tines); i++) { await page.waitForTimeout(100); tines = await bars(); } say('자유 연주의 건반이 쇠막대로 그려지고 이름은 그리지 않는다', names.every((n) => n.inside === '' && n.want) && long(tines), { names, tines });
  await hidden('작은 연주의 HTML 단추는 보이지 않는다', ['#note-0', '#record', '#mute']);
  await page.locator('#record').tap(); await page.locator('#note-2').tap(); await page.waitForTimeout(150); await page.locator('#note-4').tap(); await page.locator('#record').tap();
  await check('녹음한 곡의 제목 칸이 구멍으로 보인다', ['#save', '#title']); await page.locator('#save').tap(); await page.locator('#library').tap();
  await check('내 곡 창이 그려지고 이름 칸이 보인다', ['#library-layer h2', '#close-library', '#songs .bar button', '#songs input']); await shot('5-music');

  // 5. 불러오기에 실패한 화면: 글과 다시 시작 단추가 그려지고 눌린다
  await page.route('**/assets/models.json*', (route) => route.abort()); await page.goto(new URL('/', page.url()).href, { waitUntil: 'domcontentloaded' });
  const broke = await page.waitForFunction(() => document.querySelector('#loading button') && document.body.classList.contains('canvas-loading'), null, { timeout: 30000 }).then(() => true, () => false);
  say('불러오지 못하면 다시 시작 단추가 뜬다', broke); if (broke) { await check('불러오기 실패 화면이 캔버스에 읽히게 그려진다', ['#loading button'], true); await hidden('불러오는 화면의 HTML 은 보이지 않는다', ['#loading button']); await shot('6-broken'); }
  console.log(`합계: ${passed} 통과, ${failed} 실패`); if (failed) throw new Error(`${failed} 실패`);
}
