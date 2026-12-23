// 시간대에 따라 달라지는 곤충(2026-12-23, 14단계 첫 조각)의 확인. 확인용 주소 ?hour= 로 시간대를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/insect-time.mjs
// 1. 같은 주사위라도 밤과 낮에 초원에 나오는 곤충이 다르다(밤의 풀밭에는 귀뚜라미, 낮에는 메뚜기)
// 2. 수첩 곤충 칸의 머리가 지금 시간대에 자주 보이는 곤충을 알린다. 만나지 못한 종은 이름을 알리지 않는다
// 3. 만난 곤충의 상세에 자주 보이는 때가 적힌다
// 4. 수첩 기록은 바뀌지 않는다
// 5. 접속해 있는 동안 시간대가 바뀌면 멀리 있는 곤충이 그때의 몫으로 다시 골라진다
const KEY = 'maeul:insects', ROLL = 'test:roll';
const NAMES = ['흰나비', '호랑나비', '메뚜기', '귀뚜라미', '무당벌레', '비단벌레', '잠자리', '사슴벌레'];
const PART = JSON.stringify({ version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, hopper: { count: 1, best: 3.1, first: '2026-12-12' }, stag: { count: 7, best: 5.6, first: '2026-12-11' } } });

export default async function insectTime(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const base = new URL(page.url()).origin;
  // 시험용 주사위: 저장소에 값을 두면 그 쪽이 뜰 때부터 Math.random 이 그 값만 낸다(곤충 종을 고르는 주사위를 정하려고)
  await page.addInitScript((key) => { try { const v = localStorage.getItem(key); if (v != null) { const n = Number(v); Math.random = () => n; } } catch { /* 저장소가 없으면 그대로 */ } }, ROLL);
  // hour: 주소의 시각(null 이면 붙이지 않는다). roll: 주사위(null 이면 진짜 주사위). book: 심을 수첩(null 이면 지운다)
  const visit = async (hour, roll, book) => {
    await g(([k, v, rk, rv]) => { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); if (rv == null) localStorage.removeItem(rk); else localStorage.setItem(rk, String(rv)); }, [KEY, book, ROLL, roll]);
    await page.goto(`${base}/${hour == null ? '' : `?hour=${hour}`}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
    await frames(6);
  };
  const species = () => g(() => Object.fromEntries(window.__game.life.insects.map((b) => [b.habitat, b.species.id])));
  const phase = () => g(() => window.__game.life.phase);
  const open = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g(() => document.getElementById('log-tab-insect').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-insect').tap(); await frames(3); }
  };
  const look = () => g(() => {
    const d = document.querySelector('#fish-layer .share-panel'), r = d.getBoundingClientRect(), now = document.getElementById('bug-now');
    return { now: now?.textContent ?? null, nowFont: now ? parseFloat(getComputedStyle(now).fontSize) : 0, text: d.innerText,
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, sideways: d.scrollWidth > d.clientWidth + 1,
      rows: [...d.querySelectorAll('.bug-detail dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
      tiny: [...d.querySelectorAll('#log-insect p, #log-insect dd, #log-insect dt')].map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 14).length };
  });

  // 1. 같은 주사위, 다른 시간대
  await visit(22, 0.5, null);
  const night = await species();
  say('밤(22시)으로 읽힌다', (await phase()) === 'night', await phase());
  say('밤의 초원: 풀밭에 귀뚜라미, 나무 군락에 사슴벌레, 꽃밭과 바위에는 흔한 종', night.grass === 'cricket' && night.grove === 'stag' && night.flowers === 'cabbage' && night.rocks === 'ladybird', night);
  await page.screenshot({ path: `${out}-1-night.png` });
  await visit(12, 0.5, null);
  const day = await species();
  say('같은 주사위라도 낮(12시)의 초원은 다르다: 풀밭에 메뚜기, 나무 군락에 잠자리', (await phase()) === 'day' && day.grass === 'hopper' && day.grove === 'dragonfly' && day.flowers === 'cabbage' && day.rocks === 'ladybird', day);
  await visit(12, 0.22, null);
  const dayRare = await species();
  await visit(22, 0.22, null);
  const nightRare = await species();
  say('드문 호랑나비는 낮에 더 자주 나온다(같은 주사위에서 낮에는 나오고 밤에는 나오지 않는다)', dayRare.flowers === 'swallow' && nightRare.flowers === 'cabbage', { 낮: dayRare.flowers, 밤: nightRare.flowers });
  await visit(6.5, 0.22, null);
  const dawn = await species();
  say('드문 비단벌레는 새벽에 더 자주 나온다', (await phase()) === 'dawn' && dawn.rocks === 'beetle' && dayRare.rocks === 'ladybird', { 새벽: dawn.rocks, 낮: dayRare.rocks });
  await visit(18.4, 0.5, null);
  const dusk = await species();
  say('저녁(18시 반쯤)의 풀밭에는 귀뚜라미가 나온다', (await phase()) === 'dusk' && dusk.grass === 'cricket', { 시간대: await phase(), 풀밭: dusk.grass });

  // 접속해 있는 동안 시간대가 바뀌면(주소의 시각을 쪽을 다시 읽지 않고 바꿔 흉내 낸다) 멀리 있는 곤충이 그때의 몫으로 다시 골라진다.
  // 주민은 집 마당에 있어 초원의 곤충 모두에게서 8칸 넘게 떨어져 있다
  await visit(22, 0.5, null);
  const before = await species();
  const far = await g(() => { const p = window.__game.character.pos; return Math.min(...window.__game.life.insects.map((b) => Math.hypot(b.x - p.x, b.z - p.z))); });
  await g(() => history.replaceState(null, '', '?hour=12'));
  const turned = await page.waitForFunction(() => window.__game.life.insects.find((b) => b.habitat === 'grass').species.id === 'hopper', null, { timeout: 150000 }).then(() => true, () => false);
  const after = await species();
  say('접속 중에 밤에서 낮으로 바뀌면 멀리 있는 곤충이 낮의 몫으로 다시 골라진다', before.grass === 'cricket' && before.grove === 'stag' && far > 8 && turned && after.grass === 'hopper' && after.grove === 'dragonfly' && (await phase()) === 'day', { 전: before, 뒤: after, 가장가까운곤충: Math.round(far * 10) / 10 });

  // 2. 수첩의 머리
  await visit(22, null, null);
  await open();
  let v = await look();
  say('빈 수첩, 밤: 만나지 못한 곤충의 이름 없이 수만 알린다', v.now === '지금은 밤입니다. 아직 만나지 못한 곤충 2종이 더 자주 보입니다.' && NAMES.every((n) => !v.text.includes(n)), v.now);
  say('알림 글이 14px 이상이고 창이 화면 안에 있으며 가로로 넘치지 않는다', v.nowFont >= 14 && v.inside && !v.sideways && v.tiny === 0, { 글자: v.nowFont, 안: v.inside, 넘침: v.sideways, 작은글: v.tiny });
  await page.screenshot({ path: `${out}-2-empty-night.png` });
  await visit(22, null, PART);
  await open();
  v = await look();
  say('일부만 만난 수첩, 밤: 만난 사슴벌레는 이름으로, 나머지는 수로 알린다', v.now === '지금은 밤입니다. 사슴벌레, 아직 만나지 못한 곤충 1종이 더 자주 보입니다.' && !v.text.includes('귀뚜라미'), v.now);
  await page.screenshot({ path: `${out}-2-part-night.png` });

  // 3. 상세
  await page.locator('button.bug-card[data-bug=stag]').tap(); await frames(3);
  v = await look();
  const row = (name) => (v.rows.find(([k]) => k === name) || [])[1];
  say('사슴벌레의 상세에 자주 보이는 때가 적힌다', row('자주 보이는 때') === '밤에 더 자주 보입니다' && row('사는 곳') === '작은 나무 군락' && v.inside && !v.sideways && v.tiny === 0, v.rows);
  await page.screenshot({ path: `${out}-3-detail.png` });
  await page.locator('.bug-back').tap(); await frames(3);
  await page.locator('button.bug-card[data-bug=cabbage]').tap(); await frames(3);
  v = await look();
  say('흰나비는 때를 가리지 않는다고 적힌다', (v.rows.find(([k]) => k === '자주 보이는 때') || [])[1] === '때를 가리지 않고 보입니다', v.rows);
  say('상세를 본 뒤에도 수첩 기록은 그대로다', (await g((k) => localStorage.getItem(k), KEY)) === PART);

  await visit(12, null, PART);
  await open();
  v = await look();
  say('낮: 만난 메뚜기는 이름으로, 호랑나비와 잠자리는 수로 알린다', v.now === '지금은 낮입니다. 메뚜기, 아직 만나지 못한 곤충 2종이 더 자주 보입니다.', v.now);
  // 주소에 시각을 붙이지 않으면 실제 한국 시각의 시간대를 알린다
  await visit(null, null, PART);
  await open();
  v = await look();
  const real = await phase();
  say('시각을 붙이지 않으면 지금의 시간대를 알린다', ['dawn', 'day', 'dusk', 'night'].includes(real) && v.now?.startsWith(`지금은 ${{ dawn: '새벽', day: '낮', dusk: '저녁', night: '밤' }[real]}입니다. `), { 시간대: real, 글: v.now });
  say('수첩 기록은 끝까지 바뀌지 않는다', (await g((k) => localStorage.getItem(k), KEY)) === PART);
  await g((k) => localStorage.removeItem(k), ROLL);
  say('쪽 오류가 없다', errors.length === 0, errors);
}
