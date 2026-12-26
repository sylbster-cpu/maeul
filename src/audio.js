// 놓고 치울 때의 짧은 소리와 낚시 소리. 첫 조작 뒤에만 소리가 난다 (브라우저 규칙).
// 소리 하나는 여러 조각으로 된다. 조각은 음([시작 높이, 끝 높이, 길이, 파형, 크기, 늦춤])이거나
// 물소리({ noise: 걸러 낼 높이, len: 길이, gain: 크기, at: 늦춤 })다
const tone = (from, to, len, type, gain, at = 0) => ({ from, to, len, type, gain, at });
const SOUNDS = {
  place: [tone(540, 330, 0.09, 'triangle', 0.16)],
  remove: [tone(240, 150, 0.1, 'triangle', 0.14)],
  error: [tone(150, 120, 0.12, 'square', 0.05)],
  step: [tone(660, 880, 0.08, 'sine', 0.08)],
  sit: [tone(420, 300, 0.1, 'sine', 0.1)],
  // 낚시. 찌를 건드릴 때(nibble, 톡)와 완전히 잠길 때(bite, 첨벙)를 귀로도 분명히 가른다
  cast: [{ noise: 1800, len: 0.22, gain: 0.1 }, tone(420, 760, 0.16, 'sine', 0.06)],
  splash: [{ noise: 1000, len: 0.16, gain: 0.18 }],
  nibble: [tone(980, 620, 0.07, 'sine', 0.16), { noise: 2600, len: 0.05, gain: 0.08 }],
  bite: [{ noise: 650, len: 0.4, gain: 0.42 }, tone(320, 110, 0.3, 'triangle', 0.2)],
  // 낚아챈 바로 그 순간: 묵직한 '툭'과 물이 찢기는 소리. 물고기가 클수록 낮고 크게 낸다(play 의 pitch, gain)
  hook: [tone(210, 62, 0.16, 'sine', 0.42), { noise: 760, len: 0.22, gain: 0.3 }, { noise: 2400, len: 0.06, gain: 0.12 }],
  // 물고기가 머리 위 손에 떨어질 때 두 소리를 따로 낸다(2026-11-23 사용자 결정).
  // land: 낮고 묵직한 철썩. 큰 물고기일수록 낮고 크게(play 의 pitch, gain).
  // chime: 높은 종소리 가락. 드문 물고기일수록 높게(pitch 1.0 → 1.26 → 1.5, 장3도와 완전5도)
  land: [tone(240, 85, 0.14, 'sine', 0.34), { noise: 520, len: 0.12, gain: 0.16 }],
  chime: [tone(1046, 1046, 0.09, 'sine', 0.11, 0.06), tone(1318, 1318, 0.09, 'sine', 0.11, 0.15),
    tone(1568, 2093, 0.3, 'sine', 0.12, 0.24)],
  // 잔치의 북(19단계): 가죽을 치는 둥근 소리
  drum: [tone(170, 78, 0.16, 'sine', 0.36), { noise: 900, len: 0.04, gain: 0.12 }],
  // 그늘숲(18단계): 방울, 등불, 웅크림, 덤빔, 닿음, 흩어짐
  bell: [tone(1760, 1740, 0.5, 'sine', 0.13), tone(2637, 2600, 0.35, 'sine', 0.05), tone(1760, 1740, 0.3, 'sine', 0.06, 0.12)],
  lantern: [{ noise: 1500, len: 0.12, gain: 0.05 }, tone(520, 780, 0.12, 'sine', 0.09)],
  crouch: [tone(150, 210, 0.3, 'triangle', 0.1), { noise: 420, len: 0.25, gain: 0.05 }],
  rush: [{ noise: 900, len: 0.28, gain: 0.16 }, tone(260, 120, 0.2, 'triangle', 0.09)],
  bump: [tone(180, 66, 0.2, 'sine', 0.36), { noise: 500, len: 0.12, gain: 0.16 }],
  fade: [tone(700, 1400, 0.35, 'sine', 0.07), tone(1050, 2100, 0.4, 'sine', 0.05, 0.08), { noise: 3000, len: 0.3, gain: 0.03 }],
  // 놓쳤을 때: 다그치지 않게 작고 부드럽게
  miss: [tone(392, 294, 0.2, 'sine', 0.07)],
  // 끌어올리는 동안 물고기가 홱 당길 때: 릴이 드르륵 감기는 소리와 물이 튀는 소리
  reel: [tone(1500, 1300, 0.02, 'square', 0.025), tone(1500, 1300, 0.02, 'square', 0.025, 0.045), tone(1500, 1300, 0.02, 'square', 0.025, 0.09),
    { noise: 900, len: 0.12, gain: 0.09, at: 0.02 }],
  // 연못가의 작은 퐁 소리(바탕 소리). 입질 소리(nibble)보다 낮고 작고 둥글다. 기다리는 동안에는 내지 않는다
  plop: [tone(420, 240, 0.09, 'sine', 0.035), { noise: 700, len: 0.07, gain: 0.02 }],
  // 연못가 개구리 울음(14단계): 낮고 짧은 두 마디. 입질 소리(nibble, 높고 맑다)와 헷갈리지 않게 낮고 거칠다. 낚시로 기다리는 동안에는 내지 않는다(pond-frogs.js)
  croak: [tone(196, 150, 0.08, 'square', 0.03), tone(212, 158, 0.11, 'square', 0.034, 0.12)],
  // 숲에서 오늘의 발견을 처음 찾았을 때: 잎 스치는 소리 뒤에 올라가는 두 음. 드문 물고기의 종소리(chime, 세 음)보다 작고 짧다
  find: [{ noise: 3200, len: 0.08, gain: 0.04 }, tone(880, 880, 0.08, 'sine', 0.085, 0.02), tone(1175, 1760, 0.22, 'sine', 0.085, 0.1)],
  // 숲에서 보통 주울 거리를 주울 때: 톡 하고 올라가는 짧은 소리. 오늘의 발견(find)보다 작다
  pick: [tone(660, 990, 0.07, 'sine', 0.075), { noise: 2600, len: 0.05, gain: 0.035 }],
  // 집을 키웠을 때: 쿵 내려앉는 소리 뒤에 올라가는 가락과 반짝이는 소리. 드문 큰일이라 다른 소리보다 길다
  upgrade: [tone(160, 80, 0.2, 'sine', 0.3), { noise: 500, len: 0.3, gain: 0.12 }, tone(392, 392, 0.12, 'triangle', 0.14, 0.12),
    tone(523, 523, 0.12, 'triangle', 0.14, 0.24), tone(659, 659, 0.12, 'triangle', 0.15, 0.36), tone(784, 1568, 0.4, 'sine', 0.12, 0.48)],
};

export function createAudio() {
  let ctx = null;
  // 멈춘 소리 상자를 다시 켠다. 화면이 숨어 있을 때는 켜지 않는다(돌아오면 아래 visibilitychange 가 켠다)
  const wake = () => { if (ctx.state === 'suspended' && !globalThis.document?.hidden) ctx.resume().catch(() => {}); };
  let noise = null;
  let muted = false;
  // 바탕 물소리: 낮게 거른 잡음을 이어 틀고, 천천히 크기를 출렁이게 한다.
  // 연못의 물소리(ambient)와 바닷가의 파도 소리(surf, 2026-11-22)가 따로 있다. 파도는 더 낮고, 더 크게 천천히 밀려온다
  function makeBed({ cutoff, rate, swell, bright = false }) {
    const bed = { node: null, target: -1, ducked: false, level: 0, swell };
    bed.ensure = () => {
      if (bed.node || !ctx) return bed.node;
      const len = Math.floor(ctx.sampleRate * 3);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let v = 0;
      // 물소리는 낮게 고른 잡음, 빗소리(bright)는 고르지 않은 잡음에서 낮은 쪽을 걸러 낸 쏴 소리다
      if (bright) for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
      else for (let i = 0; i < len; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = v * 7; }
      // 이어 틀 때 끊기는 소리가 나지 않게 양 끝을 줄인다. 빗소리는 고르지 않은 잡음이라 이음매에서 튀지 않으므로 줄이지 않는다
      // (줄이면 3초마다 소리가 꺼지는 틈이 생긴다. 독립 검토 2026-12-23)
      const fade = bright ? 0 : Math.floor(ctx.sampleRate * 0.05);
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      // 빗소리는 가운데 높이의 넓은 띠만 남긴다(아주 높은 쪽의 치직거림을 덜어 낸다)
      filter.type = bright ? 'bandpass' : 'lowpass';
      if (bright) filter.Q.value = 0.5;
      filter.frequency.value = cutoff;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate; // 물결이 밀려왔다 빠지는 박자
      const depth = ctx.createGain();
      depth.gain.value = 0;
      lfo.connect(depth).connect(gain.gain);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
      lfo.start();
      bed.node = { gain, depth };
      return bed.node;
    };
    // 크기(0~1). ducked 면 작게 줄인다(진짜로 물기 직전의 잠잠함). 첫 조작 전에는 소리가 나지 않는다
    bed.set = (level, ducked, loud) => {
      const quick = ducked !== bed.ducked; // 잠잠해지고 풀리는 것은 빨리, 걸어서 멀어지고 가까워지는 것은 천천히
      bed.level = level; bed.ducked = ducked;
      if (!ctx) return;
      const target = muted ? 0 : level * loud * (ducked ? 0.3 : 1);
      if (Math.abs(target - bed.target) < 0.0005) return;
      bed.target = target;
      if (target > 0) wake();
      if (!bed.ensure()) return;
      const now = ctx.currentTime;
      bed.node.gain.gain.setTargetAtTime(target, now, quick ? 0.06 : 0.35);
      bed.node.depth.gain.setTargetAtTime(target * bed.swell, now, 0.35);
    };
    bed.state = () => ({ level: bed.level, ducked: bed.ducked, target: Math.max(0, bed.target) });
    return bed;
  }
  const water = makeBed({ cutoff: 650, rate: 0.17, swell: 0.35 });
  // 파도: 바닷가 그림의 파도(4.2초)와 같은 박자로 크게 밀려왔다 빠진다
  const surfBed = makeBed({ cutoff: 420, rate: 1 / 4.2, swell: 0.8 });
  // 빗소리(14단계 날씨, 2026-12-23): 2.6kHz 둘레의 쏴 소리가 아주 조금 출렁인다. 작게 깔리게 했으나 실제 크기와 음색은 들어 보지 못했다(사용자 확인 필요)
  const rainBed = makeBed({ cutoff: 2600, rate: 0.11, swell: 0.12, bright: true });
  function noiseBuffer() {
    if (noise) return noise;
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return noise;
  }
  // pitch 는 높이를, loud 는 크기를 곱한다
  function part(p, now, pitch = 1, loud = 1) {
    const start = now + (p.at || 0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.6, p.gain * loud), start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + p.len);
    let source;
    if (p.noise) {
      source = ctx.createBufferSource();
      source.buffer = noiseBuffer();
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(p.noise * pitch, start);
      filter.Q.value = 0.9;
      source.connect(filter).connect(gain);
    } else {
      source = ctx.createOscillator();
      source.type = p.type;
      source.frequency.setValueAtTime(p.from * pitch, start);
      source.frequency.exponentialRampToValueAtTime(p.to * pitch, start + p.len);
      source.connect(gain);
    }
    gain.connect(ctx.destination);
    source.start(start);
    source.stop(start + p.len + 0.02);
  }
  return {
    get muted() { return muted; },
    setMuted(value) { muted = value; water.target = -1; surfBed.target = -1; rainBed.target = -1; },
    // 소리 상자(첫 조작 전에는 null). 숲길 음악(trail-music.js)이 같은 상자를 쓴다
    get context() { return ctx; },
    // 연못 물소리의 크기(0~1). ducked 면 작게 줄인다(진짜로 물기 직전의 잠잠함)
    ambient(level, ducked = false) { water.set(level, ducked, 0.05); },
    // 바닷가 파도 소리의 크기(0~1). 연못 물소리보다 조금 크다
    surf(level, ducked = false) { surfBed.set(level, ducked, 0.07); },
    // 빗소리의 크기(0~1). 밖에서는 가득, 집 안에서는 작게(fishing-play.js). 낚시의 잠잠한 순간에는 함께 줄인다
    rain(level, ducked = false) { rainBed.set(level, ducked, 0.03); },
    // 자동 시험이 읽는다
    get ambience() { return water.state(); },
    get raining() { return rainBed.state(); },
    get surfing() { return surfBed.state(); },
    unlock() {
      if (ctx) return;
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
      // 화면을 숨기면(다른 앱으로 가거나 화면을 끄면) 소리 상자를 멈추고, 돌아오면 다시 켠다.
      // 빗소리는 집 안에서도 깔리므로, 멈추지 않으면 숨긴 동안에도 이어질 수 있다(독립 검토 2026-12-23)
      if (ctx && typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
        if (document.hidden) ctx.suspend?.().catch(() => {});
        else ctx.resume?.().catch(() => {});
      });
    },
    // pitch: 높이를 곱한다(1 보다 작으면 낮게). gain: 크기를 곱한다
    play(name, { pitch = 1, gain = 1 } = {}) {
      if (muted || !ctx || !SOUNDS[name]) return;
      wake();
      const now = ctx.currentTime;
      for (const p of SOUNDS[name]) part(p, now, pitch, gain);
    },
  };
}
