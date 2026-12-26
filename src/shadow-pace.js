// 그림자 지도를 언제 다시 그릴지 정한다 (2026-12-02 사용자 결정 "그림자 비용 줄이기". 2026-12-26에 view.js 에서 떼어 쉼터와 함께 쓴다)
// 움직이며 그림자를 드리우는 것들(캐릭터, 낚싯대, 찌, 낚은 물고기, 문, 나무 잎)을 track 으로 알려 받는다.
// 지난번 그림자를 그린 뒤로 그중 하나라도 0.015칸 넘게 옮겨졌거나 조금이라도 돌았으면 이번 화면에 다시 그린다.
// 가구가 내려앉거나 사라질 때, 집이 커질 때, 장면이나 그림자 범위, 해의 방향이 바뀔 때는 force 나 busy 로 알린다.
// 그 밖에는 0.25초마다 한 번(빠뜨린 움직임이 있어도 오래 멈춰 보이지 않게). 0.25초는 게임 시계라(한 화면에 0.05초까지만
// 센다) 화면이 아주 느린 기기에서는 실제로 더 길다. 연못의 잠자리나 모닥불처럼 작고 늘 움직이는 장식은 일부러 추적하지 않는다:
// 추적하면 늘 매 화면 다시 그려 이 아낌이 없어진다. 그런 것의 그림자는 0.25초마다 따라간다(GPT 검토 PR #62)
const SHADOW_IDLE = 0.25;

export function createShadowPace(renderer, scene) {
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const tracked = new Set(), lastSeen = new Map();
  let forced = 2, idle = 0, renders = 0, frames = 0, forcedCount = 0;
  // 그래픽이 끊겼다 돌아오면 그림자 지도가 비어 있다. 처음처럼 두 화면을 다시 그린다
  renderer.domElement?.addEventListener('webglcontextrestored', () => { forced = 2; });
  // 다시 만들어 버리는 것(집을 새로 지을 때의 문)은 추적에서 뺀다. 빼지 않으면 버린 것을 계속 잡고 재어
  // 편집·카메라 돌리기·방 왕복마다 추적 수와 셈이 늘었다(GPT 검토 PR #62)
  function untrack(obj) { tracked.delete(obj); lastSeen.delete(obj); }
  const attached = (obj) => { for (let o = obj; o; o = o.parent) if (o === scene) return true; return false; };
  function movedSince(obj) {
    const e = obj.matrixWorld.elements, seen = lastSeen.get(obj);
    if (!seen || seen.visible !== obj.visible) return true; // 나타나거나 사라졌다
    if (!obj.visible) return false;
    const prev = seen.e;
    if (Math.abs(e[12] - prev[12]) > 0.015 || Math.abs(e[13] - prev[13]) > 0.015 || Math.abs(e[14] - prev[14]) > 0.015) return true;
    for (let i = 0; i < 11; i++) if (i % 4 !== 3 && Math.abs(e[i] - prev[i]) > 0.02) return true;
    return false;
  }
  function needed(dt, busy) {
    idle += dt;
    if (forced > 0) { forced--; forcedCount++; return true; }
    if (busy) return true;
    for (const obj of tracked) if (movedSince(obj)) return true;
    return idle >= SHADOW_IDLE;
  }
  return {
    track(obj) { if (obj) tracked.add(obj); },
    untrack,
    force() { forced = Math.max(forced, 1); },
    // 화면을 그리기 바로 앞에 부른다. 장면의 자리(updateMatrixWorld)를 먼저 셈해 두어야 한다
    frame(dt, busy = false) {
      frames++;
      const draw = renderer.shadowMap.needsUpdate = needed(dt, busy);
      if (!draw) return;
      idle = 0; renders++;
      for (const obj of tracked) if (!attached(obj)) untrack(obj); // 장면에서 빠진 것은 놓아 준다(안전망)
      for (const obj of tracked) lastSeen.set(obj, { e: obj.matrixWorld.elements.slice(), visible: obj.visible });
    },
    // 자동 시험이 읽는다
    get counts() { return { shadowRenders: renders, shadowFrames: frames, shadowForced: forcedCount, shadowTracked: tracked.size }; },
  };
}
