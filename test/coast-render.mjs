// 같은 순간을 두 번 그려, 화면에 걸친 열만 그린 해변과 420칸을 모두 그린 해변의 색을 견준다.
// 실행: node tools/serve.mjs 를 띄워 두고
//   TOUCH=1 node tools/shot.mjs / shots/coast 390 844 test/coast-render.mjs
// 2026-12-20 GPT 초안(#115)의 대조(네 화면 크기, 회전·확대·품질)를 옮기고,
// 2026-12-23 낚시할 때의 낮은 카메라와 숲길의 뒤따르는 카메라를 더했다.

// 쪽 안에서 돈다. mode: 'plain'(네 자리), 'turn'(돌리고 당기고 품질을 바꿈), 'close'(낚시 카메라), 'chase'(뒤따르는 카메라)
async function compare(mode) {
  const { view: v, character: c } = window.__game;
  const r = v.renderer, gl = r.getContext(), strips = [];
  v.scene.traverse((o) => { if (o.geometry?.userData.coastStrip) strips.push(o); });
  if (strips.length !== 6) throw Error('해변 여섯 띠를 찾지 못했습니다.');
  const read = () => {
    r.render(v.scene, v.activeCamera);
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return { pixels, triangles: r.info.render.triangles, calls: r.info.render.calls };
  };
  const result = [];
  const measure = (label) => {
    const shown = read();
    const drawn = strips.filter((o) => o.visible && o.geometry.drawRange.count > 0).length;
    // 고치기 전처럼 420칸을 행 순서로 모두 그려 같은 순간의 색을 견준다
    const saved = strips.map((o) => [o.visible, o.geometry]);
    for (const o of strips) {
      o.visible = true;
      o.geometry = o.geometry.clone();
      const indices = [], cols = 421, rows = o.geometry.attributes.position.count / cols;
      for (let row = 0; row < rows - 1; row++) for (let col = 0; col < cols - 1; col++) {
        const a = row * cols + col, b = a + 1, d = a + cols, e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
      o.geometry.setIndex(indices); o.geometry.setDrawRange(0, Infinity);
    }
    const full = read();
    // 띠를 모두 숨긴 화면. 띠가 화면에 보이는 장면인지 가린다(안 보이는 장면은 색이 같은 것이 당연하다)
    for (const o of strips) o.visible = false;
    const none = read();
    strips.forEach((o, i) => { o.geometry.dispose(); o.visible = saved[i][0]; o.geometry = saved[i][1]; });
    let changed = 0, onScreen = 0;
    for (let i = 0; i < shown.pixels.length; i += 4) {
      if (shown.pixels[i] !== full.pixels[i] || shown.pixels[i + 1] !== full.pixels[i + 1] || shown.pixels[i + 2] !== full.pixels[i + 2]) changed++;
      if (none.pixels[i] !== full.pixels[i] || none.pixels[i + 1] !== full.pixels[i + 1] || none.pixels[i + 2] !== full.pixels[i + 2]) onScreen++;
    }
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL 읽기 오류');
    result.push({ label, changed, onScreen, drawn, full: full.triangles, shown: shown.triangles, calls: [full.calls, shown.calls] });
  };
  const stand = (x, z) => { c.setPlace('yard', x, z, 0); v.snapFocus(x, z); };
  if (mode === 'plain' || mode === 'turn') {
    const spots = mode === 'turn' ? Array.from({ length: 8 }, (_, i) => [i % 2 ? 12.5 : 35, 29]) : [[12, 12.6], [46, -33.2], [12.5, 28.5], [37, 29]];
    for (const [i, [x, z]] of spots.entries()) {
      if (mode === 'turn') { v.setQuality(i < 4 ? 'standard' : 'light'); v.rotateCamera(1); v.zoomBy(i % 2 ? 1.5 : 1 / 1.5); }
      stand(x, z);
      await new Promise(requestAnimationFrame);
      v.update(0.15, c.pos);
      measure(`${mode} ${i} (${x}, ${z})`);
    }
    if (mode === 'turn') v.setQuality('standard');
  } else if (mode === 'close') {
    // 낚시할 때처럼 가까이 당기면 카메라가 24도까지 내려가 더 멀리 본다. 내려가는 중간과 다 내려간 뒤를 모두 본다
    for (const [x, z, at] of [[12.5, 28.5, { x: 12.5, z: 31 }], [37, 29, { x: 38, z: 31.5 }], [24.6, 21.2, { x: 24.6, z: 18.6 }]]) {
      stand(x, z); v.setCloseUp(at);
      // 게임에서는 main.js 가 화면마다 setFocus 를 불러 초점을 찌 쪽으로 옮긴다. 한 걸음에 0.13씩 내려가므로 넷째 걸음이 중간(0.52)이다
      for (let i = 0; i < 40; i++) { v.setFocus(x, z); v.update(0.05, c.pos); if (i === 3) measure(`close 중간 (${x}, ${z})`); }
      measure(`close (${x}, ${z})`);
      v.setCloseUp(null);
      for (let i = 0; i < 40; i++) { v.setFocus(x, z); v.update(0.1, c.pos); }
    }
  } else {
    // 숲길의 뒤따르는 카메라(원근). 바다를 보고, 물가를 따라 보고, 등지고 본다
    stand(12, 24);
    v.setChase(true);
    for (const [name, pos, look] of [
      ['바다를 봄', { x: 12, y: 3.2, z: 21 }, { x: 12, y: 1.1, z: 30 }],
      ['물가를 따라 봄', { x: 0, y: 2.6, z: 27.5 }, { x: 14, y: 1.1, z: 29 }],
      ['비스듬히 봄', { x: 30, y: 3.2, z: 22 }, { x: 20, y: 1.1, z: 30 }],
      ['바다를 등짐', { x: 12, y: 3.2, z: 24 }, { x: 12, y: 1.1, z: 12 }],
    ]) {
      v.chaseTo(pos, look, true);
      v.update(0.1, c.pos);
      measure(`chase ${name}`);
    }
    v.setChase(false);
    v.update(0.1, c.pos);
  }
  return result;
}

export default async function coastRender(page, { logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  let scenes = 0, least = Infinity;
  for (const [width, height, modes] of [[390, 844, ['plain', 'close', 'chase']], [844, 390, ['plain', 'close', 'chase']], [360, 800, ['turn']], [800, 360, ['turn']]]) {
    await page.setViewportSize({ width, height });
    for (const mode of modes) {
      const samples = await page.evaluate(compare, mode);
      scenes += samples.length;
      for (const s of samples) least = Math.min(least, s.full - s.shown);
      const same = samples.filter((s) => s.changed !== 0);
      say(`${width}×${height} ${mode}: 장면 ${samples.length}개에서 모두 그린 해변과 색이 같다`, same.length === 0, same.length ? same : samples.map((s) => s.onScreen).join(' '));
      const fewer = samples.filter((s) => !(s.shown < s.full && s.calls[1] <= s.calls[0]));
      say(`${width}×${height} ${mode}: 삼각형이 줄고 그리기 명령은 늘지 않는다`, fewer.length === 0, fewer.length ? fewer : samples.map((s) => s.full - s.shown).join(' '));
      // 색이 같은 것이 "아무것도 안 그려서"가 아니어야 한다. 해변이 화면에 보이는 장면에서는 띠를 그리고 있다
      const seen = samples.filter((s) => s.onScreen > 500);
      const blank = seen.filter((s) => s.drawn === 0);
      say(`${width}×${height} ${mode}: 해변이 보이는 장면(${seen.length}개)에서는 띠를 그린다`, blank.length === 0 && (mode === 'chase' ? seen.length >= 2 : seen.length >= 1), blank);
    }
  }
  logs.push(`측정  장면 ${scenes}개. 가장 적게 줄어든 장면에서 삼각형 ${least}개가 줄었다`);
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
