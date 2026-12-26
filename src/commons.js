// 광장과 초원: 모두가 같은 모양으로 보는 공용 땅 (10단계 "마을 넓히기", 2026-12-09 사용자 결정 "구체안대로").
// 자리와 걷는 범위의 자료다. 화면(commons-view.js), 걷기(character.js), 시작 자리(main.js), 친구 자리(shelter-presence.js)가 함께 쓴다.
// three.js 를 불러오지 않는다. 집 저장과 섞지 않는다(여기에는 가구를 놓지 못한다).
//
// 기존 바깥(parts.js OUTDOOR: 마당과 둘레, 연못, 바닷가)과 숲길은 그대로다. 걷는 범위는 상자 하나로 넓히지 않고
// 기존 바깥 + 광장 + 초원 + 잇는 길의 합집합으로 둔다(GPT 2026-12-09: 상자만 넓히면 빈 땅까지 걸어 들어간다).
// 좌표는 구체안의 초기값이다. 길찾기와 카메라를 보고 조금 고칠 수 있다.
import { OUTDOOR } from './parts.js';
import { FACILITIES } from './village-life-rules.js';
import { TREE_SPOTS, HIVE_SPOTS, ORCHARD_PROPS } from './care.js';
import { DOCK_SOLIDS } from './dock.js';

const rect = (x0, z0, x1, z1) => Object.freeze({ x0, z0, x1, z1 });
// 광장: 집터 바로 북쪽. 가운데 (12, -26)
export const PLAZA = rect(0, -36, 24, -16);
// 초원: 광장 동쪽. 가운데 (46, -28)
export const MEADOW = rect(28, -40, 64, -16);
// 잇는 길(걸을 수 있는 띠). 집 북쪽↔광장, 광장↔초원, 초원 남쪽↔기존 바깥의 북동쪽(한 바퀴 돌 수 있게), 광장↔농원
// 모서리는 모두 정수 칸에 둔다. 농원 길이 10.5~14.5 라 끝 칸의 가운데가 모서리와 겹쳤고, 그 바깥 반 칸에 선 주민은 길을 찾고도 어귀를 지나지 못했다(2026-12-24 사용자 보고)
export const LINKS = Object.freeze([rect(10, -16, 14, -15), rect(24, -28, 28, -24), rect(30, -16, 34, -15), rect(10, -38, 15, -36)]);
// 농원: 광장 북쪽(2026-12-24, 16단계). 사과나무, 벌통, 양이 있다(care.js)
export const ORCHARD = rect(0, -58, 24, -38);
export const COMMON_AREAS = Object.freeze([PLAZA, MEADOW, ORCHARD, ...LINKS]);
const inside = (a, x, z) => x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1;
// 광장·초원·잇는 길 안인지 (기존 바깥은 보지 않는다)
export const inCommons = (x, z) => COMMON_AREAS.some((a) => inside(a, x, z));
// 지금 선 곳의 이름. 기존 바깥과 숲길은 null
export const AREA_LABELS = Object.freeze({ plaza: '광장', meadow: '초원', orchard: '농원' });
export const areaAt = (x, z) => (inside(PLAZA, x, z) ? 'plaza' : inside(MEADOW, x, z) ? 'meadow' : inside(ORCHARD, x, z) ? 'orchard' : null);
// 기존 바깥과 새 땅을 모두 싸는 상자 [x0, z0, x1, z1]. 숲길(서쪽)은 들어 있지 않다. 길찾기와 친구 자리의 바깥 한계로만 쓴다
export const COMMON_BOUNDS = Object.freeze({
  x0: Math.min(OUTDOOR.x0, ...COMMON_AREAS.map((a) => a.x0)), z0: Math.min(OUTDOOR.z0, ...COMMON_AREAS.map((a) => a.z0)),
  x1: Math.max(OUTDOOR.x1, ...COMMON_AREAS.map((a) => a.x1)), z1: Math.max(OUTDOOR.z1, ...COMMON_AREAS.map((a) => a.z1)),
});

// ---- 광장에 놓인 것 ----
export const FOUNTAIN = Object.freeze({ x: 12, z: -26, r: 1.7 });
// 벤치 [x, z, 보는 쪽(라디안, 0 이 +z)]. 2026-12-13 부터 앉을 수 있다(아래 BENCH_SEATS). 앉은 것은 친구에게 보내지 않는다
export const BENCHES = Object.freeze([[6.5, -26, Math.PI / 2], [17.5, -26, -Math.PI / 2], [12, -31.5, 0]].map(Object.freeze));
// 둥근 화단 [x, z, 반지름]
export const FLOWERBEDS = Object.freeze([[4, -20, 1.1], [20, -20, 1.1], [4, -32, 1.1], [20, -32, 1.1]].map(Object.freeze));

// ---- 초원의 네 서식처(둥근 터) ----
// 꽃밭, 키 큰 풀, 바위, 작은 나무 군락. 곤충 잡기(둘째 묶음)가 서식처별로 나타날 곳을 고를 때도 쓴다
export const HABITATS = Object.freeze({
  flowers: Object.freeze({ label: '꽃밭', x: 36, z: -22, r: 4.5 }),
  grass: Object.freeze({ label: '키 큰 풀', x: 55, z: -22, r: 5 }),
  rocks: Object.freeze({ label: '바위', x: 38, z: -34, r: 4 }),
  grove: Object.freeze({ label: '작은 나무 군락', x: 55, z: -34, r: 5 }),
});
// 바위 [x, z, 반지름]. 지나가지 못한다
export const ROCKS = Object.freeze([[36.5, -35.2, 0.9], [39.6, -33.4, 0.7], [37.8, -31.6, 0.55], [40.8, -36.3, 0.6], [35.2, -32.3, 0.5]].map(Object.freeze));
// 군락의 작은 나무 [x, z]. 줄기는 지나가지 못한다. 키가 낮아 캐릭터를 가리지 않는다
export const GROVE_TREES = Object.freeze([[52.5, -35.5], [55.5, -36.8], [57.8, -34.2], [54.2, -32.4], [57, -31.2], [51.8, -32.2]].map(Object.freeze));
export const GROVE_TRUNK = 0.3;

// ---- 길잡이 팻말 [x, z, 판이 보는 쪽(라디안, 0 이 +z 남쪽, π/2 가 +x 동쪽), 화살표('up' 앞, 'left', 'right'), 적힌 말] ----
// 판은 처음 카메라(남동쪽에서 봄)에 보이도록 남쪽이나 동쪽을 본다. 화살표는 판을 마주 본 사람 기준이다
export const SIGNPOSTS = Object.freeze([
  [14.2, -1.2, 0, 'up', '광장'], [15.2, -17.2, Math.PI / 2, 'left', '집'], [22.6, -22.6, 0, 'right', '초원'],
  [29.4, -22.6, 0, 'left', '광장'], [35.2, -13.6, 0, 'up', '초원'], [35.2, -17.4, Math.PI / 2, 'left', '연못'],
  [9.7, -35.3, 0, 'up', '농원'], [15.6, -39.2, Math.PI / 2, 'left', '광장'],
].map(Object.freeze));

// 광장의 돌등(2026-12-24, 21단계). 한 해가 지나면 불이 켜지고, 그 앞에서 한 해를 돌아본다(year-play.js). stand 는 주인공이 서는 자리
export const STONE_LAMP = Object.freeze({ x: 10.5, z: -20.5, r: 0.5, stand: Object.freeze({ x: 10.5, z: -18.5 }) });

// 지나가지 못하는 둥근 것 [x, z, 반지름]
export const COMMON_SOLIDS = Object.freeze([
  [FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r],
  ...Object.values(FACILITIES).map(p=>[p.x,p.z,p.r]),
  ...BENCHES.map(([x, z]) => [x, z, 0.75]),
  ...FLOWERBEDS,
  ...ROCKS,
  ...GROVE_TREES.map(([x, z]) => [x, z, GROVE_TRUNK]),
  ...SIGNPOSTS.map(([x, z]) => [x, z, 0.18]),
  ...TREE_SPOTS.map((t) => [t.x, t.z, 0.45]),
  ...Object.values(HIVE_SPOTS).map((h) => [h.x, h.z, 0.7]),
  ...ORCHARD_PROPS.map((p) => [p.x, p.z, p.r]),
  [STONE_LAMP.x, STONE_LAMP.z, STONE_LAMP.r],
  ...DOCK_SOLIDS, // 바닷가의 돌단(17단계)
].map(Object.freeze));
// (x, z) 에서 r 만큼 떨어진 안에 지나가지 못하는 것이 있는지
export const nearCommonSolid = (x, z, r = 0) => COMMON_SOLIDS.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr + r);

// ---- 벤치에 앉는 자리(2026-12-13 Claude, 사용자 결정 "벤치 앉기") ----
// 벤치 가운데 한 자리씩. y 는 앉는 면의 높이다(commons-view.js 의 앉는 판 윗면 0.45 + 0.05).
// stands 는 올라앉기 전에 서는 칸의 가운데들: 벤치 앞쪽이고, 벤치의 막힌 둘레에서 캐릭터 반지름(0.34)만큼 떨어져 있다.
// 앉은 것은 저장하지 않고 친구에게 보내지 않는다(친구 화면에는 벤치 앞에 서 있는 것으로 보인다)
export const BENCH_SEAT_Y = 0.5;
export const BENCH_SEATS = Object.freeze(BENCHES.map(([x, z, face], i) => {
  const stands = [];
  for (let cx = Math.floor(x) - 2; cx <= Math.floor(x) + 2; cx++) for (let cz = Math.floor(z) - 2; cz <= Math.floor(z) + 2; cz++) {
    const sx = cx + 0.5, sz = cz + 0.5, d = Math.hypot(sx - x, sz - z);
    const front = ((sx - x) * Math.sin(face) + (sz - z) * Math.cos(face)) / d;
    if (d >= 1.05 && d <= 1.3 && front > 0.3 && inside(PLAZA, sx, sz) && !nearCommonSolid(sx, sz, 0.34)) stands.push(Object.freeze({ x: sx, z: sz }));
  }
  return Object.freeze({ id: 'bench:' + i, x, y: BENCH_SEAT_Y, z, face, stands: Object.freeze(stands) });
}));

// ---- 그리기만 하는 흙길(중심선의 꺾이는 점 [x, z]) ----
// 집 북쪽 길은 (12, -12.5) 의 나무를 서쪽으로 돌아간다. 광장 안은 돌바닥이라 흙길을 그리지 않는다
export const COMMON_PATHS = Object.freeze([
  [[12, -0.4], [10.9, -5.5], [10.1, -10.5], [10.4, -13.6], [12, -15.4], [12, -16.5]],
  // 숲 입구와 광장 가는 길을 만나게 해 쉼터 숲길이 고립된 장식처럼 보이지 않게 한다.
  [[-1.5,-3],[1.2,-3.2],[4.3,-4.4],[7.5,-5.4],[10.9,-5.5]],
  [[23.5, -26], [26, -26], [32, -26.6], [39, -28.4], [46, -28]],
  [[12.5, -36.2], [12.5, -40], [11.8, -45], [12.2, -50]],
  [[46, -28], [50.5, -27.4], [54.6, -26.98], [57.6, -27.1], [59.3, -29.1], [60.5, -31.8], [61.3, -34.4], [61.3, -36.36], [60.46, -37.62], [60.1, -38.4], [60.2, -39.6]], // 깊은 숲 어귀까지(2026-12-26). 곤충과 씨앗 자리를 비켜 간다
  [[46, -28], [41, -23.2], [34.6, -19.4], [32, -16.2], [32, -13.4]],
].map((line) => Object.freeze(line.map(Object.freeze))));
export const COMMON_PATH_HALF = 0.85;
