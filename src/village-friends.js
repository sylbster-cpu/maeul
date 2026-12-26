// 마을에서 같은 쉼터의 친구 보이기 (2026-12-07 사용자 결정 "모든 곳에서").
// 같은 쉼터의 회원이 마을 바깥(마당, 숲, 연못, 바닷가, 숲길)에 있으면 서로의 걷는 모습과 이름표가 보인다.
// 방 안은 사람마다 다른 곳이라 넣지 않는다. 방에 들어가면 자리를 비운 것으로 알린다.
// 마을에서는 걷는 모습만 주고받는다. 말, 손인사, 박수, 앉기는 쉼터에서만 한다.
//
// 언제 켜지는가: 이 브라우저가 기억하는 쉼터가 있고(shelter-memory.js), 그 계정의 구글 로그인이 살아 있고,
// 그 쉼터의 회원일 때만. 기억하는 쉼터가 없으면 Firebase 를 불러오지 않는다(쉼터를 쓰지 않는 사람의 마을은 예전 그대로다).
// 켜지 못하면(연결 실패, 로그인 없음, 규칙 거절) 소리 없이 혼자 걷는다. 마을의 다른 것은 건드리지 않는다.
//
// 서버 사용을 아끼는 것: 눌러서 걷기 시작할 때 한 번, 멈춘 자리가 다를 때 한 번, 20초 생존 신호만 보낸다(쉼터와 같다).
// 같은 곳에 친구가 보이지 않는 동안은 걸음을 보내지 않는다(shelter-together.js 의 sparse). 화면을 숨기면 자리를 비운다.
//
// 마당은 사람마다 집 크기와 놓인 물건이 다르다. 친구는 자기 화면의 길로 걷고, 내 화면에서는 내 마당 기준으로 길을 다시 찾는다.
// 내 마당에서 닿지 못하는 자리면 가장 가까운 데까지만 간다.
//
// 집 저장, 낚시·채집·음악 기록을 읽거나 바꾸지 않는다. 쉼터 서버에는 자리 문서만 쓴다.
import { createCharacter } from './character.js';
import { createTogether } from './shelter-together.js';
import { point } from './shelter-presence.js';
import { MARKS, MARK_LABELS, memberMark } from './shelter-state.js';
import { rememberedShelters } from './shelter-memory.js';
import { createMemberLookup } from './village-members.js';

// 표식마다 옷 색(쉼터 화면 shelter-view.js 의 것과 같다)
const FRIEND_COATS = { tree: 0x6fae5c, wind: 0x5fb4dc, star: 0xf2cf4a, moon: 0x9a8fd8 };
const POP_TIME = 0.35; // 나타나고 사라지는 데 걸리는 시간(초)
const IDLE_CHECK = 3; // 길 찾기 없이 움직였을 때(방향 키) 멈춘 자리를 이 간격으로 살핀다(초)
const hasFinal = (word) => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code <= 11171 && code % 28 !== 0; };
const subject = (word) => word + (hasFinal(word) ? '이' : '가');
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// view: 마을 화면(view.js), character: 내 캐릭터, storage: 기기 저장소(기억하는 쉼터를 읽기만 한다)
// tags: 이름표를 넣을 요소, canShow: 지금 내가 마을 바깥에 있는 것으로 보여도 되는가, notify: 한 줄 알림
// connect: 쉼터 연결을 주는 함수(시험에서 바꾼다)
export function mountVillageFriends({ view, store, assets, character, storage, tags = null, canShow = () => true, notify = () => {},
  connect = () => import('./shelter-online.js').then((m) => m.getShelterConnection()),
  now = () => performance.now(), calm = false, leading = () => false, // leading: 누른 채 끌어 걷는 중인가(src/lead.js)
  standing = () => character.pos /* standing: 친구에게 알리는 내 자리(한 해를 돌아보는 동안에는 시작한 자리) */ }) {
  const friends = new Map(); // 표식 → { character, tag, shown, target, pop }
  let together = null, phase = 'off', reason = '', mark = null, members = {}, roomId = null;
  let service = null, lookup = null, startedAt = 0, started = false;
  const LEAD_TELL = 2.5; // 끌어서 걷는 동안 가는 곳을 알리는 사이(초)
  let told = 0;
  let lastDest = null, idle = 0, visible = null, closed = false, leaving = false;

  function friendOf(m) {
    let f = friends.get(m);
    if (!f && MARKS.includes(m)) {
      // 마당 장면(view.outside)에 넣어, 방에 들어가면 마당과 함께 보이지 않게 한다. 그림자와 발밑 먼지는 내 캐릭터와 같다
      const c = createCharacter({ view: { scene: view.outside, trackShadow: view.trackShadow, fx: view.fx }, store, assets,
        start: { x: character.pos.x, z: character.pos.z }, place: 'yard', coat: FRIEND_COATS[m], rodHands: false });
      c.figure.visible = false;
      let tag = null;
      if (tags) {
        tag = document.createElement('span'); tag.className = 'friend-tag'; tag.dataset.mark = m;
        tag.textContent = MARK_LABELS[m]; tag.hidden = true; tags.append(tag);
      }
      f = { character: c, tag, shown: false, target: null, pop: 0 };
      friends.set(m, f);
    }
    return f;
  }
  const outdoors = () => character.place === 'yard';
  function placeTag(f) {
    if (!f.tag) return;
    const on = f.shown && outdoors();
    if (f.tag.hidden !== !on) f.tag.hidden = !on;
    if (!on) return;
    const c = f.character, p = view.screenPoint(c.pos.x, c.pos.z, c.figure.position.y + 2.3);
    const box = tags.getBoundingClientRect();
    f.tag.style.transform = `translate(${(p.x - box.left).toFixed(1)}px,${(p.y - box.top).toFixed(1)}px) translate(-50%,-100%)`;
  }
  function show(m, at) {
    const f = friendOf(m); if (!f) return;
    f.character.teleport(at.x, at.z); f.target = { x: at.x, z: at.z };
    if (!f.shown) f.pop = calm ? 1 : 0;
    f.shown = true; f.character.figure.visible = true;
    placeTag(f);
  }
  // 친구가 알린 목적지까지 내 마당에서 길을 다시 찾아 걷게 한다(쉼터 화면의 moveFriend 와 같다)
  function move(m, { snap = null, to, moved = true }) {
    const f = friends.get(m); if (!f?.shown) return;
    const c = f.character;
    if (snap) c.teleport(snap.x, snap.z);
    f.target = { x: to.x, z: to.z };
    if (!moved && c.walking) return;
    if (apart(c.pos, to) > 0.2) c.goTo(to.x, to.z);
    else if (c.walking) c.stop();
  }
  function hide(m) {
    const f = friends.get(m); if (!f?.shown) return;
    f.shown = false; f.target = null; f.character.stop();
    if (calm) f.pop = 0;
    placeTag(f);
  }
  function hideAll() { for (const m of friends.keys()) hide(m); }

  // 내가 지금 마을 바깥에 보이는가. 화면이 숨었거나, 방 안이거나, 남의 집을 구경하는 중이면 자리를 비운다
  const showing = () => !closed && !leaving && !document.hidden && outdoors() && canShow();
  function syncVisible() {
    if (!together) return;
    const next = showing();
    // 방 안에서 화면을 열었으면 마당으로 처음 나올 때 시작한다. 방 안의 좌표로 "와 있다"고 알리지 않고, 그동안은 듣지도 않는다
    // (2026-12-07 자체 검토: 방에서 시작하면 친구 화면에 엉뚱한 자리로 잠깐 나타났다 사라지고 "왔습니다" 알림이 떴다)
    if (!started) {
      if (!next) return;
      started = true; visible = true; startedAt = now(); lastDest = null; idle = 0;
      together.start();
      return;
    }
    if (next === visible) return;
    visible = next; lastDest = null; idle = 0;
    together.setVisible(next);
  }
  const position = () => point(standing().x, standing().z, 'village');

  // 모르는 회원의 글이 보이면(내가 마을을 연 뒤에 쉼터에 들어온 친구) 회원을 다시 읽는다.
  // 언제 얼마나 읽는지는 village-members.js 가 정한다(1분에 한 번까지, 실패하면 다음에 다시, 나간 회원의 문서로는 몇 번만)
  function noteStrangers(docs) {
    const reading = lookup?.note(docs, members, mark);
    if (!reading) return;
    reading.then((shelter) => {
      if (!shelter || closed || memberMark(shelter, service.uid) !== mark) return;
      members = shelter.members; together?.refresh();
    });
  }

  async function start() {
    const remembered = rememberedShelters(storage);
    if (!remembered.length) { phase = 'none'; reason = '기억하는 쉼터가 없습니다'; return; }
    phase = 'connecting';
    try {
      const connection = await connect();
      if (closed) return;
      const account = connection.account();
      const room = account.google && account.uid ? remembered.find((r) => r.uid === account.uid) : null;
      if (!room) { phase = 'none'; reason = account.google ? '이 계정이 기억하는 쉼터가 없습니다' : '구글 로그인이 없습니다'; return; }
      service = connection.service();
      const shelter = await service.get(room.id);
      if (closed) return;
      mark = memberMark(shelter, account.uid);
      if (!mark) { phase = 'none'; reason = '쉼터의 회원이 아닙니다'; return; }
      members = shelter.members; roomId = room.id;
      lookup = createMemberLookup({ read: () => service.get(roomId), now, since: now() });
      const source = connection.presence().source(room.id, mark);
      together = createTogether({ uid: account.uid, mark, place: 'village', sparse: true,
        source: { watch: (onDocs, onError) => source.watch((docs) => { noteStrangers(docs); onDocs(docs); }, onError), write: (doc) => source.write(doc) },
        members: () => members, position, walking: () => character.walking,
        destination: () => { const d = character.destination; return d ? point(d.x, d.z, 'village') : null; },
        friendPosition: (m) => { const f = friends.get(m); return f?.shown ? { x: f.character.pos.x, z: f.character.pos.z } : null; },
        onStatus(status) {
          if (status.available) return;
          // 읽기나 쓰기가 거절됐다(운영 규칙이 아직 없거나 회원에서 빠짐). 혼자 걷는다
          phase = 'none'; reason = '친구 보기를 켜지 못했습니다'; hideAll();
        },
        onFriend(m, step) {
          if (step.action === 'appear') {
            show(m, step.at);
            // 내가 올 때 이미 와 있던 친구는 알리지 않는다. 나중에 온 친구만 알린다
            if (now() - startedAt > 4000 && showing()) notify(subject(MARK_LABELS[m]) + ' 마을에 왔습니다');
          } else if (step.action === 'update') move(m, step);
          else if (step.action === 'leave') hide(m);
        } });
      phase = 'on'; reason = '';
      syncVisible();
    } catch (error) {
      phase = 'none'; reason = error?.message || '쉼터에 연결하지 못했습니다';
    }
  }
  const onVisibility = () => syncVisible();
  // 화면을 떠날 때(쉼터로 가기, 새로 고침) 자리를 비웠다고 알린다. 닫지는 않는다:
  // 뒤로 가기로 이 화면이 그대로 되살아나면(pageshow) 다시 와 있다고 알려야 한다
  const onHide = () => { leaving = true; syncVisible(); };
  const onShow = () => { leaving = false; syncVisible(); };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', onShow);
  const ready = start();

  return {
    ready,
    get phase() { return phase; },
    get reason() { return reason; },
    get mark() { return mark; },
    get together() { return together; },
    get present() { return together?.present ?? []; },
    // 자동 시험이 읽는다
    get friends() {
      return [...friends.entries()].map(([m, f]) => ({ mark: m, shown: f.shown, walking: f.character.walking, pop: f.pop,
        pos: { x: f.character.pos.x, z: f.character.pos.z }, target: f.target, visible: f.character.figure.visible,
        tag: f.tag ? { hidden: f.tag.hidden, text: f.tag.textContent } : null }));
    },
    // 화면마다 부른다. 내 걸음을 알리고 친구를 걷게 한다
    update(dt) {
      if (closed) return;
      if (together) {
        syncVisible();
        if (visible) {
          const dest = character.walking ? character.destination : null;
          if (dest) {
            // 눌러서 걷기 시작했거나 가는 곳이 바뀌었다
            // 끌어서 따라 걷는 동안에는 가는 곳이 화면마다 바뀐다. 드물게 알린다(서버 쓰기가 늘지 않게)
            told += dt;
            if (!lastDest || (apart(dest, lastDest) > 0.05 && (!leading() || told >= LEAD_TELL))) { told = 0; lastDest = { x: dest.x, z: dest.z }; together.walk(point(dest.x, dest.z, 'village')); }
            idle = 0;
          } else if (lastDest && leading() && told < LEAD_TELL) told += dt; // 끄는 동안 잠깐 선 것은 드물게 알린다
          else if (lastDest) { lastDest = null; idle = 0; together.settle(); } // 멈췄다
          else { idle += dt; if (idle >= IDLE_CHECK) { idle = 0; together.settle(); } }
        }
      }
      for (const f of friends.values()) {
        const c = f.character;
        if (!f.shown && f.pop <= 0) { c.figure.visible = false; continue; }
        c.update(dt, null);
        f.pop = Math.max(0, Math.min(1, f.pop + (f.shown ? dt : -dt) / POP_TIME));
        c.figure.scale.setScalar(Math.max(0.001, f.pop * f.pop * (3 - 2 * f.pop)));
        placeTag(f);
      }
    },
    close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
      together?.close(); hideAll();
    },
  };
}
