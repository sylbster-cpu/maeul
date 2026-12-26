// 공통 연출 계층. 게임 규칙과 상태는 건드리지 않고, 일어난 일에 맞춰 화면만 움직인다.
// 집 꾸미기, 마을, 낚시가 docs/GAME_PRINCIPLES.md 의 원리를 같은 방식으로 쓰도록 여기에 모은다
// (이슈 #4 의 GPT 제안: 규칙과 분리된 공통 연출 계층). 움직임 줄이기를 켠 기기에서는 입자를 만들지 않는다.
// 입자는 기계 하나(src/particles.js)가 설정 칸으로 만든다(2026-12-02 사용자 결정 "입자 기계 정리"). 이 파일은 그리기만 한다.
import * as THREE from './three.js';
import { spawn, step, PRESETS } from './particles.js';

// 줄어들며 흔들리는 값 (따라오기·찌그러짐의 되돌아옴).
// amount 에서 시작해 half 초마다 방향을 바꾸고, decay 초마다 e 분의 1 로 줄어든다
export const wobble = (amount, t, half = 0.1, decay = 0.12) => amount * Math.exp(-t / decay) * Math.cos(Math.PI * t / half);

// 부피를 지키는 찌그러짐. 세로를 sy 배로 하면 가로는 1/√sy 배가 된다 (바람 빠진 공처럼 보이지 않게)
export function squash(obj, sy, base = 1) {
  const side = 1 / Math.sqrt(sy);
  obj.scale.set(base * side, base * sy, base * side);
}

function roundTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  draw(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFx({ scene, calm }) {
  // 먼지: 가운데가 짙고 가장자리가 흐린 동그라미
  const dustTex = roundTexture((g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.55, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  // 반짝임: 네 갈래 빛
  const starTex = roundTexture((g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,250,220,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, d = i % 2 ? 4 : 30; g.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d); }
    g.closePath(); g.fill();
  });

  // ---- 동그란 입자(먼지·반짝임·불티)는 붙는 곳(parent)마다, 모양마다 한 번에 그린다 ----
  // 알갱이마다 그림(Sprite) 하나씩 그리던 것을, 카메라를 보는 네모 여러 장을 한 번에 그리는 것으로 바꿨다.
  // 크기는 예전 그림과 같이 장면의 칸 단위이고, 화면 속에서 돈다. 안개도 받는다
  const VERTEX = `
    attribute vec3 iPos; attribute float iSize; attribute vec4 iColor; attribute float iRot;
    varying vec2 vUv; varying vec4 vColor;
    #include <fog_pars_vertex>
    void main() {
      vUv = uv; vColor = iColor;
      vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
      float c = cos(iRot), s = sin(iRot);
      vec2 p = position.xy * iSize;
      mvPosition.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const FRAGMENT = `
    uniform sampler2D map;
    varying vec2 vUv; varying vec4 vColor;
    #include <fog_pars_fragment>
    void main() {
      vec4 t = texture2D(map, vUv);
      gl_FragColor = vec4(vColor.rgb * t.rgb, vColor.a * t.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  const quad = new THREE.PlaneGeometry(1, 1);
  const batches = new Map(); // parent → { dust, star, spark }
  // 한도: 한 묶음에 256개, 모두 합쳐 살아 있는 알갱이 600개까지. 넘치는 것은 만들지 않는다.
  // 연기·낙엽처럼 계속 뿜는 것을 더해도 휴대폰이 버거워지지 않게 한다(GPT 검토 PR #62). 묶음을 키우지 않으므로 버퍼를 갈지 않는다
  const BATCH_CAP = 256, LIVE_CAP = 600;
  // 장식(낙엽·연기·반딧불이처럼 저절로 계속 나는 것)은 300개까지만. 나머지 몫은 행동의 결과(줍기·낚시·가구의 먼지와 반짝임)에 남긴다
  // (GPT 재검토 PR #62: 장식이 몫을 다 차지해 결과 입자가 밀리지 않게)
  const DECOR_CAP = 300;
  let decorLive = 0;
  function makeBatch(parent, look) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true,
      blending: look === 'star' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    // 불티('spark')는 반짝임과 같은 네 갈래 그림을 빛깔을 입혀 덮어 칠한다. 빛 더하기는 밝은 모래 위에서 묻혀 보이지 않는다
    mat.uniforms.map.value = look === 'dust' ? dustTex : starTex;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; // 알갱이가 움직이므로 둘레를 셈하지 않는다
    mesh.renderOrder = 5;
    const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(BATCH_CAP * n), n).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', attr(3));
    geo.setAttribute('iSize', attr(1));
    geo.setAttribute('iColor', attr(4));
    geo.setAttribute('iRot', attr(1));
    geo.instanceCount = 0;
    const batch = { mesh, geo, look, list: [] };
    parent.add(mesh);
    return batch;
  }
  function batchFor(parent, look) {
    let b = batches.get(parent);
    if (!b) { b = {}; batches.set(parent, b); }
    if (!b[look]) b[look] = makeBatch(parent, look);
    return b[look];
  }
  const color = new THREE.Color();
  const eye = new THREE.Vector3();
  function draw(batch, camera) {
    // 한 묶음에 256개가 넘으면 행동의 결과(줍기·낚시·가구) 입자를 먼저 남기고 장식을 덜어 낸다(GPT 사전 검토 2026-12-04:
    // 장식이 먼저 차면 결과 입자가 그려지지 않을 수 있었다)
    if (batch.list.length > BATCH_CAP) {
      const action = batch.list.filter((p) => !p.decor), decor = batch.list.filter((p) => p.decor);
      batch.list = action.concat(decor).slice(0, BATCH_CAP);
    }
    batch.stats = { action: 0, decor: 0 };
    for (const p of batch.list) batch.stats[p.decor ? 'decor' : 'action']++;
    // 먼지와 불티(덮어 칠하기)는 먼 것부터 그린다. 예전에 알갱이마다 그림 하나일 때 three.js 가 하던 것과 같다(GPT 검토 PR #62).
    // 반짝임(빛 더하기)은 순서와 상관없이 같다
    if (batch.look !== 'star' && camera && batch.list.length > 1) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      batch.mesh.parent.worldToLocal(eye);
      for (const p of batch.list) p.depth = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
      batch.list.sort((a, b) => b.depth - a.depth);
    }
    const n = Math.min(batch.list.length, BATCH_CAP);
    const pos = batch.geo.getAttribute('iPos'), size = batch.geo.getAttribute('iSize'), col = batch.geo.getAttribute('iColor'), rot = batch.geo.getAttribute('iRot');
    for (let i = 0; i < n; i++) {
      const p = batch.list[i];
      pos.setXYZ(i, p.x, p.y, p.z);
      size.setX(i, p.size);
      color.setHex(p.color);
      col.setXYZW(i, color.r, color.g, color.b, p.alpha);
      rot.setX(i, p.rot);
    }
    batch.geo.instanceCount = n;
    batch.mesh.visible = n > 0; // 한 알도 없으면 그리는 차례에서 뺀다
    pos.needsUpdate = size.needsUpdate = col.needsUpdate = rot.needsUpdate = true;
    batch.list.length = 0;
  }

  // ---- 잎은 몇 장뿐이라 한 장씩 그린다(뒤척이며 떨어지고 옅어진다) ----
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.09, 0.05, 0, 0, 0, 0, 0.09, -0.05, 0, 0], 3));
  leafGeo.setIndex([0, 1, 2, 0, 2, 3]);
  leafGeo.computeVertexNormals();
  const leaves = [];
  const newLeaf = () => new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, transparent: true, forceSinglePass: true })); // 납작한 한 장이라 앞뒤를 나눠 두 번 그리지 않는다(나누면 화면마다 재질을 다시 확인한다)

  const live = []; // 살아 있는 알갱이 { ...particles.js 의 알갱이, parent, obj(잎) }
  // update 가 도는 동안 새로 뿜은 알갱이(사라질 때의 다음 기계). 그 화면에 바로 그리도록 모아 둔다
  let born = null;
  // 붙는 곳이 보이지 않으면(다른 장소) 뿜지 않는다
  const shown = (obj) => { for (let o = obj; o; o = o.parent) if (!o.visible) return false; return true; };
  function emit(settings, parent = scene, { decor = false } = {}) {
    if (calm || !shown(parent)) return 0;
    const room = Math.min(LIVE_CAP - live.length, decor ? DECOR_CAP - decorLive : Infinity);
    if (room <= 0) return 0;
    const made = spawn(Math.floor(settings.count ?? 1) > room ? { ...settings, count: room } : settings);
    for (const p of made) {
      p.parent = parent;
      p.decor = decor;
      if (decor) decorLive++;
      if (p.look === 'leaf') {
        let m = leaves.find((l) => !l.visible);
        if (!m) { m = newLeaf(); leaves.push(m); }
        if (m.parent !== parent) parent.add(m);
        m.visible = true;
        m.material.color.setHex(p.color);
        p.obj = m;
        place(p);
      }
      live.push(p);
      born?.push(p);
    }
    return made.length;
  }
  function place(p) {
    const m = p.obj;
    m.position.set(p.x, p.y, p.z);
    m.rotation.set(p.rx, p.ry, p.rz);
    m.scale.setScalar(p.size);
    m.material.opacity = p.alpha;
  }

  return {
    // 알갱이의 묶음과 잎 한 장을 미리 만들어 둔다(보이지 않는다). 나무 곁을 처음 지날 때 만들면 그 화면이 끊긴다(warm-up.js)
    prepare(parent) {
      if (calm) return;
      for (const look of ['dust', 'star', 'spark']) batchFor(parent, look);
      if (!leaves.length) { const m = newLeaf(); m.visible = false; leaves.push(m); parent.add(m); }
    },
    get count() { return live.length; },
    get decor() { return decorLive; }, // 장식 입자 수(자동 시험이 읽는다)
    countOf(look) { return live.reduce((n, p) => n + (p.look === look), 0); }, // 그 모양으로 살아 있는 알갱이 수(자동 시험이 읽는다)
    // 붙는 곳·모양마다 이번 화면에 그린 행동 결과 입자와 장식 입자 수(자동 시험이 읽는다)
    batchStats(parent, look) { return batches.get(parent)?.[look]?.stats || null; },
    // 설정 칸으로 뿜는다(src/particles.js). 새 입자(연기·반딧불이·불꽃)는 이것으로 만든다
    emit,
    // 먼지가 퍼진다. 가구가 내려앉을 때, 캐릭터가 멈출 때, 집이 커질 때. 클수록 많이, 넓게.
    puff(x, y, z, { parent = scene, ...o } = {}) { emit(PRESETS.puff(x, y, z, o), parent); },
    // 반짝임이 흩어진다. 집을 키우거나 겉모습을 바꿀 때처럼 드문 일에만 쓴다
    sparkle(x, y, z, { parent = scene, ...o } = {}) { emit(PRESETS.sparkle(x, y, z, o), parent); },
    // 나뭇잎이 떨어진다. 나무를 스쳐 지나갈 때
    leaf(x, y, z, c, { parent = scene, ...o } = {}) { emit(PRESETS.leaf(x, y, z, c, o), parent); },
    // 바람에 날린 잎이 땅 가까이 한쪽(dir)으로 흘러간다. 숲 쪽으로 눈길을 이끄는 단서(1-10)
    drift(x, y, z, dir, { parent = scene, ...o } = {}) { emit(PRESETS.drift(x, y, z, dir, o), parent); },
    // camera 를 주면 먼지를 먼 것부터 그린다(view.js 가 지금 그리는 카메라를 준다)
    update(dt, camera = null) {
      born = [];
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        if (!step(p, dt)) {
          if (p.obj) p.obj.visible = false;
          live.splice(i, 1);
          if (p.decor) decorLive--;
          // 사라질 때 그 자리에서 다음 기계(Sub Emitter)
          if (p.settings.onDeath) emit({ ...p.settings.onDeath, at: { x: p.x, y: p.y, z: p.z } }, p.parent, { decor: p.decor });
          continue;
        }
        if (p.obj) place(p);
        else batchFor(p.parent, p.look).list.push(p);
      }
      // 불씨가 사라진 바로 그 화면에 불티가 보이게 한다(2026-12-04 GPT 검토: 다음 화면에야 그려져 한 화면 비었다)
      for (const p of born) if (!p.obj) batchFor(p.parent, p.look).list.push(p);
      born = null;
      for (const b of batches.values()) for (const batch of Object.values(b)) draw(batch, camera);
    },
  };
}
