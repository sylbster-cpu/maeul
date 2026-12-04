// 가끔 날아가는 새 (2026-12-04 사용자 결정, 정돈 둘째 묶음 "살아 있는 세계"). 「빈 들판이 살아있는 마을이 되기까지」의 생명체 칸.
// 25~60초(게임 시계)에 한 번, 한두 마리가 캐릭터 둘레 하늘을 바람 쪽으로 가로질러 날아간다. 드물게, 작게(GPT 검토: 새는 드물게).
// 그림자를 드리우지 않는다(작은 장식이 그림자를 매 화면 다시 그리게 하지 않게, view.js). 누를 수 없고 걷기를 막지 않는다.
// 움직임 줄이기를 켜면 날지 않는다
import * as THREE from './three.js';
import { WIND } from './wind.js';

export function createBirds(parent, { calm = false, rand = Math.random } = {}) {
  const body = new THREE.ConeGeometry(0.09, 0.42, 5).rotateX(Math.PI / 2);
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.08, 0, 0, -0.1, 0.42, 0, -0.04], 3));
  wingGeo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3e4650, roughness: 0.9, side: THREE.DoubleSide });
  function makeBird() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(body, mat));
    const left = new THREE.Mesh(wingGeo, mat), right = new THREE.Mesh(wingGeo, mat);
    right.scale.x = -1;
    g.add(left, right);
    g.userData = { left, right };
    g.visible = false;
    parent.add(g);
    return g;
  }
  const birds = [makeBird(), makeBird()];
  const flight = { on: false, t: 0, len: 0, from: new THREE.Vector3(), dir: new THREE.Vector3(), flock: 1 };
  let wait = 8 + rand() * 10; // 처음은 조금 일찍
  let flights = 0;
  const SPEED = 4.2, SPAN = 34;

  function launch(focus) {
    // 바람 쪽으로, 캐릭터 둘레를 가로지른다. 높이 6~8칸
    const side = (rand() - 0.5) * 10;
    const dir = new THREE.Vector3(WIND.dir.x, 0, WIND.dir.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), (rand() - 0.5) * 0.8).normalize();
    flight.dir.copy(dir);
    flight.from.set(focus.x - dir.x * SPAN / 2 - dir.z * side, 6 + rand() * 2, focus.z - dir.z * SPAN / 2 + dir.x * side);
    flight.t = 0; flight.len = SPAN / SPEED; flight.on = true;
    flight.flock = rand() < 0.4 ? 2 : 1;
    flights++;
    // 보이게 하는 그 자리에서 바로 날기 시작하는 곳에 둔다. 전에는 다음 화면에야 옮겨, 한 화면 동안 원점이나
    // 지난 비행의 끝에 나타날 수 있었다(GPT 사전 검토 2026-12-04)
    birds.forEach((b, i) => { b.visible = i < flight.flock; b.rotation.y = Math.atan2(dir.x, dir.z); if (b.visible) pose(b, i); });
  }
  // 날기 시작한 지 flight.t 초 된 자리와 날갯짓. 둘째 새는 조금 뒤 옆에서 따라온다. 날개를 퍼덕이다 가끔 미끄러진다
  function pose(b, i) {
    const d = flight.t * SPEED, back = i * 1.1, off = i * 0.9;
    b.position.set(flight.from.x + flight.dir.x * (d - back) - flight.dir.z * off, flight.from.y + 0.25 * Math.sin(flight.t * 1.3 + i), flight.from.z + flight.dir.z * (d - back) + flight.dir.x * off);
    const glide = Math.sin(flight.t * 0.9 + i) > 0.6;
    const flap = glide ? 0.15 : Math.sin(flight.t * 11 + i * 1.7) * 0.7;
    b.userData.left.rotation.z = flap; b.userData.right.rotation.z = -flap;
  }

  return {
    // focus: 캐릭터 자리. active: 마당에 있을 때만 난다
    update(dt, focus, active = true) {
      if (calm) return;
      if (!flight.on) {
        if (!active || !focus) return;
        wait -= dt;
        if (wait <= 0) { launch(focus); wait = 25 + rand() * 35; }
        return;
      }
      flight.t += dt;
      if (flight.t >= flight.len) { flight.on = false; birds.forEach((b) => { b.visible = false; }); return; }
      birds.forEach((b, i) => { if (b.visible) pose(b, i); });
    },
    // 자동 시험과 확인용: 지금 바로 한 번 날린다
    launch(focus) { if (!calm) launch(focus); },
    get state() {
      return { flying: flight.on, flights, flock: flight.flock, visible: birds.filter((b) => b.visible).length,
        t: +flight.t.toFixed(2), len: +flight.len.toFixed(2), at: birds.filter((b) => b.visible).map((b) => ({ x: +b.position.x.toFixed(2), y: +b.position.y.toFixed(2), z: +b.position.z.toFixed(2) })) };
    },
  };
}
