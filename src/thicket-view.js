// 숲 어귀(2026-12-24, 18단계)와 깊은 숲 어귀(2026-12-26)의 그림: 두 나무가 굽어 만든 문과 그 안의 어둑한 길. 자리는 thicket.js, deepwood.js 에 있다. 멀면 감춘다(그리기 수의 한도)
// 누르는 자리: userData.special = 'life:thicket', 'life:deepwood'
import * as THREE from './three.js';
import { THICKET } from './thicket.js';
import { DEEPWOOD } from './deepwood.js';
import { bake } from './market-model.js';
import { rock } from './isle-model.js';
import { buildGate } from './wood-model.js';
import { seasonColor, seasonMark } from './season.js';

const PICK = 0xfff2c4;
// 문 안으로 엿보이는 곳(2026-12-26). 그늘숲은 보랏빛 어둠과 푸른 반딧불, 깊은 숲은 나무 사이로 드는 햇살이다(계절을 따른다)
const WOODS = { summer: ['#7fa04c', '#fbf0b0', '#cfd67e', '#6d8a45', '#93a35c', '#5d6b3a', '#d9b983'], autumn: ['#b9853a', '#fdeab0', '#e8bd6a', '#a0713a', '#b98a4a', '#6f4f2e', '#dcb27c'], winter: ['#a9bccb', '#f7f9f6', '#dbe6ec', '#b4c4cf', '#a3b0b8', '#66717a', '#f1f4f4'], spring: ['#9dbb62', '#fff3c4', '#e3dc9a', '#83a050', '#a7b06c', '#66743f', '#dfc18f'] };
function inside(dusk, season = 'summer') {
  const [top, sun, low, end, far1, near1, way] = WOODS[season] || WOODS.summer;
  const c = document.createElement('canvas'), w = c.width = 128, h = c.height = 256, x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of dusk ? [[0, '#241b45'], [0.5, '#54418f'], [0.72, '#3a2f6b'], [1, '#1b1a33']] : [[0, top], [0.42, sun], [0.66, low], [1, end]]) g.addColorStop(at, color); x.fillStyle = g; x.fillRect(0, 0, w, h);
  if (!dusk) { x.fillStyle = 'rgba(255,252,214,0.55)'; for (const [a, b] of [[14, 20], [50, 16], [84, 22]]) { x.beginPath(); x.moveTo(a + 26, 0); x.lineTo(a + 26 + b, 0); x.lineTo(a + b * 0.8 - 8, h); x.lineTo(a - 26, h); x.fill(); } }
  x.fillStyle = dusk ? '#8a78c9' : way; x.beginPath(); x.moveTo(24, h); x.quadraticCurveTo(70, 205, 58, 158); x.lineTo(68, 158); x.quadraticCurveTo(92, 205, 106, h); x.fill(); // 안쪽으로 굽어 드는 길
  for (const [a, b, far] of [[6, 13, 0], [30, 8, 1], [92, 8, 1], [108, 15, 0]]) { x.fillStyle = dusk ? (far ? '#3b2f6e' : '#1d1838') : far ? far1 : near1; x.fillRect(a, 0, b, h * (far ? 0.66 : 0.86)); }
  if (dusk) for (const [a, b, r] of [[46, 96, 4], [78, 74, 3], [60, 132, 3], [84, 150, 4], [40, 158, 3], [70, 108, 2]]) { const f = x.createRadialGradient(a, b, 0, a, b, r * 3.4); f.addColorStop(0, '#e6fbff'); f.addColorStop(0.35, '#7fd8ff'); f.addColorStop(1, 'rgba(110,190,255,0)'); x.fillStyle = f; x.fillRect(a - r * 4, b - r * 4, r * 8, r * 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const createThicketView = (parent, calm = false) => createGateView(parent, calm, { spot: THICKET, name: 'Thicket', key: 'life:thicket', leaf: 0x4d7a58, dusk: true });
export const createDeepwoodView = (parent, calm = false) => createGateView(parent, calm, { spot: DEEPWOOD, name: 'Deepwood', key: 'life:deepwood', leaf: 0x6f9f52 });
// dusk: 버섯이 빛나고 안쪽에서 눈이 깜박인다(그늘숲)
function createGateView(parent, calm, { spot, name, key, leaf, dusk = false }) {
  const root = new THREE.Group(); root.name = name; root.visible = false; root.position.set(spot.x, 0, spot.z); parent.add(root);
  let gate = null; const stones = new THREE.Group(); for (let i = 0; i < 6; i++) { const m = rock(0.27, 0xb9b29c, 1.25, 0.16, 0.85, i); m.position.set((i % 2 - 0.5) * 0.45, 0.01, 2.9 - i * 0.55); stones.add(m); }
  // 깊은 숲 앞에는 짐승이 드나든 발자국이 있다(갈라진 두 발굽)
  if (!dusk) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.075, 8), new THREE.MeshStandardMaterial({ color: 0x5b452c, roughness: 1 })); m.scale.set(0.62, 1.25, 1); m.rotation.set(-Math.PI / 2, 0, s * 0.16); m.position.set(0.78 + (i % 2 ? 0.17 : -0.17) + s * 0.055 - i * 0.03, 0.018, 0.75 + i * 0.36); stones.add(m); }
  root.add(bake(stones)); stones.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  const dark = new THREE.Mesh(new THREE.CircleGeometry(1, 28), dusk ? new THREE.MeshBasicMaterial({ map: inside(true), transparent: true }) : new THREE.MeshLambertMaterial({ transparent: true, emissive: 0x4a4a4a })); // 햇살은 바깥의 빛을 따른다(밤과 비에는 어둡다)
  dark.scale.set(0.98, 1.9, 1); dark.position.set(0, 0.25, -0.12); root.add(dark);
  // 안쪽에서 깜박이는 눈 둘. 무섭지 않게 이따금만 보인다
  const eyes = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0a8 })); m.scale.y = 1.3; m.position.set(s * 0.1, 0.85, -0.02); eyes.add(m); } eyes.visible = dusk && calm; root.add(eyes);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 28), new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(spot.stand.x - spot.x, 0.02, spot.stand.z - spot.z); ring.visible = false; root.add(ring);
  const target = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.6, 0.9), new THREE.MeshBasicMaterial({ visible: false })); target.name = `${name}Target`; target.userData.special = key; target.visible = false; box.position.y = 1.3; target.position.copy(root.position); target.add(box); parent.add(target);
  function setSeason(season) {
    if (!dusk) { const m = dark.material; m.map?.dispose(); m.map = m.emissiveMap = inside(false, season); m.needsUpdate = true; }
    ring.material.color.setHex(seasonMark('pick', PICK, season)); if (gate) { gate.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); gate.removeFromParent(); }
    gate = bake(buildGate(seasonColor('grass', leaf, season), dusk)); gate.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); root.add(gate);
  }
  setSeason('summer');
  return {
    root, target, setSeason, select(on) { ring.visible = !!on; },
    update(t, who, sight = 16) { const on = !!who && Math.hypot(who.x - spot.x, who.z - spot.z) < sight; if (on !== root.visible) root.visible = target.visible = on; if (on && dusk && !calm) eyes.visible = t % 5.5 > 2.6 && t % 5.5 < 4.4 && !(t % 5.5 > 3.4 && t % 5.5 < 3.52); },
  };
}
