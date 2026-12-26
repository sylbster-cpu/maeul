// 바탕 정리(2026-12-02 사용자 결정 "그림자 비용 줄이기", "입자 기계 정리")의 확인.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/shadow.mjs
// 1. 마당에 가만히 서 있으면 그림자 지도를 가끔만(0.25초마다) 다시 그리고, 걸으면 매 화면 다시 그린다
// 2. 집에 들어가면(장면이 바뀌면) 곧 다시 그린다
// 3. 동그란 입자(반짝임)는 붙는 곳마다 한 번에 그린다. 사라질 때 다음 기계가 그 자리에서 뿜는다
// 4. 숨은 곳에는 뿜지 않는다(자리가 넉넉할 때 견줘 본다). 5. 살아 있는 알갱이·한 묶음의 한도
// 화면 수는 실제 시간이 아니라 그린 화면 수로 센다(느린 CI 에서도 같은 뜻이 되게)
export default async function shadowTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const sh = () => g(() => { const f = window.__game.view.feel; return { r: f.shadowRenders, f: f.shadowFrames }; });
  if (await g(() => window.__game.character.place !== 'yard')) { await g(() => window.__game.travel.toggle()); await page.waitForFunction(() => window.__game.view.place === 'yard'); }
  // 문(열리고 닫히는 동안 그림자를 따라 그린다)과 나무에서 떨어진 마당 자리에 세우고, 문이 다 닫히기를 기다린다
  await g(() => { window.__game.character.setPlace('yard', 6, 18, 0); window.__game.view.snapFocus(6, 18); });
  await frames(60);

  // 1. 가만히 / 걷기
  const a = await sh();
  await frames(40);
  const b = await sh();
  const idle = (b.r - a.r) / (b.f - a.f);
  say('마당에 가만히 서 있으면 그림자를 가끔만 다시 그린다', b.f - a.f >= 40 && idle < 0.5, JSON.stringify({ renders: b.r - a.r, frames: b.f - a.f }));
  // 12칸쯤 걸어가게 하고(게임 시계로 2초 넘게), 걷는 동안의 15장을 본다
  await g(() => { const c = window.__game.character; c.goTo(c.pos.x + 12, c.pos.z); });
  await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 10000 }).catch(() => {});
  const c = await sh();
  await frames(15);
  const walking = await g(() => window.__game.character.walking);
  const d = await sh();
  const walk = (d.r - c.r) / (d.f - c.f);
  say('걷는 동안에는 매 화면 그림자를 다시 그린다', walking && walk > 0.85, JSON.stringify({ renders: d.r - c.r, frames: d.f - c.f, walking }));
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 }).catch(() => {});
  await page.screenshot({ path: `${out}-yard.png` });

  // 해 그림자의 범위는 화면의 가운데를 따라가고, 벌려 넓게 보면 함께 넓어진다(2026-12-26. 전에는 숲과 어귀에서 안쪽 나무에 그림자가 없고 그림자가 곧게 잘렸다)
  // far: 화면을 일곱 줄 일곱 칸으로 짚은 자리의 땅이 그림자 그림의 어디까지 가는가(1이면 끝). 세로 화면의 맨 구석은 조금 넘는다(1.10)
  const cover = (spots, zoom) => g(async ([list, k]) => {
    const THREE = await import('./src/three.js'), { character: c, view } = window.__game, cam = view.camera, out = [];
    let sun = null; view.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun = o; });
    const size = view.viewSize; if (k !== 1) view.zoomBy(k);
    for (const [name, x, z] of list) {
      c.setPlace('yard', x, z, 0); view.snapFocus(x, z); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      cam.updateMatrixWorld(); sun.shadow.camera.updateMatrixWorld(); let far = 0;
      for (let n = 0; n < 49; n++) {
        const sx = (n % 7) / 3 - 1, sy = Math.floor(n / 7) / 3 - 1;
        const a = new THREE.Vector3(sx, sy, -1).unproject(cam), b = new THREE.Vector3(sx, sy, 1).unproject(cam); a.lerp(b, a.y / (a.y - b.y));
        if (a.x < -15 || a.x > 65 || a.z < -59 || a.z > 31) continue; // 마을 밖의 빈 땅
        const p = a.project(sun.shadow.camera); far = Math.max(far, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
      }
      out.push([name, +far.toFixed(2)]);
    }
    if (k !== 1) view.zoomBy(size / view.viewSize); return out;
  }, [spots, zoom]);
  const SPOTS = [['집 앞', 12, 14], ['숲 어귀', -2.35, -1.85], ['숲', -6.5, -4.6], ['마당 북쪽', 12, -9], ['연못가', 24.6, 18], ['광장', 12, -26], ['초원', 46, -28]];
  const plain = await cover(SPOTS, 1), wide = await cover(SPOTS, 9);
  say('화면에 보이는 땅을 그림자의 범위가 덮는다(집 앞에서 초원까지)', plain.every(([, far]) => far > 0.3 && far < 1.12), JSON.stringify(plain));
  say('벌려서 가장 넓게 보아도 그림자의 범위가 화면을 덮는다', wide.every(([, far]) => far > 0.3 && far < 1.12), JSON.stringify(wide));
  // 먼 곳에서 「집 안으로」를 눌러 들어가도 방이 그림자의 범위 안이다(방의 네 구석을 본다). 나오면 다시 마당을 덮는다
  const rooms = [];
  for (const [name, x, z] of [['나루', 22.5, 29.5], ['연못가', 24.6, 18], ['초원', 46, -28]]) {
    await g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]); await frames(4);
    await g(() => window.__game.travel.toggle()); await page.waitForFunction(() => window.__game.view.place === 'main', null, { timeout: 10000 }); await frames(4);
    rooms.push([name, await g(async () => {
      const THREE = await import('./src/three.js'), { LEVELS } = await import('./src/parts.js'), { view, store } = window.__game, [w, h] = LEVELS[store.state.house.level].room; let sun = null; view.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun = o; });
      sun.shadow.camera.updateMatrixWorld(); return +Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([a, b]) => { const p = new THREE.Vector3(a, 0, b).project(sun.shadow.camera); return Math.max(Math.abs(p.x), Math.abs(p.y)); })).toFixed(2);
    })]);
    await g(() => window.__game.travel.toggle()); await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 10000 });
  }
  say('먼 곳에서 단추로 집에 들어가도 방이 그림자의 범위 안이다', rooms.every(([, far]) => far > 0 && far < 0.9), JSON.stringify(rooms));
  await g(() => { window.__game.character.setPlace('yard', 6, 18, 0); window.__game.view.snapFocus(6, 18); }); await frames(20);

  // 2. 장면이 바뀌면 곧 다시 그린다(장면이 바뀐 다음 화면에 일부러 다시 그린 횟수가 는다)
  await frames(20);
  const forced0 = await g(() => window.__game.view.feel.shadowForced);
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'main', null, { timeout: 10000 });
  await frames(3);
  const forced1 = await g(() => window.__game.view.feel.shadowForced);
  say('집에 들어가면 곧 그림자를 다시 그린다', forced1 > forced0, JSON.stringify({ before: forced0, after: forced1 }));
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 10000 });
  await frames(10);

  // 2-1. 카메라를 돌리고 방을 오가도(집을 새로 지어도) 추적하는 것이 늘지 않는다(GPT 검토 PR #62: 버린 문을 계속 잡았다)
  const tracked0 = await g(() => window.__game.view.feel.shadowTracked);
  for (let i = 0; i < 8; i++) { await g(() => window.__game.travel.camera(1)); await frames(3); }
  for (let i = 0; i < 3; i++) {
    await g(() => window.__game.travel.toggle());
    await page.waitForFunction(() => window.__game.view.place === 'main', null, { timeout: 10000 });
    await frames(3);
    await g(() => window.__game.travel.toggle());
    await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 10000 });
    await frames(3);
  }
  const tracked1 = await g(() => window.__game.view.feel.shadowTracked);
  say('카메라를 여덟 번 돌리고 방을 세 번 오가도 그림자 추적 수가 그대로다', tracked1 === tracked0 && tracked0 > 0, JSON.stringify({ before: tracked0, after: tracked1 }));
  await frames(20);

  // 3. 입자: 한 번에 그리기, 사라질 때 다음 기계
  const batch = await g(async () => {
    const v = window.__game.view, p = window.__game.character.pos;
    v.fx.sparkle(p.x, 1.2, p.z, { count: 12, radius: 1 });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const meshes = [];
    // 장면 바로 아래(이 반짝임이 붙은 곳)의 반짝임 묶음만 센다. 먼지는 다른 묶음이고, 숲의 반짝임은 숲 묶음에 붙는다(붙는 곳마다 한 묶음)
    for (const o of v.scene.children) if (o.isMesh && o.geometry?.isInstancedBufferGeometry && o.material.blending === 2 && o.geometry.instanceCount > 0) meshes.push(o.geometry.instanceCount);
    return { meshes, count: v.feel.particles };
  });
  say('반짝임 열두 개를 그림 하나로 한 번에 그린다', batch.meshes.length === 1 && batch.meshes[0] === 12, JSON.stringify(batch));
  await page.screenshot({ path: `${out}-sparkle.png` });
  await frames(40);
  // 장면 바로 아래 반짝임 묶음에 그려지는 수로 센다(다른 곳의 입자가 사라지는 것과 섞이지 않게)
  const burst = await g(async () => {
    const v = window.__game.view, p = window.__game.character.pos;
    const starsHere = () => { let n = 0; for (const o of v.scene.children) if (o.isMesh && o.geometry?.isInstancedBufferGeometry && o.material.blending === 2) n += o.geometry.instanceCount; return n; };
    v.fx.emit({ look: 'star', count: 1, at: { x: p.x, y: 2, z: p.z }, life: 0.15, size: 0.4, onDeath: { look: 'star', count: 6, life: 0.6, size: 0.4, shape: { kind: 'disc', radius: 0.5 } } });
    let most = 0;
    for (let i = 0; i < 40; i++) { await new Promise((r) => requestAnimationFrame(r)); most = Math.max(most, starsHere()); }
    return { most };
  });
  say('사라질 때 그 자리에서 다음 기계가 뿜는다(폭죽의 펑)', burst.most >= 6, JSON.stringify(burst));
  await frames(40);
  // 4. 숨은 곳에는 뿜지 않는다. 자리가 넉넉할 때 본다(한도가 차서 0 이 되는 것과 가르려고, GPT 재검토 PR #62)
  const hidden = await g(() => {
    const v = window.__game.view, p = window.__game.character.pos;
    const room = v.scene.children.find((o) => o.isGroup && o !== v.outside && o.visible === false); // 마당에 있는 동안의 방
    const free = 600 - v.feel.particles;
    const inRoom = room ? v.fx.emit({ look: 'star', count: 5, life: 1 }, room) : -1;
    const here = v.fx.emit({ look: 'star', count: 5, life: 1, at: { x: p.x, y: 1.5, z: p.z } }); // 견줄 것: 보이는 곳에는 뿜는다
    return { free, inRoom, here };
  });
  say('보이지 않는 방에는 뿜지 않는다(자리가 넉넉할 때, 보이는 곳에는 같은 설정으로 뿜는다)', hidden.free >= 50 && hidden.inRoom === 0 && hidden.here === 5, JSON.stringify(hidden));
  await frames(40);
  // 5. 한도: 한꺼번에 2000개를 청해도 살아 있는 알갱이는 600개, 한 묶음은 256개까지만 그린다
  const caps = await g(async () => {
    const v = window.__game.view, p = window.__game.character.pos;
    const before = v.feel.particles;
    v.fx.emit({ look: 'dust', count: 2000, at: { x: p.x, y: 0.5, z: p.z }, life: 0.5, size: 0.2, shape: { kind: 'disc', radius: 1 } });
    const total = v.feel.particles, many = total - before;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const drawn = [];
    for (const o of v.scene.children) if (o.isMesh && o.geometry?.isInstancedBufferGeometry && o.material.blending !== 2) drawn.push(o.geometry.instanceCount);
    return { many, total, drawn };
  });
  say('한꺼번에 많이 청해도 살아 있는 알갱이는 600개, 한 묶음은 256개까지 그린다',
    caps.total <= 600 && caps.many > 0 && caps.drawn.every((n) => n <= 256), JSON.stringify(caps));
}
