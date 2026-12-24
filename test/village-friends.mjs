// 마을에서 같은 쉼터의 친구 보이기 확인(src/village-friends.js). 서버는 흉내 낸 것이다(Firebase 를 쓰지 않는다).
// 실행: TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/village-friends.mjs
// 확인하는 것: 기억하는 쉼터가 없으면 쉼터 연결을 불러오지 않는다, 혼자일 때 걷기 글을 보내지 않는다,
// 친구가 나타나고 걷고 떠난다, 이름표, 방에 들어가거나 화면을 숨기면 자리를 비운다, 쉼터에 있는 친구는 마을에 보이지 않는다,
// 쓰기가 거절되면 조용히 꺼진다, 집 저장과 낚시·채집·음악 기록을 바꾸지 않는다.
const ME = 'tester0001', WIND = 'friend0001', STAR = 'friend0002', ROOM = 'abcdefghij0123456789';

// src/shelter-online.js 대신 응답할 모듈. window.__mock 으로 시험이 친구의 자리 문서를 넣고, 내가 쓴 글을 읽는다
const mockModule = `
const mock = window.__mock = { writes: [], docs: {}, listeners: [], gets: 0, deny: false,
  members: { tree: '${ME}', wind: '${WIND}', star: '${STAR}' },
  emit() { const list = Object.entries(mock.docs).map(([mark, d]) => ({ mark, data: d.data, at: d.at })); for (const fn of mock.listeners) fn(list); },
  put(mark, data) { mock.docs[mark] = { data, at: Date.now() }; setTimeout(mock.emit, 0); },
};
export async function getShelterConnection() {
  return {
    account: () => ({ uid: '${ME}', google: true }),
    service: () => ({ uid: '${ME}', async get(id) { mock.gets++; mock.lastGet = id;
      if (mock.failGets > 0) { mock.failGets--; throw new Error('네트워크 오류'); }
      return { version: 1, ownerUid: '${ME}', members: { ...mock.members }, items: {}, cells: {}, revision: 0 }; } }),
    presence: () => ({ uid: '${ME}', source(id, mark) { mock.room = id; mock.mark = mark; return {
      watch(onDocs) { mock.listeners.push(onDocs); setTimeout(mock.emit, 0); return () => { mock.listeners = mock.listeners.filter((fn) => fn !== onDocs); }; },
      write(doc) {
        if (mock.deny) return Promise.reject(Object.assign(new Error('거절'), { code: 'permission-denied' }));
        mock.writes.push(JSON.parse(JSON.stringify(doc))); mock.put(mark, doc); return Promise.resolve();
      },
    }; } }),
  };
}
`;

export default async function villageFriends(page, { out, logs }) {
  const cdp = await page.context().newCDPSession(page);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const at = (x, z) => g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
  const tap = async (x, z) => {
    const p = await at(x, z), pt = [{ x: Math.round(p.x), y: Math.round(p.y), id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(70);
  };
  const until = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  const friends = () => g(() => window.__game.villageFriends.friends);
  const friend = async (mark) => (await friends()).find((f) => f.mark === mark) ?? null;
  const writes = () => g(() => window.__mock.writes);
  const records = () => g(() => JSON.stringify(['house-lab-web:fishing', 'maeul:gathering', 'maeul:music'].map((k) => localStorage.getItem(k))));
  const houseState = () => g(() => JSON.stringify(window.__game.store.state));
  // 친구의 마을 자리 문서(판 4)
  const doc = (uid, seq, from, to, more = {}) => ({ version: 4, uid, session: 'AAAAAAAAAAAA', seq, here: true, from, to, wave: 0, say: '', said: 0, clap: 0, sit: false, place: 'village', ...more });
  const put = (mark, data) => g(([m, d]) => window.__mock.put(m, d), [mark, data]);

  // 1) 기억하는 쉼터가 없는 브라우저: 쉼터 연결 모듈도 Firebase 도 불러오지 않는다
  let moduleLoads = 0, firebaseLoads = 0;
  await page.context().route('**/src/shelter-online.js', (route) => { moduleLoads++; route.fulfill({ body: mockModule, contentType: 'text/javascript' }); });
  page.on('request', (req) => { if (/gstatic\.com\/firebasejs|firebaseio|googleapis\.com\/(identitytoolkit|google\.firestore)/.test(req.url())) firebaseLoads++; });
  await page.reload(); await page.waitForFunction(() => window.__ready === true);
  await g(() => window.__game.villageFriends.ready);
  say('기억하는 쉼터가 없으면 친구 보기를 켜지 않는다', await g(() => window.__game.villageFriends.phase) === 'none', await g(() => window.__game.villageFriends.reason));
  say('기억하는 쉼터가 없으면 쉼터 연결을 불러오지 않는다', moduleLoads === 0 && firebaseLoads === 0, `모듈 ${moduleLoads} Firebase ${firebaseLoads}`);
  say('이름표 칸이 누르는 것을 막지 않는다', await g(() => getComputedStyle(document.getElementById('friend-tags')).pointerEvents) === 'none');

  // 2) 쉼터를 기억하는 브라우저: 내 자리 문서를 한 번 쓴다
  await g(([uid, id]) => localStorage.setItem('maeul:shelter:' + uid + ':recent', id), [ME, ROOM]);
  await page.reload(); await page.waitForFunction(() => window.__ready === true);
  await g(() => window.__game.villageFriends.ready);
  say('기억하는 쉼터의 회원이면 친구 보기가 켜진다', await g(() => window.__game.villageFriends.phase) === 'on', await g(() => window.__game.villageFriends.reason));
  say('내 표식과 쉼터로 자리 통로를 연다', await g(() => window.__mock.mark + ' ' + window.__mock.room) === 'tree ' + ROOM);
  await until(() => window.__mock.writes.length >= 1);
  const first = (await writes())[0];
  const start = await g(() => ({ ...window.__game.character.pos }));
  say('내 자리 문서는 판 4, 마을, 와 있음', first?.version === 4 && first.place === 'village' && first.here === true && first.uid === ME, JSON.stringify(first));
  say('내 자리 문서의 자리는 지금 선 자리', !!first && Math.hypot(first.to.x - start.x, first.to.z - start.z) < 0.01);
  say('Firebase 를 직접 부르지 않았다(흉내 서버)', firebaseLoads === 0, `Firebase ${firebaseLoads}`);
  const house0 = await houseState(), records0 = await records();

  // 3) 혼자일 때: 걸어도 걷기 글(출발과 목적지가 다른 글)을 보내지 않는다
  await tap(start.x + 3, start.z + 2);
  await until(() => window.__game.character.walking, null, 4000);
  await until(() => !window.__game.character.walking, null, 20000);
  const moved = await g(() => ({ ...window.__game.character.pos }));
  say('눌러서 걸었다', Math.hypot(moved.x - start.x, moved.z - start.z) > 1.5, `${moved.x.toFixed(1)},${moved.z.toFixed(1)}`);
  const aloneWrites = await writes();
  say('혼자일 때는 걷기 글을 보내지 않는다', aloneWrites.every((w) => w.from.x === w.to.x && w.from.z === w.to.z), `쓰기 ${aloneWrites.length}`);
  say('혼자일 때 보이는 친구가 없다', (await friends()).every((f) => !f.shown));

  // 4) 친구(바람)가 마을에 온다
  const spot = { x: start.x - 2, z: start.z + 2.5 };
  const before = (await writes()).length;
  await put('wind', doc(WIND, 1, spot, spot));
  say('친구가 나타난다', await until(() => window.__game.villageFriends.friends.some((f) => f.mark === 'wind' && f.shown && f.visible)));
  let wind = await friend('wind');
  say('친구는 알린 자리에 선다', !!wind && Math.hypot(wind.pos.x - spot.x, wind.pos.z - spot.z) < 0.6, JSON.stringify(wind?.pos));
  say('이름표에 표식 이름이 보인다', wind?.tag?.hidden === false && wind.tag.text === '바람');
  await page.waitForTimeout(600);
  const tagGap = await g(() => {
    const f = window.__game.villageFriends.friends.find((x) => x.mark === 'wind');
    const p = window.__game.view.screenPoint(f.pos.x, f.pos.z, 2.3), r = document.querySelector('.friend-tag[data-mark="wind"]').getBoundingClientRect();
    return Math.hypot((r.left + r.right) / 2 - p.x, r.bottom - p.y);
  });
  say('이름표가 친구 머리 위에 놓인다', tagGap < 14, `${tagGap.toFixed(1)}px`);
  say('친구가 보이면 내 자리를 다시 보낸다', await until((n) => window.__mock.writes.length > n, before, 6000));
  const resent = (await writes()).at(-1);
  say('다시 보낸 자리는 지금 선 자리', Math.hypot(resent.to.x - moved.x, resent.to.z - moved.z) < 0.3, JSON.stringify(resent.to));
  say('마을에 함께 있는 친구로 센다', (await g(() => window.__game.villageFriends.present)).join() === 'wind');
  await page.screenshot({ path: `${out}-1-friend.png` });

  // 5) 친구가 걷는다
  const goal = { x: spot.x - 2.5, z: spot.z + 0.5 }; // 연못과 물건에서 떨어진 빈 잔디
  await put('wind', doc(WIND, 2, spot, goal));
  say('친구가 걷기 시작한다', await until(() => window.__game.villageFriends.friends.find((f) => f.mark === 'wind')?.walking, null, 6000));
  say('친구가 알린 곳에 닿는다', await until(([x, z]) => { const f = window.__game.villageFriends.friends.find((v) => v.mark === 'wind'); return !f.walking && Math.hypot(f.pos.x - x, f.pos.z - z) < 0.6; }, [goal.x, goal.z], 25000), JSON.stringify([goal, await friend('wind'), start]));

  // 6) 친구가 있을 때 내가 걸으면 걷기 글이 간다. 멈춘 자리는 알린 목적지와 같다
  const n6 = (await writes()).length;
  await tap(moved.x + 2.5, moved.z - 1.5);
  await until(() => window.__game.character.walking, null, 4000);
  say('친구가 있으면 걷기 글을 보낸다', await until((n) => window.__mock.writes.slice(n).some((w) => w.from.x !== w.to.x || w.from.z !== w.to.z), n6, 6000));
  await until(() => !window.__game.character.walking, null, 20000);
  await page.waitForTimeout(1500);
  const mine = await g(() => ({ pos: { ...window.__game.character.pos }, own: window.__game.villageFriends.together.own }));
  say('멈춘 자리가 알린 목적지와 같다', Math.hypot(mine.own.to.x - mine.pos.x, mine.own.to.z - mine.pos.z) <= 0.21, JSON.stringify(mine));
  say('마을의 자리 문서에 말과 몸짓이 실리지 않는다', (await writes()).every((w) => w.say === '' && w.wave === 0 && w.clap === 0 && w.sit === false));

  // 7) 쉼터에 있는 친구(판 3)와 회원이 아닌 사람은 마을에 보이지 않는다
  const { place: _place, ...shelterDoc } = doc(STAR, 1, { x: 5, z: 5 }, { x: 5, z: 5 }, { version: 3 });
  await put('star', shelterDoc);
  await put('moon', doc('stranger01', 1, spot, spot));
  await page.waitForTimeout(800);
  say('쉼터에 있는 친구는 마을에 보이지 않는다', !(await friend('star'))?.shown);
  say('회원이 아닌 사람의 글은 보이지 않는다', !(await friend('moon'))?.shown);
  say('모르는 회원의 글을 봐도 1분 안에는 쉼터를 다시 읽지 않는다', await g(() => window.__mock.gets) === 1);

  // 8) 방에 들어가면 자리를 비우고, 나오면 돌아온다
  const n8 = (await writes()).length;
  await g(() => window.__game.travel.toggle());
  await until(() => window.__game.character.place !== 'yard', null, 10000);
  say('방에 들어가면 자리를 비웠다고 알린다', await until((n) => window.__mock.writes.slice(n).some((w) => w.here === false), n8, 6000));
  await page.waitForTimeout(300);
  say('방 안에서는 이름표가 보이지 않는다', (await friend('wind'))?.tag?.hidden === true);
  const n8b = (await writes()).length;
  await g(() => window.__game.travel.toggle());
  await until(() => window.__game.character.place === 'yard', null, 10000);
  say('마당으로 나오면 돌아왔다고 알린다', await until((n) => window.__mock.writes.slice(n).some((w) => w.here === true), n8b, 6000));
  say('나오면 친구와 이름표가 다시 보인다', await until(() => { const f = window.__game.villageFriends.friends.find((v) => v.mark === 'wind'); return f.shown && f.tag.hidden === false; }, null, 6000));

  // 9) 화면을 숨기면 자리를 비우고, 돌아오면 다시 알린다
  const n9 = (await writes()).length;
  await g(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  say('화면을 숨기면 자리를 비웠다고 알린다', await until((n) => window.__mock.writes.slice(n).some((w) => w.here === false), n9, 6000));
  const n9b = (await writes()).length;
  await g(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  say('화면으로 돌아오면 다시 알린다', await until((n) => window.__mock.writes.slice(n).some((w) => w.here === true), n9b, 6000));

  // 화면을 떠났다가(pagehide) 그대로 되살아나면(pageshow) 다시 알린다
  const n9c = (await writes()).length;
  await g(() => window.dispatchEvent(new Event('pagehide')));
  say('화면을 떠나면 자리를 비웠다고 알린다', await until((n) => window.__mock.writes.slice(n).some((w) => w.here === false), n9c, 6000));
  const n9d = (await writes()).length;
  await g(() => window.dispatchEvent(new Event('pageshow')));
  say('떠났던 화면이 되살아나면 다시 알린다', await until((n) => window.__mock.writes.slice(n).some((w) => w.here === true), n9d, 6000));

  // 10) 나중에 온 친구는 한 줄로 알리고, 떠나면 사라진다
  await put('star', doc(STAR, 2, { x: spot.x + 1, z: spot.z - 1 }, { x: spot.x + 1, z: spot.z - 1 }));
  say('나중에 온 친구가 나타난다', await until(() => window.__game.villageFriends.friends.some((f) => f.mark === 'star' && f.shown)));
  say('나중에 온 친구를 한 줄로 알린다', await until(() => { const t = document.getElementById('toast'); return !t.hidden && t.textContent === '별이 마을에 왔습니다'; }, null, 4000), await g(() => document.getElementById('toast').textContent));
  await put('wind', doc(WIND, 3, goal, goal, { here: false }));
  say('떠난 친구는 사라진다', await until(() => { const f = window.__game.villageFriends.friends.find((v) => v.mark === 'wind'); return !f.shown && f.tag.hidden; }, null, 6000));
  say('떠난 친구의 캐릭터가 보이지 않게 된다', await until(() => !window.__game.villageFriends.friends.find((v) => v.mark === 'wind').visible, null, 6000));
  await page.screenshot({ path: `${out}-2-star.png` });

  // 10-2) 넓힌 땅(광장, 10단계): 친구가 광장에 있다고 알리면 그 자리에 보이고, 내가 광장에서 걸어도 자리 글이 간다
  const plaza = { x: 15, z: -22 };
  await put('star', doc(STAR, 3, plaza, plaza));
  say('광장에 있는 친구가 그 자리에 보인다', await until(([x, z]) => { const f = window.__game.villageFriends.friends.find((v) => v.mark === 'star'); return f.shown && !f.walking && Math.hypot(f.pos.x - x, f.pos.z - z) < 0.6; }, [plaza.x, plaza.z], 25000), JSON.stringify(await friend('star')));
  const backTo = await g(() => ({ ...window.__game.character.pos }));
  await g(() => { const G = window.__game; G.character.setPlace('yard', 11, -22, 0); G.view.snapFocus(11, -22); });
  await page.waitForTimeout(900);
  const nPlaza = (await writes()).length;
  await tap(11, -24.5);
  say('광장에서 걸으면 자리 글이 간다', await until((n) => window.__mock.writes.slice(n).some((w) => w.to.z < -16 && w.place === 'village'), nPlaza, 8000), JSON.stringify((await writes()).slice(nPlaza).map((w) => w.to)));
  await until(() => !window.__game.character.walking, null, 20000);
  await page.waitForTimeout(1200);
  say('광장에서도 친구 보기가 꺼지지 않는다', await g(() => window.__game.villageFriends.phase) !== 'none' && (await friend('star'))?.shown === true, await g(() => window.__game.villageFriends.phase + ' ' + window.__game.villageFriends.reason));
  await page.screenshot({ path: `${out}-3-plaza.png` });
  await g((p) => { const G = window.__game; G.character.setPlace('yard', p.x, p.z, 0); G.view.snapFocus(p.x, p.z); }, backTo);
  await page.waitForTimeout(900);

  // 11) 집과 기록은 그대로다
  say('집의 상태를 바꾸지 않는다', await houseState() === house0);
  say('낚시·채집·음악 기록을 바꾸지 않는다', await records() === records0);

  // 12) 쓰기가 거절되면(운영 규칙이 없거나 회원에서 빠짐) 조용히 꺼지고 마을은 그대로 된다
  await g(() => { window.__mock.deny = true; });
  const here = await g(() => ({ ...window.__game.character.pos }));
  await tap(here.x - 2, here.z + 1.5);
  say('쓰기가 거절되면 친구 보기가 꺼진다', await until(() => window.__game.villageFriends.phase === 'none', null, 8000), await g(() => window.__game.villageFriends.reason));
  say('꺼지면 친구가 보이지 않는다', (await friends()).every((f) => !f.shown));
  await until(() => !window.__game.character.walking, null, 20000);
  const after = await g(() => ({ ...window.__game.character.pos }));
  say('꺼진 뒤에도 마을에서 걸을 수 있다', Math.hypot(after.x - here.x, after.z - here.z) > 1);
  say('오류 알림을 띄우지 않는다', !(await g(() => { const t = document.getElementById('toast'); return !t.hidden && t.dataset.kind === 'error'; })));

  // 13) 방 안에서 화면을 열면 마당으로 나올 때까지 알리지도 듣지도 않는다
  await g(() => window.__game.travel.toggle());
  await until(() => window.__game.character.place !== 'yard', null, 10000);
  await page.waitForTimeout(700); // 있는 곳이 저장되기를 기다린다
  await page.reload(); await page.waitForFunction(() => window.__ready === true);
  await g(() => window.__game.villageFriends.ready);
  say('방 안에서 열렸다', await g(() => window.__game.character.place) !== 'yard');
  await put('wind', doc(WIND, 9, spot, spot));
  await page.waitForTimeout(1500);
  say('방 안에서 열면 자리를 알리지 않는다', await g(() => window.__game.villageFriends.phase === 'on' && window.__mock.writes.length === 0), `쓰기 ${await g(() => window.__mock.writes.length)}`);
  say('방 안에서 열면 친구의 자리를 듣지 않는다', await g(() => window.__mock.listeners.length) === 0);
  await g(() => window.__game.travel.toggle());
  await until(() => window.__game.character.place === 'yard', null, 10000);
  say('마당으로 나오면 그때 와 있다고 알린다', await until(() => window.__mock.writes.length >= 1, null, 6000));
  const out1 = (await writes())[0], door = await g(() => ({ ...window.__game.character.pos }));
  say('처음 알리는 자리는 문 앞이다', !!out1 && out1.here === true && out1.place === 'village' && Math.hypot(out1.to.x - door.x, out1.to.z - door.z) < 0.5, JSON.stringify(out1?.to));
  say('나와 보니 와 있던 친구가 보인다', await until(() => window.__game.villageFriends.friends.some((f) => f.mark === 'wind' && f.shown), null, 6000));
  say('이미 와 있던 친구는 알리지 않는다', !(await g(() => { const t = document.getElementById('toast'); return !t.hidden && t.textContent.includes('마을에 왔습니다'); })));

  // 14) 내가 마을을 연 뒤에 쉼터에 들어온 새 회원(달): 첫 읽기가 실패해도 1분 뒤 다시 읽어 알아본다(2026-12-08 GPT 재검토)
  // 1분을 기다리지 않고 화면의 시계(performance.now, Date.now)를 함께 앞으로 돌린다
  const skip = (ms) => g((d) => {
    if (!window.__skew) { const p = performance.now.bind(performance), n = Date.now.bind(Date); window.__skew = { ms: 0 }; performance.now = () => p() + window.__skew.ms; Date.now = () => n() + window.__skew.ms; }
    window.__skew.ms += d;
  }, ms);
  const NEW = 'friend0003', moonSpot = { x: spot.x + 2, z: spot.z + 1 };
  await g((uid) => { const m = window.__mock; m.members.moon = uid; m.failGets = 1; }, NEW);
  await put('moon', doc(NEW, 1, moonSpot, moonSpot));
  await page.waitForTimeout(600);
  say('새 회원의 글을 봐도 1분 안에는 쉼터를 다시 읽지 않는다', await g(() => window.__mock.gets) === 1 && !(await friend('moon'))?.shown);
  await skip(61000);
  await put('wind', doc(WIND, 10, spot, spot)); await put('moon', doc(NEW, 2, moonSpot, moonSpot));
  say('1분 뒤 쉼터를 다시 읽는다(이번 읽기는 실패한다)', await until(() => window.__mock.gets === 2, null, 6000));
  await page.waitForTimeout(400);
  say('읽기에 실패하면 아직 알아보지 못한다', !(await friend('moon'))?.shown);
  await skip(61000);
  await put('wind', doc(WIND, 11, spot, spot)); await put('moon', doc(NEW, 3, moonSpot, moonSpot));
  say('다음 차례에 다시 읽는다', await until(() => window.__mock.gets === 3, null, 6000));
  say('다시 읽은 뒤 새 회원이 보인다', await until(() => window.__game.villageFriends.friends.some((f) => f.mark === 'moon' && f.shown && f.tag.text === '달'), null, 6000));
  await skip(61000);
  await put('wind', doc(WIND, 12, spot, spot)); await put('moon', doc(NEW, 4, moonSpot, moonSpot));
  await page.waitForTimeout(600);
  say('알아본 뒤에는 쉼터를 다시 읽지 않는다', await g(() => window.__mock.gets) === 3);

  // 한 해를 돌아보며 옮겨 다니는 동안 친구에게는 시작한 자리만 간다(21단계)
  await g(async () => { const F = await import('/src/fishing.js'); localStorage.setItem(F.FISHING_KEY, F.serializeFishing({ ...F.createFishingState(), log: { crucian: { count: 3, best: 20, first: '2026-11-24' }, mackerel: { count: 1, best: 30, first: '2026-12-08' } } })); const G = window.__game; G.year.setClock(() => new Date('2026-12-24T03:00:00Z')); G.character.setPlace('yard', 10.5, -18.5, 0); });
  await skip(21000); await until(() => { const w = window.__mock.writes.at(-1); return !!w?.to && Math.hypot(w.to.x - 10.5, w.to.z + 18.5) < 0.6; }); // 시작한 자리를 알린 다음부터 센다
  const sent = (await writes()).length, went = await g(() => window.__game.year.start(1)); await until(() => { const s = window.__game.year.show; return s && !s.busy && s.page === 0; });
  const far = []; for (let i = 1; i <= 3; i++) { await page.locator('.talk-next').tap(); await until((k) => { const s = window.__game.year.show; return s && !s.busy && s.page === k; }, i); await skip(5000); await put('wind', doc(WIND, 12 + i, spot, spot)); await page.waitForTimeout(700); far.push(await g(() => Math.hypot(window.__game.character.pos.x - 10.5, window.__game.character.pos.z + 18.5))); }
  // 먼 장면에 있는 동안 생존 신호(20초마다)가 한 번은 나가게 한 뒤에 센다. 그전의 글은 장면을 드물게 그리는 기계에서는 나가지 않을 수 있다(2026-12-25 #155 의 village)
  const beats = (await writes()).length; await skip(21000); await until((n) => window.__mock.writes.length > n, beats);
  const told = (await writes()).slice(sent), off = told.filter((w) => ['here', 'from', 'to'].some((k) => w[k] && Math.hypot(w[k].x - 10.5, w[k].z + 18.5) > 0.6));
  say('한 해를 돌아보는 동안 친구에게는 시작한 자리가 간다', went && Math.max(...far) > 5 && told.length > 0 && off.length === 0, JSON.stringify({ went, far, told: told.length, off }));

  const passed = logs.filter((l) => l.startsWith('통과')).length, failed = logs.filter((l) => l.startsWith('실패')).length;
  logs.push(`마을 친구 보이기 확인: ${passed} 통과, ${failed} 실패`);
}
