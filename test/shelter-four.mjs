// 네 사람이 다 찬 쉼터의 화면(가구 24개, 친구 셋). 서버는 흉내 낸 것이다(Firebase 를 쓰지 않는다). 규칙과 저장은 test/firestore-four.mjs 가 본다.
// 실행: TOUCH=1 node tools/shot.mjs "/shelter.html?preview=1" <출력> 390 844 test/shelter-four.mjs
// 확인하는 것: 친구 셋이 이름표와 함께 화면 안에 보인다, 셋이 한꺼번에 말해도 말풍선이 겹치지 않는다, 셋이 함께 걸어 제자리에 선다,
// 그리는 양이 한도 안이다, 꽉 찬 쉼터에서도 내 가구를 옮기고 다섯째 손님에게는 자리가 없다고 알린다.
const UIDS = { tree: 'tester0001', wind: 'friend0001', star: 'friend0002', moon: 'friend0003' }, ROOM = 'abcdefghij0123456789';
const FRIENDS = ['wind', 'star', 'moon'];
// 잰 값(가로 화면 844×390)의 1.2배쯤(render-budget.mjs 와 같은 방식). 가만히 있을 때와, 누가 걸어 그림자까지 다시 그릴 때(busy)
const BUDGET = { calls: 112, triangles: 58200, busyCalls: 203, busyTriangles: 110600 };
const mockModule = `
import { createShelter, apply, memberMark } from './shelter-state.js';
const UIDS = ${JSON.stringify(UIDS)}, ME = new URLSearchParams(location.search).has('fifth') ? 'visitor005' : UIDS.tree;
const KINDS = ['stool', 'side_table', 'plant', 'lamp', 'campfire', 'mushroom_lamp', 'turnip_basket', 'berry_basket', 'sunflower_vase', 'mackerel_stew', 'crucian_stew', 'porgy_grill', 'medaka_bowl'];
let state = createShelter(UIDS.tree), n = 0;
for (const mark of ['wind', 'star', 'moon']) state = apply(state, UIDS[mark], { type: 'join', mark });
// 네 귀퉁이에 여섯 개씩. 종류는 돌아가며 모두 쓴다
const corner = { tree: [0, 3], wind: [9, 3], star: [0, 9], moon: [9, 9] };
for (const [mark, [x, y]] of Object.entries(corner)) for (let slot = 0; slot < 6; slot++)
  state = apply(state, UIDS[mark], { type: 'place', mark, slot: String(slot), piece: { kind: KINDS[n++ % KINDS.length], cell: (x + slot % 3) + '_' + (y + Math.floor(slot / 3) * 2), rot: slot % 4 } });
const mock = window.__mock = { get state() { return state; }, set state(s) { state = s; }, writes: [], docs: {}, listener: null, receive: null,
  emit() { mock.listener?.(Object.entries(mock.docs).map(([mark, d]) => ({ mark, data: d.data, at: d.at }))); },
  put(mark, data) { mock.docs[mark] = { data, at: Date.now() }; setTimeout(mock.emit, 0); } };
export async function getShelterConnection() {
  return {
    account: () => ({ uid: ME, google: true }), watchAccount() {}, signIn: async () => {},
    accountShelter: () => ({ recent: async () => null, remember: async () => {} }),
    trades: () => ({ uid: ME, newId: () => ROOM, newClaim: () => ROOM, get: async () => null, look: async () => null, post: async () => null, cancel: async () => null, take: async () => null,
      watch(_, onTrades, onStatus) { onTrades([]); onStatus(true); return () => {}; } }),
    service: () => ({ uid: ME, newId: () => '${ROOM}', async get() { return state; },
      async command(id, cmd) { state = apply(state, ME, cmd); return state; },
      watch(id, onState, onStatus) { mock.receive = onState; onStatus(true); return () => {}; } }),
    presence: () => ({ uid: ME, source: (id, mark) => ({
      watch(onDocs) { mock.listener = onDocs; setTimeout(mock.emit, 0); return () => { mock.listener = null; }; },
      async write(doc) { mock.writes.push(doc); mock.put(mark, doc); },
    }) }),
  };
}
`;
export default async function (page, { out, logs }) {
  let failed = 0;
  const ok = (name, cond, extra = '') => { if (!cond) failed++; logs.push(`${cond ? '통과' : '실패'}  ${name}${cond || !extra ? '' : '  — ' + extra}`); };
  await page.context().route('**/src/shelter-online.js', (route) => route.fulfill({ body: mockModule, contentType: 'text/javascript' }));
  // 한 화면에 그리는 명령과 삼각형(그림자까지)을 센다
  await page.addInitScript(() => {
    let calls = 0, triangles = 0; window.__gl = []; const proto = WebGL2RenderingContext.prototype;
    for (const [name, at, many] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) {
      const old = proto[name]; proto[name] = function (...a) { calls++; triangles += a[at] / 3 * (many ? a[many] : 1); return old.apply(this, a); };
    }
    const raf = window.requestAnimationFrame.bind(window);
    const tick = () => { if (calls) window.__gl.push([calls, Math.round(triangles)]); calls = 0; triangles = 0; raf(tick); }; raf(tick);
  });
  const origin = new URL(page.url()).origin;
  const enter = async (query = '') => { await page.goto(`${origin}/shelter.html?hour=12&weather=clear&season=summer${query}#room=${ROOM}`); };
  await enter(); await page.reload();
  await page.waitForFunction(() => window.__shelter && window.__mock.writes.length > 0);
  const seqs = {};
  const say = (mark, from, to, more = {}) => page.evaluate(([mark, doc]) => window.__mock.put(mark, doc), [mark,
    { version: 3, uid: UIDS[mark], session: `friend${mark}AAAAAAAA`.slice(0, 12), seq: (seqs[mark] = (seqs[mark] ?? 0) + 1), here: true, from, to, wave: 0, say: '', said: 0, clap: 0, sit: false, ...more }]);
  const spots = { wind: { x: 4.5, z: 6.5 }, star: { x: 6.5, z: 6.5 }, moon: { x: 5.5, z: 8.5 } };
  for (const m of FRIENDS) await say(m, spots[m], spots[m]);
  await page.waitForFunction(() => window.__shelter.together.present.length === 3);
  // 들어온 직후 열두 화면쯤은 친구들이 자리를 잡느라 그림자를 화면마다 그린다. 느린 기기에서는 몇 초이므로 시간이 아니라 화면 수로 기다린다
  const drawn = (n) => page.evaluate((n) => { const v = window.__shelter.view, from = v.shadows.shadowFrames; return new Promise((done) => { const look = () => (v.shadows.shadowFrames >= from + n ? done() : requestAnimationFrame(look)); look(); }); }, n);
  await drawn(24);
  const tags = () => page.evaluate(() => [...document.querySelectorAll('#friend-tags .friend-tag')].map((el) => { const b = el.getBoundingClientRect(); return { mark: el.dataset.mark, hidden: el.hidden, l: b.left, r: b.right, t: b.top, b: b.bottom }; }));
  const inside = (list) => list.every((t) => t.l >= 0 && t.r <= page.viewportSize().width && t.t >= 0 && t.b <= page.viewportSize().height);
  const shown = (await tags()).filter((t) => !t.hidden);
  ok('친구 셋이 이름표와 함께 화면 안에 보인다', shown.length === 3 && inside(shown), JSON.stringify(shown));
  await page.evaluate(() => { window.__gl.length = 0; }); await page.waitForFunction(() => window.__gl.length >= 15);
  const [calls, triangles] = await page.evaluate(() => [...window.__gl].sort((a, b) => a[0] - b[0])[window.__gl.length >> 1]);
  ok(`그리는 양이 한도 안이다(명령 ${calls}, 삼각형 ${triangles})`, calls <= BUDGET.calls && triangles <= BUDGET.triangles);
  // 아무도 움직이지 않으면 그림자를 가끔만 다시 그린다(src/shadow-pace.js)
  const shadows = () => page.evaluate(() => window.__shelter.view.shadows), s0 = await shadows(); await page.waitForFunction((n) => window.__shelter.view.shadows.shadowFrames >= n + 24, s0.shadowFrames);
  const s1 = await shadows(), drew = s1.shadowRenders - s0.shadowRenders, of = s1.shadowFrames - s0.shadowFrames;
  ok(`가만히 있는 동안 그림자를 쉰다(${of}화면에 ${drew}번)`, drew >= 1 && drew <= of / 3);
  await page.screenshot({ path: out + '-full.png' });

  // 셋이 한꺼번에 말한다
  const words = { wind: '안녕! 오늘은 비가 왔어', star: '모닥불 앞에 앉자', moon: '별이 놓은 등불이 예쁘다' };
  await Promise.all(FRIENDS.map((m) => say(m, spots[m], spots[m], { say: words[m], said: 1 })));
  await page.waitForFunction(() => window.__shelter.view.friends.filter((f) => f.say).length === 3);
  // 말을 받은 순간에는 제자리에 놓이고 다음 화면에서 서로 비킨다. 비킨 뒤에 잰다(느린 기기에서는 화면 사이가 길다)
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  const bubbles = await page.evaluate(() => [...document.querySelectorAll('#friend-tags > :not(.friend-tag):not(.share-tag)')].filter((el) => !el.hidden).map((el) => { const b = el.getBoundingClientRect(); return { text: el.textContent, l: b.left, r: b.right, t: b.top, b: b.bottom }; }));
  const cross = bubbles.some((a, i) => bubbles.some((b, j) => j > i && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1));
  ok('셋이 한꺼번에 말해도 말풍선이 화면 안에 있고 겹치지 않는다', bubbles.length === 3 && inside(bubbles) && !cross, JSON.stringify(bubbles));
  await page.screenshot({ path: out + '-say.png' });

  // 셋이 함께 걷는다. 가구를 돌아가야 하는 자리다
  const goals = { wind: { x: 5.5, z: 10.5 }, star: { x: 7.5, z: 4.5 }, moon: { x: 4.5, z: 2.5 } };
  // 누가 걷는 화면에는 빠짐없이 그림자를 그린다. 걷고 있는 화면끼리만 견준다
  const pace = (who) => page.evaluate((who) => new Promise((done) => { const v = window.__shelter.view, on = () => who === 'me' ? v.character.walking : v.friends.some((f) => f.walking), from = performance.now(); let first = null, last = null, n = 0;
    const look = () => { if (on()) { last = v.shadows; first ||= last; n++; } if ((first && !on()) || n > 14 || performance.now() - from > 15000) done(first ? { of: last.shadowFrames - first.shadowFrames, drew: last.shadowRenders - first.shadowRenders } : null); else requestAnimationFrame(look); }; look(); }), who);
  const keptUp = (r) => !!r && r.of >= 4 && r.drew >= r.of - 1;
  await page.evaluate(() => { window.__gl.length = 0; });
  const friendPace = pace('friends'); await Promise.all(FRIENDS.map((m) => say(m, spots[m], goals[m], { said: 1 })));
  const fp = await friendPace; ok('친구가 걷는 동안 그림자가 화면마다 따라간다', keptUp(fp), JSON.stringify(fp));
  await page.waitForFunction((goals) => window.__shelter.view.friends.every((f) => !f.walking && Math.hypot(f.x - goals[f.mark].x, f.z - goals[f.mark].z) < 0.3), goals).then(() => ok('셋이 함께 걸어 제자리에 선다', true),
    async () => ok('셋이 함께 걸어 제자리에 선다', false, JSON.stringify(await page.evaluate(() => window.__shelter.view.friends))));

  const [busyCalls, busyTriangles] = await page.evaluate(() => window.__gl.reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1])], [0, 0]));
  ok(`걷는 동안 가장 무거운 화면도 한도 안이다(명령 ${busyCalls}, 삼각형 ${busyTriangles})`, busyCalls > calls && busyCalls <= BUDGET.busyCalls && busyTriangles <= BUDGET.busyTriangles);

  const bodies = await page.evaluate(() => window.__shelter.view.bodies);
  ok('넷 모두 낚싯대 쥔 손 없이 가볍다', bodies.length === 4 && bodies.every((n) => n > 3000 && n < 5500), JSON.stringify(bodies));
  const myPace = pace('me'); await page.evaluate(() => { const v = window.__shelter.view, p = v.character.pos; v.walkTo(p.x > 6 ? 4.5 : 8.5, 7.5); });
  const mp = await myPace; ok('내가 걷는 동안 그림자가 화면마다 따라간다', keptUp(mp), JSON.stringify(mp));
  await page.waitForFunction(() => !window.__shelter.view.character.walking);

  // 친구가 같은 자리의 물건을 다른 종류로 바꾼다. 그 하나만 다시 짓고, 그림자를 바로 다시 그리고, 버린 것이 쌓이지 않는다
  const swap = await page.evaluate(async () => { const v = window.__shelter.view, m = window.__mock, frame = () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))), [slot, old] = Object.entries(m.state.items.wind).find(([, p]) => /basket|vase|stew|grill|bowl/.test(p.kind));
    const put = async (kind) => { const s = structuredClone(m.state); s.items.wind[slot].kind = kind; s.revision += 1; m.state = s; m.receive(s); await frame(); };
    const at = () => ({ built: v.built, made: v.madeCount, forced: v.shadows.shadowForced, geometries: v.geometries }), before = at();
    await put('stool'); const once = at(); for (let i = 0; i < 6; i++) { await put(old.kind); await put('stool'); } await put(old.kind); return { before, once, after: at() }; });
  ok('종류가 바뀐 가구 하나만 다시 짓고 그림자를 바로 그린다', swap.once.built === swap.before.built + 1 && swap.once.made === swap.before.made - 1 && swap.once.forced > swap.before.forced, JSON.stringify(swap));
  ok('가구를 여러 번 바꿔도 버린 것이 쌓이지 않는다', swap.after.made === swap.before.made && swap.after.geometries <= swap.before.geometries + 2, JSON.stringify(swap));

  // 꽉 찬 쉼터에서 내 가구를 옮긴다
  const built = () => page.evaluate(() => window.__shelter.view.built), builtBefore = await built();
  await page.tap('#build');
  ok('여섯 개를 다 놓았으면 목록 대신 내 가구를 고르라고 알린다', await page.evaluate(() => document.getElementById('sheet').hidden && /다 놓았/.test(document.getElementById('message').textContent)));
  const spot = await page.evaluate(() => window.__shelter.view.projectItem('tree', '1'));
  await page.touchscreen.tap(spot.x, spot.y);
  await page.waitForFunction(() => document.getElementById('move'));
  await page.tap('#move');
  const free = await page.evaluate(() => window.__shelter.view.projectCell('5_5'));
  await page.touchscreen.tap(free.x, free.y);
  await page.waitForFunction(() => window.__shelter.state.cells['5_5'], null, { timeout: 8000 }).catch(() => {});
  const moved = await page.evaluate(() => { const s = window.__shelter.state; return { at: s.cells['5_5'], cells: Object.keys(s.cells).length }; });
  ok('꽉 찬 쉼터에서도 내 가구를 옮긴다', moved.at?.mark === 'tree' && moved.cells === 24, JSON.stringify(moved));

  ok('자리만 옮긴 가구는 다시 짓지 않는다', await built() === builtBefore, `${builtBefore} → ${await built()}`);

  // 다섯째 손님
  await enter('&fifth=1');
  await page.waitForFunction(() => /네 사람이 모두/.test(document.getElementById('lobby-status')?.textContent ?? ''));
  ok('다섯째 손님에게는 자리가 없다고 알리고 참여 단추를 보이지 않는다', await page.locator('#join-room').isHidden());
  if (failed) throw new Error(`네 사람 쉼터 시험 ${failed}개 실패`);
}
