// 화면 기준 다섯 가지(2026-12-24 사용자 요청): 둥근 글꼴 하나, 창 안쪽 여백 16px 이상, 색은 셋, 두께와 눌림, 0.2초 ease-out.
//   TOUCH=1 node tools/shot.mjs / shots/ui-basics 390 844 test/ui-basics.mjs      움직임 줄이기는 앞에 CALM=1
export default async function uiBasics(page, { out }) {
  const say = (name, ok, info = '') => console.log(`${ok ? '통과' : '실패'}  ${name}`, typeof info === 'string' ? info : JSON.stringify(info));
  const g = (fn, arg) => page.evaluate(fn, arg), wait = (ms) => page.waitForTimeout(ms), tap = (sel) => page.locator(sel).first().tap();
  await g(() => document.fonts.ready); await wait(600);

  // 1. 글꼴
  const font = await g(() => ({ in: [...document.fonts].some((f) => f.family.includes('Village Round') && f.status === 'loaded'), far: performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /fonts\.g/.test(n)),
    odd: [...document.querySelectorAll('.overlay *, #village-life-panel *')].filter((e) => e.textContent.trim() && !/^"?Village Round/.test(getComputedStyle(e).fontFamily) && !/KBD|SCRIPT|STYLE|TEXTAREA|INPUT/.test(e.tagName)).map((e) => e.id || e.className || e.tagName).slice(0, 5) }));
  say('둥근 글꼴 하나로 적고, 바깥 주소에서 받지 않는다', font.in && !font.far.length && !font.odd.length, font);

  // 2, 3. 창마다 안쪽 여백과 색. 색이 뜻을 가진 곳(작물의 띠, 물고기의 등급, 물건 그림)은 이 창들에 없다
  const small = page.viewportSize().width <= 350 || page.viewportSize().height <= 530, least = small ? 16 : 22;
  const look = (sel) => g((sel) => {
    const p = document.querySelector(sel), r = p.getBoundingClientRect(), kids = [...p.querySelectorAll('*')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('svg') && (/^(BUTTON|INPUT|TEXTAREA|P|H2|H3|LI|DL|DT|DD)$/.test(e.tagName))).map((e) => e.getBoundingClientRect()).filter((b) => b.width > 1 && b.height > 1);
    const gap = { left: Math.min(...kids.map((b) => b.left)) - r.left, right: r.right - Math.max(...kids.map((b) => b.right)), top: Math.min(...kids.map((b) => b.top)) - r.top + p.scrollTop, bottom: r.top + p.clientTop * 2 + p.scrollHeight - p.scrollTop - Math.max(...kids.map((b) => b.bottom)) };
    const cool = []; for (const e of [p, ...p.querySelectorAll('*')]) { const cs = getComputedStyle(e); for (const k of ['color', 'backgroundColor', 'borderTopColor']) { const m = cs[k].match(/[\d.]+/g)?.map(Number); if (!m || m[3] === 0) continue; const [R, G, B] = m, max = Math.max(R, G, B), min = Math.min(R, G, B); if (max - min < 14) continue; if (G >= R || B > R) cool.push(`${e.id || e.className || e.tagName} ${k} ${cs[k]}`); } }
    return { gap: Object.fromEntries(Object.entries(gap).map(([k, v]) => [k, Math.round(v)])), inside: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5, cool: cool.slice(0, 4) };
  }, sel);
  const seen = {};
  const check = async (name, sel) => { await wait(350); seen[name] = await look(sel); await page.screenshot({ path: `${out}-${name}.png` }); };
  await tap('#menu-toggle'); await check('메뉴', '#menu');
  await tap('#help-toggle'); await check('조작법', '#help'); await tap('#help-close');
  await tap('#open-guide'); await check('마을 안내', '#village-life-panel'); await tap('#village-life-panel .life-close'); await wait(300);
  await tap('#fish-log'); await check('수첩', '#fish-layer .share-panel'); await tap('#fish-close');
  await tap('#menu-toggle'); await tap('#share-house'); await check('집 공유', '#share-layer .share-panel'); await tap('#share-close');
  for (const [name, v] of Object.entries(seen)) {
    say(`${name} 창의 글과 단추가 나무틀에서 떨어져 있다`, v.inside && Object.values(v.gap).every((n) => n >= least - 1), v.gap);
    say(`${name} 창에 초록이나 파랑이 없다(크림, 갈색, 꿀빛)`, !v.cool.length, v.cool);
  }

  // 4, 5. 눌림과 나타남. 캔버스가 옮기고 키운 값을 시간과 함께 받아 적는다
  const calm = await g(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  await g(() => { const P = CanvasRenderingContext2D.prototype; window.__moves = []; window.__pops = []; for (const id of ['ui-canvas', 'top-canvas']) { const ctx = document.getElementById(id).getContext('2d'); // 위쪽 한 줄은 따로 그린다
    ctx.translate = function (x, y) { if (x === 0 && y > 0) window.__moves.push([Math.round(performance.now()), +y.toFixed(2)]); return P.translate.call(this, x, y); };
    ctx.scale = function (x, y) { if (x === y && x >= 0.93 && x < 1) window.__pops.push([Math.round(performance.now()), +x.toFixed(3)]); return P.scale.call(this, x, y); }; } });
  await wait(400); await g(() => { window.__moves = []; });
  const press = () => g(async () => { const b = document.getElementById('fish-log'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); await new Promise((r) => setTimeout(r, 700)); const down = window.__moves.map((m) => m[1]); window.__moves = [];
    document.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })); await new Promise((r) => setTimeout(r, 700)); const up = window.__moves.map((m) => m[1]); window.__moves = []; await new Promise((r) => setTimeout(r, 400)); return { down, up, after: window.__moves.length }; });
  const rises = (a) => a.every((v, i) => !i || v >= a[i - 1]), falls = (a) => a.every((v, i) => !i || v <= a[i - 1]);
  const between = (a) => a.some((v) => v > 0.2 && v < 2.8); // 움직임 줄이기가 아니면 사이를 지난다
  // 느린 기계는 0.2초에 두어 번만 그려 가운데 모습을 놓칠 수 있다. 세 번까지 눌러 보고, 내려갈 때나 올라올 때 한 번이라도 사이를 지나면 된다
  const tries = []; do tries.push(await press()); while (tries.length < 3 && !between(tries.at(-1).down) && !between(tries.at(-1).up));
  say('단추를 누르면 3px 내려가고, 떼면 올라온다', tries.every((h) => h.down.at(-1) === 3 && rises(h.down) && falls(h.up) && h.after === 0) && tries.some((h) => between(h.down) || between(h.up)) === !calm, tries);
  // 두 손가락으로 함께 누른 단추도 저마다 올라온다(떼고 나서 다시 그려도 내려간 것이 없다)
  const two = await g(async () => { const [a, b] = [document.getElementById('fish-log'), document.getElementById('menu-toggle')], send = (el, type, id) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id })), rest = (ms) => new Promise((r) => setTimeout(r, ms)), low = async () => { window.__moves = []; window.dispatchEvent(new Event('pageshow')); await rest(400); return new Set(window.__moves.map((m) => m[1])).size; };
    send(a, 'pointerdown', 1); send(b, 'pointerdown', 2); await rest(400); const held = await low(); send(a, 'pointercancel', 1); send(b, 'pointercancel', 2); await rest(400); return { held, after: await low() }; });
  say('두 손가락으로 눌렀다 떼면 둘 다 올라온다', two.held > 0 && two.after === 0, two);
  await g(() => { window.__pops = []; }); await tap('#menu-toggle'); await wait(800);
  const pops = await g(() => window.__pops), took = pops.length ? pops.at(-1)[0] - pops[0][0] : 0;
  if (calm) say('움직임 줄이기에서는 창이 바로 뜬다', pops.length === 0, pops);
  else say('창이 0.2초 안에 살짝 커지며 뜬다', pops.length > 0 && rises(pops.map((p) => p[1])) && took <= 200, { took, 첫: pops[0], 끝: pops.at(-1) });
  await tap('#menu-toggle');
}
