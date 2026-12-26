// 광장 벤치를 눌러 걸어가 앉고, 다시 누르거나 다른 곳을 눌러 일어나는지 본다(2026-12-16 Claude. 체험판에서 쓰던 확인 스크립트를 운영 시험으로 옮김).
//   TOUCH=1 node tools/shot.mjs / shots/bench 390 844 test/bench.mjs   (CALM=1 이면 움직임 줄이기)
export default async function bench(page, { out, logs }) {
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const calm = process.env.CALM === '1';
  const SEATS = [{ id: 'bench:0', x: 6.5, z: -26, face: Math.PI / 2 }, { id: 'bench:1', x: 17.5, z: -26, face: -Math.PI / 2 }, { id: 'bench:2', x: 12, z: -31.5, face: 0 }];
  const place = (x, z) => g(([a, b]) => { window.__game.character.teleport(a, b); window.__game.view.snapFocus(a, b); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }, [x, z]);
  const point = (x, y, z) => g(([a, b, c]) => { const { view } = window.__game; const v = new view.scene.position.constructor(a, b, c).project(view.camera); const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, [x, y, z]);
  // 카메라가 멈춘 뒤의 화면 자리를 누른다
  const tapWorld = async (x, y, z) => {
    let p = await point(x, y, z);
    for (let i = 0; i < 40; i++) { await frames(4); const q = await point(x, y, z); const still = Math.hypot(q.x - p.x, q.y - p.y) < 0.5; p = q; if (still) break; }
    await page.touchscreen.tap(p.x, p.y); return p;
  };
  const who = () => g(() => { const c = window.__game.character, f = c.figure; return { seated: c.seated, walking: c.walking, pos: { x: c.pos.x, z: c.pos.z }, fig: { x: f.position.x, y: f.position.y, z: f.position.z, rot: f.rotation.y } }; });
  const hint = () => g(() => document.querySelector('#hint')?.textContent || '');
  const toast = () => g(() => document.querySelector('#toast')?.textContent || '');
  const seatedOn = (id, timeout = 90000) => page.waitForFunction((k) => window.__game.character.seated?.id === k, id, { timeout, polling: 100 }).then(() => true).catch(() => false);
  const settled = async () => { for (let i = 0; i < 60; i++) { const a = await who(); await frames(4); const b = await who(); if (Math.abs(a.fig.y - b.fig.y) < 1e-4 && Math.abs(a.fig.x - b.fig.x) < 1e-4 && Math.abs(a.fig.z - b.fig.z) < 1e-4) return b; } return who(); };
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const sounds = () => g(() => window.__sounds || []);
  await g(() => { const a = window.__game.audio, play = a.play.bind(a); window.__sounds = []; a.play = (name, o) => { window.__sounds.push(name); return play(name, o); }; });

  // 1. 벤치를 누르면 걸어가 앉는다(세 벤치 모두)
  const starts = [[9.5, -24.5], [14.5, -28.5], [9.5, -29.5]];
  for (let i = 0; i < 3; i++) {
    const s = SEATS[i];
    await place(...starts[i]); await frames(20);
    const before = (await sounds()).filter((n) => n === 'sit').length;
    await tapWorld(s.x, 0.55, s.z); await frames(3);
    const going = await who();
    const ok = await seatedOn(s.id);
    const w = await settled();
    say(`벤치 ${i}: 누르면 걸어가 앉는다`, ok && (going.walking || going.seated?.id === s.id), { 걷는중: going.walking, 알림: await toast() });
    say(`벤치 ${i}: 그려진 자리가 벤치 위다`, ok && Math.hypot(w.fig.x - s.x, w.fig.z - s.z) < 0.02 && Math.abs(w.fig.y - 0.3) < 0.08, { x: +w.fig.x.toFixed(2), y: +w.fig.y.toFixed(2), z: +w.fig.z.toFixed(2) });
    say(`벤치 ${i}: 벤치가 보는 쪽을 본다`, ok && turn(w.fig.rot, s.face) < 0.05, { 돌림: +w.fig.rot.toFixed(2), 벤치: +s.face.toFixed(2) });
    say(`벤치 ${i}: 서 있던 자리는 벤치 앞 칸이다`, ok && Math.hypot(w.pos.x - s.x, w.pos.z - s.z) < 1.35 && Math.hypot(w.pos.x - s.x, w.pos.z - s.z) > 1.0, { x: +w.pos.x.toFixed(2), z: +w.pos.z.toFixed(2) });
    if (i === 0) {
      say('앉으면 안내가 바뀌고 앉는 소리가 난다', (await hint()).includes('앉았습니다') && (await sounds()).filter((n) => n === 'sit').length === before + 1, await hint());
      await page.screenshot({ path: `${out}-seated0.png` });
      // 집의 상태가 바뀌어도(가구에 매인 자리가 아니므로) 일어나지 않는다
      const r = await g(() => { const { store } = window.__game; let ok = false; for (let x = 0; x < 6 && !ok; x++) for (let y = 0; y < 6 && !ok; y++) ok = store.dispatch({ type: 'placeObject', space: 'main', id: store.nextId(), part: 'chair', x, y, rot: 0, by: store.playerId }).ok; return { ok, seated: window.__game.character.seated?.id }; });
      await frames(6);
      say('집의 상태가 바뀌어도 일어나지 않는다', r.ok && (await who()).seated?.id === s.id, r);
    }
    if (i === 2) await page.screenshot({ path: `${out}-seated2.png` });
  }

  // 2. 앉은 벤치를 다시 누르면 일어난다
  await tapWorld(SEATS[2].x, 0.55, SEATS[2].z); await frames(4);
  let w = await settled();
  say('앉은 벤치를 다시 누르면 일어난다', !w.seated && Math.hypot(w.fig.x - w.pos.x, w.fig.z - w.pos.z) < 0.02 && Math.abs(w.fig.y) < 0.1, { y: +w.fig.y.toFixed(2), 안내: await hint() });
  say('일어나면 안내가 돌아온다', !(await hint()).includes('앉았습니다'), await hint());

  // 3. 앉은 채 땅을 누르면 일어나 걸어간다
  await tapWorld(SEATS[2].x, 0.55, SEATS[2].z); const again = await seatedOn('bench:2'); await settled();
  const target = await g(() => window.__game.view.screenPoint(9.5, -29.5));
  await page.touchscreen.tap(target.x, target.y);
  await page.waitForFunction(() => !window.__game.character.walking && !window.__game.character.seated, null, { timeout: 60000, polling: 100 }).catch(() => {});
  w = await settled();
  say('앉은 채 땅을 누르면 일어나 그리로 걸어간다', again && !w.seated && Math.hypot(w.pos.x - 9.5, w.pos.z + 29.5) < 0.8, { x: +w.pos.x.toFixed(2), z: +w.pos.z.toFixed(2) });

  // 4. 걸어가는 도중에 다른 곳을 누르면 앉지 않는다
  await place(9.5, -24.5); await frames(20);
  await tapWorld(SEATS[2].x, 0.55, SEATS[2].z);
  await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 20000, polling: 'raf' }).catch(() => {});
  await frames(6);
  const stop = await g(() => window.__game.view.screenPoint(8.5, -27.5));
  await page.touchscreen.tap(stop.x, stop.y);
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000, polling: 100 }).catch(() => {});
  await frames(20); w = await who();
  say('걸어가는 도중에 다른 곳을 누르면 앉지 않는다', !w.seated && Math.hypot(w.pos.x - 8.5, w.pos.z + 27.5) < 0.8, { x: +w.pos.x.toFixed(2), z: +w.pos.z.toFixed(2) });

  // 5. 한 벤치에 앉은 채 다른 벤치를 누르면 옮겨 앉는다
  await place(8.5, -25.5); await frames(20);
  await tapWorld(SEATS[0].x, 0.55, SEATS[0].z); const first = await seatedOn('bench:0'); await settled();
  // 세로 화면에서는 한 벤치에 앉으면 다른 벤치가 화면 밖이라, 누른 뒤의 처리를 바로 부른다
  await g(() => window.__game.life.action('life:bench:2')); const second = await seatedOn('bench:2'); w = await settled();
  say('앉은 채 다른 벤치를 누르면 옮겨 앉는다', first && second && Math.hypot(w.fig.x - 12, w.fig.z + 31.5) < 0.02, { x: +w.fig.x.toFixed(2), z: +w.fig.z.toFixed(2) });

  // 5-2. 앉았다 일어나 벤치 앞을 가로지르거나 벤치 뒤로 갈 수 있다(2026-12-16 사용자 보고: 벤치 아래쪽에서 앉았다가 위쪽을 누르니 막힌 듯 가지 않았다.
  //      두 설 칸의 가운데는 열려 있는데 그 사이 직선이 벤치의 막힌 둘레에 걸렸다)
  const stands = await g(async () => (await import('./src/commons.js')).BENCH_SEATS.map((b) => ({ id: b.id, x: b.x, z: b.z, face: b.face, stands: b.stands })));
  const walkTo = async (x, z) => {
    await g(([a, b]) => window.__game.character.goTo(a, b), [x, z]);
    await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 40000, polling: 100 }).catch(() => {});
    return who();
  };
  for (const b of stands) for (let k = 0; k < b.stands.length; k++) {
    const from = b.stands[k], other = b.stands[1 - k];
    for (const [name, tx, tz] of [['벤치 앞을 가로질러', other.x + (other.x - from.x), other.z + (other.z - from.z)], ['벤치 뒤로', b.x - 2 * Math.sin(b.face), b.z - 2 * Math.cos(b.face)]]) {
      await place(from.x, from.z); await frames(6);
      await g((id) => window.__game.life.action('life:' + id), b.id); const sat = await seatedOn(b.id, 30000); await settled();
      w = await walkTo(tx, tz);
      say(`${b.id} 설 칸 ${k}: 앉았다 일어나 ${name} 걸어간다`, sat && !w.seated && !w.walking && Math.hypot(w.pos.x - tx, w.pos.z - tz) < 0.8, { 목표: [+tx.toFixed(1), +tz.toFixed(1)], 선곳: [+w.pos.x.toFixed(2), +w.pos.z.toFixed(2)], 걷는중: w.walking });
    }
  }

  // 6. 새로 열면 앉아 있지 않다(저장하지 않는다)
  await page.reload(); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  say('새로 열면 앉아 있지 않다', !(await who()).seated);
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
