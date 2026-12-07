// 함께 걷기 진행기. 내 자리를 보내고 친구의 자리를 받아 화면에 알린다. three.js 와 Firebase 를 직접 부르지 않는다.
// source 는 { watch(받는 함수, 실패 함수) → 그만두는 함수, write(자리 문서) → Promise } 이다
// (실제 서버는 shelter-presence-service.js, 조작 체험은 shelter-preview.js 의 흉내 친구).
import { createPresence, readPresence, validate, apply, newSession, createClock, isFresh, friendStep, ownerOf, distance,
  HEARTBEAT_MS, SEND_GAP_MS, SETTLE_DISTANCE, SAY_KEEP_MS } from './shelter-presence.js';
import { MARKS } from './shelter-state.js';

const SWEEP_MS = 5000; // 소식이 끊긴 친구를 이 간격으로 살핀다

// place: 내가 있는 곳('shelter' 또는 'village'). 같은 곳에 있는 친구만 알린다.
// sparse: 같은 곳에 친구가 보이지 않는 동안은 걸음을 보내지 않고 생존 신호만 보낸다(마을에서 쓴다. 혼자 오래 걸어도 쓰기가 늘지 않게).
//   생존 신호는 늘 가므로 서로를 발견할 수 있고, 친구가 보이면 그때의 내 자리를 바로 보낸다
export function createTogether({ uid, mark, source, members, position, walking, destination = () => null, friendPosition = () => null,
  onFriend = () => {}, onStatus = () => {}, onSay = () => {}, place = 'shelter', sparse = false, now = () => performance.now(), random = Math.random,
  timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) } }) {
  const session = newSession(random);
  const clock = createClock();
  const seen = new Map(); // 표식 → 지난번에 보인 것
  let own = null, dirty = false, inFlight = false, lastSend = -Infinity;
  let sendTimer = null, beatTimer = null, sweepTimer = null, unsubscribe = null;
  let visible = true, closed = false, available = true, latest = [];
  // 같은 계정의 다른 화면이 내 표식의 자리를 쓰기 시작하면 물러난다: 생존 신호를 멈추고 보내려던 글도 버린다.
  // 다시 걷거나 인사하면 되찾는다. 그 화면이 자리를 비웠다고 쓰거나 60초 소식이 없으면, 보이는 화면인 내가 되찾는다.
  // confirmed: 내가 쓴 것이 서버에 적힌 것을 본 뒤에야 다른 화면의 글을 "나중에 온 것"으로 본다
  // 막지 못하는 것: 닫힌 화면이 보낸 걷기 글이 뒤늦게 서버에 적히면(자리를 비웠다는 글이 아니라) 살아 있는 화면이 물러나
  // 길게는 60초 동안 친구에게 보이지 않는다. 규칙은 다른 화면(session)의 글을 받아들이므로 서버에서는 가르지 못한다
  let yielded = false, confirmed = false, other = null;
  // 말은 걸음과 달리 마지막 것만 가면 되는 것이 아니다. 앞의 말이 서버에 적힌 것을 확인하기 전에는 다음 말을 받지 않는다
  // (2026-12-06 GPT 검토: 쓰기가 1초 넘게 걸리는 동안 두 번 말하면 첫 말이 덮여 사라졌다).
  // sayWait: 서버에 적힌 것을 아직 확인하지 못한 말 { said, text }. flying: 지금 쓰고 있는 문서.
  // 적힌 것을 확인했다는 것이지 친구가 읽었다는 것은 아니다
  let sayWait = null, flying = null, sayDue = null, quietTimer = null;
  // 서버에 지금 말이 적혀 있는가(마지막으로 적힌 글에 말이 실렸는가). 말을 지우는 글이 가지 못하면 2초 뒤 다시 보낸다(두 번까지).
  // 그래도 안 되면 다음 생존 신호나 다른 글이 지운다(2026-12-06 GPT 재검토: 지우는 글만 실패하면 말이 20초 넘게 남았다)
  let wroteSay = false, quietTries = 0, retryTimer = null;
  const QUIET_RETRY_MS = 2000, QUIET_RETRIES = 2;
  const carries = (doc, wait) => !!doc && !!wait && doc.said === wait.said && doc.say === wait.text;
  // 가지 못한 말. 내 자리에 남겨 두면 다음 글에 실려 뒤늦게 가므로 지운다. 화면에는 보내지 못했다고 알린다
  function sayFailed(reason) {
    if (!sayWait) return;
    const wait = sayWait; sayWait = null;
    if (carries(own, wait)) own = apply(own, { type: 'quiet' });
    if (!closed) onSay({ ok: false, text: wait.text, reason });
  }
  // 적힌 말은 SAY_KEEP_MS 뒤에 지운다. 그사이 다른 글(걷기, 손인사)이 가도 기한은 다시 세지 않는다
  function armQuiet(wait) {
    quietTimer = stop(quietTimer);
    sayDue = now() + SAY_KEEP_MS;
    quietTimer = timers.set(() => { quietTimer = null; if (carries(own, wait)) push({ type: 'quiet' }); }, SAY_KEEP_MS);
  }

  const stop = (id) => { if (id !== null) timers.clear(id); return null; };
  const alone = () => sparse && seen.size === 0;
  function armBeat() {
    beatTimer = stop(beatTimer);
    if (closed || !available || !visible || yielded) return;
    beatTimer = timers.set(() => {
      beatTimer = null;
      // 혼자 걷는 중(sparse)에는 걸음을 보내지 않았다. 생존 신호 대신 지금 자리와 가는 곳을 적어, 나중에 온 친구가
      // 오래된 자리에서 나를 보지 않게 한다. 쓰기는 늘지 않는다(2026-12-07 GPT 검토 PR #75)
      if (alone() && own?.here && !yielded && walking()) { relocate(); dirty = true; schedule(false); return; }
      if (!settle()) push({ type: 'beat' });
    }, HEARTBEAT_MS);
  }
  function send() {
    sendTimer = null;
    if (closed || !available || yielded || !dirty) return;
    dirty = false; inFlight = true; lastSend = now();
    beatTimer = stop(beatTimer);
    // 기한이 지난 말은 어떤 글에도 싣지 않는다(물러나 있던 동안 지우는 글을 보내지 못했을 때)
    if (own.say && !sayWait && sayDue !== null && now() >= sayDue) own = apply(own, { type: 'quiet' });
    const doc = own;
    flying = doc;
    // 앞의 글이 서버에 적히기 전에는 다음 글을 보내지 않는다. 연결이 끊긴 동안 글이 쌓였다가 한꺼번에 가지 않는다
    Promise.resolve().then(() => source.write(doc)).then(() => true, (error) => {
      if (error?.code === 'permission-denied') disable(error);
      return false;
    }).then((written) => {
      inFlight = false; flying = null;
      if (written) { wroteSay = !!doc.say; quietTries = 0; retryTimer = stop(retryTimer); }
      else if (!doc.say && wroteSay && quietTries < QUIET_RETRIES && !closed && available && !yielded) {
        quietTries++; retryTimer = stop(retryTimer);
        retryTimer = timers.set(() => { retryTimer = null; if (wroteSay && !yielded) { dirty = true; schedule(false); } }, QUIET_RETRY_MS);
      }
      if (carries(doc, sayWait)) {
        if (!written) sayFailed('write');
        else { const wait = sayWait; sayWait = null; if (!closed) { armQuiet(wait); onSay({ ok: true, text: wait.text }); } }
      }
      if (closed || !available) return;
      if (dirty) schedule(false);
      armBeat();
    });
  }
  function schedule(urgent) {
    if (closed || !available || yielded || inFlight) return;
    if (sendTimer !== null) { if (!urgent) return; sendTimer = stop(sendTimer); }
    const wait = urgent ? 0 : Math.max(0, lastSend + SEND_GAP_MS - now());
    if (wait <= 0) send();
    else sendTimer = timers.set(send, wait);
  }
  function push(cmd, urgent = false) {
    if (closed || !available || yielded || !own || !validate(own, cmd).ok) return false;
    own = apply(own, cmd); dirty = true;
    // 보내기 전에 말이 지워졌으면(화면을 떠남) 가지 못한 것이다. 지금 쓰고 있는 문서에 실렸으면 그 결과를 기다린다
    if (sayWait && !carries(own, sayWait) && !carries(flying, sayWait)) sayFailed('dropped');
    schedule(urgent);
    return true;
  }
  // 물러난 동안 버린 글의 출발 자리와 목적지가 내 자리에 남아 있다. 되찾을 때는 지금 선 자리(걷는 중이면 가는 곳)로 다시 적는다
  // (2026-12-04 GPT 재검토: 물러난 뒤 손인사로 되찾으면 버린 목적지가 친구에게 갔다)
  function relocate() {
    const at = position(), to = walking() ? (destination() ?? own.to) : null;
    own = apply(own, to ? { type: 'walk', from: at, to } : { type: 'settle', at });
  }
  // 걷거나 인사하면 물러났던 자리를 되찾고, 비웠던 자리로 돌아온다.
  // 알고 둔 것: 다른 화면에서 되찾으며 한 첫 손인사는 친구 화면에 보이지 않는다. 받는 쪽은 화면(session)이 바뀐 글의
  // 손인사 횟수를 앞 화면의 것과 견줄 수 없어 지난 인사로 본다(friendStep). 자리는 바로 전해지고, 한 번 더 흔들면 보인다
  function retake() {
    if (yielded) {
      yielded = false; confirmed = false; other = null; onStatus({ available, yielded });
      if (own?.here) relocate();
    }
    if (own && !own.here) own = apply(own, { type: 'back', at: position() });
  }
  function giveWay() {
    yielded = true; dirty = false;
    sendTimer = stop(sendTimer); beatTimer = stop(beatTimer); retryTimer = stop(retryTimer);
    if (!carries(flying, sayWait)) sayFailed('yield');
    onStatus({ available, yielded });
  }
  // 내 표식을 쓴 다른 화면이 자리를 비웠거나 소식이 끊겼으면, 보이는 화면인 내가 자리를 다시 쓴다
  function reclaim() {
    if (closed || !available || !own || !visible || !other) return;
    if (!yielded && !confirmed) return; // 이미 되찾는 글을 보냈다
    if (other.here && isFresh(other.at, clock.now(now()))) return;
    const wasYielded = yielded;
    yielded = false; confirmed = false; other = null;
    if (wasYielded) onStatus({ available, yielded });
    if (!own.here) own = apply(own, { type: 'back', at: position() });
    else relocate();
    dirty = true; schedule(true);
  }
  // 멈춘 자리가 알린 목적지와 다르면 보정을 보낸다. 보냈으면 true
  function settle() {
    if (closed || !available || !own || !own.here || yielded || walking()) return false;
    const at = position();
    return distance(at, own.to) > SETTLE_DISTANCE && push({ type: 'settle', at });
  }
  function evaluate() {
    if (closed || !available) return;
    const serverNow = clock.now(now()), people = members();
    let appeared = false;
    for (const m of MARKS) {
      if (m === mark) continue;
      const entry = latest.find((item) => item.mark === m);
      const doc = entry ? readPresence(entry.data) : null;
      // 다른 곳(쉼터와 마을)에 있는 친구는 여기 없는 것이다
      const valid = !!doc && doc.uid !== uid && doc.place === place && ownerOf(people, m, doc) && isFresh(entry.at, serverNow);
      const step = friendStep(seen.get(m) ?? null, valid ? doc : null, friendPosition(m));
      if (step.seen) seen.set(m, step.seen); else seen.delete(m);
      if (step.action === 'appear') appeared = true;
      if (step.action !== 'none') onFriend(m, step);
    }
    // 걸음을 보내지 않고 있었으면, 친구가 보인 지금의 내 자리(걷는 중이면 가는 곳)를 보낸다
    if (sparse && appeared && own?.here && !yielded) { relocate(); dirty = true; schedule(false); }
  }
  function receive(docs) {
    if (closed || !available) return;
    latest = Array.isArray(docs) ? docs : [];
    const mine = latest.find((item) => item.mark === mark);
    const doc = mine ? readPresence(mine.data) : null;
    if (doc && Number.isFinite(mine.at)) {
      if (doc.session === session) {
        clock.observe(mine.at, now()); confirmed = true; other = null;
        // 물러난 뒤에 내 글이 서버에 마지막으로 적혔으면(보내던 글이 늦게 닿음) 자리는 다시 내 것이다. 생존 신호를 잇는다
        if (yielded) { yielded = false; onStatus({ available, yielded }); if (!inFlight) armBeat(); }
      }
      else if (doc.uid === uid && (confirmed || yielded)) {
        other = { here: doc.here, at: mine.at };
        // 살아서 와 있는 다른 화면에만 물러난다. 닫힌 화면이 늦게 남긴 "자리 비움"에는 물러나지 않고 내 자리를 다시 쓴다
        if (!yielded && doc.here && isFresh(mine.at, clock.now(now()))) giveWay();
        else reclaim();
      }
    }
    evaluate();
  }
  // 읽기나 쓰기가 거절되면(운영 규칙이 아직 없거나 회원이 아님) 함께 걷기만 끈다. 쉼터 꾸미기는 그대로 된다
  function disable(error) {
    if (!available) return;
    available = false;
    sendTimer = stop(sendTimer); beatTimer = stop(beatTimer); sweepTimer = stop(sweepTimer); quietTimer = stop(quietTimer);
    retryTimer = stop(retryTimer);
    sayFailed('off');
    unsubscribe?.(); unsubscribe = null;
    for (const m of [...seen.keys()]) { seen.delete(m); onFriend(m, { action: 'leave', seen: null }); }
    onStatus({ available, yielded, error });
  }
  function sweep() {
    sweepTimer = null;
    if (closed || !available) return;
    reclaim();
    evaluate();
    sweepTimer = timers.set(sweep, SWEEP_MS);
  }

  return {
    session,
    get own() { return own; },
    get available() { return available; },
    get yielded() { return yielded; },
    get present() { return [...seen.keys()]; },
    start() {
      if (closed || own) return;
      own = createPresence(uid, session, position(), place); dirty = true;
      unsubscribe = source.watch(receive, disable);
      schedule(true);
      sweepTimer = timers.set(sweep, SWEEP_MS);
    },
    // 걷기 시작. to 는 실제로 걸어갈 끝 자리
    // 혼자인 동안(sparse)에는 보내지 않는다. 다만 물러나 있었거나 자리를 비운 채였으면 되찾는 글이므로 보낸다
    // (보내지 않고 되찾기만 하면 생존 신호가 다시 돌지 않는다. 2026-12-07 자체 검토)
    walk(to) {
      if (alone() && !yielded && own?.here) return false;
      retake(); return push({ type: 'walk', from: position(), to });
    },
    wave() { retake(); return push({ type: 'wave' }); },
    clap() { retake(); return push({ type: 'clap' }); },
    // 지금 선 자리에 앉는다 / 일어선다. 앉은 채 걷기 시작하면 walk 가 일으킨다
    sit() { retake(); return push({ type: 'sit', at: position() }); },
    stand() { retake(); return push({ type: 'stand' }); },
    get sayPending() { return !!sayWait; },
    // 짧은 말. 다듬은 글(sayText)을 넘긴다. 앞의 말이 서버에 적히기 전에는 받지 않는다(false). 결과는 onSay 로 알린다
    say(text) {
      if (sayWait || closed || !available || !own) return false;
      retake();
      if (!push({ type: 'say', text })) return false;
      sayWait = { said: own.said, text }; sayDue = null; quietTimer = stop(quietTimer);
      return true;
    },
    // 멈춘 자리 보정. 혼자인 동안(sparse)에는 보내지 않고 다음 생존 신호에 맡긴다
    settle() { return alone() ? false : settle(); },
    // 회원이나 가구가 바뀌었을 때 다시 살핀다
    refresh() { evaluate(); },
    setVisible(value) {
      if (closed || visible === value) return;
      visible = value;
      if (!own || !available) return;
      if (!value) { beatTimer = stop(beatTimer); if (!yielded) push({ type: 'away' }, true); }
      else if (yielded) reclaim();
      else if (!own.here) push({ type: 'back', at: position() }, true);
      else armBeat();
      if (value) evaluate();
    },
    // 화면을 닫을 때. 자리를 비웠다고 한 번 알려 보지만 닿는다고 믿지 않는다(닿지 않으면 60초 뒤 사라진다)
    close() {
      if (closed) return;
      const last = available && own?.here && !yielded ? apply(own, { type: 'away' }) : null;
      closed = true;
      sendTimer = stop(sendTimer); beatTimer = stop(beatTimer); sweepTimer = stop(sweepTimer); quietTimer = stop(quietTimer);
      retryTimer = stop(retryTimer);
      unsubscribe?.(); unsubscribe = null;
      if (last) Promise.resolve().then(() => source.write(last)).catch(() => {});
    },
  };
}
