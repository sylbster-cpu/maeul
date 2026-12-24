// 연못가 개구리 (14단계 동물과 생태, 2026-12-23). 규칙은 village-life-rules.js 의 frogCount, frogStep.
// 비가 오거나 저녁·밤·새벽이면 연못가에 나와 앉아 있다가, 가까이 가면 물로 뛰어든다. 가끔 운다.
// 한 마리가 그리기 한 번(정점 색상 한 묶음)이고 그림자를 드리우지 않는다. 누를 수 없고 걷기를 막지 않는다.
// 움직임 줄이기를 켜면 뛰는 모습과 숨 쉬는 움직임 없이 바로 사라지고 나타난다
import * as THREE from './three.js';
import { POND } from './parts.js';
import { builder } from './insect-model.js';
import { phaseNow } from './daylight.js';
import { weatherNow } from './weather.js';
import { seasonNow } from './season.js';
import { frogCount, frogSpots, frogStep, newFrog, FROG_MAX, FROG_JUMP, FROG_RISE, FROG_BACK, FROG_FLEE, FROG_HEAR, FROG_STAGGER } from './village-life-rules.js';

const SIZE = 1.5; // 작은 화면에서 읽히도록 조금 키운다(몸길이 0.4칸쯤)
// +Z 가 머리 쪽이다
function frogGeometry() {
  const b = builder(), skin = 0x62a04c, shade = 0x4d853c, belly = 0xdfe6ae, dark = 0x26301f;
  b.oval([0, 0.062, 0.02], [0.088, 0.045, 0.118], belly); // 배
  b.oval([0, 0.082, 0], [0.098, 0.062, 0.128], skin); // 몸
  b.oval([0, 0.1, 0.105], [0.082, 0.052, 0.074], skin); // 머리
  for (const k of [-1, 1]) {
    b.oval([k * 0.05, 0.148, 0.118], [0.03, 0.03, 0.03], shade); // 눈두덩
    b.oval([k * 0.062, 0.153, 0.134], [0.015, 0.018, 0.015], dark); // 눈
    b.oval([k * 0.102, 0.045, -0.07], [0.05, 0.042, 0.088], shade); // 접은 뒷다리
    b.oval([k * 0.128, 0.014, 0.0], [0.03, 0.012, 0.055], shade); // 뒷발
    b.rod([k * 0.062, 0.07, 0.085], [k * 0.092, 0.006, 0.128], 0.017, shade); // 앞다리
    b.oval([k * 0.096, 0.01, 0.142], [0.026, 0.01, 0.03], shade); // 앞발
  }
  return b.finish();
}

export function createPondFrogs({ view, character, fishing = null, calm = false, sound = null, random = Math.random, search = () => globalThis.location?.search || '' }) {
  const geometry = frogGeometry();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  const spots = frogSpots(POND);
  // 처음에는 나와 있어야 하는 만큼 이미 앉아 있다. 주민이 곁에서 시작하면(연못가에서 다시 열었을 때) 그 자리는 비워 둔다
  const whoAt = () => (character.place === 'yard' ? character.pos : null);
  const reach = (spot, who) => (who ? Math.hypot(who.x - spot.x, who.z - spot.z) : null);
  let want = frogCount(phaseNow(search()), weatherNow(search()), seasonNow(search()));
  const frogs = spots.map((spot, i) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.setScalar(SIZE);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.rotation.order = 'YXZ'; // 몸을 돌린 뒤에 고개를 숙인다(뛰어들 때의 기울임이 제 옆 축으로 돈다)
    view.outside.add(mesh);
    const near = reach(spot, whoAt());
    return { ...newFrog(i < want && (near === null || near > FROG_BACK)), spot, mesh, face: spot.a + (random() - 0.5) * 0.9, puff: 0, seed: random() * 6, target: i < want, lag: 0, scared: false };
  });
  let whenWait = 0, croakWait = 4 + random() * 6, time = 0, croaks = 0, plops = 0, splashes = 0;
  // 낚시로 기다리거나 끌어올리는 동안에는 소리를 내지 않는다(입질 소리와 헷갈리지 않게, docs/GAME_PRINCIPLES.md 1-8)
  const quiet = () => !fishing || fishing.phase === 'idle' || fishing.phase === 'walk';
  function pose(f) {
    const m = f.mesh, s = f.spot;
    if (f.state === 'away') { m.visible = false; return; }
    m.visible = true;
    if (f.state === 'jump') {
      if (calm) { m.visible = false; return; }
      // 연못 가운데 쪽으로 포물선을 그리며 뛰어든다
      const k = Math.min(1, f.t / FROG_JUMP), dx = POND.x - s.x, dz = POND.z - s.z, len = Math.hypot(dx, dz) || 1, reach = 1.05;
      m.position.set(s.x + dx / len * reach * k, 0.02 + Math.sin(Math.PI * k) * 0.42 - 0.12 * k * k, s.z + dz / len * reach * k);
      m.rotation.set(-0.5 + 1.2 * k, Math.atan2(dx, dz), 0);
      m.scale.setScalar(SIZE);
      return;
    }
    const rise = calm ? 1 : Math.min(1, f.t / FROG_RISE), breathe = calm ? 0 : Math.sin(time * 2.2 + f.seed) * 0.03;
    m.position.set(s.x, 0.02, s.z);
    m.rotation.set(0, Math.PI / 2 - f.face, 0);
    const size = SIZE * (0.25 + 0.75 * rise), swell = 1 + breathe + f.puff * 0.16;
    m.scale.set(size * (1 + f.puff * 0.08), size * swell, size);
  }
  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    time += step;
    whenWait -= step;
    if (whenWait <= 0) { whenWait = 2; want = frogCount(phaseNow(search()), weatherNow(search()), seasonNow(search())); }
    const who = whoAt(), far = who ? Math.hypot(who.x - POND.x, who.z - POND.z) : Infinity;
    let sitting = 0;
    frogs.forEach((f, i) => {
      // 때가 바뀌어 여럿이 드나들 때는 한 마리씩 어긋나게 한다
      const target = i < want;
      if (target !== f.target) { f.target = target; f.lag = i * FROG_STAGGER; }
      if (f.lag > 0) f.lag -= step;
      const dist = reach(f.spot, who), before = f.state;
      const event = frogStep(f, step, f.lag > 0 ? !target : target, dist);
      if (before === 'sit' && f.state === 'jump') f.scared = dist !== null && dist < FROG_FLEE;
      // 퐁 소리는 주민이 놀라게 해서 뛰어든 때에만, 연못 가까이에서만 낸다. 때가 바뀌어 들어갈 때는 조용하다
      // (독립 검토 2026-12-23: 숲이나 바닷가에서 까닭 없는 퐁 소리가 났다)
      if (event === 'plop') { plops++; if (f.scared && far <= FROG_HEAR && quiet()) { splashes++; sound?.('plop', { gain: 1.6 }); } }
      if (event === 'rise') f.face = f.spot.a + (random() - 0.5) * 0.9;
      if (f.puff > 0) f.puff = Math.max(0, f.puff - step / 0.3);
      if (f.state === 'sit') sitting++;
      pose(f);
    });
    // 울음: 앉아 있는 개구리가 있고 주민이 연못에서 멀지 않을 때 6~14초에 한 번. 가까울수록 크다
    if (!sitting || !who) return;
    croakWait -= step;
    if (croakWait > 0) return;
    croakWait = 6 + random() * 8;
    if (far > FROG_HEAR || !quiet()) return;
    const singers = frogs.filter((f) => f.state === 'sit' && f.t >= FROG_RISE), f = singers[Math.floor(random() * singers.length)];
    if (!f) return;
    if (!calm) f.puff = 1;
    croaks++;
    sound?.('croak', { gain: Math.max(0.35, 1 - far / (FROG_HEAR + 3)), pitch: 0.92 + random() * 0.2 });
  }
  frogs.forEach(pose);
  return {
    update,
    // 자동 시험과 확인용
    get state() { return { want, croaks, plops, splashes, max: FROG_MAX, frogs: frogs.map((f) => ({ state: f.state, t: +f.t.toFixed(2), x: f.spot.x, z: f.spot.z, visible: f.mesh.visible, y: +f.mesh.position.y.toFixed(3) })) }; },
    get meshes() { return frogs.map((f) => f.mesh); },
    croakSoon() { croakWait = 0; },
    setRandom(fn) { random = typeof fn === 'function' ? fn : Math.random; },
  };
}
