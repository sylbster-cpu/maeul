// 비 올 때 길에 고이는 물웅덩이(2026-12-23, 14단계)의 확인. 확인용 주소 ?weather= 로 날씨를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/puddles.mjs
// 맑을 때는 웅덩이가 없다. 비가 오면 숲의 흙길과 숲길에 웅덩이가 차오르고 빗방울 물결이 번진다. 웅덩이를 눌러 걸어가면
// 발밑에 물결이 인다(웅덩이는 누름을 가로채지 않는다). 날이 개면 마른다. 움직임 줄이기(CALM=1)에서는 물결이 없다.
// 숲길(뒤따르는 카메라)의 웅덩이도 하나 밟아 본다. 비 갠 뒤 40분에 걸쳐 마르는 것과 물결이 물 밖으로 나가지 않는 것은 단위 시험(test/puddles.test.mjs)이 본다
import { trailPoint, trailNearest } from '../src/forest.js';

export default async function puddleTour(page, { out, logs }) {
  const calm = process.env.CALM === '1';
  const cdp = process.env.TOUCH === '1' ? await page.context().newCDPSession(page) : null;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const tap = async (x, y) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
  };
  const weather = (w) => g((v) => history.replaceState(null, '', `?hour=13&weather=${v}`), w);
  const look = () => g(() => { const s = window.__game.puddles.state; return { level: s.level, target: s.target, raining: s.raining, visible: s.visible, opacity: s.opacity, rings: s.rings, splashes: s.splashes }; });
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  const settledPoint = async (x, z) => {
    let p = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
    for (let i = 0; i < 60; i++) { await frames(4); const q = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]); const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5; p = q; if (still) break; }
    return p;
  };
  // 화면 여러 장에 걸쳐 물결이 가장 많았을 때의 수
  const mostRings = (n) => g((k) => new Promise((done) => { let most = 0, i = 0; const step = () => { most = Math.max(most, window.__game.puddles.state.rings); if (++i >= k) return done(most); requestAnimationFrame(step); }; step(); }), n);

  // 자동 시험은 낮 12시·맑음으로 열린다(tools/shot.mjs)
  const start = await look();
  const spots = await g(() => window.__game.puddles.state.spots);
  say('맑을 때는 웅덩이가 없다', start.level === 0 && !start.visible && start.rings === 0 && spots.length === 7, start);
  // 숲 들머리의 웅덩이에서 1.6칸 떨어진 흙길에 선다
  const spot = spots[0];
  await place(spot.x + 1.6, spot.z); await frames(10);
  await weather('rain');
  const filling = await page.waitForFunction(() => { const s = window.__game.puddles.state; return s.raining && s.level > 0.05 && s.level < 0.9 && s.visible; }, null, { timeout: 60000 }).then(() => true, () => false);
  say('비가 오면 웅덩이가 천천히 차오른다', filling, await look());
  const full = await page.waitForFunction(() => window.__game.puddles.state.level >= 0.99, null, { timeout: 170000 }).then(() => true, () => false);
  say('웅덩이가 다 찬다', full && (await look()).visible, await look());
  const rainRings = await mostRings(150);
  say(calm ? '움직임 줄이기: 빗방울 물결이 없다' : '비가 오는 동안 웅덩이에 빗방울 물결이 번진다', calm ? rainRings === 0 : rainRings >= 3, { rainRings });
  await page.screenshot({ path: `${out}-1-rain.png` });
  // 웅덩이를 누른다. 웅덩이는 누름을 가로채지 않으므로 그 자리로 걸어가고, 웅덩이를 밟는 동안 발밑에 물결이 인다
  const p = await settledPoint(spot.x, spot.z);
  const before = await look();
  await tap(p.x, p.y);
  const walking = await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 10000 }).then(() => true, () => false);
  say('웅덩이를 누르면 그곳으로 걸어간다(웅덩이가 누름을 가로채지 않는다)', walking, p);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 }).catch(() => {});
  await frames(5);
  const stood = await g(([x, z]) => { const c = window.__game.character.pos; return +Math.hypot(c.x - x, c.z - z).toFixed(2); }, [spot.x, spot.z]);
  const after = await look();
  say(calm ? '움직임 줄이기: 웅덩이를 밟아도 물결이 없다' : '웅덩이를 밟고 지나가면 발밑에 물결이 인다', stood < 0.5 && (calm ? after.splashes === before.splashes : after.splashes > before.splashes), { stood, before: before.splashes, after: after.splashes });
  // 숲길의 웅덩이: 세 칸 앞에 서서(뒤따르는 카메라) 웅덩이를 눌러 걸어간다
  const far = spots.filter((v) => v.where === 'trail')[1], from = trailPoint(trailNearest(far.x, far.z).s - 3);
  await place(from.x, from.z); await frames(20);
  const fp = await settledPoint(far.x, far.z);
  // 화면 안이다. 단추에 가리지 않았는지는 아래에서 그 자리를 눌러 걸어가는 것으로 본다(가로 화면은 아래 여유가 좁다)
  const onScreen = fp.x > 10 && fp.x < page.viewportSize().width - 10 && fp.y > 60 && fp.y < page.viewportSize().height - 60;
  const beforeFar = await look();
  await tap(fp.x, fp.y);
  await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 10000 }).catch(() => {});
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 }).catch(() => {});
  await frames(5);
  const stoodFar = await g(([x, z]) => { const c = window.__game.character.pos; return +Math.hypot(c.x - x, c.z - z).toFixed(2); }, [far.x, far.z]);
  const afterFar = await look();
  say(calm ? '움직임 줄이기: 숲길의 웅덩이를 밟아도 물결이 없다' : '숲길의 웅덩이도 화면에 보이고, 밟으면 물결이 인다', onScreen && stoodFar < 0.5 && afterFar.visible && (calm ? afterFar.splashes === beforeFar.splashes : afterFar.splashes > beforeFar.splashes), { fp, stoodFar, before: beforeFar.splashes, after: afterFar.splashes });
  await page.screenshot({ path: `${out}-2-trail.png` });
  // 날이 개면 빗방울 물결이 멈추고 웅덩이가 마른다(확인용 날씨에서는 12초쯤. 실제로는 비 갠 뒤 40분에 걸쳐 마른다)
  await weather('clear');
  const drying = await page.waitForFunction(() => { const s = window.__game.puddles.state; return !s.raining && s.level < 0.95 && s.level > 0.05; }, null, { timeout: 60000 }).then(() => true, () => false);
  // 떨어져 있던 물결이 다 번진 뒤로는 새 물결이 없다(움직임 줄이기에서는 처음부터 없다)
  const faded = await page.waitForFunction(() => window.__game.puddles.state.rings === 0, null, { timeout: 30000 }).then(() => true, () => false);
  const still = await mostRings(60);
  say(calm ? '움직임 줄이기: 날이 갠 뒤에도 물결이 없다' : '날이 개면 빗방울 물결이 멈춘다', drying && faded && still === 0, { still, ...(await look()) });
  const dry = await page.waitForFunction(() => { const s = window.__game.puddles.state; return s.level === 0 && !s.visible; }, null, { timeout: 120000 }).then(() => true, () => false);
  say('날이 개면 웅덩이가 마른다', dry, await look());
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
