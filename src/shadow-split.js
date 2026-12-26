// 멈춘 것의 그림자와 움직이는 것의 그림자를 나눠 그린다 (2026-12-26 사용자 "끊김은 언제든 … 고치고")
// 걷는 동안 움직이는 것은 사람 몇뿐인데 나무와 집의 그림자까지 화면마다 다시 그렸다. 광장에서는 그 양이 본 화면의 두 배였다.
// 멈춘 것만 그린 그림자 지도를 하나 따로 두고, 보통은 움직이는 것이 지나간 자리만 거기서 되살린 뒤 움직이는 것만 덧그린다.
// three.js 는 그림자 지도를 늘 비우고 장면을 다 훑으므로 renderer.shadowMap.render 를 감싸고, 그동안 renderer.clear 를 멈춘다.
// (vendor 의 r170 에 맞춘 것이다. 판을 올리면 WebGLShadowMap.render 가 같은 차례인지 본다)
import * as THREE from './three.js';

const AROUND = 4; // 움직이는 것 하나가 차지하는 반지름(칸). 낚싯대를 든 사람까지 든다

// movers(): 지금 장면에 있는 움직이는 것들. 서로 품지 않는다
export function splitShadows(renderer, movers) {
  const map = renderer.shadowMap, whole = map.render.bind(map), gl = renderer.getContext(), at = new THREE.Vector3(), nowhere = { test: () => false };
  let store = null, kept = false, mode = 'plain', spots = [], tried = false, broken = false;
  const count = { all: 0, movers: 0 };
  const buffer = (target) => { if (!renderer.properties.get(target).__webglFramebuffer) renderer.initRenderTarget(target); return renderer.properties.get(target).__webglFramebuffer; };
  function copy(from, to, rects) {
    const state = renderer.state, a = buffer(from), b = buffer(to); if (!tried) for (let i = 0; i < 8 && gl.getError(); i++); // 앞서 난 것은 센 데 넣지 않는다
    state.setScissorTest(false); state.bindFramebuffer(gl.READ_FRAMEBUFFER, a); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
    for (const [x0, y0, x1, y1] of rects) gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    if (!tried) { tried = true; if (gl.getError()) broken = true; } // 처음 한 번만 묻는다(물을 때마다 기다린다)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // 그림자 지도에서 움직이는 것이 놓이는 네모. 지도 밖이면 없다
  function spot(obj, shadow) {
    const { x: w, y: h } = shadow.mapSize, cam = shadow.camera, rx = AROUND / (cam.right - cam.left) * w, ry = AROUND / (cam.top - cam.bottom) * h;
    at.setFromMatrixPosition(obj.matrixWorld); at.y += 1; at.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
    const x = (at.x + 1) / 2 * w, y = (at.y + 1) / 2 * h, r = [Math.max(0, Math.floor(x - rx)), Math.max(0, Math.floor(y - ry)), Math.min(w, Math.ceil(x + rx)), Math.min(h, Math.ceil(y + ry))];
    return r[2] > r[0] && r[3] > r[1] ? r : null;
  }
  map.render = (lights, scene, camera) => {
    if (!map.enabled || (!map.autoUpdate && !map.needsUpdate)) return;
    const shadow = lights.length === 1 ? lights[0].shadow : null;
    if (!shadow || map.autoUpdate || broken || mode === 'plain') { kept = false; whole(lights, scene, camera); return; } // 가만히 있거나, 빛이 여럿이거나, 이 기기의 그래픽이 옮겨 그리기를 받지 않으면 나누지 않는다
    const all = movers(), size = shadow.mapSize;
    if (mode === 'all' || !kept || !shadow.map || store.width !== size.x || store.height !== size.y) {
      const hidden = all.filter((o) => o.visible); for (const o of hidden) o.visible = false;
      try { whole(lights, scene, camera); } finally { for (const o of hidden) o.visible = true; }
      if (store && (store.width !== shadow.map.width || store.height !== shadow.map.height)) { store.dispose(); store = null; }
      store ||= new THREE.WebGLRenderTarget(shadow.map.width, shadow.map.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      const before = renderer.getRenderTarget(); copy(shadow.map, store, [[0, 0, store.width, store.height]]); renderer.setRenderTarget(before);
      if (broken) { map.needsUpdate = true; whole(lights, scene, camera); return; }
      kept = true; spots = []; count.all++;
    } else count.movers++;
    const before = renderer.getRenderTarget();
    if (spots.length) { copy(store, shadow.map, spots); renderer.setRenderTarget(before); }
    const draw = all.filter(seen); spots = draw.map((o) => spot(o, shadow)).filter(Boolean);
    if (draw.length) {
      const clear = renderer.clear; renderer.clear = () => {}; map.needsUpdate = true;
      try { whole(lights, { visible: true, layers: nowhere, children: draw }, camera); } finally { renderer.clear = clear; }
    }
    map.needsUpdate = false;
  };
  return {
    next(what) { mode = what; }, // plain: 한 번에 다, all: 멈춘 것까지 새로, movers: 움직이는 것만
    forget() { kept = false; spots = []; tried = broken = false; store?.dispose(); store = null; }, // 그래픽이 끊겼다 돌아왔을 때
    get counts() { return { ...count }; },
  };
}
