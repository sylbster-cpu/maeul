// 숲의 다람쥐 (14단계 동물과 생태, 2026-12-23). 규칙은 village-life-rules.js 의 squirrelCount, squirrelStep.
// 맑은 낮(새벽과 저녁에는 한 마리)에 숲의 나무 밑에 나와 있다가, 가까이 가면 나무로 달려가 줄기를 타고 올라간다.
// 멀어지면 조금 뒤에 나무 밑에 다시 나타난다(내려오는 모습은 그리지 않는다). 세 자리 가운데 날마다 다른 곳에 나온다.
// 한 마리가 그리기 한 번(정점 색상 한 묶음)이고 그림자를 드리우지 않는다. 누를 수 없고 걷기를 막지 않는다. 소리를 내지 않는다.
// 움직임 줄이기를 켜면 달리는 모습과 꼬리 움직임 없이 바로 사라지고 나타난다
import * as THREE from './three.js';
import { builder } from './insect-model.js';
import { phaseNow } from './daylight.js';
import { weatherNow } from './weather.js';
import { seasonNow } from './season.js';
import { squirrelCount, squirrelStep, squirrelRank, newSquirrel, SQUIRREL_SPOTS, SQUIRREL_MAX, SQUIRREL_RUN, SQUIRREL_RISE, SQUIRREL_BACK, FROG_STAGGER } from './village-life-rules.js';

const SIZE = 2; // 작은 화면에서 읽히도록 키운다(몸길이 0.55칸쯤. 1.6배에서는 보통 거리에서 점처럼 보였다)
// 줄기를 타는 자리: 눈에 보이는 줄기의 겉(view.js 의 줄기는 밑동 반지름 0.31~0.45칸, 가운데 0.21~0.3칸)이다.
// 걷기를 막는 반지름(TREE_RADIUS 0.5)을 쓰면 줄기 옆 허공을 오른다(독립 검토 2026-12-23)
export const TRUNK_SEEN = 0.28;
const CLIMB = 1.25; // 이 높이(칸)까지 오르며 작아져 잎 밑에서 사라진다(줄기 꼭대기는 1.36칸부터다)
// +Z 가 머리 쪽이다. 앉아서 꼬리를 등 뒤로 세운 모습
function squirrelGeometry() {
  const b = builder(), fur = 0xa4612e, light = 0xc5823f, cream = 0xf0dcb4, dark = 0x2a1d14;
  b.oval([0, 0.092, 0.0], [0.068, 0.082, 0.1], fur); // 몸
  b.oval([0, 0.078, 0.035], [0.05, 0.062, 0.075], cream); // 배
  b.oval([0, 0.175, 0.085], [0.055, 0.052, 0.062], fur); // 머리
  b.oval([0, 0.158, 0.135], [0.03, 0.028, 0.03], cream); // 주둥이
  b.oval([0, 0.166, 0.163], [0.01, 0.009, 0.008], dark); // 코
  for (const k of [-1, 1]) {
    b.oval([k * 0.034, 0.232, 0.062], [0.015, 0.027, 0.012], fur); // 귀
    b.oval([k * 0.042, 0.188, 0.12], [0.011, 0.013, 0.01], dark); // 눈
    b.oval([k * 0.06, 0.028, 0.012], [0.028, 0.028, 0.052], fur); // 뒷발
    b.rod([k * 0.04, 0.115, 0.075], [k * 0.03, 0.072, 0.118], 0.014, fur); // 앞발(가슴 앞에 모은다)
  }
  // 꼬리: 등 뒤에서 위로 말려 올라간다
  b.oval([0, 0.085, -0.115], [0.04, 0.05, 0.05], light);
  b.oval([0, 0.165, -0.165], [0.05, 0.075, 0.052], light);
  b.oval([0, 0.272, -0.158], [0.052, 0.072, 0.055], light);
  b.oval([0, 0.345, -0.112], [0.04, 0.045, 0.05], light);
  return b.finish();
}

const kstDay = () => Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
export function createForestSquirrels({ view, character, calm = false, random = Math.random, search = () => globalThis.location?.search || '', day = kstDay }) {
  const geometry = squirrelGeometry();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const whoAt = () => (character.place === 'yard' ? character.pos : null);
  const reach = (spot, who) => (who ? Math.hypot(who.x - spot.x, who.z - spot.z) : null);
  let want = squirrelCount(phaseNow(search()), weatherNow(search()), seasonNow(search())), today = day();
  const wanted = (i) => squirrelRank(i, today) < want;
  const squirrels = SQUIRREL_SPOTS.map((spot, i) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.rotation.order = 'YXZ'; // 몸을 돌린 뒤에 세운다(줄기를 탈 때 제 옆 축으로 선다)
    view.outside.add(mesh);
    // 줄기 밑(달려가 닿는 곳)과 그쪽 방향
    const dx = spot.tree[0] - spot.x, dz = spot.tree[1] - spot.z, len = Math.hypot(dx, dz) || 1, stop = Math.max(0, len - TRUNK_SEEN);
    const foot = { x: spot.x + dx / len * stop, z: spot.z + dz / len * stop }, toTree = Math.atan2(dx, dz);
    const near = reach(spot, whoAt());
    // 처음에는 나와 있어야 하는 만큼 이미 앉아 있다. 주민이 곁에서 시작한 자리는 비워 둔다
    return { ...newSquirrel(wanted(i) && (near === null || near > SQUIRREL_BACK)), spot, mesh, foot, toTree, face: random() * Math.PI * 2, seed: random() * 6, target: wanted(i), lag: 0 };
  });
  let whenWait = 0, time = 0, runs = 0;
  function pose(c) {
    const m = c.mesh, s = c.spot;
    if (c.state === 'away') { m.visible = false; return; }
    m.visible = true;
    if (c.state === 'jump') {
      if (calm) { m.visible = false; return; }
      // 앞 절반은 줄기 밑까지 폴짝폴짝 달리고, 뒤 절반은 줄기를 타고 올라간다
      const k = Math.min(1, c.t / SQUIRREL_RUN), dash = Math.min(1, k / 0.5), up = Math.max(0, (k - 0.5) / 0.5);
      m.position.set(s.x + (c.foot.x - s.x) * dash, up > 0 ? CLIMB * up : Math.abs(Math.sin(dash * Math.PI * 2)) * 0.14, s.z + (c.foot.z - s.z) * dash);
      m.rotation.set(up > 0 ? -Math.PI / 2 : -0.15, c.toTree, 0);
      m.scale.setScalar(SIZE * (1 - 0.75 * up * up));
      return;
    }
    const rise = calm ? 1 : Math.min(1, c.t / SQUIRREL_RISE);
    // 가끔 고개를 들었다 내리고 꼬리를 떤다
    const beat = calm ? 0 : Math.max(0, Math.sin(time * 0.9 + c.seed)) ** 6, twitch = calm ? 0 : Math.sin(time * 14 + c.seed) * 0.03 * beat;
    m.position.set(s.x, 0.01, s.z);
    m.rotation.set(-0.16 * beat + twitch, c.face, 0);
    m.scale.setScalar(SIZE * (0.25 + 0.75 * rise));
  }
  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    time += step;
    whenWait -= step;
    if (whenWait <= 0) { whenWait = 2; want = squirrelCount(phaseNow(search()), weatherNow(search()), seasonNow(search())); today = day(); }
    const who = whoAt();
    squirrels.forEach((c, i) => {
      // 때가 바뀌어 여럿이 드나들 때는 한 마리씩 어긋나게 한다
      const target = wanted(i);
      if (target !== c.target) { c.target = target; c.lag = squirrelRank(i, today) * FROG_STAGGER; }
      if (c.lag > 0) c.lag -= step;
      const before = c.state;
      const event = squirrelStep(c, step, c.lag > 0 ? !target : target, reach(c.spot, who));
      if (before === 'sit' && c.state === 'jump') runs++;
      // 다시 나올 때마다 보는 쪽이 다르다. 주민이 마당에 있으면 대체로 주민 쪽을 본다
      if (event === 'rise') c.face = who ? Math.atan2(who.x - c.spot.x, who.z - c.spot.z) + (random() - 0.5) * 1.2 : random() * Math.PI * 2;
      pose(c);
    });
  }
  squirrels.forEach(pose);
  return {
    update,
    // 자동 시험과 확인용
    get state() { return { want, runs, max: SQUIRREL_MAX, ranks: squirrels.map((c, i) => squirrelRank(i, today)), squirrels: squirrels.map((c) => ({ state: c.state, t: +c.t.toFixed(2), x: c.spot.x, z: c.spot.z, visible: c.mesh.visible, y: +c.mesh.position.y.toFixed(3), turn: +c.mesh.rotation.y.toFixed(3) })) }; },
    get meshes() { return squirrels.map((c) => c.mesh); },
    setRandom(fn) { random = typeof fn === 'function' ? fn : Math.random; },
  };
}
