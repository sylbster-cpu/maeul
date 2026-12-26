// 마을 안내를 따라 걷기 (2026-12-20 GPT 초안 #114. 2026-12-23 Claude 가 옮기며 고침).
// 안내에서 고른 길을 걷는 동안 어디로 가는지와 얼마나 왔는지를 보이고, 도착하면 거기서 할 수 있는 일을 단추로 고르게 한다.
// 단추를 누르기 전에는 아무것도 시작하지 않는다(낚시, 수확, 쉼터 입장). 다른 길로 걷기 시작하면 이전 안내는 듣지 않는다:
// 길이 바뀌었는지는 character.trackWalk() 가 잡아 둔 길 객체로 안다(바뀌면 -1).
import { POND, shoreZ } from './parts.js';

const DOORS = new Set(['shelter', 'wood', 'deepwood', 'dock']);
export function createGuideWalk({character, travel, fishing, ui, canUse, farmGuide, farmStill = () => true, farmFocus = () => false, go, destinations, stops = (destinations || []).filter(p => p.id === 'stage' || p.id === 'work')}) {
  const box = document.createElement('div');
  box.className = 'guide-walk';
  box.setAttribute('role', 'group');
  box.hidden = true;
  const title = document.createElement('strong');
  // 진행 막대. <progress> 는 브라우저마다 모양이 달라 직접 그린다. 값은 읽기 프로그램에 읽히지 않는다(출발과 도착만 아래 live 로 알린다)
  const meter = document.createElement('div');
  meter.className = 'guide-meter';
  meter.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('i');
  meter.append(fill);
  const info = document.createElement('div');
  info.append(title, meter);
  // 읽기 프로그램용 알림 칸. 늘 붙어 있어야 글이 바뀔 때 읽힌다(새로 생긴 칸의 글은 대개 읽지 않는다)
  const live = document.createElement('span');
  live.className = 'guide-live';
  live.setAttribute('role', 'status');
  const button = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  };
  document.querySelector('.bottom .float').append(box, live);
  let trip = null;
  function clear() {
    trip = null;
    box.hidden = true;
    box.replaceChildren();
  }
  // 다른 것을 눌렀다(main.js travel.cancel). 걷는 중이고 길이 그대로면 안내를 남긴다: 곤충을 고르는 것처럼 길을 바꾸지 않는 누름이 있다.
  // 길이 바뀐 누름(땅, 문, 의자, 물)은 다음 화면의 update 가 지운다
  function cancel() {
    if (trip && !trip.arrived && trip.remaining() > 0) return;
    clear();
  }
  // 마당에 닿아 메뉴가 닫히기를 기다리는 동안 메뉴에서 다른 것을 골랐으면 꾸미기를 열지 않는다
  document.getElementById('menu')?.addEventListener('click', (e) => { if (trip?.d.then && trip.remaining() === 0 && e.target.closest('button, a')) clear(); }, true);
  function paint(done) {
    const percent = Math.round(done * 100);
    if (percent === trip.percent) return;
    trip.percent = percent;
    fill.style.width = percent + '%';
    meter.setAttribute('data-done', String(percent));
  }
  function begin(d) {
    clear();
    if (!go(d)) return false;
    const remaining = character.trackWalk();
    // 막대는 걸어온 거리 ÷ (걸어온 거리 + 남은 길의 길이)로 잰다. 남은 지점의 수로 재면 트인 곳에서 멀리 보이는 지점까지 한꺼번에 지워져
    // 막대가 바로 차 버리고, 처음 잰 길이에 견주면 걷기 시작하며 길이 곧게 펴질 때(처음 길은 칸을 따라 꺾여 있다) 껑충 뛴다
    const current = trip = {d, remaining, walked: 0, from: {x: character.pos.x, z: character.pos.z}, done: 0, percent: -1, arrived: false};
    title.textContent = d.label + ' 가는 길';
    box.setAttribute('aria-label', title.textContent);
    paint(0);
    box.append(info, button('멈추기', () => {
      if (trip !== current || current.arrived) return;
      if (remaining() > 0) character.stop();
      clear();
    }));
    box.hidden = false;
    live.textContent = d.label + ' 쪽으로 걸어갑니다';
    return true;
  }
  // 이미 그곳에 서 있을 때(안내 목록의 "현재 위치"를 눌렀다): 걷지 않고 거기서 할 수 있는 일을 바로 보인다.
  // 단추를 보였거나 할 일을 알렸으면 true. 그곳에 따로 보일 것이 없으면 false
  function here(d) {
    clear();
    if (!canUse() || character.place !== 'yard' || fishing.phase !== 'idle') return false;
    // 들어가는 문은 바로 앞(1.1칸, src/entrance.js)에서만 단추가 나온다. 그보다 떨어져 있으면 문 앞까지 걷는다
    if (DOORS.has(d.id) && Math.hypot(character.pos.x-d.x, character.pos.z-d.z) >= 1) { begin(d); return true; }
    const current = trip = {d, remaining: character.trackWalk(), arrived: false};
    if (current.remaining() !== 0) { clear(); return false; }
    return arrive(current, false);
  }
  // 도착한 곳에서 할 수 있는 일을 단추로 보인다. 단추를 보였거나 할 일을 알렸으면 true
  function arrive(current, walked = true) {
    const {d} = current;
    current.arrived = true;
    const offer = (name, action) => button(name, () => {
      if (trip !== current || current.remaining() !== 0 || !canUse() || fishing.phase !== 'idle') return;
      clear();
      action();
    });
    const choices = [];
    // 꾸미러 온 길(main.js). 도착하면 꾸미기가 열린다. 걷는 동안 「멈추기」를 누르거나 다른 곳으로 가면 열리지 않는다
    if (d.then) { clear(); d.then(); return true; }
    if (d.id === 'farm') {
      // 칸 앞에 서서 그 칸의 단추 줄(심기, 거두기)을 쓰는 중이면 단추를 겹쳐 띄우지 않는다
      if (farmFocus()) { clear(); return false; }
      const choice = farmGuide();
      if (choice?.label) {
        // 누르는 순간 고른 칸이 아직 그대로인지만 본다(다른 칸이 그사이 다 자란 것은 상관없다)
        choices.push(offer(choice.label, () => {
          if (farmStill(choice)) travel.lifeAction('life:plot:' + choice.index);
          else ui.toast('밭이 달라졌습니다. 원하는 칸을 눌러 주세요');
        }));
      } else {
        clear();
        ui.toast(choice?.tip || '밭에서 원하는 칸을 눌러 보세요');
        return true;
      }
    } else if (d.id === 'plaza') {
      for (const dest of stops)
        choices.push(offer(dest.label + ' 가기', () => begin(dest)));
    } else if (d.id === 'pond' || d.id === 'beach') {
      const point = d.id === 'pond' ? POND : {x:d.x, z:shoreZ(d.x)+1.5};
      choices.push(offer(d.id === 'pond' ? '민물낚시 시작' : '바다낚시 시작', () => fishing.start(point)));
    }
    if (choices.length) {
      box.replaceChildren(...choices, button('닫기', clear));
      box.setAttribute('aria-label', d.label + '에서 할 수 있는 일');
      box.hidden = false;
      live.textContent = (walked ? d.label + '에 도착했습니다. ' : '') + choices.map(b => b.textContent).join(', ') + ' 가운데 고를 수 있습니다';
      return true;
    }
    clear();
    // 작업대·연주대·장터·초원·쉼터 문에는 가까이 가면 기존 활동 단추가 뜬다.
    if (d.id === 'forest') { ui.toast('숲 공터에 도착했습니다. 버섯과 솔방울을 주워 보세요'); return true; }
    if (d.id === 'orchard') { ui.toast('농원에 도착했습니다. 나무나 벌통, 양을 눌러 보세요'); return true; }
    if (d.id === 'shelter') { ui.toast('쉼터 앞에 도착했습니다'); return true; }
    if (d.id === 'wood') { ui.toast('숲 어귀에 도착했습니다. 들어가면 그늘숲입니다'); return true; }
    if (d.id === 'dock') { ui.toast('나루에 도착했습니다. 배를 타면 조개섬으로 갑니다'); return true; }
    return false;
  }
  function update(walkingMode) {
    if (!trip) return;
    const left = trip.remaining();
    // 길이 바뀌었거나(다른 곳을 눌러 걷기, 멈춤, 앉기, 막혀서 길을 비움) 걷기 방식을 떠났으면 말없이 끝낸다
    if (!walkingMode || left < 0 || character.place !== 'yard' || fishing.phase !== 'idle') {
      clear();
      return;
    }
    if (left) {
      const {x, z} = character.pos;
      trip.walked += Math.hypot(x - trip.from.x, z - trip.from.z);
      trip.from = {x, z};
      // 뒤로 가는 일이 없게 가장 많이 온 값을 지킨다
      trip.done = Math.max(trip.done, trip.walked / Math.max(0.1, trip.walked + trip.remaining.distance()));
      paint(trip.done);
      return;
    }
    // 밭에 닿은 뒤 곁의 칸이 단추를 보이면 안내의 단추는 거둔다(같은 일을 하는 단추가 두 벌이 되지 않게)
    if (trip.arrived) { if (trip.d.id === 'farm' && farmFocus()) { clear(); return; } box.hidden = !canUse(); return; }
    if (!canUse()) return;
    const {d} = trip;
    // 길을 다 걸었는데 목적지에서 멀다(길 찾기가 가까운 칸에서 끝났다)
    if (Math.hypot(character.pos.x-d.x, character.pos.z-d.z) >= 2.1) {
      clear();
      ui.toast('그곳까지 이어진 길을 찾지 못했습니다', 'error');
      return;
    }
    // 수첩이나 메뉴를 열어 둔 채 닿았으면 닫을 때까지 기다린다. 창 뒤에서 꾸미기가 열리지 않게 한다
    if (d.then && document.querySelector('dialog[open], .share-layer:not([hidden]), .online-layer:not([hidden]), #menu:not([hidden])')) return;
    arrive(trip);
  }
  return {begin, here, update, clear, cancel, get visible() { return !box.hidden; }};
}
