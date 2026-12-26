// 그림자 지도를 언제 다시 그릴지 정한다 (2026-12-02 사용자 결정 "그림자 비용 줄이기". 2026-12-26에 view.js 에서 떼어 쉼터와 함께 쓴다)
// 움직이며 그림자를 드리우는 것들(캐릭터, 낚싯대, 찌, 낚은 물고기, 문, 나무 잎)을 track 으로 알려 받는다.
// 지난번 그림자를 그린 뒤로 그중 하나라도 0.015칸 넘게 옮겨졌거나 조금이라도 돌았으면 이번 화면에 다시 그린다.
// 가구가 내려앉거나 사라질 때, 집이 커질 때, 장면이나 그림자 범위, 해의 방향이 바뀔 때는 force 나 busy 로 알린다.
// 그 밖에는 0.25초마다 한 번(빠뜨린 움직임이 있어도 오래 멈춰 보이지 않게). 0.25초는 게임 시계라(한 화면에 0.05초까지만
// 센다) 화면이 아주 느린 기기에서는 실제로 더 길다. 연못의 잠자리나 모닥불처럼 작고 늘 움직이는 장식은 일부러 추적하지 않는다:
// 추적하면 늘 매 화면 다시 그려 이 아낌이 없어진다. 그런 것의 그림자는 0.25초마다 따라간다(GPT 검토 PR #62)
const SHADOW_IDLE = 0.25, STIRRING = 1; // 누가 움직이는 동안에는 움직이는 것만 덧그리고, 멈춘 것까지는 1초마다 그린다. 가만히 있을 때는 나누지 않는다
const SWAY = 0.12; // 그동안 나무의 잎은 이만큼 돌아야 멈춘 것까지 다시 그린다. 잔잔한 흔들림은 1초마다 따라간다

// 그림자의 범위(가운데 mid, 반지름 r)가 보이는 땅 seen 을 다 담으면 null, 아니면 새로 놓을 자리.
// 앞서 옮긴 뒤로 화면이 간 쪽을 더 넉넉히 남긴다. 멀리 건너뛰었으면 화면의 가운데에 둔다. 다 담지 못하는 축은 2칸까지 봐준다
export function coverSeen(was, seen, r) {
  const mid = [0, 1].map((i) => (seen[i * 2] + seen[i * 2 + 1]) / 2), room = [0, 1].map((i) => r - 0.3 - (seen[i * 2 + 1] - seen[i * 2]) / 2);
  if (was && was.r === r && mid.every((m, i) => Math.abs(m - was.mid[i]) <= Math.max(room[i], 2))) return null;
  const went = was ? mid.map((m, i) => m - was.from[i]) : [0, 0], most = Math.max(...went.map(Math.abs)), k = was && most < 2 * r / 3 ? 1 / Math.max(most, 1e-6) : 0;
  return { mid: mid.map((m, i) => m + went[i] * k * Math.min(10, Math.max(0, room[i]) * 0.7)), from: mid, r };
}

// split(renderer, movers)를 넘기면 움직이는 것만 덧그린다(src/shadow-split.js). track 의 still 은 제자리에서 가끔 움직이는 것(나무 잎, 문)이다
export function createShadowPace(renderer, scene, split = null) {
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const tracked = new Set(), still = new Set(), lastSeen = new Map();
  const under = (obj) => { for (let o = obj.parent; o; o = o.parent) if (tracked.has(o) && !still.has(o)) return true; return false; };
  const movers = () => [...tracked].filter((o) => !still.has(o) && attached(o) && !under(o)), layers = split?.(renderer, movers);
  let forced = 2, idle = 0, long = 0, stir = 9, renders = 0, wholes = 0, frames = 0, forcedCount = 0;
  // 그래픽이 끊겼다 돌아오면 그림자 지도가 비어 있다. 처음처럼 두 화면을 다시 그린다
  renderer.domElement?.addEventListener('webglcontextrestored', () => { forced = 2; layers?.forget(); });
  // 다시 만들어 버리는 것(집을 새로 지을 때의 문)은 추적에서 뺀다. 빼지 않으면 버린 것을 계속 잡고 재어
  // 편집·카메라 돌리기·방 왕복마다 추적 수와 셈이 늘었다(GPT 검토 PR #62)
  function untrack(obj) { tracked.delete(obj); still.delete(obj); lastSeen.delete(obj); }
  const attached = (obj) => { for (let o = obj; o; o = o.parent) if (o === scene) return true; return false; };
  function movedSince(obj, turn = 0.02) {
    const e = obj.matrixWorld.elements, seen = lastSeen.get(obj);
    if (!seen || seen.visible !== obj.visible) return true; // 나타나거나 사라졌다
    if (!obj.visible) return false;
    const prev = seen.e;
    if (Math.abs(e[12] - prev[12]) > 0.015 || Math.abs(e[13] - prev[13]) > 0.015 || Math.abs(e[14] - prev[14]) > 0.015) return true;
    for (let i = 0; i < 11; i++) if (i % 4 !== 3 && Math.abs(e[i] - prev[i]) > turn) return true;
    return false;
  }
  function needed(dt, busy) {
    idle += dt; long += dt;
    if (layers) { stir += dt; for (const obj of tracked) if (!still.has(obj) && movedSince(obj)) { stir = 0; break; } }
    const split = stir < 0.4;
    if (forced > 0) { forced--; forcedCount++; return split ? 'all' : 'plain'; }
    if (busy) return split ? 'all' : 'plain';
    if (!split) { for (const obj of tracked) if (movedSince(obj)) return 'plain'; return idle >= SHADOW_IDLE ? 'plain' : null; }
    if (long >= STIRRING) return 'all';
    for (const obj of still) if (movedSince(obj, SWAY)) return 'all';
    return stir === 0 || idle >= SHADOW_IDLE ? 'movers' : null;
  }
  return {
    track(obj, { still: stays = false } = {}) { if (!obj) return; tracked.add(obj); if (stays) still.add(obj); },
    untrack,
    force() { forced = Math.max(forced, 1); },
    // 화면을 그리기 바로 앞에 부른다. 장면의 자리(updateMatrixWorld)를 먼저 셈해 두어야 한다
    frame(dt, busy = false) {
      frames++;
      const what = needed(dt, busy), all = what !== 'movers';
      renderer.shadowMap.needsUpdate = !!what; if (!what) return;
      idle = 0; renders++; if (all) { long = 0; wholes++; } layers?.next(what);
      for (const obj of tracked) if (!attached(obj)) untrack(obj); // 장면에서 빠진 것은 놓아 준다(안전망)
      for (const obj of tracked) if (all || !still.has(obj)) lastSeen.set(obj, { e: obj.matrixWorld.elements.slice(), visible: obj.visible });
    },
    // 자동 시험이 읽는다
    get counts() { return { shadowRenders: renders, shadowWholes: wholes, shadowFrames: frames, shadowForced: forcedCount, shadowTracked: tracked.size }; },
  };
}
