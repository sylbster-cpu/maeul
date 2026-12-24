// 바닷가의 나루와 돌단이 놓인 자리(2026-12-24, 17단계). 화면(dock-view.js), 흐름(dock-play.js), 걷기(commons.js 의 막힌 것), 마을 안내가 함께 쓴다. three.js 를 부르지 않는다
import { shoreZ } from './parts.js';

const X = 22.5;
export const DOCK = Object.freeze({
  // 나루: 물가에서 바다로 뻗는다. 배는 그 서쪽에 매여 있다. stand 는 배를 타려고 서는 자리(모래 위)
  pier: Object.freeze({ x: X, z: shoreZ(X) - 0.5, len: 4 }),
  boat: Object.freeze({ x: X - 1.6, z: shoreZ(X) + 2.2, stand: Object.freeze({ x: X, z: 29.5 }) }),
  // 돌단: 섬에서 찾은 것을 하나씩 올려 둔다
  shelf: Object.freeze({ x: 26.5, z: 27.8, stand: Object.freeze({ x: 26.5, z: 29.5 }) }),
});
// 찌를 던지지 못하는 곳 [x0, z0, x1, z1]: 나루의 널판과 매여 있는 배(fishing-spot.js)
export const DOCK_DECKS = Object.freeze([[X - 1.15, 0, X + 1.15, shoreZ(X) + 3.95], [X - 2.7, shoreZ(X) - 0.1, X - 0.5, shoreZ(X) + 4.5]].map(Object.freeze));
// 지나가지 못하는 둥근 것 [x, z, 반지름]
export const DOCK_SOLIDS = Object.freeze([-0.95, 0, 0.95].map((dx) => Object.freeze([DOCK.shelf.x + dx, DOCK.shelf.z - 0.1, 0.72])));
