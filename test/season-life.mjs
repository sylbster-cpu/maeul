// 계절에 따라 달라지는 생물(2026-12-24, 14단계의 마지막 묶음)의 확인. 확인용 주소 ?season= 으로 계절을 바꿔 본다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/season-life.mjs
// 1. 봄의 꽃밭에 노랑나비, 여름의 나무 군락에 제비나비, 가을의 풀밭에 고추잠자리, 겨울의 바위에 네발나비가 온다. 다른 서식처에는 오지 않는다
// 2. 찾아온 곤충이 화면에 그려지고(몸과 날개 둘, 날개의 그림), 잡는 명령이 받아들여져 수첩의 셋째 카드가 된다(눌러서 잡는 길은 종을 가리지 않으며 test/insect-book.mjs 가 본다).
//    도감의 그림은 그림판에서 온다. 겨울에 고른 곤충의 고리는 눈 위에서 보이는 짙은 빛깔이다
// 3. 접속해 있는 동안 계절이 바뀌면 멀리 있는 곤충이 다시 골라진다
// 4. 수첩의 "지금은 …" 글이 찾아온 곤충과 계절의 물고기를 알린다. 만나지 못한 것은 이름을 알리지 않는다
// 5. 자동 시험이 정해 둔 계절만 있으면(주소에 ?season= 이 없으면) 생물은 계절을 타지 않는다(다른 시험의 몫이 전과 같다)
// 곤충의 주사위는 life.setRandom 으로만 바꾼다. 화면의 단추는 되도록 누르지 않고 게임 상태와 규칙의 글로 확인한다(수첩을 여는 것만 누른다)
const KEY = 'maeul:insects';
const GUESTS = [['spring', 'flowers', 'sulphur', '노랑나비'], ['summer', 'grove', 'peacock', '제비나비'], ['autumn', 'grass', 'darter', '고추잠자리'], ['winter', 'rocks', 'comma', '네발나비']];
const HABITATS = ['flowers', 'grass', 'rocks', 'grove'];
const MET = JSON.stringify({ version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, sulphur: { count: 1, best: 4.4, first: '2026-12-28' }, darter: { count: 2, best: 4.6, first: '2026-12-15' }, comma: { count: 1, best: 5.2, first: '2026-12-26' } } });

export default async function seasonLife(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const base = new URL(page.url()).origin;
  const visit = async (query, book) => {
    await g(([k, v]) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v)), [KEY, book]);
    await page.goto(`${base}/${query}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
    await frames(6);
  };
  const at = (query) => g((q) => history.replaceState(null, '', q), query);
  const species = () => g(() => Object.fromEntries(window.__game.life.insects.map((b) => [b.habitat, b.species.id])));
  const rolled = async (query, roll) => { await at(query); await g((r) => { window.__game.life.setRandom(() => r); window.__game.life.respawn(); }, roll); return species(); };

  // 1. 계절마다 찾아오는 곤충. 주사위 0.9 는 찾아온 곤충의 몫(위 30%) 안이고, 0.5 는 늘 있는 종의 몫이다
  await visit('?season=spring&hour=12&weather=clear', null);
  say('주소의 계절을 생물이 따른다(봄)', (await g(() => window.__game.life.season)) === 'spring' && (await g(() => window.__game.view.season)) === 'spring');
  const plain = {};
  for (const [season, habitat, id, label] of GUESTS) {
    const high = await rolled(`?season=${season}&hour=12&weather=clear`, 0.9), low = await rolled(`?season=${season}&hour=12&weather=clear`, 0.5);
    const others = HABITATS.filter((h) => h !== habitat);
    say(`${season}: ${label}가 제 서식처에만 온다(같은 주사위의 다른 서식처에는 늘 있는 종)`, high[habitat] === id && others.every((h) => !GUESTS.some((x) => x[2] === high[h])) && !GUESTS.some((x) => x[2] === low[habitat]), { 높은주사위: high, 낮은주사위: low });
    plain[season] = low;
  }
  // 찾아온 곤충이 있는 서식처에서도 낮은 주사위는 전의 몫을 70%로 줄인 자리에서 고른다: 0.5/0.7=0.714 → 낮의 꽃밭(호랑나비 25%)은 흰나비
  say('봄의 꽃밭에서도 늘 있는 흰나비와 호랑나비가 나온다', plain.spring.flowers === 'cabbage' && (await rolled('?season=spring&hour=12&weather=clear', 0.1)).flowers === 'swallow', plain.spring);

  // 2. 화면에 그려지고 잡힌다. 곤충의 모형은 초원에 들어서야 장면에 올라가므로 주민을 꽃밭에 세운 뒤에 본다
  await rolled('?season=spring&hour=12&weather=clear', 0.9);
  // 나비 곁으로 옮겨 놓고 가까이 본다(걸어가는 것은 test/insect-book.mjs 가 본다)
  const home = await g(() => ({ x: window.__game.character.pos.x, z: window.__game.character.pos.z }));
  const near = await g(async () => {
    const life = window.__game.life, bug = life.insects.find((b) => b.habitat === 'flowers'), c = window.__game.character;
    c.teleport(bug.x + 1.5, bug.z + 1.5); window.__game.view.snapFocus(bug.x, bug.z);
    await new Promise((r) => setTimeout(r, 900));
    const now = life.insects.find((b) => b.habitat === 'flowers');
    return { id: now.species.id, d: Math.hypot(now.x - c.pos.x, now.z - c.pos.z), place: c.place };
  });
  await frames(4);
  const drawn = await g(() => {
    const scene = window.__game.view.scene, found = [];
    scene.traverse((o) => { if (o.name === 'insect:sulphur' && o.parent?.visible) found.push({ visible: o.visible, body: o.children.filter((c) => c.name === 'insect-body').length, wings: o.children.filter((c) => c.isGroup).length, wingInk: (() => { const img = o.children.find((c) => c.isGroup)?.children[0]?.material?.map?.image; if (!img?.getContext) return -1; const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n / (d.length / 4); })() }); });
    return found;
  });
  say('노랑나비의 모형이 장면에 있다(몸 하나, 날개 둘, 날개의 그림이 비어 있지 않다)', drawn.length === 1 && drawn[0].body === 1 && drawn[0].wings === 2 && drawn[0].wingInk > 0.15, drawn);
  await page.screenshot({ path: `${out}-1-sulphur.png` });
  say('주민을 꽃밭의 나비 곁에 세웠다(화면 확인용)', near.place === 'yard' && near.d < 3.5 && near.id === 'sulphur', near);
  await g((h) => { window.__game.character.teleport(h.x, h.z); window.__game.view.snapFocus(h.x, h.z); }, home);
  // 기록의 명령으로 잡는다(누르는 길은 test/insect-book.mjs). 수첩에 적히고 다시 열어도 남는다
  const caught = await g(async () => {
    const rules = await import('./src/village-life-rules.js');
    const before = rules.readBook(localStorage.getItem('maeul:insects'));
    const cmd = { type: 'catch', id: 'sulphur', size: 4.4, day: '2026-12-28' };
    const ok = rules.validateInsectCommand(before.state, cmd), after = rules.applyInsect(before.state, cmd);
    localStorage.setItem('maeul:insects', JSON.stringify(after));
    return { ok, entry: after.entries.sulphur, pages: rules.bookPages(after).map((p) => p.cards.map((c) => (c.found ? c.id : '?'))) };
  });
  say('노랑나비를 잡는 명령이 받아들여지고 꽃밭의 셋째 카드에 적힌다', caught.ok && caught.entry.count === 1 && caught.pages[0][2] === 'sulphur' && caught.pages.map((p) => p.length).join() === '3,3,3,3', caught);

  // 3. 접속 중에 계절이 바뀌면 멀리 있는 곤충이 다시 골라진다. 주민은 집 마당에 돌아와 있어 초원의 곤충 모두에게서 8칸 넘게 떨어져 있다
  const before = await rolled('?season=spring&hour=12&weather=clear', 0.9);
  await at('?season=autumn&hour=12&weather=clear');
  const turned = await page.waitForFunction(() => window.__game.life.insects.find((b) => b.habitat === 'grass').species.id === 'darter', null, { timeout: 150000 }).then(() => true, () => false);
  say('접속 중에 봄에서 가을로 바뀌면 멀리 있는 풀밭에 고추잠자리가 온다', before.grass !== 'darter' && turned && (await g(() => window.__game.life.season)) === 'autumn', { 전: before, 뒤: await species() });
  await page.screenshot({ path: `${out}-2-autumn.png` });
  await g(() => window.__game.life.setRandom(null));

  // 4. 수첩. 만난 종은 이름으로, 만나지 못한 종은 수로. 도감의 그림은 그림판에서 온다
  const open = async (tab) => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g((t) => document.getElementById(t).getAttribute('aria-pressed'), tab) !== 'true') { await page.locator(`#${tab}`).tap(); await frames(3); }
  };
  const close = async () => { await page.locator('#fish-close').tap(); await frames(3); };
  const panel = () => g(() => {
    const d = document.querySelector('#fish-layer .share-panel'), r = d.getBoundingClientRect();
    return { now: document.getElementById('bug-now')?.textContent ?? null, text: d.innerText, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, sideways: d.scrollWidth > d.clientWidth + 1,
      cards: [...d.querySelectorAll('.bug-cards')].map((c) => c.children.length), rows: [...d.querySelectorAll('.bug-detail dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
      art: [...d.querySelectorAll('canvas.bug-pic')].map((c) => c.dataset.portraitArt || '') };
  });
  await visit('?season=spring&hour=12&weather=clear', null);
  await open('log-tab-insect');
  let v = await panel();
  say('빈 수첩, 봄 낮: 찾아온 곤충을 이름 없이 수에 더해 알린다', v.now === '지금은 낮입니다. 아직 만나지 못한 곤충 4종이 더 자주 보입니다.' && !v.text.includes('나비') && !v.text.includes('잠자리') && !v.text.includes('에만 보입니다'), v.now);
  say('도감의 카드: 서식처마다 셋. 창이 화면 안에 있고 가로로 넘치지 않는다', v.cards.join() === '3,3,3,3' && v.inside && !v.sideways, { 카드: v.cards, 안: v.inside, 넘침: v.sideways });
  await close();
  await visit('?season=spring&hour=12&weather=clear', MET);
  await open('log-tab-insect');
  v = await panel();
  say('만난 노랑나비는 이름으로 알린다', v.now === '지금은 낮입니다. 노랑나비, 아직 만나지 못한 곤충 3종이 더 자주 보입니다.', v.now);
  await page.waitForFunction(() => [...document.querySelectorAll('button.bug-card canvas.bug-pic')].every((c) => c.dataset.portraitArt === 'naturalist'), null, { timeout: 20000 }).catch(() => {});
  v = await panel();
  say('만난 네 종의 그림이 모두 그림판에서 왔다(새 종의 그림판 파일이 읽힌다)', v.art.length === 4 && v.art.every((a) => a === 'naturalist'), v.art);
  await page.screenshot({ path: `${out}-3-book.png` });
  await page.locator('button.bug-card[data-bug=sulphur]').tap(); await frames(3);
  await page.waitForFunction(() => document.querySelector('.bug-detail canvas.bug-pic')?.dataset.portraitArt === 'naturalist', null, { timeout: 20000 }).catch(() => {});
  v = await panel();
  const row = (name) => (v.rows.find(([k]) => k === name) || [])[1];
  say('노랑나비의 상세: 꽃밭, 봄에만 보인다고 적힌다', row('사는 곳') === '꽃밭' && row('자주 보이는 때') === '봄에만 보입니다' && v.art[0] === 'naturalist' && v.inside && !v.sideways, v.rows);
  await page.screenshot({ path: `${out}-4-detail.png` });
  await page.locator('.bug-back').tap(); await frames(3);
  await page.locator('button.bug-card[data-bug=darter]').tap(); await frames(3);
  v = await panel();
  say('고추잠자리의 상세: 키 큰 풀, 가을에만 보인다고 적힌다', (v.rows.find(([k]) => k === '사는 곳') || [])[1] === '키 큰 풀' && (v.rows.find(([k]) => k === '자주 보이는 때') || [])[1] === '가을에만 보입니다', v.rows);
  await page.screenshot({ path: `${out}-5-darter.png` });
  await page.locator('.bug-back').tap(); await frames(3);
  await page.locator('button.bug-card[data-bug=comma]').tap(); await frames(3);
  v = await panel();
  say('네발나비의 상세: 바위, 겨울에만 보인다고 적힌다', (v.rows.find(([k]) => k === '사는 곳') || [])[1] === '바위 주변' && (v.rows.find(([k]) => k === '자주 보이는 때') || [])[1] === '겨울에만 보입니다' && v.inside && !v.sideways, v.rows);
  await page.screenshot({ path: `${out}-5-comma.png` });
  await close();
  // 가을에는 봄의 노랑나비를 알리지 않는다. 겨울에는 네발나비가 한 종 더해진다
  await at('?season=autumn&hour=12&weather=clear');
  await open('log-tab-insect');
  v = await panel();
  say('가을 낮: 고추잠자리를 알리고 노랑나비는 알리지 않는다', v.now === '지금은 낮입니다. 고추잠자리, 아직 만나지 못한 곤충 3종이 더 자주 보입니다.', v.now);
  await close();
  await at('?season=winter&hour=12&weather=clear');
  await open('log-tab-insect');
  v = await panel();
  say('겨울 낮: 네발나비를 알린다', v.now === '지금은 낮입니다. 네발나비, 아직 만나지 못한 곤충 3종이 더 자주 보입니다.', v.now);
  // 낚시 칸: 맑은 밤의 바다는 계절이 없으면 더 자주 낚이는 물고기가 없다(메기만 있는 연못 문장뿐). 겨울에는 감성돔이 있어 바다 문장이 생긴다.
  // 낮에는 계절이 있든 없든 글이 같아(둘 다 "아직 잡아 보지 못한 물고기") 계절을 넘기는 배선을 지키지 못한다(독립 검토 2026-12-24)
  await close();
  const fishNote = async (query) => { await at(query); await open('log-tab-fish'); const t = await g(() => document.getElementById('fish-now')?.textContent ?? ''); return t; };
  const winterFish = await fishNote('?season=winter&hour=22&weather=clear');
  const whenWinter = await g(() => window.__game.fishing.when);
  await page.screenshot({ path: `${out}-6-fish-winter.png` });
  await close();
  say('낚시의 "지금은 …" 글이 생물의 계절을 따른다(겨울 밤: 바다에도 더 자주 낚이는 물고기가 있다)', whenWinter.season === 'winter' && whenWinter.sky === 'winter' && whenWinter.phase === 'night'
    && winterFish === '지금은 밤입니다. 연못에서는 아직 잡아 보지 못한 물고기가 더 자주 낚입니다. 바다에서는 아직 잡아 보지 못한 물고기가 더 자주 낚입니다.', { when: whenWinter, 글: winterFish });
  // 겨울에 고른 곤충의 고리: 눈 위에서 보이는 짙은 빛깔(경계가 낮을 때). 꽃밭의 곤충 곁에 서서 고른다
  await at('?season=winter&hour=12&weather=clear');
  // 풍경은 게임 시계로 5초마다 계절을 본다. 느린 검사 기계에서는 그 전에 골라 가을의 빛깔을 보았다(2026-12-26 CI 의 wild)
  await page.waitForFunction(() => window.__game.view.season === 'winter', null, { timeout: 90000 });
  const ring = await g(async () => {
    const life = window.__game.life, c = window.__game.character, frames = (n) => new Promise((done) => { const step = () => (--n > 0 ? requestAnimationFrame(step) : done()); requestAnimationFrame(step); });
    const { areaAt } = await import('./src/commons.js'); let found = null;
    // 곤충의 자리는 켤 때마다 다르다. 곁의 설 자리가 초원 밖이면 고를 수 없고, 다가가면 달아나는 일도 있다. 초원 안에 설 수 있는 곤충을 고르고, 달아났으면 다른 곤충을 고른다(2026-12-24 main 의 wild)
    for (let n = 0; n < 8 && !found?.shown; n++) {
      const spots = [[2.2, 2.2], [-2.2, 2.2], [2.2, -2.2], [-2.2, -2.2]], picks = life.insects.flatMap((b, i) => (b.habitat === 'flowers' && !b.cooldown && !b.leave ? spots.filter(([x, z]) => areaAt(b.x + x, b.z + z) === 'meadow').map((s) => ({ i, b, s })) : [])), pick = picks[n % picks.length]; if (!pick) { await frames(20); continue; }
      const { i, b, s } = pick; c.teleport(b.x + s[0], b.z + s[1]); window.__game.view.snapFocus(b.x, b.z); await frames(8); life.action('life:bug:' + i); await frames(6);
      window.__game.view.scene.traverse((o) => { if (o.userData?.special === 'life:bug:' + i) { const r = o.children.find((k) => k.geometry?.type === 'RingGeometry'); found = { shown: o.visible && r.visible, color: r.material.color.getHex(), alert: life.insects[i].alert, n }; } });
    }
    return found;
  });
  const lum = (c) => 0.299 * (c >> 16 & 255) + 0.587 * (c >> 8 & 255) + 0.114 * (c & 255);
  say('겨울에 고른 곤충의 고리가 보이고 눈 위에서 묻히지 않는 짙은 빛깔이다', !!ring && ring.shown && lum(ring.color) < 160 && [0xd08a1e, 0xbf5f1a, 0xa8362a].includes(ring.color), ring && { ...ring, color: ring.color.toString(16) });
  await page.screenshot({ path: `${out}-7-winter-ring.png` });
  const fishNow = await g(async () => {
    const f = await import('./src/fishing.js');
    return { winterSea: f.fishNow('sea', 'night', 'clear', 'winter'), plainSea: f.fishNow('sea', 'night', 'clear'), winterPond: f.fishNow('pond', 'night', 'clear', 'winter') };
  });
  say('겨울 밤의 바다에는 감성돔이, 연못에는 붕어가 더 자주 낚인다(계절이 없으면 아니다)', fishNow.winterSea.join() === 'porgy' && fishNow.plainSea.length === 0 && fishNow.winterPond.join() === 'crucian,catfish', fishNow);
  // 같은 주사위라도 겨울 한낮의 바다에서는 감성돔이 온다: 한낮 맑은 날 감성돔의 몫은 12/111.4=10.8%, 겨울에는 18/117.4=15.3%
  const rolls = await g(async () => {
    const f = await import('./src/fishing.js');
    const pick = (season) => f.rollFish(() => 0.87, null, 'sea', { phase: 'day', weather: 'clear', season });
    return { winter: pick('winter'), plain: pick(null), summer: pick('summer') };
  });
  say('같은 주사위에서 겨울 한낮의 바다는 감성돔, 계절이 없으면 고등어다', rolls.winter === 'porgy' && rolls.plain === 'mackerel', rolls);

  // 밭으로 가는 길에 스친 나비는 고르지 않았으므로 알리지 않는다. 안내가 없으면 전처럼 알린다(독립 검토 2026-12-26)
  await visit('?season=winter&hour=12&weather=clear', null);
  const passBy = async (guided) => {
    await rolled('?season=winter&hour=12&weather=clear', 0.95); // 높은 주사위: 네발나비가 바위의 마지막 자리에 온다
    await g(() => { const ui = window.__game.ui, show = ui.toast; if (!window.__told) { ui.toast = (m, ...rest) => { window.__told.push(String(m)); return show.call(ui, m, ...rest); }; } window.__told = []; window.__game.character.setPlace('yard', 25, -26, 0); window.__game.view.snapFocus(25, -26); });
    await frames(4);
    const spot = await g(() => { const b = window.__game.life.insects.find((x) => x.habitat === 'rocks'); return { id: b.species.id, x: b.x, z: b.z, leave: !!b.leave }; });
    if (guided) { await page.getByRole('button', { name: '마을 안내', exact: true }).tap(); await page.locator('.guide-places').waitFor(); await page.tap('[data-destination="farm"]'); await frames(3); }
    // 그리기를 기다리지 않고 걸음과 곤충만 돌린다. 안내가 없을 때는 나비 쪽으로 곧장 걷는다(자리가 둘 가운데 하나라 정해진 곳으로 걸으면 닿지 않을 때가 있다)
    const end = await g((on) => { const { character: c, life } = window.__game; let near = 9, fled = false; if (!on) { const b = life.insects.find((x) => x.habitat === 'rocks'); c.goTo(b.x, b.z); }
      for (let n = 0; n < 1500 && (c.walking || n < 5); n++) { c.update(1 / 60); life.update(1 / 60); const b = life.insects.find((x) => x.habitat === 'rocks'); if (b.leave?.why === 'flee') fled = true; else if (!fled) near = Math.min(near, Math.hypot(b.x - c.pos.x, b.z - c.pos.z)); }
      return { near: +near.toFixed(2), fled, walking: c.walking, told: window.__told.filter((m) => m.includes('달아났어요')) }; }, guided);
    return { spot, ...end };
  };
  const led = await passBy(true), alone = await passBy(false);
  say('안내를 따라 밭으로 가는 길에 놀란 네발나비는 알리지 않는다', led.spot.id === 'comma' && led.fled && !led.walking && !led.told.length, led);
  say('안내 없이 곁을 지나가 놀란 네발나비는 전처럼 알린다', alone.spot.id === 'comma' && alone.fled && alone.told.length === 1 && alone.told[0].startsWith('네발나비'), alone);

  // 5. 주소에 계절이 없으면: 자동 시험이 정해 둔 계절(여름)은 풍경에만 쓰이고 생물은 계절을 타지 않는다
  await visit('', null);
  const pinned = await g(() => ({ when: window.__when, view: window.__game.view.season, life: window.__game.life.season, fish: window.__game.fishing.when }));
  if (pinned.when?.season) {
    say('정해 둔 계절(여름)은 풍경에만 쓰이고 생물은 계절을 타지 않는다', pinned.view === 'summer' && pinned.life === null && pinned.fish.season === null && pinned.fish.sky === 'summer', pinned);
    const high = await rolled('', 0.9);
    say('정해 둔 여름에는 높은 주사위에도 제비나비가 오지 않는다(다른 시험의 몫이 전과 같다)', high.grove !== 'peacock' && HABITATS.every((h) => !GUESTS.some((x) => x[2] === high[h])), high);
    await g(() => window.__game.life.setRandom(null));
    // 정해 둔 때를 지우면 날짜의 계절을 따른다(운영에서 지나는 길)
    const real = await g(async () => {
      const { seasonAt } = await import('./src/season.js');
      const keep = window.__when; delete window.__when;
      try { return { want: seasonAt(new Date()), life: window.__game.life.season, fish: window.__game.fishing.when.season }; } finally { window.__when = keep; }
    });
    say('정해 둔 때가 없으면 날짜의 계절을 따른다', real.life === real.want && real.fish === real.want, real);
  }
  // 주울 거리: 그 날의 계절은 날짜만으로 정한다(주소의 ?season= 을 따르지 않는다). 오늘과 다른 계절을 주소에 붙인 채 본다
  const other = await g(async () => { const { seasonAt, SEASONS } = await import('./src/season.js'); const now = seasonAt(new Date()); return SEASONS.find((x) => x !== now && x !== 'summer') || 'spring'; });
  await visit(`?season=${other}`, null);
  const gather = await g(async () => {
    const [{ daySeason, kstSlot, findsForDay, slotWeather, gatherShare }, { seasonAt }] = await Promise.all([import('./src/gathering.js'), import('./src/season.js')]);
    const now = new Date(), { day, slot } = kstSlot(now), season = daySeason(day), weather = slotWeather(day, slot);
    return { day, slot, season, want: seasonAt(now), finds: findsForDay(day, slot).length, life: window.__game.life.season,
      shares: ['pinecone', 'mushroom', 'feather'].map((k) => [gatherShare(k, slot, weather, season), gatherShare(k, slot, weather)]) };
  });
  // 여름이 아니면 한 종류의 몫이 계절 없이 셈한 몫보다 크다(봄 깃털, 가을 버섯, 겨울 솔방울). 여름이면 모두 같다
  const more = gather.shares.filter(([a, b]) => a > b + 1e-9).length;
  say('주울 거리의 계절은 날짜의 계절이다(주소의 ?season= 을 따르지 않는다)', gather.season === gather.want && gather.life === other && gather.life !== gather.season && gather.finds === 11 && more === (gather.season === 'summer' ? 0 : 1), gather);
  say('쪽 오류가 없다', errors.length === 0, errors);
}
