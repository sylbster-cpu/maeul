// 마을 보관(src/keep.js)이 마을을 바꾸다 끊겼는가(2026-12-25). 되돌리는 일은 마을 화면이 한다.
// 섬, 그늘숲, 쉼터, 작은 연주는 반쯤 바뀐 기록 위에 적지 않도록 먼저 마을로 보낸다. 그 쪽들이 모든 기록의 규칙을 불러오지 않게 따로 둔다
export const BEFORE_KEY = 'maeul:before-keep'; // 바꾸기 전의 마을 한 벌. 바꾸는 동안에는 busy 가 1 이다
// 마을 화면이 되돌릴 수 있는 것만 끊긴 것으로 본다(keep.js 의 before 와 같은 조건). 되돌리지 못할 것을 끊겼다고 하면 다른 쪽을 영영 열지 못한다
export function keepBusy(storage) { try { const d = JSON.parse(storage.getItem(BEFORE_KEY)); return d?.busy === 1 && d.version === 1 && !!d.parts && typeof d.parts === 'object' && !Array.isArray(d.parts) && Object.values(d.parts).every((v) => typeof v === 'string'); } catch { return false; } }
