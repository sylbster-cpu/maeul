// 숲길의 토끼와 달팽이 (14단계 동물과 생태, 2026-12-23). 규칙은 village-life-rules.js 의 rabbitCount, snailCount, rabbitStep, snailStep,
// 자리는 forest.js 의 trailRabbitSpots(), trailSnailSpots().
// 맑은 새벽·저녁·낮에는 토끼가 길가에 앉아 있다가, 가까이 가면 길가 덤불 쪽으로 뛰어 숲 속으로 달아난다. 비가 오면 토끼 대신 달팽이가 길가를 기어 다닌다.
// 한 마리가 그리기 한 번(정점 색상 한 묶음)이고 그림자를 드리우지 않는다. 누를 수 없고 걷기를 막지 않는다. 소리를 내지 않는다.
// 움직임 줄이기를 켜면 뛰는 모습과 기어가는 움직임 없이 바로 사라지고 나타난다
import * as THREE from './three.js';
import { builder } from './insect-model.js';
import { phaseNow } from './daylight.js';
import { weatherNow } from './weather.js';
import { seasonNow } from './season.js';
import { trailRabbitSpots, trailSnailSpots, TRAIL_RABBIT_RUN } from './forest.js';
import { rabbitCount, snailCount, rabbitStep, snailStep, rabbitRank, newRabbit, newSnail, RABBIT_RUN, RABBIT_RISE, RABBIT_START, RABBIT_HOPS, RABBIT_HOP, RABBIT_LEAP, SNAIL_HIDE, SNAIL_RISE, FROG_STAGGER } from './village-life-rules.js';

export const RABBIT_SIZE = 2, SNAIL_SIZE = 1.8; // 작은 화면에서 읽히도록 키운다(토끼 몸길이 0.6칸쯤, 달팽이 0.4칸쯤)
const SNAIL_ROAM = 0.22; // 달팽이가 도는 작은 원의 반지름(칸). 한 바퀴에 80초쯤 걸린다
// +Z 가 머리 쪽이다. 웅크리고 앉아 귀를 세운 모습
function rabbitGeometry() {
  const b = builder(), fur = 0xa3927e, light = 0xc2b29d, white = 0xf4efe6, pink = 0xe2a6a0, dark = 0x2b211b;
  b.oval([0, 0.105, -0.01], [0.085, 0.095, 0.13], fur); // 몸
  b.oval([0, 0.085, 0.06], [0.06, 0.065, 0.07], light); // 가슴
  b.oval([0, 0.2, 0.12], [0.062, 0.058, 0.068], fur); // 머리
  b.oval([0, 0.185, 0.172], [0.032, 0.028, 0.026], light); // 주둥이
  b.oval([0, 0.196, 0.196], [0.011, 0.009, 0.008], pink); // 코
  b.oval([0, 0.12, -0.14], [0.042, 0.042, 0.04], white); // 꼬리
  for (const k of [-1, 1]) {
    b.oval([k * 0.03, 0.315, 0.085], [0.018, 0.082, 0.024], fur); // 귀
    b.oval([k * 0.031, 0.31, 0.097], [0.009, 0.06, 0.012], pink); // 귓속
    b.oval([k * 0.05, 0.215, 0.15], [0.011, 0.014, 0.011], dark); // 눈
    b.oval([k * 0.07, 0.035, -0.02], [0.034, 0.034, 0.075], fur); // 뒷다리
    b.oval([k * 0.04, 0.022, 0.1], [0.02, 0.02, 0.04], light); // 앞발
  }
  return b.finish();
}
// +Z 가 머리 쪽이다. 껍데기를 지고 더듬이를 세운 모습
function snailGeometry() {
  const b = builder(), body = 0xdcc9a2, shell = 0xa87644, band = 0x7c5130, tip = 0x3a2c22;
  b.oval([0, 0.028, 0.02], [0.036, 0.028, 0.115], body); // 몸
  b.oval([0, 0.05, 0.115], [0.03, 0.03, 0.035], body); // 머리
  b.oval([0, 0.105, -0.02], [0.05, 0.08, 0.085], shell); // 껍데기
  for (const k of [-1, 1]) {
    b.oval([k * 0.042, 0.105, -0.02], [0.016, 0.05, 0.054], band); // 껍데기의 소용돌이 무늬
    b.rod([k * 0.014, 0.065, 0.125], [k * 0.03, 0.125, 0.15], 0.006, body); // 더듬이
    b.oval([k * 0.03, 0.128, 0.151], [0.009, 0.009, 0.009], tip);
  }
  return b.finish();
}

// 오늘(한국 날짜)의 번호. 자동 시험은 window.__when.day 로 날을 정한다(시각과 날씨를 정하는 것과 같은 길이다. daylight.js)
const kstDay = () => { const fixed = globalThis.__when?.day; return Number.isFinite(fixed) ? fixed : Math.floor((Date.now() + 9 * 3600e3) / 86400e3); };
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k; // 가까운 쪽으로 돈다
export function createTrailCritters({ view, character, calm = false, random = Math.random, search = () => globalThis.location?.search || '', day = kstDay }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const whoAt = () => (character.place === 'yard' ? character.pos : null);
  const reach = (spot, who) => (who ? Math.hypot(who.x - spot.x, who.z - spot.z) : null);
  const mesh = (geometry) => {
    const m = new THREE.Mesh(geometry, material);
    m.visible = false; m.castShadow = false; m.rotation.order = 'YXZ';
    view.outside.add(m);
    return m;
  };
  const read = () => { const when = [phaseNow(search()), weatherNow(search()), seasonNow(search())]; return { rabbit: rabbitCount(...when), snail: snailCount(...when) }; };
  let want = read(), today = day(), whenWait = 0, time = 0, runs = 0;
  const rabbitWanted = (i) => rabbitRank(i, today) < want.rabbit;
  const rabbitGeo = rabbitGeometry(), snailGeo = snailGeometry();
  const rabbits = trailRabbitSpots().map((spot, i) => {
    const near = reach(spot, whoAt());
    // 처음에는 나와 있어야 하는 만큼 이미 앉아 있다. 주민이 곁에서 시작한 자리는 비워 둔다. 앉아 있을 때는 대체로 길 쪽을 본다
    return { ...newRabbit(rabbitWanted(i) && (near === null || near > RABBIT_START)), spot, mesh: mesh(rabbitGeo), away: Math.atan2(spot.ox, spot.oz),
      face: Math.atan2(-spot.ox, -spot.oz) + (random() - 0.5) * 1.6, seed: random() * 6, target: rabbitWanted(i), lag: 0, size: 1, from: 1 };
  });
  const snails = trailSnailSpots().map((spot, i) => ({ ...newSnail(i < want.snail), spot, mesh: mesh(snailGeo), seed: random() * Math.PI * 2, target: i < want.snail, lag: 0, size: 1, from: 1 }));
  function poseRabbit(c) {
    const m = c.mesh, s = c.spot;
    if (c.state === 'away') { m.visible = false; return; }
    m.visible = true;
    if (c.state === 'jump') {
      if (calm) { m.visible = false; return; }
      // 길 바깥쪽(숲 속)으로 세 번 뛰어 달아나며 나무 사이에서 작아진다. 가운데 뜀은 높아서 길가 덤불 위로 뛴다(덤불이 꼭대기에서 벗어나 있으면 덤불 속으로 뛰어든다).
      // 뛰어오를 때 코를 들고 내려앉을 때 숙인다. 첫 뜀의 앞머리에 바깥쪽으로 돌아선다
      const k = Math.min(1, c.t / RABBIT_RUN), beat = k * RABBIT_HOPS, n = Math.min(RABBIT_HOPS - 1, Math.floor(beat)), phase = (beat - n) * Math.PI, far = TRAIL_RABBIT_RUN * k;
      m.position.set(s.x + s.ox * far, Math.sin(phase) * (n === 1 ? RABBIT_LEAP : RABBIT_HOP), s.z + s.oz * far);
      m.rotation.set(-0.3 * Math.cos(phase), turnTo(c.face, c.away, Math.min(1, k / 0.12)), 0);
      m.scale.setScalar(RABBIT_SIZE * c.from * (1 - 0.7 * Math.max(0, (k - 0.6) / 0.4) ** 2));
      return;
    }
    const rise = calm ? 1 : Math.min(1, c.t / RABBIT_RISE);
    c.size = 0.25 + 0.75 * rise;
    // 가끔 뒷다리로 서서 둘레를 살핀다
    const up = calm ? 0 : Math.max(0, Math.sin(time * 0.55 + c.seed)) ** 8;
    m.position.set(s.x, 0.01 + up * 0.05, s.z);
    m.rotation.set(-0.6 * up, c.face, 0);
    m.scale.setScalar(RABBIT_SIZE * c.size);
  }
  function poseSnail(c) {
    const m = c.mesh, s = c.spot;
    if (c.state === 'away') { m.visible = false; return; }
    m.visible = true;
    // 작은 원을 그리며 아주 천천히 기어간다. 머리는 나아가는 쪽을 본다
    const a = calm ? c.seed : c.seed + time * 0.08;
    m.position.set(s.x + Math.cos(a) * SNAIL_ROAM, 0.005, s.z + Math.sin(a) * SNAIL_ROAM);
    m.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0);
    // 나올 때는 0 에서 자라고, 숨을 때는 그때의 크기에서 줄어든다(나오는 도중에 숨어도 크기가 튀지 않는다)
    const size = c.state === 'jump' ? (calm ? 0 : c.from * (1 - Math.min(1, c.t / SNAIL_HIDE))) : (c.size = calm ? 1 : Math.min(1, c.t / SNAIL_RISE));
    if (size <= 0.02) { m.visible = false; return; }
    m.scale.setScalar(SNAIL_SIZE * size);
  }
  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    time += step;
    whenWait -= step;
    if (whenWait <= 0) { whenWait = 2; want = read(); today = day(); }
    const who = whoAt();
    rabbits.forEach((c, i) => {
      // 때가 바뀌어 여럿이 드나들 때는 한 마리씩 어긋나게 한다
      const target = rabbitWanted(i);
      if (target !== c.target) { c.target = target; c.lag = rabbitRank(i, today) * FROG_STAGGER; }
      if (c.lag > 0) c.lag -= step;
      const before = c.state;
      const event = rabbitStep(c, step, c.lag > 0 ? !target : target, reach(c.spot, who));
      if (before === 'sit' && c.state === 'jump') { runs++; c.from = c.size; }
      if (event === 'rise') c.face = Math.atan2(-c.spot.ox, -c.spot.oz) + (random() - 0.5) * 1.6;
      poseRabbit(c);
    });
    snails.forEach((c, i) => {
      const target = i < want.snail;
      if (target !== c.target) { c.target = target; c.lag = i * FROG_STAGGER; }
      if (c.lag > 0) c.lag -= step;
      const before = c.state;
      snailStep(c, step, c.lag > 0 ? !target : target, reach(c.spot, who));
      if (before === 'sit' && c.state === 'jump') c.from = c.size;
      poseSnail(c);
    });
  }
  rabbits.forEach(poseRabbit); snails.forEach(poseSnail);
  const tell = (c) => ({ state: c.state, t: +c.t.toFixed(2), x: c.spot.x, z: c.spot.z, s: c.spot.s, visible: c.mesh.visible, y: +c.mesh.position.y.toFixed(3), at: [+c.mesh.position.x.toFixed(2), +c.mesh.position.z.toFixed(2)], size: +c.mesh.scale.x.toFixed(3) });
  return {
    update,
    // 자동 시험과 확인용
    get state() { return { want: { ...want }, runs, ranks: rabbits.map((c, i) => rabbitRank(i, today)), rabbits: rabbits.map(tell), snails: snails.map(tell) }; },
    get meshes() { return { rabbits: rabbits.map((c) => c.mesh), snails: snails.map((c) => c.mesh) }; },
    setRandom(fn) { random = typeof fn === 'function' ? fn : Math.random; },
  };
}
