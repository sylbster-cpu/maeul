// 장터(market-play.js)와 광장 작업대(bench-play.js)가 함께 쓰는 화면 조각: 물건 그림과 궤짝 단추(2026-12-24).
// 보이는 것은 캔버스가 그린다(canvas-skins.js, market-art.js). 여기서 만드는 요소는 누르는 자리와 읽어 줄 글을 맡는다. three.js 를 부르지 않는다
import { giftKind } from './neighbors.js';
import { drawFishPortrait } from './fish-art.js';
import { goodsArt } from './market-art.js';
import { knownFind } from './isle.js';
import { findArt } from './isle-art.js';
import { knownWood, woodArt } from './wood-art.js';
import { huntArt, knownHunt } from './hunt-art.js';

export const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
// thumb: 꾸미기 목록의 그림 요소를 주는 함수(thumbs.js want. 비어 있다가 채워진다). 거둔 것과 주운 것은 직접 그리고, 물고기는 수첩의 그림을, 나머지는 꾸미기 목록의 그림을 쓴다
export function createShelf(thumb = () => null) {
  const pictures = new Map();
  function picture(id) {
    if (!pictures.has(id)) {
      let pic = null;
      if (giftKind(id) === 'fish') { pic = document.createElement('canvas'); pic.width = 240; pic.height = 120; drawFishPortrait(pic, id); } else if (!knownFind(id) && !knownWood(id)) pic = thumb(id);
      pictures.set(id, pic);
    }
    return pictures.get(id);
  }
  // small: 재료 표에 넣는 작은 그림(그림자를 그리지 않는다)
  function artOf(id, small = false) {
    const e = el('span', null, small ? 'need-art' : 'market-art'); e.setAttribute('aria-hidden', 'true');
    if (picture(id)?.tagName === 'IMG' && !picture(id).naturalWidth) picture(id).addEventListener('load', () => { e.dataset.ready = '1'; }, { once: true }); // 바뀐 것이 있어야 캔버스가 다시 그린다
    e.paint = (ctx, r) => {
      const x = r.left + r.width / 2, y = r.top + r.height / 2, pic = picture(id), w = pic?.naturalWidth || pic?.width || 0, h = pic?.naturalHeight || pic?.height || 0;
      if (!small) { ctx.fillStyle = '#5b3a1d44'; ctx.beginPath(); ctx.ellipse(x, r.bottom - 5, r.width * 0.32, 5, 0, 0, 7); ctx.fill(); }
      if (knownFind(id)) { findArt(ctx, id, x, y, r.height * 0.44); return; }
      if (knownWood(id)) { woodArt(ctx, id, x, y, r.height * 0.44); return; }
      if (knownHunt(id)) { huntArt(ctx, id, x, y, r.height * 0.44); return; }
      if (goodsArt(ctx, id, x, y, r.height * 0.5) || !w || !h) return;
      const k = Math.min(r.width / w, r.height / h) * (giftKind(id) === 'fish' ? 1 : 1.12); ctx.drawImage(pic, x - (w * k) / 2, y - (h * k) / 2, w * k, h * k);
    };
    return e;
  }
  return { artOf };
}
