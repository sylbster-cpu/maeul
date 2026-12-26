// 놀이가 시작된 뒤 화면마다 조금씩 미리 해 두는 일(2026-12-26 사용자 보고 "나무 등을 누르고 다른 곳으로 걸을 때 끊겨요")
// ① 걸을 수 있는 땅의 셈(walk-map.js). 전에는 처음 누를 때 한꺼번에 했다.
// ② 아직 화면에 나오지 않은 물건을 그리는 프로그램과 무늬. 전에는 걷다가 물건이 처음 화면에 들어오는 순간에 만들었다.
// ③ 처음 보일 때 짓는 모형(곤충). makes: 하나를 지어 돌려주는 함수들. 장면에 붙이지 않고 준비만 한다
// 여는 시간은 늘리지 않는다: 첫 화면이 나온 다음에 시작하고, 한 화면에 BUDGET 밀리초쯤만 쓴다. 프로그램을 하나 만들었으면 GAP 만큼의 화면을 쉰다
import { warmWalkMap } from './walk-map.js';

const BUDGET = 1.5, REST = 20, GAP = 2; // REST: 처음 이만큼의 화면은 아무것도 하지 않는다

export function createWarmUp({ renderer, scene, camera, fx, outside }, { makes = [], clock = () => performance.now() } = {}) {
  let walk = false, jobs = null, made = 0, rest = REST, lost = false;
  // 그래픽이 끊기면 만들어 둔 프로그램이 모두 사라진다. 돌아오면 처음부터 다시 준비한다
  renderer.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  renderer.domElement.addEventListener('webglcontextrestored', () => { lost = false; jobs = null; rest = REST; });
  // 재질마다 그것을 쓰는 물건 하나씩. 한 재질을 여러 꼴(하나씩, 여럿을 한 번에, 뼈대)로 쓰면 꼴마다 프로그램이 다르다
  function collect(scene) {
    const seen = new Set(), out = [];
    scene.traverse((o) => {
      if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const kind = `${o.isInstancedMesh ? 'i' : ''}${o.isSkinnedMesh ? 's' : ''}${o.receiveShadow ? 'r' : ''}${o.instanceColor ? 'c' : ''}`;
      const key = [o.material].flat().map((m) => m.uuid).join() + kind;
      if (!seen.has(key)) { seen.add(key); out.push(o); }
    });
    return out;
  }
  const apart = new WeakSet(); // 지어 두었지만 아직 장면에 붙이지 않은 것
  function make(build) { try { const drawn = collect(build()); for (const o of drawn) apart.add(o); jobs.push(...drawn); } catch (error) { console.warn('미리 짓지 못했습니다', error); } }
  const inScene = (o) => { while (o.parent) o = o.parent; return o === scene; }; // 그 사이 치운 물건은 준비하지 않는다
  function draw(o) {
    if (!inScene(o) && !apart.has(o)) return;
    try {
      renderer.compile(o, camera, scene); // 만들라고 맡기기만 한다. 다 만들어지기를 기다리지 않는다
      for (const m of [o.material].flat()) if (m.map?.image) renderer.initTexture(m.map);
    } catch (error) { console.warn('미리 준비하지 못했습니다', error); } // 못 해도 화면에 나올 때 만들어진다
    made++;
  }
  return {
    get state() { return { walk, left: jobs ? jobs.length : null, made }; }, // 자동 시험이 읽는다. left 가 0이면 다 했다
    // 화면마다 부른다. 다 했으면 아무것도 하지 않는다
    step() {
      if (lost || jobs?.length === 0) return;
      if (rest > 0) { rest--; return; }
      const end = clock() + BUDGET;
      if (!walk) { walk = warmWalkMap(BUDGET, clock); return; } // 누르는 일이 먼저다
      if (!jobs) { fx?.prepare(outside); fx?.prepare(scene); jobs = [...makes, ...collect(scene).reverse()]; } // 걸음의 먼지는 scene 에, 나뭇잎은 outside 에 붙는다
      const known = renderer.info.programs.length;
      while (jobs.length && clock() < end) { const job = jobs.pop(); if (typeof job === 'function') { make(job); break; } draw(job); if (renderer.info.programs.length > known) { rest = GAP; break; } }
    },
  };
}
