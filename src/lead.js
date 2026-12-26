// 누른 채 끌면 손가락을 따라 걷는다(2026-12-26 사용자 "조작 방법을 연구 해봅시다").
// 마을, 쉼터, 조개섬, 그늘숲, 깊은 숲이 함께 쓴다. 화면이나 three.js 를 모르고, 손가락의 자리와 때만 본다.
// 짧게 누름: 그곳까지 걷는다(tap). 누른 채 끌거나 땅을 누르고 있음: 따라 걷다가(step) 떼면 멈춘다(stop)
export const SLIP = 14; // 이만큼(px) 밀려야 끈 것으로 본다. 걸으며 누르면 손가락이 조금 밀린다
export const FLICK = 0.15; // 이보다 짧게 스친 것은 끌기가 아니다
export const HOLD = 0.35; // 땅을 이만큼 누르고 있으면 끌지 않아도 따라 걷는다
export const SLOW_TAP = 0.7; // 끌지 않고 이 안에 떼면 천천히 누른 것이다. 멈추지 않고 누른 곳까지 간다
export const EVERY = 0.12; // 갈 곳을 다시 정하는 사이(초)
export const NEAR = 0.45, AGAIN = 0.9; // 손가락에 이만큼(칸) 다가가면 서고, 이만큼 멀어지면 다시 걷는다. 같으면 가다 서다 한다
export const BLOCKED = 0.6; // 길이 막힌 곳을 가리키는 동안에는 드물게 찾는다(길 찾기가 마을을 다 훑는다)

// 따라 걷는 동안 할 일: 'stop'(다 왔다), 'go'(갈 곳을 새로 정한다), null(가던 대로 둔다).
// 갈 곳이 그대로면 새로 정하지 않는다. 새로 정할 때마다 막힌 시간이 지워져 모서리에서 돌아가지 못한다
export function leadStep({ x, z }, to, { walking = false, dest = null } = {}) {
  const d = Math.hypot(to.x - x, to.z - z);
  if (d < NEAR) return walking ? 'stop' : null;
  if (!walking) return d < AGAIN ? null : 'go';
  return dest && Math.hypot(to.x - dest.x, to.z - dest.z) < 0.25 ? null : 'go';
}

export function createLead({ clock = () => performance.now() / 1000 } = {}) {
  let p = null;
  // 손이 닿고 떨어진 실제 때(이벤트의 timeStamp, 밀리초). 화면이 밀려 늦게 알게 되어도 짧게 누른 것이 길게 누른 것이 되지 않는다
  const when = (ms) => { const t = clock(), late = t - ms / 1000; return late >= 0 && late < 5 ? ms / 1000 : t; };
  const slipOf = () => Math.hypot(p.x - p.x0, p.y - p.y0);
  return {
    // solid: 사람이나 물건을 눌렀다. 오래 누르고 있어도 끌기 전에는 따라 걷지 않는다
    down(id, x, y, { solid = false, ms } = {}) { if (p) return false; p = { id, x, y, x0: x, y0: y, at: when(ms), solid, slip: 0, on: false, next: 0, ran: 0 }; return true; },
    move(id, x, y) { if (p?.id !== id) return; p.x = x; p.y = y; p.slip = Math.max(p.slip, slipOf()); },
    // 뗐다. 돌려주는 것: tap(누른 곳), walk(빠르게 스쳤다. 뗀 곳으로 걷기만 한다), stop(따라 걷기를 그만둔다), null(내 손가락이 아니다)
    up(id, x = p?.x, y = p?.y, ms) {
      if (p?.id !== id) return null;
      this.move(id, x, y); const q = p, t = Math.min(when(ms) - q.at, q.ran); p = null;
      if (q.slip < SLIP && (q.solid || !q.on || t < SLOW_TAP)) return { kind: 'tap', x: q.x0, y: q.y0, ...(q.on && { led: true }) }; // led: 천천히 눌러 이미 따라 걷던 중이었다
      return q.on ? { kind: 'stop', x: q.x, y: q.y } : { kind: 'walk', x: q.x, y: q.y };
    },
    // 다른 일이 끼어들었다(두 손가락, 창, 화면이 바뀜). 따라 걷던 중이었으면 참
    cancel() { const was = !!p?.on; p = null; return was; },
    // 화면마다 부른다. 지금 가리키는 자리로 갈 때이면 그 자리({ x, y, first })를 준다
    step(dt) {
      if (!p) return null; const t = clock() - p.at; p.ran += dt; // ran: 누르고 있는 동안 게임이 흐른 시간. 화면이 밀려 멈춘 동안은 길게 누른 것으로 치지 않는다
      if (!p.on) { if (!(p.slip >= SLIP ? t >= FLICK : !p.solid && t >= HOLD)) return null; p.on = true; p.next = 0; p.first = true; }
      p.next -= dt; if (p.next > 0) return null;
      p.next = EVERY; const first = !!p.first; p.first = false; return { x: p.x, y: p.y, first };
    },
    blocked() { if (p) p.next = BLOCKED; },
    get on() { return !!p?.on; },
    get id() { return p ? p.id : null; },
    get at() { return p && { x: p.x, y: p.y }; },
  };
}
