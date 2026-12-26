// 화면 틀: 모드 전환, 가구 목록, 고르는 보기(바닥재, 벽지, 겉모습), 안내 문구. 규칙과 3D 는 다루지 않는다.
import { PARTS, FLOORS, WALLPAPERS, ROOFS, SIDINGS, DOORS, LEVELS, MAX_LEVEL } from './parts.js';
import { foundShort } from './gathering.js';
import { madeShort } from './farm-goods.js';
import { toastMs } from './toast-time.js';
import { ask } from './ask.js';
import { FRESH } from './windows.js';

const ICONS = {
  select: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 9l19 13-9 2 6 11-5 3-6-11-6 7z" fill="currentColor"/></svg>',
  erase: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M28 8l12 12-18 18H12l-6-6z" fill="currentColor"/><path d="M12 38h28" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>',
  upgrade: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 25L24 9l19 16-4 4-15-12L9 29z" fill="currentColor"/><path d="M13 28v12h22V28" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M24 38V29m-4 4l4-4 4 4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// 보기의 색 조각을 CSS 로 그린다
function floorChip(def) {
  const c = def.colors;
  if (def.pattern === 'checker') return `conic-gradient(${c[1]} 25%, ${c[0]} 0 50%, ${c[1]} 0 75%, ${c[0]} 0) 0 0 / 50% 50%`;
  if (def.pattern === 'planks') return `repeating-linear-gradient(0deg, ${c[0]} 0 24%, ${c[3]} 24% 26%, ${c[1]} 26% 49%, ${c[3]} 49% 51%)`;
  return c[0];
}
function wallChip(def) {
  const top = def.stripe ? `repeating-linear-gradient(90deg, ${def.stripe} 0 14%, ${def.top} 14% 33%)` : def.top;
  return `linear-gradient(${def.bottom}, ${def.bottom}) bottom / 100% 34% no-repeat, ${top}`;
}

// 같은 색 조각을 캔버스에 그린다(canvas-ui.js 가 부른다)
function paintChip(ctx, { left: x, top: y, width: w, height: h }, def) {
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.clip();
  const c = def.colors, fill = (color, a, b, cw, ch) => { ctx.fillStyle = color; ctx.fillRect(x + a * w, y + b * h, cw * w + 0.5, ch * h + 0.5); };
  if (c) {
    fill(c[0], 0, 0, 1, 1);
    if (def.pattern === 'checker') for (let i = 0; i < 16; i++) { if ((i + (i >> 2)) % 2) fill(c[1], (i % 4) / 4, (i >> 2) / 4, 0.25, 0.25); }
    if (def.pattern === 'planks') { fill(c[1], 0, 0.26, 1, 0.24); fill(c[1], 0, 0.76, 1, 0.24); for (const b of [0.24, 0.49, 0.74]) fill(c[3], 0, b, 1, 0.03); }
  } else if (def.top) {
    fill(def.top, 0, 0, 1, 1); if (def.stripe) for (const a of [0, 0.33, 0.66]) fill(def.stripe, a, 0, 0.14, 1);
    fill(def.bottom, 0, 0.66, 1, 0.34);
  } else fill(def.color, 0, 0, 1, 1);
  ctx.restore(); ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#6b4423'; ctx.stroke();
}

export function createUI({ thumbs, on, guest = false, canImport = false }) {
  const $ = (id) => document.getElementById(id);
  const tools = $('tools');
  const toolButtons = new Map();
  const choiceButtons = []; // { button, read(state) → 지금 고른 값, value }
  let upgradeButton = null;

  let tab = 'furniture'; // 'furniture'(가구) 또는 'style'(방 꾸밈, 집 겉모습)
  let lastPlace = 'yard';
  let areaName = null; // 마당 밖의 공용 땅에 있을 때 그 이름(광장, 초원). main.js 가 알려 준다
  // 아래 막대가 보일 버튼을 정하는 상태 (6단계 HUD B)
  let mode = 'walk', tool = 'select', carrying = false, carryWreath = false, carryPart = null, hintText = '', sheetOpen = false;
  // 걷기 [꾸미기][안내][수첩], 꾸미기 [고른 것▴][돌리기][되돌리기][수첩][완료], 옮기는 중 [그만두기][돌리기][모양 고치기][되돌리기].
  // 돌리기는 바닥·올려놓는 것을 고르거나 들고 있을 때만 보인다(벽에 거는 것은 돌리지 않는다). 방문자는 [수첩][내 집으로].
  // 옮기는 중에는 완료를 감춘다. 들고 있을 때의 완료가 옮기기를 마치는 것인지 꾸미기를 끝내는 것인지 헷갈리기 때문이다
  // (GPT 글 7211434874). 옮길 자리를 누르거나 그만두기(제자리로)를 누른 뒤에 완료가 돌아온다
  function renderBar() {
    const build = mode === 'build';
    const held = PARTS[carrying ? carryPart : tool];
    $('mode-build').hidden = guest || build;
    $('mode-walk').hidden = !build || carrying;
    $('open-catalog').hidden = !build || carrying;
    $('cancel-carry').hidden = !build || !carrying;
    $('wreath-edit').hidden = !build || !carryWreath;
    $('rotate-part').hidden = !build || !held || held.layer === 'wall';
    $('undo').hidden = !build;
    $('fish-log').hidden = build && carrying;
    if ($('open-guide')) $('open-guide').hidden = guest || build; // 옛 쪽(page.html)에는 없다
    $('menu-build').hidden = !build;
  }
  function renderHint() {
    const el = $('hint');
    const show = !!hintText && !sheetOpen;
    el.textContent = show ? hintText : '';
    el.hidden = !show;
  }
  function addGroup(title, where, groupTab = 'furniture') {
    const group = document.createElement('div');
    group.className = 'tool-group';
    group.dataset.where = where; // 'both', 'main'(방), 'yard'(마당)
    group.dataset.tab = groupTab;
    const name = document.createElement('span');
    name.className = 'tool-group-name';
    name.textContent = title;
    const row = document.createElement('div');
    row.className = 'tool-row';
    group.append(name, row);
    tools.appendChild(group);
    return row;
  }
  function tile(id, label, art) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool';
    b.id = id;
    b.setAttribute('aria-pressed', 'false');
    const box = document.createElement('span');
    box.className = 'tool-art';
    art(box);
    const text = document.createElement('span');
    text.className = 'tool-label';
    text.textContent = label;
    b.append(box, text);
    return b;
  }
  const chip = (background, def) => (box) => { const c = document.createElement('span'); c.className = 'chip'; c.style.background = background; c.paint = (ctx, r) => paintChip(ctx, r, def); box.appendChild(c); };

  // 도구와 가구 (어디서나)
  const toolRow = addGroup('도구', 'both', 'common'); // 꾸밈 탭을 뺀 모든 탭에 보인다
  for (const [id, label] of [['select', '옮기기'], ['erase', '치우기']]) {
    const b = tile(`tool-${id}`, label, (box) => { box.innerHTML = ICONS[id]; });
    b.addEventListener('click', () => { on.tool(id); setSheet(false); });
    toolRow.appendChild(b);
    toolButtons.set(id, b);
  }
  // 물건은 놓이는 자리에 따라 세 탭으로 나눈다
  const rows = {
    furniture: addGroup('가구', 'both', 'furniture'),
    // 소품 탭은 줍거나 만들거나 얻은 것이 앞이다. 막 만든 것이 목록의 끝에 있어 찾지 못했다(2026-12-27)
    // 숲에서 주운 것 (4단계, 2026-11-25 사용자 결정). 가진 만큼만 놓는다. 이름 옆에 더 놓을 수 있는 수를 적는다(setFound)
    found: addGroup('숲에서 주운 것', 'both', 'props'),
    // 밭에서 거둔 것과 낚은 물고기로 만든 것 (11단계, 2026-12-16 사용자 결정. 12-22 부터 물고기만으로 만드는 것도 있어 칸 이름을 바꿨다). 만든 만큼만 놓는다(setMade)
    made: addGroup('작업대에서 만든 것', 'both', 'props'),
    // 장터에서 산 것과 주민이 준 것(2026-12-24). 가졌거나 놓여 있는 것만 보인다: 무엇을 받게 되는지 미리 알리지 않는다
    good: addGroup('장터와 이웃에게서', 'both', 'props'),
    top: addGroup('올려놓는 소품', 'both', 'props'),
    wall: addGroup('벽에 거는 것', 'main', 'wall'),
  };
  for (const [id, part] of Object.entries(PARTS)) {
    const b = tile(`tool-${id}`, part.label, (box) => { const img = thumbs.picture(id); if (img) box.appendChild(img); });
    // 고르면 목록을 접고 놓을 차례가 된다(이어서 여러 개 놓을 수 있다). 화환은 만들기 창이 먼저 뜬다
    b.addEventListener('click', () => { on.tool(id); setSheet(false); });
    // 주운 것은 이름 아래에 남은 수를 한 줄 더 적는다(setFound)
    if (part.found || part.made || part.good || part.care || part.isle || part.wood) { const count = document.createElement('span'); count.className = 'tool-count'; b.appendChild(count); }
    (part.found ? rows.found : part.made || part.care || part.isle || part.wood ? rows.made : part.good ? rows.good : rows[part.layer] || rows.furniture).appendChild(b);
    toolButtons.set(id, b);
  }

  // 고르는 보기
  function addChoices(title, where, prefix, defs, chipOf, read, command) {
    const row = addGroup(title, where, 'style');
    for (const [value, def] of Object.entries(defs)) {
      const b = tile(`${prefix}-${value}`, def.label, chip(chipOf(def), def));
      b.addEventListener('click', () => on.choose(command(value)));
      row.appendChild(b);
      choiceButtons.push({ button: b, read, value });
    }
  }
  addChoices('바닥재', 'main', 'floor', FLOORS, floorChip, (st) => st.spaces.main.floor, (value) => ({ type: 'setFinish', space: 'main', slot: 'floor', value }));
  addChoices('벽지', 'main', 'wall', WALLPAPERS, wallChip, (st) => st.spaces.main.wall, (value) => ({ type: 'setFinish', space: 'main', slot: 'wall', value }));
  const houseRow = addGroup('집', 'yard', 'style');
  upgradeButton = tile('upgrade', '집 키우기', (box) => { box.innerHTML = ICONS.upgrade; });
  upgradeButton.addEventListener('click', () => on.upgrade());
  houseRow.appendChild(upgradeButton);
  addChoices('지붕', 'yard', 'roof', ROOFS, (d) => d.color, (st) => st.house.roof, (value) => ({ type: 'setExterior', slot: 'roof', value }));
  addChoices('외벽', 'yard', 'siding', SIDINGS, (d) => d.color, (st) => st.house.siding, (value) => ({ type: 'setExterior', slot: 'siding', value }));
  addChoices('문', 'yard', 'door', DOORS, (d) => d.color, (st) => st.house.door, (value) => ({ type: 'setExterior', slot: 'door', value }));

  const TABS = ['furniture', 'props', 'wall', 'style'];
  // 줍거나 만들거나 얻은 것은 가졌거나 놓여 있는 것만 보이고, 하나도 없는 칸은 통째로 감춘다(setMade, setFound). 전에는 "아직 없음"이 서른 개 넘게 이어졌다(2026-12-25)
  const HELD = [rows.found, rows.made, rows.good], bare = (group) => HELD.some((row) => row.parentElement === group && [...row.children].every((b) => b.hidden));
  function showGroups() {
    if (tab === 'wall' && lastPlace === 'yard') tab = 'furniture'; // 마당에는 벽이 없다
    for (const group of tools.children) {
      const inTab = group.dataset.tab === tab || (group.dataset.tab === 'common' && tab !== 'style');
      group.hidden = !inTab || (group.dataset.where !== 'both' && group.dataset.where !== lastPlace) || bare(group);
    }
    for (const name of TABS) $(`tab-${name}`).setAttribute('aria-pressed', String(tab === name));
    $('tab-wall').hidden = lastPlace === 'yard';
    $('tab-style').textContent = lastPlace === 'yard' ? '집 겉모습' : '바닥과 벽지';
  }
  for (const name of TABS) $(`tab-${name}`).addEventListener('click', () => { tab = name; showGroups(); tools.scrollLeft = 0; });

  // 완료(#mode-walk)는 꾸미기를 끝내고 걷기로 돌아간다. 꾸미기(#mode-build)는 꾸미기로 들어가며 목록을 연다
  $('mode-walk').addEventListener('click', () => on.mode('walk'));
  $('mode-build').addEventListener('click', () => { on.mode('build'); if (mode === 'build') setSheet(true); });
  $('open-catalog').addEventListener('click', () => setSheet(!sheetOpen));
  $('cam-left').addEventListener('click', () => on.camera(-1));
  $('cam-right').addEventListener('click', () => on.camera(1));
  $('zoom-in').addEventListener('click', () => on.zoom(1 / 1.2));
  $('zoom-out').addEventListener('click', () => on.zoom(1.2));
  $('rotate-part').addEventListener('click', () => on.rotate());
  // 가구 치우기·처음 배치로는 누르는 즉시 저장되고, 되돌리기 기록은 이번 접속에만 있어 새로 고친 뒤에는 되살릴 수 없다.
  // 그래서 한 번 묻는다. 취소하면 아무것도 바꾸지 않는다(GPT 글 7211523731, 6단계 HUD B)
  $('clear-all').addEventListener('click', async () => {
    const where = lastPlace === 'yard' ? '마당' : '방';
    if (await ask(`${where}의 가구를 모두 치울까요? 새로 고치기 전에는 되돌릴 수 있습니다.`, { ok: '치우기' })) on.clear();
  });
  $('undo').addEventListener('click', () => on.undo());
  $('redo').addEventListener('click', () => on.redo());
  $('sample').addEventListener('click', async () => {
    if (await ask('마당과 방의 가구를 모두 치우고 처음 배치로 바꿀까요? 새로 고치기 전에는 되돌릴 수 있습니다.', { ok: '바꾸기' })) on.sample();
  });
  $('cancel-carry').addEventListener('click', () => on.cancelCarry());
  $('wreath-edit').addEventListener('click', () => on.editWreath?.());
  // 꾸미기 목록(시트, 6단계 HUD B). 막대 위에 겹쳐 뜨고, 바깥을 누르면 접히기만 한다(뒤의 3D 화면에 누름이 닿지 않는다)
  const sheet = $('sheet');
  const sheetBackdrop = $('sheet-backdrop');
  function setSheet(open) {
    if (open && mode !== 'build') return;
    if (open === sheetOpen) return;
    sheetOpen = open;
    sheet.hidden = !open;
    sheetBackdrop.hidden = !open;
    $('open-catalog').setAttribute('aria-expanded', String(open));
    if (open) tools.scrollLeft = 0;
    renderHint();
  }
  const closeSheet = () => setSheet(false);
  sheetBackdrop.addEventListener('pointerup', closeSheet);
  sheetBackdrop.addEventListener('click', closeSheet);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && sheetOpen) { event.preventDefault(); event.stopImmediatePropagation(); setSheet(false); $('open-catalog').focus(); }
  });
  let went = -Infinity; // 빨리 두 번 누르면 들어갔다가 바로 나왔다
  $('place-toggle').addEventListener('click', (e) => { const twice = e.timeStamp - went < FRESH; went = e.timeStamp; if (!twice) on.travel(); });
  $('share-house').addEventListener('click', () => canImport ? on.importHouse() : on.share());
  $('my-home').addEventListener('click', () => on.home());
  $('shelter-action').hidden = guest;
  $('shelter-action').addEventListener('click', () => on.shelter());
  // 공유 링크(#home=)에서만 복사 버튼을 제공하고 Firebase 방문 링크에서는 제공하지 않는다.
  $('share-house').hidden = guest && !canImport;
  $('share-house').textContent = canImport ? '집 가져오기' : '집 공유';
  $('my-home').hidden = !guest;
  $('mode-build').hidden = guest;
  $('sound').addEventListener('click', () => {
    const muted = on.mute();
    $('sound').setAttribute('aria-pressed', String(!muted));
    $('sound').textContent = muted ? '소리 꺼짐' : '소리 켜짐';
  });
  const help = $('help');
  const showHelp = (open) => {
    help.hidden = !open;
    $('help-toggle').setAttribute('aria-expanded', String(open));
  };
  // 조작법 판은 데스크톱에서만 처음부터 연다. 좁은 화면이거나 손가락으로 쓰는 기기(가로로 눕힌 휴대폰 포함)에서는 닫아 둔다.
  // 전에는 너비만 보아 844×390 가로 휴대폰에서 판이 열린 채 숲길 왼쪽 약 1/3을 가렸다(GPT 재검토 PR #62, 2026-12-03 사용자 "지금 고쳐요").
  // ☰ 메뉴의 "조작법"으로 언제든 연다
  if (window.matchMedia('(max-width: 720px), (pointer: coarse)').matches) showHelp(false);
  $('help-close').addEventListener('click', () => { showHelp(false); $('menu-toggle').focus(); });
  // 숨긴 걷기 안내를 다시 보이게 한다(src/hint-memory.js)
  $('hints-again').addEventListener('click', () => { on.resetHints?.(); showHelp(false); showToast('처음 안내를 다시 보여 드립니다'); });

  // ☰ 메뉴 (6단계 HUD A). 화면 위에 겹쳐 띄우고, 바깥을 누르면 닫히기만 한다(뒤의 땅을 누른 것으로 치지 않는다).
  // 창을 여는 항목(공유·온라인·조작법)은 메뉴를 닫고, 화면 크기와 소리는 이어서 누를 수 있게 열어 둔다
  const menu = $('menu');
  const menuToggle = $('menu-toggle');
  const backdrop = $('menu-backdrop');
  function setMenu(open, { focus = true } = {}) {
    if (open === !menu.hidden) return;
    menu.hidden = !open;
    backdrop.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    if (!focus) return;
    if (open) [...menu.querySelectorAll('button')].find((b) => !b.hidden)?.focus();
    else menuToggle.focus();
  }
  menuToggle.addEventListener('click', () => setMenu(menu.hidden));
  // 바깥 누름은 덮개가 받는다. 누름이 끝날 때까지 덮개를 두어 뒤의 3D 화면에 누름이 닿지 않게 한다
  // (손가락 누름은 누른 곳이 끝까지 받는다. 마우스 누름은 click 으로도 닫는다)
  const closeOutside = () => setMenu(false, { focus: false });
  backdrop.addEventListener('pointerup', closeOutside);
  backdrop.addEventListener('click', closeOutside);
  for (const id of ['share-house', 'keep-action', 'online-action', 'shelter-action', 'account-home-action', 'clear-all', 'sample']) $(id).addEventListener('click', () => setMenu(false, { focus: false }));
  $('help-toggle').addEventListener('click', () => { setMenu(false, { focus: false }); showHelp(help.hidden); });
  $('music-action').hidden = guest;
  $('music-action').addEventListener('click', () => { setMenu(false, { focus: false }); on.music(); });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) { event.preventDefault(); event.stopImmediatePropagation(); setMenu(false); }
  });

  // 도구 쟁반이 가리는 높이를 알려 화면 중심을 맞춘다
  const bottom = document.querySelector('.bottom');
  new ResizeObserver(() => on.inset(bottom.getBoundingClientRect().height + 12)).observe(bottom);
  // 할 일 단추가 막대보다 높이 쌓이면 알림과 안내를 그 위로 올린다
  const deeds = document.getElementById('deeds');
  if (deeds) new ResizeObserver(() => { const b = bottom.getBoundingClientRect(), d = deeds.getBoundingClientRect(); bottom.style.setProperty('--deeds', `${d.height ? Math.max(0, Math.round(b.top - d.top)) : 0}px`); }).observe(deeds);
  // 위쪽 버튼이 가리는 높이 (낚시로 가까이 볼 때 장면을 그 아래 가운데에 둔다)
  const top = document.querySelector('.top');
  new ResizeObserver(() => on.topInset?.(top.getBoundingClientRect().bottom)).observe(top);

  let toastTimer = 0, toastUntil = 0; const waiting = [];
  function showToast(text, kind = 'info') {
    const el = $('toast');
    el.textContent = text;
    el.dataset.kind = kind;
    el.hidden = false;
    clearTimeout(toastTimer);
    const ms = toastMs(text); toastUntil = performance.now() + ms;
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }
  // 지금 떠 있는 알림과 먼저 맡긴 알림이 지나간 뒤에 보인다
  function toastNext(text) {
    waiting.push(text);
    if (waiting.length === 1) nextToast();
  }
  // 기다리는 사이 다른 알림이 떴으면 그것이 지나갈 때까지 더 기다린다
  function nextToast() {
    const wait = toastUntil - performance.now();
    if (wait > 0) { setTimeout(nextToast, wait + 600); return; }
    showToast(waiting.shift());
    if (waiting.length) nextToast();
  }

  const shareLayer = $('share-layer');
  const shareLink = $('share-link');
  const closeShare = () => { shareLayer.hidden = true; ($('share-house').offsetParent ? $('share-house') : menuToggle).focus(); };
  $('share-close').addEventListener('click', closeShare);
  $('share-restore-previous').addEventListener('click', () => on.restorePreviousHouse());
  shareLayer.addEventListener('click', (event) => { if (event.target === shareLayer) closeShare(); });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !shareLayer.hidden) { event.preventDefault(); event.stopImmediatePropagation(); closeShare(); }
  });
  $('share-copy').addEventListener('click', async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareLink.value);
        copied = true;
      }
    } catch { /* 접근이 막힌 브라우저에서는 아래 방법으로 시도한다 */ }
    if (!copied) {
      shareLink.focus();
      shareLink.select();
      try { copied = document.execCommand('copy'); } catch { /* 직접 복사할 수 있게 선택은 유지한다 */ }
    }
    showToast(copied ? '집 링크를 복사했습니다' : '링크를 길게 눌러 직접 복사해 주세요');
  });
  $('share-native').hidden = typeof navigator.share !== 'function';
  $('share-native').addEventListener('click', async () => {
    try { await navigator.share({ title: '우리 집 구경하기', url: shareLink.value }); }
    catch (error) { if (error.name !== 'AbortError') showToast('보내지 못했습니다. 주소 복사를 이용해 주세요', 'error'); }
  });

  return {
    setMode(next) {
      mode = next;
      if (mode !== 'build') setSheet(false);
      document.body.dataset.mode = mode;
      renderBar();
    },
    setTool(next) {
      // 도구가 바뀌면(목록에서 고름, 화환 만들기를 마침, 키보드 등) 목록을 접고 놓을 차례가 된다
      if (next !== tool && sheetOpen) setSheet(false);
      tool = next;
      for (const [id, b] of toolButtons) b.setAttribute('aria-pressed', String(id === tool));
      // 고른 것 버튼: 그 도구나 가구의 그림과 이름
      const art = $('catalog-art');
      art.replaceChildren();
      if (ICONS[tool]) art.innerHTML = ICONS[tool];
      else { const img = thumbs.picture(tool); if (img) art.appendChild(img); }
      const name = PARTS[tool]?.label || { select: '옮기기', erase: '치우기' }[tool] || '';
      $('catalog-label').textContent = name;
      $('open-catalog').setAttribute('aria-label', `목록 열기. 지금 고른 것: ${name}`);
      renderBar();
    },
    // 주운 것 칸: 더 놓을 수 있는 수(available)와 가진 수(owned). 0 이면 흐리게 보이지만 누를 수는 있다(누르면 왜 안 되는지 알린다)
    // 주운 것 버튼: 이름 아래에 남은 수를 적고, 0 이면 흐리게 한다. 0 은 "아직 없음"과 "다 놓음"을 가른다.
    // 가진 수·놓인 수는 그 버튼을 골랐을 때 안내 줄에 적는다(input.js, gathering.js foundHint).
    // 전에는 "솔방울 ×2"(더 놓을 수 있는 수)만 보이고 가진 수는 휴대폰에서 뜨지 않는 title 에만 있었다
    // 만든 것 버튼: 주운 것과 같은 모양으로 남은 수를 적는다(farm-goods.js madeCounts)
    setMade(counts) {
      for (const [id, part] of Object.entries(PARTS)) {
        if (!part.made && !part.good && !part.care && !part.isle && !part.wood) continue;
        const b = toolButtons.get(id);
        const c = counts[part.made || part.good || part.care || part.isle || part.wood] || { owned: 0, placed: 0, available: 0 };
        const short = madeShort(c);
        b.querySelector('.tool-count').textContent = short;
        b.classList.toggle('empty', c.available === 0);
        b.hidden = c.owned + c.placed === 0;
        b.title = `${part.good ? '가진' : '만든'} 것 ${c.owned}개 · 놓인 것 ${c.placed}개 · 더 놓을 수 있는 것 ${c.available}개`;
        b.setAttribute('aria-label', `${part.label}, ${short}, ${part.good ? '가진' : '만든'} 것 ${c.owned}개`);
      }
      showGroups();
    },
    setFound(counts) {
      for (const [id, part] of Object.entries(PARTS)) {
        if (!part.found) continue;
        const b = toolButtons.get(id);
        const c = counts[part.found] || { owned: 0, placed: 0, available: 0 };
        const short = foundShort(c);
        b.querySelector('.tool-label').textContent = part.label;
        b.querySelector('.tool-count').textContent = short;
        b.classList.toggle('empty', c.available === 0);
        b.title = `가진 것 ${c.owned}개 · 놓인 것 ${c.placed}개 · 더 놓을 수 있는 것 ${c.available}개`;
        b.setAttribute('aria-label', `${part.label}, ${short}, 가진 것 ${c.owned}개`);
        b.hidden = c.owned + c.placed === 0;
      }
      showGroups();
    },
    // 지금 있는 곳에 맞는 보기만 보이고, 고른 것을 표시한다
    setPlace(place, state) {
      document.body.dataset.place = place;
      lastPlace = place;
      showGroups();
      for (const { button, read, value } of choiceButtons) button.setAttribute('aria-pressed', String(read(state) === value));
      const level = state.house.level;
      upgradeButton.disabled = level >= MAX_LEVEL;
      upgradeButton.querySelector('.tool-label').textContent = level >= MAX_LEVEL ? '다 키웠음' : '집 키우기';
      upgradeButton.title = level >= MAX_LEVEL ? '가장 큰 집입니다' : `${LEVELS[level + 1].label}으로 키웁니다`;
      // 있는 곳 버튼: 윗줄은 지금 있는 곳, 아랫줄은 누르면 갈 곳
      const now = place === 'yard' ? (areaName || '마당') : `${LEVELS[level].label}의 방`;
      const go = place === 'yard' ? '집 안으로' : '밖으로';
      $('place-name').textContent = now;
      $('place-go').textContent = `${go} ›`;
      $('place-toggle').setAttribute('aria-label', `${go} 가기. 지금 ${now}`);
      $('clear-all').textContent = place === 'yard' ? '마당 가구 치우기' : '방 가구 치우기';
    },
    // 광장이나 초원에 있으면 있는 곳 버튼의 윗줄을 그 이름으로 바꾼다(null 이면 마당). 누르면 가는 곳은 그대로 집 안이다
    setArea(name) {
      if (name === areaName) return;
      areaName = name;
      if (lastPlace !== 'yard') return;
      const now = areaName || '마당';
      $('place-name').textContent = now;
      $('place-toggle').setAttribute('aria-label', `집 안으로 가기. 지금 ${now}`);
    },
    // 빈 글이면 안내를 감춘다(처음 몇 번만 보이는 걷기 안내, input.js). 안내는 막대 위에 겹쳐 떠서 감춰도 3D 화면이 움직이지 않는다.
    // 꾸미기 목록이 열려 있는 동안에는 감춘다(목록 위에 고른 도구의 안내가 뜨면 헷갈린다)
    setHint(text) { hintText = text; renderHint(); },
    // 옮기는 중인지. wreath: 들고 있는 것이 화환이면 "모양 고치기" 버튼을 보인다. part: 들고 있는 것(벽에 거는 것은 돌리지 않는다)
    setCarrying(on, wreath = false, part = null) {
      carrying = on;
      carryWreath = on && wreath;
      carryPart = on ? part : null;
      renderBar();
    },
    get sheetOpen() { return sheetOpen; }, // 자동 시험이 읽는다
    setHistory({ canUndo, canRedo }) { $('undo').disabled = !canUndo; $('redo').disabled = !canRedo; },
    // 위쪽 줄에는 짧은 글(save-chip)을, 전체 문구는 save-status 에 둔다. 저장이 멈춘 상태(warn)는 전체 문구를
    // 둘째 줄에 숨김 없이 보인다. 잠깐 뜨는 알림이나 메뉴 속으로 대신하지 않는다(GPT 글 7210344502)
    setSaveStatus(status) {
      const full = { saved: '자동 저장됨', pending: '저장하는 중', off: '이 브라우저에서는 저장되지 않습니다', guest: '친구 집 구경 중 · 내 집 유지', conflict: '다른 탭에서 집이 바뀌어 자동 저장 중지 · 새로고침 필요', newer: '새 판에서 저장한 집이라 자동 저장 중지 · 새로고침 필요', held: '원래 저장 내용을 남기지 못해 자동 저장 중지 · 저장 공간 확인' }[status] || '';
      const short = { saved: '저장됨', pending: '저장 중', guest: '구경 중', off: '저장 안 됨', conflict: '저장 멈춤', newer: '저장 멈춤', held: '저장 멈춤' }[status] || '';
      const kind = ['off', 'conflict', 'newer', 'held'].includes(status) ? 'warn' : 'ok';
      $('save-status').textContent = full;
      $('save-status').dataset.kind = kind;
      $('save-chip').textContent = short;
      $('save-chip').dataset.kind = kind;
    },
    toast: showToast, toastNext,
    // 꾸미기로 바꾼 뒤 목록을 연다(마당까지 걸어온 뒤, main.js)
    openCatalog: () => setSheet(true),
    openShare(link, options = {}) {
      $('share-title').textContent = options.title || '내 집 보여 주기';
      $('share-description').textContent = options.description ||
        '링크를 받은 친구가 지금 모습의 집을 구경합니다. 친구는 고칠 수 없습니다.';
      $('share-footnote').textContent = options.footnote ||
        '나중에 바꾼 모습은 새 링크를 보내야 보입니다.';
      shareLink.value = link;
      const linkAvailable = typeof link === 'string' && link.length > 0;
      shareLink.hidden = !linkAvailable;
      $('share-copy').hidden = !linkAvailable;
      $('share-native').hidden = !linkAvailable || typeof navigator.share !== 'function';
      // Firebase 온라인 공유 링크(#visit=)에는 로컬 집 교환 버튼을 보이지 않는다.
      const localShare = link === '' || link.includes('#home=');
      const canSwap = !guest && localShare && on.canRestorePrevious();
      $('share-restore-previous').hidden = !canSwap;
      shareLayer.hidden = false;
      (linkAvailable ? $('share-copy') : canSwap ? $('share-restore-previous') : $('share-close')).focus();
    },
    setHouseTransition(busy) {
      $('share-restore-previous').disabled = busy;
      $('share-house').disabled = busy;
      $('my-home').disabled = busy;
    },
    loaded() { $('loading').hidden = true; },
  };
}
