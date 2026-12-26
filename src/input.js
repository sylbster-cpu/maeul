// 조작. 포인터와 키 입력을 명령으로 바꿔 store 에 보낸다.
// 꾸미기 모드에서 놓는 것은 가구뿐이다. 바닥재, 벽지, 집의 겉모습, 집 키우기는 버튼으로 고른다.
import { PARTS, LEVELS, MAX_LEVEL, DEFAULT_WREATH } from './parts.js';
import { cellKey, clearCommands, layerOf, seatSpots, spaceSize } from './state.js';
import { sampleCommands } from './sample.js';
import { foundCounts, foundHint } from './gathering.js';
import { madeCounts, madeHint } from './farm-goods.js';
import { createLead, leadStep, SLIP } from './lead.js';
import { echoTap, watchTaps } from './windows.js';

const KEY_HINTS = {
  walkYard: '땅을 누르거나 WASD로 걷습니다. 집을 누르면 들어갑니다.',
  walkRoom: '의자를 누르면 앉습니다. 현관 깔개를 누르면 나갑니다.',
  seated: '앉았습니다. 다른 곳을 누르거나 걸으면 일어납니다.',
  select: '가구를 눌러 집은 뒤 옮길 자리를 누릅니다. R로 돌립니다.',
  erase: '치울 가구를 누릅니다. 끌면 이어서 치웁니다.',
  object: '누른 칸에 놓습니다. R로 돌립니다.',
  top: '탁자나 수납장 위를 누르면 올려놓습니다. R로 돌립니다.',
  wallitem: '벽을 누르면 그 자리에 겁니다.',
  carry: '옮길 자리를 누릅니다. R로 돌리고 Esc로 그만둡니다.',
  wreath: '벽을 누르면 겁니다. 화환 버튼을 다시 누르면 모양을 바꿉니다.',
  carryWreath: '옮길 자리를 누릅니다. 모양도 고칠 수 있습니다.',
};
// 손가락으로 쓰는 기기에서는 키 이름 대신 버튼과 손동작으로 안내한다
const TOUCH_HINTS = {
  walkYard: '땅을 누르거나 끌면 걸어갑니다. 집을 누르면 들어갑니다.',
  walkRoom: '의자를 누르면 앉습니다. 현관 깔개를 누르면 나갑니다.',
  seated: '앉았습니다. 다른 곳을 누르면 일어납니다.',
  select: '가구를 누르고, 옮길 자리를 누릅니다.',
  erase: '치울 가구를 누릅니다. 끌면 이어서 치웁니다.',
  object: '놓을 자리를 누릅니다. 돌리기 버튼으로 돌립니다.',
  top: '탁자나 수납장 위를 누르면 올려놓습니다.',
  wallitem: '벽을 누르면 그 자리에 겁니다.',
  carry: '옮길 자리를 누릅니다.',
  wreath: '벽을 누르면 겁니다. 화환 버튼을 다시 누르면 모양을 바꿉니다.',
  carryWreath: '옮길 자리를 누릅니다. 모양도 고칠 수 있습니다.',
};

export function createInput({ canvas, view, store, history, character, ui, audio, haptics = null, travel, fishing = null, gathering = null, wreathUI = null, hintMemory = null, readOnly = false, farmState = () => null, careState = () => null, isleState = () => null, woodState = () => null }) {
  // look: 화환 도구로 걸 모양(만들기 창에서 고른 것)
  const s = { mode: 'walk', tool: 'select', rot: 0, drag: null, carry: null, pointer: null, press: null, lastPlaced: null, look: null };
  const isWreath = (partId) => !!PARTS[partId]?.wreath;
  // 놓는 명령과 미리 보기에 실을 모양. 화환이 아니면 아무것도 싣지 않는다
  const lookFor = (partId) => (isWreath(partId) ? { look: s.look || DEFAULT_WREATH } : {});
  const keys = new Set();
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const hints = coarse ? TOUCH_HINTS : KEY_HINTS;
  const here = () => character.place; // 지금 있는 곳 ('yard' 또는 'main')
  const objectsHere = () => store.state.spaces[here()].objects;

  // 도구의 종류: 'select', 'erase', 바닥에 놓는 'object', 올려놓는 'top', 벽에 거는 'wallitem'
  const kindOfPart = (partId) => ({ wall: 'wallitem', top: 'top' }[layerOf(partId)] || 'object');
  const toolKind = () => (PARTS[s.tool] ? kindOfPart(s.tool) : s.tool);
  const placing = () => ['object', 'top', 'wallitem'].includes(toolKind());
  // 걷기·드나들기·앉기 안내는 처음 몇 번의 접속에만 보인다(6단계 HUD A, src/hint-memory.js).
  // 낚시·꾸미기·주운 것의 수처럼 그때그때 필요한 안내는 늘 보인다
  const LEARNED = new Set(['walkYard', 'walkRoom', 'seated']);
  // 눌러서 걷기·드나들기·앉기를 한 번 해 보면 이번 접속에서는 그곳의 걷기 안내를 접는다(src/hint-memory.js done)
  const learned = () => { if (!hintMemory) return; hintMemory.done(here() === 'yard' ? 'walkYard' : 'walkRoom'); ui.setHint(hintFor()); };
  function hintFor() {
    if (s.mode === 'walk') {
      const fish = fishing?.hint();
      if (fish != null) return fish;
      const key = character.seated ? 'seated' : here() === 'yard' ? 'walkYard' : 'walkRoom';
      return !hintMemory || !LEARNED.has(key) || hintMemory.shows(key) ? hints[key] : '';
    }
    if (s.carry) return isWreath(s.carry.part) ? hints.carryWreath : hints.carry;
    if (isWreath(s.tool)) return hints.wreath;
    // 주운 것을 골랐으면 가진 수·놓인 수·더 놓을 수 있는 수를 알린다(2026-11-26 사용자 결정 "가진 수 고쳐요")
    const kind = PARTS[s.tool]?.found;
    if (kind && gathering) return foundHint(kind, { ...foundCounts(store.state, gathering.store.state)[kind], count: gathering.store.state.log[kind]?.count || 0 });
    // 만든 것을 골랐으면 만든 수·놓인 수·더 놓을 수 있는 수를 알린다. farmState: 농사 기록을 돌려주는 함수(main.js)
    const made = PARTS[s.tool]?.made || PARTS[s.tool]?.good || PARTS[s.tool]?.care || PARTS[s.tool]?.isle || PARTS[s.tool]?.wood;
    if (made) return madeHint(made, madeCounts(store.state, farmState(), careState(), isleState(), woodState())[made]);
    return hints[toolKind()] || '';
  }
  function syncUI() {
    ui.setMode(s.mode);
    ui.setTool(s.tool);
    ui.setHint(hintFor());
    ui.setCarrying(!!s.carry, !!s.carry && isWreath(s.carry.part), s.carry?.part || null);
    ui.setPlace(here(), store.state);
  }

  function cancel() {
    if (missUntil > performance.now()) { missUntil = 0; s.pointer = null; } // 빨갛게 남겨 둔 자리도 거둔다
    s.drag = null;
    history.end();
    if (s.carry) { s.carry = null; view.setHidden(null); }
    view.clearGhosts();
  }
  function setMode(mode) {
    if (readOnly && mode === 'build') return; // 공유된 집은 걷기와 구경만 가능
    if (mode === s.mode) return;
    cancel();
    fishing?.cancel();
    s.mode = mode;
    view.setGrid(mode === 'build');
    character.stop();
    audio.play('step');
    syncUI();
  }
  function setTool(tool) {
    if (readOnly) return;
    // 화환은 만들기 창에서 모양을 고른 뒤에 그 모양을 들고 건다. 창을 그만두면 아무것도 바뀌지 않는다
    if (isWreath(tool) && wreathUI) {
      cancel();
      syncUI();
      refresh();
      wreathUI.open({
        look: s.look || DEFAULT_WREATH,
        onDone: (look) => { s.look = look; s.tool = tool; if (s.mode !== 'build') setMode('build'); syncUI(); refresh(); },
      });
      return;
    }
    cancel();
    s.tool = tool;
    if (s.mode !== 'build') setMode('build');
    syncUI();
    refresh();
  }

  // ---- 포인터 위치 해석 ----
  function locate(e) {
    const pt = view.groundPoint(e.clientX, e.clientY);
    if (!pt) return null;
    return { pt, u: pt.x, v: pt.z, cx: Math.floor(pt.x), cy: Math.floor(pt.z), clientX: e.clientX, clientY: e.clientY };
  }
  // 차지할 칸들의 가운데가 포인터에 오도록 자리를 잡는다
  function objectOrigin(partId, rot, u, v) {
    const [sw, sh] = PARTS[partId].size;
    const [fw, fh] = rot % 2 === 0 ? [sw, sh] : [sh, sw];
    let x = Math.round(u - fw / 2), y = Math.round(v - fh / 2);
    // 안쪽 칸을 눌렀는데 큰 가구의 끝이 벽 밖으로 나가면 안으로 밀어 넣는다(벽 곁을 눌러도 벽에 붙는다)
    const [w, h] = spaceSize(here(), store.state.house.level);
    if (u >= 0 && v >= 0 && u < w && v < h) { x = Math.max(0, Math.min(w - fw, x)); y = Math.max(0, Math.min(h - fh, y)); }
    return { x, y };
  }
  // 물건이 놓일 자리: 벽에 거는 것은 벽과 벽 칸, 나머지는 칸과 방향. 가리키는 곳이 없으면 null
  function targetFor(partId, rot, at) {
    if (layerOf(partId) === 'wall') return view.wallPoint(at.clientX, at.clientY, PARTS[partId].span);
    // 올려놓을 수 있는 것은 누른 가구의 윗면을 본다. 바닥으로 셈하면 탁자 뒤에 놓인다
    const top = layerOf(partId) === 'top' || PARTS[partId].sits ? view.topPoint(at.clientX, at.clientY) : null;
    return { ...objectOrigin(partId, rot, top ? top.x : at.u, top ? top.z : at.v), rot };
  }
  function objectAt(at) {
    const hit = view.pick(at.clientX, at.clientY);
    if (hit) return hit;
    const key = cellKey(at.cx, at.cy);
    const occ = store.derived.occ[here()];
    const id = occ.top.get(key) || occ.furniture.get(key) || occ.rug.get(key);
    return id ? { type: 'object', id } : null;
  }

  // ---- 미리보기 ----
  function refresh() {
    const at = s.pointer;
    if (s.mode === 'build' && s.carry && !at) {
      // 손가락을 뗀 동안에도 들고 있는 가구가 보이도록 원래 자리에 그린다
      const obj = objectsHere()[s.carry.id];
      if (obj) view.showGhosts([{ type: 'object', part: obj.part, x: obj.x, y: obj.y, wall: obj.wall, i: obj.i, rot: s.carry.rot, look: obj.look, tone: 'select' }]);
      return;
    }
    if (s.mode !== 'build' || !at) { view.clearGhosts(); return; }
    const kind = toolKind();
    const ghosts = [];
    if (s.carry) {
      const t = targetFor(s.carry.part, s.carry.rot, at);
      if (t) ghosts.push({ type: 'object', part: s.carry.part, ...t, look: objectsHere()[s.carry.id]?.look, valid: store.can({ type: 'moveObject', space: here(), id: s.carry.id, ...t }).ok });
    } else if (placing()) {
      const t = targetFor(s.tool, s.rot, at);
      // 주운 것은 가진 만큼만 놓을 수 있다(history.check). 모자라면 빨갛게 보인다
      if (t) {
        const cmd = { type: 'placeObject', space: here(), id: '-', part: s.tool, ...t, ...lookFor(s.tool) };
        ghosts.push({ type: 'object', part: s.tool, ...t, ...lookFor(s.tool), valid: store.can(cmd).ok && history.check([cmd]).ok });
      }
    } else if (kind === 'erase' || kind === 'select') {
      const ref = objectAt(at);
      if (ref) ghosts.push({ type: 'highlight', ref, tone: kind });
    }
    view.showGhosts(ghosts);
  }

  // 놓지 못한 자리는 손가락을 떼어도 잠깐 빨갛게 남긴다. 어느 칸이 걸렸는지 보인다
  let missUntil = 0, missTimer = 0;
  function fail(result) {
    ui.toast(result.reason, 'error');
    audio.play('error');
    if (s.mode === 'build') { missUntil = performance.now() + 900; view.nope(); haptics?.pulse([10, 50, 10], { ticks: 2 }); } // 미리보기가 고개를 젓듯 흔들린다
  }

  // ---- 포인터 ----
  // 가구는 누를 때가 아니라 뗄 때 놓는다. 손가락으로 누른 채 자리를 고를 수 있다.
  const NO_WALL = { ok: false, reason: '보이는 벽을 눌러 주세요' };
  function placeCarry(at) {
    const t = targetFor(s.carry.part, s.carry.rot, at);
    if (!t) { fail(NO_WALL); return; }
    const id = s.carry.id;
    const obj = objectsHere()[id];
    const same = obj && Object.keys(t).every((k) => obj[k] === t[k]); // 제자리에 내려놓으면 기록하지 않는다
    const r = same ? { ok: true } : history.run([{ type: 'moveObject', space: here(), id, ...t }]);
    if (!r.ok) { fail(r); return; }
    s.carry = null;
    s.lastPlaced = id;
    view.setHidden(null);
    view.pop({ id });
    syncUI();
  }
  function placeTool(at) {
    const t = targetFor(s.tool, s.rot, at);
    if (!t) { fail(NO_WALL); return; }
    const id = store.nextId();
    const r = history.run([{ type: 'placeObject', space: here(), id, part: s.tool, ...t, by: store.playerId, ...lookFor(s.tool) }]);
    if (r.ok) s.lastPlaced = id; else fail(r);
  }
  const eraseAt = (at) => { const ref = objectAt(at); if (ref) history.run([{ type: 'removeObject', space: here(), id: ref.id }]); };

  // 걷는 중에 의자를 눌렀으면 가서 앉는다. 앉아 있던 자리를 다시 누르면 일어난다. 의자가 아니면 false
  function trySit(hit, at) {
    const seatAt = (id) => { const obj = objectsHere()[id]; return obj && PARTS[obj.part].seat ? obj : null; };
    // 가구를 바로 눌렀거나, 의자가 놓인 칸의 바닥을 눌렀을 때
    const obj = seatAt(hit?.ref?.id) || seatAt(store.derived.occ[here()].furniture.get(cellKey(at.cx, at.cy)));
    if (!obj) return false;
    const near = hit?.ref?.id === obj.id ? hit.point : at.pt;
    let index = 0, bestDist = Infinity;
    seatSpots(obj).forEach((spot, i) => {
      const d = Math.hypot(spot.x - near.x, spot.z - near.z);
      if (d < bestDist) { bestDist = d; index = i; }
    });
    const now = character.seated;
    if (now && now.id === obj.id && now.index === index) character.stop();
    else if (!character.sit(obj.id, index)) { ui.toast('의자 옆에 설 자리가 없습니다'); audio.play('error'); }
    return true;
  }

  // 두 손가락: 벌리고 오므려 확대와 축소. 그동안 하던 동작은 그만둔다.
  const touches = new Map();
  let pinch = null;
  let locked = false; // 두 손가락 동작이 끝나고 남은 손가락은 아무 일도 하지 않는다
  const pinchDistance = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  // 낚시 중의 손가락 누름은 아주 잠깐(0.07초) 두 번째 손가락이 오는지 본 뒤에 줄을 당긴다. 두 손가락 확대를 시작하는
  // 첫 손가락이 줄을 당기지 않게 하려는 것이다. 판정은 처음 닿은 때로 하므로 기다린 만큼 불리하지 않다
  // 누른 채 끌면 손가락을 따라 걷는다(src/lead.js). 갈 곳은 화면마다 update 가 정한다
  const lead = createLead();
  const LEAD_FAR = 9; // 한 번에 정하는 가장 먼 곳(칸)
  // held: 끄는 사이 숲길을 드나들어 카메라가 바뀌었다. 손가락을 다시 움직이거나 가던 곳에 닿을 때까지 가던 길을 간다
  let held = null, chase = false, aim = null;
  function endLead() { held = null; if (lead.cancel()) character.stop(); }
  const PINCH_WAIT = 70;
  let pendingPull = 0;

  watchTaps();
  function onDown(e) {
    audio.unlock();
    if (e.button === 2) { cancel(); syncUI(); return; }
    if (e.button !== 0) return;
    if (s.mode === 'walk' && !touches.size && !fishing?.holding && echoTap(e)) return; // 「닫기」를 두 번 누른 손가락에 걷지 않는다
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2) {
      if (pendingPull) { clearTimeout(pendingPull); pendingPull = 0; fishing?.cancelPress(); } // 확대이면 줄을 당기지 않는다
      if (s.drag?.type === 'pick') { s.carry = null; view.setHidden(null); syncUI(); }
      s.drag = null; s.press = null; history.end(); endLead();
      pinch = { dist: pinchDistance() };
      locked = true;
      refresh();
      return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    // 낚시 중에는 누르는 순간을 판정에 쓴다. 뗄 때까지 기다리면 그만큼 늦어진다. 이 누름으로는 걷지 않는다.
    // 손가락이면 두 번째 손가락이 오는지 잠깐 보고, 마우스는 바로 당긴다
    if (s.mode === 'walk' && fishing?.holding) {
      fishing.setHolding(true); // 끌어올리는 동안은 누르고 있는 것을 쓴다
      fishing.press();
      if (e.pointerType === 'touch') {
        clearTimeout(pendingPull);
        pendingPull = setTimeout(() => { pendingPull = 0; fishing.commitPress(); }, PINCH_WAIT);
      } else fishing.commitPress();
      s.press = null; s.pointer = null;
      return;
    }
    const at = locate(e);
    missUntil = 0;
    s.pointer = at;
    s.press = { x: e.clientX, y: e.clientY, dark: canvas.classList.contains('fading'), at };
    if (s.mode === 'walk') {
      const hit = view.pickFront(e.clientX, e.clientY);
      held = aim = null; chase = view.chasing;
      lead.down(e.pointerId, e.clientX, e.clientY, { ms: e.timeStamp, solid: !!(hit?.special || hit?.ref || (at && fishing?.isWater(at.pt))) });
    }
    if (!at || s.mode !== 'build') return;
    const kind = toolKind();
    if (s.carry) {
      s.drag = { type: 'aim' };
    } else if (kind === 'select') {
      const ref = objectAt(at);
      if (ref) {
        const obj = objectsHere()[ref.id];
        s.carry = { id: obj.id, part: obj.part, rot: obj.rot };
        s.drag = { type: 'pick' };
        view.setHidden(obj.id);
        syncUI();
      }
    } else if (placing()) {
      s.drag = { type: 'aim' };
    } else if (kind === 'erase') {
      s.drag = { type: 'erase' };
      history.begin(); // 끌며 치운 것은 한 번에 되돌린다
      eraseAt(at);
    }
    refresh();
  }

  function onMove(e) {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size >= 2) {
      const dist = pinchDistance();
      if (dist > 10 && pinch.dist > 10) view.zoomBy(pinch.dist / dist);
      pinch.dist = dist;
      return;
    }
    clearTimeout(missTimer); // 놓지 못한 뒤 나갔던 마우스가 돌아왔다
    if (locked) return;
    lead.move(e.pointerId, e.clientX, e.clientY);
    const at = locate(e);
    s.pointer = at;
    // 집은 채로 끌면 그대로 옮기는 동작이 된다
    if (s.drag?.type === 'pick' && s.press && Math.hypot(e.clientX - s.press.x, e.clientY - s.press.y) > 10) s.drag = { type: 'aim' };
    if (s.mode === 'build' && at && s.drag?.type === 'erase') eraseAt(at);
    refresh();
  }

  function onUp(e) {
    touches.delete(e.pointerId);
    if (touches.size === 0) fishing?.setHolding(false);
    if (locked) {
      if (touches.size < 2) pinch = null;
      if (touches.size === 0) locked = false;
      return;
    }
    const ended = lead.up(e.pointerId, e.clientX, e.clientY, e.timeStamp);
    let at = locate(e) || s.pointer;
    const press = s.press;
    s.press = null;
    if (s.mode === 'walk') {
      if (ended?.kind === 'stop') { character.stop(); return; } // 끌어서 따라 걷던 손을 뗐다
      if (!press || !ended) return;
      // 화면이 잠깐 어두워지며 카메라가 바뀌는 동안(숲길 드나들기, 집 드나들기) 누르기 시작했거나 뗀 것은 누른 것으로 치지 않는다.
      // 바뀌기 전 카메라로 계산한 엉뚱한 곳으로 걸어가지 않게 한다(GPT 검토 PR #58)
      if (press.dark || canvas.classList.contains('fading')) return;
      // 집이나 현관 깔개를 누르면 그리로 걸어가 드나든다. 숲길 끝의 쉼터 집을 누르면 문 앞으로 걸어가 쉼터로 간다.
      // 땅 자리(at)보다 먼저 본다: 숲길의 원근 카메라에서는 지붕 윗부분처럼 땅과 만나지 않는 곳도 누를 수 있다(GPT 검토 PR #58)
      // 손가락이 조금 밀렸으면 처음 누른 곳으로 본다. 빠르게 스친 것은 뗀 곳으로 걷기만 한다(집이나 의자에 닿아도 드나들거나 앉지 않는다)
      // 천천히 눌러 걷기 시작했으면 그동안 화면이 따라 움직였으므로 처음 누른 땅으로 간다
      const only = ended.kind === 'walk' || ended.led, hit = only ? null : view.pickFront(ended.x, ended.y);
      if (ended.led) at = press.at; else if (!only) at = locate({ clientX: ended.x, clientY: ended.y });
      if (hit?.special?.startsWith('life:')) {
        fishing?.cancel();travel.cancel();learned();travel.lifeAction?.(hit.special);return;
      }
      if (hit?.special) {
        fishing?.cancel();
        learned();
        if (hit.special === 'shelter') travel.walkToShelter(); else travel.walkToDoor();
        return;
      }
      if (!at) return;
      // 연못의 물을 누르면 물가로 가서 찌를 던진다. 다른 곳을 누르면 물가로 가던 것을 그만둔다
      const water = !only && fishing?.isWater(at.pt);
      if (!water) fishing?.cancel();
      travel.cancel(); // 드나들려고 걷던 중이었으면 그만둔다
      if (!only && trySit(hit, at)) { learned(); return; }
      if (water) { fishing.start(at.pt); return; }
      // 숲의 주울 거리를 누르면 그 위에 서지 않고 카메라 반대쪽 곁으로 걸어간다(가까이 가면 줍는다, gathering-play.js).
      // 일반 바닥을 누르는 이동 방식은 그대로 유지한다.
      let target = at.pt;
      if (here() === 'yard' && !only) target = gathering?.walkTarget(at.pt, view.basis().forward) || at.pt;
      const walking = character.goTo(target.x, target.z);
      if (character.routeBlocked) {
        // 구경하는 사람은 꾸미기를 쓸 수 없으므로 고치는 방법은 집주인에게만 알린다
        ui.toast(readOnly ? '가구 때문에 그곳으로 갈 수 없습니다' : '가구에 막혔습니다. 꾸미기에서 옮겨 주세요', 'error');
        audio.play('error');
      } else if (walking) { view.showMarker(target.x, target.z); learned(); }
      return;
    }
    const drag = s.drag;
    s.drag = null;
    history.end();
    if (drag?.type === 'aim' && at) { if (s.carry) placeCarry(at); else placeTool(at); }
    refresh();
  }

  function onCancel(e) {
    touches.delete(e.pointerId);
    if (touches.size === 0) fishing?.setHolding(false);
    if (touches.size < 2) pinch = null;
    if (touches.size === 0) locked = false;
    if (lead.id === e.pointerId) endLead();
    s.drag = null; s.press = null; history.end();
    refresh();
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('gesturestart', (e) => e.preventDefault()); // iOS 에서 화면 전체가 확대되지 않게
  canvas.addEventListener('pointerleave', () => {
    if (s.drag) return;
    const left = missUntil - performance.now(); clearTimeout(missTimer);
    if (left > 0) missTimer = setTimeout(() => { if (!s.drag && !touches.size) { s.pointer = null; refresh(); } }, left); else { s.pointer = null; refresh(); }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomBy(e.deltaY > 0 ? 1.1 : 1 / 1.1); }, { passive: false });

  // ---- 키 ----
  const MOVE_KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function rotate() {
    const last = objectsHere()[s.lastPlaced];
    if ((s.carry && layerOf(s.carry.part) === 'wall') || (!s.carry && toolKind() === 'wallitem')) { ui.toast('벽에 거는 것은 돌리지 않습니다'); return; }
    if (s.carry) s.carry.rot = (s.carry.rot + 1) & 3;
    else if (!s.pointer && last && placing() && layerOf(last.part) !== 'wall') {
      // 미리보기가 없는 터치에서는 방금 놓은 가구를 제자리에서 돌린다
      const rot = (last.rot + 1) & 3;
      const r = history.run([{ type: 'moveObject', space: here(), id: last.id, x: last.x, y: last.y, rot }]);
      if (r.ok) { s.rot = rot; view.pop({ id: last.id }, { kind: 'rotate' }); } else fail(r);
    } else s.rot = (s.rot + 1) & 3;
    refresh();
  }
  function undo() {
    cancel(); // 들고 있던 가구는 내려놓는다
    const r = history.undo();
    if (!r.ok) ui.toast(r.reason, r.reason === '되돌릴 것이 없습니다' ? 'info' : 'error');
    else if (r.note || elsewhere(r)) ui.toast(r.note || `${elsewhere(r)}에서 한 것을 되돌렸습니다`);
    syncUI();
    refresh();
  }
  // 지금 보이지 않는 곳의 것만 바뀌었으면 그곳의 이름
  const elsewhere = (r) => (r.spaces?.length && !r.spaces.includes(here()) ? (r.spaces[0] === 'yard' ? '마당' : '방') : '');
  function redo() {
    cancel();
    const r = history.redo();
    if (!r.ok) ui.toast(r.reason, r.reason === '다시 할 것이 없습니다' ? 'info' : 'error');
    else if (r.note || elsewhere(r)) ui.toast(r.note || `${elsewhere(r)}에서 한 것을 다시 했습니다`);
    syncUI();
    refresh();
  }
  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || !document.getElementById('share-layer').hidden ||
        !document.getElementById('online-layer').hidden ||
        !document.getElementById('account-home-layer').hidden ||
        document.getElementById('keep-layer')?.hidden === false || !document.getElementById('fish-layer').hidden) return; // 대화창 뒤에서는 게임 키 조작을 막는다
    // Ctrl+Z 되돌리기, Ctrl+Shift+Z 또는 Ctrl+Y 다시 하기 (맥은 Cmd)
    if (!readOnly && (e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) {
      e.preventDefault();
      if (e.code === 'KeyY' || e.shiftKey) redo(); else undo();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (MOVE_KEYS[e.code]) { keys.add(MOVE_KEYS[e.code]); e.preventDefault(); return; }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyB': case 'Tab': if (s.mode === 'build') setMode('walk'); else travel.build(); e.preventDefault(); break;
      case 'KeyR': if (!readOnly) rotate(); break;
      case 'KeyQ': travel.camera(-1); break; // 화면의 카메라 돌리기 버튼과 같다(숲길에서는 앞뒤 바꾸기)
      case 'KeyE': travel.camera(1); break;
      case 'Escape': if (s.carry || s.drag) { cancel(); syncUI(); } else if (s.mode === 'build') setTool('select'); break;
      default: return;
    }
  });
  window.addEventListener('keyup', (e) => { if (MOVE_KEYS[e.code]) keys.delete(MOVE_KEYS[e.code]); });
  window.addEventListener('blur', () => keys.clear());

  // 가구의 크기(칸 수). 큰 가구일수록 놓고 치우는 소리를 낮게 낸다 (연출의 크기는 무게에 맞춘다)
  const areaOf = (part) => { const p = PARTS[part]; return p?.size ? p.size[0] * p.size[1] : p?.span || 1; };
  const pitchFor = (area) => Math.min(1.2, Math.max(0.78, 1.24 - 0.075 * area));
  // 주운 것을 고른 채 놓거나 치우거나 되돌리면, 또는 다른 탭에서 더 주우면 안내 줄의 수를 고친다
  const refreshFoundHint = () => { if (s.mode === 'build' && !s.carry && (PARTS[s.tool]?.found || PARTS[s.tool]?.made || PARTS[s.tool]?.good || PARTS[s.tool]?.care || PARTS[s.tool]?.isle || PARTS[s.tool]?.wood)) ui.setHint(hintFor()); };
  gathering?.subscribe?.(refreshFoundHint);
  store.subscribe((cmd, meta) => {
    if (cmd.type === 'replace') { syncUI(); return; }
    refreshFoundHint();
    // 치운 가구는 지워지기 전 모습으로 오므라들며 사라진다 (다시 그리기는 다음 화면에서 한다)
    const area = cmd.type === 'removeObject' ? view.vanish(cmd.id)
      : cmd.type === 'placeObject' ? areaOf(cmd.part)
        : cmd.type === 'moveObject' ? areaOf(objectsHere()[cmd.id]?.part) : 2;
    if (!meta.batch || meta.last) {
      if (cmd.type === 'setLevel') audio.play('upgrade');
      else audio.play(cmd.type === 'removeObject' ? 'remove' : 'place', { pitch: pitchFor(area) });
      // 진동: 큰 가구일수록 조금 길게, 집 키우기는 드문 큰일이라 여러 번. 걷기처럼 잦은 일에는 넣지 않는다
      if (cmd.type === 'setLevel') haptics?.pulse([30, 50, 30, 50, 70], { ticks: 3 });
      else if (cmd.type === 'removeObject') haptics?.pulse(8);
      else haptics?.pulse(Math.min(20, Math.max(8, 6 + 2 * area)));
    }
    if (cmd.type === 'placeObject') view.pop({ id: cmd.id });
    if (cmd.type === 'setLevel' || cmd.type === 'setFinish' || cmd.type === 'setExterior') {
      ui.setPlace(here(), store.state);
      view.celebrate(cmd.type === 'setLevel' ? 'level' : 'look');
    }
  });

  syncUI();

  return {
    state: s, setMode, setTool, rotate, refresh, undo, redo, syncUI,
    cancelCarry() { cancel(); syncUI(); refresh(); },
    // 만든 수가 바뀌면(작업대에서 만듦) 안내 줄의 수를 고친다
    refreshCounts: refreshFoundHint,
    // 들고 있는 화환의 모양을 고친다. 화환은 제자리에 두고 만들기 창을 연다. "다 됐어요"일 때만 setLook 하나로 남긴다(되돌리기 가능)
    editWreath() {
      if (!s.carry || !isWreath(s.carry.part) || !wreathUI) return;
      const id = s.carry.id;
      const space = here();
      const obj = objectsHere()[id];
      cancel();
      syncUI();
      refresh();
      if (!obj) return;
      wreathUI.open({
        look: obj.look || DEFAULT_WREATH,
        title: '화환 고치기',
        onDone: (look) => {
          const r = history.run([{ type: 'setLook', space, id, look }]);
          if (r.ok) { s.look = look; view.pop({ id }); } else if (!r.reason?.startsWith('이미 그')) fail(r);
          syncUI();
          refresh();
        },
      });
    },
    // 곳이 바뀔 때 하던 동작을 정리한다
    leavePlace() { wreathUI?.cancel(); cancel(); fishing?.cancel(); s.pointer = null; s.lastPlaced = null; if (toolKind() === 'wallitem') s.tool = 'select'; },
    // 보기에서 고르는 것들: 바닥재, 벽지, 겉모습
    choose(cmd) {
      const r = history.run([cmd]);
      if (!r.ok && !r.reason?.startsWith('이미 그')) fail(r);
      syncUI();
    },
    upgrade() {
      const level = store.state.house.level;
      if (level >= MAX_LEVEL) { ui.toast('더 키울 수 없습니다'); return; }
      const r = history.run([{ type: 'setLevel', level: level + 1 }]);
      if (r.ok) ui.toast(`${LEVELS[level + 1].label}으로 키웠습니다. 방이 넓어졌습니다`);
      else fail(r);
      syncUI();
    },
    clearAll() {
      cancel();
      const cmds = clearCommands(store.state, here());
      if (!cmds.length) { ui.toast('치울 가구가 없습니다'); return; }
      history.run(cmds);
      ui.toast(`${here() === 'yard' ? '마당' : '방'}의 가구를 모두 치웠습니다. 되돌릴 수 있습니다`);
      syncUI();
      refresh();
    },
    // 가구를 모두 치우고 처음 배치를 다시 놓는다. 집의 단계와 고른 색은 그대로 둔다
    resetToSample() {
      cancel();
      history.begin();
      history.run([...clearCommands(store.state, 'main'), ...clearCommands(store.state, 'yard')]);
      history.run(sampleCommands(store));
      history.end();
      ui.toast('처음 배치로 바꿨습니다. 되돌릴 수 있습니다');
      syncUI();
      refresh();
    },
    // 화면마다 부른다. 누른 채 끌고 있으면 손가락이 가리키는 땅으로 간다. 창이 열리거나 화면이 바뀌면 그만둔다
    update(dt) {
      if (lead.id === null) return;
      if (s.mode !== 'walk' || keys.size || fishing?.holding || (held && held.place !== character.place)) { endLead(); return; }
      const dark = canvas.classList.contains('fading');
      if (dark && !lead.on) return; // 어두운 동안 대기 시작한 손가락은 밝아진 뒤부터 따라간다
      if (!held && lead.on && (dark || view.chasing !== chase)) held = { ...lead.at, place: character.place };
      if (dark) return;
      chase = view.chasing;
      if (held) { if (character.walking && Math.hypot(lead.at.x - held.x, lead.at.y - held.y) < SLIP) return; held = null; }
      const to = lead.step(dt); if (!to) return;
      if (document.querySelector('dialog[open]')) { endLead(); return; }
      if (to.first) { fishing?.cancel(); travel.cancel(); learned(); }
      const pt = view.groundPoint(to.x, to.y); if (!pt) return; // 하늘을 가리키면 가던 대로 간다
      // 숲길은 카메라가 낮아 발밑을 가리키면 땅에서는 한 걸음도 안 된다. 가리킨 쪽으로 더 멀리 간다
      const dx = pt.x - character.pos.x, dz = pt.z - character.pos.z, d = Math.hypot(dx, dz), k = Math.min(view.chasing ? 4 : 1, LEAD_FAR / d);
      const goal = { x: character.pos.x + dx * k, z: character.pos.z + dz * k }, act = leadStep(character.pos, goal, { walking: character.walking, dest: aim });
      if (act === 'stop') character.stop();
      if (act !== 'go') return;
      aim = goal; character.goTo(goal.x, goal.z);
      if (character.routeBlocked) lead.blocked();
    },
    get leading() { return lead.on; },
    // 눌린 이동 키를 카메라 기준의 세계 방향으로 바꾼다
    moveDirection() {
      const up = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0);
      const right = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
      if (!up && !right) return null;
      const { forward, right: r } = view.basis();
      const x = forward.x * up + r.x * right, z = forward.z * up + r.z * right;
      const len = Math.hypot(x, z);
      return { x: x / len, z: z / len };
    },
  };
}
