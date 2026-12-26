// 깊은 숲의 장면(2026-12-26, 사냥). 규칙은 prey.js 에 있고, 여기서는 그 상태를 매 화면 옮겨 그린다.
// 가운데가 0,0 이고 깊은 쪽이 -Z(화면 위)다. 요령을 글로 알려 주지 않으므로 짐승의 몸짓, 날리는 잎, 발자국이 또렷이 보여야 한다
import * as THREE from './three.js';
import { createCharacter } from './character.js';
import { applyVillagerMotion, GAIT_RATE } from './villager-motion.js';
import { pixelRatio, browserQuality, guardSharp } from './village-life-rules.js';
import { surfaceMap } from './art-style.js';
import { seeded } from './nature-art.js';
import { rock } from './isle-model.js';
import { bake } from './model-kit.js';
import { bush, buildGate } from './wood-model.js';
import { COVERS, FIELD, GATE, LITTER, POND, PREY, TRUNKS, WATCH_RANGE, sway } from './prey.js';
import { buildArrow, buildBow, buildBundle, buildPrey, cover, dayTree, posePrey } from './hunt-model.js';
import { createShadowPace } from './shadow-pace.js';
import { SNOW_LIGHT, seasonColor } from './season.js';

const stubStore = { state: { house: { level: 1 }, spaces: { main: { objects: {} }, yard: { objects: {} } } }, derived: { occ: { main: { furniture: new Map() }, yard: { furniture: new Map() } } }, subscribe() { return () => {}; } };
const flat = (color, opacity, opts = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...opts });
const DRY = [0xc98a45, 0xb5713f, 0xd9a856, 0xa65f38], HOLES = 5;

export function createHuntView({ canvas, assets, calm = false, season = 'summer' }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); guardSharp(canvas);
  renderer.setPixelRatio(pixelRatio(window.devicePixelRatio, browserQuality())); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80), focus = new THREE.Vector3(GATE.x, 0.6, GATE.z - 2), aim = focus.clone(); scene.background = new THREE.Color(season === 'winter' ? 0x8fa39c : 0x4f6b4a);
  const sun = new THREE.DirectionalLight(0xfff0d2, 2), SPAN = 13; sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 1, far: 50 });
  scene.add(new THREE.HemisphereLight(0xf4f6e4, 0x6f7f5c, 1.35), sun, sun.target); const shadow = createShadowPace(renderer, scene);
  const clear = (g) => { g.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); o.skeleton?.dispose(); if (o.isInstancedMesh) o.dispose(); }); g.removeFromParent(); };
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), tone = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

  // ---- 숲(늘 같은 자리. 빛깔만 계절을 따른다) ----
  const random = seeded(2612), floor = seasonColor('ground', 0x9cb878, season), snow = season === 'winter' ? SNOW_LIGHT : [1, 1, 1], soil = (dim) => { const c = new THREE.Color(floor); return c.setRGB(c.r * snow[0] * dim, c.g * snow[1] * dim, c.b * snow[2] * dim); }, leafOf = (base, i) => seasonColor('leaf', base, season, i), grass = seasonColor('grass', 0x6f9a55, season), shrub = season === 'winter' ? seasonColor('bush', 0x6f9a55, season) : grass; // 겨울의 덤불에는 눈이 얹힌다
  // 나뭇잎이 나와 짐승을 가리면 그 자리만 성기게 비운다. 화면에서 가까운 조각만, 앞에 있을 때만
  const holes = { value: Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) };
  function peep(material) {
    material.onBeforeCompile = (sh) => { sh.uniforms.holes = holes; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 holes[${HOLES}];`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 at = -vViewPosition; float open = 0.0; for (int i = 0; i < ${HOLES}; i++) { vec4 h = holes[i]; if (h.w > 0.0 && at.z > h.z + 0.7) open = max(open, 1.0 - smoothstep(h.w * 0.55, h.w, distance(at.xy, h.xy))); }
        vec2 c = mod(floor(gl_FragCoord.xy), 4.0); float d = mod(c.x * 2.0 + mod(c.y, 2.0) * 3.0 + floor(c.y / 2.0), 8.0) / 8.0; if (open * 0.92 > d) discard; }`); }; return material;
  }
  function woods() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(FIELD + 16, 48), new THREE.MeshStandardMaterial({ color: soil(0.78), map: surfaceMap('grass', 86, 86), roughness: 1 })), field = new THREE.Mesh(new THREE.CircleGeometry(FIELD + 0.4, 60), new THREE.MeshStandardMaterial({ color: soil(1), map: surfaceMap('grass', 2 * FIELD, 2 * FIELD), roughness: 1 }));
    for (const m of [ground, field]) { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m); } ground.position.y = -0.03;
    const trees = new THREE.Group(), low = new THREE.Group(), put = (g, to, x, z, turn = 0) => { g.position.set(x, 0, z); g.rotation.y = turn; to.add(g); }, tones = [0x7fae58, 0x6f9f52, 0x8cb562];
    TRUNKS.forEach((q, i) => put(dayTree(0.86 + q.s * 0.3, leafOf(tones[i % 3], i), random), trees, q.x, q.z, q.s * 6));
    for (let k = 0; k < 74; k++) { const a = k / 74 * Math.PI * 2 + random() * 0.05, x = Math.sin(a), z = Math.cos(a); if (z > 0.9 && Math.abs(x) < 0.16) continue; const R = FIELD + 1.2 + random() * 0.8; put(dayTree(0.95 + random() * 0.4, new THREE.Color(leafOf(tones[k % 3], k)).multiplyScalar(0.86).getHex(), random), trees, x * R, z * R, random() * 6); if (k % 2) put(dayTree(1.1 + random() * 0.4, new THREE.Color(leafOf(tones[k % 3], k + 1)).multiplyScalar(0.7).getHex(), random), trees, x * (R + 3), z * (R + 3)); put(bush(0.5 + random() * 0.25, shrub, random), low, x * (FIELD + 0.5), z * (FIELD + 0.5)); }
    COVERS.forEach((q) => put(cover(q.r, shrub, random), low, q.x, q.z, q.s * 6)); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28, R = POND.r + 0.12; put(rock(0.2 + random() * 0.16, 0x9a9d94, 1.1, 0.6, 1, random() * 6), low, POND.x + Math.sin(a) * R, POND.z + Math.cos(a) * R); }
    put(buildGate(leafOf(0x6f9f52, 0), false), low, GATE.x, GATE.z + 1.7, Math.PI); for (let k = 0; k < 5; k++) put(rock(0.28, 0xb9b29c, 1.25, 0.16, 0.85, k), low, (k % 2 - 0.5) * 0.45, GATE.z + 1.4 - k * 0.6);
    for (const [g, dim] of [[trees, true], [low, false]]) { bake(g); g.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.frustumCulled = true; if (dim) peep(o.material); } }); scene.add(g); }
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 36), new THREE.MeshStandardMaterial({ color: season === 'winter' ? 0xcfe3ea : 0x6fb2c4, roughness: 0.25 })); pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, 0.015, POND.z); pond.receiveShadow = true; scene.add(pond);
    // 마른 잎: 잎 하나하나가 보이게 흩어 둔다
    const EACH = 30, leaf = new THREE.CircleGeometry(0.17, 6); leaf.scale(1, 0.55, 1); leaf.rotateX(-Math.PI / 2); const dry = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), LITTER.length * EACH); let n = 0;
    for (const q of LITTER) for (let i = 0; i < EACH; i++) { const a = random() * 6.28, d = Math.sqrt(random()) * q.r; q0.setFromEuler(new THREE.Euler((random() - 0.5) * 0.5, random() * 6, (random() - 0.5) * 0.5)); dry.setMatrixAt(n, m4.compose(v0.set(q.x + Math.sin(a) * d, 0.03 + random() * 0.05, q.z + Math.cos(a) * d), q0, v1.setScalar(0.8 + random() * 0.5))); dry.setColorAt(n++, tone.setHex(DRY[i % 4])); } q0.identity(); dry.receiveShadow = true; dry.frustumCulled = false; scene.add(dry);
  }
  woods();

  // ---- 사람 ----
  const character = createCharacter({ view: { scene, trackShadow: shadow.track }, store: stubStore, assets, start: { x: 3, z: 3 }, place: 'main', roomDimensions: [8, 8], rodHands: false }), art = character.figure.userData.villager || null, bow = buildBow(); bow.traverse((o) => { o.castShadow = false; }); character.figure.add(bow);
  const me = { x: GATE.x, z: GATE.z, face: Math.PI, phase: 0, blend: 0, low: 0, aim: 0 };
  function drawMe(h, dt, t) {
    const s = h.self, d = Math.hypot(s.x - me.x, s.z - me.z), moving = d > 0.002 && dt > 0, ease = (k) => (calm ? 1 : 1 - Math.exp(-dt * k)); me.x = s.x; me.z = s.z; me.phase = (me.phase + Math.min(d, 0.5) * GAIT_RATE) % (Math.PI * 2); me.blend += (Number(moving) - me.blend) * (1 - Math.exp(-dt * (moving ? 14 : 19)));
    me.low += ((s.pace === 'sneak' || (s.cover && !moving) || h.watch ? 1 : 0) - me.low) * ease(8); me.aim += ((h.bow ? 1 : 0) - me.aim) * ease(16); me.face += Math.atan2(Math.sin(s.face - me.face), Math.cos(s.face - me.face)) * Math.min(1, dt * 14);
    const f = character.figure; f.position.set(s.x, 0, s.z); f.rotation.set(me.low * 0.2 * (1 - me.aim) + me.blend * 0.05, me.face, 0); f.scale.y = 1 - me.low * 0.08;
    const draw = h.bow ? sway(h).draw : 0, grip = new THREE.Vector3(-0.3 + me.aim * 0.2, 0.86 + me.aim * 0.38, 0.32 + me.aim * 0.28); bow.position.copy(grip).add(v0.set(0, 0, 0.05)); bow.rotation.set(0.5 * (1 - me.aim), 0, 0.5 * (1 - me.aim)); bow.userData.draw(draw);
    if (art) applyVillagerMotion(THREE, art, { moving, phase: me.phase, walkBlend: me.blend, time: t, calm, carry: { left: grip, right: me.aim > 0.3 ? new THREE.Vector3(0.12, 1.24, 0.42 - draw * 0.36) : null, weight: 1 }, mood: h.bow || h.watch ? 'focus' : null });
  }

  // ---- 짐승 ----
  let hunt = null, foes = [], chosen = null; const packs = new Map();
  // 머리 위의 느낌표: 무언가를 알아챘다
  const markMap = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.beginPath(); x.arc(32, 32, 27, 0, 7); x.fillStyle = '#fffaec'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#8a5a2e'; x.stroke(); x.fillStyle = '#e07a2c'; x.fillRect(27, 14, 10, 23); x.beginPath(); x.arc(32, 46, 5.5, 0, 7); x.fill(); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; return map; })();
  function setHunt(h) {
    for (const f of foes) { shadow.untrack?.(f.model.body); clear(f.model.root); f.mark.material.dispose(); f.mark.removeFromParent(); } for (const g of packs.values()) clear(g); packs.clear(); foes = []; hunt = h; chosen = null;
    for (const p of h.prey) { const model = buildPrey(p.who), mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: markMap, transparent: true, depthTest: false })); mark.scale.setScalar(0.62); mark.renderOrder = 9; mark.visible = false; scene.add(model.root, mark); shadow.track(model.body); foes.push({ no: p.no, model, mark, v: { head: 0, ear: 0 } }); }
    Object.assign(me, { x: h.self.x, z: h.self.z, face: h.self.face }); focusOn(true); shadow.force();
  }
  function drawPrey(f, dt, t) {
    const p = hunt.prey.find((q) => q.no === f.no), on = !!p && p.state !== 'left'; if (!on) { if (f.model.root.visible) { f.model.root.visible = f.mark.visible = false; shadow.force(); } return; }
    f.model.root.visible = true; f.model.root.position.set(p.x, 0, p.z); f.model.root.rotation.y = p.face; posePrey(f.model, p, f.v, dt, t, calm); f.mark.visible = p.state === 'look'; f.mark.position.set(p.x, f.model.top + 0.35, p.z);
  }

  // ---- 발자국, 잎, 표시 ----
  const PRINTS = 320, LEAVES = 40;
  const foot = (who) => { const pts = who === 'hare' ? [[-0.09, 0.14, 0.05, 0.1], [0.09, 0.14, 0.05, 0.1], [-0.03, -0.09, 0.035, 0.05], [0.03, -0.2, 0.035, 0.05]] : [[-0.05, 0.02, 0.042, 0.11], [0.05, 0.02, 0.042, 0.11]], group = new THREE.Group(); for (const [x, z, a, b] of pts) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 9), new THREE.MeshStandardMaterial()); m.scale.set(a, b, 1); m.rotation.x = -Math.PI / 2; m.position.set(x, 0, z); group.add(m); } const geo = bake(group).children[0].geometry; geo.deleteAttribute('color'); return geo; };
  const prints = Object.fromEntries(['hare', 'deer'].map((k) => { const m = new THREE.InstancedMesh(foot(k), new THREE.MeshBasicMaterial({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), PRINTS); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return [k, m]; }));
  const mud = new THREE.Color(season === 'winter' ? 0x34495a : 0x4a3a22), land = new THREE.Color(floor); let printed = null, printLen = -1;
  function drawPrints() {
    const list = hunt.prints, last = list.at(-1); if (last === printed && list.length === printLen) return; printed = last; printLen = list.length; const n = { hare: 0, deer: 0 };
    for (const q of list) { const k = q.who === 'hare' ? 'hare' : 'deer', m = prints[k], size = q.who === 'hare' ? 1.25 : 1.5; m.setMatrixAt(n[k], m4.compose(v0.set(q.x, 0.02, q.z), q0.setFromAxisAngle(UP, q.face), v1.set(size, 1, size))); m.setColorAt(n[k]++, tone.copy(land).lerp(mud, 0.35 + q.fresh * 0.6)); } q0.identity(); for (const k of ['hare', 'deer']) { prints[k].count = n[k]; prints[k].instanceMatrix.needsUpdate = true; if (prints[k].instanceColor) prints[k].instanceColor.needsUpdate = true; }
  }
  const leafGeo = new THREE.CircleGeometry(0.15, 6); leafGeo.scale(1, 0.55, 1); leafGeo.rotateX(-Math.PI / 2);
  // 맞고 달아난 자리에 떨어진 붉은 잎
  const trail = new THREE.InstancedMesh(leafGeo, new THREE.MeshBasicMaterial({ color: 0xe0602c, side: THREE.DoubleSide }), 90); trail.count = 0; trail.frustumCulled = false; scene.add(trail);
  function drawTrail() { const n = Math.min(90, hunt.leaves.length); if (trail.total === hunt.leaves.length && trail.count === n) return; trail.total = hunt.leaves.length; for (let i = 0; i < n; i++) { const q = hunt.leaves[hunt.leaves.length - n + i]; trail.setMatrixAt(i, m4.compose(v0.set(q.x, 0.05, q.z), q0.setFromAxisAngle(UP, q.r * 6), v1.setScalar(1.25))); } q0.identity(); trail.count = n; trail.instanceMatrix.needsUpdate = true; }
  // 바람에 날리는 잎. 어느 쪽으로 부는지는 이것으로만 보인다
  const blown = new THREE.InstancedMesh(leafGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), LEAVES), seeds = Array.from({ length: LEAVES }, (_, i) => ({ a: random(), b: random(), s: 0.8 + random() * 0.5, i })); blown.frustumCulled = false; scene.add(blown); const airy = season === 'winter' ? [0xffffff, 0xf2f7fa] : season === 'spring' ? [0xf7c1cf, 0xffffff] : [0xf0cf6a, 0xe7a24e]; seeds.forEach((q) => blown.setColorAt(q.i, tone.setHex(airy[q.i % 2])));
  const spin = new THREE.Euler(), wrap = (v, n) => ((v % n) + n) % n;
  function drawWind(t) {
    const w = hunt.wind, L = 24, x0 = focus.x - L / 2, z0 = focus.z - L / 2; for (const q of seeds) { const go = t * 1.5 * q.s, x = x0 + wrap(q.a * L + w.x * go - x0, L), z = z0 + wrap(q.b * L + w.z * go - z0, L), y = 0.7 + q.s * 0.9 + Math.sin(t * 1.3 * q.s + q.i) * 0.35; spin.set(Math.sin(t * 2 * q.s + q.i) * 0.8, Math.atan2(w.x, w.z) + Math.PI / 2, Math.cos(t * 1.7 + q.i) * 0.7); blown.setMatrixAt(q.i, m4.compose(v0.set(x, y, z), q0.setFromEuler(spin), v1.setScalar(0.85))); } q0.identity(); blown.instanceMatrix.needsUpdate = true;
  }
  // 고른 짐승의 발밑 고리, 걸어갈 자리, 겨눔(바깥 고리: 떨림의 폭, 안쪽 점: 화살이 갈 곳)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), flat(0xfff2c4, 0.85)), spot = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.29, 24), flat(0xfffbe0, 0.9)); for (const m of [ring, spot]) { m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; scene.add(m); }
  const sight = new THREE.Group(), wide = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 44), flat(0xfffbe8, 0.95, { depthTest: false })), wideEdge = new THREE.Mesh(new THREE.RingGeometry(1, 1.07, 44), flat(0x4a2f1b, 0.55, { depthTest: false })), dotEdge = new THREE.Mesh(new THREE.CircleGeometry(0.115, 18), flat(0xfffbe8, 1, { depthTest: false })), dot = new THREE.Mesh(new THREE.CircleGeometry(0.08, 18), flat(0xe0602c, 1, { depthTest: false })); [wide, wideEdge, dotEdge, dot].forEach((m, i) => { m.renderOrder = 10 + i; }); const point3 = new THREE.Group(); point3.add(dotEdge, dot); sight.add(wide, wideEdge, point3); sight.visible = false; scene.add(sight);
  const arrow = buildArrow(); arrow.visible = false; scene.add(arrow);
  function drawMarks(dt) {
    const h = hunt, s = h.self, p = h.prey.find((q) => q.no === (h.bow || h.watch)?.no) || h.prey.find((q) => q.no === chosen); ring.visible = !!p && p.state !== 'left' && Math.hypot(p.x - s.x, p.z - s.z) <= WATCH_RANGE; if (ring.visible) { ring.position.set(p.x, 0.04, p.z); ring.scale.setScalar(PREY[p.id].size * 1.25 + 0.2); }
    spot.visible = !!s.goal; if (s.goal) { spot.position.set(s.goal.x, 0.05, s.goal.z); spot.material.color.setHex(s.pace === 'run' ? 0xf4b740 : 0xfffbe0); }
    sight.visible = !!h.bow && !!p; if (sight.visible) { const a = sway(h), y = PREY[p.id].high; sight.position.set(p.x, y, p.z); wide.scale.setScalar(a.wide); wideEdge.scale.setScalar(a.wide); wide.quaternion.copy(camera.quaternion); wideEdge.quaternion.copy(camera.quaternion); point3.position.set(a.x, a.y, 0); point3.quaternion.copy(camera.quaternion); dot.material.color.setHex(Math.hypot(a.x, a.y * 0.9) < PREY[p.id].size * 0.5 ? 0x2f9e58 : 0xe0602c); }
    const w = h.arrow; arrow.visible = !!w; if (w) { const k = Math.min(1, w.t / w.time); arrow.position.set(w.from.x + (w.to.x - w.from.x) * k, w.from.y + (w.to.y - w.from.y) * k + Math.sin(k * Math.PI) * 0.35, w.from.z + (w.to.z - w.from.z) * k); arrow.lookAt(w.to.x, w.to.y - (k - 0.5) * 1.2, w.to.z); }
    for (const b of h.bags) if (!packs.has(b.no)) { const g = buildBundle(b.who !== 'hare'); g.position.set(b.x, 0, b.z); scene.add(g); packs.set(b.no, g); shadow.force(); } for (const [no, g] of packs) if (!h.bags.some((b) => b.no === no)) { clear(g); packs.delete(no); shadow.force(); }
  }
  // 흩날리는 티끌: 낙엽, 먼지, 반짝임
  const MOTES = 70, motes = new THREE.InstancedMesh(leafGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), MOTES), grains = Array.from({ length: MOTES }, () => ({ t: 9, life: 1 })); motes.frustumCulled = false; scene.add(motes); let next = 0; for (let i = 0; i < MOTES; i++) motes.setColorAt(i, tone.setHex(0xffffff));
  function burst(x, y, z, colors, n = 10, up = 1) { if (calm) n = Math.min(n, 5); const list = [colors].flat(); for (let i = 0; i < n; i++) { const g = grains[next], a = i / n * 6.28 + Math.random(), v = calm ? 0.3 : 0.7 + Math.random() * 1.5; Object.assign(g, { t: 0, life: 0.8 + Math.random() * 0.7, x, y, z, vx: Math.sin(a) * v, vy: (0.8 + Math.random() * 1.6) * up, vz: Math.cos(a) * v }); motes.setColorAt(next, tone.setHex(list[i % list.length])); next = (next + 1) % MOTES; } motes.instanceColor.needsUpdate = true; }
  function drawMotes(dt, t) { grains.forEach((g, i) => { g.t += dt; const k = g.t < g.life ? 1 - g.t / g.life : 0; if (k) { g.x += g.vx * dt; g.y = Math.max(0.05, g.y + g.vy * dt); g.z += g.vz * dt; g.vy -= 2.2 * dt; spin.set(t * 5 + i, i, t * 4); q0.setFromEuler(spin); } motes.setMatrixAt(i, m4.compose(v0.set(g.x || 0, g.y || 0, g.z || 0), q0, v1.setScalar(k ? 0.5 + k * 0.7 : 0.0001))); }); q0.identity(); motes.instanceMatrix.needsUpdate = true; }

  // ---- 카메라 ----
  let viewW = 1, viewH = 1, halfW = 5, halfH = 8, last = performance.now(), time = 0, raf = 0; const onFrame = new Set();
  // 보는 쪽으로 조금 앞을 비춘다. 겨누거나 지켜볼 때는 둘의 가운데를 비춘다
  function focusOn(now = false) {
    const s = hunt.self, p = hunt.prey.find((q) => q.no === (hunt.bow || hunt.watch)?.no), x = p ? (s.x + p.x) / 2 : s.x + Math.sin(s.face) * 1.3, z = p ? (s.z + p.z) / 2 : s.z + Math.cos(s.face) * 1.8, m = FIELD - 1; aim.set(THREE.MathUtils.clamp(x, -Math.max(0, m - halfW), Math.max(0, m - halfW)), 0.6, THREE.MathUtils.clamp(z, -m + halfH * 0.7, m - halfH * 0.55)); if (now) focus.copy(aim);
  }
  function aimCamera() {
    camera.position.set(focus.x, focus.y + 18, focus.z + 15.4); camera.lookAt(focus); camera.updateMatrixWorld();
    const x = Math.round(focus.x / 2) * 2, z = Math.round(focus.z / 2) * 2; if (sun.target.position.x !== x || sun.target.position.z !== z) { sun.target.position.set(x, 0, z); sun.position.set(x - 8, 16, z + 7); shadow.force(); }
  }
  function resize() { const r = canvas.getBoundingClientRect(); viewW = Math.max(1, r.width); viewH = Math.max(1, r.height); const aspect = viewW / viewH; halfH = Math.max(4.7, 5.4 / aspect); /* 세로 화면에서도 달아나기 전의 짐승이 보이게 */ halfW = halfH * aspect; renderer.setSize(viewW, viewH, false); Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH }); camera.updateProjectionMatrix(); const span = Math.min(20, Math.max(SPAN, halfW + 4)), sc = sun.shadow.camera; if (sc.right !== span) { Object.assign(sc, { left: -span, right: span, top: span, bottom: -span }); sc.updateProjectionMatrix(); shadow.force(); } /* 넓은 화면의 구석까지 그림자가 진다 */ if (hunt) focusOn(true); aimCamera(); }
  const observer = new ResizeObserver(resize); observer.observe(canvas);
  function digHoles() {
    const s = hunt.self, list = [[s.x, 0.9, s.z, 1.5], ...hunt.prey.filter((p) => p.state !== 'left' && Math.hypot(p.x - s.x, p.z - s.z) < WATCH_RANGE).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).slice(0, HOLES - 1).map((p) => [p.x, PREY[p.id].high, p.z, p.id === 'hare' ? 1 : 1.5])]; holes.value.forEach((q, i) => { const c = list[i]; if (!c) { q.w = 0; return; } v0.set(c[0], c[1], c[2]).applyMatrix4(camera.matrixWorldInverse); q.set(v0.x, v0.y, v0.z, c[3]); });
  }
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), level = new THREE.Plane(UP, 0), touch = new THREE.Vector3();
  function point(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) * r.width / 2, y: r.top + (1 - v.y) * r.height / 2 }; }
  const ground = (cx, cy) => { const r = canvas.getBoundingClientRect(); pointer.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2); ray.setFromCamera(pointer, camera); return ray.ray.intersectPlane(level, touch) ? { x: touch.x, z: touch.z } : null; };
  // 누른 것: { no } 짐승, { gate } 나가는 곳, { x, z } 땅
  function hit(cx, cy) {
    let best = null; for (const f of foes) { const p = hunt?.prey.find((q) => q.no === f.no); if (!p || p.state === 'left') continue; const at = point(p.x, f.model.top * 0.45, p.z), d = Math.hypot(at.x - cx, at.y - cy); if (d < 30 && (!best || d < best.d)) best = { d, no: f.no }; } if (best) return { no: best.no };
    const g = ground(cx, cy); return g && Math.abs(g.x - GATE.x) < 1.6 && g.z > GATE.z + 0.6 ? { gate: true } : g;
  }
  function draw(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; time += dt; for (const fn of onFrame) fn(dt);
    if (hunt) { drawMe(hunt, dt, time); for (const f of foes) drawPrey(f, dt, time); drawPrints(); drawTrail(); drawWind(calm ? hunt.time * 0.6 : time); drawMarks(dt); drawMotes(dt, time); focusOn(); focus.lerp(aim, calm ? 1 : 1 - Math.exp(-3.6 * dt)); aimCamera(); digHoles(); scene.updateMatrixWorld(); shadow.frame(dt); renderer.render(scene, camera); }
    raf = requestAnimationFrame(draw);
  }
  resize(); raf = requestAnimationFrame(draw);
  // 화면 안에 있는가
  const sees = (p) => { v0.set(p.x, 0.5, p.z).project(camera); return Math.abs(v0.x) < 1 && Math.abs(v0.y) < 1; };
  return { character, setHunt, hit, ground, point, sees, burst, choose(no) { chosen = no; }, get chosen() { return chosen; }, onFrame: (fn) => onFrame.add(fn), topOf: (no) => foes.find((f) => f.no === no)?.model.top || 1, get calls() { return renderer.info.render; }, get shadows() { return shadow.counts; }, dispose() { cancelAnimationFrame(raf); observer.disconnect(); renderer.dispose(); } };
}
