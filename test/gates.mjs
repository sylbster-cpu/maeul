// 드나드는 입구의 등불(2026-12-26, src/gates.js, src/gate-lights.js): 다섯 곳마다 한 쌍이 보이고, 다가가면 밝아지고, 멀면 그리지 않는다
//   TOUCH=1 node tools/shot.mjs / shots/gates 390 844 test/gates.mjs
export default async function gatesTour(page, { logs }) {
  let failed = 0; const say = (name, ok, more = '') => { if (!ok) failed++; logs.push(`${ok ? '통과' : '실패'}  ${name} ${more && typeof more === 'object' ? JSON.stringify(more) : more}`); };
  const g = (fn, arg) => page.evaluate(fn, arg);
  const stand = async (x, z) => { await g(([x, z]) => { const c = window.__game.character; c.stop(); c.setPlace('yard', x, z, Math.PI); window.__game.view.snapFocus?.(x, z); }, [x, z]); await g(() => new Promise((done) => { let n = 0; const step = () => (++n > 45 ? done() : requestAnimationFrame(step)); step(); })); };
  const look = () => g(() => window.__game.gateLights.gates.map((q) => ({ id: q.gate.id, on: q.root.visible, k: +q.k.toFixed(2), 열기: +q.pool.material.opacity.toFixed(2), 빛: !!q.motes?.visible })));
  const calm = await g(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  await stand(12, 8); const far = await look(); say('집 앞에서는 먼 입구의 등불을 그리지 않는다', far.every((q) => !['deepwood', 'shelter'].includes(q.id) || !q.on), far);
  for (const [id, x, z] of [['thicket', -7, -14], ['deepwood', 60.5, -39.4], ['dock', 22.5, 29.5], ['trail', -13.4, -2], ['shelter', -51, -6.4]]) {
    await stand(x, z); const q = (await look()).find((v) => v.id === id);
    say(`${id}: 앞에 서면 등불이 밝다`, q.on && q.k > 0.9 && q.열기 > 0.75 && q.빛 === !calm, q);
    if (id === 'shelter') await stand(-43, -6.4); // 뒤따르는 카메라는 좁아, 문 바로 앞에서는 두 등불이 화면 밖이다. 걸어오는 길에서 본다
    const seen = await g((id) => { const q = window.__game.gateLights.gates.find((v) => v.gate.id === id), w = innerWidth, h = innerHeight; return q.gate.lamps.map(([x, z]) => { const p = window.__game.view.screenPoint(x, z, 1.6); return p ? p.x > 0 && p.x < w && p.y > 0 && p.y < h : null; }); }, id);
    say(`${id}: 두 등불이 함께 화면에 들어온다`, seen.every((v) => v !== false), seen);
  }
  // 눈앞에서 갑자기 나타나지 않는다: 어디에 서든 화면에 들어온 등불은 그려져 있고, 숲의 문도 함께 보인다
  const popped = []; let framed = 0;
  for (const [x, z] of [[60.5, -19.5], [60.5, -24], [45, -30], [-6.5, 4.5], [-7, 0], [3, -3], [22.5, 12], [14, 20], [-22, -3], [-28, -5], [-32, -6], [-36, -6], [-42, -6]]) {
    await stand(x, z); const bad = await g(() => { const { gateLights, view } = window.__game, c = document.querySelector('canvas'), w = c.clientWidth, h = c.clientHeight, out = []; let seen = 0;
      for (const q of gateLights.gates) { const inside = q.gate.lamps.some(([x, z]) => { const p = view.screenPoint(x, z, 1.8), v = new q.root.position.constructor(x, 1.8, z).project(view.activeCamera); return v.z < 1 && p && p.x > 0 && p.x < w && p.y > 0 && p.y < h; }); if (inside) seen++; if (inside && !q.root.visible && !(view.chasing && Math.hypot(window.__game.character.pos.x - q.gate.at[0], window.__game.character.pos.z - q.gate.at[1]) > 38)) out.push(q.gate.id);
        const door = { thicket: 'Thicket', deepwood: 'Deepwood' }[q.gate.id]; if (door && view.scene.getObjectByName(door).visible !== q.root.visible) out.push(`${q.gate.id} 문`); } return { out, seen }; });
    framed += bad.seen; if (bad.out.length) popped.push({ x, z, bad: bad.out });
  }
  say('화면에 들어온 등불은 언제나 그려져 있다', !popped.length && framed >= 7, { framed, popped });
  await stand(60.5, -34); const mid = (await look()).find((v) => v.id === 'deepwood'); say('조금 떨어지면 덜 밝다', mid.on && mid.k > 0.05 && mid.k < 0.9, mid);
  if (failed) throw new Error(`${failed} 실패`);
}
