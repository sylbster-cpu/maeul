// 마을 안내의 목록: 열세 장소가 그림과 함께 보이고, 지금 있는 곳이 표시되고, 누르면 그곳으로 걸어간다.
// 실행: node tools/serve.mjs 를 띄워 두고
//   TOUCH=1 node tools/shot.mjs / shots/village-guide 390 844 test/village-guide.mjs
// 2026-12-20 GPT 초안(#114)의 화면과 시험을 옮기고(2026-12-23), 낮은 세로 화면, 걸어서 닿은 자리의 현재 위치, 집 안에서 열었을 때를 더했다.
import { DESTINATIONS } from '../src/village-life-rules.js';

export default async function villageGuide(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const start = page.viewportSize();
  const open = async () => {
    await page.getByRole('button', { name: '마을 안내', exact: true }).tap();
    await page.locator('.guide-places').waitFor();
  };
  const shape = () => g(() => {
    const d = document.querySelector('dialog[open]'), box = d.getBoundingClientRect();
    const places = [...d.querySelectorAll('.guide-places button')];
    return {
      overX: d.scrollWidth - d.clientWidth, overY: d.scrollHeight - d.clientHeight,
      inView: box.top >= 0 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
      ids: places.map((b) => b.dataset.destination), labels: places.map((b) => b.querySelector('strong').firstChild.textContent),
      notes: places.map((b) => b.querySelector('small').textContent), icons: places.filter((b) => b.querySelector('svg path')?.getAttribute('d')).length,
      minButton: Math.min(...[...d.querySelectorAll('button')].map((b) => Math.min(b.offsetHeight, b.offsetWidth))),
      minFont: Math.min(...[...d.querySelectorAll('strong, strong span, small, p, .life-close')].filter((e) => e.getClientRects().length).map((e) => parseFloat(getComputedStyle(e).fontSize))),
      // 글이 단추 밖으로 넘치지 않는다
      clipped: places.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.dataset.destination),
      // 그림이 글 위에 있는가(세로 배치. 한 줄을 다 쓰는 마지막 칸은 넓어서 보지 않는다). 가로 배치에서는 그림 옆에 글이 온다
      stacked: places.filter((b) => b.clientWidth < b.parentElement.clientWidth * 0.6).every((b) => b.querySelector('svg').getBoundingClientRect().bottom <= b.querySelector('strong').getBoundingClientRect().top + 1),
      // 이름이 몇 줄로 꺾였는가(가장 많이 꺾인 것). 좁은 칸에서 한두 글자씩 끊기면 늘어난다
      titleLines: Math.max(...places.map((b) => { const t = b.querySelector('strong'); return Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight)); })),
      disabled: places.filter((b) => b.disabled).length, current: d.querySelector('[aria-current=location]')?.dataset.destination || null,
      text: d.querySelector('p').textContent,
    };
  });

  // 1. 목록의 모양(네 화면 크기)
  await open();
  let w = await shape();
  say('열세 장소가 정해진 순서대로 이름, 설명, 그림과 함께 나온다', w.ids.join() === DESTINATIONS.map((d) => d.id).join() && w.labels.join() === DESTINATIONS.map((d) => d.label).join()
    && w.icons === 13 && w.notes.every((t, i) => t.length >= 2 && t !== DESTINATIONS[i].about) && new Set(w.notes).size === 13 && w.text === '갈 곳을 누르면 그곳까지 걸어갑니다.' && w.disabled === 0, { ids: w.ids, notes: w.notes });
  for (const [width, height] of [[320, 568], [360, 640], [844, 390], [568, 320]]) {
    await page.setViewportSize({ width, height }); await frames(3);
    w = await shape();
    await page.screenshot({ path: `${out}-${width}.png` });
    say(`${width}×${height}: 창이 화면 안에 있고 스크롤 없이 다 보이며, 단추는 44px 이상, 글자는 12px 이상이고 글이 넘치지 않는다`,
      w.inView && w.overX === 0 && w.overY === 0 && w.minButton >= 44 && w.minFont >= 12 && w.clipped.length === 0,
      { overX: w.overX, overY: w.overY, inView: w.inView, minButton: w.minButton, minFont: w.minFont, clipped: w.clipped });
  }
  // 주소창이 높이를 줄인 작은 휴대폰(세로인데 낮다). 가로용 배치가 걸리면 좁은 칸에서 글이 한두 글자씩 끊긴다. 넘치는 만큼은 창 안에서 스크롤한다
  await page.setViewportSize({ width: 320, height: 480 }); await frames(3);
  w = await shape();
  await page.screenshot({ path: `${out}-320x480.png` });
  say('320×480(낮은 세로): 그림 아래에 글이 오는 세로 배치 그대로이고, 창이 화면 안에 있으며 글이 넘치지 않는다',
    w.stacked && w.inView && w.overX === 0 && w.minButton >= 44 && w.clipped.length === 0 && w.titleLines <= 2, { stacked: w.stacked, inView: w.inView, overY: w.overY, titleLines: w.titleLines, clipped: w.clipped });
  await page.setViewportSize(start); await frames(3);

  // 2. 누르면 창이 닫히고 그곳으로 걸어간다
  await page.tap('[data-destination=farm]');
  await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 5000 }).catch(() => {});
  const going = await g(() => ({ open: !!document.querySelector('dialog[open]'), walking: window.__game.character.walking, title: document.querySelector('.guide-walk:not([hidden]) strong')?.textContent || '' }));
  say('초원의 밭을 누르면 창이 닫히고 걷기 시작하며 어디로 가는지 알린다', !going.open && going.walking && going.title === '초원의 밭 가는 길', going);
  // 그리기를 기다리지 않고 걸음만 돌려 열 곳에 모두 닿는지 본다(길이 끊긴 목적지가 없어야 한다)
  const walked = await g((dests) => {
    const c = window.__game.character;
    const finish = (d) => { let n = 0; while (c.walking && n++ < 2400) c.update(1 / 60); return !c.routeBlocked && Math.hypot(c.pos.x - d.x, c.pos.z - d.z) < 2.1; };
    const farm = dests.find((d) => d.id === 'farm');
    const results = [['farm(누름)', finish(farm)]];
    for (const d of dests) { c.setPlace('yard', 12, 12.6, 0); c.goTo(d.x, d.z); results.push([d.id, finish(d)]); }
    // 마지막에는 밭으로 걸어가 닿은 자리에 그대로 선다(밭의 점은 막혀 있어 0.6칸쯤 떨어져 선다. 순간이동으로 점 위에 세우면 판정 거리를 지키지 못한다)
    c.setPlace('yard', 12, 12.6, 0); c.goTo(farm.x, farm.z); finish(farm);
    results.push(['밭에 닿은 자리까지의 거리', Math.hypot(c.pos.x - farm.x, c.pos.z - farm.z) > 0.3 && Math.hypot(c.pos.x - farm.x, c.pos.z - farm.z) < 2.1]);
    return results;
  }, DESTINATIONS.map((d) => ({ id: d.id, x: d.x, z: d.z })));
  say('집 앞에서 열 곳 모두 길이 이어져 2.1칸 안에 닿는다', walked.every(([, ok]) => ok), walked);

  // 3. 지금 있는 곳
  await frames(4);
  await open();
  w = await shape();
  await page.screenshot({ path: `${out}-here.png` });
  say('밭까지 걸어가 열면 초원의 밭에 "현재 위치"가 붙는다(한 곳에만)', w.current === 'farm' && await page.locator('[aria-current=location]').count() === 1
    && (await page.locator('[aria-current=location] strong span').textContent()) === '현재 위치' && w.overY === 0, { current: w.current, overY: w.overY });
  // "현재 위치"가 붙으면 그 칸이 한 줄 길어진다. 가장 작은 세로와 가로에서도 다 들어가는가
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height }); await frames(3);
    w = await shape();
    await page.screenshot({ path: `${out}-here-${width}.png` });
    say(`${width}×${height}: "현재 위치"가 붙어도 스크롤 없이 다 보이고 글이 넘치지 않는다`, w.current === 'farm' && w.inView && w.overX === 0 && w.overY === 0 && w.minButton >= 44 && w.minFont >= 12 && w.clipped.length === 0,
      { overY: w.overY, inView: w.inView, minButton: w.minButton, minFont: w.minFont, clipped: w.clipped });
  }
  await page.setViewportSize(start); await frames(3);
  // 이미 있는 곳을 누르면 걷는다고 알리지 않는다
  const spot = await g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  await page.tap('[data-destination=farm]'); await frames(4);
  const stay = await g((from) => { const c = window.__game.character; return { open: !!document.querySelector('dialog[open]'), walking: c.walking, moved: Math.hypot(c.pos.x - from.x, c.pos.z - from.z), toast: document.getElementById('toast').textContent }; }, spot);
  // 그곳에서 할 수 있는 일을 보이거나 알리는 것은 test/guide-walk.mjs 가 본다
  say('"현재 위치"인 곳을 누르면 창이 닫히고 걷지 않는다', !stay.open && !stay.walking && stay.moved < 0.01, stay);
  await open();
  await page.tap('.life-close');
  say('닫기를 누르면 닫힌다', await page.locator('dialog[open]').count() === 0);
  await g(() => { window.__game.character.setPlace('yard', 30, -8, 0); window.__game.view.snapFocus(30, -8); }); await frames(4);
  await open();
  w = await shape();
  say('어느 곳과도 가깝지 않으면 "현재 위치"가 붙지 않는다', w.current === null, { current: w.current });
  await page.tap('.life-close');

  // 4. 집 안에서는 고를 수 없다
  await g(() => window.__game.travel.toggle?.());
  await page.waitForFunction(() => window.__game.character.place !== 'yard', null, { timeout: 5000 }).catch(() => {});
  const inside = await g(() => window.__game.character.place);
  if (inside !== 'yard') {
    await frames(6);
    await open();
    w = await shape();
    await page.screenshot({ path: `${out}-inside.png` });
    say('집 안에서 열어도 열세 곳을 모두 고를 수 있다', w.text === '갈 곳을 누르면 그곳까지 걸어갑니다.' && w.disabled === 0 && w.current === null, { 글: w.text, 꺼진단추: w.disabled });
    await page.locator('[data-destination=plaza]').tap({ force: true });
    await page.waitForFunction(() => window.__game.character.place === 'yard' && window.__game.character.walking, null, { timeout: 9000 }).catch(() => {});
    const after = await g(() => ({ place: window.__game.character.place, to: window.__game.character.destination, open: !!document.querySelector('dialog[open]'), title: document.querySelector('.guide-walk strong')?.textContent }));
    say('고르면 밖으로 나가 그곳으로 걸어간다', after.place === 'yard' && !after.open && after.title === '마을 광장 가는 길' && !!after.to && Math.hypot(after.to.x - 12.5, after.to.z + 21.5) < 1.5, after);
  } else say('집 안으로 들어가 안내를 열어 본다', false, '집 안으로 들어가지 못했습니다');
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
