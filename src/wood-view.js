// 그늘숲의 장면(2026-12-24, 18단계). 한 번에 한 곳만 그린다: 숲 어귀(-1)와 빈터 다섯(0~4). 마주하는 규칙은 shade.js 에 있고, 여기서는 그 상태(meet)를 매 화면 옮겨 그린다.
// 가운데가 0,0 이고 깊은 쪽이 -Z(화면 위)다. 바닥에 드러나는 자리(tell)가 이 놀이의 말이므로 다른 것보다 밝고 또렷하게 그린다
import * as THREE from './three.js';
import { createCharacter } from './character.js';
import { applyVillagerMotion, GAIT_RATE } from './villager-motion.js';
import { createNeighborFigure } from './neighbors-view.js';
import { pixelRatio, browserQuality, guardSharp } from './village-life-rules.js';
import { surfaceMap } from './art-style.js';
import { seeded } from './nature-art.js';
import { bake } from './market-model.js';
import { rock } from './isle-model.js';
import { FIELD, GEAR, KINDS, ringTime, calmNeed } from './shade.js';
import { buildShade, buildGate, buildLantern, bush, glowcap, nightTree, stump } from './wood-model.js';
import { createShadowPace } from './shadow-pace.js';

const stubStore = { state: { house: { level: 1 }, spaces: { main: { objects: {} }, yard: { objects: {} } } }, derived: { occ: { main: { furniture: new Map() }, yard: { furniture: new Map() } } }, subscribe() { return () => {}; } };
// 빈터마다 깊어지는 빛깔: 나뭇잎, 바닥, 하늘빛
const MOODS = [
  { leaf: 0x7fae7c, floor: 0x86a876, sky: 0xdfe8ff, ground: 0x6b7a62, back: 0x24382f, sun: 1.7 },
  { leaf: 0x5f9079, floor: 0x6d9478, sky: 0xc3d3ff, ground: 0x4c5f5c, back: 0x1b2d2e, sun: 1.45 },
  { leaf: 0x4f7f80, floor: 0x5f8580, sky: 0xb4c6ff, ground: 0x47565f, back: 0x182831, sun: 1.35 },
  { leaf: 0x5a6f96, floor: 0x5e7890, sky: 0xb0bdff, ground: 0x444e68, back: 0x171f33, sun: 1.3 },
  { leaf: 0x6a6399, floor: 0x5e6a92, sky: 0xb6b6ff, ground: 0x454566, back: 0x181933, sun: 1.3 },
  { leaf: 0x53609c, floor: 0x5a6a9e, sky: 0xc2ccff, ground: 0x44507a, back: 0x141a36, sun: 1.5 },
];
const WARN = 0xf4b740, HOT = 0xf0703a, GOLD = 0xfff0a0;
const flatMat = (color, opacity, opts = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...opts });

export function createWoodView({ canvas, assets, calm = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  guardSharp(canvas);
  renderer.setPixelRatio(pixelRatio(window.devicePixelRatio, browserQuality())); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80), focus = new THREE.Vector3(0, 0.6, 0), aim = focus.clone();
  const sky = new THREE.HemisphereLight(0xffffff, 0x888888, 1.2), sun = new THREE.DirectionalLight(0xe6ecff, 1.4); sun.castShadow = true; sun.position.set(-7, 15, 6); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  const shadow = createShadowPace(renderer, scene); // 누가 움직이거나 곳이 바뀔 때만 그림자를 매 화면 다시 그린다
  const lamp = new THREE.PointLight(0xffc27a, 9, 6.5, 1.5); scene.add(sky, sun, sun.target, lamp);
  const clear = (g) => { g.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); o.skeleton?.dispose(); if (o.isInstancedMesh) o.dispose(); }); g.removeFromParent(); };

  // ---- 사람 ----
  const character = createCharacter({ view: { scene, trackShadow: shadow.track }, store: stubStore, assets, start: { x: 3, z: 3 }, place: 'main', roomDimensions: [8, 8], rodHands: false });
  let lantern = buildLantern(0); character.figure.add(lantern); lantern.traverse((o) => { o.castShadow = false; });
  const actor = (figure) => ({ figure, art: figure.userData.villager || null, phase: 0, blend: 0, x: 0, z: 0, face: Math.PI, hold: 0 });
  const me = actor(character.figure); let pal = null, palWho = null;
  // 규칙이 정한 자리에 사람을 옮기고, 옮긴 거리만큼 걷는 모습을 낸다. hold: 등불을 앞으로 내민 정도
  function pose(a, x, z, face, dt, { hold = 0, light = false, hurt = 0 } = {}) {
    const d = Math.hypot(x - a.x, z - a.z), moving = d > 0.004 && dt > 0; a.x = x; a.z = z; a.phase = (a.phase + Math.min(d, 0.5) * GAIT_RATE) % (Math.PI * 2); a.blend += (Number(moving) - a.blend) * (1 - Math.exp(-dt * (moving ? 14 : 19))); a.hold += (hold - a.hold) * (calm ? 1 : 1 - Math.exp(-dt * 22));
    const turn = Math.atan2(Math.sin(face - a.face), Math.cos(face - a.face)); a.face += turn * Math.min(1, dt * 18); a.figure.position.set(x, 0, z); a.figure.rotation.set(calm ? 0 : a.blend * 0.06 - a.hold * 0.05, a.face, hurt && !calm ? Math.sin(hurt * 40) * 0.12 * hurt : 0);
    const grip = new THREE.Vector3(0.36 - a.hold * 0.12, 0.98 + a.hold * 0.36, 0.36 + a.hold * 0.3); if (light) lantern.position.copy(grip).add(new THREE.Vector3(0, 0.02, 0.03));
    if (a.art) applyVillagerMotion(THREE, a.art, { moving, phase: a.phase, walkBlend: a.blend, time: performance.now() / 1000, calm, carry: { right: light ? grip : null, left: null, weight: 1 }, mood: hurt > 0.2 ? 'surprise' : a.hold > 0.4 ? 'focus' : null });
  }
  function setFriend(who) {
    if (who === palWho) return; shadow.force(); if (pal) { clear(pal.figure); pal = null; } palWho = who; if (!who) return;
    pal = actor(createNeighborFigure({ view: { outside: scene, trackShadow: shadow.track }, store: stubStore, assets, who, at: { x: 1.3, z: 4.9 } }).figure); pal.x = 1.3; pal.z = 4.9;
  }
  function setLantern(level) { const p = lantern.position.clone(); clear(lantern); lantern = buildLantern(level); lantern.position.copy(p); lantern.traverse((o) => { o.castShadow = false; }); character.figure.add(lantern); }

  // ---- 곳 ----
  let place = new THREE.Group(), where = null, targets = [], flies = null, exits = {}; const old = []; scene.add(place);
  const hitBox = (key, w, h, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.visible = false; m.position.set(x, h / 2, z); m.userData.key = key; targets.push(m); place.add(m); };
  function setPlace(i, day = 1) {
    shadow.force(); place.removeFromParent(); old.push(place); place = new THREE.Group(); scene.add(place); targets = []; where = i;
    const mood = MOODS[i + 1], random = seeded(1801 + (i + 1) * 97 + day % 7), ground = new THREE.Mesh(new THREE.CircleGeometry(19, 40), new THREE.MeshStandardMaterial({ color: new THREE.Color(mood.floor).multiplyScalar(0.62), map: surfaceMap('grass', 38, 38), roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true;
    const g = new THREE.CircleGeometry(1, 60), P = g.attributes.position; for (let k = 1; k < P.count; k++) { const a = Math.atan2(P.getY(k), P.getX(k)), r = FIELD + 0.45 + 0.16 * Math.sin(a * 5 + i) + 0.1 * Math.sin(a * 11); P.setXY(k, P.getX(k) * r, P.getY(k) * r); }
    const field = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: mood.floor, map: surfaceMap('grass', 2 * FIELD + 0.9, 2 * FIELD + 0.9), roughness: 1 })); field.rotation.x = -Math.PI / 2; field.receiveShadow = true; place.add(ground, field);
    // 빛깔을 한 덩어리로 합친다(그리기 수). 카메라가 있는 앞쪽(+Z)에는 낮은 덤불만 두어 가리지 않는다
    const life = new THREE.Group(), leaf = mood.leaf; for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2 + random() * 0.12, x = Math.sin(a), z = Math.cos(a); if (Math.abs(x) < 0.27) continue; const R = FIELD + 1.35 + random() * 0.6; if (z < 0.25) { const t = nightTree(0.85 + random() * 0.35, leaf, random); t.position.set(x * (R + 0.6), 0, z * (R + 0.6)); life.add(t); if (k % 2) { const far = nightTree(1 + random() * 0.4, new THREE.Color(leaf).multiplyScalar(0.7).getHex(), random); far.position.set(x * (R + 3), 0, z * (R + 3)); life.add(far); } } const b = bush(0.42 + random() * 0.25, leaf, random); b.position.set(x * (FIELD + 0.95), 0, z * (FIELD + 0.95)); life.add(b); }
    for (let k = 0; k < 11; k++) { const a = random() * 6.28, R = FIELD + 0.35 + random() * 0.5, c = glowcap(0.7 + random() * 0.8, k % 3 ? 0x8fd8e8 : 0xc7b4ff); c.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); if (Math.abs(Math.sin(a)) > 0.3) life.add(c); }
    for (let k = 0; k < 9; k++) { const a = random() * 6.28, R = FIELD * (0.86 + random() * 0.16), m = rock(0.12 + random() * 0.14, 0x8d93a0, 1.1, 0.7, 1, random() * 6); m.position.set(Math.sin(a) * R, 0.03, Math.cos(a) * R); if (Math.abs(Math.sin(a)) > 0.32) life.add(m); }
    const path = (z, dir) => { for (let k = 0; k < 4; k++) { const m = rock(0.3 - k * 0.02, 0xb7b09c, 1.2, 0.16, 0.8, random() * 6); m.position.set((k % 2 - 0.5) * 0.4, 0.01, z + dir * k * 0.62); life.add(m); } };
    exits = {}; if (i < 4) { const gate = buildGate(leaf); gate.position.set(0, 0, -FIELD - 0.9); life.add(gate); path(-FIELD + 0.5, -1); hitBox('deep', 2.8, 2.8, 1.5, 0, -FIELD - 0.7); exits.deep = [0, -FIELD + 0.35]; }
    path(FIELD - 0.4, 1); hitBox('back', 2.4, 0.5, 1.6, 0, FIELD + 0.7); exits.back = [0, FIELD - 0.35];
    if (i === -1) { const s = stump(); s.position.set(-2.7, 0, -0.6); life.add(s); hitBox('tools', 1.9, 1.5, 1.7, -2.7, -0.6); exits.tools = [-1.7, 0.3]; }
    if (i === 4) for (let k = 0; k < 7; k++) { const a = -Math.PI * 0.78 + k * Math.PI * 0.26, m = rock(0.55, 0x9aa3c8, 0.7, 2.1 + random() * 0.7, 0.6, random() * 6); if (Math.abs(Math.sin(a + Math.PI)) < 0.2) continue; m.position.set(Math.sin(a) * (FIELD + 0.55), 0.7, -Math.cos(a) * (FIELD + 0.55) + 0.4); life.add(m); }
    place.add(bake(life)); place.children.at(-1).traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    scene.background = new THREE.Color(mood.back); sky.color.setHex(mood.sky); sky.groundColor.setHex(mood.ground); sky.intensity = 1.35; sun.intensity = mood.sun;
    // 반딧불이
    const n = 22; flies = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: i === 4 ? 0xcfd8ff : 0xf6f0a0, transparent: true, opacity: 0.9 }), n); flies.frustumCulled = false; flies.userData.seeds = Array.from({ length: n }, () => [random() * 6.28, FIELD * (0.25 + random() * 0.95), 0.5 + random() * 1.9, 0.4 + random()]); place.add(flies); drawFlies(0.7);
    clearFoes(); clearMotes(); focusOn(true); aimCamera(); // 카메라도 바로 옮긴다. 다음 장을 그리기 전의 누름이 앞 빈터의 카메라로 재어지지 않게(isle-view.js 와 같다)
  }
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
  function drawFlies(t) { flies.userData.seeds.forEach(([a, r, y, s], i) => flies.setMatrixAt(i, m4.compose(v0.set(Math.sin(a + t * 0.05 * s) * r, y + Math.sin(t * s + a) * 0.25, Math.cos(a + t * 0.05 * s) * r), q0, v1.setScalar(0.5 + 0.6 * Math.abs(Math.sin(t * s * 1.3 + a)))))); flies.instanceMatrix.needsUpdate = true; }

  // ---- 그늘 ----
  let foes = [];
  function clearFoes() { for (const f of foes) { clear(f.model.root); clear(f.mark); f.pips.material.map.dispose(); clear(f.pips); } foes = []; shadow.force(); }
  // 바닥의 표시: 옅은 자리 전체와 차오르는 안쪽. 다 차면 덤빈다
  function makeMark() {
    const mark = new THREE.Group(), disc = new THREE.CircleGeometry(1, 44), ring = new THREE.RingGeometry(0.93, 1, 44), strip = new THREE.PlaneGeometry(1, 1); strip.translate(0.5, 0, 0); for (const g of [disc, ring]) g.rotateX(-Math.PI / 2); strip.rotateX(-Math.PI / 2);
    const round = new THREE.Group(), long = new THREE.Group(), base = new THREE.Mesh(disc, flatMat(WARN, 0.32)), fill = new THREE.Mesh(disc, flatMat(HOT, 0.6)), edge = new THREE.Mesh(ring, flatMat(0xfff3d0, 0.95)); round.add(base, fill, edge);
    const lane = new THREE.Mesh(strip, flatMat(WARN, 0.32)), run = new THREE.Mesh(strip, flatMat(HOT, 0.6)), a = new THREE.Mesh(strip, flatMat(0xfff3d0, 0.95)), b = new THREE.Mesh(strip, flatMat(0xfff3d0, 0.95)); long.add(lane, run, a, b);
    const bell = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 44), flatMat(GOLD, 1)); bell.geometry.rotateX(-Math.PI / 2); mark.add(round, long, bell); mark.position.y = 0.05; round.visible = long.visible = bell.visible = false; mark.renderOrder = 3; scene.add(mark);
    fill.position.y = run.position.y = 0.005; edge.position.y = a.position.y = b.position.y = 0.01; mark.userData = { round, long, bell, base, fill, edge, lane, run, a, b }; return mark;
  }
  // 머리 위의 점: 남은 수. 비춘 만큼 꺼지고, 귀 기울인 만큼 음표가 찬다
  function drawPips(f, s) {
    const key = `${s.left}|${s.calm}|${s.done || ''}`; if (key === f.key) return; f.key = key; const c = f.pips.material.map.image, ctx = c.getContext('2d'), need = KINDS[s.id].need, W = c.width; ctx.clearRect(0, 0, W, c.height); if (s.done) { f.pips.material.map.needsUpdate = true; return; }
    const step = Math.min(24, (W - 16) / need), x0 = W / 2 - (need - 1) * step / 2; for (let i = 0; i < need; i++) { ctx.beginPath(); ctx.arc(x0 + i * step, 20, 7.5, 0, 7); ctx.fillStyle = i < s.left ? '#8b7ee0' : '#3a345c'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff8e0'; ctx.stroke(); }
    const calmN = calmNeed(s.id); if (s.calm) for (let i = 0; i < calmN; i++) { const x = W / 2 + (i - (calmN - 1) / 2) * 26; ctx.fillStyle = i < s.calm ? '#ffd75c' : '#5b5340'; ctx.strokeStyle = '#fff8e0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x - 3, 54, 6.5, 5, -0.3, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillRect(x + 1, 36, 3.4, 18); } f.pips.material.map.needsUpdate = true;
  }
  function setFoes(meet) {
    clearFoes(); for (const s of meet.foes) {
      const model = buildShade(s.id), c = document.createElement('canvas'); c.width = 256; c.height = 72; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const pips = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false })); pips.scale.set(2.2, 0.62, 1); pips.renderOrder = 9;
      const f = { no: s.no, model, mark: makeMark(), pips, key: '', flash: 0, seen: 0 }; scene.add(model.root, pips); shadow.track(model.body); foes.push(f); drawPips(f, s);
    }
  }
  const mix = new THREE.Color(), warm = new THREE.Color(0xffd98a);
  function drawFoe(f, s, m, dt, t) {
    const { root, body, mats, rims, eye, top } = f.model, k = KINDS[s.id], U = f.mark.userData; f.flash = Math.max(0, f.flash - dt * 4); f.seen = Math.min(1, f.seen + dt * 2); drawPips(f, s);
    let y = 0, sx = 1, sy = 1, sz = 1, tilt = 0, alpha = f.seen * (0.5 + 0.45 * (s.left / k.need)); const breathe = calm ? 0 : Math.sin(t * 2.4 + s.no * 2);
    if (s.id === 'owl') y = 0.35 + breathe * 0.1;
    if (s.state === 'roam') { y += s.id === 'hare' && !calm ? Math.abs(Math.sin(t * 6)) * 0.16 : 0; sy = 1 + breathe * 0.025; if (s.id === 'stag') y += breathe * 0.03; }
    else if (s.state === 'tell') { const q = Math.min(1, s.t / k.tell); sy = 1 - 0.24 * q; sz = 1 - 0.1 * q; tilt = 0.14 * q; if (!calm && q > 0.55) root.userData.shake = Math.sin(t * 70) * 0.035 * q; if (s.id === 'owl') y += q * 1.1; if (s.form?.shape === 'ring') { sy = 1 + 0.12 * q; tilt = -0.3 * q; } }
    else if (s.state === 'strike') { const q = Math.min(1, s.t / s.form.time); sz = 1.28; sy = 0.9; tilt = 0.1; if (s.form.shape === 'spot') y += Math.sin(q * Math.PI) * (s.id === 'hare' ? 1.1 : 0.5) + (s.id === 'owl' ? 1.1 * (1 - q) : 0); if (s.form.shape === 'ring') { sz = sy = 1; tilt = 0.4 * q; } }
    else if (s.state === 'dazed') { sy = 0.86 + (calm ? 0 : Math.sin(t * 9) * 0.03); tilt = 0.12; root.userData.roll = calm ? 0.08 : Math.sin(t * 5) * 0.1; if (s.id === 'owl') y = 0; }
    else if (s.state === 'hush') { sy = 0.94; root.userData.roll = calm ? 0.12 : 0.12 + Math.sin(t * 3) * 0.05; }
    else if (s.state === 'gone') { const q = Math.min(1, s.t / 1.1); alpha = (1 - q) * 0.6; y += q * 0.9; sx = sz = 1 + q * 0.35; }
    else if (s.state === 'friend') { const q = Math.min(1, Math.max(0, s.t - 0.9) / 1.6), hop = calm ? 0 : Math.abs(Math.sin(s.t * 7)) * 0.22; y += hop * (s.id === 'stag' ? 0.4 : 1); alpha = 0.95 * (1 - Math.max(0, q - 0.4) / 0.6); if (q > 0) { const a = Math.atan2(s.x, s.z - 1) || 0; s.x += Math.sin(a) * dt * 3; s.z += Math.cos(a) * dt * 3 * (s.z > 0 ? -1 : 1); s.face = Math.atan2(Math.sin(a), Math.cos(a) * (s.z > 0 ? -1 : 1)); } }
    const roll = root.userData.roll || 0, shake = root.userData.shake || 0; root.userData.roll = root.userData.shake = 0; root.position.set(s.x + shake, y, s.z); root.rotation.set(0, s.face, 0); body.rotation.set(tilt, 0, roll); body.scale.set(sx, sy, sz); root.visible = alpha > 0.02;
    const calmK = s.done === 'friend' ? 1 : Math.min(1, s.calm / calmNeed(s.id)) * 0.55; for (const m1 of mats) { m1.material.opacity = Math.min(1, alpha + 0.1); m1.material.depthWrite = alpha > 0.4; m1.material.emissive.copy(m1.userData.glow).lerp(warm, calmK).lerp(mix.setHex(0xffffff), f.flash * 0.9); m1.material.emissiveIntensity = 0.35 + calmK * 0.55 + f.flash * 1.4; m1.castShadow = !s.done; }
    for (const r of rims) { r.material.opacity = alpha * 0.9; r.material.color.setHex(0xb9b2f2).lerp(warm, calmK); } eye.visible = s.state !== 'gone' && !(s.state === 'dazed' && !calm && Math.sin(t * 13) > 0.6); eye.scale.y = s.state === 'dazed' || s.state === 'hush' ? 0.96 : 1; for (const e of eye.children) e.material.color.setHex(s.state === 'tell' || s.state === 'strike' ? 0xffa35c : 0xfff0a8);
    if (f.done !== !!s.done) { f.done = !!s.done; shadow.force(); } // 흩어지면 그림자를 거둔다
    f.pips.visible = !s.done; f.pips.position.set(s.x, y + top * sy + 0.42, s.z);
    // 바닥의 표시
    const on = s.state === 'tell' && s.aim, q = on ? Math.min(1, s.t / k.tell) : 0, hot = on || s.state === 'strike' && s.aim; U.round.visible = !!hot && s.aim.shape !== 'line'; U.long.visible = !!hot && s.aim.shape === 'line'; const fillK = s.state === 'strike' ? 1 : q;
    if (U.round.visible) { U.round.position.set(s.aim.x, 0, s.aim.z); U.base.scale.setScalar(s.aim.r); U.edge.scale.setScalar(s.aim.r); U.fill.scale.setScalar(Math.max(0.01, s.aim.r * fillK)); }
    if (U.long.visible) { const dx = s.aim.to.x - s.aim.x, dz = s.aim.to.z - s.aim.z, L = Math.hypot(dx, dz) + s.aim.r; U.long.position.set(s.aim.x, 0, s.aim.z); U.long.rotation.y = -Math.atan2(dz, dx); U.lane.scale.set(L, 1, s.aim.r * 2); U.run.scale.set(Math.max(0.01, L * fillK), 1, s.aim.r * 2); for (const [e, side] of [[U.a, 1], [U.b, -1]]) { e.scale.set(L, 1, 0.06); e.position.z = side * s.aim.r; } }
    // 숨을 고르는 동안은 발밑에 금빛 고리(지금 비출 때), 방울이 닿을 때는 몸 둘레로 좁아지는 고리
    const now = ringTime(m, s), rest = s.state === 'dazed'; U.bell.visible = now || rest; if (U.bell.visible) { U.bell.position.set(s.x, 0.012, s.z); U.bell.scale.setScalar(k.size + 0.45 + (now ? (k.tell - s.t) * 2.2 : calm ? 0 : Math.sin(t * 8) * 0.06)); U.bell.material.opacity = rest ? 1 - s.t / k.rest * 0.65 : 1; U.bell.material.color.setHex(rest ? GOLD : 0xffffff); }
  }

  // ---- 빛과 티끌 ----
  const fan = new THREE.Mesh(new THREE.CircleGeometry(1, 30, 0, 1), flatMat(0xffe6a0, 0)); fan.position.y = 0.04; fan.visible = false; scene.add(fan); let fanK = 0, waveK = 0, hurtK = 0, shakeK = 0;
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), flatMat(0xfff3c0, 0)); wave.rotation.x = -Math.PI / 2; wave.position.y = 0.06; wave.visible = false; scene.add(wave);
  function shineAt(level) { const half = GEAR.lamp.half[level], r = GEAR.lamp.reach[level]; fan.geometry.dispose(); fan.geometry = new THREE.CircleGeometry(r, 30, Math.PI / 2 - half, half * 2); fan.geometry.rotateX(-Math.PI / 2); fan.geometry.rotateY(Math.PI); fanK = 1; }
  function ringAt() { waveK = 1; }
  const MOTES = 60, motes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.075), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 }), MOTES), grains = Array.from({ length: MOTES }, () => ({ t: 9, life: 1 })); motes.frustumCulled = false; scene.add(motes); let next = 0; const tone = new THREE.Color(); for (let i = 0; i < MOTES; i++) motes.setColorAt(i, tone.setHex(0xffffff));
  const clearMotes = () => { for (const g of grains) g.t = 9; };
  function burst(x, y, z, color, n = 10, up = 1) { if (calm) n = Math.min(n, 5); for (let i = 0; i < n; i++) { const g = grains[next], a = i / n * 6.28 + Math.random(), v = calm ? 0.3 : 0.8 + Math.random() * 1.4; Object.assign(g, { t: 0, life: 0.7 + Math.random() * 0.5, x, y, z, vx: Math.sin(a) * v, vy: (0.6 + Math.random() * 1.3) * up, vz: Math.cos(a) * v }); motes.setColorAt(next, tone.setHex(color)); next = (next + 1) % MOTES; } motes.instanceColor.needsUpdate = true; }
  function drawMotes(dt) { grains.forEach((g, i) => { g.t += dt; const k = g.t < g.life ? 1 - g.t / g.life : 0; if (k) { g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.vy -= 1.1 * dt; } motes.setMatrixAt(i, m4.compose(v0.set(g.x || 0, g.y || 0, g.z || 0), q0, v1.setScalar(k || 0.0001))); }); motes.instanceMatrix.needsUpdate = true; }

  // ---- 카메라 ----
  let viewW = 1, viewH = 1, halfW = 5, halfH = 8, last = performance.now(), time = 0, raf = 0, meet = null; const onFrame = new Set();
  // 나와 가장 가까운 그늘이 함께 보이는 가운데. 빈터 밖은 많이 보이지 않게 가둔다
  function focusOn(now = false) {
    const near = meet?.foes.filter((f) => !f.done).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0], x = near ? (me.x * 1.15 + near.x * 0.85) / 2 : me.x, z = near ? (me.z + near.z) / 2 : me.z, mx = Math.max(0, FIELD + 0.7 - halfW), mz = Math.max(0, FIELD + 1 - halfH / 0.76);
    aim.set(THREE.MathUtils.clamp(x, -mx, mx), 0.6, THREE.MathUtils.clamp(z, -mz, mz)); if (now) focus.copy(aim);
  }
  function aimCamera(sx = 0, sy = 0) { camera.position.set(focus.x + sx, focus.y + 18 + sy, focus.z + 15.4); camera.lookAt(focus.x + sx, focus.y + sy, focus.z); camera.updateMatrixWorld(); }
  function resize() { const r = canvas.getBoundingClientRect(); viewW = Math.max(1, r.width); viewH = Math.max(1, r.height); const aspect = viewW / viewH; halfH = Math.max(4.6, 4.7 / aspect); halfW = halfH * aspect; renderer.setSize(viewW, viewH, false); Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH }); camera.updateProjectionMatrix(); if (where !== null) focusOn(true); aimCamera(); }
  const observer = new ResizeObserver(resize); observer.observe(canvas);

  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3();
  function point(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) * r.width / 2, y: r.top + (1 - v.y) * r.height / 2 }; }
  // 누른 채 끌 때 가리키는 바닥(그늘이나 길은 보지 않는다)
  function groundAt(cx, cy) { const r = canvas.getBoundingClientRect(); pointer.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2); ray.setFromCamera(pointer, camera); return ray.ray.intersectPlane(flat, spot) ? { x: spot.x, z: spot.z } : null; }
  // 누른 것: { foe } 또는 { key } 또는 { x, z }. 그늘은 움직이므로 화면에서 몸 가운데까지의 거리로 넉넉히 고른다
  function hit(cx, cy) {
    let best = null; for (const f of foes) { const s = meet?.foes.find((q) => q.no === f.no); if (!s || s.done) continue; const p = point(s.x, f.model.root.position.y + f.model.top * 0.45, s.z), d = Math.hypot(p.x - cx, p.y - cy), r = Math.max(26, (KINDS[s.id].size + 0.35) * viewW / halfW / 2); if (d < r && (!best || d < best.d)) best = { d, no: f.no }; } if (best) return { foe: best.no };
    const r = canvas.getBoundingClientRect(); pointer.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2); ray.setFromCamera(pointer, camera); place.updateMatrixWorld(); for (const t of targets) t.visible = true; const found = ray.intersectObjects(targets, false)[0]; for (const t of targets) t.visible = false;
    if (found) return { key: found.object.userData.key }; return ray.ray.intersectPlane(flat, spot) ? { x: spot.x, z: spot.z } : null;
  }

  function draw(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; time += dt; for (const fn of onFrame) fn(dt);
    if (where !== null && meet) {
      const s = meet.self, acting = s.act === 'shine' && meet.time - s.actAt < 0.45 ? 1 : 0; hurtK = Math.max(0, hurtK - dt * 1.6); shakeK = Math.max(0, shakeK - dt * 4); pose(me, s.x, s.z, s.face, dt, { hold: acting, light: true, hurt: hurtK }); character.figure.visible = !(s.safe > 0 && !calm && !meet.over && Math.sin(time * 34) > 0.35);
      if (pal && meet.friend) { const c = meet.friend, f = meet.time - c.at < 0.6 ? meet.foes.find((q) => q.no === c.to) : null; // 도운 그늘을 본다. 불씨를 돌볼 때는 나를 본다
        pose(pal, c.x, c.z, f ? Math.atan2(f.x - c.x, f.z - c.z) : Math.atan2(s.x - c.x, s.z - c.z), dt); }
      for (const f of foes) drawFoe(f, meet.foes.find((q) => q.no === f.no), meet, dt, time);
      fanK = Math.max(0, fanK - dt * 2.4); fan.visible = fanK > 0; if (fan.visible) { fan.position.set(s.x, 0.04, s.z); fan.rotation.y = s.face; fan.material.opacity = fanK * 0.85; } waveK = Math.max(0, waveK - dt * 2.4); wave.visible = waveK > 0; if (wave.visible) { wave.position.set(s.x, 0.06, s.z); wave.scale.setScalar(calm ? GEAR.bell.reach : GEAR.bell.reach * (1 - waveK * waveK)); wave.material.opacity = waveK * 0.8; }
      lamp.position.set(s.x + Math.sin(s.face) * 0.5, 1.5, s.z + Math.cos(s.face) * 0.5); lamp.intensity = (8 + fanK * 22) * (1 - hurtK * 0.6) + (calm ? 0 : Math.sin(time * 9) * 0.4); if (!calm) drawFlies(time); drawMotes(dt);
      focusOn(); focus.lerp(aim, calm ? 1 : 1 - Math.exp(-4.5 * dt)); aimCamera(calm ? 0 : Math.sin(time * 61) * 0.16 * shakeK, calm ? 0 : Math.cos(time * 53) * 0.12 * shakeK); scene.updateMatrixWorld(); shadow.frame(dt); renderer.render(scene, camera); while (old.length) clear(old.pop());
    }
    raf = requestAnimationFrame(draw);
  }
  resize(); raf = requestAnimationFrame(draw);
  return {
    character, setPlace, setFriend, setLantern, hit, groundAt, point, burst, shineAt, ringAt, hurt() { hurtK = 1; shakeK = 1; }, bump(k = 0.4) { shakeK = Math.max(shakeK, k); }, flash(no) { const f = foes.find((q) => q.no === no); if (f) f.flash = 1; }, topOf: (no) => foes.find((q) => q.no === no)?.model.top || 1,
    setMeet(m) { meet = m; me.x = m.self.x; me.z = m.self.z; me.face = m.self.face; if (pal && m.friend) { pal.x = m.friend.x; pal.z = m.friend.z; } setFoes(m); focusOn(true); aimCamera(); }, onFrame: (fn) => onFrame.add(fn), get exits() { return exits; }, get where() { return where; }, get calls() { return renderer.info.render; }, get shadows() { return shadow.counts; }, get geometries() { return renderer.info.memory.geometries; }, dispose() { cancelAnimationFrame(raf); observer.disconnect(); renderer.dispose(); },
  };
}
