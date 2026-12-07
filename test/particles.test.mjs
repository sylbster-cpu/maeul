// 입자 기계(src/particles.js, 2026-12-02 "입자 기계 정리"). 화면 없이 설정 칸대로 알갱이가 나고 움직이는지 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, step, PRESETS, LOOKS } from '../src/particles.js';
import { seededRandom } from '../src/forest.js';

const run = (p, dt = 0.05, max = 400) => { let n = 0; while (n < max && step(p, dt)) n++; return n; };

test('그리는 모양은 넷이고, 모르는 모양은 받지 않는다', () => {
  assert.deepEqual([...LOOKS], ['dust', 'star', 'spark', 'leaf']);
  assert.throws(() => spawn({ look: 'smoke' }));
});

test('같은 씨앗이면 같은 알갱이가 난다', () => {
  const a = spawn(PRESETS.puff(1, 0, 2, { count: 5 }), seededRandom(7));
  const b = spawn(PRESETS.puff(1, 0, 2, { count: 5 }), seededRandom(7));
  assert.equal(a.length, 5);
  assert.deepEqual(a.map((p) => [p.x, p.z, p.vx, p.size0]), b.map((p) => [p.x, p.z, p.vx, p.size0]));
});

test('먼지(예전 puff): 둘레로 퍼지며 곧 느려지고, 커지며 옅어지고, 사는 시간이 지나면 사라진다', () => {
  const [p] = spawn(PRESETS.puff(0, 0, 0, { count: 1, spread: 0.5, life: 0.5, size: 0.3 }), seededRandom(3));
  const r0 = Math.hypot(p.x, p.z), size0 = p.size0;
  assert.ok(Math.abs(p.y - 0.05) < 1e-9, '땅에서 조금 위에서 난다');
  step(p, 0.1);
  const r1 = Math.hypot(p.x, p.z);
  assert.ok(r1 > r0, '바깥으로 퍼진다');
  for (let i = 0; i < 3; i++) step(p, 0.1); // k = 0.8: 1.6k 를 넘어 멈춘다
  const r2 = Math.hypot(p.x, p.z);
  step(p, 0.05);
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - r2) < 1e-9, '나이 0.625 뒤에는 퍼지지 않는다');
  assert.ok(p.size > size0 && p.alpha < 0.1, '커지고 옅어진다');
  assert.equal(step(p, 0.2), false, '사는 시간이 지나면 사라진다');
});

test('반짝임(예전 sparkle): 기다렸다 나타나 부풀었다 줄고, 빛이 돈다', () => {
  const ps = spawn(PRESETS.sparkle(0, 1, 0, { count: 20, radius: 1, life: 0.8 }), seededRandom(5));
  for (const p of ps) {
    assert.ok(p.delay >= 0 && p.delay <= 0.25);
    assert.ok(p.life >= 0.8 * 0.7 - 1e-9 && p.life <= 0.8 * 1.3 + 1e-9);
    assert.ok(Math.hypot(p.x, p.z) <= 1 + 1e-9 && p.y >= 1 && p.y <= 1.6);
    assert.equal(p.size, 0, '처음에는 보이지 않는다');
  }
  const p = ps[0];
  let biggest = 0;
  while (step(p, 0.02)) biggest = Math.max(biggest, p.size);
  assert.ok(Math.abs(biggest - p.size0) < 0.05, '가장 클 때 제 크기');
});

test('낙엽(예전 leaf): 흔들리며 떨어지고 맴돌며, 땅에 닿으면 사라진다', () => {
  const [p] = spawn(PRESETS.leaf(0, 0.5, 0, 0x5e9a4a, { count: 1 }), seededRandom(9));
  assert.ok(p.vy <= -0.9 && p.vy >= -1.4);
  const y0 = p.y, n = run(p);
  assert.ok(p.y < y0, '떨어진다');
  assert.ok(n * 0.05 < p.life, '사는 시간보다 먼저 땅에 닿아 사라진다');
  assert.ok(p.rz > 0, '맴돈다');
});

test('흩날림(예전 drift): 한 방향으로 흐르며 낮게 튀고, 들어올 때와 나갈 때 옅다', () => {
  const dir = { x: 1, z: 0 };
  const ps = spawn(PRESETS.drift(0, 0.15, 0, dir, { count: 4, colors: [1, 2] }), seededRandom(11));
  assert.deepEqual(ps.map((p) => p.color), [1, 2, 1, 2], '빛깔을 돌려 쓴다');
  assert.deepEqual(ps.map((p) => +p.delay.toFixed(2)), [0, 0.12, 0.24, 0.36], '하나씩 늦게 나선다');
  const p = ps[0];
  assert.equal(p.alpha, 0);
  let maxY = 0, maxA = 0;
  const x0 = p.x;
  while (step(p, 0.02)) { maxY = Math.max(maxY, p.y - 0.15); maxA = Math.max(maxA, p.alpha); }
  assert.ok(p.x > x0 + 1, 'dir 쪽으로 흐른다');
  assert.ok(maxY > 0.2 && maxY <= 0.36, '낮게 튄다: ' + maxY);
  assert.ok(maxA > 0.95, '가운데에서는 진하다');
});

test('새 칸: 중력과 공기 저항, 사라질 때 다음 기계(폭죽의 펑)', () => {
  const s = { look: 'star', count: 1, life: 1, speed: 0, velocity: { x: 0, y: 2, z: 0 }, gravity: 4, drag: 0.5, onDeath: { look: 'star', count: 10 } };
  const [p] = spawn(s, seededRandom(1));
  let top = p.y;
  while (step(p, 0.02)) top = Math.max(top, p.y);
  assert.ok(top > 0.2 && p.vy < 0, '올라갔다가 떨어진다');
  assert.equal(p.settings.onDeath.count, 10, '사라질 때 뿜을 설정을 지닌다(뿜기는 fx.js)');
});

test('기다리는 동안은 보이지 않고(진하기 0) 빠르기대로 움직이며, 나타난 뒤에 보인다 (GPT 검토 PR #62)', () => {
  const [p] = spawn({ look: 'star', count: 1, life: 1, delay: [0.3, 0.3], velocity: { x: 0, y: 1, z: 0 } }, seededRandom(2));
  assert.equal(p.alpha, 0, '처음부터 숨는다');
  const y0 = p.y;
  step(p, 0.2);
  assert.equal(p.alpha, 0, '기다리는 동안 숨는다');
  assert.ok(p.y > y0, '기다리는 동안에도 움직인다(예전 반짝임과 같다)');
  step(p, 0.2);
  assert.equal(p.alpha, 1, '나타난 뒤에는 보인다(진하기 칸이 없으면 1)');
});

test('공 모양(sphere): 위아래까지 사방으로 고르게 튄다', () => {
  const ps = spawn({ look: 'spark', count: 400, shape: { kind: 'sphere', radius: 0.5 }, speed: 2 }, seededRandom(4));
  let up = 0, east = 0, sumY = 0;
  for (const p of ps) {
    assert.ok(Math.abs(Math.hypot(p.x, p.y, p.z) - 0.5) < 1e-9, '공의 겉에서 난다');
    assert.ok(Math.abs(Math.hypot(p.vx, p.vy, p.vz) - 2) < 1e-9, '바깥으로 처음 빠르기대로 튄다');
    assert.ok(p.vx * p.x + p.vy * p.y + p.vz * p.z > 0, '난 자리에서 바깥쪽으로');
    if (p.vy > 0) up++;
    if (p.vx > 0) east++;
    sumY += p.vy;
  }
  assert.ok(up > 160 && up < 240 && east > 160 && east < 240, `위아래·좌우로 고르다: 위 ${up}, 동 ${east}`);
  assert.ok(Math.abs(sumY / 400) < 0.25, '위아래 어느 쪽으로도 몰리지 않는다');
});

test('불씨가 닿는 자리는 화면 박자가 달라도 같다', () => {
  // 2026-12-04 GPT 검토: 초당 60장에서 3.99칸, 20장에서 3.77칸 올랐다(목표 4.1칸)
  const from = { x: 1, y: 0.2, z: 5 }, to = { x: 3, y: 4.3, z: 4 };
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 1 / 20, 0.05, 0.07]) {
    const [shell] = spawn(PRESETS.firework(from, to, { fuse: 0.6 }), seededRandom(6));
    while (step(shell, dt));
    assert.ok(Math.hypot(shell.x - to.x, shell.y - to.y, shell.z - to.z) < 1e-6, `dt ${dt}: ${[shell.x, shell.y, shell.z]}`);
  }
});
test('작은 불꽃(firework): 쏘는 알갱이 하나가 느려지며 올라 꼭대기에 닿고, 사라지는 자리에서 불티가 터져 곧 느려지며 내려앉는다', () => {
  const from = { x: 1, y: 0.2, z: 5 }, to = { x: 3, y: 3.9, z: 4 };
  const s = PRESETS.firework(from, to, { fuse: 0.6 });
  const shells = spawn(s, seededRandom(6));
  assert.equal(shells.length, 1, '쏘는 알갱이는 하나');
  const [shell] = shells;
  assert.equal(shell.look, 'spark');
  assert.deepEqual([shell.x, shell.y, shell.z], [1, 0.2, 5]);
  // 처음 0.1초에 간 거리가 끝 0.1초에 간 거리보다 훨씬 길다(빠르게 솟고 꼭대기에서 멎는다)
  const dt = 1 / 60;
  let t = 0, firstLeg = 0, y5 = 0;
  while (step(shell, dt)) { t += dt; if (t <= 0.1 + 1e-9) firstLeg = shell.y - 0.2; if (t <= 0.5 + 1e-9) y5 = shell.y; }
  assert.ok(Math.abs(t - 0.6) < 0.03, `사는 시간(도화선)만큼 산다: ${t}`);
  assert.ok(Math.hypot(shell.x - 3, shell.y - 3.9, shell.z - 4) < 0.15, `터질 자리에 닿는다: ${[shell.x, shell.y, shell.z]}`);
  assert.ok(firstLeg > (shell.y - y5) * 3, `느려지며 오른다: 처음 ${firstLeg}, 끝 ${shell.y - y5}`);
  // 사라질 때 그 자리에서 뿜을 설정(뿜기는 fx.js 가 한다)
  const burst = spawn({ ...s.onDeath, at: { x: shell.x, y: shell.y, z: shell.z } }, seededRandom(8));
  assert.ok(burst.length >= 12 && burst.length <= 30, `작다(영상의 폭죽 200개와 달리): ${burst.length}`);
  assert.ok(burst.every((p) => p.look === 'spark'), '불티로 그린다(밝은 모래 위에서도 보이게)');
  assert.ok(new Set(burst.map((p) => p.color)).size >= 3, '빛깔을 돌려 쓴다');
  const far = burst.map((p) => {
    const start = { x: p.x, y: p.y, z: p.z };
    let reach = 0, speedEnd = 0, alphaEnd = 1;
    while (step(p, dt)) { reach = Math.max(reach, Math.hypot(p.x - start.x, p.z - start.z)); speedEnd = Math.hypot(p.vx, p.vz); alphaEnd = p.alpha; }
    return { reach, speedEnd, alphaEnd, life: p.life };
  });
  assert.ok(far.every((f) => f.reach < 2), `멀리 흩어지지 않는다: ${Math.max(...far.map((f) => f.reach))}`);
  assert.ok(far.every((f) => f.speedEnd < 0.6), '공기 저항으로 곧 느려진다');
  assert.ok(far.every((f) => f.alphaEnd < 0.15 && f.life <= 1.2 + 1e-9), '1초 남짓에 옅어지며 사라진다');
});
