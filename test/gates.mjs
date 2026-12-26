// 드나드는 입구의 등불(2026-12-26, src/gates.js, src/gate-lights.js): 다섯 곳마다 한 쌍이 보이고, 다가가면 밝아지고, 멀면 그리지 않는다
//   TOUCH=1 node tools/shot.mjs / shots/gates 390 844 test/gates.mjs
export default async function gatesTour(page, { logs }) {
  let failed = 0; const say = (name, ok, more = '') => { if (!ok) failed++; logs.push(`${ok ? '통과' : '실패'}  ${name} ${more && typeof more === 'object' ? JSON.stringify(more) : more}`); };
  const g = (fn, arg) => page.evaluate(fn, arg);
  const stand = async (x, z) => { await g(([x, z]) => { const c = window.__game.character; c.stop(); c.setPlace('yard', x, z, Math.PI); window.__game.view.snapFocus?.(x, z); }, [x, z]); await g(() => new Promise((done) => { let n = 0; const step = () => (++n > 45 ? done() : requestAnimationFrame(step)); step(); })); };
  const look = () => g(() => window.__game.gateLights.gates.map((q) => ({ id: q.gate.id, on: q.root.visible, k: +q.k.toFixed(2), 열기: +q.pool.material.opacity.toFixed(2), 빛: !!q.motes?.visible })));
  const calm = await g(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  await stand(12, 8); const far = await look(); say('집 앞에서는 먼 입구의 등불을 그리지 않는다', far.filter((q) => q.on).length <= 1, far);
  for (const [id, x, z] of [['thicket', -7, -14], ['deepwood', 60.5, -39.4], ['dock', 22.5, 29.5], ['trail', -13.4, -2], ['shelter', -51, -6.4]]) {
    await stand(x, z); const q = (await look()).find((v) => v.id === id);
    say(`${id}: 앞에 서면 등불이 밝다`, q.on && q.k > 0.9 && q.열기 > 0.75 && q.빛 === !calm, q);
    const seen = await g((id) => { const q = window.__game.gateLights.gates.find((v) => v.gate.id === id), w = innerWidth, h = innerHeight; return q.gate.lamps.map(([x, z]) => { const p = window.__game.view.screenPoint(x, z, 1.6); return p ? p.x > 0 && p.x < w && p.y > 0 && p.y < h : null; }); }, id);
    say(`${id}: 두 등불이 함께 화면에 들어온다`, seen.every((v) => v !== false), seen);
  }
  await stand(60.5, -34); const mid = (await look()).find((v) => v.id === 'deepwood'); say('조금 떨어지면 덜 밝다', mid.on && mid.k > 0.05 && mid.k < 0.9, mid);
  if (failed) throw new Error(`${failed} 실패`);
}
