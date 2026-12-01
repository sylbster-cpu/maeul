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
  // 놓쳤을 때: 다그치지 않게 작고 부드럽게
  miss: [tone(392, 294, 0.2, 'sine', 0.07)],
  // 끌어올리는 동안 물고기가 홱 당길 때: 릴이 드르륵 감기는 소리와 물이 튀는 소리
  reel: [tone(1500, 1300, 0.02, 'square', 0.025), tone(1500, 1300, 0.02, 'square', 0.025, 0.045), tone(1500, 1300, 0.02, 'square', 0.025, 0.09),
    { noise: 900, len: 0.12, gain: 0.09, at: 0.02 }],
  // 연못가의 작은 퐁 소리(바탕 소리). 입질 소리(nibble)보다 낮고 작고 둥글다. 기다리는 동안에는 내지 않는다
  plop: [tone(420, 240, 0.09, 'sine', 0.035), { noise: 700, len: 0.07, gain: 0.02 }],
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
  let noise = null;
  let muted = false;
  // 바탕 물소리: 낮게 거른 잡음을 이어 틀고, 천천히 크기를 출렁이게 한다.
  // 연못의 물소리(ambient)와 바닷가의 파도 소리(surf, 2026-11-22)가 따로 있다. 파도는 더 낮고, 더 크게 천천히 밀려온다
  function makeBed({ cutoff, rate, swell }) {
    const bed = { node: null, target: -1, ducked: false, level: 0, swell };
    bed.ensure = () => {
      if (bed.node || !ctx) return bed.node;
      const len = Math.floor(ctx.sampleRate * 3);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let v = 0;
      for (let i = 0; i < len; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = v * 7; }
      const fade = Math.floor(ctx.sampleRate * 0.05); // 이어 틀 때 끊기는 소리가 나지 않게 양 끝을 줄인다
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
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
      if (target > 0 && ctx.state === 'suspended') ctx.resume().catch(() => {});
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
    setMuted(value) { muted = value; water.target = -1; surfBed.target = -1; },
    // 소리 상자(첫 조작 전에는 null). 숲길 음악(trail-music.js)이 같은 상자를 쓴다
    get context() { return ctx; },
    // 연못 물소리의 크기(0~1). ducked 면 작게 줄인다(진짜로 물기 직전의 잠잠함)
    ambient(level, ducked = false) { water.set(level, ducked, 0.05); },
    // 바닷가 파도 소리의 크기(0~1). 연못 물소리보다 조금 크다
    surf(level, ducked = false) { surfBed.set(level, ducked, 0.07); },
    // 자동 시험이 읽는다
    get ambience() { return water.state(); },
    get surfing() { return surfBed.state(); },
    unlock() {
      if (ctx) return;
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    },
    // pitch: 높이를 곱한다(1 보다 작으면 낮게). gain: 크기를 곱한다
    play(name, { pitch = 1, gain = 1 } = {}) {
      if (muted || !ctx || !SOUNDS[name]) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      for (const p of SOUNDS[name]) part(p, now, pitch, gain);
    },
  };
}
