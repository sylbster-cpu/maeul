// 밭에서 거둔 것으로 만든 것을 집에 놓기 (11단계, 2026-12-16 사용자 결정 "집과 공동 쉼터 둘 다에 놓기").
// 가진 수는 농사 기록의 만든 수(farming.js madeCount)다. 놓을 수 있는 수는 "만든 수 − 이 집에 놓인 수"로 센다.
// 놓아도 농사 기록은 줄지 않는다. 치우면 다시 놓을 수 있다. 집과 공동 쉼터는 따로 센다: 만든 수만큼 집에도, 쉼터에도 놓을 수 있다
// (집 화면은 쉼터 서버에 놓인 것을 알지 못한다. 두 곳을 합쳐 세려면 농사 기록이나 집 저장에 쉼터의 일을 적어야 해서 하지 않았다).
// 주운 것(gathering.js checkFoundCommands)과 같이 이 제한은 놓는 사람의 새 조작(history.js guard)에서만 본다. 되돌리기·다시 하기,
// 불러오기·공유 링크·친구 집 구경은 막지 않는다. 그래서 만든 것보다 많이 놓인 집은 그대로 두고 더 놓지만 못하게 한다.
// three.js 를 부르지 않는다. 기록은 읽기만 한다.
import { PARTS, MADE_PARTS, GOOD_PARTS, CARE_PARTS, ISLE_PARTS, WOOD_PARTS } from './parts.js';
import { madeCount } from './farming.js';
import { careMade } from './care.js';
import { isleMade } from './isle.js';
import { madeOf as woodMade } from './wood.js';
import { goodCount, isShop } from './market.js';
import { validate as houseValidate, apply as houseApply, derive as houseDerive } from './state.js'; // 집 규칙

// 만든 것과 장터의 물건, 농원에서 거둔 것으로 만든 것(2026-12-24)을 같은 방식으로 센다. 앞의 둘은 농사 기록에, 마지막 것은 농원 기록(care.js)에 있다. 조개섬의 것(17단계)은 섬 기록(isle.js)에, 그늘숲의 것(18단계)은 그늘숲 기록(wood.js)에 있다
const KINDS = Object.freeze([...MADE_PARTS, ...GOOD_PARTS, ...CARE_PARTS, ...ISLE_PARTS, ...WOOD_PARTS]);
const madeKind = (part) => (typeof part === 'string' && Object.prototype.hasOwnProperty.call(PARTS, part) ? PARTS[part].made || PARTS[part].good || PARTS[part].care || PARTS[part].isle || PARTS[part].wood || null : null);
const ownedOf = (farm, care, isle, wood, k) => (PARTS[k].wood ? woodMade(wood, k) : PARTS[k].isle ? isleMade(isle, k) : PARTS[k].care ? careMade(care, k) : !farm ? 0 : PARTS[k].good ? goodCount(farm, k) : madeCount(farm, k));
const zero = () => Object.fromEntries(KINDS.map((k) => [k, 0]));
// 조사: 받침 있는 말 뒤에는 "을"·"이", 없는 말 뒤에는 "를"·"가"
const closed = (word) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 !== 0;
const eul = (word) => (closed(word) ? '을' : '를');
const iga = (word) => (closed(word) ? '이' : '가');

// 집 전체(마당과 방)에 놓인 만든 것의 수
export function placedMade(house) {
  const out = zero();
  for (const space of Object.values(house?.spaces || {})) {
    for (const obj of Object.values(space?.objects || {})) { const k = madeKind(obj?.part); if (k) out[k]++; }
  }
  return out;
}
// 종류마다 만든 수·놓인 수·더 놓을 수 있는 수. 꾸미기 목록과 안내 줄이 함께 쓴다. farm: 농사 기록, care: 농원 기록, isle: 섬 기록, wood: 그늘숲 기록(없으면 만든 것이 없다고 본다)
export function madeCounts(house, farm, care = null, isle = null, wood = null) {
  const placed = placedMade(house);
  return Object.fromEntries(KINDS.map((k) => { const owned = ownedOf(farm, care, isle, wood, k); return [k, { owned, placed: placed[k], available: Math.max(0, owned - placed[k]) }]; }));
}
// 꾸미기 목록의 버튼 아래 줄
export function madeShort({ owned, available }) {
  if (owned === 0) return '아직 없음';
  return available === 0 ? '다 놓음' : `남은 ${available}개`;
}
// 그 버튼을 골랐을 때 안내 줄
export function madeHint(kind, { owned, placed, available }) {
  const label = PARTS[kind].label;
  if (PARTS[kind].good) { // 장터의 물건
    const more = isShop(kind) ? ' 광장의 느티 장터에서 더 삽니다.' : '';
    if (owned === 0) return `가진 ${label}${iga(label)} 없습니다.${more}`;
    if (placed > owned) return `놓인 ${label} ${placed}개가 가진 ${owned}개보다 많습니다.${more}`;
    return available === 0 ? `가진 ${label} ${owned}개를 모두 놓았습니다.${more}` : `${label} ${available}개를 더 놓을 수 있습니다.`;
  }
  if (owned === 0) {
    return placed === 0 ? `아직 만든 ${label}${iga(label)} 없습니다. 광장 작업대에서 만듭니다.`
      : `이 집에 ${label} ${placed}개가 놓여 있지만 만든 것은 없습니다. 광장 작업대에서 만들면 더 놓을 수 있습니다.`;
  }
  if (placed === 0) return `만든 ${label} ${owned}개를 놓을 수 있습니다.`;
  if (placed > owned) return `놓인 ${label} ${placed}개가 만든 ${owned}개보다 많습니다. 더 놓으려면 광장 작업대에서 더 만들어야 합니다.`;
  if (available === 0) return `만든 ${label} ${owned}개를 모두 놓았습니다.`;
  return `만든 ${label} ${owned}개 가운데 ${placed}개를 놓았습니다. ${available}개 더 놓을 수 있습니다.`;
}
// 새 조작으로 보낼 명령들이 만든 것보다 많이 놓게 되지 않는가. 집의 복사본에 명령을 차례대로 집 규칙으로 적용해 보고 그 결과를 센다
// (gathering.js checkFoundCommands 와 같은 방식). 처음부터 만든 것보다 많이 놓인 집은 그보다 늘리지만 않으면 된다
export function checkMadeCommands(house, farm, cmds, care = null, isle = null, wood = null) {
  const list = Array.isArray(cmds) ? cmds : [];
  if (!house?.spaces) return { ok: true };
  if (!list.some((c) => c?.type === 'placeObject' && madeKind(c.part))) return { ok: true };
  const start = placedMade(house);
  const trial = JSON.parse(JSON.stringify(house)); // 집 상태는 글자로 저장되는 데이터뿐이다
  let derived = houseDerive(trial);
  for (const cmd of list) {
    if (!houseValidate(trial, derived, cmd).ok) continue;
    houseApply(trial, derived, cmd);
    derived = houseDerive(trial);
  }
  const count = placedMade(trial);
  for (const k of KINDS) {
    const owned = ownedOf(farm, care, isle, wood, k);
    if (count[k] <= owned || count[k] <= start[k]) continue;
    const label = PARTS[k].label;
    if (PARTS[k].good) return { ok: false, reason: owned === 0 ? `가진 ${label}${iga(label)} 없습니다${isShop(k) ? '. 광장의 느티 장터에서 삽니다' : ''}` : `가진 ${label} ${owned}개를 모두 놓았습니다` };
    return {
      ok: false,
      reason: owned === 0 ? `${label}${eul(label)} 아직 만들지 않았습니다. 광장 작업대에서 만듭니다`
        : `${label}${eul(label)} 더 놓으려면 광장 작업대에서 더 만들어야 합니다 (만든 것 ${owned}개, 놓인 것 ${start[k]}개)`,
    };
  }
  return { ok: true };
}
