// 마을 보관(src/keep.js)이 마을을 바꾸다 끊겼는가(2026-12-25). 되돌리는 일은 마을 화면이 한다.
// 섬, 그늘숲, 쉼터, 작은 연주는 반쯤 바뀐 기록 위에 적지 않도록 먼저 마을로 보낸다. 그 쪽들이 모든 기록의 규칙을 불러오지 않게 따로 둔다
export const BEFORE_KEY = 'maeul:before-keep'; // 바꾸기 전의 마을 한 벌. 바꾸는 동안에는 busy 가 1 이다
export function keepBusy(storage) { try { return JSON.parse(storage.getItem(BEFORE_KEY))?.busy === 1; } catch { return false; } }
