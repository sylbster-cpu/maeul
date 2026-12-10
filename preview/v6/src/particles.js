// 입자 기계 (2026-12-02 사용자 결정 "입자 기계 정리", docs/GAME_PRINCIPLES.md 「이 폭죽의 정체」 파티클 편).
// 불·폭죽·꽃잎·번개가 같은 기계의 설정 칸만 다르듯, 먼지·반짝임·낙엽·흩날림을 같은 기계 하나가 설정 칸으로 만든다.
// three.js 를 부르지 않는다. 알갱이의 자리·크기·투명도만 셈하고, 그리기는 fx.js 가 맡는다(그래서 단위 시험으로 본다).
//
// 설정 칸 (영상의 칸 이름을 괄호에 적었다)
//   look           그리는 모양(Renderer): 'dust' 흐린 동그라미, 'star' 네 갈래 빛(빛 더하기), 'spark' 빛깔 있는 네 갈래 불티(덮어 칠하기), 'leaf' 마름모 잎
//   count          한꺼번에 몇 개(Emission)
//   at             나오는 자리 {x, y, z}
//   shape          나오는 곳(Shape): ring(둘레로 퍼짐) · disc(둥근 판 안 무작위) · box(네모 안 무작위) · line(한 방향 뒤로 줄)
//                  · sphere(공 모양, 위아래까지 사방으로 튐. 폭죽의 "펑")
//   life           사는 시간(Start Lifetime) [가장 짧게, 가장 길게]
//   delay          나타나기까지 기다림 [가장 짧게, 가장 길게] 또는 { step } (알갱이마다 그만큼씩 늦게).
//                  기다리는 동안은 보이지 않고(진하기 0) 빠르기대로 움직인다(예전 반짝임이 그랬다). 나이(0~1)는 나타난 뒤부터 센다
//   size           크기 [가장 작게, 가장 크게]
//   speed          처음 빠르기(Start Speed) [가장 느리게, 가장 빠르게]. ring·sphere 는 바깥으로, line 은 dir 쪽으로
//   velocity       모든 알갱이에 더하는 빠르기 {x, y, z} (떠오르기·떨어지기). 칸마다 [작게, 크게] 범위도 된다
//   gravity        중력(Gravity Modifier). 초당 빠르기를 아래로 이만큼 더한다
//   drag           공기 저항(Drag). 초당 빠르기를 이 비율만큼 줄인다
//   speedOverLife  나이(0~1)에 따른 빠르기 배율
//   sizeOverLife   나이에 따른 크기 배율(Size over Lifetime)
//   alphaOverLife  나이에 따른 진하기(Color over Lifetime 의 투명도)
//   heightOverLife 나이에 따른 높이(나온 높이에서 더함). 주면 위아래 빠르기 대신 이것을 쓴다
//   rotOverLife    나이에 따른 화면 속 돌기(라디안)
//   spin           초당 도는 양(잎이 맴돈다)
//   tumble         { freq, amount } 앞뒤로 뒤척임(잎)
//   sway           { freq, amount, across } 좌우로 흔들림(Noise). across 면 나아가는 방향의 옆으로
//   floor          이 높이 아래로 내려가면 사라진다
//   color          빛깔(숫자 하나 또는 [숫자...] 알갱이마다 돌려 씀)
//   onDeath        사라질 때 그 자리에서 이 설정으로 다시 뿜는다(Sub Emitter, 폭죽의 "펑")
import { WIND } from './wind.js';
export const LOOKS = Object.freeze(['dust', 'star', 'spark', 'leaf']);

const pick = (range, rand) => (Array.isArray(range) ? range[0] + (range[1] - range[0]) * rand() : range ?? 0);

// 설정 하나로 알갱이들을 만든다. rand 를 주면 같은 수열로 같은 알갱이가 나온다(시험용)
export function spawn(settings, rand = Math.random) {
  const s = settings;
  if (!LOOKS.includes(s.look)) throw new TypeError('그리는 모양이 필요합니다: ' + s.look);
  const at = s.at || { x: 0, y: 0, z: 0 };
  const out = [];
  const count = Math.max(0, Math.floor(s.count ?? 1));
  for (let i = 0; i < count; i++) {
    const shape = s.shape || { kind: 'point' };
    let ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0;
    if (shape.kind === 'ring') {
      const a = (i / count) * Math.PI * 2 + rand() * (shape.jitter ?? 0.6);
      dx = Math.cos(a); dz = Math.sin(a);
      ox = dx * ((shape.rx ?? 0) + (shape.radius ?? 0)); oz = dz * ((shape.rz ?? 0) + (shape.radius ?? 0)); oy = shape.y ?? 0;
    } else if (shape.kind === 'disc') {
      const a = rand() * Math.PI * 2, r = (shape.radius ?? 0) * Math.sqrt(rand());
      ox = Math.cos(a) * r; oy = rand() * (shape.height ?? 0); oz = Math.sin(a) * r;
    } else if (shape.kind === 'box') {
      ox = (rand() - 0.5) * (shape.w ?? 0); oy = -rand() * (shape.h ?? 0); oz = (rand() - 0.5) * (shape.d ?? 0);
    } else if (shape.kind === 'line') {
      const dir = shape.dir || { x: 1, z: 0 };
      const side = (rand() - 0.5) * (shape.side ?? 0), back = -i * (shape.gap ?? 0);
      ox = dir.x * back - dir.z * side; oz = dir.z * back + dir.x * side;
      dx = dir.x; dz = dir.z;
    } else if (shape.kind === 'sphere') {
      // 공의 겉에서 고르게 고른 방향으로 튄다(위아래를 고르게 뽑아야 꼭대기와 바닥에 몰리지 않는다)
      const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      dx = r * Math.cos(a); dy = u; dz = r * Math.sin(a);
      ox = dx * (shape.radius ?? 0); oy = dy * (shape.radius ?? 0); oz = dz * (shape.radius ?? 0);
    }
    const speed = pick(s.speed, rand);
    const v = s.velocity || { x: 0, y: 0, z: 0 };
    const life = Math.max(1e-3, pick(s.life ?? 1, rand));
    const delay = s.delay?.step != null ? i * s.delay.step : pick(s.delay, rand);
    const colors = Array.isArray(s.color) ? s.color : [s.color ?? 0xffffff];
    const p = {
      look: s.look, settings: s,
      x: at.x + ox, y: at.y + oy, z: at.z + oz, base: at.y + oy,
      vx: dx * speed + pick(v.x, rand), vy: dy * speed + pick(v.y, rand), vz: dz * speed + pick(v.z, rand),
      t: 0, life, delay: Math.min(delay, life * 0.95),
      size0: pick(s.size ?? 1, rand), size: 0, alpha: 1,
      color: colors[i % colors.length],
      rot: 0, rx: rand() * 3, ry: rand() * 3, rz: 0, phase: rand() * 6,
    };
    p.size = p.size0 * (s.sizeOverLife ? s.sizeOverLife(0) : 1);
    p.alpha = p.delay > 0 ? 0 : s.alphaOverLife ? s.alphaOverLife(0) : 1;
    out.push(p);
  }
  return out;
}

// 알갱이 하나를 dt 초 움직인다. 다 살았으면 false
// 닿는 자리가 화면 박자에 따라 달라지지 않도록(2026-12-04 GPT 검토: 작은 불꽃의 불씨가 초당 60장에서 3.99칸, 20장에서 3.77칸
// 올랐다), 빠르기 배율은 이 걸음의 가운데 나이로 재고 마지막 걸음은 남은 수명만큼만 움직인 뒤 사라진다
export function step(p, dt) {
  const s = p.settings;
  const t0 = p.t;
  p.t += dt;
  const k = p.t / p.life;
  const dead = k >= 1;
  const move = dead ? Math.max(0, p.life - t0) : dt;
  const age = (t) => (p.delay > 0 ? Math.max(0, (t - p.delay) / (p.life - p.delay)) : t / p.life);
  const sp = s.speedOverLife ? s.speedOverLife(age(t0 + move / 2)) : 1;
  p.x += p.vx * move * sp; p.z += p.vz * move * sp;
  if (!s.heightOverLife) p.y += p.vy * move * sp;
  if (dead) return false;
  const kk = age(p.t);
  if (s.gravity) p.vy -= s.gravity * dt;
  if (s.drag) { const f = Math.max(0, 1 - s.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
  if (s.sway) {
    const w = Math.sin(p.t * s.sway.freq + p.phase) * s.sway.amount * dt;
    if (s.sway.across) { p.x += w * -p.vz; p.z += w * p.vx; } else p.x += w;
  }
  if (s.heightOverLife) p.y = p.base + s.heightOverLife(kk);
  p.size = p.size0 * (s.sizeOverLife ? s.sizeOverLife(kk) : 1);
  p.alpha = p.t < p.delay ? 0 : s.alphaOverLife ? s.alphaOverLife(kk) : 1; // 기다리는 동안은 보이지 않는다(GPT 검토 PR #62)
  if (s.rotOverLife) p.rot = s.rotOverLife(kk);
  if (s.spin) p.rz += s.spin * dt;
  if (s.tumble) p.rx = Math.sin(p.t * s.tumble.freq + p.phase) * s.tumble.amount;
  if (s.floor != null && p.y < s.floor) return false;
  return true;
}

// 작은 불꽃의 빛깔: 짙은 금빛, 노랑, 주황, 다홍(알갱이마다 돌려 쓴다). 밝은 모래와 풀 위에서도 묻히지 않게 짙은 쪽으로 골랐다
const FIREWORK_TONES = Object.freeze([0xffb21e, 0xffd84a, 0xff7a3c, 0xff5a5a]);

// 지금까지 쓰던 네 가지를 설정 칸으로 옮긴 것. 모양과 움직임은 예전 fx.js 와 같다
export const PRESETS = Object.freeze({
  // 먼지가 퍼진다. 처음엔 빨리 퍼지고 곧 느려진다(감속). 커지면서 옅어진다
  puff(x, y, z, { count = 6, spread = 0.5, size = 0.32, color = 0xfffaf0, rise = 0.25, life = 0.5, rx = 0, rz = 0 } = {}) {
    return {
      look: 'dust', count, at: { x, y: y + 0.05, z }, color,
      shape: { kind: 'ring', radius: spread * 0.25, rx, rz, jitter: 0.6 },
      life, size: [size * 0.7, size * 1.3], speed: [spread * 0.7 / life, spread * 1.3 / life], velocity: { x: 0, y: rise / life, z: 0 },
      speedOverLife: (k) => Math.max(0, 1 - k * 1.6), sizeOverLife: (k) => 0.6 + 0.9 * k, alphaOverLife: (k) => 0.75 * (1 - k) * (1 - k),
    };
  },
  // 반짝임이 흩어진다. 드문 일에만 쓴다
  sparkle(x, y, z, { count = 8, radius = 1.5, size = 0.45, life = 0.8 } = {}) {
    const wave = (k) => Math.sin(Math.PI * Math.min(1, k));
    return {
      look: 'star', count, at: { x, y, z }, color: 0xffffff,
      shape: { kind: 'disc', radius, height: radius * 0.6 },
      life: [life * 0.7, life * 1.3], delay: [0, 0.25], size, velocity: { x: 0, y: 0.4, z: 0 },
      sizeOverLife: wave, alphaOverLife: wave, rotOverLife: (k) => k * 1.2,
    };
  },
  // 나뭇잎이 흔들리며 떨어진다. 나무를 스쳐 지나갈 때
  leaf(x, y, z, color, { count = 3 } = {}) {
    return {
      look: 'leaf', count, at: { x, y, z }, color,
      shape: { kind: 'box', w: 1.4, h: 0.6, d: 1.4 },
      life: [1.6, 2.2], size: [1.6, 2.4], velocity: { x: 0, y: [-1.4, -0.9], z: 0 }, speed: 0,
      sway: { freq: 3, amount: 0.6 }, spin: 2.4, tumble: { freq: 4, amount: 0.8 }, floor: 0.02,
    };
  },
  // 바람에 떨어지는 잎 하나(2026-12-04 정돈 둘째 묶음 "드문 낙엽"). 나무 높이에서 천천히 바람 쪽으로 흐르며 팔랑이다 내려앉는다
  windLeaf(x, y, z, color) {
    const fade = (k) => Math.min(1, k / 0.1, (1 - k) / 0.15);
    return {
      look: 'leaf', count: 1, at: { x, y, z }, color,
      life: [5, 7], size: [1.4, 2], speed: 0, velocity: { x: [WIND.dir.x * 0.4, WIND.dir.x * 0.8], y: [-0.55, -0.38], z: [WIND.dir.z * 0.4, WIND.dir.z * 0.8] },
      sway: { freq: 2.2, amount: 0.8 }, spin: 1.6, tumble: { freq: 2.5, amount: 0.9 }, floor: 0.03, alphaOverLife: fade,
    };
  },
  // 굴뚝 연기 한 덩이(정돈 둘째 묶음). 천천히 오르며 바람 쪽으로 기울고, 커지며 옅어진다
  smoke(x, y, z) {
    return {
      look: 'dust', count: 1, at: { x, y, z }, color: 0xe9e5dd,
      life: [3, 4], size: [0.4, 0.55], speed: 0, velocity: { x: WIND.dir.x * 0.25, y: [0.4, 0.5], z: WIND.dir.z * 0.25 }, drag: 0.05,
      sizeOverLife: (k) => 1 + 2.2 * k, alphaOverLife: (k) => 0.4 * Math.min(1, k / 0.15) * (1 - k),
    };
  },
  // 반딧불이 하나(정돈 둘째 묶음, 밤). 둘레를 느리게 떠돌며 밝았다 어두워진다
  firefly(x, y, z) {
    return {
      look: 'star', count: 1, at: { x, y, z }, color: 0xdff27a,
      life: [2.5, 4], size: [0.13, 0.19], speed: 0, velocity: { x: [-0.2, 0.2], y: [-0.05, 0.12], z: [-0.2, 0.2] },
      sway: { freq: 1.5, amount: 0.4 },
      alphaOverLife: (k) => Math.sin(Math.PI * k) * (0.55 + 0.45 * Math.sin(k * Math.PI * 6)),
    };
  },
  // 작은 불꽃(2026-12-04 정돈 셋째 묶음 "순간의 연출", docs/GAME_PRINCIPLES.md 파티클 편의 "쏘는 기계").
  // 쏘는 알갱이 하나가 from 에서 to 까지 fuse 초 동안 오르며 느려지다가, 다 살고 사라지는 그 자리에서 사방으로 터진다(onDeath).
  // 가장 드문 물고기를 처음 낚았을 때 한 번만 쓴다(1-7). 영상의 폭죽(한꺼번에 200개)보다 훨씬 작다.
  // 낮의 밝은 모래 위에서도 보이게 빛 더하기가 아닌 불티('spark')로 그리고, 터진 것은 공기 저항으로 곧 느려져 천천히 내려앉는다
  firework(from, to, { fuse = 0.6, count = 20, power = 1 } = {}) {
    const burst = {
      look: 'spark', count, color: FIREWORK_TONES,
      shape: { kind: 'sphere', radius: 0.06 },
      // 처음엔 빠르게 튀어 나가 둥글게 퍼지고(펑), 공기 저항으로 곧 멎은 뒤 천천히 내려앉으며 옅어진다
      life: [0.8, 1.2], size: [0.4, 0.6], speed: [3.2 * power, 4.4 * power],
      gravity: 2.4, drag: 3,
      sizeOverLife: (k) => 1 - 0.5 * k, alphaOverLife: (k) => 1 - k * k, rotOverLife: (k) => k * 1.5,
    };
    return {
      look: 'spark', count: 1, at: { x: from.x, y: from.y, z: from.z }, color: 0xffe27a,
      life: fuse, size: 0.42, speed: 0,
      velocity: { x: (to.x - from.x) / fuse, y: (to.y - from.y) / fuse, z: (to.z - from.z) / fuse },
      // 처음엔 빠르게 솟고 꼭대기에서 멎는다. 넓이가 1 이라 꼭 to 에 닿는다
      speedOverLife: (k) => 2 * (1 - k),
      onDeath: burst,
    };
  },
  // 바람에 날린 잎이 땅 가까이 한쪽(dir)으로 흘러간다(1-10). 두 번 낮게 튀어 오르며 흐르고, 들어올 때와 나갈 때 옅다
  drift(x, y, z, dir, { count = 4, colors = [0x5e9a4a], size = 1.8, speed = 1.6, life = 1.8 } = {}) {
    return {
      look: 'leaf', count, at: { x, y, z }, color: colors,
      shape: { kind: 'line', dir, side: 0.9, gap: 0.35 },
      life: [life * 0.85, life * 1.15], delay: { step: 0.12 }, size: [size * 0.85, size * 1.15], speed: [speed * 0.85, speed * 1.15],
      speedOverLife: (k) => 1.25 - 0.6 * k, sway: { freq: 3, amount: 0.25, across: true },
      heightOverLife: (k) => 0.35 * Math.abs(Math.sin(Math.PI * 2 * k)) * (1 - 0.5 * k),
      spin: 5, tumble: { freq: 5, amount: 0.9 },
      alphaOverLife: (k) => (k <= 0 ? 0 : Math.min(1, k / 0.12, (1 - k) / 0.3)),
    };
  },
});
