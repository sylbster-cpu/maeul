// 꾸미기 목록과 장터, 화환 만들기에 쓰는 가구 그림(2026-12-25 view.js 에서 떼어 냄).
// 전에는 여는 동안 백 가지 남짓을 한꺼번에 그려 첫 화면이 늦었다(컨테이너에서 1.9초). 지금은 보일 때 그린다.
// 그림 요소를 먼저 주고, 그려지면 채운다. 목록을 보는 동안에는 보이는 것부터 한 화면에 둘씩 그린다
import * as THREE from './three.js';

const EACH = 2; // 한 화면에 그리는 수
const REST = 5; // 그릴 것이 없은 지 이만큼 지나면 그림판을 닫는다(초). 휴대폰은 그림판을 여럿 두지 못한다

export function createThumbs({ ids, makeObject, size = 112 }) {
  const known = new Set(ids), made = new Map(), waiting = new Map();
  const wanted = [];
  let studio = null, broken = false, losses = 0, rest = 0;

  function open() {
    if (studio || broken) return studio;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { broken = true; return null; }
    renderer.setSize(size, size, false);
    const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b8a8, 1.5));
    key.position.set(-3, 8, 6);
    scene.add(key);
    studio = { renderer, scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100) };
    return studio;
  }
  function close() { studio?.renderer.dispose(); studio?.renderer.forceContextLoss?.(); studio = null; }

  function finish(id, src) {
    made.set(id, src);
    if (src) for (const img of waiting.get(id) || []) img.src = src;
    waiting.delete(id);
  }
  // 하나를 그린다. 그리지 못하면 빈 글(그림 없이 이름만 보인다)
  function draw(id) {
    const s = open();
    if (!s) { finish(id, ''); return; }
    const { renderer, scene, camera: c } = s, node = makeObject(id);
    scene.add(node);
    const bounds = new THREE.Box3().setFromObject(node), center = bounds.getCenter(new THREE.Vector3());
    const half = Math.max(bounds.getSize(new THREE.Vector3()).length() / 2 * 0.86, 0.7);
    c.left = -half; c.right = half; c.top = half; c.bottom = -half;
    c.updateProjectionMatrix();
    c.position.copy(center).add(new THREE.Vector3(1, 0.85, 1).normalize().multiplyScalar(30));
    c.lookAt(center);
    renderer.render(scene, c);
    const lost = renderer.getContext().isContextLost(), src = lost ? '' : renderer.domElement.toDataURL('image/png');
    scene.remove(node);
    node.traverse((o) => { if (o.geometry?.userData.temp) o.geometry.dispose(); if (o.material?.userData?.temp) o.material.dispose(); }); // 주운 것의 그림
    if (lost && ++losses < 3) { close(); return; } // 휴대폰이 그림판을 거둬 갔다. 다시 연다(세 번까지)
    finish(id, src);
  }

  const seen = (id) => waiting.get(id).some((img) => img.getClientRects().length > 0);
  // 다음에 그릴 것: 달라고 한 것, 목록을 보고 있으면 보이는 것, 그다음 나머지
  function next(looking) {
    while (wanted.length && made.has(wanted[0])) wanted.shift();
    if (wanted.length) return wanted[0];
    if (!looking || !waiting.size) return null;
    const left = [...waiting.keys()];
    return left.find(seen) || left[0];
  }
  // 그림 요소. 아직 그리지 않았으면 비어 있다가 채워진다. 없는 종류면 null
  function picture(id) {
    if (!known.has(id)) return null;
    const img = new Image(); img.alt = '';
    if (made.has(id)) { if (made.get(id)) img.src = made.get(id); } else waiting.set(id, [...(waiting.get(id) || []), img]);
    return img;
  }

  return {
    picture,
    // 목록 밖(장터, 작업대, 한 해 돌아보기)에서 지금 보일 그림. 목록을 보고 있지 않아도 다음 화면에 그린다
    want(id) { const img = picture(id); if (img && !made.has(id)) wanted.push(id); return img; },
    get left() { return known.size - made.size; }, // 자동 시험이 읽는다
    // 화면 하나가 끝날 때 부른다(main.js). looking: 꾸미기 목록을 보고 있다
    update(dt, looking = false) {
      for (let n = 0; n < EACH; n++) {
        const id = next(looking);
        if (!id) { if (n === 0 && studio && (rest += dt) > REST) close(); return; }
        rest = 0;
        try { draw(id); } catch (error) { console.warn('목록 그림을 그리지 못했습니다: ' + id, error); finish(id, ''); } // 그림 하나 때문에 게임이 멈추지 않게 한다
        if (!made.has(id)) return; // 그림판을 잃었다. 다음 화면에 다시 연다
      }
    },
  };
}
