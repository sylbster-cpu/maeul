// 수첩의 농사 칸 (11단계, 2026-12-16). 주워 본 씨앗과 길러 본 작물만 적는다.
// 작물이 모두 몇 가지인지, 씨앗이 어디에 언제 놓이는지는 알려 주지 않는다(채집 칸과 같은 원칙).
// three.js 를 부르지 않는다. 기록은 읽기만 한다.
import { CROPS, CROP_ORDER, PLOTS, MAKES, MAKE_ORDER, seedCount, cropCount, cropLeft, madeCount, plotGrowth, sharedOn, makeSpend, seededCount, seedCheck, SEED_YIELD } from './farming.js';
import { kstSlot } from './gathering.js';

const dayText = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일`; };
// 남은 시간을 읽기 쉬운 말로. 1분이 안 남으면 "곧"
export function leftText(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 0) return '곧';
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

// body: 수첩이 건네는 칸. state: 농사 기록. now: 지금(ms). note: 기록을 읽지 못했을 때의 알림
export function drawFarmTab(body, state, now, note = null) {
  const el = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  const growth = state.plots.map((p) => plotGrowth(p, now));
  const shown = CROP_ORDER.filter((id) => seedCount(state, id) || cropCount(state, id) || growth.some((g) => g?.crop === id));
  const list = el('ul'); list.id = 'farm-list'; list.className = 'log-list';
  for (const id of shown) {
    const crop = CROPS[id], row = el('li'); row.dataset.kind = id;
    // 가진 것은 거둔 수에서 만드는 데 쓴 수와 씨앗으로 돌린 수를 뺀 것이다(farming.js cropLeft)
    const own = el('span', `씨앗 ${seedCount(state, id)}개 · 가진 것 ${cropLeft(state, id)}${crop.unit}`);
    row.append(el('strong', crop.label), own);
    const mine = growth.filter((g) => g?.crop === id), ripe = mine.filter((g) => g.ripe).length, growing = mine.filter((g) => !g.ripe);
    if (mine.length) {
      const soon = growing.length ? Math.min(...growing.map((g) => g.left)) : 0;
      row.append(el('small', [ripe ? `거둘 수 있는 칸 ${ripe}칸` : '', growing.length ? `자라는 칸 ${growing.length}칸(${leftText(soon)} 뒤에 거둠)` : ''].filter(Boolean).join(' · ')));
    }
    const first = state.crops[id]?.first, spent = makeSpend(state.made)[id] || 0, back = seededCount(state, id);
    if (first) row.append(el('small', `거둔 것 ${cropCount(state, id)}${crop.unit}${spent > 0 ? ` · 만드는 데 쓴 것 ${spent}${crop.unit}` : ''}${back > 0 ? ` · 씨앗으로 돌린 것 ${back}${crop.unit}` : ''} · 처음 거둔 날 ${dayText(first)}`));
    list.append(row);
  }
  // 거둔 것으로 만든 것(광장 작업대). 만들어 본 것만 적는다
  for (const id of MAKE_ORDER.filter((item) => madeCount(state, item))) {
    const row = el('li'); row.dataset.made = id;
    row.append(el('strong', MAKES[id].label), el('span', `만든 것 ${madeCount(state, id)}개`),
      el('small', MAKES[id].noShare ? '집 꾸미기와 공동 쉼터에 놓을 수 있습니다' : '공동 쉼터에 놓으면 친구가 하루 한 번 씨앗을 나눠 받습니다'));
    list.append(row);
  }
  // 오늘 친구 바구니에서 나눠 받은 수(공동 쉼터, 한국 시각으로 하루). 받은 날에만 적는다
  const shared = sharedOn(state, kstSlot(new Date(now)).day).length;
  const planted = growth.filter(Boolean).length;
  const eligible = shown.filter((id) => !seedCount(state, id) && seedCheck(state, id).ok);
  let hint = null;
  if (!note && eligible.length) {
    const items = eligible.map((id) => `${CROPS[id].label} 1${CROPS[id].unit}`).join(' 또는 ');
    const where = planted === PLOTS.length ? '한 칸을 비운 뒤 그 자리에서' : '빈 밭 칸에서';
    hint = el('p', `${where} ‘씨앗 받기’를 누르세요. ${items}로 해당 작물의 씨앗 ${SEED_YIELD}개를 받을 수 있습니다.`);
    hint.id = 'farm-seed-hint';
  }
  const summary = el('p', shown.length ? `초원 북쪽 밭 ${PLOTS.length}칸 가운데 ${planted}칸에 심었습니다. 심은 것은 게임을 닫아도 자랍니다.`
    : '아직 주운 씨앗이 없습니다. 초원에 놓인 씨앗 주머니를 주워 북쪽 밭에 심어 보세요.');
  summary.id = 'farm-summary';
  const share = shared ? el('p', `오늘 공동 쉼터의 친구 바구니에서 씨앗을 ${shared}번 나눠 받았습니다.`) : null;
  if (share) share.id = 'farm-shared';
  body.replaceChildren(...(note ? [el('p', note)] : []), list, ...(hint ? [hint] : []), summary, ...(share ? [share] : []));
}
