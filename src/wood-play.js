// 그늘숲의 진행(2026-12-24, 18단계). 규칙은 shade.js(마주하기)와 wood.js(길과 기록), 장면은 wood-view.js 에 있다.
// 땅을 누르면 걷고, 그늘을 누르면 등불을 비춘다. 아래 단추 셋(방울, 등불, 비키기)만으로도 할 수 있다. 마주하고 싶지 않으면 지나간다
import { createWoodView } from './wood-view.js';
import { FLAME, GEAR, KINDS, KIND_ORDER, bellReach, nearest, ring, ringTime, shine, sidestep, startMeet, stepMeet, walkTo } from './shade.js';
import { FINDS, FIND_ORDER, GEARS, GEAR_ORDER, GLADES, costWord, createWoodBook, gearCheck, gearOf, lootOf, metCount, spotKey, takenOn, woodLeft, woodOfDay } from './wood.js';
import { flameArt, woodArt } from './wood-art.js';
import { NEIGHBORS, NEIGHBOR_KEY, readNeighbors } from './neighbors.js';
import { josa } from './neighbor-talk.js';
import { drawBench } from './bench-play.js';
import { STALL_STYLE } from './stall-style.js';
import { createLead } from './lead.js';

// 함께 온 주민이 저마다 돕는 법(2026-12-26 사용자 "그늘숲 동료 마다 능력이 다른가요?"). 하는 일은 shade.js 의 PAL 에 있다
export const PALS = Object.freeze({ dani: Object.freeze({ help: 'ember', word: '불씨를 돌봐 줍니다.' }), haesol: Object.freeze({ help: 'lamp', word: '함께 비춰 줍니다.' }), boreum: Object.freeze({ help: 'bell', word: '방울 울릴 때를 늘려 줍니다.' }) });

const NEIGHBOR_IDS = Object.keys(NEIGHBORS);
const NAMES = Object.freeze(['얕은 숲', '이끼 숲', '고요한 숲', '안개 숲', '큰뿔의 빈터']);
const TIPS = Object.freeze({
  hare: '뛰어 덮칩니다. 주황빛 자리에서 비키세요.', boar: '곧게 달립니다. 옆으로 비키세요.', owl: '넓게 내려앉습니다. 멀리 비키세요.',
  fox: '한 번 속이고 덤빕니다. 끝까지 보세요.', stag: '멀면 달려들고, 가까우면 둘레를 칩니다. 웅크리면 비키세요.',
});
const FRAME = `
  .life-panel{position:fixed;margin:auto;color:#4a2f1b;font:inherit;overflow:auto}
  .life-panel::backdrop{background:transparent}
  .wood-book{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;flex:1 1 0;min-height:0;overflow-y:auto;align-content:start;margin:4px 0 6px}
  .wood-book div{display:grid;grid-template-columns:52px 1fr;column-gap:8px;align-items:center;min-height:64px;color:#fff4d8;font-size:13px;line-height:17px;word-break:keep-all}
  .wood-book div:first-child{grid-column:1/-1}
  .wood-book i{display:block;width:52px;height:52px;grid-row:span 2}
  .wood-book strong{align-self:end;font-size:15px;color:#fff8e4}.wood-book small{align-self:start;font-size:13px;color:#ffe6b0}
  .wood-bag{display:flex;justify-content:center;gap:16px;margin:2px 0 6px}
  .wood-bag span{display:flex;align-items:center;gap:5px;font-size:15px;color:#fff4d8}
  .wood-bag i{display:block;width:30px;height:30px}
  @media(max-height:480px) and (orientation:landscape){#wood-panel .bench-list{grid-template-columns:repeat(3,minmax(0,1fr))}}
`;
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

export function mountWood({ canvas, assets, storage, today, calm = false, sound = () => {}, haptics = null, onHome = () => {} }) {
  const $ = (id) => document.getElementById(id), book = createWoodBook(storage), state = () => book.state;
  const sheet = el('style'); sheet.textContent = STALL_STYLE + FRAME; document.head.append(sheet);
  const dialog = el('dialog', null, 'life-panel'); dialog.id = 'wood-panel'; dialog.setAttribute('aria-labelledby', 'wood-heading'); document.body.append(dialog);
  const view = createWoodView({ canvas, assets, calm });
  let where = -1, meet = null, day = today(), flame = FLAME, friend = null, busy = false, hidden = false, again = false, wish = null, spots = [], sign = '', told = new Set(), queue = Promise.resolve(), left = 0;
  let kept = null, focusOn = null, pick = '', settle = 0; // 연습 전의 불씨, 다시 그린 뒤 초점을 돌려줄 단추, 고른 도구와 그 뒤 잠깐 누름을 받지 않는 때
  const press = { down: false, done: false, until: 0 }; // 마주할 때의 누름 하나. 단추가 새로 그려져도 같은 손가락의 click 을 거른다
  const gear = () => Object.fromEntries(GEAR_ORDER.map((id) => [id, gearOf(state(), id)])), say = (text) => { $('message').textContent = text; };
  const metAll = () => KIND_ORDER.reduce((n, id) => n + metCount(state(), id), 0), facing = () => !!meet && meet.foes.length > 0 && !meet.over, lost = () => meet?.over === 'out', fresh = () => metAll() < 3;
  const tamed = () => KIND_ORDER.some((id) => state().met?.[id]?.friend > 0); // 방울로 달래 본 적이 있는가

  // ---- 곳을 옮긴다 ----
  // 그 빈터에서 오늘 아직 만나지 않은 그늘. again 이면 이미 만난 것도 다시 나온다(얻는 것은 없다)
  function open(i) {
    where = i; wish = null; told = new Set(); gained = -9; cue = null; hit = { at: -9, text: '' }; const list = i < 0 ? [] : woodOfDay(day)[i].map((id, no) => ({ id, no })).filter(({ no }) => again || !takenOn(state(), day).includes(spotKey(i, no))); spots = list.map((f) => f.no);
    meet = startMeet({ foes: list.map((f) => f.id), gear: gear(), flame, friend: PALS[friend]?.help || null, ease: metAll() ? 0 : 2.4 }); if (i < 0) meet.self.z = 3.2; view.setPlace(i, new Date(day).getUTCDate() || 1); view.setFriend(friend); view.setLantern(gearOf(state(), 'lamp')); view.setMeet(meet); title(); bar();
    const tip = i > 0 && list.every((f) => state().met?.[f.id]) && bellTip() ? '방울로 달래면 달빛 실을 얻습니다.' : ''; // 처음 보는 그늘이 있으면 그 그늘을 피하는 법이 먼저다
    say(i < 0 ? book.problem || (flame === FLAME ? '길을 따라 숲 안으로 갑니다.' : '숲 어귀입니다.') : list.length ? `${[...new Set(list.map((f) => KINDS[f.id].label))].join(', ')}이 있습니다. ${tip || (list.length > 1 ? '하나씩 덤빕니다.' : TIPS[list[0].id])}` : tip || '오늘은 조용합니다. 더 깊이 갈 수 있습니다.');
  }
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // 등불로만 흩어 온 사람에게 방울의 쓰임을 한 번 일러 준다(2026-12-25). 달래 본 적이 있으면 말하지 않는다
  const BELL_SEEN = 'maeul:bell-hint-seen'; let belled = false; try { belled = !!storage?.getItem(BELL_SEEN); } catch { /* 읽지 못하면 한 번 더 말할 뿐이다 */ }
  function bellTip() {
    const met = Object.values(state().met || {}); if (belled || again || !met.some((m) => m.gone > 0) || met.some((m) => m.friend > 0)) return false;
    belled = true; try { storage?.setItem(BELL_SEEN, '1'); } catch { /* 적지 못하면 다음에 한 번 더 말할 뿐이다 */ } return true;
  }
  async function change(i, text = null) {
    if (busy) return; busy = true; if (i !== where && again) { again = false; flame = kept; } // 연습에서 찬 불씨는 가져가지 않는다
    try {
      bar(); $('stage').classList.add('dim'); if (!calm) await wait(210); await queue;
      if (i < 0) { flame = FLAME; book.reload(); if (today() !== day) { day = today(); text = '날이 밝았습니다. 새 그늘이 나왔습니다.'; } } open(i); if (text) say(text); await wait(30);
    } finally { $('stage').classList.remove('dim'); busy = false; bar(); }
  }
  function title() {
    $('where').textContent = where < 0 ? '그늘숲' : NAMES[where]; $('sub').textContent = where < 0 ? '숲 어귀' : `${where + 1}/${GLADES}번째 빈터`; const lit = meet?.flame ?? flame; $('lamp').setAttribute('aria-label', `불씨 ${lit}개`); $('lamp').dataset.n = lit; $('lamp').textContent = `${lit}/${FLAME}`;
    $('book-open').textContent = facing() || lost() ? '지나가기' : '수첩'; $('book-open').disabled = lost();
  }
  $('lamp').paint = (ctx, r) => { const n = Number($('lamp').dataset.n); for (let i = 0; i < FLAME; i++) flameArt(ctx, r.left + 11 + i * 18.5, r.top + r.height / 2, 11, i < n); return { own: true }; };

  // ---- 단추 ----
  function actions() {
    if (where < 0) return [['friend', friend ? `${josa(NEIGHBORS[friend].label, '과', '와')} 함께` : '함께 가기'], ['tools', '도구'], ['deep', '숲으로']]; // 주로 누를 것이 줄의 끝이다
    if (facing() || lost()) return [['ring', '방울'], ['shine', '등불'], ['side', '비키기']]; // 불씨가 다 꺼진 뒤 어귀로 돌아갈 때까지는 꺼 둔다
    const quiet = !meet.foes.length || meet.over === 'clear', more = where < GLADES - 1; return [['back', '어귀로'], ...(quiet && !again ? [['again', '다시 만나기']] : []), ...(more ? [['deep', '더 깊이']] : [])];
  }
  // 지금 하면 좋은 것을 밝힌다: 숨을 고르는 그늘이 있으면 등불, 귀 기울일 때면 방울
  const hot = () => (!facing() ? null : meet.foes.some((f) => !f.done && ringTime(meet, f) && bellReach(meet, f)) ? 'ring' : meet.foes.some((f) => f.state === 'dazed') ? 'shine' : meet.foes.some((f) => f.state === 'tell' || f.state === 'strike') ? 'side' : null);
  function bar() {
    const list = actions(), off = busy || lost(), key = `${list}|${off}`, holder = $('actions');
    if (key !== sign && !press.down) { // 누르고 있는 동안에는 바꾸지 않는다. 손을 뗄 때의 click 이 새 단추로 가기 때문이다
      if (/^ring,/.test(sign) && !/^ring,/.test(key)) press.until = performance.now() + 400; // 잇달아 누르던 손이 새 단추를 누르지 않게
      sign = key; if (holder.contains(document.activeElement)) focusOn = document.activeElement.dataset.go;
      holder.replaceChildren(...list.map(([go, label]) => { const b = el('button', label); b.type = 'button'; b.dataset.go = go; b.disabled = off; if (go === 'deep') b.className = 'primary';
        // 마주할 때는 누르는 순간에 움직인다(손을 뗄 때까지 기다리면 늦다). 자판과 화면 읽기는 click 으로 온다
        const quick = ['ring', 'shine', 'side'].includes(go); if (quick) b.addEventListener('pointerdown', (e) => { if (e.button) return; press.down = press.done = true; act(go); }); b.addEventListener('click', (e) => { if (e.detail && (press.done || performance.now() < press.until)) { press.done = false; return; } act(go); }); return b; })); holder.hidden = false;
      if (focusOn && !off) { if (document.activeElement === document.body) (holder.querySelector(`[data-go="${focusOn}"]`) || holder.querySelector('button'))?.focus({ preventScroll: true }); focusOn = null; }
    }
    const now = facing() ? hot() : lost() ? null : 'deep'; for (const b of holder.children) { const on = b.dataset.go === now; if (b.classList.contains('primary') !== on) b.classList.toggle('primary', on); }
  }
  // click 은 손을 뗀 바로 뒤에 온다. 그것까지 지난 다음 단추를 바꾼다
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, () => { if (press.down) setTimeout(() => { press.down = press.done = false; bar(); }, 60); });
  // 등불: 닿는 거리면 바로 비추고, 멀면 다가가서 비춘다
  function light(no = null) {
    // 고른 그늘이 없으면 숨을 고르는 그늘을 먼저 비춘다(밝아진 단추가 가리키는 것)
    const s0 = meet.self, away = (q) => Math.hypot(q.x - s0.x, q.z - s0.z), f = meet.foes.find((q) => q.no === no && !q.done) || meet.foes.filter((q) => q.state === 'dazed').sort((a, b) => away(a) - away(b))[0] || nearest(meet); if (!f) return; const s = meet.self, d = Math.hypot(f.x - s.x, f.z - s.z), reach = GEAR.lamp.reach[meet.gear.lamp] + KINDS[f.id].size;
    if (d <= reach || f.state === 'tell' || f.state === 'strike') { wish = null; shine(meet, f.no); return; } wish = f.no; const k = (d - reach * 0.7) / d; walkTo(meet, s.x + (f.x - s.x) * k, s.z + (f.z - s.z) * k);
  }
  function act(go) {
    if (busy || dialog.open || !meet) return;
    if (facing()) { if (go === 'ring') { wish = null; ring(meet); } else if (go === 'shine') light(); else if (go === 'side') { wish = null; sidestep(meet); } return; }
    if (meet.over === 'out') return;
    if (go === 'deep') { if (where < 0 && today() !== day) day = today(); change(where + 1); } else if (go === 'back') change(-1); else if (go === 'again') { kept = flame; again = true; flame = FLAME; change(where, '얻는 것은 없습니다. 마음껏 겨뤄 보세요.'); } else if (go === 'tools') { pick = ''; tools(); } else if (go === 'friend') company();
  }
  function pass() { if (busy || !facing()) return; flame = meet.flame; change(where < GLADES - 1 ? where + 1 : -1, where < GLADES - 1 ? null : '큰뿔 그늘을 지나쳐 어귀로 돌아왔습니다.'); }
  $('book-open').addEventListener('click', () => { if (facing()) pass(); else if (!lost()) notes(); });
  // 누른 채 끌면 손가락을 따라 걷고 떼면 선다(src/lead.js). 그동안 다른 손가락으로 그늘과 단추를 누를 수 있다
  const lead = createLead(), halt = () => { if (meet) meet.self.goal = null; }, rest = () => { if (lead.cancel()) halt(); };
  function follow(dt) {
    if (lead.id === null) return; if (meet.over === 'out') { rest(); return; } const to = lead.step(dt), p = to && view.groundAt(to.x, to.y); if (!p) return; wish = null;
    if (Math.hypot(p.x - meet.self.x, p.z - meet.self.z) < 0.35) halt(); else walkTo(meet, p.x, p.z, { lead: true });
  }
  canvas.addEventListener('pointermove', (e) => lead.move(e.pointerId, e.clientX, e.clientY));
  canvas.addEventListener('pointerup', (e) => { if (lead.up(e.pointerId, e.clientX, e.clientY, e.timeStamp)?.kind === 'stop') halt(); });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === lead.id) rest(); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || busy || dialog.open || !meet || meet.over === 'out') return; const at = view.hit(e.clientX, e.clientY); if (!at) return;
    if (at.foe !== undefined && facing()) { if (!lead.on) { lead.down(e.pointerId, e.clientX, e.clientY, { ms: e.timeStamp, solid: true }); canvas.setPointerCapture?.(e.pointerId); } light(at.foe); return; }
    if (lead.on) return; wish = null; lead.down(e.pointerId, e.clientX, e.clientY, { ms: e.timeStamp, solid: !!at.key }); canvas.setPointerCapture?.(e.pointerId);
    if (at.key && !facing()) { const [x, z] = view.exits[at.key] || [0, 0]; walkTo(meet, x, z); wish = at.key; return; } const p = at.key ? view.exits[at.key] : [at.x, at.z]; walkTo(meet, p[0], p[1]);
  });

  // ---- 일어난 일 ----
  const once = (key, text) => { if (told.has(key)) return; told.add(key); say(text); };
  // 처음 몇 번은 글이 켜진 단추와 늘 같은 말을 한다. 일어난 일이 아니라 단추를 켜는 셈(hot)을 따르므로 그늘이 둘이어도 어긋나지 않는다. 방금 얻은 말은 덮지 않는다
  let gained = -9, cue = null, hit = { at: -9, text: '' };
  function coach() {
    if (meet.time - gained < 1.8) return; const lit = fresh() ? hot() : null, key = lit === 'ring' ? cue || 'side' : lit; /* 방울 때는 짧아서 하던 말을 그대로 둔다 */ if (key === cue) return; cue = key;
    if (key === 'side') say('웅크렸습니다. 주황빛 자리에서 비키세요.'); else if (key === 'shine') say(`${meet.time - hit.at < 0.6 ? hit.text : '숨을 고릅니다.'} 지금 등불을 비추세요.`);
  }
  function gain(f, how) {
    gained = meet.time; cue = null;
    const spot = spots[f.no], id = f.id, at = where, on = day; if (again) { say(how === 'gone' ? `${josa(KINDS[id].label, '이', '가')} 흩어졌습니다.` : `${josa(KINDS[id].label, '이', '가')} 숲으로 돌아갔습니다.`); return; }
    const loot = lootOf(state(), id, how, on), what = Object.entries(loot).map(([k, n]) => `${FINDS[k].label} ${n}${FINDS[k].unit}`).join(', '); say(`${what}, 얻었습니다.`.replace(/^(.+), 얻었/, (_, w) => `${josa(w, '을', '를')} 얻었`));
    queue = queue.then(() => book.record({ type: 'meet', day: on, glade: at, no: spot, how })).then((r) => { if (!r.ok) say(r.reason); });
  }
  function hear() {
    const s = meet.self, list = meet.events.splice(0); for (const e of list) {
      const f = meet.foes.find((q) => q.no === e.no), y = f ? view.topOf(f.no) * 0.5 : 1;
      if (e.type === 'tell') { sound('crouch', { pitch: f.id === 'hare' ? 1.5 : f.id === 'stag' ? 0.7 : 1 }); }
      else if (e.type === 'trick') sound('step');
      else if (e.type === 'strike') { sound('rush', { pitch: f.id === 'stag' ? 0.7 : f.id === 'hare' ? 1.4 : 1 }); if (e.shape === 'ring') view.bump(0.6); }
      else if (e.type === 'dazed') { view.burst(f.x, 0.15, f.z, 0xcfc8a8, 6, 0.5); }
      else if (e.type === 'dash') { sound('step'); view.burst(s.x, 0.1, s.z, 0xd8d2b4, 4, 0.4); }
      else if (e.type === 'shine') { sound('lantern', { pitch: e.hit ? 1.2 : 0.9 }); view.shineAt(meet.gear.lamp); if (!e.hit && fresh()) say('숨을 고를 때 비춰야 옅어집니다.'); }
      else if (e.type === 'lit') { view.flash(f.no); view.burst(f.x, y, f.z, 0xffe9a0, 9); view.bump(0.35); haptics?.pulse(14); sound('find', { pitch: 1 + 0.08 * (KINDS[f.id].need - e.left) }); }
      else if (e.type === 'help') { view.flash(f.no); view.burst(f.x, y, f.z, 0xffd0a0, 7); once('help', `${josa(NEIGHBORS[friend]?.label || '친구', '이', '가')} 도와줍니다.`); }
      else if (e.type === 'ember') { flame = e.flame; title(); view.burst(s.x, 1, s.z, 0xffb45a, 12, 1.2); sound('chime', { pitch: 0.9 }); haptics?.pulse(12); if (meet.time - gained > 2.5) say(`${josa(NEIGHBORS[friend]?.label || '친구', '이', '가')} 불씨를 살렸습니다.`); } // 방금 얻은 말을 덮지 않는다
      else if (e.type === 'ring') { sound('bell', { pitch: e.hit ? 1.12 : 1, gain: e.hit ? 1.2 : 0.7 }); view.ringAt(); if (!e.hit && !tamed()) say(e.early ? '조금 일렀습니다. 고리가 몸에 닿을 때 울리세요.' : e.far ? '너무 멀어 듣지 못합니다.' : '듣지 않습니다. 웅크렸을 때 울리세요.'); }
      else if (e.type === 'calm') { view.burst(f.x, y + 0.4, f.z, 0xffe07a, 8, 1.3); haptics?.pulse(10); if (e.calm < e.need) once('calm', '귀를 기울입니다. 조금만 더.'); }
      else if (e.type === 'gone') { view.burst(f.x, y, f.z, 0xb9aeff, 18, 1.5); sound('fade'); haptics?.pulse([12, 40, 18], { ticks: 2 }); gain(f, 'gone'); }
      else if (e.type === 'friend') { view.burst(f.x, y + 0.5, f.z, 0xffd98a, 14, 1.6); sound('chime'); haptics?.pulse([10, 30, 10], { ticks: 2 }); gain(f, 'friend'); }
      else if (e.type === 'hurt') { view.hurt(); view.burst(s.x, 1, s.z, 0xff9a4a, 8); sound('bump'); haptics?.pulse(35); flame = e.flame; title(); if (e.flame > 0) { hit = { at: meet.time, text: e.flame === 1 ? '불씨가 하나 남았습니다.' : '불씨가 하나 꺼졌습니다.' }; say(hit.text); if (cue === 'shine') cue = null; /* 숨을 고르는 다른 그늘이 있으면 이어서 할 일을 말한다 */ } }
      else if (e.type === 'out') { left = 1.3; say('불씨가 다 꺼졌습니다.'); bar(); title(); }
      else if (e.type === 'clear') { flame = meet.flame = Math.min(FLAME, meet.flame + 1); title(); bar(); }
    }
  }
  view.onFrame((dt) => {
    if (!meet || busy || hidden || dialog.open) { rest(); return; } follow(dt); stepMeet(meet, dt); hear(); coach();
    if (left > 0 && (left -= dt) <= 0) { left = 0; change(-1, '불씨가 다 꺼져 어귀로 돌아왔습니다. 얻은 것은 그대로입니다.'); return; }
    if (typeof wish === 'number') { const f = meet.foes.find((q) => q.no === wish && !q.done), s = meet.self; if (!f || !s.goal || f.state === 'tell' || f.state === 'strike') { if (f && !s.goal && f.state !== 'tell') shine(meet, f.no); wish = null; } else if (Math.hypot(f.x - s.x, f.z - s.z) < GEAR.lamp.reach[meet.gear.lamp] * 0.85 + KINDS[f.id].size) { wish = null; shine(meet, f.no); } }
    else if (typeof wish === 'string' && !meet.self.goal) { const key = wish; wish = null; if (key === 'deep') act('deep'); else if (key === 'back') { if (where < 0) home(); else act('back'); } else if (key === 'tools') { pick = ''; tools(); } }
    bar();
  });

  // ---- 창 ----
  function panel(name) { dialog.replaceChildren(); dialog.dataset.panel = 'craft'; const heading = el('h2', name), body = el('div', null, 'market-body'), close = el('button', '닫기', 'life-close'); heading.id = 'wood-heading'; close.type = 'button'; close.addEventListener('click', () => dialog.close()); dialog.append(heading, body, close); return body; }
  const artOf = (id, small = false) => { const e = el('span', null, small ? 'need-art' : 'market-art'); e.setAttribute('aria-hidden', 'true'); e.paint = (ctx, r) => { woodArt(ctx, id, r.left + r.width / 2, r.top + r.height / 2, r.height * (small ? 0.48 : 0.46)); }; return e; };
  function tools(choice = '', keep = null) {
    const body = panel('도구 고치기'), s = state(); drawBench({ body, artOf, choice: choice || '그늘을 만나 얻은 것으로 고칩니다.', items: GEAR_ORDER.map((id) => {
      const level = gearOf(s, id), cost = GEARS[id].steps[level], check = gearCheck(s, id), name = `${GEARS[id].label}${level ? ` ${level + 1}` : ''}`; return { id, name, made: 0, ok: check.ok, reason: cost ? `${GEARS[id].words[level]}. ${check.reason || ''}` : check.reason || '', needs: cost ? Object.entries(cost).map(([k, need]) => ({ id: k, need, have: Math.min(need, woodLeft(s, k)) })) : [], say: `${name}. ${cost ? `${GEARS[id].words[level]}. ${josa(costWord(cost), '이', '가')} 듭니다.` : '다 고쳤습니다.'}`, attr: true,
        make: async () => {
          if (busy || performance.now() < settle) return; settle = performance.now() + 400; if (pick !== id) { pick = id; tools(`${GEARS[id].words[level]}. 한 번 더 누르면 고칩니다.`, id); return; }
          pick = ''; busy = true; const r = await book.record({ type: 'gear', id }); busy = false; settle = performance.now() + 400; if (r.ok) { sound('upgrade'); haptics?.pulse([12, 40, 18], { ticks: 2 }); view.setLantern(gearOf(state(), 'lamp')); meet.gear = gear(); } if (dialog.open) tools(r.ok ? `${GEARS[id].label}: ${GEARS[id].words[level]}.` : r.reason, id); } };
    }) }); if (!dialog.open) dialog.showModal(); if (keep) body.querySelector(`[data-make="${keep}"]`)?.focus({ preventScroll: true }); bar();
  }
  // 함께 갈 주민: 마을에서 인사한 적이 있는 주민만 고른다. 이웃 기록은 읽기만 한다
  function friends() { try { const r = readNeighbors(storage?.getItem(NEIGHBOR_KEY)), met = (r?.state || r)?.met || {}; return NEIGHBOR_IDS.filter((who) => Object.hasOwn(met, who)); } catch { return []; } }
  function company() {
    wish = null; const list = friends(); if (!list.length) { say('마을에서 주민과 이야기하면 함께 올 수 있습니다.'); return; } const at = list.indexOf(friend); friend = list[at + 1] || null; // 혼자 → 주민들 → 혼자
    const p = meet.self, z = p.z, x = p.x; meet = startMeet({ foes: [], gear: gear(), flame, friend: PALS[friend]?.help || null }); meet.self.x = x; meet.self.z = z; view.setFriend(friend); view.setMeet(meet); say(friend ? `${josa(NEIGHBORS[friend].label, '이', '가')} ${PALS[friend].word}` : '혼자 갑니다.'); bar();
  }
  function notes() {
    if (busy) return; const body = panel('그늘 수첩'), s = state(), bag = el('div', null, 'wood-bag'), list = el('div', null, 'wood-book'); const pic = (id, dim) => { const i = el('i'); i.setAttribute('aria-hidden', 'true'); i.paint = (ctx, r) => { ctx.save(); if (dim) ctx.globalAlpha = 0.25; woodArt(ctx, id, r.left + r.width / 2, r.top + r.height / 2, r.height * 0.46); ctx.restore(); return { own: true }; }; return i; };
    for (const id of FIND_ORDER) { const c = el('span'), n = woodLeft(s, id); c.dataset.find = id; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${FINDS[id].label} ${n}${FINDS[id].unit}`); c.append(pic(id, !n), el('b', String(n))); bag.append(c); }
    for (const id of [...KIND_ORDER].reverse()) { const n = metCount(s, id), c = el('div'); c.dataset.kind = id; c.append(pic(id, !n), el('strong', n ? KINDS[id].label : '아직 모르는 그늘'), el('small', n ? `흩음 ${s.met[id].gone} · 달램 ${s.met[id].friend}` : '아직 만나지 못했습니다')); list.append(c); }
    body.append(el('p', '등불로 흩으면 그늘 조각을, 방울로 달래면 달빛 실을 얻습니다.', 'market-board'), bag, list); dialog.showModal();
  }
  dialog.addEventListener('close', () => { dialog.replaceChildren(); if (document.activeElement === document.body) $('actions').querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); });
  // 떠나기 전에 적던 것을 마저 적는다
  async function home() { if (busy) return; busy = true; bar(); await queue; onHome(); }
  $('home').addEventListener('click', (e) => { e.preventDefault(); if (busy) queue.then(onHome); else home(); });
  // 다른 탭이 기록을 적었거나 날이 바뀌었으면 어귀에 있을 때 맞춘다. 숲 안에서는 들어온 날로 끝까지 간다
  function sync() { if (busy || dialog.open || !meet) return; book.reload(); if (where >= 0) return; if (today() !== day) { day = today(); say('날이 밝았습니다. 새 그늘이 나왔습니다.'); } meet.gear = gear(); view.setLantern(gearOf(state(), 'lamp')); }
  return { begin() { open(-1); }, view, book, act, pass, change, sync, pause(v) { hidden = v; if (v) press.down = press.done = false; }, get where() { return where; }, get meet() { return meet; }, get day() { return day; }, get busy() { return busy; }, get friend() { return friend; }, dialog };
}
