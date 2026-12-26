// 화면의 품질 단추(2026-12-26 「품질 선명」). 배율이 3인 기기를 흉내 내어 메뉴에서 세 단계를 돌려 본다.
//   TOUCH=1 node tools/shot.mjs / shots/quality 390 844 test/quality.mjs
// 규칙은 test/quality.test.mjs 가 본다. 실제 휴대폰의 속도와 발열은 여기서 알 수 없다
export default async function quality(page, { logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const ratio = async (n) => { await page.addInitScript((v) => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => v }), n); await open(); };
  const open = async () => { await page.reload(); await page.waitForFunction(() => window.__ready === true && window.__game?.view, null, { timeout: 60000 }); await page.waitForTimeout(400); };
  const look = () => page.evaluate(() => {
    const b = window.__game.view.renderBudget, c = window.__game.view.canvas ?? document.querySelector('canvas'), button = document.querySelector('#menu [data-art="quality"]');
    return { quality: b.quality, ratio: b.pixelRatio, shadow: b.shadowSize, wide: c.width / c.clientWidth, text: button.textContent, fits: button.scrollWidth <= button.clientWidth + 1, kept: localStorage.getItem('maeul:quality') };
  });
  const turn = async () => { await page.locator('#menu [data-art="quality"]').tap(); await page.waitForTimeout(300); return look(); };
  const menu = () => page.locator('#menu-toggle').tap();

  await ratio(3); await menu();
  const first = await look(), sharp = await turn();
  say('처음은 기본이고 2배로 그린다', first.quality === 'standard' && first.ratio === 2 && Math.abs(first.wide - 2) < 0.02 && first.text === '품질 기본', first);
  say('한 번 누르면 선명: 3배로 그리고 그림자는 그대로다', sharp.quality === 'sharp' && sharp.ratio === 3 && Math.abs(sharp.wide - 3) < 0.02 && sharp.shadow === first.shadow && sharp.text === '품질 선명' && sharp.fits, sharp);
  await open(); await menu();
  const again = await look();
  say('다시 열어도 선명이 남는다', again.quality === 'sharp' && again.ratio === 3 && again.text === '품질 선명', again);
  // 그래픽이 끊긴 기기: 적힌 값이 기본으로 돌아간다(열 때마다 끊기지 않게)
  const lost = await page.evaluate(() => { document.querySelectorAll('canvas').forEach((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))); return localStorage.getItem('maeul:quality'); });
  say('선명으로 그리다 그래픽이 끊기면 다음에는 기본으로 연다', lost === 'standard', { lost });
  await page.evaluate(() => localStorage.setItem('maeul:quality', 'sharp')); await open(); await menu();
  const light = await turn(), back = await turn();
  say('다음은 가볍게, 그다음은 기본이다', light.quality === 'light' && light.ratio === 1 && back.quality === 'standard' && back.ratio === 2 && back.kept === 'standard', { light, back });
  await ratio(2); await menu();
  const only = await turn();
  say('배율이 2인 기기에서는 선명을 건너뛴다', only.quality === 'light' && only.text === '품질 가볍게', only);
  await page.evaluate(() => localStorage.removeItem('maeul:quality'));
  say('화면 오류가 없다', !errors.length, errors);
}
