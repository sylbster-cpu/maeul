import { paceTrail, settledRender } from './helpers/settled-render.mjs';
// 숲(3단계 공간 탐색)과 숲 연출(2026-11-24)의 확인. 화면에서만 보이는 문제가 되풀이되어 만든 시험이다.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/forest.mjs
// 1. 첫 방문 안내는 처음 열 때만 뜬다
// 2. 오늘의 발견을 찾기 전에는 숲 쪽으로 잎이 흘러간다 (처음 화면에서)
// 3. 발견 자리 세 곳 모두(날짜를 붙잡아 바꿔 가며), 카메라 네 방향 모두: 오늘의 발견 곁에서 캐릭터 머리와 발견물을
//    불투명한 것이 가리지 않는다(나무가 가리면 그 나무가 비친다. 2026-11-24 고침). 누르면 그 뒤에 서서 줍는다.
//    잎이 비치기를 실제 시간이 아니라 그린 화면 수로 기다린다(느린 CI 에서 0.9초 동안 화면이 두 장도 안 그려져 실패했다, PR #58 GPT 검토).
//    셋째 자리 검사 뒤에는 시험을 시작한 날짜로 붙잡아 두어, 시험 도중 한국 자정을 넘겨도 오늘의 발견이 바뀌지 않는다
// 4. 처음 주울 때 솟음·말풍선·반짝임이 나고, 주운 것은 사라진다(4단계 채집, 기록에 남음). 주운 뒤에는 잎 단서가 멎는다
// 5. 줄기 한가운데에서 시작해도 걸어 나간다 (예전 저장 자리가 새 나무 자리여도 갇히지 않는다)
// 6. 가까운 주울 거리(숲 8칸, 숲길 11칸 안)는 곧 반짝이고, 둘레에 아무것도 없으면 가까운 반짝임이 나지 않는다
//    (2026-12-02 사용자 관찰 "아이템인줄 모르고 지나갈 때가 많아요" → 사용자 결정). 게임 시계로 기다린다
export default async function forestTour(page, { out, logs }) {
  const shot = name => settledRender(page, name, () =>
    page.screenshot({ path: `${out}-${name}.png` }));
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const cdp = await page.context().newCDPSession(page);
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  // 카메라가 멈춘 뒤의 화면 자리를 누른다
  const groundTap = async (x, z) => {
    let p = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
    for (let i = 0; i < 40; i++) {
      await frames(4);
      const q = await g(([a, b]) => window.__game.view.screenPoint(a, b), [x, z]);
      const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5;
      p = q;
      if (still) break;
    }
    await tap(p.x, p.y);
  };
  const toastText = () => g(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  const forestState = () => g(() => window.__game.view.forest.state);

  await paceTrail(page);
  // 1. 첫 방문 안내
  await page.waitForTimeout(300);
  const zero = await toastText();
  say('처음 열면 「안내」 단추를 알린다', zero.includes('「안내」'), zero.slice(0, 30));
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await paceTrail(page);
  await page.waitForTimeout(300);
  const first = await toastText();
  say('두 번째로 열면 숲 안내가 뜬다', first.includes('숲길'), first.slice(0, 30));

  // 2. 처음 화면의 잎 단서 (3초쯤 뒤, 그 뒤 6.5초마다. 게임 시계 기준)
  await page.waitForFunction(() => window.__game.view.forest.state.cues > 0, null, { timeout: 40000 }).catch(() => {});
  const cue = await forestState();
  say('찾기 전에는 숲 쪽으로 잎 단서가 흐른다', cue.cues > 0 && cue.found === 0, JSON.stringify({ cues: cue.cues, found: cue.found }));
  await shot(`0-cue`);

  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await paceTrail(page);
  await page.waitForTimeout(300);
  const second = await toastText();
  say('다시 열면 숲 안내가 뜨지 않는다', !second.includes('숲길'), second.slice(0, 30));

  // 바닥 꾸밈이 그려졌다 (자리는 단위 시험이 본다)
  const decor = (await forestState()).decor;
  say('숲 바닥에 돌·풀·꽃이 있다', decor.stones > 0 && decor.tufts > 0 && decor.flowers > 0, JSON.stringify(decor));

  // 3. 카메라 네 방향. 캐릭터 머리(1.45)와 발견물(0.85)까지 카메라에서 곧게 그은 선에 불투명한 것이 먼저 걸리지 않는가
  const site = (await forestState()).site;
  // 카메라에서 target 까지 곧게 그은 선에 target 보다 0.45 넘게 앞에 있는 불투명한 메시가 있는가
  const blockers = (st) => g(async (st) => {
    const T = await import('./src/three.js');
    const { view, character } = window.__game;
    const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    // 캐릭터 자신의 머리카락과 몸은 세지 않는다(새 주민은 머리가 커서 머리 한가운데로 그은 선이 0.45칸 앞에서 제 머리에 먼저 닿는다)
    const own = (o) => { for (let p = o; p; p = p.parent) if (p === character.figure) return true; return false; };
    // 곁에 선 나무에서 떨어지는 낙엽 한 장(네 점짜리 마름모, src/fx.js)도 세지 않는다. 잠깐 스쳐 지나갈 뿐이다(2026-12-26 CI 에서 한 번 걸렸다)
    const leaf = (o) => o.geometry.type === 'BufferGeometry' && o.geometry.attributes.position.count === 4;
    const ray = new T.Raycaster();
    const blocker = (x, y, z) => {
      const target = new T.Vector3(x, y, z);
      const ndc = target.clone().project(view.camera);
      ray.setFromCamera(new T.Vector2(ndc.x, ndc.y), view.camera);
      const far = ray.ray.origin.distanceTo(target) - 0.45;
      const hit = ray.intersectObjects(view.scene.children, true)
        .find((h) => h.object.isMesh && shown(h.object) && !own(h.object) && !leaf(h.object) && (h.object.material.opacity ?? 1) > 0.9 && h.distance < far);
      return hit ? { name: hit.object.geometry.type, at: hit.point.toArray().map((v) => +v.toFixed(2)) } : null;
    };
    const p = character.pos;
    return { head: blocker(p.x, 1.45, p.z), item: blocker(st.x, 0.85, st.z), dist: +Math.hypot(p.x - st.x, p.z - st.z).toFixed(2), special: view.forest.state.special };
  }, st);
  // 3a. 카메라 네 방향: 오늘의 발견 바로 바깥(1.6칸, 줍는 거리 1.3 밖)의 카메라 반대쪽에 서서 잰다.
  //     발견 자리는 날마다 세 곳을 돈다. 잇달은 사흘로 날짜를 붙잡아 세 자리를 모두 본다
  const startedAt = await g(() => Date.now());
  const SITE_DAYS = ['2026-11-24', '2026-11-25', '2026-11-26'];
  const sitesSeen = new Set();
  for (const day of SITE_DAYS) {
    await page.clock.setFixedTime(new Date(`${day}T03:00:00Z`)); // 한국 정오
    await page.reload();
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    await paceTrail(page);
    await frames(10);
    const daySite = (await forestState()).site;
    sitesSeen.add(`${daySite.x},${daySite.z}`);
    for (let turn = 0; turn < 4; turn++) {
      if (turn) await g(() => window.__game.view.rotateCamera(1));
      await frames(20); // 카메라가 돌기를 기다린다
      await g((s) => {
        const f = window.__game.view.basis().forward;
        window.__game.character.teleport(s.x + f.x * 1.6, s.z + f.z * 1.6); window.__game.view.snapFocus(s.x, s.z);
      }, daySite);
      await frames(30); // 잎이 비쳐 옅어지기를 기다린다(그린 화면 수로)
      const seen = await blockers(daySite);
      say(`${day} 발견 자리, 카메라 ${turn * 90}도: 오늘의 발견 곁에서 캐릭터 머리와 발견물을 불투명한 것이 가리지 않는다`,
        !seen.head && !seen.item && seen.special, JSON.stringify({ site: daySite, ...seen }));
      if (day === SITE_DAYS[0]) await shot(`1-turn${turn}`);
    }
  }
  say('발견 자리 세 곳을 모두 보았다', sitesSeen.size === 3, JSON.stringify([...sitesSeen]));
  // 시험을 시작한 날짜로 붙잡아 두고 이어 간다(시험 도중 한국 자정을 넘겨도 오늘의 발견이 그대로다)
  await page.clock.setFixedTime(new Date(startedAt));
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await paceTrail(page);
  await frames(10);

  // 3b. 오늘의 발견을 누르면 카메라 반대쪽 곁(1.15칸)으로 걸어가 줍는다
  await g(() => { window.__game.character.teleport(-7.5, -3); window.__game.view.snapFocus(-7.5, -3); });
  await page.waitForTimeout(300);
  await groundTap(site.x, site.z);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 20000 }).catch(() => {});
  const walked = await g((s) => {
    const p = window.__game.character.pos, f = window.__game.view.basis().forward;
    const toast = document.getElementById('toast')?.textContent || '';
    return { dist: +Math.hypot(p.x - s.x, p.z - s.z).toFixed(2), behind: (p.x - s.x) * f.x + (p.z - s.z) * f.z > 0, toast: toast.includes('숲에서 발견'), picked: window.__game.gathering.pickedToday('special') };
  }, site);
  say('오늘의 발견을 누르면 그 뒤에 서서 줍고 알림이 뜬다', walked.dist < 1.6 && walked.behind && walked.toast && walked.picked, JSON.stringify(walked));

  // 4. 처음 줍는 순간: 솟고, 말풍선이 뜨고, 반짝임이 인다. 새로 열고 기록을 비운 뒤 본다.
  // 서 있던 자리가 저장되므로, 발견물 곁에서 새로 열면 열자마자 줍는다. 집 앞으로 옮긴 뒤 새로 연다
  await g(() => { window.__game.character.teleport(12, 12.6); window.__game.view.snapFocus(12, 12.6); localStorage.removeItem('maeul:gathering'); });
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await paceTrail(page);
  await g((s) => { window.__game.character.teleport(s.x + 3, s.z + 2); window.__game.view.snapFocus(s.x, s.z); }, site);
  await page.waitForTimeout(300);
  await groundTap(site.x, site.z);
  const popped = await page.waitForFunction(() => window.__game.view.forest.state.itemY > 1.4, null, { timeout: 20000 }).then(() => true).catch(() => false);
  const moment = await g(() => ({ ...window.__game.view.forest.state, particles: window.__game.view.feel.particles }));
  say('처음 주우면 발견물이 솟고 말풍선과 반짝임이 난다', popped && moment.bubble && moment.particles > 0 && moment.found === 1,
    JSON.stringify({ itemY: +moment.itemY.toFixed(2), bubble: moment.bubble, particles: moment.particles }));
  await shot(`2-found`);
  // 주우면 솟음이 끝난 뒤 사라지고, 다시 가도 나지 않는다
  await page.waitForFunction(() => !window.__game.view.forest.state.popping && !window.__game.view.forest.state.bubble, null, { timeout: 20000 }).catch(() => {});
  await g((s) => window.__game.character.goTo(s.x + 3, s.z + 2), site);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 20000 }).catch(() => {});
  await g((s) => window.__game.character.goTo(s.x + 0.3, s.z + 0.3), site);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 20000 }).catch(() => {});
  const again = await forestState();
  say('주운 오늘의 발견은 사라지고, 다시 가도 크게 나지 않는다', again.found === 1 && !again.special && !again.popping, JSON.stringify({ found: again.found, special: again.special }));
  // 주운 뒤에는 잎 단서가 멎는다. 새로 열어도 주운 것은 기록에 남아 그대로다 (단서 간격 6.5초보다 길게 본다, 게임 시계 기준)
  await g(() => { window.__game.character.teleport(12, 12.6); window.__game.view.snapFocus(12, 12.6); });
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await paceTrail(page);
  const waited = await g(() => new Promise((done) => {
    let t = 0, last = performance.now();
    const step = (now) => { t += Math.min(0.05, (now - last) / 1000); last = now; if (t >= 8) done(t); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }));
  const after = await forestState();
  say('주운 뒤에는 새로 열어도 오늘의 발견이 없고 잎 단서가 나지 않는다', after.cues === 0 && !after.special, JSON.stringify({ cues: after.cues, special: after.special, waited: +waited.toFixed(1) }));

  // 5. 줄기 한가운데에서 시작해도 걸어 나간다 (새 숲 나무 (-12,-8))
  await g(() => { window.__game.character.teleport(-12, -8); window.__game.view.snapFocus(-12, -8); });
  await page.waitForTimeout(300);
  const ok = await g(() => window.__game.character.goTo(-9, -8));
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 10000 }).catch(() => {});
  const pos = await g(() => ({ ...window.__game.character.pos }));
  say('줄기 한가운데에서 시작해도 걸어 나간다', Math.hypot(pos.x + 12, pos.z + 8) > 1, JSON.stringify({ ok, pos }));

  // 6. 가까운 주울 거리의 반짝임
  const { trailNearest, trailPoint } = await import('../src/forest.js');
  const place = (x, z) => g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  // 5번의 걸음이 닿는 자리(-9.5,-7.5) 곁에 그 시간대의 주울 거리(-9.6,-7.4)가 놓이는 날이 있다. 그러면 그것을 줍는데,
  // 날아오는 0.3초 동안은 아직 보이는 것으로 읽혀 아래에서 이미 주운 것을 고르게 된다(2026-12-06 에 그렇게 실패했다). 다 주운 뒤에 읽는다
  await page.waitForFunction(() => !window.__game.view.forest.busy, null, { timeout: 10000 }).catch(() => {});
  const spots = (await forestState()).at;
  const ids = Object.keys(spots);
  const nearest = (x, z) => Math.min(...ids.map((id) => Math.hypot(spots[id].x - x, spots[id].z - z)));
  // 주울 거리에서 가장 먼 마당 자리(집 앞 쪽)
  const quiet = [[6, 6], [8, 4], [9, 8], [4, 8]].map(([x, z]) => ({ x, z, d: nearest(x, z) })).sort((a, b) => b.d - a.d)[0];
  await place(quiet.x, quiet.z);
  await frames(5);
  const q0 = (await forestState()).nearGlints;
  await frames(80); // 화면 80장 = 게임 시계로 4초쯤(한 장에 0.05초까지만 센다)
  const q1 = await forestState();
  say('둘레에 주울 거리가 없으면 가까운 반짝임이 나지 않는다', quiet.d >= 11 && q1.near.length === 0 && q1.nearGlints === q0,
    JSON.stringify({ at: quiet, near: q1.near, added: q1.nearGlints - q0 }));
  const waitNear = async (id) => {
    const n0 = (await forestState()).nearGlints;
    await page.waitForFunction(([k, n]) => { const s = window.__game.view.forest.state; return s.nearGlints > n && s.near.includes(k); }, [id, n0], { timeout: 40000 }).catch(() => {});
    return forestState();
  };
  const fid = ids.find((id) => /:s\d+$/.test(id));
  if (fid) {
    await place(spots[fid].x + 2.4, spots[fid].z + 1.2);
    const st = await waitNear(fid);
    say('숲의 주울 거리 곁에 서면 그것이 곧 반짝인다', st.near.includes(fid) && st.nearGlints > q1.nearGlints, JSON.stringify({ id: fid, near: st.near, nearGlints: st.nearGlints }));
  } else say('숲의 주울 거리 곁에 서면 그것이 곧 반짝인다', false, '남은 숲 주울 거리가 없다');
  const tid = ids.find((id) => /:t\d+$/.test(id));
  if (tid) {
    // 숲길에서 10칸 앞(길 앞쪽 3~7칸은 캐릭터 몸에 가리므로 그 전에, 머리 위로 보일 때 반짝여야 한다)
    const p = trailPoint(trailNearest(spots[tid].x, spots[tid].z).s - 10);
    await place(p.x, p.z);
    const st = await waitNear(tid);
    say('숲길에서 10칸 앞의 주울 거리가 반짝인다', st.near.includes(tid), JSON.stringify({ id: tid, near: st.near }));
    await page.waitForFunction(() => window.__game.view.chasing && !document.getElementById('scene').classList.contains('fading'), null, { timeout: 10000 }).catch(() => {});
    await frames(10);
    await shot('6-trail-item');
  } else say('숲길에서 10칸 앞의 주울 거리가 반짝인다', false, '남은 숲길 주울 거리가 없다');
}
