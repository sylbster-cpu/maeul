// 조개섬 화면(island.html)을 연다(2026-12-24, 17단계). 마을의 나루에서 배를 타고 온다(dock-play.js). 기록은 이 브라우저의 maeul:isle 하나만 읽고 쓴다
import { loadAssets } from './assets.js';
import { mountIsle } from './isle-play.js';
import { mountCanvas } from './page-canvas.js';
import { createAudio } from './audio.js';
import { createHaptics } from './haptics.js';
import { kstSlot, validDay } from './gathering.js';

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search);
mountCanvas({ roots: () => [document.querySelector('#app > header'), $('actions'), $('stage'), $('isle-panel')].filter(Boolean), skip: '#isle-canvas' });
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches, audio = createAudio(), haptics = createHaptics();
let storage = null; try { storage = window.localStorage; } catch { /* 기록하지 못해도 둘러볼 수 있다 */ }
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
let shore = 0; setInterval(() => audio.surf(shore), 500);
// 주소의 ?day= 는 확인용이다(동굴의 길이 계절마다 바뀐다)
const today = () => (validDay(query.get('day')) ? query.get('day') : kstSlot(new Date()).day);
try {
  const assets = await loadAssets();
  const game = mountIsle({ canvas: $('isle-canvas'), assets, storage, today, calm, haptics, sound: (name, opts) => audio.play(name, opts), surf: (level) => { shore = level; }, onHome: () => { location.href = $('home').getAttribute('href'); } });
  window.__isle = game; $('loading').hidden = true; game.begin(); window.__ready = true;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) game.book.reload(); });
} catch (error) { console.error('조개섬을 열지 못했습니다', error); $('loading').textContent = '섬을 열지 못했습니다. 마을로 돌아가 주세요.'; }
