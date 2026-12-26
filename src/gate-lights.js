// 입구의 등불 한 쌍(2026-12-26). 자리와 밝기의 규칙은 gates.js 에 있다. 멀면 감춘다(그리기 수의 한도)
import * as THREE from './three.js';
import { bake } from './market-model.js';
import { GATES, gateGlow } from './gates.js';

const WOOD = 0x7a5232, ROOF = 0x9b5038, MOTES = 9, BIG = 1.18;
const part = (geo, color, x, y, z, rz = 0) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.92 })); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; return m; };
// 기둥, 안쪽으로 내민 팔, 등갓. 등불은 (0.34, 1.56)에 매달린다
function post(x, z, turn) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn;
  g.add(part(new THREE.CylinderGeometry(0.16, 0.2, 0.16, 8), 0xa8a293, 0, 0.08, 0), part(new THREE.CylinderGeometry(0.065, 0.085, 1.95, 7), WOOD, 0, 1.0, 0), part(new THREE.CylinderGeometry(0.04, 0.045, 0.52, 6), WOOD, 0.18, 1.9, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 5), WOOD, 0.13, 1.74, 0, -0.85));
  g.add(part(new THREE.CylinderGeometry(0.03, 0.16, 0.11, 8), ROOF, 0.34, 1.82, 0), part(new THREE.CylinderGeometry(0.15, 0.1, 0.06, 8), WOOD, 0.34, 1.36, 0));
  g.scale.setScalar(BIG); return g;
}
// 땅에 번지는 둥근 빛
function halo(white = false) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  if (white) { g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { g.addColorStop(0, 'rgba(255,214,120,0.95)'); g.addColorStop(0.45, 'rgba(255,200,96,0.45)'); g.addColorStop(1, 'rgba(255,190,80,0)'); } x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createGateLights(parent, calm = false) {
  const map = halo(), dot = halo(true), dim = new THREE.Color(0xf2b850), lit = new THREE.Color(0xfff0b8);
  const gates = GATES.map((gate) => {
    const root = new THREE.Group(); root.name = 'GateLights'; root.visible = false; parent.add(root);
    const wood = new THREE.Group(), glass = [], glow = [];
    gate.lamps.forEach(([x, z], i) => {
      const [ox, oz] = gate.lamps[1 - i], turn = gate.turn ?? Math.atan2(-(oz - z), ox - x); wood.add(post(x, z, turn));
      const lx = x + Math.cos(turn) * 0.34 * BIG, lz = z - Math.sin(turn) * 0.34 * BIG; glass.push(new THREE.SphereGeometry(0.235, 12, 9).scale(1, 1.1, 1).translate(lx, 1.56 * BIG, lz)); glow.push(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2).translate(lx, 0, lz));
    });
    const join = (list) => { const pos = [], uv = [], idx = []; let base = 0; for (const g of list) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); idx.push(...[...g.index.array].map((i) => i + base)); base += g.attributes.position.count; g.dispose(); } const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx); return out; };
    root.add(bake(wood));
    const lamp = new THREE.Mesh(join(glass), new THREE.MeshBasicMaterial({ color: dim })), pool = new THREE.Mesh(join(glow), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.4, blending: THREE.AdditiveBlending })); pool.position.y = 0.03; root.add(lamp, pool);
    // 가까이 가면 안쪽에서 작은 빛이 흘러나온다
    let motes = null;
    if (!calm) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MOTES * 3), 3)); motes = new THREE.Points(g, new THREE.PointsMaterial({ color: gate.mote, map: dot, size: 9, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false })); motes.frustumCulled = false; motes.visible = false; root.add(motes); }
    return { gate, root, lamp, pool, motes, k: -1 };
  });
  let last = 0;
  return {
    gates,
    // who: 주인공의 자리(마당에 있을 때만). sight: 화면에 들어오는 거리(gates.js gateSight)
    update(t, who, sight = 16) {
      const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
      for (const g of gates) {
        const [ax, az] = g.gate.at, on = !!who && Math.hypot(who.x - ax, who.z - az) < sight; if (on !== g.root.visible) g.root.visible = on; if (!on) continue;
        const want = gateGlow(g.gate, who), k = g.k < 0 ? want : g.k + (want - g.k) * Math.min(1, dt * 5);
        if (Math.abs(k - g.k) > 0.002) { g.k = k; g.lamp.material.color.copy(dim).lerp(lit, k); g.pool.material.opacity = 0.35 + k * 0.5; }
        if (!g.motes) continue; const shown = k > 0.05; if (shown !== g.motes.visible) g.motes.visible = shown; if (!shown) continue;
        const p = g.motes.geometry.attributes.position, sx = Math.sin(g.gate.face), sz = Math.cos(g.gate.face); g.motes.material.opacity = 0.85 * k;
        for (let i = 0; i < MOTES; i++) { const q = (t * 0.16 + i / MOTES) % 1, side = Math.sin(i * 2.4) * 0.85 + Math.sin(t * 0.9 + i * 1.7) * 0.25, out = 0.6 - q * 3.4; p.setXYZ(i, ax + sx * out + sz * side, 0.45 + (i % 4) * 0.35 + Math.sin(t * 1.3 + i) * 0.14, az + sz * out - sx * side); } p.needsUpdate = true;
      }
    },
  };
}
