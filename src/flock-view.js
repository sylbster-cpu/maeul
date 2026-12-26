// 철마다 찾아오는 새의 그림과 움직임 (2026-12-26). 규칙은 src/flock.js.
// 앉아 있을 때는 한 마리가 그리기 한 번(정점 색상 한 묶음)이고, 나는 동안에만 날개 둘이 더해진다. 그림자를 드리우지 않는다.
// 움직임 줄이기를 켜면 나는 모습과 뛰는 움직임 없이 바로 사라지고 나타난다
import * as THREE from './three.js';
import { builder } from './insect-model.js';
import { phaseNow } from './daylight.js';
import { weatherNow } from './weather.js';
import { lifeSeasonNow } from './season.js';
import { FLOCK_MAX, FLY_TIME, LAND_TIME, flockOf, flockCount, flockSite, flockStep, newBird } from './flock.js';

const legs = (b, tint, gap, z, top, r) => { for (const k of [-1, 1]) { b.rod([k * gap, 0, z], [k * gap, top, z], r, tint); b.oval([k * gap, 0.006, z + r * 2.4], [r * 1.6, 0.006, r * 4], tint); } };
const eyes = (b, x, y, z, r) => { for (const k of [-1, 1]) b.oval([k * x, y, z], [r, r, r], 0x1c1917); };
// 새마다 앉은 몸(perch, 번호에 따라 자세가 다를 수 있다), 나는 몸(body), 왼쪽 날개(wing. 오른쪽은 뒤집어 쓴다), 크기, 날갯짓의 빠르기. +Z 가 머리 쪽이다
const BIRDS = {
  swallow: { size: 2.5, beat: 15, hop: 0.05, shoulder: [0.03, 0.02, 0.02],
    perch() { const b = builder(), ink = 0x34497d, cream = 0xf3e6d3; legs(b, 0x4a3b33, 0.02, 0.0, 0.05, 0.005); b.oval([0, 0.095, 0], [0.045, 0.047, 0.085], ink); b.oval([0, 0.083, 0.022], [0.038, 0.04, 0.065], cream);
      b.oval([0, 0.15, 0.07], [0.036, 0.035, 0.038], ink); b.oval([0, 0.135, 0.092], [0.024, 0.02, 0.02], 0xb8553a); b.rod([0, 0.146, 0.1], [0, 0.143, 0.125], 0.007, 0x2a2622); eyes(b, 0.027, 0.157, 0.087, 0.007);
      for (const k of [-1, 1]) { b.oval([k * 0.04, 0.1, -0.035], [0.014, 0.028, 0.105], 0x223052); b.rod([k * 0.012, 0.095, -0.08], [k * 0.034, 0.075, -0.2], 0.007, 0x223052); } return b.finish(); },
    body() { const b = builder(), ink = 0x34497d; b.oval([0, 0, 0], [0.042, 0.04, 0.095], ink); b.oval([0, -0.012, 0.015], [0.036, 0.034, 0.075], 0xf3e6d3); b.oval([0, 0.012, 0.1], [0.034, 0.032, 0.036], ink); b.oval([0, -0.004, 0.118], [0.022, 0.018, 0.018], 0xb8553a);
      for (const k of [-1, 1]) b.rod([k * 0.01, 0, -0.08], [k * 0.045, 0, -0.215], 0.007, 0x223052); return b.finish(); },
    wing() { const b = builder(); b.oval([0.075, 0, 0], [0.085, 0.007, 0.034], 0x34497d, 0.25); b.oval([0.175, 0, -0.045], [0.085, 0.006, 0.02], 0x223052, 0.6); return b.finish(); } },
  egret: { size: 1.7, beat: 5, hop: 0, shoulder: [0.05, 0.02, 0.02],
    perch() { const b = builder(), white = 0xfbfaf5, shade = 0xe6e6e2, leg = 0x3a3a38; legs(b, leg, 0.03, 0, 0.3, 0.009); b.oval([0, 0.36, -0.03], [0.075, 0.08, 0.15], white); b.oval([0, 0.35, -0.13], [0.05, 0.05, 0.1], shade);
      b.chain([[0, 0.38, 0.08], [0, 0.47, 0.13], [0, 0.56, 0.1], [0, 0.64, 0.11]], 0.024, white); b.oval([0, 0.665, 0.125], [0.032, 0.03, 0.045], white); b.rod([0, 0.662, 0.16], [0, 0.65, 0.265], 0.01, 0xe0a83a); eyes(b, 0.026, 0.672, 0.142, 0.007);
      b.rod([0, 0.68, 0.09], [0, 0.65, 0.0], 0.006, white); return b.finish(); },
    body() { const b = builder(), white = 0xfbfaf5; b.oval([0, 0, -0.02], [0.065, 0.06, 0.16], white); b.chain([[0, 0.02, 0.1], [0, 0.07, 0.17], [0, 0.05, 0.22]], 0.026, white); b.oval([0, 0.055, 0.25], [0.03, 0.028, 0.042], white); b.rod([0, 0.052, 0.285], [0, 0.045, 0.385], 0.01, 0xe0a83a);
      for (const k of [-1, 1]) b.rod([k * 0.02, -0.02, -0.14], [k * 0.02, -0.03, -0.4], 0.009, 0x3a3a38); return b.finish(); },
    wing() { const b = builder(); b.oval([0.15, 0, 0], [0.165, 0.012, 0.085], 0xfbfaf5, 0.1); b.oval([0.36, 0, -0.03], [0.14, 0.01, 0.065], 0xeeeeea, 0.3); return b.finish(); } },
  goose: { size: 1.75, beat: 6.5, hop: 0, shoulder: [0.06, 0.03, 0.02],
    perch(i) { const b = builder(), back = 0x8a7762, breast = 0xc9b79e, neck = 0x7b6957, graze = i > 0; legs(b, 0xe08a3c, 0.045, 0, 0.1, 0.012); b.oval([0, 0.19, -0.02], [0.105, 0.1, 0.19], back); b.oval([0, 0.17, 0.05], [0.09, 0.085, 0.13], breast); b.oval([0, 0.17, -0.18], [0.06, 0.05, 0.075], 0xf4f0e6); b.oval([0, 0.2, -0.24], [0.045, 0.02, 0.05], 0x5b4d40);
      for (const k of [-1, 1]) b.oval([k * 0.09, 0.205, -0.06], [0.025, 0.065, 0.16], 0x6f5e4c);
      // 첫째는 고개를 들어 둘레를 살피고 나머지는 풀을 뜯는다
      const path = graze ? [[0, 0.22, 0.13], [0, 0.23, 0.22], [0, 0.13, 0.28]] : [[0, 0.22, 0.13], [0, 0.34, 0.18], [0, 0.44, 0.18]], [hx, hy, hz] = graze ? [0, 0.09, 0.3] : [0, 0.47, 0.2];
      b.chain(path, 0.033, neck); b.oval([hx, hy, hz], [0.04, 0.038, 0.052], neck); b.rod([hx, hy - 0.004, hz + 0.035], graze ? [hx, hy - 0.06, hz + 0.075] : [hx, hy - 0.012, hz + 0.105], 0.015, 0xe08a3c); eyes(b, 0.034, hy + 0.012, hz + 0.02, 0.008); return b.finish(); },
    body() { const b = builder(), back = 0x8a7762; b.oval([0, 0, -0.03], [0.09, 0.08, 0.19], back); b.oval([0, -0.02, 0.04], [0.075, 0.066, 0.13], 0xc9b79e); b.oval([0, 0, -0.21], [0.05, 0.03, 0.06], 0xf4f0e6); b.chain([[0, 0.02, 0.13], [0, 0.03, 0.34]], 0.032, 0x7b6957); b.oval([0, 0.035, 0.37], [0.038, 0.036, 0.05], 0x7b6957); b.rod([0, 0.032, 0.405], [0, 0.026, 0.465], 0.014, 0xe08a3c); return b.finish(); },
    wing() { const b = builder(); b.oval([0.15, 0, 0], [0.17, 0.014, 0.085], 0x7d6b57, 0.08); b.oval([0.36, 0, -0.03], [0.14, 0.011, 0.058], 0x4f4338, 0.25); return b.finish(); } },
  tit: { size: 2.4, beat: 17, hop: 0.07, shoulder: [0.03, 0.02, 0.01],
    perch() { const b = builder(), cap = 0x26282c, back = 0x7f8f78, white = 0xf7f5ee; legs(b, 0x5a5450, 0.02, 0, 0.045, 0.005); b.oval([0, 0.092, 0], [0.05, 0.052, 0.07], back); b.oval([0, 0.083, 0.02], [0.044, 0.045, 0.056], white); b.oval([0, 0.078, 0.066], [0.01, 0.038, 0.012], cap);
      b.oval([0, 0.152, 0.045], [0.043, 0.04, 0.043], cap); for (const k of [-1, 1]) { b.oval([k * 0.028, 0.143, 0.058], [0.02, 0.018, 0.022], white); b.oval([k * 0.046, 0.095, -0.015], [0.012, 0.03, 0.06], 0x5f7388); }
      b.rod([0, 0.147, 0.082], [0, 0.144, 0.102], 0.007, 0x33302c); eyes(b, 0.032, 0.16, 0.073, 0.006); b.oval([0, 0.095, -0.105], [0.017, 0.01, 0.055], 0x4d5b6b); return b.finish(); },
    body() { const b = builder(); b.oval([0, 0, 0], [0.044, 0.043, 0.075], 0x7f8f78); b.oval([0, -0.012, 0.012], [0.038, 0.036, 0.06], 0xf7f5ee); b.oval([0, 0.014, 0.085], [0.038, 0.036, 0.038], 0x26282c); for (const k of [-1, 1]) b.oval([k * 0.026, 0.006, 0.096], [0.018, 0.015, 0.018], 0xf7f5ee); b.oval([0, 0, -0.115], [0.02, 0.008, 0.055], 0x4d5b6b); return b.finish(); },
    wing() { const b = builder(); b.oval([0.07, 0, 0], [0.075, 0.008, 0.042], 0x5f7388, 0.15); b.oval([0.14, 0, -0.018], [0.05, 0.006, 0.03], 0x4d5b6b, 0.35); return b.finish(); } },
};

const kstDay = () => { const fixed = globalThis.__when?.day; return Number.isFinite(fixed) ? fixed : Math.floor((Date.now() + 9 * 3600e3) / 86400e3); };
export function createFlock({ view, character, calm = false, random = Math.random, search = () => globalThis.location?.search || '', day = kstDay }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), shapes = {}, empty = new THREE.BufferGeometry();
  // 처음 오는 철에 한 번만 빚는다
  const shape = (id) => (shapes[id] ||= (() => { const k = BIRDS[id], perch = []; return { perch: (i) => (perch[id === 'goose' ? Math.min(1, i) : 0] ||= k.perch(i)), body: k.body(), wing: k.wing() }; })());
  const birds = Array.from({ length: FLOCK_MAX }, () => {
    const root = new THREE.Group(), part = () => { const m = new THREE.Mesh(empty, material); m.visible = false; m.castShadow = false; root.add(m); return m; };
    root.rotation.order = 'YXZ'; root.visible = false; view.outside.add(root);
    return { ...newBird(), root, perch: part(), body: part(), left: part(), right: part(), seed: random() * 6, face: 0, out: 0, x: 0, z: 0, hopT: random() * 3, hop: 0, dx: 0, dz: 0, fx: 0, fz: 0, from: new THREE.Vector3() };
  });
  const flock = { birds, alarm: null }; let now = null, count = 0, whenWait = 0, time = 0, flights = 0;
  const who = () => (character.place === 'yard' ? character.pos : null);
  const read = () => { const s = lifeSeasonNow(search()), f = flockOf(s); return f ? { season: s, id: f.id, site: flockSite(s, day()), count: flockCount(s, phaseNow(search()), weatherNow(search())) } : null; };
  const same = (a, b) => a?.season === b?.season && a?.site === b?.site;
  // 다른 철이나 다른 날의 자리로 옮긴다. 아무도 앉아 있거나 날고 있지 않을 때만 부른다
  function settle(next, first = false) {
    now = next; if (!now) return;
    const f = flockOf(now.season), made = shape(now.id), at = f.sites[now.site], p = who();
    const near = p ? Math.min(...at.map((s) => Math.hypot(s.x - p.x, s.z - p.z))) : Infinity;
    birds.forEach((b, i) => {
      const s = at[i]; if (!s) return;
      b.x = s.x; b.z = s.z; b.dx = b.dz = b.fx = b.fz = 0; b.face = random() * Math.PI * 2; b.perch.geometry = made.perch(i); b.body.geometry = made.body; b.left.geometry = b.right.geometry = made.wing;
      b.root.scale.setScalar(BIRDS[now.id].size); b.right.scale.x = -1;
      // 화면을 열 때 이미 와 있던 새는 앉은 채로 시작한다
      Object.assign(b, newBird(first && i < now.count && near > f.ways.flee + 1.5));
    });
  }
  const wings = (b, k, angle) => { const [x, y, z] = k.shoulder; b.left.position.set(x, y, z); b.right.position.set(-x, y, z); b.left.rotation.z = angle; b.right.rotation.z = -angle; };
  const show = (b, flying) => { b.root.visible = true; b.perch.visible = !flying; b.body.visible = b.left.visible = b.right.visible = flying; };
  function pose(b, i) {
    if (!now || b.state === 'away') { b.root.visible = false; return; }
    const k = BIRDS[now.id], x = b.x + b.dx, z = b.z + b.dz;
    if (b.state === 'jump') {
      if (calm) { b.root.visible = false; return; }
      // 주민의 반대쪽으로 비스듬히 치솟아 멀어지며 작아진다
      const t = Math.min(1, b.t / FLY_TIME), far = 8.5 * t * (0.45 + 0.55 * t), high = 5.2 * t * (1.25 - 0.25 * t);
      show(b, true); b.root.position.set(b.from.x + Math.sin(b.out) * far, b.from.y + high, b.from.z + Math.cos(b.out) * far); b.root.rotation.set(-0.5 * (1 - t), b.out, 0); b.root.scale.setScalar(k.size * (1 - 0.75 * Math.max(0, (t - 0.65) / 0.35)));
      wings(b, k, Math.sin(b.t * k.beat * 2 + b.seed) * 0.95 + 0.15); return;
    }
    b.root.scale.setScalar(k.size);
    if (b.t < LAND_TIME && !calm) {
      // 보고 있는 쪽으로 미끄러지며 내려앉는다. 다 와서 날개를 퍼덕인다
      const left = 1 - b.t / LAND_TIME, far = 3.6 * left;
      show(b, true); b.root.position.set(x - Math.sin(b.face) * far, 2.6 * left * left + 0.12, z - Math.cos(b.face) * far); b.root.rotation.set(-0.35 * (1 - left), b.face, 0);
      wings(b, k, left > 0.45 ? 0.2 : Math.sin(b.t * k.beat * 2) * 0.7 + 0.2); return;
    }
    show(b, false);
    // 작은 새는 콩콩 뛰어 자리를 조금씩 옮기고, 큰 새는 천천히 몸을 숙인다
    const hop = b.hop > 0 && !calm ? 1 - b.hop / 0.22 : 1, dip = calm ? 0 : Math.max(0, Math.sin(time * (k.hop ? 1.7 : 0.6) + b.seed)) ** (k.hop ? 10 : 8);
    b.root.position.set(b.x + b.fx + (b.dx - b.fx) * hop, hop < 1 ? Math.sin(hop * Math.PI) * k.hop : 0, b.z + b.fz + (b.dz - b.fz) * hop);
    b.root.rotation.set(dip * (k.hop ? 0.75 : 0.16), b.face, 0);
  }
  function wander(b, step) {
    const k = BIRDS[now.id]; if (b.state !== 'sit' || calm || b.t < LAND_TIME) return; // 내려앉는 동안 보는 쪽을 바꾸면 공중에서 자리가 튄다
    b.hop = Math.max(0, b.hop - step); b.hopT -= step; if (b.hopT > 0) return;
    b.hopT = (k.hop ? 0.9 : 4) + random() * (k.hop ? 2.2 : 5);
    if (!k.hop) { if (now.id === 'goose') b.face += (random() - 0.5) * 0.7; return; }
    const a = random() * Math.PI * 2, r = 0.32 * Math.sqrt(random()); b.fx = b.dx; b.fz = b.dz; b.dx = Math.cos(a) * r; b.dz = Math.sin(a) * r; b.hop = 0.22;
    if (Math.hypot(b.dx - b.fx, b.dz - b.fz) > 0.02) b.face = Math.atan2(b.dx - b.fx, b.dz - b.fz);
  }
  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0; time += step; whenWait -= step;
    if (whenWait <= 0) {
      whenWait = 2; const next = read();
      if (same(next, now)) { if (now) now.count = next.count; count = now ? now.count : 0; }
      else { count = 0; if (birds.every((b) => b.state === 'away')) { settle(next); count = now ? now.count : 0; } }
    }
    if (!now) return;
    const f = flockOf(now.season), p = who(), gap = (list) => (p && list.length ? Math.min(...list.map((s) => Math.hypot(s.x - p.x, s.z - p.z))) : null);
    for (const i of flockStep(flock, step, count, gap(birds.filter((b) => b.state === 'sit')), gap(f.sites[now.site]), f.ways)) {
      const b = birds[i]; flights++; b.from.copy(b.root.position); // 내려앉다가 놀라면 있던 자리에서 다시 솟는다
      b.hop = 0; b.fx = b.dx; b.fz = b.dz; b.out = (p ? Math.atan2(b.x + b.dx - p.x, b.z + b.dz - p.z) : b.face) + (random() - 0.5) * 0.6;
    }
    birds.forEach((b, i) => { wander(b, step); pose(b, i); });
  }
  settle(read(), true); count = now ? now.count : 0; birds.forEach(pose);
  return {
    update,
    // 자동 시험과 확인용
    get state() { return { season: now?.season ?? null, id: now?.id ?? null, site: now?.site ?? null, count, flights, alarm: flock.alarm, birds: birds.map((b) => ({ state: b.state, t: +b.t.toFixed(2), x: b.x, z: b.z, y: +b.root.position.y.toFixed(2), visible: b.root.visible })) }; },
    get roots() { return birds.map((b) => b.root); },
  };
}
