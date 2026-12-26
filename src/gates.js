// 다른 곳으로 드나드는 입구의 표시(2026-12-26 사용자 "이름표 없이도 다른 곳의 입구인지 드러내려면"). three.js 를 부르지 않는다.
// 다른 화면이나 다른 곳으로 들어가는 자리에는 어디나 같은 등불 한 쌍이 양옆에 선다. 다른 곳에는 이 등불을 쌍으로 세우지 않는다.
// 등불은 걷는 범위의 바깥이나 물 위에 있어 길을 막지 않는다. 그림은 gate-lights.js
import { SHELTER_HOUSE, shoreZ } from './parts.js';
import { THICKET } from './thicket.js';
import { DEEPWOOD } from './deepwood.js';
import { DOCK } from './dock.js';

const { x: PIER } = DOCK.pier;
// at: 사이의 가운데, lamps: 두 등불의 자리, face: 들어가는 쪽(라디안, 0 이 +z), mote: 안쪽에서 흘러나오는 것의 빛깔
export const GATES = Object.freeze([
  { id: 'thicket', at: [THICKET.x, THICKET.z + 0.5], lamps: [[THICKET.x - 2.05, THICKET.z + 0.35], [THICKET.x + 2.05, THICKET.z + 0.35]], face: Math.PI, mote: 0x9fe6ff },
  { id: 'deepwood', at: [DEEPWOOD.x, DEEPWOOD.z + 0.7], lamps: [[DEEPWOOD.x - 2.05, DEEPWOOD.z + 0.65], [DEEPWOOD.x + 2.05, DEEPWOOD.z + 0.65]], face: Math.PI, mote: 0xf6e27a },
  { id: 'dock', at: [PIER, shoreZ(PIER)], lamps: [[PIER - 1.15, shoreZ(PIER) + 0.35], [PIER + 1.15, shoreZ(PIER) + 0.35]], face: 0, mote: 0xffffff },
  { id: 'trail', at: [-14.6, -1.95], lamps: [[-14.75, -4.15], [-14.45, 0.2]], face: -Math.PI / 2, mote: 0xf2c56b },
  { id: 'shelter', at: [SHELTER_HOUSE.x + SHELTER_HOUSE.w / 2 + 0.5, SHELTER_HOUSE.z], lamps: [-1.5, 1.5].map((z) => [SHELTER_HOUSE.x + SHELTER_HOUSE.w / 2 + 0.35, SHELTER_HOUSE.z + z]), face: -Math.PI / 2, mote: 0xffd98a },
].map(({ at, lamps, ...g }) => Object.freeze({ ...g, at: Object.freeze(at), lamps: Object.freeze(lamps.map(Object.freeze)) })));

export const GLOW_NEAR = 2.5, GLOW_FAR = 9;
// 다가갈수록 밝아진다: 멀면 0, 앞에 서면 1
export function gateGlow(gate, who) {
  if (!who) return 0; const d = Math.hypot(who.x - gate.at[0], who.z - gate.at[1]), k = Math.max(0, Math.min(1, (GLOW_FAR - d) / (GLOW_FAR - GLOW_NEAR)));
  return k * k * (3 - 2 * k);
}
