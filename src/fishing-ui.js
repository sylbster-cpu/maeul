// 수첩(채집·낚시 두 칸)과 낚은 순간의 카드.
// 낚시·채집 칸은 2026-11-24 사용자 결정의 기록 창이다. 6단계(2026-11-27 사용자 결정)에서 수첩으로 이름을 바꾸고
// 걷기와 꾸미기 어디서나 한 번에 연다. 잡아 보거나 주워 본 것만 보여 준다.
// 처음에는 가진 것 칸을 따로 두었으나, 가진 수는 주운 수와 같아 채집 칸과 겹쳤다. 사용자가 휴대폰으로 보고
// "차이점이 크게 없는데 합칠 수 없나요?"라고 해 채집 칸 하나로 합쳤다(2026-11-27 사용자 결정, 칸 이름 "채집").
import { FISH, FISH_ORDER, WATERS, WATER_ORDER, TIER_LABELS, fishWhen } from './fishing.js';
import { MAKES, MAKE_ORDER } from './farming.js'; // 물고기가 드는 만들 것의 이름과 수만 읽는다
import { GATHER, GATHER_ORDER, foundCounts, gatherWhen, soldCount } from './gathering.js';
import { giftCount } from './gifts.js';
import { drawFishPortrait } from './fish-art.js';
function portrait(id,kind){const c=document.createElement('canvas');c.width=240;c.height=112;c.className='fish-portrait '+kind;c.setAttribute('aria-hidden','true');drawFishPortrait(c,id);return c;}

const dayText = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일`; };
// 그 물고기가 드는 만들 것(광장 작업대). "붕어찜(1마리)"처럼 적는다. 없으면 빈 글(2026-12-22, 13단계: 낚은 것의 쓸 곳을 낚시 칸에서도 알린다)
export const fishUseText = (id) => MAKE_ORDER.filter((item) => MAKES[item].fish?.[id]).map((item) => `${MAKES[item].label}(${MAKES[item].fish[id]}마리)`).join(', ');

// store: 집 상태(채집 칸이 집에 놓인 수를 센다). guest: 친구 집을 구경하는 중이면 그 집에 놓인 수는 세지 않는다.
// toast: 낚시하는 동안 수첩을 누르면 왜 안 되는지 알린다
export function createFishingUI({ fishing, gathering = null, store = null, guest = false, toast = () => {} }) {
  const $ = (id) => document.getElementById(id);
  const layer = $('fish-layer');
  const panel = layer.querySelector('.share-panel');
  const list = $('fish-list');
  const button = $('fish-log');

  function render() {
    const log = fishing.store.state.log;
    const caught = FISH_ORDER.filter((id) => log[id]);
    list.replaceChildren();
    for (const id of caught) {
      const entry = log[id];
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = FISH[id].label;
      name.prepend(portrait(id,'fish-book-art'));
      const best = document.createElement('span');
      best.textContent = `가장 큰 것 ${entry.best}cm`;
      const more = document.createElement('small');
      const use = fishUseText(id), timing = fishWhen(id);
      more.textContent = `${WATERS[FISH[id].water].label} · ${entry.count}마리 · 처음 잡은 날 ${dayText(entry.first)}${timing ? ` · ${timing}` : ''}${use ? ` · 작업대에서 만들 것: ${use}` : ''}`;
      row.append(name, best, more);
      list.append(row);
    }
    // 아직 잡아 보지 못한 물고기가 몇 종인지는 알리지 않는다. 종류가 모두 몇 가지인지 드러나기 때문이다
    // (2026-11-26 사용자 결정 "①만 빼기". 오늘 잘 잡히는 물고기는 그대로 둔다. 못 잡은 것은 이름 대신 "?")
    const summary = $('fish-summary');
    summary.textContent = caught.length ? '' : '아직 잡은 물고기가 없습니다. 연못이나 바다를 눌러 보세요.';
    summary.hidden = caught.length > 0;
    // 한 마리도 잡지 않았으면 "아직 잡아 보지 못한 물고기"만 되풀이되므로 두 줄을 감춘다(2026-12-25)
    $('fish-today').hidden = !caught.length;
    $('fish-today').textContent = `오늘 잘 잡히는 물고기: ${WATER_ORDER.map((w) => `${WATERS[w].label} ${fishing.todayName(w)}`).join(' · ')}`;
    // 옛 쪽(page.html)이 남아 있는 동안 새 코드만 받은 경우에는 이 칸이 없다(독립 검토 2026-12-23)
    const nowLine = $('fish-now');
    if (nowLine) { nowLine.hidden = !caught.length; nowLine.textContent = fishing.nowText(); }
    // "?" 의 뜻은 "?" 가 있는 마지막 줄에 한 번만 적는다
    const asked = [nowLine, $('fish-today')].find((line) => line?.textContent.includes('?')); if (asked) asked.textContent += ' (?는 아직 못 잡은 것)';
  }
  // 채집 칸. 주워 본 것(또는 집에 놓여 있는 것)마다 가진 수, 집에 놓은 수와 더 놓을 수 있는 수,
  // 가장 큰 것과 처음 주운 날을 한 줄에 모아 적는다. 가진 수는 채집 기록의 주운 수에서 만드는 데 쓴 수를 뺀 것이다(gathering.js ownedFound).
  // 내가 주운 기록만 보인다. 종류가 모두 몇 가지인지, 숲에 몇 개 남았는지, 언제 새로 놓이는지,
  // 금빛 고리가 무엇인지는 알려 주지 않는다. 찾아가며 알게 한다
  // (2026-11-26 사용자: "너무 다 가르쳐주면 재미 없어요". 전에는 이 넷을 모두 적었다)
  const drawers = {}; // 칸 이름 → (칸) => void. 곤충 칸과 농사 칸(farming-play.js)은 밖에서 그린다
  function renderGather() {
    const glist = $('gather-list');
    glist.replaceChildren();
    const log = gathering?.store.state.log || {};
    const counts = gathering && store ? foundCounts(store.state, gathering.store.state) : {};
    const shown = GATHER_ORDER.filter((id) => log[id] || (!guest && counts[id]?.placed > 0));
    for (const id of shown) {
      const entry = log[id];
      const c = counts[id] || { owned: entry?.count || 0, placed: 0, available: entry?.count || 0, spent: 0 };
      const unit = GATHER[id].unit, given = giftCount(gathering?.store.state.gifts, id), sold = soldCount(gathering?.store.state, id);
      const row = document.createElement('li');
      row.dataset.kind = id;
      const name = document.createElement('strong');
      name.textContent = GATHER[id].label;
      const owned = document.createElement('span');
      // 만드는 데 쓴 것이 있으면 함께 적는다(2026-12-06 만들기). 가진 수는 주운 수에서 쓴 수를 뺀 것이다
      owned.textContent = `가진 것 ${c.owned}${unit}` + (c.spent > 0 ? ` · 만드는 데 쓴 것 ${c.spent}${unit}` : '') + (given > 0 ? ` · 주민에게 건넨 것 ${given}${unit}` : '') + (sold > 0 ? ` · 장터에서 판 것 ${sold}${unit}` : '');
      const place = document.createElement('small');
      place.textContent = guest ? '친구 집을 구경하는 동안에는 내 집에 놓은 수를 세지 않습니다'
        : `집에 놓은 것 ${c.placed}${unit} · 더 놓을 수 있는 것 ${c.available}${unit}`;
      row.append(name, owned, place);
      if (entry) {
        const record = document.createElement('small');
        record.textContent = `가장 큰 것 ${entry.best}cm · 처음 주운 날 ${dayText(entry.first)}`;
        row.append(record);
        // 주워 본 것에만 더 많이 놓이는 때를 적는다(14단계). 아직 줍지 못한 것은 찾아가며 알게 둔다
        const timing = gatherWhen(id);
        if (timing) { const when = document.createElement('small'); when.dataset.when = id; when.textContent = timing; row.append(when); }
      }
      glist.append(row);
    }
    // 화환은 주운 수와 상관없이 재료를 고른다(5단계, 소모하지 않음). 그래서 여기서는 화환을 말하지 않는다(GPT 검토 PR #49)
    $('gather-summary').textContent = shown.length ? '숲에서 주운 것은 꾸미기의 소품 칸에서 놓을 수 있습니다.' : '숲에서 주운 것은 아직 없습니다.';
    drawers.gather?.($('log-gather')); // 조개섬에서 찾은 것을 아래에 이어 적는다(dock-play.js)
  }
  // 처음에는 채집 칸을 열고, 그 뒤로는 마지막에 본 칸을 연다(이 접속 동안)
  // 곤충 칸(2026-12-16 사용자 결정: 곤충 도감을 수첩에 합친다)은 내용을 village-life.js 가, 농사 칸은 farming-play.js 가, 발자취 칸(2026-12-23)은 footprints-ui.js 가, 이웃 칸(2026-12-23, 15단계)은 neighbors-ui.js 가 그린다. 칸을 더하려면 TABS 에 이름을 더하고
  // page.html 에 log-tab-이름 단추와 log-이름 칸을 둔다. 옛 화면 파일에는 곤충 칸이 없으므로 있는 칸만 쓴다
  const TABS = ['gather', 'fish', 'insect', 'farm', 'people', 'prints'].filter((name) => $(`log-tab-${name}`) && $(`log-${name}`));
  let tab = 'gather';
  function showTab(next) {
    tab = TABS.includes(next) ? next : 'gather';
    for (const name of TABS) {
      $(`log-tab-${name}`).setAttribute('aria-pressed', String(tab === name));
      $(`log-${name}`).hidden = tab !== name;
    }
    panel.dataset.tab = tab; // 곤충 칸은 길어서 닫기를 아래에 붙여 둔다(insect-book-ui.js)
    panel.scrollTop = 0;
    // 어디에 저장되는지는 모은 것을 한눈에 보는 발자취 칸에서만 알린다(전에는 칸마다 되풀이했다)
    if ($('log-keep')) $('log-keep').hidden = tab !== 'prints';
    if (tab === 'gather') renderGather(); else if (tab === 'fish') render(); else drawers[tab]?.($(`log-${tab}`));
  }
  for (const name of TABS) $(`log-tab-${name}`).addEventListener('click', () => showTab(name));
  // 낚시하는 동안(물가로 걸어가는 때부터 결과를 보일 때까지)에는 열지 않는다. 열면 찌를 못 보고 놓친다.
  // 버튼은 없애지 않고 흐리게 둔 채, 누르면 왜 안 되는지 알린다(GPT 글 7210344502). 수첩을 닫아도 낚시는 그대로다
  const busy = () => fishing.phase !== 'idle';
  const guide = $('open-guide'); // 쟁반의 안내도 낚시하는 동안에는 흐리게 둔다(누르면 village-life.js 가 까닭을 알린다)
  function sync() { for (const b of [button, guide]) b?.setAttribute('aria-disabled', String(busy())); }
  function open() {
    if (busy()) { toast('낚시가 끝나면 수첩을 열 수 있습니다'); return; }
    render(); renderGather(); showTab(tab);
    layer.hidden = false;
    $('fish-close').focus();
  }
  function close() { layer.hidden = true; button.focus(); }
  button.addEventListener('click', open);
  $('fish-close').addEventListener('click', close);
  layer.addEventListener('click', (event) => { if (event.target === layer) close(); });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !layer.hidden) { event.preventDefault(); event.stopImmediatePropagation(); close(); }
  });
  // 창을 연 채 다른 탭에서 낚아도 바로 보이게 한다
  fishing.store.subscribe(() => { if (!layer.hidden) render(); });
  gathering?.subscribe(() => { if (!layer.hidden) renderGather(); }); // 주웠을 때, 그리고 3시간마다 새로 놓일 때
  store?.subscribe(() => { if (!layer.hidden) renderGather(); });
  sync();
  return {
    open, close, showTab, sync,
    setInsectTab(draw) { drawers.insect = draw; },
    setTab(name, draw) { drawers[name] = draw; },
    // 열어 둔 칸의 기록이 바뀌면 다시 그린다
    refresh(name) { if (!layer.hidden && tab === name) drawers[name]?.($(`log-${name}`)); },
    get tab() { return tab; }, get isOpen() { return !layer.hidden; },
  };
}

// 낚은 순간 화면 가운데에 크게 뜨는 카드. 누르는 것을 막지 않는다
export function createCatchCard() {
  const $ = (id) => document.getElementById(id);
  const card = $('catch-card');
  const dock = document.querySelector('.dock');
  const hint = $('hint');
  const dim = $('rare-dim');
  // 구형 게시 페이지와도 호환되도록 카드 그림은 코드로 붙인다.
  const art=portrait('medaka','fish-result-art');card.querySelector('.catch-head')?.prepend(art);
  return {
    // rare: 가장 드문 물고기를 처음 낚았을 때. 주변을 약하게 어둡게 하고 이름을 강조한다(2026-11-23 사용자 결정, 큰 흔들림은 없음)
    // tier: 드문 정도(fishing.js fishTier. 0 흔함, 1 드묾, 2 아주 드묾). 낚을 때마다 카드 테두리의 색과 등급 글자로 알린다
    // (2026-12-04 정돈 셋째 묶음). 흔한 것은 전과 같은 카드다. 색과 흔들림의 크기는 page.html 의 data-tier 가 정한다
    show({ fish, label, size, note, rare = false, tier = 0 }) {
      drawFishPortrait(art,fish||FISH_ORDER.find(id=>FISH[id].label===label)||'medaka');
      card.classList.toggle('rare', rare);
      card.classList.remove('landed');
      card.dataset.tier = String(tier);
      dim.classList.toggle('on', rare);
      const grade = $('catch-tier');
      // 옛 화면 파일이 남아 등급 자리가 없어도 낚시가 멈추지 않게 한다(카드를 띄우다 멈추면 끌어올리기에서 못 나온다)
      if (grade) { grade.textContent = TIER_LABELS[tier] || ''; grade.hidden = !TIER_LABELS[tier]; }
      $('catch-name').textContent = label;
      $('catch-size').textContent = `${size}cm`;
      $('catch-note').textContent = note || '낚았습니다!';
      $('catch-note').dataset.kind = note ? 'record' : 'plain';
      card.style.bottom = `${dock.offsetHeight + 8}px`; // 쟁반 바로 위, 안내 문구 자리
      card.hidden = false;
      hint.style.visibility = 'hidden'; // 카드 양옆으로 안내가 비치지 않게 한다. 자리는 그대로 둔다
      card.classList.remove('pop');
      void card.offsetWidth; // 다시 뜰 때도 처음부터 움직이게 한다
      card.classList.add('pop');
    },
    // 물고기가 손에 떨어진 순간. 드문 물고기면 카드가 짧게 흔들린다(종소리·철썩과 같은 순간, 등급이 높을수록 조금 더).
    // 흔한 물고기와 움직임 줄이기에서는 흔들리지 않는다(page.html)
    land() {
      if (card.hidden) return;
      card.classList.remove('landed');
      void card.offsetWidth;
      card.classList.add('landed');
    },
    hide() { card.hidden = true; card.classList.remove('landed'); hint.style.visibility = ''; dim.classList.remove('on'); },
    get rare() { return dim.classList.contains('on'); }, // 자동 시험이 읽는다
  };
}
