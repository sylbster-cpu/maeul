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
export const createThicketView = (parent, calm = false) => createGateView(parent, calm, { spot: THICKET, name: 'Thicket', key: 'life:thicket', leaf: 0x4d7a58, dusk: true });
export const createDeepwoodView = (parent, calm = false) => createGateView(parent, calm, { spot: DEEPWOOD, name: 'Deepwood', key: 'life:deepwood', leaf: 0x6f9f52 });
// dusk: 버섯이 빛나고 안쪽에서 눈이 깜박인다(그늘숲)
function createGateView(parent, calm, { spot, name, key, leaf, dusk = false }) {
  const root = new THREE.Group(); root.name = name; root.visible = false; root.position.set(spot.x, 0, spot.z); parent.add(root);
  let gate = null; const stones = new THREE.Group(); for (let i = 0; i < 6; i++) { const m = rock(0.27, 0xb9b29c, 1.25, 0.16, 0.85, i); m.position.set((i % 2 - 0.5) * 0.45, 0.01, 2.9 - i * 0.55); stones.add(m); } root.add(bake(stones)); stones.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  const dark = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: dusk ? 0x14241f : 0x2f4a2c, transparent: true, opacity: dusk ? 0.86 : 0.7 })); dark.scale.set(0.98, 1.9, 1); dark.position.set(0, 0.25, -0.12); root.add(dark);
  // 안쪽에서 깜박이는 눈 둘. 무섭지 않게 이따금만 보인다
  const eyes = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0a8 })); m.scale.y = 1.3; m.position.set(s * 0.1, 0.85, -0.02); eyes.add(m); } eyes.visible = dusk && calm; root.add(eyes);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 28), new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(spot.stand.x - spot.x, 0.02, spot.stand.z - spot.z); ring.visible = false; root.add(ring);
  const target = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.6, 0.9), new THREE.MeshBasicMaterial({ visible: false })); target.name = `${name}Target`; target.userData.special = key; target.visible = false; box.position.y = 1.3; target.position.copy(root.position); target.add(box); parent.add(target);
  function setSeason(season) {
    ring.material.color.setHex(seasonMark('pick', PICK, season)); if (gate) { gate.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); gate.removeFromParent(); }
    gate = bake(buildGate(seasonColor('grass', leaf, season), dusk)); gate.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); root.add(gate);
  }
  setSeason('summer');
  return {
    root, target, setSeason, select(on) { ring.visible = !!on; },
    update(t, who, viewSize = 0) { const on = !!who && Math.hypot(who.x - spot.x, who.z - spot.z) < Math.max(14, 7 + viewSize * 1.1); if (on !== root.visible) root.visible = target.visible = on; if (on && dusk && !calm) eyes.visible = t % 5.5 > 2.6 && t % 5.5 < 4.4 && !(t % 5.5 > 3.4 && t % 5.5 < 3.52); },
  };
}
