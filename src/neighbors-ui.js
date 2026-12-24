// 수첩의 이웃 칸 (2026-12-23, 15단계). 이야기해 본 주민만 적는다. 주민이 모두 몇인지, 무엇을 좋아하는지는 겪기 전에 알려 주지 않는다.
// 읽기만 한다. three.js 를 부르지 않는다
import { neighborPages } from './neighbors.js';
import { storiesAt } from './neighbor-talk.js';

const dayText = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일`; };
// state: 이야기한 기록, farmGifts·gatherGifts: 건넨 것. places: { 주민: 지금 있는 곳 }(구경하는 동안에는 없다). visit: 찾아가기를 눌렀을 때.
// problem: 저장된 기록을 읽지 못했는가
export function drawNeighborTab(body, { state, farmGifts, gatherGifts, places = null, visit = null, problem = false }) {
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const { rows, unmet } = neighborPages(state, farmGifts, gatherGifts);
  const list = el('ul', null, 'log-list'); list.id = 'neighbor-list';
  for (const r of rows) {
    const li = el('li'); li.dataset.who = r.who;
    li.append(el('strong', r.label), el('span', r.bondLabel), el('small', [r.about, r.first ? `처음 이야기한 날 ${dayText(r.first)}` : '', r.days ? `이야기한 날 ${r.days}일` : '', r.given ? `건넨 것 ${r.given}개` : ''].filter(Boolean).join(' · ')));
    if (r.liked.length) { const s = el('small', `좋아하는 것: ${r.liked.join(', ')}`); s.dataset.liked = ''; li.append(s); }
    for (const [title, text] of storiesAt(r.who, r.bond)) {
      const d = el('details'), p = el('p', text); d.append(el('summary', title), p); li.append(d);
    }
    if (places?.[r.who] && visit) {
      const row = el('div', null, 'neighbor-visit'), b = el('button', '찾아가기'); b.type = 'button'; b.dataset.visit = r.who; b.addEventListener('click', () => visit(r.who));
      row.append(el('small', `지금 ${places[r.who]}에 있습니다`), b); li.append(row);
    }
    list.append(li);
  }
  const note = el('p', !rows.length ? '아직 이야기해 본 주민이 없습니다. 광장과 초원, 물가를 걷다 보면 만날 수 있습니다.' : unmet ? '아직 이야기해 보지 못한 주민이 있습니다.' : ''); note.id = 'neighbor-note'; note.hidden = !note.textContent;
  const kids = [list, note];
  if (problem) { const warn = el('p', '저장된 이웃 기록을 읽지 못했습니다. 그 기록은 그대로 두었고, 여기에는 이번 접속의 것만 보입니다.'); warn.id = 'neighbor-problem'; kids.push(warn); }
  body.replaceChildren(...kids);
}
