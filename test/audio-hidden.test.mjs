// 화면이 숨어 있는 동안에는 빗소리의 크기가 바뀌거나 효과음이 나도 멈춘 소리가 다시 켜지지 않는다(2026-12-27)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

test('숨긴 동안에는 켜지 않고, 돌아오면 켠다', async () => {
  const param = () => new Proxy({ value: 0 }, { get: (o, k) => (k in o ? o[k] : () => {}) });
  const node = () => new Proxy({}, { get: (o, k) => { if (k === 'connect') return (n) => n; if (!(k in o)) o[k] = ['gain', 'frequency', 'Q', 'detune', 'playbackRate', 'pan'].includes(String(k)) ? param() : () => {}; return o[k]; } });
  let made = null, onChange = null;
  class Ctx { constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = node(); made = this; }
    resume() { this.state = 'running'; return Promise.resolve(); } suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createBuffer(_, n) { return { getChannelData: () => new Float32Array(n), length: n }; } }
  for (const k of ['createGain', 'createOscillator', 'createBiquadFilter', 'createBufferSource', 'createStereoPanner', 'createDynamicsCompressor']) Ctx.prototype[k] = node;
  const was = { window: globalThis.window, document: globalThis.document };
  globalThis.window = { AudioContext: Ctx }; globalThis.document = { hidden: false, addEventListener: (_, f) => { onChange = f; } };
  try {
    const audio = createAudio(); audio.unlock(); audio.rain?.(0.2);
    document.hidden = true; onChange(); assert.equal(made.state, 'suspended');
    audio.rain?.(0.9); audio.play('place'); assert.equal(made.state, 'suspended');
    document.hidden = false; onChange(); assert.equal(made.state, 'running');
    made.state = 'suspended'; audio.play('place'); assert.equal(made.state, 'running');
  } finally { globalThis.window = was.window; globalThis.document = was.document; }
});
