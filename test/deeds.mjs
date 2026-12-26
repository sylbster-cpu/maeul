// 할 일 단추의 자리(2026-12-26 사용자 "단추 위치"). 무엇을 하든 주로 누를 단추는 오른쪽 아래 같은 자리의 노란 단추 하나이고,
// 막대(꾸미기, 안내, 수첩)와 겹치지 않는다. 단추가 나타나고 사라져도 3D 화면의 크기는 그대로다.
//   TOUCH=1 node tools/shot.mjs / shots/deeds 390 844 test/deeds.mjs
export default async function deedsTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (n, ok, x = '') => logs.push(`${ok ? '통과' : '실패'}  ${n}${ok ? '' : ` ${x}`}`);
  const g = (f, a) => page.evaluate(f, a), W = page.viewportSize().width;
  const until = (f, a, ms = 30000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
  const frames = (n = 3) => g((k) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  await until(() => window.__ready && window.__game);
  const stand = async (x, z) => { await g(([x, z]) => { const G = window.__game; G.character.setPlace('yard', x, z, 0); G.view.snapFocus(x, z); }, [x, z]); await frames(6); };
  const look = () => g(() => {
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, n: e.textContent.trim() }; };
    const shown = [...document.querySelectorAll('#deeds button')].filter((e) => e.offsetParent), gold = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const probe = document.createElement('i'); probe.style.background = gold; document.body.append(probe); const color = getComputedStyle(probe).backgroundColor; probe.remove();
    const canvas = document.getElementById('scene').getBoundingClientRect();
    return { deeds: shown.map((e) => ({ ...r(e), gold: getComputedStyle(e).backgroundColor === color })), dock: r(document.querySelector('.dock')), bar: [...document.querySelectorAll('.dock .bar-btn')].filter((e) => e.offsetParent).map((e) => ({ ...r(e), gold: getComputedStyle(e).backgroundColor === color })), hint: [...document.querySelectorAll('.bottom .above > *')].filter((e) => e.offsetParent && e.textContent.trim()).map(r), canvas: [canvas.width, canvas.height].join(), H: innerHeight };
  });
  const cross = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  const seen = [];
  const check = async (name, idle = false) => {
    const s = await look(), gold = s.deeds.filter((d) => d.gold), main = idle ? s.deeds.at(-1) : gold[0];
    await page.screenshot({ path: `${out}-${name.replaceAll(' ', '')}.png` }); seen.push({ name, main, canvas: s.canvas });
    say(`${name}: ${idle ? '할 수 없는 일은 노랗지 않고' : '노란 단추는 하나이고'} 가장 아래, 가장 오른쪽에 있다`, gold.length === (idle ? 0 : 1) && s.deeds.every((d) => d.b <= main.b + 1 && d.r <= main.r + 1), JSON.stringify(s.deeds));
    say(`${name}: 단추가 화면 안에 있고 막대, 안내 글, 서로와 겹치지 않는다`, s.deeds.length > 0 && s.deeds.every((d, i) => d.l >= 0 && d.r <= W && d.b <= s.H && d.h >= 44 && ![s.dock, ...s.hint, ...s.deeds.slice(i + 1)].some((o) => cross(d, o))), JSON.stringify([s.deeds, s.dock, s.hint]));
    say(`${name}: 막대의 단추는 노랗지 않다`, s.bar.length === 3 && s.bar.every((b) => !b.gold), JSON.stringify(s.bar));
  };
  await stand(10, -33); const empty = await look();
  say('할 일이 없으면 오른쪽 아래가 비어 있다', empty.deeds.length === 0, JSON.stringify(empty.deeds));
  await stand(44, -30); say('초원에 단추가 뜬다', await until(() => [...document.querySelectorAll('#deeds button')].some((e) => e.offsetParent))); await frames(6); await check('초원');
  const go = async (id, sel, x, z, name, idle) => { await stand(x, z); await g((t) => window.__game.travel.lifeAction(t), id); say(`${name}에 단추가 뜬다`, await until((q) => document.querySelector(q)?.offsetParent, sel)); await frames(20); await check(name, idle); };
  await go('life:tree:0', '#deeds .care-actions button', 16, -50, '사과나무');
  await go('life:plot:0', '#deeds .farm-actions:not(.care-actions) button', 50, -34, '밭', true); // 씨앗이 없다
  await go('life:deepwood', '#deeds .deepwood-actions button', 58, -36, '깊은 숲 어귀');
  const mains = seen.filter((s) => s.main);
  say('어디서나 주로 누를 단추의 자리와 크기가 같다', mains.length === 4 && mains.every((s) => Math.abs(s.main.w - mains[0].main.w) < 1.5 && Math.abs(s.main.h - mains[0].main.h) < 1.5) && mains.every((s) => Math.abs(s.main.r - mains[0].main.r) < 1.5 && Math.abs(s.main.b - mains[0].main.b) < 1.5), JSON.stringify(mains.map((s) => [s.name, s.main.r, s.main.b, s.main.w, s.main.h])));
  say('단추가 나타나고 사라져도 3D 화면의 크기는 그대로다', seen.every((s) => s.canvas === empty.canvas), JSON.stringify([empty.canvas, seen.map((s) => s.canvas)]));
  await page.click('#mode-build'); await until(() => document.body.dataset.mode === 'build'); await frames(4);
  say('꾸미는 동안에는 할 일 단추가 없다', (await look()).deeds.length === 0);
  say('페이지 오류가 없다', !errors.length, errors.slice(0, 3).join());
}
