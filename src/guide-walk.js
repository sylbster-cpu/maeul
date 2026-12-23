// 마을 안내에서 고른 경로만 따라간다. 다른 이동을 시작하면 이전 동작을 실행하지 않는다.
import { POND, shoreZ } from './parts.js';

export function createGuideWalk({character, travel, fishing, ui, canUse, farmGuide, go, destinations}) {
  const box = document.createElement('div');
  box.className = 'guide-walk';
  box.hidden = true;
  const title = document.createElement('strong');
  title.setAttribute('role', 'status');
  const meter = document.createElement('progress');
  meter.setAttribute('aria-label', '걸어온 경로');
  const info = document.createElement('div');
  info.append(title, meter);
  const button = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  };
  document.querySelector('.bottom .float').append(box);
  let trip = null;
  function clear() {
    trip = null;
    box.hidden = true;
    box.replaceChildren();
  }
  function begin(d) {
    clear();
    if (!go(d)) return;
    const remaining = character.trackWalk();
    const current = trip = {d, remaining, arrived:false};
    title.textContent = d.label + ' 가는 길';
    meter.max = Math.max(1, remaining());
    meter.value = 0;
    box.append(info, button('멈추기', () => {
      if (trip !== current || current.arrived) return;
      if (remaining() > 0) character.stop();
      clear();
    }));
    box.hidden = false;
  }
  // 이미 그곳에 서 있을 때(안내 목록의 "현재 위치"를 눌렀다): 걷지 않고 거기서 할 수 있는 일을 바로 보인다.
  // 단추를 보였거나 할 일을 알렸으면 true. 그곳에 따로 보일 것이 없으면 false
  function here(d) {
    clear();
    if (!canUse() || character.place !== 'yard' || fishing.phase !== 'idle') return false;
    const current = trip = {d, remaining: character.trackWalk(), arrived: false};
    if (current.remaining() !== 0) { clear(); return false; }
    return arrive(current);
  }
  // 도착한 곳에서 할 수 있는 일을 단추로 보인다. 단추를 보였거나 할 일을 알렸으면 true
  function arrive(current) {
    const {d} = current;
    current.arrived = true;
    const offer = (name, action) => button(name, () => {
      if (trip !== current || current.remaining() !== 0 || !canUse() || fishing.phase !== 'idle') return;
      clear();
      action();
    });
    const choices = [];
    if (d.id === 'farm') {
      const choice = farmGuide();
      if (choice?.label) {
        choices.push(offer(choice.label, () => {
          const now = farmGuide();
          if (now?.index === choice.index && now.label === choice.label) travel.lifeAction('life:plot:' + choice.index);
          else ui.toast('밭이 달라졌어요. 원하는 칸을 눌러 주세요.');
        }));
      } else {
        clear();
        ui.toast(choice?.tip || '밭에서 원하는 칸을 눌러 보세요.');
        return true;
      }
    } else if (d.id === 'plaza') {
      for (const dest of destinations.filter(p => p.id === 'stage' || p.id === 'work'))
        choices.push(offer(dest.label + '로', () => begin(dest)));
    } else if (d.id === 'shelter') {
      choices.push(offer('쉼터 들어가기', () => travel.walkToShelter()));
    } else if (d.id === 'pond' || d.id === 'beach') {
      const point = d.id === 'pond' ? POND : {x:d.x, z:shoreZ(d.x)+1.5};
      choices.push(offer(d.id === 'pond' ? '민물낚시 시작' : '바다낚시 시작', () => fishing.start(point)));
    }
    if (choices.length) {
      box.replaceChildren(...choices, button('닫기', clear));
      box.hidden = false;
      return true;
    }
    clear();
    // 작업대·연주대·초원에는 가까이 가면 기존 활동 단추가 뜬다.
    if (d.id === 'forest') { ui.toast('숲 공터에 도착했어요. 버섯이나 솔방울에 다가가면 주울 수 있어요.'); return true; }
    return false;
  }
  function update(walkingMode) {
    if (!trip) return;
    const left = trip.remaining();
    if (!walkingMode || left < 0 || character.place !== 'yard' || fishing.phase !== 'idle') {
      clear();
      return;
    }
    if (left) {
      if (meter.value !== meter.max - left) meter.value = meter.max - left;
      return;
    }
    if (trip.arrived) { box.hidden = !canUse(); return; }
    if (!canUse()) return;
    const {d} = trip;
    if (Math.hypot(character.pos.x-d.x, character.pos.z-d.z) >= 2.1) {
      clear();
      ui.toast('길이 막혀 목적지까지 갈 수 없습니다.', 'error');
      return;
    }
    arrive(trip);
  }
  return {begin, here, update, clear, get visible() { return !box.hidden; }};
}
