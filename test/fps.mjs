// 화면 속도 표시(2026-12-02, Claude 제안 순서 1번). ☰ 메뉴에서 켜고 끄고, 다시 열어도 기억하며, ?fps=1 로도 켜진다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/fps.mjs
export default async function fpsTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const origin = new URL(page.url()).origin;
  const chip = () => g(() => { const c = document.getElementById('fps-chip'); return { hidden: c.hidden, text: c.textContent }; });
  const open = async (path) => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  };
  await g(() => localStorage.removeItem('maeul:fps'));
  await open('/');
  say('처음에는 화면 속도 표시가 없다', (await chip()).hidden);
  await page.tap('#menu-toggle');
  await page.tap('#fps-toggle');
  const pressed = await g(() => document.getElementById('fps-toggle').getAttribute('aria-pressed'));
  await page.waitForFunction(() => /초당 \d+장/.test(document.getElementById('fps-chip').textContent), null, { timeout: 15000 }).catch(() => {});
  const shown = await chip();
  say('메뉴의 버튼으로 켜면 위쪽 줄 아래에 초당 화면 수가 보인다', !shown.hidden && /초당 \d+장 · 가장 긴 \d+ms/.test(shown.text) && pressed === 'true', JSON.stringify(shown));
  await page.tap('#menu-toggle');
  // 표시가 누르는 것을 막지 않는다: 그 자리를 눌러도 표시 아래의 화면이 받는다
  const box = await page.locator('#fps-chip').boundingBox();
  const under = await g(([x, y]) => document.elementFromPoint(x, y)?.id || '', [box.x + box.width / 2, box.y + box.height / 2]);
  say('표시는 누르는 것을 막지 않는다', under !== 'fps-chip', under);
  await page.screenshot({ path: `${out}-on.png` });
  await open('/');
  await page.waitForTimeout(800);
  say('다시 열어도 켜져 있다', !(await chip()).hidden);
  await page.tap('#menu-toggle');
  await page.tap('#fps-toggle');
  await page.tap('#menu-toggle');
  say('다시 누르면 꺼진다', (await chip()).hidden && !(await g(() => localStorage.getItem('maeul:fps'))));
  await open('/?fps=1');
  await page.waitForFunction(() => /초당 \d+장/.test(document.getElementById('fps-chip').textContent), null, { timeout: 15000 }).catch(() => {});
  say('주소에 ?fps=1 을 붙여도 켜진다', !(await chip()).hidden);
}
