// 화면 속도 표시 (2026-12-02 사용자 결정: Claude 제안 순서 1번). 휴대폰에서 마당·숲·숲길이 얼마나 부드럽게 그려지는지
// 사용자가 숫자로 알려 줄 수 있게 한다. 게임 규칙과 저장은 건드리지 않는다.
// ☰ 메뉴의 "화면 속도 표시" 버튼으로 켜고 끈다. 주소에 ?fps=1 을 붙여도 켜진다. 켜고 끈 것은 이 브라우저에만 기억한다(편의용).
// 0.5초마다 초당 그린 화면 수와, 그동안 가장 오래 걸린 한 화면의 시간(끊김)을 보인다.
// 화면과 화면 사이의 간격 수로 센다(첫 화면까지 세면 약 2장 많게 나왔다). 화면을 떠났다 돌아오면 새로 센다
// (숨어 있던 시간이 "가장 긴" 시간에 섞이지 않게). 이 숫자는 화면 간격이며 그래픽 장치만의 시간은 아니다(GPT 검토 PR #62)
const KEY = 'maeul:fps';

export function createFpsMeter({ button, chip, storage = null, search = '', doc = globalThis.document }) {
  let on = false;
  try { on = new URLSearchParams(search).get('fps') === '1' || storage?.getItem(KEY) === '1'; } catch { on = false; }
  let frames = 0, windowStart = 0, last = 0, worst = 0;
  const shown = { fps: 0, worst: 0 };
  const reset = () => { frames = 0; windowStart = 0; last = 0; worst = 0; };
  doc?.addEventListener?.('visibilitychange', reset);
  function render() {
    chip.hidden = !on;
    if (button) {
      button.setAttribute('aria-pressed', String(on));
      button.textContent = on ? '화면 속도 표시 켜짐' : '화면 속도 표시 꺼짐';
    }
  }
  function set(next) {
    on = !!next;
    reset();
    if (on) chip.textContent = '초당 …장';
    try { if (on) storage?.setItem(KEY, '1'); else storage?.removeItem(KEY); } catch { /* 저장소가 막혔으면 이번에만 */ }
    render();
  }
  button?.addEventListener('click', () => set(!on));
  render();
  if (on) chip.textContent = '초당 …장';
  return {
    // 화면을 한 장 그릴 때마다 부른다(main.js frame)
    tick(now) {
      if (!on) return;
      if (last) { worst = Math.max(worst, now - last); frames++; } // 앞 화면과의 간격 하나
      last = now;
      if (!windowStart) windowStart = now;
      const span = now - windowStart;
      if (span >= 500) {
        shown.fps = Math.round((frames * 1000) / span);
        shown.worst = Math.round(worst);
        chip.textContent = `초당 ${shown.fps}장 · 가장 긴 ${shown.worst}ms`;
        frames = 0; windowStart = now; worst = 0;
      }
    },
    set,
    reset,
    get on() { return on; },
    // 자동 시험이 읽는다
    get shown() { return { ...shown }; },
  };
}
