// 한 해 돌아보기의 그림(2026-12-24, 21단계): 광장의 돌등과, 마무리 장면에서 떠오르는 종이 등불. 규칙은 year.js 에 있다.
// 돌등은 늘 서 있다. 한 해가 지나면 불이 들고, 돌아본 해마다 곁에 돌이 하나씩 쌓인다. 멀면 감춘다(그리기 수의 한도, test/render-budget.mjs)
import * as THREE from './three.js';
import { STONE_LAMP } from './commons.js';
import { LANTERNS_MAX } from './year.js';
import { at, bake, box, cyl } from './market-model.js';

const DARK = 0x8b8778, FIRE = 0xffc25e, STONES_MAX = 6;
const STONE = 0xb9b4a4, STONE_DARK = 0x9c9787;
// 떠오르는 등불 하나의 자리: 돌등 둘레에서 시작해 천천히 오르며 조금씩 흔들린다. 차례(i)로만 정하므로 늘 같다
export const RISE_TIME = 11, RISE_GAP = 0.38;
export function lanternAt(i, t) {
  const age = t - i * RISE_GAP; if (age < 0) return null;
  const k = Math.min(1, age / RISE_TIME), a = i * 2.399, r = 1.1 + (i % 7) * 0.62 + k * 1.6; // 황금각으로 흩는다
  return { x: STONE_LAMP.x + Math.cos(a) * r + Math.sin(age * 0.7 + i) * 0.16, y: 0.7 + k * (5.4 + (i % 5) * 0.8), z: STONE_LAMP.z + Math.sin(a) * r * 0.8 + Math.cos(age * 0.6 + i) * 0.16, grow: Math.min(1, age / 0.8) };
}

export function createYearView(parent, calm = false) {
  const root = new THREE.Group(); root.name = 'StoneLamp'; root.position.set(STONE_LAMP.x, 0, STONE_LAMP.z); parent.add(root);
  const fixed = new THREE.Group();
  fixed.add(at(cyl(0.46, 0.5, 0.16, 8, STONE_DARK), 0, 0.08, 0), at(cyl(0.34, 0.42, 0.14, 8, STONE), 0, 0.23, 0), at(cyl(0.14, 0.19, 0.62, 8, STONE), 0, 0.6, 0), at(cyl(0.36, 0.24, 0.14, 8, STONE), 0, 0.97, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fixed.add(at(box(0.08, 0.4, 0.08, STONE), x * 0.2, 1.23, z * 0.2));
  fixed.add(at(cyl(0.24, 0.52, 0.2, 4, STONE_DARK), 0, 1.52, 0), at(cyl(0.08, 0.13, 0.12, 6, STONE), 0, 1.67, 0), at(cyl(0.01, 0.09, 0.14, 6, STONE), 0, 1.8, 0));
  fixed.children.at(-3).rotation.y = Math.PI / 4; root.add(bake(fixed));
  const paper = new THREE.MeshBasicMaterial({ color: DARK }), light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), paper); light.position.y = 1.23; light.name = 'StoneLampLight'; root.add(light);
  // 돌아본 해마다 하나씩 쌓인 돌. 아래가 크고 위가 작다
  const stones = new THREE.Group(); let y = 0; for (let i = 0; i < STONES_MAX; i++) { const r = 0.17 - i * 0.018, stone = cyl(r * 0.86, r, 0.11, 7, i % 2 ? STONE_DARK : 0xc9c3b0); stone.position.set(0.62 + (i % 2) * 0.02, y + 0.055, 0.34); stone.rotation.y = i; stone.visible = false; stones.add(stone); y += 0.11; } root.add(stones);
  // 빛무리. 점으로 그려 삼각형이 늘지 않는다
  const picture = document.createElement('canvas'); picture.width = picture.height = 64;
  const ctx = picture.getContext('2d'), halo = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); halo.addColorStop(0, 'rgba(255,214,130,1)'); halo.addColorStop(0.35, 'rgba(255,196,96,0.42)'); halo.addColorStop(1, 'rgba(255,186,80,0)'); ctx.fillStyle = halo; ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(picture), glowOf = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ map, size: 40, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); p.frustumCulled = false; return p; };
  const glow = glowOf(1); glow.position.y = 1.23; glow.visible = false; root.add(glow);
  // 떠오르는 등불
  const shape = new THREE.CylinderGeometry(0.17, 0.12, 0.3, 7), rising = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color: 0xffd98c }), LANTERNS_MAX), halos = glowOf(LANTERNS_MAX), m = new THREE.Matrix4(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), spot = new THREE.Vector3();
  rising.name = 'YearLanterns'; rising.frustumCulled = false; rising.count = 0; rising.visible = halos.visible = false; halos.material.opacity = 0.75; parent.add(rising, halos);
  let state = 'dark', years = 0, count = 0, t = 0, clock = 0;
  function place() {
    const spots = halos.geometry.attributes.position; let n = 0;
    for (let i = 0; i < count; i++) { const p = lanternAt(i, calm ? RISE_GAP * count + RISE_TIME * 0.55 : t); if (!p) break; m.compose(spot.set(p.x, p.y, p.z), turn, size.setScalar(p.grow)); rising.setMatrixAt(i, m); spots.setXYZ(i, p.x, p.y, p.z); n++; }
    rising.count = n; rising.instanceMatrix.needsUpdate = true; spots.needsUpdate = true; halos.geometry.setDrawRange(0, n);
  }
  return {
    root,
    // state: 'dark'(아직), 'ready'(돌아볼 해가 있다. 불빛이 숨 쉰다), 'lit'(돌아보았다). years: 돌아본 해의 수
    set(next) { state = next.state; years = next.years; paper.color.setHex(state === 'dark' ? DARK : FIRE); glow.visible = state !== 'dark'; stones.children.forEach((s, i) => { s.visible = i < years; }); },
    // 마무리 장면의 등불 n개를 띄운다. 0이면 거둔다
    rise(n) { count = Math.min(LANTERNS_MAX, n); t = 0; rising.visible = halos.visible = count > 0; if (count) place(); },
    // unit: 한 칸이 화면에서 몇 점인가
    update(dt, who, viewSize = 0, unit = 30) {
      root.visible = !!who && Math.hypot(who.x - STONE_LAMP.x, who.z - STONE_LAMP.z) < Math.max(20, 12 + viewSize * 1.2);
      clock += dt;
      if (glow.visible) { const breath = state === 'ready' && !calm ? 0.5 + 0.5 * Math.sin(clock * 2.2) : 0.5; glow.material.size = Math.max(10, unit * (2 + breath * 0.9)); glow.material.opacity = 0.45 + breath * 0.4; }
      if (count) { t += dt; halos.material.size = Math.max(8, unit * 1.3); if (!calm) place(); }
    },
    get state() { return state; }, get years() { return years; }, get lanterns() { return rising.count; },
  };
}
