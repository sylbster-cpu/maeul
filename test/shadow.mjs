// 바탕 정리(2026-12-02 사용자 결정 "그림자 비용 줄이기", "입자 기계 정리")의 확인.
//   TOUCH=1 node tools/shot.mjs / <출력> 390 844 test/shadow.mjs
// 1. 마당에 가만히 서 있으면 그림자 지도를 가끔만(0.25초마다) 다시 그리고, 걸으면 매 화면 다시 그린다
// 2. 집에 들어가면(장면이 바뀌면) 곧 다시 그린다
// 3. 동그란 입자(반짝임)는 붙는 곳마다 한 번에 그린다. 사라질 때 다음 기계가 그 자리에서 뿜는다
// 화면 수는 실제 시간이 아니라 그린 화면 수로 센다(느린 CI 에서도 같은 뜻이 되게)
export default async function shadowTour(page, { out, logs }) {
  const say = (label, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${label} ${extra}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const sh = () => g(() => { const f = window.__game.view.feel; return { r: f.shadowRenders, f: f.shadowFrames }; });
  if (await g(() => window.__game.character.place !== 'yard')) { await g(() => window.__game.travel.toggle()); await page.waitForFunction(() => window.__game.view.place === 'yard'); }
  await frames(30);

  // 1. 가만히 / 걷기
  const a = await sh();
  await frames(40);
  const b = await sh();
  const idle = (b.r - a.r) / (b.f - a.f);
  say('마당에 가만히 서 있으면 그림자를 가끔만 다시 그린다', b.f - a.f >= 40 && idle < 0.5, JSON.stringify({ renders: b.r - a.r, frames: b.f - a.f }));
  await g(() => { const c = window.__game.character; c.goTo(c.pos.x + 6, c.pos.z); });
  await page.waitForFunction(() => window.__game.character.walking, null, { timeout: 10000 }).catch(() => {});
  const c = await sh();
  await frames(20);
  const walking = await g(() => window.__game.character.walking);
  const d = await sh();
  const walk = (d.r - c.r) / (d.f - c.f);
  say('걷는 동안에는 매 화면 그림자를 다시 그린다', walking && walk > 0.85, JSON.stringify({ renders: d.r - c.r, frames: d.f - c.f, walking }));
  await page.waitForFunction(() => !window.__game.character.walking, null, { timeout: 60000 }).catch(() => {});
  await page.screenshot({ path: `${out}-yard.png` });

  // 2. 장면이 바뀌면 곧 다시 그린다
  await frames(20);
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'main', null, { timeout: 10000 });
  const e = await sh();
  await frames(2);
  const f = await sh();
  say('집에 들어가면 곧 그림자를 다시 그린다', f.r > e.r, JSON.stringify({ before: e.r, after: f.r }));
  await g(() => window.__game.travel.toggle());
  await page.waitForFunction(() => window.__game.view.place === 'yard', null, { timeout: 10000 });
  await frames(10);

  // 3. 입자: 한 번에 그리기, 사라질 때 다음 기계
  const batch = await g(async () => {
    const v = window.__game.view, p = window.__game.character.pos;
    v.fx.sparkle(p.x, 1.2, p.z, { count: 12, radius: 1 });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const meshes = [];
    v.scene.traverse((o) => { if (o.isMesh && o.geometry?.isInstancedBufferGeometry && o.geometry.instanceCount > 0) meshes.push(o.geometry.instanceCount); });
    return { meshes, count: v.feel.particles };
  });
  say('반짝임 열두 개를 그림 하나로 한 번에 그린다', batch.meshes.length === 1 && batch.meshes[0] === 12, JSON.stringify(batch));
  await page.screenshot({ path: `${out}-sparkle.png` });
  await frames(40);
  const burst = await g(async () => {
    const v = window.__game.view, p = window.__game.character.pos;
    const before = v.feel.particles;
    v.fx.emit({ look: 'star', count: 1, at: { x: p.x, y: 2, z: p.z }, life: 0.15, size: 0.4, onDeath: { look: 'star', count: 6, life: 0.6, size: 0.4, shape: { kind: 'disc', radius: 0.5 } } });
    let most = 0;
    for (let i = 0; i < 40; i++) { await new Promise((r) => requestAnimationFrame(r)); most = Math.max(most, v.feel.particles - before); }
    return { most };
  });
  say('사라질 때 그 자리에서 다음 기계가 뿜는다(폭죽의 펑)', burst.most >= 6, JSON.stringify(burst));
}
