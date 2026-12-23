// 곤충 도감 화면(2026-12-14 Claude). 수첩의 곤충 칸(2026-12-16 부터. 전에는 village-life.js 의 따로 된 창) 안에 그림 카드 목록과 한 종의 상세를 그린다.
// 받은 자료(bookPages 의 결과)를 보여 주기만 한다. 수첩 기록을 고치거나 저장하지 않는다.
import { drawInsectPortrait } from './insect-art.js';

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
let styled = false;
function style() {
  if (styled) return; styled = true;
  const css = el('style');
  css.textContent = `
  .bug-book{margin-bottom:12px}.bug-book h3{font-size:15px;margin:12px 0 6px}.share-panel .bug-book p{font-size:14px}
  .bug-book .bug-cards{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .bug-book .bug-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:44px;margin:0;padding:6px;border-radius:14px;border:1px solid #c7a77d;background:#fffdf6;color:#49392c;font-size:14px;text-align:center;box-sizing:border-box}
  .bug-book .bug-pic{display:block;width:100%;height:auto;aspect-ratio:4/3;border-radius:10px}
  .bug-book .bug-unknown{border-style:dashed;background:#f3ead8;color:#6b5a48;aspect-ratio:auto}
  .bug-book .bug-mark{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:4/3;border-radius:10px;background:#eadfca;font-size:34px;font-weight:bold;color:#a08a6c}
  .bug-book .bug-detail{display:flex;flex-direction:column;gap:10px}
  .bug-book .bug-detail .bug-pic{max-width:320px;margin:0 auto}
  .bug-book dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:14px;line-height:1.45}
  .bug-book dt{color:var(--ink-soft,#6b5a48);white-space:nowrap}.bug-book dd{margin:0}
  .bug-book .bug-back{min-height:44px;padding:0 14px}
  .bug-book .bug-now{padding:8px 10px;border-radius:10px;background:#eef3df;border:1px solid #c9d6a8;color:#3f4a2c}
  .share-panel[data-tab=insect] #fish-close{position:sticky;bottom:0;z-index:1;box-shadow:0 -8px 10px 2px var(--panel),0 18px 0 6px var(--panel)}
  @media (orientation:landscape) and (max-height:520px){
    .share-panel[data-tab=insect]{width:min(660px,100%)}
    .bug-book .bug-groups{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
    .bug-book .bug-detail{flex-direction:row;align-items:flex-start}
    .bug-book .bug-detail .bug-pic{width:42%;max-width:240px;margin:0}
    .bug-book .bug-detail>div{flex:1}
  }`;
  document.head.append(css);
}
function picture(id, w) {
  const c = el('canvas', null, 'bug-pic'), ratio = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(w * ratio); c.height = Math.round(w * 0.75 * ratio); c.setAttribute('aria-hidden', 'true');
  drawInsectPortrait(c, id);
  return c;
}

// body: 창의 내용 칸. pages: bookPages(book). now: 지금 시간대에 자주 보이는 곤충을 알리는 글(없으면 빈 글).
// notice: 저장된 기록을 읽지 못했을 때의 안내(없으면 null)
export function showInsectBook(body, pages, now = '', notice = null) {
  style();
  body.classList.add('bug-book');
  const top = () => { const d = body.closest('.share-panel, dialog'); if (d) d.scrollTop = 0; };
  function list(focusId = null) {
    body.replaceChildren(el('p', '초원에서 관찰하고 놓아준 곤충입니다.'));
    if (now) { const p = el('p', now, 'bug-now'); p.id = 'bug-now'; body.append(p); }
    if (notice) body.append(el('p', notice));
    const groups = el('div', null, 'bug-groups');
    let focus = null;
    for (const page of pages) {
      const group = el('section'), cards = el('div', null, 'bug-cards');
      group.append(el('h3', page.label), cards);
      for (const card of page.cards) {
        if (card.found) {
          const b = el('button', null, 'bug-card'); b.type = 'button'; b.dataset.bug = card.id;
          b.append(picture(card.id, 150), el('span', card.label));
          b.addEventListener('click', () => detail(card, page));
          if (card.id === focusId) focus = b;
          cards.append(b);
        } else {
          // 만나지 못한 종은 모두 같은 카드다: 그림도 이름도 없다. 누를 수 없다
          const d = el('div', null, 'bug-card bug-unknown');
          const mark = el('span', '?', 'bug-mark'); mark.setAttribute('aria-hidden', 'true');
          d.append(mark, el('span', '아직 발견하지 못함'));
          cards.append(d);
        }
      }
      groups.append(group);
    }
    body.append(groups);
    top();
    focus?.focus();
  }
  function detail(card, page) {
    body.replaceChildren();
    if (notice) body.append(el('p', notice)); // 상세에서도 안내를 지우지 않는다(GPT 검토 2026-12-15)
    const back = el('button', '‹ 목록으로', 'bug-back'); back.type = 'button';
    back.addEventListener('click', () => list(card.id));
    const wrap = el('div', null, 'bug-detail'), text = el('div'), dl = el('dl');
    for (const [k, v] of [['사는 곳', page.label], ['자주 보이는 때', card.when], ['다가가는 법', card.hint], ['잡아서 놓아준 횟수', card.count + '회'], ['가장 큰 기록', card.best + 'cm'], ['처음 잡은 날', card.first]]) dl.append(el('dt', k), el('dd', v));
    const name = el('h3', card.label); name.style.marginTop = '0';
    text.append(name, dl);
    wrap.append(picture(card.id, 320), text);
    body.append(back, wrap);
    top();
    back.focus();
  }
  list();
}
