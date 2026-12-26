// 요리 손질(2026-12-23, 13단계 "요리·제작의 직접 조작과 연출")의 확인: 광장 작업대에서 조림·찜은 저어서, 구이는 뒤집어서 만든다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/cook.mjs
// 1. 요리 단추에는 손질해서 만든다고 적히고, 누르면 손질 화면이 열린다. 아직 재료는 줄지 않는다
// 2. 그만두면 작업대로 돌아가고 재료와 기록은 그대로다
// 3. 냄비 위에서 손가락을 둥글게 돌리면 젓는 만큼 차고, 세 바퀴면 조림이 만들어진다
// 4. 손질하다 창을 닫아도 재료는 그대로다. 단추만 여섯 번 눌러도 찜이 만들어진다
// 5. 구이: 덜 익었을 때 눌러도 벌이 없고, 익은 뒤 오래 두어도 타지 않으며, 뒤집으면 반대쪽이 익어 만들어진다
// 6. 요리가 아닌 것(어항)은 손질 없이 바로 만들어진다
import { FARM_KEY } from '../src/farming.js';
import { FISHING_KEY } from '../src/fishing.js';
import { FACILITIES } from '../src/village-life-rules.js';

export default async function cookTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
  const tapAt = async (x, y) => { await touch('touchStart', x, y); await touch('touchEnd'); };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const watchToasts = () => g(() => {
    window.__toasts = [];
    const toast = document.getElementById('toast');
    new MutationObserver(() => { if (!toast.hidden && toast.textContent) window.__toasts.push(toast.textContent); }).observe(toast, { childList: true, characterData: true, subtree: true, attributes: true });
  });
  const toasts = () => g(() => [...window.__toasts, document.getElementById('bench-note')?.textContent || ''].join(' / ')); // 작업대가 열려 있으면 창 안에 적힌다
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  const stored = (key) => g((k) => localStorage.getItem(k), key);
  const made = () => g(() => ({ ...window.__game.farm.store.state.made }));

  // 순무 4개를 거두고 고등어·붕어·감성돔 한 마리씩, 송사리 세 마리를 낚은 기록으로 시작한다
  const one = (best) => ({ best, first: '2026-12-20', count: 1 });
  await g(([farmKey, farm, fishKey, fish]) => { localStorage.setItem(farmKey, farm); localStorage.setItem(fishKey, fish); }, [FARM_KEY,
    JSON.stringify({ format: 'farm-log', version: 3, seeds: {}, plots: [null, null, null, null, null, null], crops: { turnip: { count: 4, first: '2026-12-16' } }, day: null, picked: [], made: {}, shareDay: null, shares: [] }),
    FISHING_KEY, JSON.stringify({ format: 'fishing-log', version: 2, log: { mackerel: one(30), crucian: one(20), porgy: one(41), medaka: { best: 5, first: '2026-12-20', count: 3 } } })]);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  await watchToasts();

  const openBench = async () => {
    await place(FACILITIES.work.stand.x, FACILITIES.work.stand.z); await frames(20);
    await page.locator('.life-actions:not(.farm-actions) button', { hasText: '만들기' }).tap(); await frames(4);
  };
  // 만들기 단추 누르기. 작은 화면(360×640)에서는 요리 단추가 창 아래로 넘어가 있어 누르기 전에 창이 스크롤된다.
  // 스크롤한 바로 그 화면에 누르면 가끔 예전 자리(재료가 모자라 꺼진 위쪽 단추)에 눌려 아무 일도 일어나지 않았다
  // (2026-12-23 CI 의 cook-small 에서 두 번. 컨테이너에서는 다섯 번 돌려도 나오지 않았다). 먼저 스크롤하고 화면이 자리 잡은 뒤에 누른다
  const tapMake = async (id) => {
    const button = page.locator(`button[data-make=${id}]`);
    await button.scrollIntoViewIfNeeded(); await frames(4);
    await button.tap();
  };
  const panel = () => g(() => {
    const d = document.getElementById('village-life-panel'), box = d.getBoundingClientRect();
    const stage = document.getElementById('cook-stage'), s = stage?.getBoundingClientRect();
    const sized = [...d.querySelectorAll('button:not(.cook-fish)')].map((b) => b.getBoundingClientRect().height);
    return { open: d.open, type: d.dataset.panel, heading: d.querySelector('h2')?.textContent, text: d.textContent,
      minFont: Math.min(...[...d.querySelectorAll('h2, p, button:not(.cook-fish), small')].map((e) => parseFloat(getComputedStyle(e).fontSize))),
      overflow: d.scrollWidth - d.clientWidth, top: box.top, bottom: box.bottom, vh: innerHeight, minButton: Math.min(...sized), scrollTop: d.scrollTop,
      stage: stage ? { kind: stage.dataset.kind, progress: +stage.dataset.progress, step: stage.dataset.stage, side: stage.dataset.side, ready: stage.dataset.ready, done: stage.dataset.done,
        heat: +stage.dataset.heat, inView: s.top >= 0 && s.bottom <= innerHeight && s.left >= 0 && s.right <= innerWidth, w: s.width } : null,
      line: document.getElementById('cook-line')?.textContent, bar: document.querySelector('.cook-bar i')?.style.width,
      makes: [...d.querySelectorAll('button[data-make]')].map((b) => ({ id: b.dataset.make, text: b.getAttribute('aria-label'), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true' })) };
  });
  const byId = (w, id) => w.makes.find((m) => m.id === id) || {};
  // 냄비 위에서 손가락을 from 바퀴부터 turns 바퀴 돌린다(반지름의 0.65 자리). 끝에서 손을 뗀다
  const stir = async (turns, from = 0) => {
    const pot = await g(() => { const r = document.querySelector('.cook-pot').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
    const at = (a) => [pot.x + Math.cos(a) * pot.r * 0.65, pot.y + Math.sin(a) * pot.r * 0.65];
    const start = from * Math.PI * 2, total = turns * Math.PI * 2, steps = Math.ceil(total / 0.3);
    await touch('touchStart', ...at(start));
    for (let i = 1; i <= steps; i++) await touch('touchMove', ...at(start + (total * i) / steps));
    await touch('touchEnd');
    await frames(3);
  };

  // 1. 단추와 손질 화면
  await openBench();
  let w = await panel();
  say('요리 셋의 단추에는 손질해서 만든다고 적히고, 어항 단추에는 적히지 않는다', w.type === 'craft'
    && ['mackerel_stew', 'crucian_stew', 'porgy_grill'].every((id) => byId(w, id).disabled === false && byId(w, id).text.includes('손질해서 만듭니다'))
    && byId(w, 'medaka_bowl').disabled === false && !byId(w, 'medaka_bowl').text.includes('손질'), w.makes);
  const farmBefore = await stored(FARM_KEY), fishBefore = await stored(FISHING_KEY);
  const benchAt = [w.top, w.bottom].map(Math.round).join();
  await tapMake('mackerel_stew'); await frames(4);
  w = await panel();
  say('작업대와 손질 화면은 창의 크기와 자리가 같다', [w.top, w.bottom].map(Math.round).join() === benchAt, { 작업대: benchAt, 손질: [w.top, w.bottom].map(Math.round).join() });
  say('조림 단추를 누르면 끓이는 화면이 열리고 젓는 법이 적힌다', w.open && w.type === 'cook' && w.heading === '고등어 조림 끓이기' && w.stage?.kind === 'stir'
    && w.text.includes('손가락을 둥글게 돌려 저어 주세요') && w.line === '순무와 고등어를 냄비에 담았습니다' && w.stage.progress === 0, { 제목: w.heading, 글: w.line, 무대: w.stage });
  say('손질 화면이 화면 안에 있고 냄비가 다 보이며, 단추는 44px 이상, 글자는 12px 이상이고 가로로 넘치지 않는다',
    w.top >= 0 && w.bottom <= w.vh && w.stage.inView && w.stage.w >= 150 && w.minButton >= 44 && w.minFont >= 12 && w.overflow <= 0,
    { 위: w.top, 아래: w.bottom, 화면: w.vh, 냄비너비: w.stage.w, 가장작은단추: w.minButton, 가장작은글자: w.minFont, 넘침: w.overflow });
  say('손질 화면이 열린 것만으로는 재료와 기록이 바뀌지 않는다', (await stored(FARM_KEY)) === farmBefore && (await stored(FISHING_KEY)) === fishBefore && !(await made()).mackerel_stew);
  await page.screenshot({ path: `${out}-1-pot.png` });

  // 2. 그만두기
  await page.locator('#cook-cancel').tap(); await frames(4);
  w = await panel();
  say('그만두면 작업대로 돌아가고 재료와 기록은 그대로다', w.open && w.type === 'craft' && byId(w, 'mackerel_stew').disabled === false && byId(w, 'mackerel_stew').text.includes('만든 것 0개')
    && (await stored(FARM_KEY)) === farmBefore && !(await made()).mackerel_stew, byId(w, 'mackerel_stew'));

  // 그만두기를 이어 누른 손가락: 다시 열어 그만두기와 같은 순간에 만들기 단추가 눌리게 한다
  await page.waitForTimeout(500);
  await tapMake('mackerel_stew'); await frames(4);
  const early = await g(() => { const d = document.getElementById('village-life-panel'); if (d.dataset.panel !== 'cook') return 'not-cook'; document.getElementById('cook-cancel').click();
    d.querySelector('button[data-make=medaka_bowl]')?.click(); d.querySelector('button[data-make=mackerel_stew]')?.click(); return d.dataset.panel; });
  await frames(6);
  say('그만두고 돌아온 바로 그때 눌린 만들기 단추는 받지 않는다', early === 'craft' && (await panel()).type === 'craft' && !(await made()).medaka_bowl && (await stored(FARM_KEY)) === farmBefore, { 화면: early, 만든것: await made() });
  await page.waitForTimeout(500);

  // 3. 손가락으로 젓기
  await tapMake('mackerel_stew'); await frames(4);
  const scrollBefore = (await panel()).scrollTop;
  await stir(1);
  w = await panel();
  say('냄비 위에서 한 바퀴 돌리면 삼분의 일쯤 차고 글이 바뀐다', w.type === 'cook' && w.stage.progress > 0.27 && w.stage.progress < 0.40 && w.line === '보글보글 끓어오릅니다' && w.bar !== '0%',
    { 찬정도: w.stage.progress, 글: w.line, 막대: w.bar });
  say('젓는 동안 창이 밀리지 않고, 아직 만들어지지 않았다', w.scrollTop === scrollBefore && !(await made()).mackerel_stew && (await stored(FARM_KEY)) === farmBefore, { 밀림: w.scrollTop - scrollBefore });
  await page.screenshot({ path: `${out}-3-stirring.png` });
  // 가운데만 문지르는 것은 젓는 것이 아니다
  const mid = await g(() => { const r = document.querySelector('.cook-pot').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await touch('touchStart', mid.x - 4, mid.y); for (let i = 0; i < 8; i++) await touch('touchMove', mid.x + (i % 2 ? 5 : -5), mid.y + (i % 3) - 1); await touch('touchEnd'); await frames(2);
  const afterMid = (await panel()).stage.progress;
  say('냄비 가운데만 문지르면 차지 않는다', Math.abs(afterMid - w.stage.progress) < 0.001, { 전: w.stage.progress, 후: afterMid });
  await stir(1, 1);
  w = await panel();
  say('두 바퀴째에는 양념이 배어든다고 알린다', w.type === 'cook' && w.stage.progress > 0.6 && w.stage.progress < 0.74 && w.line === '양념이 배어듭니다', { 찬정도: w.stage.progress, 글: w.line });
  await stir(1.3, 2);
  await page.waitForFunction(() => window.__game.farm.store.state.made.mackerel_stew === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await panel();
  const savedStew = JSON.parse(await stored(FARM_KEY));
  say('세 바퀴를 저으면 조림이 만들어져 농사 기록에 적히고 작업대로 돌아온다', (await made()).mackerel_stew === 1 && savedStew.made.mackerel_stew === 1 && w.type === 'craft'
    && byId(w, 'mackerel_stew').disabled === true && (await toasts()).includes('고등어 조림을 만들었습니다.'), { 만든것: await made(), 화면: w.type, 알림: (await toasts()).slice(-70) });
  say('만들어도 낚시 기록은 바뀌지 않는다', (await stored(FISHING_KEY)) === fishBefore);

  // 4. 손질하다 창을 닫기, 단추만으로 끝내기
  const farmMid = await stored(FARM_KEY);
  await page.waitForTimeout(500); // 손질에서 돌아온 뒤 0.4초는 만들기 단추를 받지 않는다
  await tapMake('crucian_stew'); await frames(4);
  await page.locator('#cook-assist').tap(); await frames(2);
  w = await panel();
  say('찜은 끼얹기 단추 한 번에 여섯째 몫이 찬다', w.type === 'cook' && w.heading === '붕어찜 찌기' && Math.abs(w.stage.progress - 1 / 6) < 0.01, { 제목: w.heading, 찬정도: w.stage.progress });
  await page.locator('#village-life-panel .life-close').tap(); await frames(4);
  say('손질하다 창을 닫으면 만들어지지 않고 재료는 그대로다', (await g(() => document.getElementById('village-life-panel').open)) === false && !(await made()).crucian_stew && (await stored(FARM_KEY)) === farmMid);
  // 다 됐다는 글이 뜬 바로 그때 닫는다(만들기 직전의 짧은 틈. 독립 검토 2026-12-23: 덜 된 때 닫는 것만으로는 이 틈을 보지 못한다)
  await openBench();
  await tapMake('crucian_stew'); await frames(4);
  const lateClose = await g(() => {
    const d = document.getElementById('village-life-panel'), b = document.getElementById('cook-assist');
    for (let i = 0; i < 6; i++) b.click();
    const at = { done: document.getElementById('cook-stage').dataset.done, line: document.getElementById('cook-line').textContent, locked: b.disabled };
    d.querySelector('.life-close').click();
    return { ...at, open: d.open };
  });
  await frames(90); // 닫은 뒤에 뒤늦게 만들어지지 않는지(만들기까지의 틈은 0.55초다)
  say('다 됐다는 글이 뜬 틈에 닫아도 뒤늦게 만들어지지 않고 재료는 그대로다', lateClose.done === 'true' && lateClose.line === '붕어찜이 다 됐습니다' && lateClose.locked === true && lateClose.open === false
    && !(await made()).crucian_stew && (await stored(FARM_KEY)) === farmMid, { 닫을때: lateClose, 만든것: await made() });
  await openBench();
  await tapMake('crucian_stew'); await frames(4);
  // 손질을 마치고 작업대로 돌아온 바로 그때 같은 자리의 다른 단추가 눌려도 받지 않는지 본다(이어 누르던 손가락)
  await g(() => {
    window.__benchClick = null;
    const d = document.getElementById('village-life-panel');
    const watch = new MutationObserver(() => {
      const b = d.dataset.panel === 'craft' && d.querySelector('button[data-make=medaka_bowl]');
      if (!b) return;
      watch.disconnect(); b.click(); window.__benchClick = { disabled: b.disabled };
    });
    watch.observe(d, { attributes: true, childList: true, subtree: true });
  });
  w = await panel();
  say('다시 열면 처음부터 손질한다', w.type === 'cook' && w.stage.progress === 0 && w.line === '순무를 깔고 붕어를 올렸습니다', { 찬정도: w.stage.progress, 글: w.line });
  let taps = 0;
  for (; taps < 12; taps++) {
    if ((await panel()).type !== 'cook' || await g(() => document.getElementById('cook-assist')?.disabled !== false)) break;
    await page.locator('#cook-assist').tap(); await frames(2);
  }
  await page.waitForFunction(() => window.__game.farm.store.state.made.crucian_stew === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  say('단추만 여섯 번 눌러도 찜이 만들어진다', taps === 6 && (await made()).crucian_stew === 1 && (await toasts()).includes('붕어찜을 만들었습니다.'), { 누른수: taps, 만든것: await made() });
  await frames(20);
  const stray = await g(() => window.__benchClick);
  say('작업대로 돌아온 바로 그때 눌린 어항 단추는 받지 않는다(이어 누른 손가락으로 다른 것이 만들어지지 않는다)', stray && stray.disabled === false && !(await made()).medaka_bowl, { 눌림: stray, 만든것: await made() });
  await page.waitForTimeout(500); // 받지 않는 시간(0.4초)이 지난 뒤에 이어 간다

  // 5. 구이
  const farmGrill = await stored(FARM_KEY);
  await page.waitForTimeout(500);
  await tapMake('porgy_grill');
  await page.waitForFunction(() => document.getElementById('cook-stage')?.dataset.kind === 'flip', null, { timeout: 15000 }).catch(() => {});
  // 열리자마자 누른다. 누른 그때의 익은 정도와 글을 함께 읽어, 덜 익은 때였는지를 따로 확인한다
  const rush = await g(() => { const st = document.getElementById('cook-stage'); const heat = +st.dataset.heat; document.getElementById('cook-assist').click(); return { heat, side: st.dataset.side, line: document.getElementById('cook-line').textContent }; });
  w = await panel();
  say('구이 단추를 누르면 굽는 화면이 열리고 뒤집는 법이 적힌다', w.type === 'cook' && w.heading === '감성돔 굽기' && w.stage?.kind === 'flip' && w.stage.side === '0'
    && w.text.includes('늦어도 타지 않습니다') && w.stage.inView && w.minButton >= 44, { 제목: w.heading, 무대: w.stage });
  say('덜 익었을 때 눌러도 뒤집히지 않고 기다리라고만 알린다', rush.heat < 1 && rush.side === '0' && rush.line === '아직 덜 익었습니다. 조금만 더 기다려 주세요', rush);
  await page.waitForFunction(() => document.getElementById('cook-stage')?.dataset.ready === 'true', null, { timeout: 60000 }).catch(() => {});
  w = await panel();
  say('한 면이 익으면 뒤집으라고 알리고 반까지 찬다', w.stage.ready === 'true' && w.stage.progress === 0.5 && w.line === '한 면이 노릇해졌습니다. 뒤집어 주세요', { 무대: w.stage, 글: w.line });
  await page.screenshot({ path: `${out}-5-ready.png` });
  await frames(90);
  w = await panel();
  say('익은 뒤 오래 두어도 타지 않고 끝나지도 않는다', w.type === 'cook' && w.stage.ready === 'true' && w.stage.progress === 0.5 && w.stage.done === 'false' && !(await made()).porgy_grill && (await stored(FARM_KEY)) === farmGrill, w.stage);
  // 생선을 손가락으로 눌러 뒤집는다
  const fish = await g(() => { const r = document.getElementById('cook-fish').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, w: r.width }; });
  say('생선은 손가락으로 누를 만큼 크다', fish.w >= 110 && fish.h >= 44, fish);
  await tapAt(fish.x, fish.y);
  w = await panel(); // 반대쪽이 익기(1.6초) 전에 바로 읽는다
  say('생선을 누르면 뒤집히고 반대쪽을 굽는다고 알린다', w.type === 'cook' && w.stage.side === '1' && w.stage.ready === 'false' && w.stage.done === 'false' && w.line === '뒤집었습니다. 반대쪽을 굽습니다', { 무대: w.stage, 글: w.line });
  await page.screenshot({ path: `${out}-5-flipped.png` });
  await page.waitForFunction(() => window.__game.farm.store.state.made.porgy_grill === 1, null, { timeout: 60000 }).catch(() => {});
  await frames(6);
  w = await panel();
  say('반대쪽이 익으면 구이가 만들어지고 작업대로 돌아온다', (await made()).porgy_grill === 1 && w.type === 'craft' && byId(w, 'porgy_grill').disabled === true && (await toasts()).includes('감성돔 구이를 만들었습니다.'), { 만든것: await made(), 화면: w.type });

  // 6. 요리가 아닌 것
  await page.waitForTimeout(500);
  await tapMake('medaka_bowl');
  await page.waitForFunction(() => window.__game.farm.store.state.made.medaka_bowl === 1, null, { timeout: 30000 }).catch(() => {});
  await frames(6);
  w = await panel();
  say('어항은 손질 없이 바로 만들어진다', (await made()).medaka_bowl === 1 && w.type === 'craft' && !w.stage, { 만든것: await made(), 화면: w.type });
  const last = JSON.parse(await stored(FARM_KEY));
  say('농사 기록에는 만든 수만 늘었고 손질한 흔적은 남지 않는다', JSON.stringify(Object.keys(last).sort()) === JSON.stringify(Object.keys(savedStew).sort())
    && JSON.stringify(last.made) === JSON.stringify({ mackerel_stew: 1, crucian_stew: 1, porgy_grill: 1, medaka_bowl: 1 }), { 키: Object.keys(last), 만든것: last.made });
  say('쪽 오류가 없다', errors.length === 0, errors);
}
