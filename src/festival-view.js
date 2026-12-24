// 계절 잔치의 그림(2026-12-24, 19단계): 광장 둘레의 등불 줄과 주인공 앞의 북. 규칙은 festival.js 에 있다.
// 기둥은 네 화단 가운데에 서므로 걷는 데 걸리지 않는다. 잔치를 연 계절에만 보이고, 멀면 감춘다(그리기 수의 한도, test/render-budget.mjs)
import * as THREE from './three.js';
import { FACILITIES } from './village-life-rules.js';
import { FLOWERBEDS } from './commons.js';
import { LAMPS } from './festival.js';
import { at, bake, box, cyl, solid } from './market-model.js';

const TOP = 3.25, SAG = 0.42, OFF = 0xb9ae98;
const LIT = Object.freeze({ spring: 0xffc2cf, summer: 0xbdf0ea, autumn: 0xffd36b, winter: 0xffe9b0 });
const GLOW = Object.freeze({ dawn: 0.4, day: 0.22, dusk: 0.6, night: 0.85 });
// 등불의 자리: 화단 넷(서북, 서남, 동북, 동남)을 잇는 서쪽, 북쪽, 동쪽 줄에 넷씩. 연주대에 가까운 것부터 켜진다
const bed = (east, south) => FLOWERBEDS.find(([x, z]) => (x > 12) === east && (z > -26) === south);
const LINES = [[bed(false, false), bed(true, false)], [bed(false, false), bed(false, true)], [bed(true, false), bed(true, true)]];
const along = ([a, b], t) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, TOP - SAG * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t);
const { stage } = FACILITIES;
export const LAMP_SPOTS = Object.freeze(LINES.flatMap((line) => Array.from({ length: LAMPS / 3 }, (_, i) => along(line, (i + 0.5) / (LAMPS / 3))))
  .sort((a, b) => Math.hypot(a.x - stage.x, a.z - stage.z) - Math.hypot(b.x - stage.x, b.z - stage.z)));

export function createFestivalView(parent, calm = false) {
  const root = new THREE.Group(); root.name = 'Festival'; root.visible = false; parent.add(root);
  const fixed = new THREE.Group();
  for (const [x, z] of FLOWERBEDS) fixed.add(at(cyl(0.05, 0.075, TOP + 0.1, 6, 0x8a5a2e), x, TOP / 2, z), at(cyl(0.02, 0.1, 0.16, 5, 0xd6a545), x, TOP + 0.12, z));
  // 비 오는 밤의 광장은 삼각형 한도에 가깝다. 줄은 세모난 관, 등불의 위아래 테는 납작한 상자로 짓는다
  const up = new THREE.Vector3(0, 1, 0);
  for (const line of LINES) for (let i = 0; i < 8; i++) { const a = along(line, i / 8), b = along(line, (i + 1) / 8), rope = solid(new THREE.CylinderGeometry(0.02, 0.02, a.distanceTo(b) + 0.02, 3, 1, true), 0x6b4a2c); rope.position.copy(a).add(b).multiplyScalar(0.5); rope.quaternion.setFromUnitVectors(up, b.sub(a).normalize()); fixed.add(rope); }
  for (const p of LAMP_SPOTS) fixed.add(at(box(0.17, 0.16, 0.17, 0x6b4527), p.x, p.y - 0.09, p.z), at(box(0.15, 0.05, 0.15, 0x6b4527), p.x, p.y - 0.57, p.z));
  const frame = bake(fixed); frame.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); root.add(frame);
  const paper = new THREE.SphereGeometry(0.235, 8, 5); paper.scale(1, 0.88, 1);
  const lamps = new THREE.InstancedMesh(paper, new THREE.MeshBasicMaterial({ color: 0xffffff }), LAMPS), m = new THREE.Matrix4(), color = new THREE.Color(); lamps.name = 'FestivalLamps'; lamps.frustumCulled = false;
  LAMP_SPOTS.forEach((p, i) => { lamps.setMatrixAt(i, m.makeTranslation(p.x, p.y - 0.36, p.z)); lamps.setColorAt(i, color.setHex(OFF)); }); root.add(lamps);
  // 켜진 등불의 빛무리. 점으로 그려 삼각형이 늘지 않는다. 낮에는 옅고 밤에 밝다
  const picture = document.createElement('canvas'); picture.width = picture.height = 64;
  const ctx = picture.getContext('2d'), halo = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); halo.addColorStop(0, 'rgba(255,214,130,1)'); halo.addColorStop(0.35, 'rgba(255,196,96,0.42)'); halo.addColorStop(1, 'rgba(255,186,80,0)'); ctx.fillStyle = halo; ctx.fillRect(0, 0, 64, 64);
  const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.Float32BufferAttribute(LAMP_SPOTS.flatMap((p) => [p.x, p.y - 0.36, p.z]), 3)); dots.setDrawRange(0, 0);
  const glow = new THREE.Points(dots, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(picture), size: 40, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.name = 'FestivalGlow'; glow.frustumCulled = false; root.add(glow);
  // 북: 가죽 면, 통, 테. 잔치를 여는 동안에만 주인공 앞에 놓인다
  const parts = new THREE.Group(); parts.add(at(cyl(0.34, 0.26, 0.5, 14, 0xa8562f), 0, 0.25, 0), at(cyl(0.355, 0.355, 0.06, 14, 0x6b3a1f), 0, 0.47, 0), at(cyl(0.29, 0.275, 0.05, 14, 0x6b3a1f), 0, 0.04, 0), at(cyl(0.32, 0.32, 0.02, 14, 0xf7ead0), 0, 0.51, 0));
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, cord = box(0.022, 0.42, 0.022, 0xf4dfae); cord.rotation.set(0.1, 0, i % 2 ? 0.16 : -0.16); const turn = new THREE.Group(); turn.rotation.y = a; turn.add(at(cord, 0, 0.25, 0.305)); parts.add(turn); }
  const drum = bake(parts); drum.name = 'FestivalDrum'; drum.visible = false; root.add(drum);
  let lit = 0, season = 'winter', on = false, beat = 9, drew = '';
  function tint() { const key = `${lit}|${season}`; if (key === drew) return; drew = key; for (let i = 0; i < LAMPS; i++) lamps.setColorAt(i, color.setHex(i < lit ? LIT[season] : OFF)); lamps.instanceColor.needsUpdate = true; dots.setDrawRange(0, lit); }
  return {
    root, drum,
    // 걸어 둔 등불. on 이 아니면 줄도 보이지 않는다
    set(next) { on = next.on; lit = next.lit; season = LIT[next.season] ? next.season : 'winter'; tint(); },
    placeDrum(p) { drum.visible = !!p; if (p) drum.position.set(p.x, 0, p.z); },
    hit() { beat = 0; },
    // who: 주인공의 자리(마당에 있을 때만). viewSize: 화면에 보이는 넓이. unit: 한 칸이 화면에서 몇 점인가. phase: 시간대
    update(dt, who, viewSize = 0, unit = 30, phase = 'day') {
      root.visible = on && !!who && Math.hypot(who.x - 12, who.z + 26) < Math.max(20, 14 + viewSize * 1.2);
      if (root.visible) { glow.material.size = Math.max(8, unit * 1.9); glow.material.opacity = GLOW[phase] ?? GLOW.day; }
      if (drum.visible && beat < 1) { beat += dt; const k = calm ? 0 : Math.max(0, 1 - beat * 6) * 0.14; drum.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6); }
    },
    get lit() { return on ? lit : 0; }, get shown() { return root.visible; },
  };
}
