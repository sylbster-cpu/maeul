// 철마다 찾아오는 새 (2026-12-26). 규칙만 둔다: 어느 철에 어떤 새가 몇 마리, 어디에 내려앉고, 언제 날아오르는가. three.js 를 부르지 않는다.
// 봄에는 제비, 여름에는 백로, 가을에는 기러기, 겨울에는 박새가 온다. 날마다 두 곳 가운데 한 곳에 내려앉는다.
// 가까이 가면 한 마리가 놀라고 나머지가 잇달아 함께 날아오른다. 멀어지면 조금 뒤에 다시 내려앉는다. 밤에는 없다.
// 기록하지 않고 저장하지 않는다. 누를 수 없고 걷기를 막지 않는다. 소리를 내지 않는다. 게임 안의 규칙이며 실제 생태를 그대로 옮긴 것이 아니다.
// 그림은 src/flock-view.js
import { POND, shoreZ } from './parts.js';
import { critterStep } from './village-life-rules.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const FLOCK_MAX = 3;
export const FLY_TIME = 1.7;   // 날아올라 사라지기까지(초)
export const LAND_TIME = 1.1;  // 내려앉는 시간(초)
export const ALARM_GAP = 0.16; // 한 마리가 놀란 뒤 다음 새가 따라 나는 사이(초)
const pond = (a, out) => [POND.x + (POND.rx + out) * Math.cos(a), POND.z + (POND.rz + out) * Math.sin(a)];
const bird = (id, label, count, wet, flee, sites) => Object.freeze({ id, label, count: Object.freeze(count), wet, ways: Object.freeze({ flee, back: flee + 4.5, rest: 14, jump: FLY_TIME }),
  sites: Object.freeze(sites.map((site) => Object.freeze(site.map(([x, z]) => Object.freeze({ x, z }))))) });
// 광장의 자리. 주민이 서는 곳과 잔치 때 걷는 길, 어귀에서 분수로 가는 길에서 비켜 있다
const PLAZA_SITE = [[14.9, -19.4], [15.6, -20], [14.8, -20.4]];
// count: 때마다 오는 수(적지 않은 때에는 없다). wet: 비나 눈이 올 때 오는 수. sites: 하루에 하나씩 돌아가는 두 곳
export const FLOCKS = Object.freeze({
  // 제비는 물가에서 집 지을 진흙을 문다
  spring: bird('swallow', '제비', { dawn: 2, day: 3, dusk: 2 }, 0, 2.3, [[pond(2.75, 0.75), pond(3.05, 1.05), pond(3.6, 0.8)], PLAZA_SITE]),
  // 백로는 얕은 물에 홀로 서 있다. 비가 와도 그대로다
  summer: bird('egret', '백로', { dawn: 1, day: 1, dusk: 1 }, 1, 3.4, [[pond(4.55, -0.35)], [[15.5, shoreZ(15.5) + 0.75]]]),
  // 기러기는 초원에 내려앉아 풀을 뜯는다
  autumn: bird('goose', '기러기', { dawn: 3, day: 3, dusk: 2 }, 0, 3, [[[43.5, -20.2], [44.4, -21], [42.6, -21]], [[61, -20.6], [61.8, -21.4], [60.4, -21.7]]]),
  // 박새는 눈 위를 콩콩 뛰며 씨앗을 찾는다. 눈이 와도 온다
  winter: bird('tit', '박새', { dawn: 2, day: 3, dusk: 2 }, 2, 1.9, [[[-4.3, -3.3], [-3.6, -3.7], [-4.9, -3]], PLAZA_SITE]),
});
export const flockOf = (season) => (own(FLOCKS, season) ? FLOCKS[season] : null);
export function flockCount(season, phase, weather = 'clear') {
  const f = flockOf(season); if (!f || !own(f.count, phase)) return 0;
  return Math.min(f.sites[0].length, weather === 'rain' ? Math.min(f.wet, f.count[phase]) : f.count[phase]);
}
export const flockSite = (season, day) => { const f = flockOf(season), n = f?.sites.length || 1, d = Number.isFinite(day) ? Math.floor(day) : 0; return ((d % n) + n) % n; };
export const newBird = (sitting = false) => ({ state: sitting ? 'sit' : 'away', t: sitting ? LAND_TIME : 14 });
// 무리의 한 화면. flock: { birds: [{state, t}], alarm }, count: 지금 와 있어야 하는 수, dist: 앉은 새 가운데 가장 가까운 새까지(마당에 없으면 null),
// home: 내려앉을 자리까지의 거리(돌아올 때 본다). 놀람은 앞의 새부터 차례로 옮는다. 이 화면에 날아오른 새의 번호들을 돌려준다
export function flockStep(flock, dt, count, dist, home, ways) {
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0, near = Number.isFinite(dist) && dist < ways.flee, up = [];
  if (near && flock.alarm === null) flock.alarm = 0; else if (flock.alarm !== null) flock.alarm += step;
  flock.birds.forEach((b, i) => {
    const before = b.state, scared = flock.alarm !== null && flock.alarm >= i * ALARM_GAP;
    // 놀란 무리가 다 날아가기 전에는 아무도 내려앉지 않는다
    critterStep(b, step, i < count && !(flock.alarm !== null && b.state === 'away'), scared && b.state === 'sit' ? 0 : b.state === 'sit' ? null : home, ways);
    if (before === 'sit' && b.state === 'jump') up.push(i);
  });
  if (flock.alarm !== null && !near && flock.birds.every((b) => b.state === 'away')) flock.alarm = null;
  return up;
}
