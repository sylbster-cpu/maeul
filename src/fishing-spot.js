// 찌가 떨어질 자리(2026-12-24, 낚시 모습 고치기). three.js 를 부르지 않는다. 입질과 판정에는 관여하지 않는다.
// 낚싯대 끝은 몸에서 앞으로 2칸쯤 나가 있다(fishing-view.js ROD_LEN, ROD_REST). 찌가 그보다 가까우면 줄이 사람 쪽으로 되돌아와 보이므로,
// 늘 낚싯대 끝보다 바깥에 떨어뜨린다. 누른 쪽을 되도록 지키고, 그쪽에 자리가 없으면 가장 덜 돌린 쪽을 고른다
import { waterAt } from './fishing.js';
import { DOCK_DECKS } from './dock.js';

export const SPOT_NEAR = 2.8; // 가장 가까운 거리(낚싯대 끝에서 0.8칸쯤 바깥)
export const SPOT_FAR = 3.6; // 가장 먼 거리
export const SPOT_EDGE = 0.45; // 물가에서 이만큼은 안쪽

// 물이면서 나루와 배가 없는 곳
const open = (x, z, water) => waterAt(x, z, -SPOT_EDGE) === water && !(water === 'sea' && DOCK_DECKS.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1));
export function castSpot(from, aim, water) {
  const dx = aim.x - from.x, dz = aim.z - from.z, len = Math.hypot(dx, dz);
  // 발밑을 눌렀으면(방향이 없으면) 바다는 남쪽, 연못은 어느 쪽이든 물이 있는 쪽
  const turn = len > 1e-6 ? Math.atan2(dx, dz) : 0, want = Math.min(Math.max(len, SPOT_NEAR), SPOT_FAR);
  let best = null, least = Infinity;
  for (let i = 0; i <= 45; i++) for (const side of i ? [1, -1] : [1]) {
    const off = i * Math.PI / 45;
    if (off * 2 >= least) continue;
    for (let d = SPOT_NEAR; d <= SPOT_FAR + 1e-9; d += 0.1) {
      const k = Math.abs(d - want) < 0.05 ? want : d, x = from.x + Math.sin(turn + side * off) * k, z = from.z + Math.cos(turn + side * off) * k;
      const cost = off * 2 + Math.abs(k - want);
      if (cost < least && open(x, z, water)) { least = cost; best = { x, z }; }
    }
  }
  return best;
}
