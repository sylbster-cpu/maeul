// 다른 화면으로 들어가는 어귀의 흐름(2026-12-26, thicket-play.js 에서 떼어 냄). 숲 어귀(그늘숲)와 깊은 숲 어귀가 함께 쓴다.
// 어귀를 누르면 그 앞으로 걸어가고, 앞에 서면 들어가는 단추가 나온다. three.js 를 부르지 않는다
import { gateSight } from './gates.js';
const REACH = 1.1, LEAVE = 1.7;
// 어귀 앞까지 남은 거리. 서는 자리에서 문까지 이은 줄에서 잰다. 서는 자리에서만 재면 문에 바짝 선 사람에게 단추가 나오지 않는다(2026-12-26 사용자 "그늘숲 입장이 안 돼요")
export function doorGap({ x, z, stand }, p) {
  const dx = x - stand.x, dz = z - stand.z, k = Math.max(0, Math.min(1, ((p.x - stand.x) * dx + (p.z - stand.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - stand.x - dx * k, p.z - stand.z - dz * k);
}
export const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

// place: { x, z, stand }, art: { select, update }, name: 단추 묶음의 이름, label 과 note: 단추의 글
export function createEntrance({ place, name, label, note, character, view, input, ui, art, guest = false, canUse = () => true, idle = () => true, enter = () => {} }) {
  let time = 0; const show = () => art.update(time, character.place === 'yard' ? character.pos : null, gateSight(view));
  if (guest) return { action() {}, update(dt) { time += dt; show(); }, get focused() { return false; } }; // 친구 집을 구경하는 동안에는 모습만 보인다
  let picked = false, intent = false, dest = null, near = false, regain = false; const { stand } = place, gap = () => doorGap(place, character.pos);
  function action() {
    if (!canUse() || character.place !== 'yard') return; picked = true; art.select(true); if (gap() < REACH && !character.walking) { character.face?.(place.x, place.z); intent = false; return; }
    input?.setMode?.('walk'); const moved = character.goTo(stand.x, stand.z); if (character.routeBlocked) { picked = false; ui.toast('그곳까지 이어진 길을 찾지 못했습니다', 'error'); return; }
    intent = true; dest = character.destination || null; if (moved) view.showMarker?.(stand.x, stand.z);
  }
  const actions = el('div', null, `life-actions farm-actions ${name}-actions`), go = el('button', label); actions.hidden = true; go.type = 'button'; go.dataset.act = 'enter'; go.append(el('small', note)); go.addEventListener('click', () => { if (canUse()) enter(); }); actions.append(go); document.getElementById('deeds')?.append(actions);
  function update(dt) {
    time += dt; const yard = character.place === 'yard', walk = input.state.mode === 'walk';
    if (picked) {
      const to = character.destination, turned = intent && character.walking && dest && to && Math.hypot(to.x - dest.x, to.z - dest.z) > 0.05;
      if (!yard || !walk || turned || (!character.walking && (intent ? gap() >= REACH : gap() > LEAVE)) || (!intent && character.walking)) { picked = intent = false; } else if (intent && !character.walking) { intent = false; character.face?.(place.x, place.z); }
    }
    near = canUse() && yard && walk && idle() && !character.walking && gap() < REACH; art.select(near || picked);
    if (actions.hidden === near) { if (!near && actions.contains(document.activeElement)) regain = true; actions.hidden = !near; if (near && regain) { regain = false; if (document.activeElement === document.body) go.focus({ preventScroll: true }); } } show();
  }
  return { action, update, get focused() { return near; } };
}
// 어귀가 들고 있는 기록 하나를 다른 탭과 맞춘다
export function watchBook(book, key) {
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e) => { if (e.key === key) book.reload(); }); window.addEventListener('pageshow', (e) => { if (e.persisted) book.reload(); });
}
