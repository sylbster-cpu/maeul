// 움직임 줄이기를 켠 기기에서 살아 있는 세계(정돈 둘째 묶음, 2026-12-04)는 멈춰 있다(GPT 사전 검토: calm 에서 정지).
//   TOUCH=1 CALM=1 node tools/shot.mjs / <출력> 390 844 test/living-calm.mjs
// 바람이 들지 않고, 잎·연기·반딧불이·새가 나지 않는다. 시간대 빛깔과 창 불빛은 움직임이 아니므로 그대로 바뀐다
import { trailPoint, TRAIL_LENGTH } from '../src/forest.js';

export default async function livingCalm(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const origin = new URL(page.url()).origin;
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]);
  await page.goto(origin + '/?hour=22');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  const reduced = await g(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (await g(() => window.__game.character.place !== 'yard')) { await g(() => window.__game.travel.toggle()); await page.waitForFunction(() => window.__game.view.place === 'yard'); }
  await place(12, 13);
  await g(() => window.__game.view.launchBird());
  await frames(80);
  const yard = await g(() => window.__game.view.living);
  say('움직임 줄이기: 밤빛과 창 불빛은 바뀌지만 반딧불이와 새는 나지 않는다', reduced && yard.light.name === 'night' && yard.light.window > 0.8 && yard.fireflies === 0 && yard.birds.flights === 0 && yard.decor === 0, JSON.stringify({ reduced, light: yard.light, fireflies: yard.fireflies, birds: yard.birds }));
  await page.screenshot({ path: `${out}-night.png` });
  const near = trailPoint(TRAIL_LENGTH - 6);
  await place(near.x, near.z);
  await frames(160);
  const trail = await g(() => {
    const v = window.__game.view, kinds = [];
    v.scene.traverse((o) => { if (o.material?.userData?.wind) kinds.push(o.material.customProgramCacheKey()); });
    return { ...v.living, windy: kinds.length };
  });
  say('움직임 줄이기: 숲길에 바람이 들지 않고 잎·굴뚝 연기가 나지 않는다', trail.windy === 0 && trail.wind === 0 && trail.leaves === 0 && trail.smoke === 0, JSON.stringify({ windy: trail.windy, wind: trail.wind, leaves: trail.leaves, smoke: trail.smoke }));
}
