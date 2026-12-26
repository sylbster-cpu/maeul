// 놀이가 시작된 뒤 화면마다 조금씩 미리 해 두는 일(2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요")
// ① 걸을 수 있는 땅의 셈(walk-map.js). 전에는 처음 누를 때 한꺼번에 했다.
// ② 아직 화면에 나오지 않은 물건을 그리는 프로그램과 무늬. 전에는 걷다가 물건이 처음 화면에 들어오는 순간에 만들었다.
// 여는 시간은 늘리지 않는다: 첫 화면이 나온 다음에 시작하고, 한 화면에 BUDGET 밀리초쯤만 쓴다. 다 하면 끝난다
import { warmWalkMap } from './walk-map.js';

const BUDGET = 1.5, REST = 20; // REST: 처음 이만큼의 화면은 아무것도 하지 않는다

export function createWarmUp({ renderer, scene, camera, fx, outside, clock = () => performance.now() }) {
  let walk = false, jobs = null, made = 0, rest = REST;
  // 재질마다 그것을 쓰는 물건 하나씩. 한 재질을 여러 꼴(하나씩, 여럿을 한 번에, 뼈대)로 쓰면 꼴마다 프로그램이 다르다
  function collect() {
    const seen = new Set(), out = [];
    scene.traverse((o) => {
      if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const kind = `${o.isInstancedMesh ? 'i' : ''}${o.isSkinnedMesh ? 's' : ''}${o.receiveShadow ? 'r' : ''}${o.instanceColor ? 'c' : ''}`;
      const key = [o.material].flat().map((m) => m.uuid).join() + kind;
      if (!seen.has(key)) { seen.add(key); out.push(o); }
    });
    return out;
  }
  function draw(o) {
    try {
      renderer.compile(o, camera, scene); // 만들라고 맡기기만 한다. 기다리지 않으므로 화면이 멈추지 않는다
      for (const m of [o.material].flat()) if (m.map?.image) renderer.initTexture(m.map);
    } catch (error) { console.warn('미리 준비하지 못했습니다', error); } // 못 해도 화면에 나올 때 만들어진다
    made++;
  }
  return {
    get state() { return { walk, left: jobs ? jobs.length : null, made }; }, // 자동 시험이 읽는다
    // 화면마다 부른다. 다 했으면 true
    step() {
      if (rest > 0) { rest--; return false; }
      const end = clock() + BUDGET;
      if (!walk) { walk = warmWalkMap(BUDGET, clock); return false; } // 누르는 일이 먼저다
      if (!jobs) { fx?.prepare(outside); jobs = collect().reverse(); }
      while (jobs.length && clock() < end) draw(jobs.pop());
      return !jobs.length;
    },
  };
}
