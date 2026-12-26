// 시작점. 자료를 불러오고, 규칙(store)과 화면(view)과 조작(input)을 잇는다.
import { createCanvasUI, createTagsUI } from './canvas-ui.js';
import { askRoot } from './ask.js';
import { loadAssets } from './assets.js';
import { PARTS, HOUSE_CENTER_X, MAT_X, LEVELS, OUTDOOR, TRAIL, SHELTER_HOUSE, YARD } from './parts.js';
import { inWater, kstDay } from './fishing.js';
import { inCommons, areaAt, AREA_LABELS } from './commons.js';
import { todaysDiscoverySite, koreaDay, forestCue, onTrail, trailNearest, trailPoint, TRAIL_CHASE_S, TRAIL_LENGTH } from './forest.js';
import { SPECIAL_ID, checkFoundCommands, createFoundBackGuard, foundCounts } from './gathering.js';
import { checkMadeCommands, madeCounts } from './farm-goods.js';
import { createGathering } from './gathering-play.js';
import { createState, createStore, houseRect } from './state.js';
import { createView } from './view.js';
import { createCharacter } from './character.js';
import { createInput } from './input.js';
import { createHistory } from './history.js';
import { createUI } from './ui.js';
import { useHand } from './hand.js';
import { useWindows } from './windows.js';
import { createAudio } from './audio.js';
import { createTrailMusic } from './trail-music.js';
import { createHaptics } from './haptics.js';
import { createSaver, parse, serialize, isNewerHouse } from './save.js';
import { importSharedHouse, restorePreviousHouse, hasPreviousHouse,
  recoverInterruptedHouseTransfer, createHouseSaveGuard, HOUSE_STORAGE_KEYS } from './house-transfer.js';
import { SAVE_KEY } from './save.js';
import { makeShareLink, readShareHash, PUBLIC_SHARE_URL } from './share.js';
import { watchShareHash } from './share-route.js';
import { createWarmUp } from './warm-up.js';
import { sampleCommands } from './sample.js';
import { onlineVisitUid, onlineErrorText, withOnlineTimeout } from './online-data.js';
import { getOnlineService, ONLINE_TIMEOUT_MS } from './online.js';
import { createOnlineUI } from './online-ui.js';
import { createAccountHomeUI } from './account-home-ui.js';
import { recoverKeep } from './keep.js';
import { createKeepUI } from './keep-ui.js';
import { createPondView } from './fishing-view.js';
import { createFishing } from './fishing-play.js';
import { createFishingUI, createCatchCard } from './fishing-ui.js';
import { createWreathUI } from './wreath-ui.js';
import { createHintMemory } from './hint-memory.js';
import { createFpsMeter } from './fps-meter.js';
import { mountVillageFriends } from './village-friends.js';
import { createVillageLife } from './village-life.js';
import { createPondFrogs } from './pond-frogs.js';
import { createForestSquirrels } from './forest-squirrels.js';
import { createFlock } from './flock-view.js';
import { createTrailCritters } from './trail-critters.js';
import { createPuddles } from './puddles.js';
import { drawFootprints } from './footprints-ui.js';
import { readFootprintRecords, readSeasonRecord } from './footprints.js';
import { phaseNow } from './daylight.js';
import { weatherNow, wetNow } from './weather.js';
import { seasonInfoNow, SEASON_LABELS } from './season.js';
import { createSeasonBook } from './season-book.js';
import { createFarming } from './farming-play.js';
import { createNeighbors } from './neighbors-play.js';
import { createMarket } from './market-play.js';
import { nearFacility } from './village-life-rules.js';
import { MUSIC_KEY, readMusic } from './music-state.js';
import { createFarmView } from './farming-view.js';
import { createCare } from './care-play.js';
import { createCareView } from './care-view.js';
import { SHEEP_TONES } from './care-model.js';
import { createDock } from './dock-play.js';
import { createDockView } from './dock-view.js';
import { createThicket } from './thicket-play.js';
import { createDeepwood } from './deepwood-play.js';
import { createEntrance } from './entrance.js';
import { createDeepwoodView, createThicketView } from './thicket-view.js';
import { createGateLights } from './gate-lights.js';
import { gateSight } from './gates.js';
import { createFestival } from './festival-play.js';
import { createFestivalView } from './festival-view.js';
import { createYear } from './year-play.js';
import { createYearView } from './year-view.js';
import { createShelf } from './shelf-ui.js';

watchShareHash(window);

// 브라우저 저장소. 읽을 수조차 없는 환경(막힌 사생활 보호 창 등)에서만 null 을 돌려준다.
// 쓰기만 실패할 때(저장 공간이 가득 참 등)는 저장소를 그대로 쓴다. 저장된 집을 읽어야 처음 배치로 시작해
// 온라인 게시로 덮어쓰는 일이 없다. 쓰기 실패는 저장할 때 저장 상태 줄로 알린다(2026-11-26 GPT 점검)
function openStorage() {
  let storage;
  try { storage = window.localStorage; storage.getItem('house-lab-web:probe'); } catch { return null; }
  try { storage.setItem('house-lab-web:probe', '1'); storage.removeItem('house-lab-web:probe'); } catch { /* 읽기는 된다 */ }
  return storage;
}

// 확인 창(window.confirm)이 떠 있는 동안 이 탭은 다른 탭이 저장소에 쓴 것을 받아들이지 못한다. 브라우저(크롬)는
// 탭마다 저장소의 사본을 두고 다른 탭의 변경을 뒤늦게 전해 받는데, 확인 창이 그 일을 멈춰 세운다.
// 그래서 창을 닫은 바로 그 자리에서 읽으면 옛 내용이 나와, 그사이 다른 탭이 저장한 새 판의 집을 덮어썼다
// (2026-11-26 GPT 재검토, 실제 두 탭에서 재현). 가져오기와 맞바꾸기는 잠깐 쉬어 밀린 변경을 받은 뒤에 읽고 쓴다.
// localStorage 에는 "읽은 그대로일 때만 쓰기"가 없으므로, 쉰 뒤의 아주 짧은 사이에 다른 탭이 쓰는 경우까지 막지는 못한다
const SETTLE_MS = 150;
const settleStorage = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

async function start(saved = {}) {
  let assets;
  try { assets = await loadAssets(); }
  catch (error) { document.getElementById('loading').textContent = '모델을 불러오지 못했습니다. 새로 고쳐 주세요.'; throw error; }

  // 공유 링크를 열었다면 저장된 내 집보다 공유된 집을 우선하되, 절대 내 저장소에 쓰지 않는다.
  let sharedState = null;
  let shareError = '';
  let onlineGuestOwner = null;
  if (window.location.hash.startsWith('#home=')) {
    try {
      const received = await readShareHash(window.location.hash);
      const checked = parse(serialize(received)); // 배치 규칙으로 다시 검증한다
      if (!checked.ok || checked.dropped) throw new Error('공유된 집에 사용할 수 없는 가구가 있습니다');
      sharedState = checked.state;
    } catch (error) { shareError = error.message === '이 브라우저는 압축된 집 공유를 지원하지 않습니다' ? error.message : '공유 링크가 잘못되었거나 지금 사용할 수 없는 집입니다'; }
  } else if (window.location.hash.startsWith('#visit=')) {
    // 서버에 게시된 집은 명시적인 URL을 열었을 때만 불러온다.
    // 실패한 링크는 기존 개인 집으로 복귀한다. Firebase는 로컬 저장소를 고치지 않는다.
    document.getElementById('loading').textContent = '친구의 집을 불러오는 중입니다';
    try {
      const ownerUid = onlineVisitUid(window.location.hash);
      // 서버가 응답하지 않으면 한도 뒤에 포기하고 내 집을 연다. 불러오는 화면에서 멈추지 않게 한다
      sharedState = await withOnlineTimeout(
        (async () => (await getOnlineService()).visit(ownerUid))(), ONLINE_TIMEOUT_MS);
      onlineGuestOwner = ownerUid;
    } catch (error) { shareError = onlineErrorText(error); }
  }
  const guest = !!sharedState;
  const canImport = guest && window.location.hash.startsWith('#home=');
  // 불러오는 순서: 공유 스냅샷 → 열어 둔 화면에서 넘겨받은 상태 → 브라우저에 저장된 집 → 처음 배치
  const storage = openStorage();
  // 보관한 마을로 바꾸다 끊겼으면 바꾸기 전으로 돌린다. 집과 기록을 읽기 전에 한다(src/keep.js)
  let transferError = '';
  const keepUndone = await recoverKeep(storage).catch(() => { transferError = '마을을 바꾸다 끊겼는데 되돌리지 못했어요. 저장 공간을 비우고 새로 고쳐 주세요'; return false; });
  // 집 교체 도중 브라우저가 종료됐어도 두 집을 보호한다.
  try { recoverInterruptedHouseTransfer(storage); }
  catch (error) { transferError ||= error.message; }
  const saveGuard = createHouseSaveGuard(storage);
  const saver = createSaver(storage);
  // 더 새로운 판에서 저장한 집이면 이 화면은 그 집의 일부만 안다. 저장뿐 아니라 온라인 게시·공유 링크·집 가져오기도 하지 않는다.
  // 빠진 배치를 밖으로 내보내거나, 가져오기로 원문을 잃지 않게 하려는 것이다(PR #43 GPT 검토). 맞바꾸기는 원문을 그대로 옮기므로 막지 않는다
  // '집'으로 시작해야 온라인 창이 이 글을 그대로 보인다(online-data.js onlineErrorText)
  const NEWER_HOUSE = '집이 더 새로운 판의 게임에서 저장되어 있습니다. 새로 고친 뒤 다시 해 주세요';
  // 뺀 집의 원문을 남기지 못해 저장을 멈췄을 때(save.js createSaver 의 lockReason 'backup'). 이것도 '집'으로 시작한다
  const HELD_HOUSE = '집의 원래 저장 내용을 따로 남기지 못해 이 화면에서는 저장하지 않습니다. 저장 공간을 비운 뒤 새로 고쳐 주세요';
  const lockText = () => (saver.lockReason === 'backup' ? HELD_HOUSE : NEWER_HOUSE);
  const newerHouse = () => { if (saver.locked) return true; try { return isNewerHouse(storage?.getItem(SAVE_KEY)); } catch { return false; } };
  const handed = guest ? null : (saved.state?.version === 2 ? saved : null);
  const loaded = guest ? null : (handed ? null : saver.load());
  const kept = sharedState || handed?.state || (loaded?.ok ? loaded.state : null);
  const store = createStore(kept || createState(), 'p1');
  if (!kept) for (const cmd of sampleCommands(store)) store.dispatch(cmd);

  // 드나드는 자리: 마당에서는 문 앞, 방에서는 현관 깔개 위
  const doorFront = () => { const r = houseRect(store.state.house.level); return { x: HOUSE_CENTER_X, z: r.z0 + r.d + 1.2 }; };
  const matSpot = () => ({ x: MAT_X + 1, z: LEVELS[store.state.house.level].room[1] - 0.9 });

  const canvas = document.getElementById('scene');
  const view = createView({ canvas, assets, store });
  const audio = createAudio();
  const trailMusic = createTrailMusic(audio); // 쉼터로 가는 숲길의 음악 (src/trail-music.js)
  const haptics = createHaptics(); // 진동. 소리 버튼으로 소리와 함께 끄고 켠다
  const startPlace = guest ? 'main' : (handed?.place || (loaded?.ok && loaded.place) || 'yard');
  const keptPos = guest ? null : (handed?.pos || (loaded?.ok && loaded.pos));
  // 걸을 수 있는 범위(연못가와 바닷가 포함) 안이고 물 위가 아니면 서 있던 자리에서 시작한다
  // 쉼터로 가는 숲길 위(2026-12-01)와 광장·초원(10단계)도 서 있던 자리로 받는다
  const inYard = (p) => p && ((p.x > OUTDOOR.x0 - 0.5 && p.z > OUTDOOR.z0 - 0.5 && p.x < OUTDOOR.x1 + 0.5 && p.z < OUTDOOR.z1 + 0.5) || onTrail(p.x, p.z) || inCommons(p.x, p.z)) && !inWater(p.x, p.z);
  const startAt = startPlace === 'yard' ? (inYard(keptPos) ? keptPos : { x: HOUSE_CENTER_X, z: doorFront().z + 2.4 }) : matSpot();
  const character = createCharacter({ view, store, assets, start: startAt, place: startPlace });
  view.setPlace(startPlace);
  view.snapFocus(startAt.x, startAt.z);

  // ---- 마당과 방 사이를 오가기 ----
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let input;
  let life = null;
  let frogs = null; // 연못가 개구리(pond-frogs.js, 14단계)
  let squirrels = null; // 숲의 다람쥐(forest-squirrels.js, 14단계)
  let flock = null; // 철마다 찾아오는 새(flock-view.js)
  let trailCritters = null; // 숲길의 토끼와 달팽이(trail-critters.js, 14단계)
  let puddles = null; // 비 올 때 길에 고이는 물웅덩이(puddles.js, 14단계)
  let gateLights = null, farm = null, care = null, dock = null, thicket = null, deepwood = null, shelterDoor = null, festival = null, year = null; // festival: 계절 잔치(19단계), care: 농원(16단계), dock: 바닷가의 나루와 조개섬의 기록(17단계)
  // 마을 주민(15단계). 아래에서 만든다
  let neighbors = null;
  let market = null; // 느티 장터(market-play.js)
  let fishingUI = null;
  // 걷기 안내를 처음 몇 번의 접속에만 보이기 위한 기억. 집 저장과 따로 둔다(src/hint-memory.js)
  const hintMemory = createHintMemory(openStorage());
  let busy = false;
  let switchingHouse = !!transferError; // 교체·복구 중에는 예전 화면이 저장 내용을 덮지 않는다
  let pending = null; // 문이나 깔개를 눌러 걸어가는 중이면 'door', 숲길 끝의 쉼터 집 문으로 걸어가는 중이면 'shelter'
  // then: 옮겨 간 뒤에 할 일(집 안에서 안내를 골랐을 때)
  function go(place, then = null) {
    if (busy || character.place === place) return;
    // 드나들어 보았으므로 이번 접속에서는 떠나는 곳의 걷기 안내를 접는다. 문·깔개로 걸어가기, 걸어 들어가기,
    // 왼쪽 위 있는 곳 버튼이 모두 여기를 지난다(GPT 검토 PR #49 97c4210, src/hint-memory.js done)
    hintMemory.done(character.place === 'yard' ? 'walkYard' : 'walkRoom');
    const arrive = () => {
      input.leavePlace();
      if (place === 'yard') { const p = doorFront(); character.setPlace('yard', p.x, p.z, 0); view.setPlace('yard'); view.snapFocus(p.x, p.z); }
      else { const p = matSpot(); character.setPlace('main', p.x, p.z, Math.PI); view.setPlace('main'); }
      view.setGrid(input.state.mode === 'build');
      input.syncUI();
      audio.play('step');
      saveSoon();
      canvas.classList.remove('fading');
      busy = false;
      then?.();
    };
    pending = null;
    busy = true;
    if (calm) { arrive(); return; }
    canvas.classList.add('fading');
    setTimeout(arrive, 170);
  }
  const farFromYard = () => { const { x, z } = character.pos; return character.place === 'yard' && (x < -4 || z < -4 || x > YARD.w + 4 || z > YARD.h + 6); };
  const toMusic=()=>leaveTo('./music.html');
  function leaveTo(page){
    if(guest||switchingHouse)return;
    if(!saveNow()){ui.toast('내 집을 저장하지 못했습니다. 저장을 확인한 뒤 이동해 주세요','error');return;}
    window.location.assign(page);
  }
  const travel = {
    // 꾸미기를 연다(단추와 B 키). 마당에서 멀리 있으면 마당으로 걸어가서 연다. 먼 곳에서는 놓을 수 있는 자리가 화면에 없다
    build() {
      if (guest || !farFromYard()) { input.setMode('build'); return; }
      if (switchingHouse) { ui.toast('새로 고친 뒤 다시 해 주세요', 'error'); return; }
      const d = doorFront();
      if (life?.walkTo({ id: 'yard', label: '마당', x: d.x, z: d.z, then: () => { input.setMode('build'); ui.openCatalog(); } })) ui.toast('마당에서 꾸밉니다');
    },
    toggle: () => go(character.place === 'yard' ? 'main' : 'yard'),
    // 집 밖으로 나간 뒤 할 일을 한다. 이미 밖이면 바로 한다
    outThen(then) { if (character.place === 'yard') then(); else go('yard', then); },
    // 문이나 깔개로 걸어가던 것을 그만둔다 (다른 곳을 눌렀을 때)
    // 땅을 눌러 걸을 때 선택한 곤충은 유지한다. 장소/활동이 바뀌면 life.update가 해제한다.
    cancel() { pending = null; life?.cancelGuide?.(); },
    lifeAction(key){if(key.startsWith('life:plot:'))farm?.action(key);else if(key.startsWith('life:neighbor:'))neighbors?.action(key);else if(/^life:(tree|hive|sheep):/.test(key))care?.action(key);else if(key.startsWith('life:dock:'))dock?.action(key);else if(key==='life:thicket')thicket?.action();else if(key==='life:deepwood')deepwood?.action();else life?.action(key);},
    // 문이나 쉼터 집으로 걸어가는 중인가('door', 'shelter', null). 자동 시험이 읽는다
    get pending() { return pending; },
    // 집이나 현관 깔개를 눌렀을 때: 그 앞으로 걸어간 뒤 드나든다
    walkToDoor() {
      const spot = character.place === 'yard' ? { x: HOUSE_CENTER_X, z: doorFront().z - 0.8 } : { x: MAT_X + 1, z: matSpot().z + 0.4 };
      if (Math.hypot(character.pos.x - spot.x, character.pos.z - spot.z) < 0.5) { travel.toggle(); return; }
      pending = character.goTo(spot.x, spot.z) ? 'door' : null;
      if (!pending) travel.toggle();
    },
    // 카메라 돌리기(버튼과 Q·E 키). 숲길의 뒤따르는 카메라에서는 앞뒤를 바꾼다
    camera(step) {
      if (trail.on) { flipTrail(); return; }
      view.rotateCamera(step);
      input.refresh();
    },
    // 숲길 끝의 쉼터 집을 눌렀을 때: 문 앞까지 걸어간 뒤 쉼터로 간다(내 집과 같은 방식).
    // 걷는 동안 다른 곳을 누르거나, 방향으로 걷거나, 꾸미기로 바꾸면 가지 않는다(frame)
    walkToShelter() {
      const spot = SHELTER_HOUSE.door;
      if (guest) {
        ui.toast('내 집으로 돌아간 뒤 쉼터에 들어갈 수 있습니다');
        pending = null;
        character.goTo(spot.x, spot.z);
        return;
      }
      if (atShelterDoor()) { pending = null; toShelter('forest'); return; }
      pending = character.goTo(spot.x, spot.z) ? 'shelter' : null;
      if (!pending) ui.toast('쉼터 집 문 앞으로 갈 길이 없습니다', 'error');
    },
  };
  // 쉼터 집 문 앞에 섰는가
  const atShelterDoor = () => Math.hypot(character.pos.x - SHELTER_HOUSE.door.x, character.pos.z - SHELTER_HOUSE.door.z) < 0.6;
  // 공동 쉼터로 옮겨 간다. 마을 메뉴와 숲길 끝의 쉼터 집이 같은 길을 쓴다(GPT 설계 검토: 구경 중·집 교체 중·저장 실패를 막는다).
  // 쉼터 집으로 들어가면 쉼터 화면이 지난 쉼터가 하나일 때 그리로 바로 들어간다(shelter-entry.js from=forest).
  // 내 집은 위치와 함께 저장된다. 쉼터 집으로 들어갈 때는 문 앞에서 몇 걸음 나온 자리(SHELTER_HOUSE.out)로 저장해,
  // 쉼터에서 마을로 돌아오면 집에서 걸어 나온 것처럼 그 자리에서 다시 걷는다
  function toShelter(from = '') {
    if (guest) return false;
    if (switchingHouse) {
      // 메뉴는 예전처럼 조용히 그만둔다. 걸어온 쉼터 집에서는 왜 가지 않는지 알린다
      if (from) ui.toast('집을 바꾸는 중이라 지금은 쉼터로 가지 않습니다. 새로 고친 뒤 다시 해 주세요', 'error');
      return false;
    }
    const was = from === 'forest' ? { x: character.pos.x, z: character.pos.z } : null;
    if (was) character.teleport(SHELTER_HOUSE.out.x, SHELTER_HOUSE.out.z);
    if (!saveNow()) {
      if (was) character.teleport(was.x, was.z);
      ui.toast('내 집을 저장하지 못했습니다. 집을 보관한 뒤 쉼터로 이동해 주세요', 'error');
      return false;
    }
    window.location.assign(from ? `./shelter.html?from=${from}` : './shelter.html');
    return true;
  }

  // ---- 쉼터로 가는 숲길의 뒤따르는 카메라 (2026-12-01 사용자 결정: "숲을 지날 때엔 제 캐릭터 뒤에서 따라가는 시점") ----
  // 걷는 범위 밖의 숲길에 들어서면 화면을 잠깐 어둡게 했다 밝히며 캐릭터 뒤의 원근 카메라로 바꾸고, 나오면 되돌린다.
  // 카메라는 캐릭터가 나아가는 쪽을 본다(dir 1: 쉼터 집 쪽, -1: 마을 쪽). 눌러서 반대로 1.2칸 넘게 걸어가면 돌아선다.
  // 순간 이동(드나들기, 저장된 자리)과 방향 키로 걷는 것은 세지 않는다: 방향 키는 화면 기준이라 돌아서면 다시 반대가 된다(GPT 검토 PR #58).
  // 카메라 돌리기 버튼(↶ ↷)은 숲길에서는 앞뒤를 바꾼다
  // 주민이 있는 자리. 한 해를 돌아보는 동안에는 장면의 자리가 아니라 시작한 자리다(year-play.js)
  const standing = () => year?.home || character.pos;
  const trail = { on: false, dir: 1, lastS: null, against: 0, fading: false, started: false, back: null };
  // 숲길에서는 천천히 걷는다(2026-12-01 사용자 요청: 음악을 "느껴질 길이이고 속도"). 숲길 약 41칸을 13초쯤에 걷는다(네 마디 곡 한 바퀴와 거의 같다, 2026-12-02 47칸)
  const TRAIL_PACE = 0.6;
  function fadeSwap(change, instant = false) {
    if (calm || instant) { change(); return; }
    trail.fading = true;
    canvas.classList.add('fading');
    setTimeout(() => { change(); canvas.classList.remove('fading'); trail.fading = false; }, 170);
  }
  // 카메라는 중심선 위, 캐릭터보다 따라가는 거리만큼 뒤에 둔다. 마을 쪽을 볼 때 뒤가 쉼터 집이면 지붕 위로 올라간다
  function chaseRig(n, snap) {
    const dist = view.chaseDistance;
    const s = Math.max(0, Math.min(TRAIL_LENGTH + 5, n.s - trail.dir * dist));
    const over = Math.max(0, s - (TRAIL_LENGTH - 1.5)); // 집 앞에서 집 쪽으로 들어간 만큼
    // 바라보는 곳은 캐릭터 바로 앞과 숲길을 따라 6칸 앞의 가운데. 굽은 곳에서 나아갈 길이 화면 가장자리로 밀려나지 않게
    // 길이 굽는 쪽을 미리 본다(세로 화면에서 굽은 길 7칸 앞이 화면 밖으로 나갔다, PR #58 CI)
    const p = trailPoint(s), t = trailPoint(n.s), ahead = trailPoint(n.s + trail.dir * 6);
    view.chaseTo(
      { x: p.x, y: 1.9 + dist * 0.22 + over * 0.6, z: p.z },
      { x: (character.pos.x + t.tx * trail.dir * 3.5 + ahead.x) / 2, y: 1.1, z: (character.pos.z + t.tz * trail.dir * 3.5 + ahead.z) / 2 },
      snap,
    );
  }
  function flipTrail() {
    if (!trail.on || trail.fading) return;
    trail.dir = -trail.dir;
    trail.against = 0;
    fadeSwap(() => chaseRig(trailNearest(character.pos.x, character.pos.z), true));
  }
  function trailFrame() {
    if (character.place !== 'yard' || busy) {
      if (trail.on) { trail.on = false; view.setChase(false); character.setPace(1); trailMusic.stop(); }
      trail.started = true;
      return;
    }
    const n = trailNearest(character.pos.x, character.pos.z);
    const back = trail.back; if (!trail.fading) trail.back = null; // 한 해 돌아보기에서 막 돌아왔으면 보던 쪽. 이 한 번만 쓴다
    const want = n.d < TRAIL.walk + 0.5 && n.s > TRAIL_CHASE_S + (trail.on || back ? -0.5 : 0.5);
    if (want !== trail.on && !trail.fading) {
      trail.on = want;
      trail.against = 0;
      trail.lastS = n.s;
      // 처음 열었을 때 숲길 안쪽이면(쉼터에서 돌아옴) 마을 쪽을 본다. 마을에서 들어서면 쉼터 집 쪽을 본다
      if (want) trail.dir = back || (!trail.started && n.s > TRAIL_LENGTH / 2 ? -1 : 1);
      character.setPace(want ? TRAIL_PACE : 1);
      if (want) trailMusic.start(); else trailMusic.stop();
      fadeSwap(() => { view.setChase(want); if (want) chaseRig(trailNearest(character.pos.x, character.pos.z), true); }, !trail.started);
    }
    trail.started = true;
    if (!trail.on) return;
    trailMusic.start(); // 쉼터에서 돌아와 첫 조작 전이면 소리 상자가 없어, 첫 조작 뒤에 시작된다
    if (trail.fading) return;
    if (trail.lastS != null) {
      const ds = (n.s - trail.lastS) * trail.dir;
      if (!character.walking || Math.abs(ds) > 0.6 || input.moveDirection() || input.leading) trail.against = 0;
      else if (ds < -1e-4) trail.against -= ds;
      else if (ds > 1e-4) trail.against = 0;
      if (trail.against > 1.2) { flipTrail(); trail.lastS = n.s; return; }
    }
    trail.lastS = n.s;
    chaseRig(n, false);
  }

  const thumbs = view.thumbnails(Object.keys(PARTS));
  // 화환 만들기 창(5단계). 재료 그림은 꾸미기 목록과 같은 그림을 쓴다
  const wreathUI = createWreathUI({ thumbs });
  // 화면 속도 표시(☰ 메뉴, 주소의 ?fps=1). 휴대폰에서 부드러움을 숫자로 알려 주기 위한 것 (src/fps-meter.js)
  useWindows(); // 뒤로 가기는 열린 창을 먼저 닫는다
  useHand({ button: document.getElementById('hand-toggle') });
  const fpsMeter = createFpsMeter({ button: document.getElementById('fps-toggle'), chip: document.getElementById('fps-chip'), storage: openStorage(), search: window.location.search });
  const ui = createUI({
    guest, canImport,
    thumbs,
    on: {
      shelter: () => { toShelter(); },
      share: async () => {
        if (!guest && newerHouse()) {
          ui.toast(lockText(), 'error');
          // 공유 주소는 만들지 않는다. 맞바꾸기는 원문을 글자 그대로 옮기므로, 보관된 집이 있으면 그 창은 연다(PR #43 GPT 재검토)
          if (hasPreviousHouse(storage)) {
            ui.openShare('', {
              title: '보관된 집과 맞바꾸기',
              description: '이 집은 더 새로운 판의 게임에서 저장되어 공유 주소를 만들지 않습니다. 새로 고친 뒤 다시 해 주세요. 보관된 다른 집과 맞바꾸기는 할 수 있습니다.',
              footnote: '맞바꿔도 두 집의 저장 내용은 그대로 옮겨집니다. 온라인에 올린 집과 방명록은 그대로입니다.',
            });
          }
          return;
        }
        try { ui.openShare(await makeShareLink(store.state, PUBLIC_SHARE_URL)); }
        catch (error) {
          // 공유 링크가 너무 길어도 이미 보관된 이전 집으로 돌아갈 길은 막지 않는다.
          if (hasPreviousHouse(storage)) {
            ui.openShare('', {
              title: '이전 집 복구',
              description: '현재 집의 공유 주소를 만들지 못했습니다. 그래도 아래에서 복사하기 전의 내 집으로 되돌아갈 수 있습니다.',
              footnote: '온라인에 올린 집과 방명록은 그대로입니다.',
            });
          }
          ui.toast(error.message || '공유 링크를 만들지 못했습니다', 'error');
        }
      },
      // 서버 없는 집 공유 링크를 열었을 때만, 확인을 받은 뒤 현재 브라우저의 집을 복사한다.
      importHouse: async () => {
        if (switchingHouse || !canImport || !sharedState) return;
        if (newerHouse()) { ui.toast(lockText(), 'error'); return; } // 지금 내 집이 새 판의 집이면 가져오기로 잃을 수 있다
        // 보관 칸은 하나다. 이미 보관된 집이 있으면 그 집은 두고 지금 집이 바뀐다는 것을 미리 알린다
        const replaceCurrent = hasPreviousHouse(storage);
        const question = replaceCurrent
          ? '지금 구경하는 집을 이 브라우저의 내 집으로 가져올까요? 보관해 둔 다른 집은 그대로 남고, 지금 내 집이 이 집으로 바뀝니다. 지금 내 집은 되살릴 수 없습니다. 남기고 싶으면 취소한 뒤, 내 집의 집 공유 창에서 "보관된 다른 집과 맞바꾸기"를 먼저 하세요. 온라인에 올린 집과 방명록은 그대로입니다.'
          : '지금 구경하는 집을 이 브라우저의 내 집으로 가져올까요? 기존에 저장된 집은 맞바꿀 수 있도록 보관합니다. 온라인에 올린 집과 방명록은 그대로입니다.';
        // 확인 창을 띄우기 직전의 집과 보관본. 이것과 비교해 창이 떠 있는 사이의 변경만 본다
        const shown = createHouseSaveGuard(storage);
        if (!window.confirm(question)) return;
        switchingHouse = true;
        ui.setHouseTransition(true);
        await settleStorage(); // 확인 창이 떠 있던 사이 다른 탭이 쓴 것을 받은 뒤에 읽는다(위 settleStorage)
        try {
          // 창이 떠 있는 사이 다른 탭이 집이나 보관본을 바꿨으면 판이 같아도 가져오지 않는다. 사용자는 바뀌기 전의 집을 보고
          // "예"를 눌렀고, 보관된 집이 있으면 바뀐 지금 집은 어디에도 남지 않는다(2026-11-26 GPT 재검토)
          if (newerHouse()) throw new Error(lockText()); // 새 판의 집이면 그쪽 안내가 더 정확하다
          if (!shown.isCurrent()) throw new Error('확인하는 사이 다른 탭에서 집이 바뀌어 가져오지 않았습니다. 새로 고친 뒤 다시 해 주세요');
          importSharedHouse(storage, sharedState, { replaceCurrent });
        }
        catch (error) {
          // 기록이 일부 남았다면 절대 자동 저장을 다시 켜지 않는다.
          switchingHouse = !saveGuard.isCurrent();
          ui.setHouseTransition(switchingHouse);
          ui.toast(error.message || '집을 가져오지 못했습니다', 'error');
          return;
        }
        const url = new URL(window.location.href);
        url.hash = '';
        try { window.location.replace(url.href); }
        catch { ui.toast('집은 저장됐습니다. 화면을 직접 새로 고쳐 주세요', 'error'); }
      },
      canRestorePrevious: () => hasPreviousHouse(storage),
      restorePreviousHouse: async () => {
        // 같은 버튼을 연속으로 눌러도 첫 교환 뒤 옛 화면이 다시 저장하지 않게 한다.
        if (switchingHouse || !hasPreviousHouse(storage)) return;
        if (!window.confirm('현재 집을 보관하고, 보관된 다른 집과 맞바꿀까요? 두 집의 배치는 모두 유지됩니다. 온라인에 올린 집과 방명록은 그대로입니다.')) return;
        switchingHouse = true;
        ui.setHouseTransition(true);
        // 맞바꾸기는 원문을 그대로 옮기지만, 옛 사본을 읽으면 옛 원문을 옮겨 다른 탭이 쓴 것을 잃는다(위 settleStorage)
        await settleStorage();
        try { restorePreviousHouse(storage); }
        catch (error) {
          switchingHouse = !saveGuard.isCurrent();
          ui.setHouseTransition(switchingHouse);
          ui.toast(error.message || '집을 맞바꾸지 못했습니다', 'error');
          return;
        }
        // 이 시점에는 이미 두 집의 교환이 끝났다. 새로고침이 실패해도 저장 차단을 해제하지 않는다.
        try { window.location.reload(); }
        catch { ui.toast('두 집은 맞바뀌었습니다. 화면을 직접 새로 고쳐 주세요', 'error'); }
      },
      home: () => {
        const url = new URL(window.location.href);
        url.hash = '';
        window.location.assign(url.href);
      },
      tool: (id) => input.setTool(id),
      mode: (mode) => (mode === 'build' ? travel.build() : input.setMode(mode)),
      camera: (step) => travel.camera(step),
      zoom: (factor) => view.zoomBy(factor),
      rotate: () => input.rotate(),
      mute: () => { audio.setMuted(!audio.muted); trailMusic.sync(); haptics.setEnabled(!audio.muted); return audio.muted; },
      music: () => toMusic(),
      inset: (px) => view.setBottomInset(px),
      topInset: (px) => view.setTopInset(px),
      clear: () => input.clearAll(),
      undo: () => input.undo(),
      redo: () => input.redo(),
      sample: () => input.resetToSample(),
      cancelCarry: () => input.cancelCarry(),
      editWreath: () => input.editWreath(),
      choose: (cmd) => input.choose(cmd),
      upgrade: () => input.upgrade(),
      travel: () => travel.toggle(),
      resetHints: () => { hintMemory.reset(); input?.syncUI(); },
    },
  });
  // 온라인 기능은 설정이 없으면 버튼을 숨긴다. 로컬 집/오프라인 링크는 항상 독립적으로 작동한다.
  createOnlineUI({
    store, visitorUid: onlineGuestOwner, readOnly: guest,
    blocked: () => (!guest && newerHouse() ? lockText() : null), // 새 판의 집이면 빠진 배치로 온라인 집을 덮지 않는다
    openShare: (link, options) => ui.openShare(link, options),
    toast: (message, kind) => ui.toast(message, kind),
  });
  // 숲에서 주운 것은 가진 만큼만 놓는다. 새로 놓을 때만 보고, 되돌리기·다시 하기는 막지 않는다(gathering.js checkFoundCommands)
  let gathering = null;
  // 밭에서 거둔 것으로 만든 것도 만든 만큼만 놓는다(farm-goods.js checkMadeCommands). farm 은 아래에서 만들어진다
  let foundBack = null; // 치운 뒤 건네거나 쓴 것이 되돌리기로 다시 놓이지 않게(gathering.js createFoundBackGuard)
  const farmRecord = () => farm?.store?.state || null, careRecord = () => care?.store?.state || null, isleRecord = () => dock?.store?.state || null, woodRecord = () => thicket?.state || null;
  const history = createHistory(store, { guard: (cmds) => {
    const found = gathering ? checkFoundCommands(store.state, gathering.store.state, cmds) : { ok: true };
    return found.ok ? checkMadeCommands(store.state, farmRecord(), cmds, careRecord(), isleRecord(), woodRecord()) : found;
  }, guardBack: (cmds) => foundBack?.(store.state, cmds) || null }); // 처음 놓인 가구는 기록에 넣지 않는다
  // 낚시. 기록은 이 브라우저에 집과 따로 저장한다. 친구 집을 구경하는 중에도 내 낚시 기록에 남는다
  const pondView = createPondView({ view, figure: character.figure });
  view.onSeason((season) => pondView.setSeason(season)); // 연못가의 풀과 갈대도 계절의 빛깔로(src/season.js)
  // 맞은 계절의 기록(maeul:seasons, src/season-book.js). 처음 열 때와 계절이 바뀔 때 지금의 계절을 처음 맞았으면 적는다.
  // 이 마을의 첫 기록은 말없이 적고, 그 뒤 새 계절을 맞으면 알린다.
  // 열 때 맞은 계절은 첫 화면을 그린 뒤에 알린다(아래 firstHint 와 같은 까닭. 기록은 이미 적혀 다시 알릴 기회가 없다)
  const seasonBook = createSeasonBook({ storage });
  let seasonNews = null, firstDrawn = false, frames = 0;
  view.onSeason(() => {
    const met = seasonBook.meet();
    if (!met || met.first) return;
    const text = `마을에 ${SEASON_LABELS[met.season]}이 왔습니다`;
    if (firstDrawn) ui.toast(text); else seasonNews = text;
  });
  const fishing = createFishing({
    character, ui, audio, haptics, storage: openStorage(), catchCard: createCatchCard(),
    pondView,
    onChange: () => { input?.syncUI(); fishingUI?.sync(); },
  });
  // 숲에서 줍기(4단계 채집). 기록은 집·낚시 기록과 따로 이 브라우저에 둔다. 친구 집을 구경하는 중에도 내 기록에 남는다
  gathering = createGathering({ character, view, ui, audio, haptics, storage: openStorage() });
  foundBack = createFoundBackGuard(gathering.store);
  // 꾸미기 목록의 주운 것 칸에 남은 수를 보인다. 집이 바뀌거나 더 주우면 고친다
  const showFound = () => {
    const counts = foundCounts(store.state, gathering.store.state);
    for (const [kind, c] of Object.entries(counts)) c.count = gathering.store.state.log[kind]?.count || 0; // 다 써 버린 것과 주운 적 없는 것을 가른다
    ui.setFound(counts);
  };
  store.subscribe(showFound);
  gathering.subscribe(showFound);
  showFound();
  fishingUI = createFishingUI({ fishing, gathering, store, guest, toast: (message) => ui.toast(message) });
  input = createInput({ canvas, view, store, history, character, ui, audio, haptics, travel, fishing, gathering, wreathUI, hintMemory, readOnly: guest, farmState: farmRecord, careState: careRecord, isleState: isleRecord, woodState: woodRecord });
  history.subscribe((status) => ui.setHistory(status));
  ui.setHistory(history.status());
  if (!guest && handed?.mode === 'build') input.setMode('build');
  ui.loaded();
  // 시작 화면에는 숲 입구가 보이지 않는다. 표지판을 마당으로 옮기는 대신
  // 첫 방문에만 짧은 길 안내를 보여 가구 배치의 자유를 지킨다.
  // 첫 화면을 그린 뒤에 띄운다. 첫 화면은 그리는 데 오래 걸릴 수 있어, 그 전에 띄우면 화면이 나오기 전에 안내 시간이 지나간다
  // 여는 동안 이미 알린 것(기록을 읽지 못했다는 말 등)이 있으면 덮지 않고 다음에 열 때 안내한다
  let firstHint = () => { try {
    if (document.getElementById('toast').textContent) return;
    if (!guest && character.place === 'yard' && document.getElementById('open-guide') && !window.localStorage.getItem('maeul:guide-hint-seen')) { // 옛 쪽에는 그 단추가 없다
      // 무엇을 할 수 있는지는 마을 안내가 모두 보인다. 가장 먼저 그 단추를 알린다(2026-12-25)
      ui.toast('「안내」를 누르면 갈 곳을 고를 수 있습니다.');
      window.localStorage.setItem('maeul:guide-hint-seen', '1');
    } else if (!guest && character.place === 'yard' && !window.localStorage.getItem('maeul:forest-hint-seen')) {
      ui.toast('집 왼편에 숲길이 있습니다. 날마다 다른 것을 만납니다.');
      window.localStorage.setItem('maeul:forest-hint-seen', '1');
    } else if (!guest && character.place === 'yard' && !window.localStorage.getItem('maeul:commons-hint-seen')) {
      // 광장과 초원(10단계)으로 가는 길도 집 뒤라 시작 화면에 보이지 않는다. 숲 안내를 본 다음 접속에 한 번 알린다
      // (같은 접속에 두 안내를 겹치지 않는다. 걷는 도중에 띄우면 줍기·낚시 알림을 덮는다)
      ui.toast('집 뒤 북쪽 길을 따라가면 광장과 초원이 나옵니다');
      window.localStorage.setItem('maeul:commons-hint-seen', '1');
    }
  } catch { /* 저장소가 막힌 환경에서는 안내를 생략한다. */ } };

  // 숲길 끝의 쉼터 집에 처음 가까이 가면 한 번만 알린다. 저장소가 막힌 환경에서는 이번 접속에서만 기억한다
  let houseHinted = guest;
  function houseHint() {
    if (houseHinted) return;
    houseHinted = true;
    try {
      if (window.localStorage.getItem('maeul:shelter-house-seen')) return;
      window.localStorage.setItem('maeul:shelter-house-seen', '1');
    } catch { /* 저장소가 막혔으면 이번에만 알린다 */ }
    ui.toast('숲길 끝의 집이 공동 쉼터입니다. 집을 누르면 들어갑니다');
  }

  // ---- 자동 저장: 오래된 탭이 새로 가져온 집/보관본을 덮어쓰지 않게 검사한다 ----
  let saveTimer = 0;
  let houseEdit = 0;
  function stopStaleTab() {
    if (switchingHouse) return;
    switchingHouse = true;
    clearTimeout(saveTimer);
    saveTimer = 0;
    ui.setSaveStatus('conflict');
    ui.toast('다른 탭에서 집이 바뀌어 이 탭은 저장하지 않습니다. 다시 열어 주세요', 'error');
  }
  // 더 새로운 판에서 저장한 집을 읽었으면 이 화면에서는 저장하지 않는다(save.js createSaver 의 locked, PR #42 GPT 검토 1)
  const newerLock = () => { clearTimeout(saveTimer); saveTimer = 0; ui.setSaveStatus(saver.lockReason === 'backup' ? 'held' : 'newer'); return false; };
  const saveNow = () => {
    if (guest || switchingHouse) return false;
    if (!saver.available) { ui.setSaveStatus('off'); return false; }
    if (saver.locked) return newerLock();
    if (!saveGuard.isCurrent()) { stopStaleTab(); return false; }
    clearTimeout(saveTimer);
    saveTimer = 0;
    const ok = saver.save(store.state, { place: character.place, pos: { x: standing().x, z: standing().z } });
    if (ok) saveGuard.refresh();
    if (!ok && saver.locked) return newerLock();
    ui.setSaveStatus(ok ? 'saved' : 'off');
    return ok;
  };
  createAccountHomeUI({
    guest,
    readDevice() {
      if (!saveNow()) throw new Error('이 브라우저의 집을 안전하게 저장할 수 없습니다.');
      return { snapshot: storage.getItem(SAVE_KEY), edit: houseEdit };
    },
    replaceDevice(snapshot, expected) {
      // 다른 탭의 저장은 원문 비교로, 이 탭의 배치 수정은 명령의 변경 번호로 확인한다.
      // 이 탭에서 위치나 시각만 자동 저장된 경우에는 예정대로 불러온다.
      if (switchingHouse || !saveGuard.isCurrent() || houseEdit !== expected.edit) {
        throw new Error('이 브라우저의 집이 바뀌어 불러오기를 멈췄습니다. 저장 창을 다시 열어 주세요.');
      }
      // 원본의 서버 보관이 끝난 뒤에만 한 키를 바꾼다. 나가는 화면의 자동 저장도 막는다.
      storage.setItem(SAVE_KEY, snapshot);
      switchingHouse = true;
      clearTimeout(saveTimer);
      ui.setHouseTransition(true);
      window.location.reload();
    },
  });
  // 마을 보관(22단계, src/keep-ui.js). 집과 기록을 파일이나 글로 꺼내고 되살린다
  const keepUI = createKeepUI({ guest, storage, toast: (message, kind) => ui.toast(message, kind), saveNow, liveHouse: () => serialize(store.state, { place: character.place, pos: { x: standing().x, z: standing().z } }),
    blocked: () => (transferError || (newerHouse() ? lockText() : switchingHouse ? '새로 고친 뒤 다시 해 주세요' : '')),
    // 바꾸는 동안과 바꾼 뒤에는 이 화면의 옛 집이 새 마을을 덮지 않는다. 바꾸지 못했고 집이 그대로면 다시 저장한다
    hold: (on) => { switchingHouse = on || !saveGuard.isCurrent(); clearTimeout(saveTimer); saveTimer = 0; ui.setHouseTransition(switchingHouse); } });
  function saveSoon() {
    if (guest || switchingHouse || !saver.available) return;
    if (saver.locked) { newerLock(); return; }
    if (!saveGuard.isCurrent()) { stopStaleTab(); return; }
    ui.setSaveStatus('pending');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  }
  if (!guest) {
    store.subscribe(() => { houseEdit++; saveSoon(); });
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); else if (firstDrawn) tellRipe(); });
    window.addEventListener('storage', (event) => {
      if (event.storageArea === storage &&
          (event.key === null || HOUSE_STORAGE_KEYS.includes(event.key)) &&
          !saveGuard.isCurrent()) stopStaleTab();
    });
  }
  ui.setSaveStatus(transferError ? 'conflict' : guest ? 'guest' : saver.locked ? (saver.lockReason === 'backup' ? 'held' : 'newer') : (saver.available ? 'saved' : 'off'));
  if (transferError) ui.toast(transferError, 'error');
  if (shareError) ui.toast(`공유 링크 오류: ${shareError}. 내 집으로 열었습니다`, 'error');
  // 뺀 것의 원문을 남겼는지에 따라 알림이 다르다. 남기지 못했으면 남겼다고 말하지 않는다(PR #48 GPT 재검토)
  if (saver.locked && saver.lockReason === 'backup') ui.toast(`저장된 것 가운데 ${loaded.dropped}개는 지금 규칙에 맞지 않아 빼고 불러왔습니다. 원래 저장 내용을 따로 남기지 못해 이 화면에서는 저장하지 않습니다. 저장 공간을 비운 뒤 새로 고쳐 주세요`, 'error');
  else if (saver.locked) ui.toast('더 새로운 판의 집이라 이 화면은 저장하지 않습니다. 새로 고쳐 주세요', 'error');
  else if (loaded && !loaded.ok) ui.toast(`${loaded.reason}. 처음 배치로 시작합니다`, 'error');
  else if (loaded?.dropped) ui.toast(`저장된 것 가운데 ${loaded.dropped}개는 지금 규칙에 맞지 않아 빼고 불러왔습니다. 원래 저장 내용은 따로 남겨 두었습니다`, 'error');
  else if (fishing.loadProblem) ui.toast(fishing.loadProblem, 'error');
  else if (gathering.loadProblem) ui.toast(gathering.loadProblem, 'error');

  // 같은 쉼터의 친구가 마을 바깥에 있으면 걷는 모습과 이름표를 보인다(src/village-friends.js).
  // 기억하는 쉼터가 없으면 Firebase 를 불러오지 않는다. 남의 집을 구경하거나 집을 바꾸는 중에는 켜지 않는다.
  // 집 저장과 낚시·채집·음악 기록은 넘기지 않는다(저장소는 기억하는 쉼터를 읽는 데만 쓴다)
  const villageFriends = guest || switchingHouse ? null : mountVillageFriends({
    view, store, assets, character, storage, calm, tags: document.getElementById('friend-tags'),
    canShow: () => !switchingHouse, leading: () => !!input?.leading, notify: (message) => ui.toast(message), standing,
  });

  frogs = createPondFrogs({ view, character, fishing, calm, sound: (name, options) => audio.play(name, options) });
  squirrels = createForestSquirrels({ view, character, calm });
  trailCritters = createTrailCritters({ view, character, calm });
  flock = createFlock({ view, character, calm });
  puddles = createPuddles({ view, character, calm });
  // 거둘 것이 있는 곳. 마을 안내가 적고, 마을에 돌아왔을 때 한 번 알린다(하루에 한 번. 섬이나 숲을 다녀올 때마다 되풀이하지 않고, 탭을 열어 둔 채 다음 날 돌아와도 알린다)
  const ripeAt=(id)=>guest?0:(id==='farm'?farm?.ripe:id==='orchard'?care?.ripe:0)||0;
  function tellRipe(){
    const places=[['farm','밭'],['orchard','농원']].filter(([id])=>ripeAt(id)&&(id==='farm'||Object.keys(care.store.state.got||{}).length)).map(([,name])=>name);
    if(!places.length)return;
    try{const day=kstDay(new Date());if(window.sessionStorage.getItem('maeul:told-ripe')===day)return;window.sessionStorage.setItem('maeul:told-ripe',day);}catch{/* 적지 못하면 그대로 알린다 */}
    ui.toastNext(`${places.join('과 ')}에 거둘 것이 있습니다`);
  }
  life=createVillageLife({character,view,input,ui,travel,fishing,gathering,storage,saveNow,guest,calm,goMusic:toMusic,haptics,sound:(name,options)=>audio.play(name,options),
    canUse:()=>!guest&&!switchingHouse&&!busy&&!trail.fading,farmGuide:()=>farm?.guideChoice(),farmStill:(choice)=>!!farm?.guideStill(choice),farmFocus:()=>!!farm?.focused,ripe:ripeAt,farmGoods:()=>farm?.goods||null,careGoods:()=>care?.goods||null,isleGoods:()=>dock?.goods||null,woodGoods:()=>thicket?.goods||null,neighbor:()=>farm?.focused&&farm.selected!==null?null:neighbors?.near||null,market:()=>market,festival:()=>festival,keepsake:()=>year?.choice(),thumb:thumbs.want});
  // 초원의 밭(11단계, 2026-12-16 사용자 결정). 기록은 집·낚시·채집 기록과 따로 이 브라우저에 둔다(maeul:farming)
  const farmArt=createFarmView(view.outside,calm);
  view.onSeason((season)=>farmArt.setSeason(season)); // 눈 위에서도 씨앗 주머니의 고리가 보이게(src/season.js seasonMark)
  farm=createFarming({character,view,input,ui,art:farmArt,storage,fishing,guest,haptics,sound:(name,options)=>audio.play(name,options),
    canUse:()=>!guest&&!switchingHouse&&!busy&&!trail.fading,hunting:()=>!!life?.hunting});
  if(!guest)view.addLifeTargets(farmArt.targets);
  if(farm.loadProblem)ui.toast(farm.loadProblem,'error');
  // 농원(16단계, src/care-play.js). 기록은 다른 생활의 기록과 따로 이 브라우저에 둔다(maeul:care)
  const careArt=createCareView(view.outside,calm);view.onSeason((season)=>careArt.setSeason(season));
  care=createCare({character,view,input,ui,art:careArt,storage,guest,calm,haptics,tones:SHEEP_TONES,sound:(name,options)=>audio.play(name,options),panel:(...a)=>life.panel?.(...a)||null,closePanel:()=>life.closePanel?.(),
    canUse:()=>!guest&&!switchingHouse&&!busy&&!trail.fading,idle:()=>fishing.phase==='idle'});
  if(!guest)view.addLifeTargets(careArt.targets);
  if(care.loadProblem)ui.toast(care.loadProblem,'error');
  fishingUI.setTab('farm',(body)=>{farm.bookTab(body);care.bookTab(body);}); // 수첩의 농사 칸. 농원에서 거둔 것을 아래에 이어 적는다
  care.subscribe(()=>fishingUI.refresh('farm'));
  farm.subscribe(()=>fishingUI.refresh('farm'));
  // 바닷가의 나루와 돌단(17단계, src/dock-play.js). 조개섬은 다른 화면(island.html)이고 기록(maeul:isle)을 함께 쓴다. 집을 저장하지 못하면 떠나지 않는다
  const dockArt=createDockView(view.outside,calm);view.onSeason((season)=>dockArt.setSeason(season));
  dock=createDock({character,view,input,ui,art:dockArt,storage,guest,haptics,sound:(name,options)=>audio.play(name,options),
    canUse:()=>!switchingHouse&&!busy&&!trail.fading,idle:()=>fishing.phase==='idle',sail:()=>leaveTo('./island.html')});
  if(!guest)view.addLifeTargets(dockArt.targets);
  if(dock.loadProblem)ui.toast(dock.loadProblem,'error');
  // 숲 공터의 어귀(18단계, src/thicket-play.js). 그늘숲은 다른 화면(wood.html)이고 기록(maeul:wood)을 함께 쓴다
  const thicketArt=createThicketView(view.outside,calm);view.onSeason((season)=>thicketArt.setSeason(season));
  thicket=createThicket({character,view,input,ui,art:thicketArt,storage,guest,canUse:()=>!switchingHouse&&!busy&&!trail.fading,idle:()=>fishing.phase==='idle',enter:()=>leaveTo('./wood.html')});
  // 초원 북쪽 끝의 어귀(2026-12-26, src/deepwood-play.js). 깊은 숲은 다른 화면(hunt.html)이고 기록(maeul:hunt)을 함께 쓴다
  const deepArt=createDeepwoodView(view.outside,calm);view.onSeason((season)=>deepArt.setSeason(season));
  deepwood=createDeepwood({character,view,input,ui,art:deepArt,storage,guest,canUse:()=>!switchingHouse&&!busy&&!trail.fading,idle:()=>fishing.phase==='idle',enter:()=>leaveTo('./hunt.html')});
  if(!guest)view.addLifeTargets([thicketArt.target,deepArt.target]);
  // 숲길 끝의 쉼터 집. 문 앞에 서면 다른 어귀와 같은 단추가 나온다(집을 눌러 걸어가는 것은 walkToShelter 가 그대로 맡는다)
  if(!guest)shelterDoor=createEntrance({place:{x:SHELTER_HOUSE.x+SHELTER_HOUSE.w/2,z:SHELTER_HOUSE.z,stand:SHELTER_HOUSE.door},name:'shelter',label:'쉼터로',note:'친구와 함께 씁니다',character,view,input,ui,art:{select(){},update(){}},canUse:()=>!switchingHouse&&!busy&&!trail.fading,idle:()=>fishing.phase==='idle'&&!travel.pending,enter:()=>toShelter('forest')});
  gateLights=createGateLights(view.outside,calm); // 드나드는 곳마다 같은 등불 한 쌍(src/gates.js)
  if(thicket.loadProblem)ui.toast(thicket.loadProblem,'error');
  if(deepwood.loadProblem)ui.toast(deepwood.loadProblem,'error');
  fishingUI.setTab('gather',(body)=>{dock.bookTab(body);thicket.bookTab(body);deepwood.bookTab(body);}); // 수첩의 채집 칸 아래
  // 느티 장터(15단계, src/market-play.js). 판 것과 산 것은 농사·채집 기록에 적는다. 구경하는 동안에는 열지 않는다
  if(!guest&&life.panel)market=createMarket({saveNow,store,farm,gathering,fishing,care,dock,thicket,deepwood,ui,panel:life.panel,thumb:thumbs.want,haptics,sound:(name,options)=>audio.play(name,options),
    canUse:()=>!switchingHouse&&!busy&&!trail.fading&&character.place==='yard',atStall:()=>nearFacility('market',character.pos)});
  // 꾸미기 목록의 만든 것 칸에 남은 수를 보인다. 집이 바뀌거나 더 만들면 고친다
  const showMade=()=>ui.setMade(madeCounts(store.state,farmRecord(),careRecord(),isleRecord(),woodRecord()));
  store.subscribe(showMade);for(const made of [farm,care,dock,thicket])made.subscribe(()=>{showMade();input.refreshCounts();});showMade();
  fishingUI.setInsectTab((body) => life.bookTab(body)); // 수첩의 곤충 칸(2026-12-16)
  // 수첩의 발자취 칸(2026-12-23): 열 때마다 저장된 기록들을 읽기만 해서 모아 보인다(읽지 못한 것은 그렇다고 알린다. footprints.js readFootprintRecords).
  // 저장소가 없거나 읽지 못한 것은 이 화면이 들고 있는 기록을 쓴다. 구경하는 동안에도 내 기록을 보인다(구경용 life 에는 book 이 없다)
  const footprintRecords = () => readFootprintRecords(storage, { fish: fishing?.store?.state, gather: gathering?.store?.state, insects: life?.book, farm: farm?.store?.state, care: care?.store?.state, isle: dock?.store?.state, wood: thicket?.state, hunt: deepwood?.state, fest: festival?.store?.state });
  fishingUI.setTab('prints', (body) => {
    const search = window.location.search;
    const { records, problems } = footprintRecords();
    const seasons = readSeasonRecord(storage, seasonBook.state);
    drawFootprints(body, records, { phase: phaseNow(search), weather: weatherNow(search), wet: wetNow(search), season: seasonInfoNow(search), seasons: seasons.book, seasonProblem: seasons.problem }, problems);
    festival?.bookTab(body);
    year?.bookTab(body, () => fishingUI.close());
  });
  // 마을 주민 셋(15단계, src/neighbors-play.js). 이야기한 기록은 maeul:neighbors, 건넨 것은 농사·채집 기록에 적는다
  neighbors = createNeighbors({ character, view, store, outThen: (then) => travel.outThen(then), assets, ui, life, farm, gathering, fishing, care, dock, thicket, deepwood, storage, market: () => market, guest, haptics, sound: (name, options) => audio.play(name, options),
    // 아직 가 보지 않은 곳. 주민이 한 곳씩 일러 준다(neighbor-talk.js inviteLine)
    unseen: () => { const none = (map) => !Object.keys(map || {}).length, m = market; return { orchard: none(care?.store?.state?.got), isle: none(dock?.store?.state?.found), wood: none(thicket?.state?.met), deepwood: none(deepwood?.state?.caught) && none(deepwood?.state?.seen), market: !!m && !m.used, stage: !festival?.used }; },
    tags: document.getElementById('friend-tags'), canUse: () => !switchingHouse && !busy && !trail.fading,
    // 찾아가기를 시작할 때는 마을 안내와 같이 하던 것을 내려놓고, 닿았을 때 다른 것을 하고 있으면 이야기를 열지 않는다
    begin: () => { travel.cancel(); fishing.cancel(); input.setMode('walk'); },
    idle: () => input.state.mode === 'walk' && fishing.phase === 'idle' && !document.querySelector('dialog[open], .share-layer:not([hidden]), .online-layer:not([hidden])'),
    songs: () => Object.keys(readMusic(JSON.parse(storage.getItem(MUSIC_KEY))).songs).length > 0 });
  fishingUI.setTab('people', (body) => neighbors.bookTab(body, () => fishingUI.close()));
  neighbors.subscribe(() => fishingUI.refresh('people'));
  // 계절 잔치(19단계, src/festival-play.js). 연주대에서 연다. 기록은 이 브라우저에만 따로 둔다(maeul:festival)
  festival = createFestival({ character, view, life, neighbors: () => neighbors, ui, art: createFestivalView(view.outside, calm), storage, guest, calm, haptics, sound: (name, options) => audio.play(name, options),
    muted: () => audio.muted, canUse: () => !switchingHouse && !busy && !trail.fading && character.place === 'yard' });
  // 한 해 돌아보기(21단계, src/year-play.js). 광장의 돌등이나 수첩의 발자취 칸에서 연다. 적는 것은 돌아본 해뿐이다(maeul:year)
  year = createYear({ character, view, life, neighbors: () => neighbors, ui, art: createYearView(view.outside, calm), shelf: createShelf(thumbs.want), records: () => footprintRecords().records, unread: () => footprintRecords().problems.length > 0 || !!readSeasonRecord(storage, seasonBook.state).problem, seasonBook: () => readSeasonRecord(storage, seasonBook.state).book, storage, guest, calm, haptics, sound: (name, options) => audio.play(name, options),
    muted: () => audio.muted, canUse: () => !switchingHouse && !busy && !trail.fading, fade: (on) => canvas.classList.toggle('fading', on),
    walk: () => input.setMode('walk'), keep: () => { const dir = trail.on ? trail.dir : null; return () => { trail.back = trail.on ? null : dir; }; } }); // 숲길에서 열었으면 보던 쪽으로 돌아온다
  let commonsClock = 0, commonsArea = null;
  const commonsTold = {};
  let last = performance.now();
  let wasSeated = null;
  let forestCheckTime = 0;
  let forestCurrentDay = koreaDay();
  let forestSite = todaysDiscoverySite();
  let forestCueTime = 3.5; // 처음 단서는 3초쯤 뒤에
  // 단추와 창을 캔버스에 그린다. 이름표는 걷는 동안 늘 움직이므로 따로 두어 나머지를 다시 그리지 않게 한다
  const byId = (id) => document.getElementById(id);
  const plainScreen = () => { document.body.classList.remove('canvas-ui'); for (const c of [screenCanvas, topCanvas, tagCanvas]) c?.stop(); for (const id of ['ui-canvas', 'top-canvas', 'tag-canvas']) byId(id).hidden = true; };
  // 위쪽 한 줄은 따로 그린다(그 아래 캔버스). 그래야 놀 때 단추를 그리는 캔버스가 아래쪽 몇 줄 높이만 갖는다. 메뉴를 펼치면 다른 것 위에 떠야 하므로 함께 그린다
  const TOP = '.top, .fps-chip', topApart = () => byId('menu').hidden;
  const TOAST_OVER = '.share-layer:not([hidden]), .online-layer:not([hidden]), .catch-card:not([hidden]), [data-panel=neighbor][open]', toastOver = () => !byId('toast').hidden && !!document.querySelector(TOAST_OVER); // 창이 열려 있으면 알림을 창 뒤의 어둠 위에 그린다
  const screenCanvas = createCanvasUI({ onFail: plainScreen, canvas: byId('ui-canvas'), fit: true, skip: () => [topApart() && TOP, toastOver() && '#toast'].filter(Boolean).join(', '), roots: () => [document.querySelector('.overlay'), byId('share-layer'), byId('fish-layer'), byId('online-layer'), byId('account-home-layer'), byId('keep-layer'), byId('wreath-layer'), byId('village-life-panel'), ...(toastOver() ? [byId('toast')] : []), askRoot()] });
  const topCanvas = screenCanvas && createCanvasUI({ onFail: plainScreen, canvas: byId('top-canvas'), fit: true, roots: () => (topApart() ? [document.querySelector('.top'), byId('fps-chip')] : []) });
  const tagCanvas = screenCanvas && createTagsUI({ onFail: plainScreen, host: byId('tag-canvas'), box: () => byId('friend-tags') });
  if (screenCanvas) document.body.classList.add('canvas-ui');
  const warmUp = createWarmUp(view, { makes: life?.warm }); // 처음 누를 때와 처음 보는 곳에서 끊기지 않게 조금씩 미리 해 둔다
  function frame(now) {
    fpsMeter.tick(now);
    // 첫 화면은 last 가 그 화면의 시각보다 늦게 잡혀 음수가 될 수 있다(화면 시계가 -0.3초에서 시작했다). 0 아래로 내리지 않는다
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!year?.playing) input.update(dt); // 누른 채 끌면 따라 걷는다
    const dir = year?.playing ? null : input.moveDirection(); // 한 해를 돌아보는 동안에는 눌린 채인 방향 키로 걷지 않는다
    if (dir) { pending = null; fishing.cancel(); } // 방향 키로 걸으면 낚시를 그만둔다
    character.update(dt, dir);
    fishing.update(dt);
    // 숲의 주울 거리: 가까이 가면 줍는다(4단계 채집). 오늘의 발견(금빛 고리)은 주울 때 발견하는 순간의 연출이 난다
    if (!year?.playing) gathering.update(dt); // 한 해를 돌아보며 옮겨 다니는 동안에는 줍지 않는다
    forestCheckTime += dt;
    if (forestCheckTime >= 5) {
      forestCheckTime = 0;
      const nextDay = koreaDay();
      if (nextDay !== forestCurrentDay) { forestCurrentDay = nextDay; forestSite = todaysDiscoverySite(); }
    }
    // 오늘의 발견을 아직 찾지 못했으면 가끔 바람에 날린 잎이 숲 쪽으로 흘러간다 (1-10, 움직이는 것으로 길 안내).
    // 낚시하는 동안, 꾸미는 동안, 앉아 있을 때는 내지 않는다
    forestCueTime += dt;
    if (forestCueTime >= 6.5) {
      forestCueTime = 0;
      if (character.place === 'yard' && !busy && !trail.on && !gathering.pickedToday(SPECIAL_ID) && fishing.phase === 'idle' &&
          input.state.mode === 'walk' && !character.seated) {
        view.forest.cue(forestCue(character.pos, forestSite, houseRect(store.state.house.level)));
      }
    }
    // 광장과 초원(10단계)에 들어서면 곳 이름을 잠깐 알린다. 구경 중이거나 낚시·꾸미기 중에는 알리지 않는다.
    // 같은 곳은 한 번 알린 뒤 1분 안에는 다시 알리지 않는다
    commonsClock += dt;
    ui.setArea(character.place === 'yard' ? AREA_LABELS[areaAt(character.pos.x, character.pos.z)] ?? null : null); // 있는 곳 버튼의 이름(꾸미기 중에도)
    if (character.place === 'yard' && !busy && !guest && !year?.playing && input.state.mode === 'walk' && fishing.phase === 'idle') {
      const area = areaAt(character.pos.x, character.pos.z);
      if (area !== commonsArea) {
        commonsArea = area;
        if (area && commonsClock - (commonsTold[area] ?? -Infinity) > 60) { commonsTold[area] = commonsClock; ui.toast(AREA_LABELS[area] + '에 왔습니다'); }
      }
    }
    // 앉거나 일어나면 안내를 바꾼다
    const seated = character.seated?.id ?? null;
    if (seated !== wasSeated) { wasSeated = seated; input.syncUI(); if (seated) audio.play('sit'); }
    if (!busy) {
      if (character.place === 'yard') {
        view.setCloseUp(fishing.focus()); // 낚시하는 동안은 물가와 찌 사이를 가까이 본다
        // 찌, 캐릭터 몸, 가까이 있는 오늘의 발견물이 나뭇잎에 가리면 그 나무를 비친다.
        // 2026-11-24: 카메라를 돌리면 숲 앞쪽 나무가 캐릭터와 발견물을 함께 가렸다(PR #37 검토)
        const watch = pondView.watchPoints, casting = watch.length > 0;
        watch.push({ x: character.pos.x, y: 0.8, z: character.pos.z }, { x: character.pos.x, y: 1.4, z: character.pos.z });
        // 가까이 있는 주울 거리(오늘의 발견과 땅의 것)도 나뭇잎에 가리면 비친다
        for (const f of gathering.left) {
          if (Math.hypot(character.pos.x - f.x, character.pos.z - f.z) > 7) continue;
          if (f.special) watch.push({ x: f.x, y: 0.85, z: f.z }, { x: f.x, y: 0.3, z: f.z });
          else watch.push({ x: f.x, y: 0.2, z: f.z });
        }
        view.setWatch(watch, casting);
        view.setFocus(character.pos.x, character.pos.z);
        if (Math.hypot(character.pos.x - SHELTER_HOUSE.door.x, character.pos.z - SHELTER_HOUSE.door.z) < 7) houseHint();
        // 문 앞에서 집 쪽으로 걷거나, 집을 눌러 문 앞에 닿으면 들어간다
        if (character.atHouseDoor() && ((dir && dir.z < -0.3) || pending === 'door')) go('main');
        // 쉼터 집을 눌러 문 앞에 닿으면 쉼터로 간다. 걷기 화면일 때만 간다(꾸미기로 바꾸면 그만둔다)
        if (pending === 'shelter' && !character.walking) {
          pending = null;
          if (input.state.mode === 'walk' && atShelterDoor()) toShelter('forest');
        }
      } else if (character.atRoomExit() || (pending === 'door' && !character.walking)) go('yard');
      if (pending && !character.walking) pending = null;
    }
    life?.update(dt);
    frogs?.update(dt);
    squirrels?.update(dt);
    trailCritters?.update(dt);
    flock?.update(dt);
    puddles?.update(dt);
    farm?.update(dt); care?.update(dt); dock?.update(dt); thicket?.update(dt); deepwood?.update(dt); shelterDoor?.update(dt); gateLights?.update(performance.now() / 1000, character.place === 'yard' ? character.pos : null, gateSight(view));
    neighbors?.update(dt); festival?.update(dt); year?.update(dt);
    trailFrame();
    view.update(dt, character.pos);
    villageFriends?.update(dt); // 카메라가 자리를 잡은 뒤에 이름표를 놓는다
    neighbors?.placeTags?.();
    tagCanvas?.update(); topCanvas?.update(); screenCanvas?.update();
    thumbs.update(dt, input.state.mode === 'build' || wreathUI.isOpen);
    warmUp.step();
    if (firstHint && ++frames > 2) { // 첫 화면은 그리라고 맡긴 뒤에도 한참 걸려 나온다. 그 화면이 실제로 나온 다음에 알려야 읽을 시간이 줄지 않는다
      const news = keepUndone ? '마을을 바꾸다 끊겨 바꾸기 전으로 돌려놓았어요' : keepUI?.told;
      // 기록을 읽지 못했다는 말 등이 떠 있으면 그것이 지나간 뒤에 알린다. 첫 안내는 다음에 열 때 한다
      if (news) ui.toastNext(news); else firstHint();
      firstHint = null; firstDrawn = true;
      // 열 때 맞은 새 계절. 첫 안내나 오류 알림이 떠 있으면 그것이 지나간 뒤에 알린다
      if (seasonNews) { const text = seasonNews; seasonNews = null; ui.toastNext(text); }
      tellRipe();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 열어 둔 화면에 새 판이 도착해도 꾸민 집을 잃지 않게 한다
  window.claude?.hot?.snapshot?.(() => guest || switchingHouse ? {} : ({ state: store.state, place: character.place, pos: { ...standing() }, mode: input.state.mode }));
  window.__game = { get flock() { return flock; }, warmUp, canvases: { screen: screenCanvas, top: topCanvas, tags: tagCanvas }, get festival() { return festival; }, get year() { return year; }, get dock() { return dock; }, get thicket() { return thicket; }, get deepwood() { return deepwood; }, get gateLights() { return gateLights; }, get market() { return market; }, areaAt, store, view, character, input, history, saveNow, travel, fishing, gathering, haptics, wreathUI, hintMemory, fishingUI, ui, pondWatch: () => pondView.watchPoints, pondShore: () => pondView.shorePlants, pondSeason: () => pondView.season, trail, trailMusic, audio, fpsMeter, villageFriends, life, frogs, squirrels, trailCritters, puddles, farm, farmArt, care, careArt, neighbors };
  window.__ready = true;
}

// 비동기 초기화 실패는 import()의 catch로 전달되지 않을 수 있다. 무한 로딩 대신 재시도 가능한 화면을 보인다.
function reportStartupError(error) {
  console.error('마을 초기화 실패',error);
  const panel=document.getElementById('loading');
  if(!panel)return;
  panel.hidden=false;
  panel.textContent='마을을 불러오지 못했습니다.';
  const retry=document.createElement('button');retry.type='button';retry.textContent='다시 시작';
  retry.style.cssText='display:block;margin:18px auto;padding:12px 20px;border-radius:12px;pointer-events:auto;';
  retry.addEventListener('click',()=>window.location.reload());panel.append(retry);
}
function startSafely(saved){return start(saved).catch(reportStartupError);}
if (window.claude?.hot?.ready) window.claude.hot.ready(startSafely);
else startSafely(window.claude?.hot?.data ?? {});
