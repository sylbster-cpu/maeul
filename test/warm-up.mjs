// 처음 누를 때와 처음 보는 곳에서 끊기지 않게 미리 해 두는 일(src/warm-up.js). 2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요"
//   TOUCH=1 node tools/shot.mjs / shots/warm-up 390 844 test/warm-up.mjs
// 걸린 시간은 기계마다 달라 재지 않는다. 다 해 둔 다음 마을을 돌 때 새로 만드는 프로그램이 없는지를 본다
export default async function warmUp(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const programs = () => g(() => window.__game.view.renderer.info.programs.length);
  await g(() => window.__game.view.renderer.setPixelRatio(0.2)); // 그림은 보지 않으므로 작게 그려 빨리 돈다
  await page.waitForFunction(() => window.__game.warmUp.state.left === 0, null, { timeout: 180000 });
  const state = await g(() => window.__game.warmUp.state), ready = await programs();
  say('놀이가 시작된 뒤 땅의 셈과 그릴 준비를 다 마친다', state.walk && state.made > 100, state);
  const seen = [];
  for (const [name, x, z] of [['숲', -6, -4], ['광장', 12, -22], ['농원', 9, -46], ['초원', 46, -28], ['연못', 24.6, 18], ['바닷가', 12, 28], ['숲길', -26, -3], ['집 앞', 12, 14]]) {
    await g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]); await frames(12);
    seen.push([name, await programs() - ready]);
  }
  say('그 뒤에는 마을 어디를 가도 새로 만드는 프로그램이 없다', seen.every(([, more]) => more <= 1), seen); // 하나는 그 사이 새로 나온 것(잡힌 곤충, 물결 같은 것)의 몫으로 둔다
  // 나무를 누르고, 걷는 도중에 다른 곳을 눌러도 걸음이 이어진다
  await g(() => { window.__game.character.setPlace('yard', 9, -46, 0); window.__game.view.snapFocus(9, -46); }); await frames(6);
  const tap = async (x, y, z) => { const at = await g(([a, b, c]) => { const v = window.__game.view, p = v.camera.position.clone().set(a, b, c).project(v.camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }, [x, y, z]); await page.touchscreen.tap(...at); };
  await tap(4.5, 2, -48.5); await frames(6); const toTree = await g(() => ({ walking: window.__game.character.walking, to: window.__game.character.destination }));
  await tap(12, 0, -46); await frames(2); const turned = await g(() => ({ walking: window.__game.character.walking, to: window.__game.character.destination }));
  say('나무를 누르면 그 앞으로 걷고, 도중에 다른 곳을 누르면 그리로 돌아선다', toTree.walking && toTree.to?.x === 5.5 && turned.walking && Math.hypot(turned.to.x - 12, turned.to.z + 46) < 0.6, { toTree, turned });
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 });
  const end = await g(() => ({ ...window.__game.character.pos })); say('누른 곳에 닿는다', Math.hypot(end.x - 12, end.z + 46) < 0.7, end);
  say('화면 오류가 없다', !errors.length, errors);
}
