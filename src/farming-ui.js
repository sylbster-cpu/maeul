// 수첩의 농사 칸 (11단계, 2026-12-16). 주워 본 씨앗과 길러 본 작물만 적는다.
// 작물이 모두 몇 가지인지, 씨앗이 어디에 언제 놓이는지는 알려 주지 않는다(채집 칸과 같은 원칙).
// three.js 를 부르지 않는다. 기록은 읽기만 한다.
import { CROPS, CROP_ORDER, PLOTS, MAKES, MAKE_ORDER, seedCount, cropCount, cropLeft, madeCount, plotGrowth, sharedOn, makeSpend, seededCount, seedCheck, soldCount, SEED_YIELD, makePlan, partText, partAmount } from './farming.js';
import { FISH, WATERS } from './fishing.js'; // 물고기의 이름과 사는 물만 읽는다
import { kstSlot } from './gathering.js';
import { giftCount } from './gifts.js';

const dayText = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일`; };
// 남은 시간을 읽기 쉬운 말로. 1분이 안 남으면 "곧"
export function leftText(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 0) return '곧';
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

// 같은 재료를 두고 겨루는 만들 것들을 알리는 글(수첩과 광장 작업대가 함께 쓴다). 겨루는 것이 없으면 빈 글
export function choiceText(contested) {
  return contested.map((sum) => `${partText(sum, sum.have)}로는 ${sum.items.map((item) => MAKES[item].label).join(', ')}${sum.items.length > 2 ? ' 가운데 일부만' : ' 가운데 하나만'} 만들 수 있습니다.`).join(' ');
}

// body: 수첩이 건네는 칸. state: 농사 기록. now: 지금(ms). note: 기록을 읽지 못했을 때의 알림.
// caught: 낚은 수({ 물고기: 수 }, farming.js caughtFrom). 물고기가 드는 것을 만들 수 있는지 볼 때만 쓴다
export function drawFarmTab(body, state, now, note = null, caught = null) {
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
    const first = state.crops[id]?.first, spent = makeSpend(state.made)[id] || 0, back = seededCount(state, id), given = giftCount(state.gifts, id), sold = soldCount(state, id);
    if (first) row.append(el('small', `거둔 것 ${cropCount(state, id)}${crop.unit}${spent > 0 ? ` · 만드는 데 쓴 것 ${spent}${crop.unit}` : ''}${back > 0 ? ` · 씨앗으로 돌린 것 ${back}${crop.unit}` : ''}${given > 0 ? ` · 주민에게 건넨 것 ${given}${crop.unit}` : ''}${sold > 0 ? ` · 장터에서 판 것 ${sold}${crop.unit}` : ''} · 처음 거둔 날 ${dayText(first)}`));
    list.append(row);
  }
  // 거둔 것으로 만든 것(광장 작업대). 만들어 본 것만 적는다
  for (const id of MAKE_ORDER.filter((item) => madeCount(state, item))) {
    const row = el('li'); row.dataset.made = id;
    row.append(el('strong', MAKES[id].label), el('span', `만든 것 ${madeCount(state, id)}개`),
      el('small', MAKES[id].homeOnly ? '집 꾸미기의 소품 목록에서 놓을 수 있습니다' : MAKES[id].noShare ? '집 꾸미기와 공동 쉼터에 놓을 수 있습니다' : '공동 쉼터에 놓으면 친구가 하루 한 번 씨앗을 나눠 받습니다'));
    list.append(row);
  }
  // 지금 만들 수 있는 것과 모자란 재료(2026-12-22, 로드맵 13단계). 재료를 하나라도 얻어 본 것만 적는다(길러 본 작물만 적는 원칙과 같다).
  // 이미 만드는 데 쓴 재료와 씨앗으로 돌린 작물은 세지 않는다. 둘 다 만들 수 있으면 둘 다 적고, 재료가 모자라 하나만 되면 그렇다고 알린다
  const plan = makePlan(state, caught), recipes = plan.rows.filter((row) => row.seen);
  const makes = el('ul'); makes.id = 'farm-recipes'; makes.className = 'log-list';
  for (const row of recipes) {
    const li = el('li'); li.dataset.recipe = row.item; li.dataset.ready = String(row.ok);
    const short = row.parts.filter((part) => part.short > 0);
    const have = row.parts.map((part) => `${partText(part)}(가진 것 ${partAmount(part, part.have)})`).join(', ');
    const where = short.filter((part) => part.kind === 'fish').map((part) => `${FISH[part.id].label}: ${WATERS[FISH[part.id].water].label}에서 낚습니다`);
    li.append(el('strong', MAKES[row.item].label),
      el('span', row.ok ? '지금 만들 수 있습니다' : `${short.map((part) => partText(part, part.short)).join(', ')} 더 필요합니다`),
      el('small', [`드는 것: ${have}`, ...where].join(' · ')));
    makes.append(li);
  }
  const makesTitle = recipes.length ? el('p', '만들 것 · 광장 작업대에서 만듭니다') : null;
  if (makesTitle) { makesTitle.id = 'farm-recipes-title'; makes.setAttribute('aria-labelledby', makesTitle.id); }
  const choice = !note && recipes.length && plan.contested.length ? el('p', `${choiceText(plan.contested)} 만들 것을 골라 보세요.`) : null;
  if (choice) choice.id = 'farm-recipes-choice';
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
  const summary = el('p', shown.length ? `초원 북쪽 밭 ${PLOTS.length}칸 가운데 ${planted}칸에 심었습니다. 게임을 닫아도 자랍니다.`
    : '아직 씨앗이 없습니다. 초원에서 씨앗 주머니를 주워 보세요.');
  summary.id = 'farm-summary';
  const share = shared ? el('p', `오늘 쉼터에서 씨앗을 ${shared}번 나눠 받았습니다.`) : null;
  if (share) share.id = 'farm-shared';
  body.replaceChildren(...(note ? [el('p', note)] : []), list, ...(makesTitle ? [makesTitle, makes] : []), ...(choice ? [choice] : []), ...(hint ? [hint] : []), summary, ...(share ? [share] : []));
}
