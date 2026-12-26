// 조개섬과 동굴의 장면(2026-12-24, 17단계). 한 번에 한 곳만 그린다: 섬의 바닷가('shore'), 동굴 입구('gate'), 동굴의 방.
// 길과 캐는 규칙은 isle.js 에 있고, 여기서는 건네받은 모습(setRoom)을 그리고 누른 것을 알려 주기만 한다.
// 카메라는 남동쪽에서 본다. 그래서 서쪽 벽의 길이 화면 왼쪽, 북쪽 벽의 길이 오른쪽이다
import * as THREE from './three.js';
import { createCharacter } from './character.js';
import { pixelRatio, browserQuality, guardSharp } from './village-life-rules.js';
import { surfaceMap } from './art-style.js';
import { seeded } from './nature-art.js';
import { daylight, kstHours, hourOverride, mixHex } from './daylight.js';
import { bake, solid, at, cyl, ball, box } from './market-model.js';
import { TONES, rock, crystals, spiral, mossClump, openShell, starStone, conch, pine, buildBoat } from './isle-model.js';
import { createShadowPace } from './shadow-pace.js';

const CAVE = 8, SHORE = [12, 9];
const PLACES = Object.freeze({
  left: { stand: [0.95, 4.9], hit: [0, 4.9] }, right: { stand: [4.9, 0.95], hit: [4.9, 0] }, back: { stand: [6.9, 6.9], hit: [7.3, 7.3] }, vein: { stand: [2.25, 2.25], hit: [0.95, 0.95] },
  mouth: { stand: [6.5, 1.2], hit: [6.5, 0] }, boat: { stand: [2.5, 7.3], hit: [2.3, 9.7] },
  shell0: { stand: [2.4, 3.1], hit: [1.7, 2.5] }, shell1: { stand: [10, 4], hit: [10.7, 3.4] }, shell2: { stand: [8.6, 7.3], hit: [9.3, 7.9] },
});
const stubStore = (listeners) => ({ state: { house: { level: 0 }, spaces: { main: { objects: {} }, yard: { objects: {} } } }, derived: { occ: { main: { furniture: new Map() }, yard: { furniture: new Map() } } }, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } });

export function createIsleView({ canvas, assets, calm = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  guardSharp(canvas);
  renderer.setPixelRatio(pixelRatio(window.devicePixelRatio, browserQuality())); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), shadow = createShadowPace(renderer, scene); // 누가 움직이거나 방이 바뀔 때만 그림자를 매 화면 다시 그린다. 물에 떠 까딱이는 배는 가끔만 따라간다
  scene.background = new THREE.Color(0x14100d);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90), focus = new THREE.Vector3(4, 0.8, 4), aim = focus.clone();
  const sky = new THREE.HemisphereLight(0xffffff, 0x888888, 1), sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
  const lamp = new THREE.PointLight(0xffc27a, 0, 9.5, 1.5), shine = new THREE.PointLight(0xffffff, 0, 5.5, 1.6); scene.add(sky, sun, sun.target, lamp, shine);
  const dims = [CAVE, CAVE]; let walls = [];
  const listeners = new Set(), character = createCharacter({ view: { scene, trackShadow: shadow.track }, store: stubStore(listeners), assets, start: { x: 6, z: 6 }, place: 'main', roomDimensions: dims, solids: () => walls, rodHands: false });

  let place = new THREE.Group(), desc = null, movers = [], targets = [], loot = null, boat = null, foam = null; const old = []; scene.add(place);
  const clear = (g) => { g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); if (o.material) o.material.dispose(); }); g.removeFromParent(); };
  const hitBox = (key, w, h, d, x = PLACES[key].hit[0], z = PLACES[key].hit[1], y = h / 2) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.visible = false; m.position.set(x, y, z); m.userData.key = key; targets.push(m); place.add(m); };

  // ---- 동굴의 방 ----
  // 울퉁불퉁한 벽 한 장. 너비 w, 높이 h, 앞면이 +Z. holes 는 길이 난 자리(가운데 x). 그 둘레는 평평하게 둔다
  function wall(w, h, holes, random, tone) {
    const nx = Math.round(w / 0.42), ny = Math.round(h / 0.42), g = new THREE.PlaneGeometry(w, h, nx, ny), P = g.attributes.position, color = [], a = random() * 9, b = random() * 9, c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) + w / 2, y = P.getY(i) + h / 2, near = Math.min(9, ...holes.map((q) => Math.hypot(x - q, Math.max(0, y - 1.1)) - 1.05)), k = Math.max(0, Math.min(1, near / 0.7));
      const bump = Math.sin(x * 1.7 + a) * Math.cos(y * 1.9 + b) * 0.3 + Math.sin(x * 4.1 + y * 3.3 + b) * 0.13 + (random() - 0.5) * 0.16;
      P.setXYZ(i, x - w / 2 + (random() - 0.5) * 0.14 * k, y + (y >= h - 0.01 ? Math.sin(x * 2.3 + a) * 0.3 + (random() - 0.3) * 0.35 : 0), bump * k + 0.1 + (1 - y / h) * 0.18);
      c.setHex(tone).multiplyScalar(0.72 + 0.3 * (y / h) + bump * 0.5); color.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); const flat = g.toNonIndexed(); g.dispose(); flat.computeVertexNormals();
    const m = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); m.receiveShadow = true; return m;
  }
  // 길의 어귀: 어두운 굴과 그 둘레의 돌. 앞면이 +Z
  function arch(tone, stones, random) {
    const s = new THREE.Shape(); s.moveTo(-0.78, 0); s.lineTo(-0.78, 1.2); s.absarc(0, 1.2, 0.78, Math.PI, 0, true); s.lineTo(0.78, 0); s.closePath();
    const g = new THREE.ShapeGeometry(s, 10), P = g.attributes.position, color = [], c = new THREE.Color(), dark = new THREE.Color(0x0b0806), t = new THREE.Color(tone); for (let i = 0; i < P.count; i++) { c.copy(dark).lerp(t, 0.42 * Math.max(0, 1 - P.getY(i) / 1.6)); color.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); const hole = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); hole.position.z = 0.34; const out = new THREE.Group(), rim = new THREE.Group(); out.add(hole);
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; rim.add(at(rock(0.24 + random() * 0.09, stones, 1, 0.9, 0.9, random() * 6), Math.cos(a) * 0.98, 1.2 + Math.sin(a) * 0.98, 0.36)); }
    for (const x of [-1, 1]) for (const y of [0.18, 0.68]) rim.add(at(rock(0.3 + random() * 0.06, stones, 1, 0.95, 0.9, random() * 6), x * 1.02, y, 0.36)); out.add(bake(rim)); return out;
  }
  // 갈림길의 기척: 그 너머에 있는 것이 작은 빛으로 새어 나온다. 바람이 부는 길은 흰 결이 흘러나온다. out: 나오는 쪽(벽의 앞)
  function sign(kind, windy, x, z, turn, random) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn; place.add(g); const n = 9, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), size = new THREE.Vector3();
    const geo = kind === 'fossil' ? new THREE.TorusGeometry(0.075, 0.03, 5, 9) : kind === 'pearl' ? new THREE.SphereGeometry(0.05, 7, 5) : kind === 'moss' ? new THREE.SphereGeometry(0.06, 7, 5) : new THREE.OctahedronGeometry(kind === 'star' ? 0.085 : 0.07);
    const dots = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: TONES[kind], transparent: true, opacity: 0.95 }), n), seeds = Array.from({ length: n }, () => [random(), random(), random()]); dots.frustumCulled = false; g.add(dots);
    const air = windy ? new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.02, 0.62), new THREE.MeshBasicMaterial({ color: 0xf3f7ff, transparent: true, opacity: 0.55, depthWrite: false }), 7) : null; if (air) { air.frustumCulled = false; g.add(air); }
    const draw = (t) => {
      seeds.forEach(([a, b, c], i) => {
        const x0 = (a - 0.5) * 1.2; let k = 1, y = 0.2 + b * 1.4, zz = 0.42 + c * 0.35; e.set(0, 0, 0);
        if (kind === 'pearl') { const f = (t * 0.55 + a) % 1; y = 1.75 * (1 - f * f); k = 0.8 + 0.4 * (1 - f); } else if (kind === 'moss') { y += Math.sin(t * 0.9 + a * 9) * 0.12; k = 0.8 + 0.4 * Math.sin(t * 1.3 + b * 9); } else if (kind === 'fossil') { y = 0.05; zz = 0.5 + c * 0.75; e.set(Math.PI / 2, 0, a * 6); k = 1.2; }
        else { k = Math.max(0.12, Math.sin(t * (1.6 + c) + a * 20)); e.set(0, t * 0.8 + a * 6, 0); }
        dots.setMatrixAt(i, m4.compose(pos.set(x0, y, zz), q.setFromEuler(e), size.setScalar(k)));
      }); dots.instanceMatrix.needsUpdate = true;
      if (air) { for (let i = 0; i < 7; i++) { const f = (t * 0.42 + i / 7) % 1, w = Math.sin(f * Math.PI); air.setMatrixAt(i, m4.compose(pos.set(((i * 37) % 11 - 5) * 0.12 + Math.sin(f * 5 + i) * 0.06, 0.45 + ((i * 53) % 9) * 0.14, 0.4 + f * 2.3), q.identity(), size.set(1, 1, Math.max(0.01, w)))); } air.instanceMatrix.needsUpdate = true; }
    };
    draw(1.3 + random()); if (!calm) movers.push(draw);
  }
  // 캐는 자리(안쪽 모서리). taken 이면 캔 자국만 남는다
  function vein(kind, taken, random) {
    const g = new THREE.Group(), dark = 0x6f675e; for (const [x, z, r, s] of [[0.55, 0.6, 0.75, 1.1], [1.25, 0.5, 0.5, 0.9], [0.5, 1.3, 0.52, 0.85]]) g.add(at(rock(r, dark, 1, s, 1, random() * 6), x, 0.2, z));
    const put = (m, x, y, z, k = 1) => { m.position.set(x, y, z); m.scale.multiplyScalar(k); g.add(m); };
    if (kind === 'crystal') { put(crystals(1.5, !taken), 0.75, 0.62, 0.75, taken ? 0.35 : 1); put(crystals(0.9, !taken), 1.45, 0.2, 0.7, taken ? 0.5 : 1); put(crystals(0.8, true), 0.6, 0.25, 1.65); }
    else if (kind === 'fossil') { for (const [x, y, z, r] of [[0.95, 0.85, 0.95, 0.46], [1.45, 0.42, 0.75, 0.24], [0.68, 0.4, 1.5, 0.27]]) { if (taken && r > 0.4) continue; const s = spiral(r); s.rotation.y = Math.PI / 4; put(s, x, y, z); } }
    else if (kind === 'moss') { for (const [x, y, z, r, s] of [[0.8, 0.72, 0.8, 0.55, 1], [1.5, 0.35, 0.75, 0.4, 2], [0.75, 0.4, 1.55, 0.42, 3], [1.6, 0.02, 1.5, 0.45, 4]]) if (!taken || s > 2) put(mossClump(r, true, s), x, y, z, taken ? 0.6 : 1); }
    else if (kind === 'pearl') { const pool = cyl(1.05, 1.05, 0.05, 22, 0x4f9fd8, { roughness: 0.2, emissive: 0x2a6fb0, emissiveIntensity: 0.55 }); put(pool, 1.45, 0.05, 1.45); for (let i = 0; i < 11; i++) { const a = i * 0.571; g.add(at(rock(0.2 + random() * 0.1, 0x7d766b), 1.45 + Math.cos(a) * 1.12, 0.06, 1.45 + Math.sin(a) * 1.12)); } const s = openShell(0.42, !taken); s.rotation.y = Math.PI / 4; put(s, 1.4, 0.12, 1.4); }
    else if (kind === 'star') { put(starStone(taken ? 0.24 : 0.62), 0.95, 1.25, 0.95); for (let i = 0; i < 16; i++) put(starStone(0.05 + random() * 0.05), i % 2 ? 0.35 + random() * 0.1 : 0.8 + random() * 6.6, 0.6 + random() * 2.6, i % 2 ? 0.8 + random() * 6.6 : 0.35 + random() * 0.1); }
    else { // 입구: 등불을 켜는 돌기둥
      put(cyl(0.26, 0.36, 0.7, 8, 0x8d857a), 1.5, 0.35, 1.5); put(box(0.4, 0.06, 0.4, 0x5a3820), 1.5, 0.73, 1.5); put(box(0.3, 0.36, 0.3, 0xffd98a, { emissive: 0xf4a83a, emissiveIntensity: 0.9 }), 1.5, 0.94, 1.5); put(cyl(0.02, 0.28, 0.16, 4, 0x5a3820), 1.5, 1.2, 1.5); }
    return bake(g);
  }
  function buildCave(d) {
    const random = seeded(d.seed), tone = { crystal: 0x6d7688, fossil: 0x8a7a66, moss: 0x68755f, pearl: 0x5f7486, star: 0x7b6a80 }[d.kind] || 0x7f7468, stones = mixHex(tone, 0xffffff, 0.12);
    dims[0] = dims[1] = CAVE; walls = [[0, 0, d.kind === 'pearl' ? 2.3 : 1.6, d.kind === 'pearl' ? 2.3 : 1.6]]; if (d.kind === null) walls = [[1.2, 1.2, 1.8, 1.8]];
    // 바닥: 가장자리가 고르지 않은 돌바닥
    const f = new THREE.PlaneGeometry(CAVE + 0.8, CAVE + 0.8, 18, 18), P = f.attributes.position, color = [], c = new THREE.Color(); f.rotateX(-Math.PI / 2);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), edge = Math.max(Math.abs(x), Math.abs(z)) > CAVE / 2 + 0.3; P.setXYZ(i, x + CAVE / 2 + (edge ? (random() - 0.5) * 0.5 : (random() - 0.5) * 0.2), edge ? -0.5 : (random() - 0.5) * 0.05 - 0.02, z + CAVE / 2 + (edge ? (random() - 0.5) * 0.5 : (random() - 0.5) * 0.2)); c.setHex(tone).multiplyScalar(0.78 + random() * 0.2); color.push(c.r, c.g, c.b); }
    f.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); const flat = f.toNonIndexed(); f.dispose(); flat.computeVertexNormals(); const floor = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); floor.receiveShadow = true; place.add(floor);
    const [first, second] = d.exits, sides = d.exits.length === 1 ? { right: first } : { left: first, right: second };
    const west = wall(CAVE + 0.8, 3.5, sides.left ? [CAVE + 0.4 - 4.9] : [], random, tone), north = wall(CAVE + 0.8, 3.5, sides.right ? [4.9 + 0.4] : [], random, tone);
    west.rotation.y = Math.PI / 2; west.position.set(-0.1, 0, CAVE / 2); north.position.set(CAVE / 2, 0, -0.1); place.add(west, north);
    for (const [side, e] of Object.entries(sides)) if (e) {
      const a = arch(TONES[e.kind], stones, random), left = side === 'left'; if (left) a.rotation.y = Math.PI / 2; a.position.set(left ? 0 : 4.9, 0, left ? 4.9 : 0); place.add(a);
      sign(e.kind, e.wind, left ? 0 : 4.9, left ? 4.9 : 0, left ? Math.PI / 2 : 0, random); hitBox(side, left ? 1 : 2.1, 2.5, left ? 2.1 : 1, left ? 0.3 : 4.9, left ? 4.9 : 0.3);
    }
    // 돌아가는 길(앞쪽 모서리): 발판 셋과 종유석, 굴러 있는 돌
    const bits = new THREE.Group(); for (let i = 0; i < 3; i++) bits.add(at(cyl(0.3 - i * 0.03, 0.34 - i * 0.03, 0.07, 9, 0xb7a98f), 7.15 + i * 0.42, 0.03, 7.15 + i * 0.42));
    for (let i = 0; i < 13; i++) { const side = i % 4, k = 0.4 + random() * 7.2; const [x, z] = side === 0 ? [k, 0.55] : side === 1 ? [0.55, k] : side === 2 ? [7.75, Math.min(k, 5.9)] : [Math.min(k, 5.9), 7.75]; if (Math.hypot(x - 4.9, z) < 1.5 || Math.hypot(x, z - 4.9) < 1.5) continue; if (side < 2 && i % 3 === 0) { const h = 0.7 + random() * 0.8; bits.add(at(solid(new THREE.ConeGeometry(0.24, h, 7), stones, { flatShading: true }), x, h / 2 - 0.05, z)); } else bits.add(at(rock(0.16 + random() * 0.2, stones, 1.1, 0.7, 1, random() * 6), x, 0.05, z)); }
    place.add(bake(bits)); loot = vein(d.kind, d.taken, random); place.add(loot);
    if (d.kind) hitBox('vein', 2.4, 2.2, 2.4, 1.15, 1.15); hitBox('back', 1.7, 0.7, 1.7);
    scene.background.setHex(0x14100d); sky.color.setHex(0xb8c4e6); sky.groundColor.setHex(0x4a3c34); sky.intensity = d.kind ? 0.75 : 1.05; sun.color.setHex(0xdfe6ff); sun.intensity = 0.55; sun.position.set(10, 15, 9); sun.target.position.set(4, 0, 4);
    lamp.intensity = 17; const glowing = d.kind && !d.taken; shine.color.setHex(d.kind ? TONES[d.kind] : 0xffc27a); shine.intensity = !d.kind ? 9 : d.kind === 'star' ? 16 : glowing ? 9 : 3; shine.position.set(1.6, 1.4, 1.6);
  }

  // ---- 섬의 바닷가 ----
  function buildShore(d) {
    const random = seeded(20261225), [w, h] = SHORE; dims[0] = w; dims[1] = h; walls = [[0, 0, 4.6, 1.4], [8.4, 0, w, 1.4], [0, 1.4, 0.9, 2]];
    const disc = (r, y, tone, wobble, map, opts = {}) => { const g = new THREE.CircleGeometry(1, 56), P = g.attributes.position; g.rotateX(-Math.PI / 2); for (let i = 1; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = r + wobble * (Math.sin(a * 3 + 1) + 0.6 * Math.sin(a * 5)); P.setXYZ(i, P.getX(i) * k * 1.12, 0, P.getZ(i) * k); } const uv = []; for (let i = 0; i < P.count; i++) uv.push(P.getX(i) / 6, P.getZ(i) / 6); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: tone, map: surfaceMap(map), roughness: 1, ...opts })); m.position.set(w / 2, y, h / 2 - 0.4); m.receiveShadow = true; place.add(m); return m; };
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x3f9ab2, map: surfaceMap('water', 120, 120), roughness: 0.35 })); sea.rotation.x = -Math.PI / 2; sea.position.set(6, -0.16, 4); place.add(sea);
    disc(8.3, -0.13, 0x74c9c3, 0.4, 'water'); foam = disc(7.45, -0.1, 0xfffaf0, 0.34, 'sand', { transparent: true, opacity: 0.8 }); disc(7.2, -0.06, 0xeedcaa, 0.32, 'sand');
    const grass = disc(4.1, -0.035, 0x9fc27f, 0.35, 'grass'); grass.position.set(6.6, -0.035, -0.6);
    // 바위 언덕과 동굴 입구
    const hill = new THREE.Group(); for (const [x, y, z, r, s] of [[3.6, 0.5, -0.5, 1.5, 1.2], [9.4, 0.5, -0.5, 1.6, 1.25], [6.5, 1.6, -1.9, 2.4, 1.1], [4.6, 1.8, -1.5, 1.4, 1.1], [8.5, 1.9, -1.4, 1.5, 1.1], [1.6, 0.2, 0.2, 0.9, 0.9], [11.4, 0.2, 0.3, 0.9, 0.9], [6.5, 3.2, -1.7, 1.4, 0.9]]) hill.add(at(rock(r, random() > 0.5 ? 0xa8a294 : 0x9a9486, 1, s, 1, random() * 6), x, y, z)); place.add(bake(hill));
    const a = arch(0x2b2018, 0x8f897b, random); a.position.set(6.5, 0, 0.35); a.scale.setScalar(1.12); place.add(a); hitBox('mouth', 2.6, 2.9, 1.4, 6.5, 0.4);
    const life = new THREE.Group(); for (const [s, x, z] of [[1.25, 1.2, 0.6], [1, 12, 1.8], [0.85, 0, 2.6]]) life.add(pine(s, x, z)); for (let i = 0; i < 16; i++) life.add(at(rock(0.07 + random() * 0.09, 0xd9cdb0), random() * 12, -0.02, 2.4 + random() * 6)); place.add(bake(life));
    d.shells.forEach((there, i) => { if (!there) return; const [x, z] = PLACES[`shell${i}`].hit, s = new THREE.Group(); s.add(conch(0.4, [0xf4c9a6, 0xf0b5a4, 0xe8d2a8][i])); s.position.set(x, 0, z); s.rotation.y = i * 2 + 0.6; place.add(bake(s)); hitBox(`shell${i}`, 1.1, 0.8, 1.1); });
    boat = buildBoat(); boat.position.set(...BOAT); boat.rotation.y = 0.35; place.add(boat); hitBox('boat', 2.8, 2.2, 1.9);
    const light = daylight(hourOverride(window.location.search) ?? kstHours(new Date())), tint = new THREE.Color();
    sun.color.setHex(0xffefd7).multiply(tint.setHex(light.sunTint)); sun.intensity = 2.1 * light.sunK; sun.position.set(14, 17, 10); sun.target.position.set(6, 0, 4); sky.color.setHex(0xfff8e9).multiply(tint.setHex(light.skyTint)); sky.groundColor.setHex(0xb8b088); sky.intensity = 1.45 * light.skyK; scene.background.setHex(mixHex(0x3f9ab2, light.skyBottom, light.skyMix * 0.6)); lamp.intensity = light.sunK < 0.6 ? 9 : 0; shine.intensity = 0;
  }
  const BOAT = [2.3, -0.12, 9.6];

  // d: { id, kind, seed, taken, exits: [{ kind, wind }], shells: [남아 있는가] }. from: 어느 자리에서 나타나는가(PLACES 의 이름)
  function setRoom(d, from = null) {
    // 앞의 방은 새 방을 한 번 그린 뒤에 버린다. 먼저 버리면 같은 재질의 셰이더를 방마다 다시 만들어 멈칫한다
    shadow.force(); place.removeFromParent(); old.push(place); place = new THREE.Group(); scene.add(place); movers = []; targets = []; boat = foam = loot = null; desc = d;
    if (d.id === 'shore') buildShore(d); else buildCave(d);
    // 카메라도 바로 옮긴다. 다음 장을 그릴 때까지 두면 그 사이의 누름이 앞 방의 카메라로 재어져 엉뚱한 자리로 간다
    if (from) { const [x, z] = PLACES[from].stand, inward = { left: Math.PI / 2, right: 0, back: Math.PI * 1.25, mouth: 0, boat: Math.PI * 0.9 }[from] ?? 0; character.setPlace('main', x, z, inward); focusOn(true); aimCamera(); } else for (const fn of listeners) fn();
  }
  // 캔 뒤의 모습만 바꾼다
  function setTaken() { if (!loot || desc.taken) return; desc = { ...desc, taken: true }; shadow.force(); clear(loot); loot = vein(desc.kind, true, seeded(desc.seed)); place.add(loot); shine.intensity = desc.kind === 'star' ? 8 : 3; }
  function dropShell(i) { desc.shells[i] = false; setRoom(desc); }

  // ---- 카메라 ----
  // 동굴에서는 두 길이 늘 화면에 보이게 좌우는 가운데에 두고 앞뒤만 따라간다
  let viewW = 1, viewH = 1, sailing = null;
  function focusOn(now = false) {
    const { x, z } = character.pos;
    if (desc.id === 'shore') { const wide = camera.right > 7; aim.set(wide ? 6 : THREE.MathUtils.clamp(x, 3.6, 8.6), 0.8, wide ? 4.2 : THREE.MathUtils.clamp(z, 2.8, 6.4)); }
    else { const low = viewW > viewH * 2, t = low ? 3.5 : THREE.MathUtils.clamp((x + z) / 2, 3.1, 4.3); aim.set(t, 0.9, t); }
    if (now || calm) focus.copy(aim);
  }
  function aimCamera() { camera.position.set(focus.x + 13, focus.y + 15, focus.z + 13); camera.lookAt(focus); camera.updateMatrixWorld(); }
  function resize() {
    const r = canvas.getBoundingClientRect(); viewW = Math.max(1, r.width); viewH = Math.max(1, r.height); const aspect = viewW / viewH, half = Math.max(5, (aspect > 2 ? 4.7 : 3.5) * aspect); // 낮고 넓은 가로 화면에서는 위아래로 더 보여야 안쪽의 캐는 자리와 앞쪽 소라가 잘리지 않는다
    renderer.setSize(viewW, viewH, false); Object.assign(camera, { left: -half, right: half, top: half / aspect, bottom: -half / aspect }); camera.updateProjectionMatrix(); if (desc) focusOn(true); aimCamera();
  }
  const observer = new ResizeObserver(resize); observer.observe(canvas);

  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3();
  // 누른 것: { key } 또는 { x, z }. 물건이 바닥보다 먼저다
  function hit(clientX, clientY) {
    const r = canvas.getBoundingClientRect(); pointer.set((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2); ray.setFromCamera(pointer, camera); place.updateMatrixWorld();
    for (const t of targets) t.visible = true; const found = ray.intersectObjects(targets, false)[0]; for (const t of targets) t.visible = false;
    if (found) return { key: found.object.userData.key };
    return ray.ray.intersectPlane(ground, spot) && spot.x > -0.6 && spot.z > -0.6 && spot.x < dims[0] + 0.6 && spot.z < dims[1] + 0.6 ? { x: spot.x, z: spot.z } : null;
  }
  // 누른 채 끌 때 가리키는 바닥(물건은 보지 않는다)
  function groundAt(clientX, clientY) { const r = canvas.getBoundingClientRect(); pointer.set((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2); ray.setFromCamera(pointer, camera); return ray.ray.intersectPlane(ground, spot) ? { x: Math.min(dims[0], Math.max(0, spot.x)), z: Math.min(dims[1], Math.max(0, spot.z)) } : null; }
  const standOf = (key) => ({ x: PLACES[key].stand[0], z: PLACES[key].stand[1] }), gap = (key) => Math.hypot(character.pos.x - PLACES[key].stand[0], character.pos.z - PLACES[key].stand[1]);
  function walkTo(key) { const p = standOf(key); return character.goTo(p.x, p.z); }
  function face(key) { character.face(...PLACES[key].hit); }
  // 화면 좌표(자동 시험이 누를 자리를 구한다)
  function point(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) * r.width / 2, y: r.top + (1 - v.y) * r.height / 2 }; }

  // 배를 타고 들어온다(왼쪽 앞바다에서). 움직임 줄이기에서는 바로 내린다
  function sail(out = false) {
    if (calm || !boat) { focusOn(true); return Promise.resolve(); }
    return new Promise((done) => { sailing = { t: 0, out, done }; });
  }
  const SAIL = 2.6;
  function sailFrame(dt) {
    sailing.t += dt; const k = Math.min(1, sailing.t / SAIL), e = sailing.out ? k * k : 1 - (1 - k) * (1 - k), far = sailing.out ? e : 1 - e;
    boat.position.set(BOAT[0] - far * 7.5, BOAT[1] + Math.sin(sailing.t * 3) * 0.05, BOAT[2] + far * 5); character.figure.position.set(boat.position.x - 0.5, 0.2 + Math.sin(sailing.t * 3) * 0.05, boat.position.z); character.figure.rotation.y = sailing.out ? -Math.PI / 2 : Math.PI / 2 + 0.3;
    aim.set(Math.max(1.5, 3.6 - far * 3), 0.8, 6.4 + far * 1.5); if (sailing.t <= dt) focus.copy(aim);
    if (k >= 1) { const { done, out: left } = sailing; sailing = left ? { ...sailing, t: SAIL - 1e-6, done() {} } : null; if (!left) { const p = standOf('boat'); character.setPlace('main', p.x, p.z, Math.PI * 0.9); } done(); }
  }

  let last = performance.now(), time = 0, raf = 0; const onFrame = new Set();
  function draw(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; time += dt;
    if (desc) {
      if (sailing) sailFrame(dt); else { character.update(dt, null); focusOn(); if (boat && !calm) boat.position.y = BOAT[1] + Math.sin(time * 1.6) * 0.04; }
      focus.lerp(aim, calm ? 1 : 1 - Math.exp(-5 * dt)); aimCamera(); for (const move of movers) move(time);
      if (foam && !calm) foam.scale.setScalar(1 + Math.sin(time * 1.4) * 0.012);
      const p = character.figure.position; lamp.position.set(p.x + 0.7, 2.7, p.z + 0.7); if (!calm && desc.id !== 'shore') lamp.intensity = 17 + Math.sin(time * 9) * 0.5 + Math.sin(time * 23) * 0.35;
      for (const fn of onFrame) fn(dt); scene.updateMatrixWorld(); shadow.frame(dt, !!sailing); renderer.render(scene, camera); while (old.length) clear(old.pop());
    }
    raf = requestAnimationFrame(draw);
  }
  resize(); raf = requestAnimationFrame(draw);
  return { character, setRoom, setTaken, dropShell, hit, groundAt, walkTo, gap, face, sail, point, places: PLACES, onFrame: (fn) => onFrame.add(fn), get room() { return desc; }, get sailing() { return !!sailing; }, get calls() { return renderer.info.render; }, get shadows() { return shadow.counts; }, get geometries() { return renderer.info.memory.geometries; }, dispose() { cancelAnimationFrame(raf); observer.disconnect(); renderer.dispose(); } };
}
