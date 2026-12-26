// 철마다 찾아오는 새(2026-12-26)의 확인. 주소의 ?season= 으로 철을 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/flock.mjs
// 새는 누름을 가로채지 않는다. 다가가면 함께 날아오르고, 멀어지면 조금 뒤에 다시 내려앉는다. 겨울에는 반딧불이, 다람쥐, 달팽이가 없다
export default async function run(page, { out, logs }) {
  const calm = process.env.CALM === '1', errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), look = () => g(() => window.__game.flock.state);
  const put = (x, z) => g(([x, z]) => { window.__game.character.teleport(x, z); window.__game.view.snapFocus(x, z); }, [x, z]);
  // 게임 시계를 앞당긴다. 새의 시계만 돌리므로 화면이 느린 기계에서도 빨리 끝난다
  const pass = (s) => g((s) => { for (let t = 0; t < s; t += 0.05) window.__game.flock.update(0.05); }, s);
  const at = async (season, hour = 13, weather = 'clear') => { await g((q) => history.replaceState(null, '', q), `?season=${season}&hour=${hour}&weather=${weather}`); await pass(26); return look(); };
  const sat = (s) => s.birds.filter((b) => b.state === 'sit' && b.visible).length;
  say('철을 정해 두지 않은 시험 화면에는 철새가 없다', (await look()).season === null);
  await put(12, 8);
  for (const [season, id, n] of [['spring', 'swallow', 3], ['summer', 'egret', 1], ['autumn', 'goose', 3], ['winter', 'tit', 3]]) {
    const s = await at(season); say(`${season}: ${id} ${n}마리가 내려앉아 있다`, s.id === id && sat(s) === n, s);
    await put(s.birds[0].x + 0.4, s.birds[0].z + 4.4); await page.waitForTimeout(700); await page.screenshot({ path: `${out}-${season}.png` });
    say(`${season}: 네 칸쯤 떨어져 있으면 그대로 있다`, sat(await look()) === n);
    // 화면에서 새를 눌러도 땅을 누른 것이 된다(백로는 물속에 있어 낚시가 되므로 뺀다)
    if (id === 'goose') { const p = await g((b) => window.__game.view.screenPoint(b.x, b.z, 0.2), s.birds[0]); await page.touchscreen.tap(p.x, p.y).catch(() => page.mouse.click(p.x, p.y)); const walks = await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 8000 }).then(() => true, () => false); say('새를 눌러도 그쪽으로 걸어간다', walks); await g(() => window.__game.character.stop()); }
    const up = await g((b) => { const f = window.__game.flock; window.__game.character.teleport(b.x + 0.5, b.z + 1.1); let high = 0, shown = 0; for (let i = 0; i < 60; i++) { f.update(0.03); for (const q of f.state.birds) if (q.state === 'jump' && q.visible) { high = Math.max(high, q.y); shown++; } } return { high, shown, flights: f.state.flights }; }, s.birds[0]);
    say(calm ? `${season}: 움직임 줄이기에서는 나는 모습 없이 사라진다` : `${season}: 다가가면 날아오른다`, calm ? up.shown === 0 && sat(await look()) === 0 : up.high > 3 && up.flights >= n, up);
    await put(12, 8); await pass(20); say(`${season}: 멀어지면 다시 내려앉는다`, sat(await look()) === n);
  }
  let s = await at('winter', 13, 'rain'); say('눈이 와도 박새는 온다', s.id === 'tit' && sat(s) === 2, s);
  await page.waitForFunction(() => { const t = window.__game.trailCritters.state.want; return t.snail === 0 && t.rabbit > 0 && window.__game.squirrels.state.want === 0; }, null, { timeout: 20000 }).catch(() => {});
  const snow = await g(() => ({ trail: window.__game.trailCritters.state.want, squirrel: window.__game.squirrels.state.want })); say('눈 오는 숲길에는 달팽이 없이 토끼가 있고 다람쥐는 없다', snow.trail.snail === 0 && snow.trail.rabbit > 0 && snow.squirrel === 0, snow);
  s = await at('spring', 22); say('밤에는 새가 없다', sat(s) === 0 && s.birds.every((b) => !b.visible), s);
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
