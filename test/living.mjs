// 정돈 둘째 묶음 "살아 있는 세계"(2026-12-04 사용자 결정)의 확인.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/living.mjs
// 1. 시간대: 정오는 테마 그대로, 밤(한국 시각 22시)은 푸른 빛과 창 불빛, 둘레에 반딧불이(확인용 주소 ?hour= 로 본다)
// 2. 바람: 숲길 나무·덤불과 숲 풀에 바람이 들어 있고 바람 시각이 흐른다. 숲길에서 가끔 잎이 떨어진다
// 3. 굴뚝 연기: 쉼터 집 가까이에서만 피운다
// 4. 새: 날아가 지나가고, 다 지나가면 사라진다
// 5. 장식 입자는 몫(300개)을 넘지 않는다
// 기다림은 실제 시간이 아니라 게임 상태로 본다(느린 CI 에서도 같은 뜻이 되게)
import { trailPoint, TRAIL_LENGTH } from '../src/forest.js';

export default async function livingTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const origin = new URL(page.url()).origin;
  const living = () => g(() => window.__game.view.living);
  const open = async (path) => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    if (await g(() => window.__game.character.place !== 'yard')) { await g(() => window.__game.travel.toggle()); await page.waitForFunction(() => window.__game.view.place === 'yard'); }
  };
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]);

  // 1. 시간대
  await open('/?hour=12');
  await place(12, 13);
  await frames(20);
  const noon = await living();
  const themeSky = await g(() => getComputedStyle(document.documentElement).getPropertyValue('--sky-bottom').trim());
  say('정오는 낮이다: 창에 불이 없고 하늘은 테마 그대로', noon.light.name === 'day' && noon.light.window === 0 && noon.light.skyBottom.toLowerCase() === themeSky.toLowerCase(), JSON.stringify({ light: noon.light, themeSky }));
  await page.screenshot({ path: `${out}-noon.png` });
  await open('/?hour=22');
  await place(12, 13);
  await page.waitForFunction(() => window.__game.view.living.fireflies >= 3, null, { timeout: 40000 }).catch(() => {});
  const night = await living();
  const sunBlue = parseInt(night.light.sun.slice(4, 6), 16) > parseInt(night.light.sun.slice(0, 2), 16);
  const skyBg = await g(() => getComputedStyle(document.documentElement).getPropertyValue('--sky-bottom-now').trim());
  say('밤(22시)은 빛이 푸르고, 내 집 창에 불이 켜지고, 하늘이 밤빛이며, 둘레에 반딧불이가 난다',
    night.light.name === 'night' && sunBlue && night.light.window > 0.8 && skyBg === '#3b5175' && night.fireflies >= 3, JSON.stringify({ light: night.light, skyBg, fireflies: night.fireflies }));
  await page.screenshot({ path: `${out}-night.png` });

  // 2. 바람과 잎 (낮)
  await open('/?hour=12');
  const p = trailPoint(TRAIL_LENGTH * 0.5);
  await place(p.x, p.z);
  await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  const windy = await g(() => {
    const kinds = new Set();
    window.__game.view.scene.traverse((o) => { if (o.material?.userData?.wind) kinds.add(o.material.customProgramCacheKey().split(':')[1]); });
    return [...kinds].sort();
  });
  const w0 = (await living()).wind;
  await frames(20);
  const w1 = (await living()).wind;
  say('숲길 나무·덤불과 숲 풀에 바람이 들어 있고, 바람 시각이 흐른다', ['trail-bush', 'trail-tree', 'tuft'].every((k) => windy.includes(k)) && w1 > w0, JSON.stringify({ windy, w0, w1 }));
  const l0 = (await living()).leaves;
  await page.waitForFunction((n) => window.__game.view.living.leaves > n, l0, { timeout: 60000 }).catch(() => {});
  say('숲길에서 가끔 잎이 떨어진다', (await living()).leaves > l0, JSON.stringify({ before: l0, after: (await living()).leaves }));
  await page.screenshot({ path: `${out}-trail.png` });

  // 3. 굴뚝 연기: 마당(먼 곳)에서는 피우지 않고, 쉼터 집 가까이에서 피운다
  await place(12, 13);
  await page.waitForFunction(() => !window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  const s0 = (await living()).smoke;
  await frames(60);
  const s1 = (await living()).smoke;
  const near = trailPoint(TRAIL_LENGTH - 6);
  await place(near.x, near.z);
  await page.waitForFunction((n) => window.__game.view.living.smoke >= n + 3, s1, { timeout: 40000 }).catch(() => {});
  const s2 = (await living()).smoke;
  say('굴뚝 연기는 쉼터 집 가까이에서만 피운다', s1 === s0 && s2 >= s1 + 3, JSON.stringify({ far: s1 - s0, near: s2 - s1 }));

  // 4. 새
  await place(12, 13);
  await page.waitForFunction(() => !window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
  await g(() => window.__game.view.launchBird());
  await frames(3);
  const flying = (await living()).birds;
  await page.screenshot({ path: `${out}-bird.png` });
  await page.waitForFunction(() => !window.__game.view.living.birds.flying, null, { timeout: 90000 }).catch(() => {});
  const gone = (await living()).birds;
  say('새는 날아가 지나가고, 다 지나가면 사라진다', flying.flying && flying.visible >= 1 && !gone.flying && gone.visible === 0, JSON.stringify({ flying, gone }));

  // 5. 장식 몫
  const decor = await g(() => {
    const v = window.__game.view, p = window.__game.character.pos;
    for (let i = 0; i < 400; i++) v.fx.emit({ look: 'star', count: 1, life: 3, at: { x: p.x, y: 1, z: p.z } }, v.scene, { decor: true });
    return { decor: v.living.decor, left: v.fx.emit({ look: 'star', count: 5, life: 1, at: { x: p.x, y: 1, z: p.z } }) };
  });
  say('장식 입자는 300개까지만이고, 그래도 행동의 결과 입자는 뿜는다', decor.decor <= 300 && decor.left === 5, JSON.stringify(decor));
}
