// 쉼터로 가는 숲길의 음악 (2026-12-01 사용자 요청: "친구 만나러 가는 길이니 여유롭고 따뜻한 느낌의 별도 bgm").
// 이 게임을 위해 새로 지은 짧은 곡을 오디오 시계로 이어 튼다(녹음이나 남의 곡을 넣지 않는다).
// 바장조, 한 박 0.83초(72 BPM), 4/4 여덟 마디(약 27초)를 되풀이한다. 숲길을 천천히 걸어 끝까지 가는 동안(약 30초) 한 바퀴 남짓 돈다.
// 부드러운 화음(패드), 낮은 베이스, 칼림바 같은 가락에 짧은 메아리를 얹는다. 숲길에 들어서면 서서히 커지고, 나오면 서서히 줄어든다.
// 소리 버튼으로 끄면 함께 꺼진다(audio.muted). 첫 조작 전이나 소리 상자가 없으면 아무 소리도 내지 않는다.

export const TRAIL_SONG = Object.freeze({
  bpm: 72,
  beats: 4,
  // 마디마다 [화음 음들(MIDI), 베이스 음, 가락 [[박, 음, 길이(박)]...]]
  bars: Object.freeze([
    [[53, 57, 60, 64], 41, [[0, 72, 1], [1, 69, 1], [2, 72, 0.5], [2.5, 74, 0.5], [3, 72, 1]]], // Fmaj7
    [[52, 57, 60, 67], 45, [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 1], [3, 69, 1]]], // Am7
    [[53, 58, 62, 69], 46, [[0, 74, 1], [1, 72, 0.5], [1.5, 69, 0.5], [2, 67, 2]]], // B♭maj7
    [[52, 58, 60, 64], 48, [[0, 67, 1], [1, 69, 1], [2, 70, 1], [3, 72, 1]]], // C7
    [[53, 57, 60, 64], 41, [[0, 81, 1], [1, 79, 0.5], [1.5, 77, 0.5], [2, 76, 1], [3, 72, 1]]], // Fmaj7
    [[50, 57, 60, 65], 38, [[0, 74, 1.5], [1.5, 77, 0.5], [2, 76, 1], [3, 74, 1]]], // Dm7
    [[50, 55, 58, 65], 43, [[0, 70, 1], [1, 74, 1], [2, 72, 0.5], [2.5, 70, 0.5], [3, 69, 1]]], // Gm7
    [[52, 58, 60, 64], 48, [[0, 67, 2], [3, 72, 1]]], // C7 (다시 처음으로)
  ].map((bar) => Object.freeze(bar))),
});
export const BEAT = 60 / TRAIL_SONG.bpm;
export const BAR = BEAT * TRAIL_SONG.beats;
export const LOOP = BAR * TRAIL_SONG.bars.length;
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// 한 마디에서 울릴 소리들. { at: 마디 안의 초, kind: 'pad'|'bass'|'lead', midi, len: 초 }. 소리 상자 없이 셈만 한다(시험용)
export function barEvents(index) {
  const [chord, bass, lead] = TRAIL_SONG.bars[((index % TRAIL_SONG.bars.length) + TRAIL_SONG.bars.length) % TRAIL_SONG.bars.length];
  const out = chord.map((midi) => ({ at: 0, kind: 'pad', midi, len: BAR }));
  out.push({ at: 0, kind: 'bass', midi: bass, len: BEAT * 1.8 }, { at: BEAT * 2, kind: 'bass', midi: bass + 7, len: BEAT * 1.6 });
  for (const [beat, midi, beats] of lead) out.push({ at: beat * BEAT, kind: 'lead', midi, len: beats * BEAT });
  return out;
}

// 소리를 내는 부분. out(크기 조절)과 echo(메아리 입구)로 보낸다. 실제 재생과 미리 듣기 파일 만들기(renderTrailSong)가 함께 쓴다
function makeVoices(ctx, out, echo) {
  function pad(midi, start, len) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1100;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.03, start + 0.6);
    g.gain.setValueAtTime(0.03, start + len - 0.2);
    g.gain.linearRampToValueAtTime(0.0001, start + len + 0.6);
    f.connect(g).connect(out);
    for (const [type, cents] of [['triangle', 0], ['sine', 5]]) {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = hz(midi); o.detune.value = cents;
      o.connect(f); o.start(start); o.stop(start + len + 0.7);
    }
  }
  // 낮은 베이스. 휴대폰 스피커는 낮은 소리를 거의 못 내므로 배음이 있는 세모파를 부드럽게 걸러, 배음으로 음이 들리게 한다
  function bass(midi, start, len) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = hz(midi);
    f.type = 'lowpass'; f.frequency.value = 700;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.11, start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, start + len);
    o.connect(f).connect(g).connect(out); o.start(start); o.stop(start + len + 0.05);
  }
  // 칼림바처럼 맑게 울리고 짧게 사라지는 가락(작은 연주의 칼림바와 같은 방식, 조금 더 부드럽게)
  function lead(midi, start, len) {
    const decay = Math.min(1.6, 0.6 + len * 0.6);
    const g = ctx.createGain();
    g.connect(out); g.connect(echo);
    for (const [ratio, volume, k] of [[1, 0.075, 1], [2.01, 0.022, 0.45], [3.04, 0.008, 0.25]]) {
      const o = ctx.createOscillator(), env = ctx.createGain();
      o.type = 'sine'; o.frequency.value = hz(midi) * ratio;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(volume, start + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay * k);
      o.connect(env).connect(g); o.start(start); o.stop(start + decay * k + 0.05);
    }
  }
  // 한 마디를 at 초에 울린다. 울린 소리 수를 돌려준다
  return (index, at) => {
    const events = barEvents(index);
    for (const e of events) (e.kind === 'pad' ? pad : e.kind === 'bass' ? bass : lead)(e.midi, at + e.at, e.len);
    return events.length;
  };
}
// 따뜻하게 높은 소리를 조금 깎아 내보내는 마지막 자리
function makeTone(ctx) {
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass'; tone.frequency.value = 3200;
  tone.connect(ctx.destination);
  return tone;
}
// 한 번 틀 때마다 새로 만드는 크기 조절과 가락의 짧은 메아리. 멈추면 이것째 줄여 끊는다
function makeChain(ctx, destination) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(destination);
  const echo = ctx.createDelay(1);
  echo.delayTime.value = BEAT * 0.75;
  const back = ctx.createGain(); back.gain.value = 0.28;
  const wet = ctx.createGain(); wet.gain.value = 0.35;
  echo.connect(back).connect(echo);
  echo.connect(wet).connect(master);
  return { master, echo };
}
const LEVEL = 0.85; // 휴대폰 스피커에서 들리되, 걷는 소리와 줍는 소리가 묻히지 않을 만큼

// 미리 듣기 파일을 만들 때 쓴다(OfflineAudioContext). 처음부터 bars 마디를 들어갈 때처럼 서서히 커지게 예약한다
export function renderTrailSong(ctx, bars = TRAIL_SONG.bars.length) {
  const { master, echo } = makeChain(ctx, makeTone(ctx));
  master.gain.setTargetAtTime(LEVEL, 0, 0.9);
  const bar = makeVoices(ctx, master, echo);
  for (let i = 0; i < bars; i++) bar(i, 0.08 + i * BAR);
}

// 숲길에서 트는 곡. 한 번 틀 때마다 새 크기 조절(session)을 만들어 그리로 소리를 예약한다.
// 멈추거나, 소리를 끄거나, 화면을 떠나면 그 session 을 줄여 끊는다. 이미 예약해 둔 한 마디의 소리는 끊긴 session 으로 가서
// 들리지 않는다. 다시 틀면 새 session 으로 처음부터 시작해, 빨리 껐다 켜도 앞 소리와 겹치지 않는다(GPT 검토 PR #58)
export function createTrailMusic(audio) {
  let ctx = null, tone = null, session = null;
  let playing = false, nextBar = 0, nextTime = 0, timer = 0, scheduled = 0, sessions = 0;
  function build() {
    ctx = audio.context;
    if (!ctx) return false;
    if (!tone) tone = makeTone(ctx);
    return true;
  }
  function open() {
    const chain = makeChain(ctx, tone);
    session = { master: chain.master, bar: makeVoices(ctx, chain.master, chain.echo) };
    sessions++;
    nextBar = 0;
    nextTime = ctx.currentTime + 0.08;
    session.master.gain.setTargetAtTime(LEVEL, ctx.currentTime, 0.9);
  }
  function close(fade) {
    if (!session || !ctx) return;
    const { master } = session;
    session = null;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, fade);
    setTimeout(() => master.disconnect(), 4000); // 예약해 둔 소리가 다 끝난 뒤에 끊는다
  }
  function scheduleAhead() {
    if (!playing || !ctx) return;
    // 꺼져 있거나 화면을 떠났으면 지금 것을 끊고 새로 울리지 않는다. 돌아오면 새로 처음부터 튼다
    if (audio.muted || document.hidden) { close(0.1); return; }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    if (!session || nextTime < now - 0.1) { close(0.1); open(); }
    while (nextTime < now + 0.7) {
      scheduled += session.bar(nextBar, nextTime);
      nextBar = (nextBar + 1) % TRAIL_SONG.bars.length;
      nextTime += BAR;
    }
  }
  return {
    // 숲길에 들어섰다. 첫 마디부터 서서히 커진다. 첫 조작 전이라 소리 상자가 없으면 아무것도 하지 않는다(main.js 가 숲길에 있는 동안 다시 부른다)
    start() {
      if (playing) return;
      if (!build()) return;
      playing = true;
      scheduleAhead();
      timer = setInterval(scheduleAhead, 150);
    },
    // 숲길을 나왔다. 서서히 줄여 끊는다
    stop() {
      if (!playing) return;
      playing = false;
      clearInterval(timer);
      close(0.6);
    },
    // 자동 시험이 읽는다. sessions 는 지금까지 새로 튼 횟수
    get state() { return { playing, scheduled, sessions, level: session ? session.master.gain.value : 0, ready: !!ctx }; },
  };
}
