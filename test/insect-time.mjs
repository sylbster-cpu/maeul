// 시간대와 날씨에 따라 달라지는 곤충(2026-12-23, 14단계)의 확인. 확인용 주소 ?hour= 와 ?weather= 로 때를 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/insect-time.mjs
// 1. 같은 주사위라도 밤과 낮, 맑은 날과 비 오는 날에 초원에 나오는 곤충이 다르다
// 2. 접속해 있는 동안 때가 바뀌면 멀리 있는 곤충이 그때의 몫으로 다시 골라진다
// 3. 수첩 곤충 칸의 머리가 지금 자주 보이는 곤충을 알린다. 만나지 못한 종은 이름을 알리지 않는다
// 4. 만난 곤충의 상세에 자주 보이는 때가 적힌다
// 5. 수첩 기록은 바뀌지 않는다
// 곤충의 주사위는 life.setRandom 으로만 바꾼다(Math.random 을 통째로 바꾸면 three.js 의 재질 번호까지 같아진다. 독립 검토 2026-12-23)
const KEY = 'maeul:insects';
const NAMES = ['흰나비', '호랑나비', '메뚜기', '귀뚜라미', '무당벌레', '비단벌레', '잠자리', '사슴벌레'];
const PART = JSON.stringify({ version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, hopper: { count: 1, best: 3.1, first: '2026-12-12' }, stag: { count: 7, best: 5.6, first: '2026-12-11' } } });

export default async function insectTime(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const base = new URL(page.url()).origin;
  // 쪽을 다시 읽는다. book: 심을 수첩(null 이면 지운다)
  const visit = async (hour, weather, book) => {
    await g(([k, v]) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v)), [KEY, book]);
    await page.goto(`${base}/?hour=${hour}&weather=${weather}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
    await frames(6);
  };
  // 쪽을 다시 읽지 않고 때만 바꾼다(게임은 주소의 시각과 날씨를 그때그때 읽는다)
  const at = (hour, weather = 'clear') => g(([h, w]) => history.replaceState(null, '', `?hour=${h}&weather=${w}`), [hour, weather]);
  const species = () => g(() => Object.fromEntries(window.__game.life.insects.map((b) => [b.habitat, b.species.id])));
  // 그 때에 그 주사위로 곤충을 모두 다시 골랐을 때의 종
  const rolled = async (hour, weather, roll) => {
    await at(hour, weather);
    await g((r) => { window.__game.life.setRandom(() => r); window.__game.life.respawn(); }, roll);
    return species();
  };
  const phase = () => g(() => window.__game.life.phase);
  const open = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g(() => document.getElementById('log-tab-insect').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-insect').tap(); await frames(3); }
  };
  const close = async () => { await page.locator('#fish-close').tap(); await frames(3); };
  const look = () => g(() => {
    const d = document.querySelector('#fish-layer .share-panel'), r = d.getBoundingClientRect(), now = document.getElementById('bug-now');
    return { now: now?.textContent ?? null, nowFont: now ? parseFloat(getComputedStyle(now).fontSize) : 0, text: d.innerText,
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, sideways: d.scrollWidth > d.clientWidth + 1,
      rows: [...d.querySelectorAll('.bug-detail dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
      tiny: [...d.querySelectorAll('#log-insect p, #log-insect dd, #log-insect dt')].map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 14).length };
  });

  // 1. 같은 주사위, 다른 때
  await visit(22, 'clear', null);
  say('밤(22시), 맑음으로 읽힌다', (await phase()) === 'night' && (await g(() => window.__game.life.weather)) === 'clear');
  const night = await rolled(22, 'clear', 0.5);
  say('밤의 초원: 풀밭에 귀뚜라미, 나무 군락에 사슴벌레, 꽃밭과 바위에는 흔한 종', night.grass === 'cricket' && night.grove === 'stag' && night.flowers === 'cabbage' && night.rocks === 'ladybird', night);
  const day = await rolled(12, 'clear', 0.5);
  say('같은 주사위라도 낮(12시)의 초원은 다르다: 풀밭에 메뚜기, 나무 군락에 잠자리', (await phase()) === 'day' && day.grass === 'hopper' && day.grove === 'dragonfly' && day.flowers === 'cabbage' && day.rocks === 'ladybird', day);
  const dayRare = await rolled(12, 'clear', 0.22), nightRare = await rolled(22, 'clear', 0.22);
  say('드문 호랑나비는 낮에 더 자주 나온다(같은 주사위에서 낮에는 나오고 밤에는 나오지 않는다)', dayRare.flowers === 'swallow' && nightRare.flowers === 'cabbage', { 낮: dayRare.flowers, 밤: nightRare.flowers });
  const dawn = await rolled(6.5, 'clear', 0.22);
  say('드문 비단벌레는 새벽에 더 자주 나온다', (await phase()) === 'dawn' && dawn.rocks === 'beetle' && dayRare.rocks === 'ladybird', { 새벽: dawn.rocks, 낮: dayRare.rocks });
  const dusk = await rolled(18.4, 'clear', 0.5);
  say('저녁(18시 반쯤)의 풀밭에는 귀뚜라미가 나온다', (await phase()) === 'dusk' && dusk.grass === 'cricket', { 시간대: await phase(), 풀밭: dusk.grass });
  const wet = await rolled(12, 'rain', 0.5), wetRare = await rolled(12, 'rain', 0.22);
  say('낮에 비가 오면 나무 군락에 사슴벌레가, 바위에 비단벌레가 더 자주 나온다(꽃밭과 풀밭은 그대로)', (await g(() => window.__game.life.weather)) === 'rain' && wet.grove === 'stag' && day.grove === 'dragonfly' && wetRare.rocks === 'beetle' && dayRare.rocks === 'ladybird' && wet.grass === day.grass && wetRare.flowers === dayRare.flowers, { 비: wet, 맑음: day, 비22: wetRare });

  // 2. 접속해 있는 동안 때가 바뀌면(쪽을 다시 읽지 않고 주소의 때를 바꿔 흉내 낸다) 멀리 있는 곤충이 그때의 몫으로 다시 골라진다.
  // 주민은 집 마당에 있어 초원의 곤충 모두에게서 8칸 넘게 떨어져 있다. 게임 시계로 15초마다 보므로 느린 기기에서는 오래 걸린다
  const before = await rolled(22, 'clear', 0.5);
  const far = await g(() => { const p = window.__game.character.pos; return Math.min(...window.__game.life.insects.map((b) => Math.hypot(b.x - p.x, b.z - p.z))); });
  const grassIs = (id) => page.waitForFunction((want) => window.__game.life.insects.find((b) => b.habitat === 'grass').species.id === want, id, { timeout: 150000 }).then(() => true, () => false);
  const groveIs = (id) => page.waitForFunction((want) => window.__game.life.insects.find((b) => b.habitat === 'grove').species.id === want, id, { timeout: 150000 }).then(() => true, () => false);
  await at(12, 'clear');
  const turned = await grassIs('hopper');
  const after = await species();
  say('접속 중에 밤에서 낮으로 바뀌면 멀리 있는 곤충이 낮의 몫으로 다시 골라진다', before.grass === 'cricket' && before.grove === 'stag' && far > 8 && turned && after.grass === 'hopper' && after.grove === 'dragonfly' && (await phase()) === 'day', { 전: before, 뒤: after, 가장가까운곤충: Math.round(far * 10) / 10 });
  await at(12, 'rain');
  const rained = await groveIs('stag');
  say('접속 중에 비가 오기 시작하면 멀리 있는 곤충이 비 오는 날의 몫으로 다시 골라진다', rained && (await species()).grass === 'hopper', await species());
  await g(() => window.__game.life.setRandom(null));

  // 3. 수첩의 머리
  await at(22, 'clear');
  await open();
  let v = await look();
  say('빈 수첩, 밤: 만나지 못한 곤충의 이름 없이 수만 알린다', v.now === '지금은 밤입니다. 아직 만나지 못한 곤충 2종이 더 자주 보입니다.' && NAMES.every((n) => !v.text.includes(n)), v.now);
  say('알림 글이 14px 이상이고 창이 화면 안에 있으며 가로로 넘치지 않는다', v.nowFont >= 14 && v.inside && !v.sideways && v.tiny === 0, { 글자: v.nowFont, 안: v.inside, 넘침: v.sideways, 작은글: v.tiny });
  await page.screenshot({ path: `${out}-2-empty-night.png` });
  await close();
  await at(22, 'rain');
  await open();
  v = await look();
  say('빈 수첩, 비 오는 밤: 비를 알리고 수만 알린다', v.now === '지금은 비 오는 밤입니다. 아직 만나지 못한 곤충 3종이 더 자주 보입니다.' && NAMES.every((n) => !v.text.includes(n)), v.now);
  await visit(22, 'clear', PART);
  await open();
  v = await look();
  say('일부만 만난 수첩, 밤: 만난 사슴벌레는 이름으로, 나머지는 수로 알린다', v.now === '지금은 밤입니다. 사슴벌레, 아직 만나지 못한 곤충 1종이 더 자주 보입니다.' && !v.text.includes('귀뚜라미'), v.now);
  await page.screenshot({ path: `${out}-2-part-night.png` });

  // 4. 상세
  await page.locator('button.bug-card[data-bug=stag]').tap(); await frames(3);
  v = await look();
  const row = (name) => (v.rows.find(([k]) => k === name) || [])[1];
  say('사슴벌레의 상세에 자주 보이는 때가 적힌다', row('자주 보이는 때') === '밤, 그리고 비나 눈이 올 때 더 자주 보입니다' && row('사는 곳') === '작은 나무 군락' && v.inside && !v.sideways && v.tiny === 0, v.rows);
  await page.screenshot({ path: `${out}-3-detail.png` });
  await page.locator('.bug-back').tap(); await frames(3);
  await page.locator('button.bug-card[data-bug=cabbage]').tap(); await frames(3);
  v = await look();
  say('흰나비는 때를 가리지 않는다고 적힌다', (v.rows.find(([k]) => k === '자주 보이는 때') || [])[1] === '때를 가리지 않고 보입니다', v.rows);
  say('상세를 본 뒤에도 수첩 기록은 그대로다', (await g((k) => localStorage.getItem(k), KEY)) === PART);
  await close();

  await at(12, 'clear');
  await open();
  v = await look();
  say('낮: 만난 메뚜기는 이름으로, 호랑나비와 잠자리는 수로 알린다', v.now === '지금은 낮입니다. 메뚜기, 아직 만나지 못한 곤충 2종이 더 자주 보입니다.', v.now);
  await close();
  // 주소에 때를 붙이지 않으면 자동 시험이 정해 둔 때(낮 12시, 맑음. tools/shot.mjs)를 따른다. 실제 시각을 따르는 길은 단위 시험이 본다
  await page.goto(`${base}/`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  await frames(6);
  await open();
  v = await look();
  const pinned = await g(() => ({ when: window.__when, phase: window.__game.life.phase, weather: window.__game.life.weather }));
  if (pinned.when) say('때를 붙이지 않으면 자동 시험이 정해 둔 때(낮, 맑음)를 따른다', pinned.phase === 'day' && pinned.weather === 'clear' && v.now?.startsWith('지금은 낮입니다. '), { ...pinned, 글: v.now });
  // 정해 둔 때를 잠깐 지우면 실제 한국 시각의 시간대와 날씨를 따른다(운영에서 지나는 길)
  const real = await g(async () => {
    const [{ kstHours, daylight }, { weatherAt }] = await Promise.all([import('./src/daylight.js'), import('./src/weather.js')]);
    const keep = window.__when; delete window.__when;
    try { const now = new Date(); return { phase: daylight(kstHours(now)).name, weather: weatherAt(now), life: window.__game.life.phase, lifeWeather: window.__game.life.weather, fishing: window.__game.fishing.when }; }
    finally { if (keep) window.__when = keep; }
  });
  say('정해 둔 때가 없으면 실제 한국 시각의 시간대와 날씨를 따른다', real.life === real.phase && real.lifeWeather === real.weather && real.fishing.phase === real.phase && real.fishing.weather === real.weather, real);
  say('수첩 기록은 끝까지 바뀌지 않는다', (await g((k) => localStorage.getItem(k), KEY)) === PART);
  say('쪽 오류가 없다', errors.length === 0, errors);
}
