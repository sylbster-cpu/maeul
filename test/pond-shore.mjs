// 연못가의 풀과 들꽃(2026-12-23)을 실제 화면에서 본다.
//   TOUCH=1 node tools/shot.mjs / shots/pond-shore 390 844 test/pond-shore.mjs
// 풀과 꽃이 장면에 있고 실제로 그려지는지(숨겼을 때와 화면이 다른지), 풀이 걷기를 막지 않는지를 본다.
// 실제 휴대폰에서 어떻게 보이는지는 이 시험으로 알 수 없다
import { POND } from '../src/parts.js';
import { pondShorePlants } from '../src/pond-shore.js';

export default async function pondShore(page, { out, logs, cdp }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const tap = async (x, y) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
  };
  const stand = async (x, z, fx = x, fz = z) => { await g(([a, b, c, d]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(c, d); }, [x, z, fx, fz]); await frames(40); };
  const want = pondShorePlants(POND);

  // 1. 장면에 있다: 게임이 내보이는 자리가 규칙과 같고, 묶음의 개체 수가 맞다
  const shown = await g(() => window.__game.pondShore());
  // 브라우저와 시험의 삼각함수가 끝자리에서 다를 수 있어 아주 작은 차이는 같은 것으로 본다
  const near = (a, b) => a.length === b.length && a.every((p, i) => ['x', 'z', 's', 'a', 'y'].every((k) => Math.abs(p[k] - b[i][k]) < 1e-9) && p.color === b[i].color);
  say('게임의 풀과 꽃 자리가 규칙과 같다', !!shown && near(shown.tufts, want.tufts) && near(shown.flowers, want.flowers), { 풀: shown?.tufts?.length, 꽃: shown?.flowers?.length });
  const meshes = await g(() => {
    const found = { tufts: 0, flowers: 0, tuftCalls: 0, flowerCalls: 0, cast: 0, hidden: 0, tris: {} };
    window.__game.view.outside.traverse((o) => {
      const kind = o.isInstancedMesh ? { tuft: 'tufts', flower: 'flowers' }[o.userData.shore] : null; // fishing-view.js 가 붙인 표시로 고른다
      if (!kind) return;
      found.tris[kind] = o.geometry.index.count / 3;
      found[kind] += o.count; found[kind === 'tufts' ? 'tuftCalls' : 'flowerCalls']++; if (o.castShadow) found.cast++; if (!o.visible) found.hidden++;
    });
    return found;
  });
  say('풀과 꽃이 묶음 하나씩으로 그려진다(그림자는 드리우지 않는다)', meshes.tufts === want.tufts.length && meshes.flowers === want.flowers.length && meshes.tuftCalls === 1 && meshes.flowerCalls === 1 && meshes.cast === 0 && meshes.hidden === 0 && meshes.tris.tufts === 24 && meshes.tris.flowers === 12, meshes);

  // 2. 실제로 그려진다: 동쪽 물가에 서서, 풀을 숨긴 화면과 보인 화면이 다르다(같은 자리의 작은 조각을 찍어 견준다)
  const east = want.tufts.filter((p) => p.x > POND.x + POND.rx).sort((a, b) => a.z - b.z)[0];
  // 주민은 화면에서 풀의 옆에 세운다(기본 카메라는 남동쪽에서 본다. 풀과 카메라 사이에 서면 머리가 풀을 가린다)
  await stand(east.x + 1.6, east.z - 1.2, east.x, east.z);
  const spot = await g(([x, z]) => window.__game.view.screenPoint(x, z), [east.x, east.z]);
  const size = page.viewportSize();
  const onScreen = spot.x > 30 && spot.x < size.width - 30 && spot.y > 90 && spot.y < size.height - 170;
  // 같은 순간의 장면을 세 번 그려 화소를 읽는다(숨김, 숨김, 보임). 그사이 시간이 흐르지 않으므로 숨긴 두 장은 같아야 하고, 다른 것은 풀뿐이다
  const pixels = await g(([cx, cy]) => {
    const v = window.__game.view, r = v.renderer, gl = r.getContext(), dpr = r.getPixelRatio(), W = Math.round(56 * dpr), H = Math.round(48 * dpr);
    const box = r.domElement.getBoundingClientRect(); // 화면 좌표(screenPoint)는 캔버스의 자리를 더한 값이다
    const px = Math.round((cx - box.left) * dpr - W / 2), py = Math.round(r.domElement.height - (cy - box.top - 8) * dpr - H / 2);
    const set = (on) => v.outside.traverse((o) => { if (o.isInstancedMesh && o.userData.shore) o.visible = on; });
    const read = () => { r.render(v.scene, v.camera); const b = new Uint8Array(W * H * 4); gl.readPixels(px, py, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
    set(false); const off1 = read(), off2 = read(); set(true); const on = read();
    return { still: differ(off1, off2), changed: differ(off1, on), total: W * H, drawn: off1.some((x) => x > 0) };
  }, [spot.x, spot.y]);
  say('풀포기가 화면 안에 있다', onScreen, { spot, size });
  say('풀을 숨긴 화면과 보인 화면이 다르다(풀이 실제로 그려진다)', pixels.drawn && pixels.still === 0 && pixels.changed >= 20, pixels);
  await page.screenshot({ path: `${out}-1-east.png` });

  // 3. 풀이 걷기를 막지 않는다: 풀포기 자리를 눌러 그 자리까지 걸어간다
  const before = await g(() => { const p = window.__game.character.figure.position; return { x: p.x, z: p.z }; });
  await tap(spot.x, spot.y);
  await page.waitForFunction(([x, z]) => { const c = window.__game.character, p = c.figure.position; return !c.walking && Math.hypot(p.x - x, p.z - z) < 0.7; }, [east.x, east.z], { timeout: 30000 }).catch(() => {});
  const after = await g(() => { const c = window.__game.character, p = c.figure.position; return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), walking: c.walking }; });
  say('풀포기 자리를 누르면 그 자리까지 걸어간다', Math.hypot(after.x - east.x, after.z - east.z) < 0.7 && Math.hypot(after.x - before.x, after.z - before.z) > 0.5, { 풀: east, 전: before, 뒤: after });

  // 4. 서쪽 낚시 자리의 화면을 남긴다(풀을 두지 않는 것과 찌 자리를 가리지 않는 것은 단위 시험이 본다)
  await stand(POND.x - POND.rx - 0.9, POND.z);
  await page.screenshot({ path: `${out}-2-west.png` });
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
