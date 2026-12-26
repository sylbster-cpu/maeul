// 움직임 줄이기를 켠 기기에서 살아 있는 세계(정돈 둘째 묶음, 2026-12-04)는 멈춰 있다(GPT 사전 검토: calm 에서 정지).
//   TOUCH=1 CALM=1 node tools/shot.mjs / <출력> 390 844 test/living-calm.mjs
// 바람이 들지 않고, 잎·연기·반딧불이·새가 나지 않는다. 시간대 빛깔과 창 불빛은 움직임이 아니므로 그대로 바뀐다
// 순간의 연출(정돈 셋째 묶음: 주울 때 몸 숙이기, 작은 불꽃, 낚은 카드 흔들림)도 없다
import { trailPoint, TRAIL_LENGTH } from '../src/forest.js';

export default async function livingCalm(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const origin = new URL(page.url()).origin;
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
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
  // 순간의 연출(정돈 셋째 묶음, 2026-12-04)도 멈춰 있다: 몸을 숙이지 않고, 불꽃을 뿜지 않고, 낚은 카드가 흔들리지 않는다
  const moment = await g(async () => {
    const { PRESETS } = await import('./src/particles.js');
    const { view, character } = window.__game;
    character.bow();
    let bow = 0;
    for (let i = 0; i < 8; i++) { await new Promise((r) => requestAnimationFrame(r)); bow = Math.max(bow, character.bowAmount); }
    const made = view.fx.emit(PRESETS.firework({ x: 12, y: 0.2, z: 13 }, { x: 12, y: 4, z: 13 }));
    const card = document.getElementById('catch-card');
    const was = { hidden: card.hidden, tier: card.dataset.tier };
    card.hidden = false; card.dataset.tier = '2'; card.classList.add('landed');
    const animation = getComputedStyle(card).animationName;
    card.hidden = was.hidden; card.classList.remove('landed');
    if (was.tier === undefined) delete card.dataset.tier; else card.dataset.tier = was.tier;
    return { bow, made, sparks: view.fx.countOf('spark'), animation };
  });
  say('움직임 줄이기: 주울 때 몸을 숙이지 않고, 불꽃을 뿜지 않고, 낚은 카드가 흔들리지 않는다', moment.bow === 0 && moment.made === 0 && moment.sparks === 0 && moment.animation === 'none', JSON.stringify(moment));
  // 가로 화면에는 드문 물고기의 흔들림을 켜는 규칙이 따로 있다(page.html, 2026-12-23). 움직임 줄이기에서는 그 규칙도 꺼져 있어야 한다
  const tall = page.viewportSize();
  await page.setViewportSize({ width: 844, height: 390 });
  const wideCard = await g(() => {
    const card = document.getElementById('catch-card'), was = { hidden: card.hidden, tier: card.dataset.tier };
    const read = (tier) => { card.dataset.tier = tier; return getComputedStyle(card).animationName; };
    card.hidden = false; card.classList.add('landed');
    const animation = [read('1'), read('2')];
    card.hidden = was.hidden; card.classList.remove('landed');
    if (was.tier === undefined) delete card.dataset.tier; else card.dataset.tier = was.tier;
    return { animation, wide: matchMedia('(orientation:landscape) and (max-height:520px)').matches };
  });
  await page.setViewportSize(tall);
  say('움직임 줄이기: 가로 화면에서도 낚은 카드가 흔들리지 않는다', wideCard.wide && wideCard.animation.every((a) => a === 'none'), JSON.stringify(wideCard));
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
