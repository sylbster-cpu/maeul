// 활동 자리의 곁에 서면 어느 쪽에서든 할 일 단추가 나오는지 본다(2026-12-26, 사용자 "그늘숲 입장이 안 돼요"와 같은 종류를 마을 전체에서 찾은 것).
// 땅을 눌러 걸어간 사람은 활동 자리를 직접 누르지 않았으므로, 서 있는 자리만으로 단추가 나와야 한다.
export default async function run(page, { logs, out }) {
  const ok = (name, pass, note = '') => logs.push(`${pass ? '통과' : '실패'} ${name}${note ? ` (${note})` : ''}`);
  await page.waitForTimeout(600);
  const deeds = () => page.evaluate(() => [...document.querySelectorAll('#deeds > :not([hidden]) button')].map((b) => b.firstChild?.textContent || ''));
  // 둘레의 여덟 쪽에서 가장 가까이 설 수 있는 곳에 선다
  const around = (at, r) => page.evaluate(async ([at, r]) => {
    const c = window.__game.character, out = [], frames = (n) => new Promise((done) => { const t = () => (n-- ? requestAnimationFrame(t) : done()); t(); });
    for (let a = 0; a < 8; a++) {
      const x = at.x + Math.sin(a * Math.PI / 4) * r, z = at.z + Math.cos(a * Math.PI / 4) * r; c.goTo(x, z); const e = c.destination || { x, z }; c.teleport(e.x, e.z); await frames(3);
      out.push([...document.querySelectorAll('#deeds > :not([hidden]) button')].map((b) => b.firstChild?.textContent || '').join('/'));
    }
    return out;
  }, [at, r]);
  const spots = await page.evaluate(async () => {
    const V = await import('/src/village-life-rules.js'), F = await import('/src/farming.js'), K = await import('/src/care.js'), P = await import('/src/parts.js'), g = window.__game;
    const plain = ({ x, z }) => ({ x, z }), ripe = { crop: 'turnip', at: 1 };
    // 거두는 명령은 저장된 기록을 먼저 읽으므로 저장소에도 같은 밭을 적는다
    const state = { ...g.farm.store.state, plots: F.PLOTS.map(() => ripe) }; F.createFarmSaver(localStorage).save(state); g.farm.store.replace(state);
    return { stage: plain(V.FACILITIES.stage), work: plain(V.FACILITIES.work), market: plain(V.FACILITIES.market), plots: F.PLOTS.map(plain), trees: K.TREE_SPOTS.map(plain), hives: Object.values(K.HIVE_SPOTS).map(plain), shelter: plain(P.SHELTER_HOUSE.door) };
  });
  const all = async (name, at, r, word) => { const seen = await around(at, r), miss = seen.filter((t) => !word.test(t)).length; ok(name, miss === 0, miss ? `여덟 쪽 가운데 ${miss}쪽에서 나오지 않음: ${[...new Set(seen)].join(' | ')}` : ''); };
  await all('연주대 곁이면 어느 쪽에서든 연주한다', spots.stage, 1.9, /연주하기/);
  await all('작업대 곁이면 어느 쪽에서든 만든다', spots.work, 1.9, /만들기/);
  await all('장터 곁이면 어느 쪽에서든 장터를 본다', spots.market, 1.8, /장터 보기/);
  for (const [i, t] of spots.trees.entries()) await all(`사과나무 ${i + 1}의 어느 쪽에서든 사과를 딴다`, t, 1.2, /사과/);
  for (const [i, h] of spots.hives.entries()) await all(`벌통 자리 ${i + 1}의 어느 쪽에서든 단추가 나온다`, h, 1.1, /벌통|꿀/);
  for (const [i, p] of spots.plots.entries()) await all(`밭 ${i + 1}의 어느 쪽에서든 거둔다`, p, 1, /순무 거두기/);
  await page.screenshot({ path: `${out}-plot.png` });
  // 곁에 서기만 해서 나온 단추로 거둔다. 거둔 뒤에는 그 칸의 단추가 이어진다
  const plot = spots.plots[1]; await page.evaluate((p) => window.__game.character.teleport(p.x, p.z + 1.15), plot); await page.waitForTimeout(500);
  await page.getByRole('button', { name: /순무 거두기/ }).first().click(); await page.waitForTimeout(700);
  const cut = await page.evaluate(() => ({ plots: window.__game.farm.store.state.plots.map((v) => !!v), at: window.__game.farm.selected }));
  ok('곁에 서서 거두면 그 칸 하나만 비고 그 칸을 이어 쓴다', cut.plots.filter((v) => !v).length === 1 && !cut.plots[1] && cut.at === 1, JSON.stringify(cut));
  // 자라는 칸 곁에서는 곤충 단추를 가리지 않는다
  await page.evaluate(async (p) => { const F = await import('/src/farming.js'), g = window.__game, c = g.character; c.teleport(p.x - 8, p.z + 3); g.farm.store.replace({ ...g.farm.store.state, plots: F.PLOTS.map(() => ({ crop: 'turnip', at: Date.now() })) }); }, plot); await page.waitForTimeout(300);
  await page.evaluate((p) => window.__game.character.teleport(p.x, p.z + 1.15), plot); await page.waitForTimeout(500);
  let seen = await deeds(); ok('자라는 칸 곁에서는 곤충 단추가 그대로 있다', seen.some((t) => /곤충|잡기|다가가기/.test(t)) && !seen.some((t) => /순무/.test(t)), seen.join('/'));
  await page.evaluate(() => window.__game.travel.lifeAction('life:plot:1')); await page.waitForTimeout(500);
  seen = await deeds(); ok('자라는 칸을 누르면 남은 시간이 보인다', seen.some((t) => /순무 · .*남음/.test(t)), seen.join('/'));
  // 쉼터 문 앞
  await page.evaluate((d) => window.__game.character.teleport(d.x + 5, d.z), spots.shelter); await page.waitForTimeout(900);
  seen = await deeds(); ok('쉼터에서 떨어져 있으면 단추가 없다', !seen.some((t) => /쉼터로/.test(t)), seen.join('/'));
  await page.evaluate((d) => window.__game.character.teleport(d.x + 0.3, d.z + 0.5), spots.shelter); await page.waitForTimeout(900);
  const door = page.getByRole('button', { name: /쉼터로/ }), box = await door.boundingBox().catch(() => null), size = page.viewportSize();
  ok('쉼터 문 앞에 서면 「쉼터로」가 나온다', !!box && box.x >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height && box.height >= 44, JSON.stringify(box));
  await page.screenshot({ path: `${out}-door.png` });
  await door.click(); const gone = await page.waitForURL(/shelter\.html/, { timeout: 15000 }).then(() => true, () => false); ok('누르면 쉼터로 간다', gone, page.url());
}
