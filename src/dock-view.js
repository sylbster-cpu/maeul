// 바닷가의 나루, 매여 있는 배, 돌단의 그림(2026-12-24, 17단계). 자리는 dock.js 에 있다. 멀면 감춘다(그리기 수의 한도, test/render-budget.mjs)
// 누르는 자리: userData.special = 'life:dock:boat' | 'life:dock:shelf'
import * as THREE from './three.js';
import { DOCK } from './dock.js';
import { bake } from './market-model.js';
import { buildBoat, buildPier, buildShelf, buildFind, SHELF_SPOTS } from './isle-model.js';
import { FIND_ORDER } from './isle.js';
import { seasonMark } from './season.js';

const PICK = 0xfff2c4;
export function createDockView(parent, calm = false) {
  const root = new THREE.Group(); root.name = 'Dock'; root.visible = false; parent.add(root);
  const fixed = new THREE.Group(), pier = buildPier(DOCK.pier.len), shelf = buildShelf(); pier.position.set(DOCK.pier.x, 0, DOCK.pier.z); shelf.position.set(DOCK.shelf.x, 0, DOCK.shelf.z); fixed.add(pier, shelf);
  const still = bake(fixed); still.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); root.add(still);
  const boat = buildBoat(); boat.position.set(DOCK.boat.x, 0, DOCK.boat.z); boat.rotation.y = -Math.PI / 2 + 0.1; root.add(boat);
  const left = new THREE.Group(); left.position.copy(shelf.position); root.add(left);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 28), new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; root.add(ring);
  const hidden = new THREE.MeshBasicMaterial({ visible: false }), target = (key, geo, x, y, z) => { const g = new THREE.Group(), m = new THREE.Mesh(geo, hidden); g.name = 'DockTarget'; g.userData.special = `life:dock:${key}`; g.visible = false; m.position.y = y; g.position.set(x, 0, z); g.add(m); parent.add(g); return g; };
  // 배는 몸통과 나루 상판의 낮은 상자, 돛의 좁은 상자로 나눈다. 큰 상자 하나로 두면 그 앞 모래를 눌러도 배가 골라진다
  const boatTarget = target('boat', new THREE.BoxGeometry(3.3, 0.7, 3.2), DOCK.boat.x + 0.6, 0.35, DOCK.boat.z + 0.4), mast = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.7, 1.7), hidden); mast.position.set(-0.6, 1.3, -0.4); boatTarget.add(mast);
  const targets = [boatTarget, target('shelf', new THREE.BoxGeometry(3.1, 1.6, 1.6), DOCK.shelf.x, 0.7, DOCK.shelf.z)];
  let shown = '';
  return {
    root, targets,
    setSeason(season) { ring.material.color.setHex(seasonMark('pick', PICK, season)); },
    // 돌단에 올려 둔 것들
    setLeft(ids) {
      const key = ids.join(); if (key === shown) return; shown = key;
      for (const m of [...left.children]) { m.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); left.remove(m); }
      if (!ids.length) return;
      const all = new THREE.Group(); for (const id of ids) { const [x, y, z] = SHELF_SPOTS[FIND_ORDER.indexOf(id)], f = buildFind(id); f.scale.setScalar(1.25); f.position.set(x, y, z); all.add(f); } left.add(bake(all));
    },
    select(key) { ring.visible = !!key; if (key) { const { stand } = DOCK[key]; ring.position.set(stand.x, 0.02, stand.z); } },
    // who: 주인공의 자리(마당에 있을 때만). viewSize: 화면에 보이는 넓이. 감춘 것은 눌리지 않게 누르는 자리도 함께 끈다
    update(t, who, viewSize = 0) {
      const on = !!who && Math.hypot(who.x - DOCK.pier.x, who.z - 30) < Math.max(15, 8 + viewSize * 1.2); if (on !== root.visible) { root.visible = on; for (const g of targets) g.visible = on; }
      if (on && !calm) { boat.position.y = Math.sin(t * 1.3) * 0.04; boat.rotation.x = Math.sin(t * 1.1) * 0.025; boat.rotation.z = Math.sin(t * 0.9 + 1) * 0.03; }
    },
    get left() { return shown ? shown.split(',') : []; },
  };
}
