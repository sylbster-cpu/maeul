// 요리 손질 화면(cook-ui.js)을 단추만 눌러 끝내는 도우미. 다른 시험이 조림·찜·구이를 만들 때 쓴다.
// 구이는 한 면이 익을 때까지 기다려야 해서, 손질 화면이 닫힐 때까지 되풀이해 누른다(덜 익었을 때 누른 것은 벌이 없다)
export async function finishCook(page, { limit = 600 } = {}) {
  const opened = await page.waitForFunction(() => document.getElementById('village-life-panel')?.dataset.panel === 'cook', null, { timeout: 15000 }).then(() => true, () => false);
  if (!opened) return false;
  for (let i = 0; i < limit; i++) {
    const state = await page.evaluate(() => {
      const d = document.getElementById('village-life-panel');
      if (!d?.open || d.dataset.panel !== 'cook') return 'closed';
      const b = document.getElementById('cook-assist');
      if (b && !b.disabled) b.click();
      return 'open';
    });
    if (state === 'closed') return true;
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  return false;
}
