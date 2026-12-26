// 마당 바깥의 바뀌지 않는 땅에서 걸을 수 있는 칸과 이음(2026-12-26에 character.js 에서 떼어 냈다)
// 나와 친구, 마을 주민이 같은 땅을 걸으므로 셈한 것을 함께 쓴다. 칸과 이음마다 한 번만 셈한다. 가구와 집 크기는 바뀌므로 여기 적지 않는다(character.js).
// 처음 누를 때 마을 전체를 한꺼번에 셈하면 화면이 끊긴다(2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요"). 그래서 warmWalkMap 이 놀이가 시작된 뒤 조금씩 미리 셈한다
import { OUTDOOR, TREES, TREE_RADIUS } from './parts.js';
import { onTrail, inShelterHouse, TRAIL_WEST } from './forest.js';
import { inWater } from './fishing.js';
import { inCommons, nearCommonSolid, COMMON_BOUNDS } from './commons.js';

export const RADIUS = 0.34; // 걷는 이의 반지름
// 칸을 가리키는 수. 글로 된 열쇠(state.js cellKey)보다 빨라 길 찾기에서만 쓴다
export const cellId = (x, y) => (x + 1024) * 4096 + (y + 1024);

// 나무줄기에 r 만큼 가까운지
export const nearTrunk = (x, z, r) => TREES.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < TREE_RADIUS + r);
const solidNear = (x, z, r) => inShelterHouse(x, z, r) || inWater(x, z, r) || nearTrunk(x, z, r) || nearCommonSolid(x, z, r);
// 걸을 수 있는 땅을 모두 싸는 칸의 상자. 이 밖은 셈하지 않는다(아주 먼 칸은 cellId 가 다른 칸과 겹친다)
const WEST = Math.min(TRAIL_WEST, Math.floor(COMMON_BOUNDS.x0)), EAST = Math.ceil(COMMON_BOUNDS.x1), NORTH = Math.floor(COMMON_BOUNDS.z0), SOUTH = Math.ceil(COMMON_BOUNDS.z1);
const opens = new Map(), nears = new Map(), edges = [new Map(), new Map()]; // edges: 동쪽 이음, 남쪽 이음

// 땅만 보았을 때 칸 가운데에 설 수 있는지: 바깥 상자(서쪽은 숲길 띠만)나 광장·초원·농원·잇는 길 안이고, 물과 줄기와 놓인 것에 걸리지 않는다
export function groundOpen(cx, cy) {
  if (!(cx >= WEST && cx <= EAST && cy >= NORTH && cy <= SOUTH)) return false;
  const id = cellId(cx, cy);
  let open = opens.get(id);
  if (open === undefined) {
    const x = cx + 0.5, z = cy + 0.5, box = cx >= TRAIL_WEST && cy >= OUTDOOR.z0 && cx < OUTDOOR.x1 && cy < Math.ceil(OUTDOOR.z1);
    open = (box || inCommons(x, z)) && !(cx < OUTDOOR.x0 && !onTrail(x, z, RADIUS)) && !solidNear(x, z, RADIUS);
    opens.set(id, open);
  }
  return open;
}
// 반 칸 안에 막힌 것이 있는지
function close(cx, cy) {
  const id = cellId(cx, cy);
  let near = nears.get(id);
  if (near === undefined) nears.set(id, near = solidNear(cx + 0.5, cy + 0.5, RADIUS + 0.5));
  return near;
}
// 이웃한 두 칸의 가운데를 잇는 직선이 고정 지형에 걸리는지. 두 칸 가운데가 모두 열려 있어도 그 사이가 둥근 것의 막힌 둘레에 걸릴 수 있다
// (2026-12-16 사용자 보고: 광장 벤치 앞의 두 설 칸 사이. 길은 찾았는데 걷지 못해 제자리에서 걸었다)
export function edgeBlocked(cx, cy, dx, dy) {
  const ax = dx < 0 ? cx - 1 : cx, ay = dy < 0 ? cy - 1 : cy, known = edges[dx ? 0 : 1], id = cellId(ax, ay); // 두 방향이 같은 열쇠를 쓰게 작은 쪽 칸에서 센다
  let hit = known.get(id);
  if (hit === undefined) {
    hit = false;
    // 두 칸 가운데 어느 쪽에서도 반 칸 안에 막힌 것이 없으면 그 사이도 열려 있다(대부분의 이음은 여기서 끝난다)
    const check = close(ax, ay) || close(ax + (dx ? 1 : 0), ay + (dy ? 1 : 0));
    for (let i = 1; check && i < 12 && !hit; i++) hit = solidNear(ax + 0.5 + (dx ? i / 12 : 0), ay + 0.5 + (dy ? i / 12 : 0), RADIUS);
    known.set(id, hit);
  }
  return hit;
}
export const inSolid = (x, z) => solidNear(x, z, RADIUS);
// 선 자리에서 (bx, bz) 까지의 직선이 고정 지형에 걸리는지(길 찾기의 첫 걸음에 쓴다. 선 자리는 칸 가운데가 아닐 수 있다)
export function lineBlocked(ax, az, bx, bz) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.09);
  for (let i = 1; i <= steps; i++) if (inSolid(ax + (bx - ax) * i / steps, az + (bz - az) * i / steps)) return true;
  return false;
}

// 아직 셈하지 않은 칸을 정해 준 시간(밀리초)만큼 셈한다. 다 했으면 true. 화면마다 조금씩 부른다(main.js)
let atX = WEST, atY = NORTH;
export function warmWalkMap(budget = 1, clock = () => performance.now()) {
  if (atY > SOUTH) return true;
  const end = clock() + budget;
  do {
    if (groundOpen(atX, atY)) { if (groundOpen(atX + 1, atY)) edgeBlocked(atX, atY, 1, 0); if (groundOpen(atX, atY + 1)) edgeBlocked(atX, atY, 0, 1); }
    if (++atX > EAST) { atX = WEST; atY++; }
  } while (atY <= SOUTH && clock() < end);
  return atY > SOUTH;
}
