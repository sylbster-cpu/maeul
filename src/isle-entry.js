// 조개섬 화면(island.html)을 연다(2026-12-24, 17단계). 마을의 나루에서 배를 타고 온다(dock-play.js). 기록은 이 브라우저의 maeul:isle 하나만 읽고 쓴다
import { loadAssets } from './assets.js';
import { mountIsle } from './isle-play.js';
import { mountCanvas } from './page-canvas.js';
import { useHand } from './hand.js';
import { useWindows } from './windows.js';
import { createAudio } from './audio.js';
import { createHaptics } from './haptics.js';
import { ISLE_KEY } from './isle.js';
import { kstSlot, validDay } from './gathering.js';

const $ = (id) => document.getElementById(id);
useWindows(); // 뒤로 가기는 열린 창을 먼저 닫는다
useHand();
mountCanvas({ top: () => [document.querySelector('#app > header'), $('notice')], roots: () => [$('actions'), $('stage'), $('isle-panel')].filter(Boolean), skip: '#isle-canvas, #notice' });
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches, audio = createAudio(), haptics = createHaptics();
let storage = null; try { storage = window.localStorage; } catch { /* 기록하지 못해도 둘러볼 수 있다 */ }
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
let shore = 0; setInterval(() => audio.surf(shore), 500);
// 뒤로 가기로 떠난 화면이 되살아나면 배를 탄 채 멈춰 있으므로 새로 연다(쉼터, 작은 연주와 같다)
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
// 주소의 ?day= 는 확인용이다(동굴의 길이 계절마다 바뀐다). 기록도 그 날로 적히므로 개발하는 컴퓨터에서만 받는다
const local = ['localhost', '127.0.0.1'].includes(location.hostname), today = () => { const day = local ? new URLSearchParams(location.search).get('day') : null; return validDay(day) ? day : kstSlot(new Date()).day; };
try {
  const assets = await loadAssets();
  const game = mountIsle({ canvas: $('isle-canvas'), assets, storage, today, calm, haptics, sound: (name, opts) => audio.play(name, opts), surf: (level) => { shore = level; }, onHome: () => { location.href = $('home').getAttribute('href'); } });
  window.__isle = game; $('loading').hidden = true; game.begin(); window.__ready = true;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) game.sync(); });
  // 다른 탭이 섬 기록을 적었거나, 열어 둔 채 자정이 지났을 때
  window.addEventListener('storage', (e) => { if (e.key === ISLE_KEY || e.key === null) game.sync(); }); setInterval(() => { if (!document.hidden) game.sync(); }, 20000);
} catch (error) { console.error('조개섬을 열지 못했습니다', error); $('loading').textContent = '섬을 열지 못했습니다. 마을로 돌아가 주세요.'; }
