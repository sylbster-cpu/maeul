// 숲길의 토끼와 달팽이(2026-12-23, 14단계)의 확인. 확인용 주소 ?hour= 와 ?weather= 로 때를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/trail-critters.mjs
// 맑은 낮에는 토끼 한 마리(새벽과 저녁에는 두 마리)가 쉼터로 가는 숲길 가에 앉아 있다. 길을 걸어 다가가면 숲 속으로 뛰어 달아나고,
// 멀어지면 조금 뒤에 다시 나온다. 비가 오면 토끼 대신 달팽이 두 마리가 나온다. 맑은 밤에는 둘 다 없다.
// 움직임 줄이기(CALM=1)에서는 뛰는 모습 없이 사라진다.
// 토끼 자리는 날마다 다르다. 시험은 날을 정해 두고 돈다(window.__when.day): 화면 너비 390 은 첫째, 844 는 둘째, 그 밖(360)은 셋째 자리가
// 낮의 토끼 자리가 되는 날이다. CI 가 세 화면을 돌리므로 세 자리를 모두 걸어 본다. DAY=0|1|2 로 바꿔 돌릴 수 있다
import { trailPoint } from '../src/forest.js';

export default async function trailCritterTour(page, { out, logs }) {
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
  const at = (hour, weather) => g(([h, w]) => history.replaceState(null, '', `?hour=${h}&weather=${w}`), [hour, weather]);
  const look = () => g(() => window.__game.trailCritters.state);
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  // 숲길의 s 자리(중심선 위)에 세우고 뒤따르는 카메라가 자리 잡기를 기다린다
  const onTrailAt = async (s) => {
    const p = trailPoint(s); await place(p.x, p.z); await frames(5);
    await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 15000 }).catch(() => {});
    await frames(20);
  };
  // 카메라가 멈춘 뒤의 화면 좌표
  const settledPoint = async (x, z) => {
    let p = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
    for (let i = 0; i < 60; i++) {
      await frames(4);
      const q = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5; p = q;
      if (still) break;
    }
    return p;
  };
  // 토끼가 r 마리(오늘의 차례가 r 보다 작은 자리), 달팽이가 n 마리 나와 있고 드나드는 중인 동물이 없을 때까지 기다린다
  const waitFor = (r, n, timeout = 170000) => page.waitForFunction(([rr, nn]) => { const s = window.__game.trailCritters.state; return s.want.rabbit === rr && s.want.snail === nn && s.rabbits.every((c, i) => c.state === (s.ranks[i] < rr ? 'sit' : 'away')) && s.snails.every((c, i) => c.state === (i < nn ? 'sit' : 'away')); }, [r, n], { timeout }).then(() => true, () => false);

  // 자동 시험은 낮 12시·맑음으로 열린다(tools/shot.mjs). 주민은 집 앞에서 시작한다. 날을 정하고 그 날의 자리로 바뀌기를 기다린다
  const width = await g(() => innerWidth);
  const day = process.env.DAY !== undefined ? Number(process.env.DAY) : ({ 390: 0, 844: 1 }[width] ?? 2);
  await g((d) => { window.__when = { ...(window.__when || {}), day: d }; }, day);
  await page.waitForFunction((d) => window.__game.trailCritters.state.ranks[d] === 0, day, { timeout: 30000 }).catch(() => {});
  say(`날 ${day}: 낮의 토끼 자리는 ${day + 1}째 자리다`, await waitFor(1, 0), await look());
  const start = await look(); // runs 에는 날을 바꿀 때 자리를 옮긴 토끼도 들어 있으므로 여기서부터 늘어난 수로 본다
  const first = start.ranks.indexOf(0), second = start.ranks.indexOf(1);
  say('맑은 낮: 숲길 가에 토끼 한 마리가 앉아 있고 달팽이는 없다', start.want.rabbit === 1 && start.want.snail === 0 && start.rabbits.every((c, i) => (c.state === 'sit' && c.visible) === (i === first)) && start.snails.every((c) => c.state === 'away' && !c.visible), start);
  // 토끼의 6칸 앞(마을 쪽) 길 위에 선다. 달아나는 거리(2.4칸) 밖이다
  const rabbit = start.rabbits[first];
  await onTrailAt(rabbit.s - 6);
  const view = await g(() => ({ chasing: window.__game.view.chasing, on: window.__game.trail.on }));
  const calmly = await look();
  say('6칸 앞 길 위에서는 토끼가 달아나지 않는다(뒤따르는 카메라)', view.chasing && calmly.rabbits[first].state === 'sit' && calmly.runs === start.runs, { view, rabbit: calmly.rabbits[first] });
  await page.screenshot({ path: `${out}-1-rabbit.png` });
  // 길을 따라 토끼 옆까지 걸어간다. 달아나는 동안의 모습(보였는지, 얼마나 높이 뛰었는지, 길에서 얼마나 멀어졌는지)을 화면마다 적어 둔다
  await g((i) => { window.__watch = new Promise((done) => { let high = 0, far = 0, shown = false; const t0 = performance.now(); const step = () => { const c = window.__game.trailCritters.state.rabbits[i]; if (c.state === 'jump' && c.visible) { shown = true; high = Math.max(high, c.y); far = Math.max(far, Math.hypot(c.at[0] - c.x, c.at[1] - c.z)); } if (c.state === 'away' || performance.now() - t0 > 120000) return done({ high, far, shown, state: c.state }); requestAnimationFrame(step); }; step(); }); }, first);
  const size = await g(() => ({ w: innerWidth, h: innerHeight }));
  let target = null;
  for (let ahead = 1; ahead >= -1.5 && !target; ahead -= 0.5) { // 사람처럼 화면에 보이는 길을 누른다. 토끼 옆 1.5칸 앞까지면 달아나는 거리 안이다
    const q = trailPoint(rabbit.s + ahead), p = await settledPoint(q.x, q.z);
    if (p.x > 12 && p.x < size.w - 12 && p.y > 70 && p.y < size.h - 150) target = { ...p, ahead };
  }
  if (target) await tap(target.x, target.y);
  const walking = target && await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 10000 }).then(() => true, () => false);
  say('토끼 옆의 길을 누르면 그곳으로 걸어간다', !!walking, target || '누를 자리가 화면에 없다');
  const seen = await g(() => window.__watch);
  say(calm ? '움직임 줄이기: 뛰는 모습을 그리지 않고 바로 사라진다' : '다가가면 토끼가 숲 속으로 뛰어 달아난다', seen.state === 'away' && (calm ? !seen.shown : seen.shown && seen.high > 0.15 && seen.far > 1.5), seen);
  const after = await look();
  say('달아난 토끼는 보이지 않는다', after.runs === start.runs + 1 && !after.rabbits[first].visible && after.rabbits[first].state === 'away', after.rabbits[first]);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 }).catch(() => {});
  // 멀어지면 조금 뒤(게임 시계 14초)에 다시 나온다
  await place(12, 8);
  say('멀어지면 조금 뒤에 같은 자리에 다시 나온다', await waitFor(1, 0), (await look()).rabbits);

  await at(13, 'rain');
  const wet = await waitFor(0, 2);
  const rain = await look();
  say('비가 오면 토끼는 없고 달팽이 두 마리가 나온다', wet && rain.rabbits.every((c) => !c.visible) && rain.snails.every((c) => c.visible), rain);
  // 달팽이 바로 옆 길 한가운데(1.35칸)에 선다: 숨지 않는다
  const which = day % 2, snail = rain.snails[which];
  await onTrailAt(snail.s); await frames(60);
  say('길 한가운데를 지나가는 것만으로는 달팽이가 숨지 않는다', (await look()).snails[which].state === 'sit', (await look()).snails[which]);
  // 달팽이의 2.5칸 앞 길 위에서 달팽이를 누른다. 달팽이는 누름을 가로채지 않으므로 그쪽 풀 가장자리로 걸어가고, 가까워지면 달팽이가 숨는다
  await onTrailAt(snail.s - 2.5); await frames(30);
  await page.screenshot({ path: `${out}-2-snail.png` });
  const sp = await settledPoint(snail.x, snail.z);
  await tap(sp.x, sp.y);
  const hid = await page.waitForFunction((i) => { const c = window.__game.trailCritters.state.snails[i]; return c.state === 'away' && !c.visible; }, which, { timeout: 60000 }).then(() => true, () => false);
  const near = await g(([x, z]) => { const p = window.__game.character.pos; return +Math.hypot(p.x - x, p.z - z).toFixed(2); }, [snail.x, snail.z]);
  say('달팽이를 눌러 그 곁으로 걸어가면 달팽이가 숨는다', hid && (await look()).snails[1 - which].state === 'sit', { tap: sp, near, snails: (await look()).snails });
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 30000 }).catch(() => {});
  await onTrailAt(snail.s);
  say('길 한가운데로 물러나면 달팽이가 다시 나온다', await waitFor(0, 2), (await look()).snails);
  await place(12, 8);

  await at(18, 'clear');
  const dusk = await waitFor(2, 0);
  say('맑은 저녁에는 토끼 두 마리가 나오고 달팽이는 들어간다', dusk && (await look()).rabbits[second].visible && (await look()).snails.every((c) => !c.visible), await look());
  await at(22, 'clear');
  say('맑은 밤에는 토끼도 달팽이도 없다', (await waitFor(0, 0)) && [...(await look()).rabbits, ...(await look()).snails].every((c) => !c.visible), await look());
  await at(13, 'clear');
  say('맑은 낮이 되면 다시 토끼 한 마리다', await waitFor(1, 0), await look());
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
