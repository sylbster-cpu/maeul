import { isOnlineConfigured, ONLINE_TIMEOUT_MS } from './online.js';
import { withOnlineTimeout } from './online-data.js';
import { googleAccount } from './google-account.js';
import { checkAccountHouse, createAccountHome } from './account-home.js';
import { ROOFS, SIDINGS, DOORS } from './parts.js';

const $ = id => document.getElementById(id);
const read = promise => withOnlineTimeout(promise, ONLINE_TIMEOUT_MS);
const dateLabel = date => date?.toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) ?? '시각 확인 불가';

function describe(snapshot) {
  const { state } = checkAccountHouse(snapshot);
  const count = Object.values(state.spaces).reduce((sum, space) => sum + Object.keys(space.objects).length, 0);
  const { level, roof, siding, door } = state.house;
  return '집 ' + level + '단계, 가구 ' + count + '개 · 지붕 ' + ROOFS[roof].label +
    ', 외벽 ' + SIDINGS[siding].label + ', 문 ' + DOORS[door].label;
}

function errorText(error) {
  switch (error?.code) {
    case 'permission-denied': return '계정 저장에 접근하지 못했습니다. 로그인과 Firebase 규칙을 확인해 주세요.';
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported': return '로그인 창을 열 수 없습니다. 카카오톡에서 열었다면 다른 브라우저로 다시 열어 주세요.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request': return '로그인을 취소했습니다.';
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use': return '이미 연결된 구글 계정입니다. 그 계정으로 전환하면 이전 익명 계정의 온라인 집과 쉼터 자리를 잃을 수 있습니다.';
    default: return error?.message || '계정 저장을 확인하지 못했습니다.';
  }
}

export function createAccountHomeUI({ guest, readDevice, replaceDevice }) {
  const opener = $('account-home-action');
  if (guest || !isOnlineConfigured()) return;
  opener.hidden = false;
  const layer = $('account-home-layer');
  const controls = $('account-home-controls');
  const status = $('account-home-status');
  const copyList = $('account-home-copies');
  const login = $('account-home-login');
  const switchAccount = $('account-home-switch');
  const copies = $('account-home-archive');
  const more = $('account-home-more');
  const confirmation = $('account-home-confirmation');
  const close = $('account-home-close');
  let google, db, api, session, cloud, device, cursor, pending;
  let busy = false;

  function announce(message) { status.textContent = message; }

  function setBusy(value) {
    busy = value;
    for (const button of layer.querySelectorAll('button')) button.disabled = value || button.dataset.unavailable === 'true';
  }

  function current() {
    const identity = google?.account();
    if (!identity?.google || identity.uid !== session?.uid) {
      throw new Error('구글 계정이 바뀌었습니다. 저장 창을 다시 열어 주세요.');
    }
    return session.home;
  }

  function clearConfirmation() {
    pending = null;
    confirmation.hidden = true;
  }

  function ask(message, action) {
    if (busy) return;
    pending = action;
    $('account-home-question').textContent = message;
    confirmation.hidden = false;
    $('account-home-confirm').focus();
  }

  async function run(action) {
    if (busy) return;
    setBusy(true);
    try { await action(); }
    catch (error) {
      if (error?.code === 'house-conflict') {
        try { await refresh(); } catch { controls.hidden = true; }
      }
      announce(errorText(error));
    } finally { setBusy(false); }
  }

  async function refresh() {
    clearConfirmation();
    controls.hidden = true;
    copyList.replaceChildren();
    more.hidden = true;
    cursor = null;
    copies.hidden = true;
    switchAccount.hidden = true;
    const identity = google.account();
    login.hidden = identity.google;
    if (!identity.google) {
      login.textContent = identity.uid ? '구글 계정 연결' : '구글로 로그인';
      announce('구글 계정에 저장한 집은 다른 브라우저에서도 열 수 있습니다.');
      return;
    }
    session = { uid: identity.uid, home: createAccountHome({ uid: identity.uid, db, api }) };
    announce('계정 집을 확인하는 중입니다.');
    cloud = await read(current().read());
    current();
    device = readDevice().snapshot;
    $('account-home-local').textContent = '이 브라우저 · ' + describe(device);
    $('account-home-cloud').textContent = cloud
      ? '구글 계정 · ' + describe(cloud.snapshot) + ' · 계정 저장 ' + dateLabel(cloud.date)
      : '구글 계정 · 아직 저장한 집이 없습니다.';
    $('account-home-load').hidden = !cloud;
    controls.hidden = false;
    copies.hidden = false;
    announce('집을 계정에 저장한 뒤 다른 브라우저에서 불러올 수 있습니다.');
  }

  function open() {
    if (!layer.hidden) return;
    layer.hidden = false;
    login.hidden = switchAccount.hidden = controls.hidden = copies.hidden = more.hidden = true;
    copyList.replaceChildren();
    close.focus();
    void run(async () => {
      announce('구글 계정을 확인하는 중입니다.');
      if (!google) {
        const { getOnlineConnection } = await import('./online.js');
        const connection = await getOnlineConnection();
        ({ db, api } = connection);
        google = googleAccount(connection.auth, connection.authSdk);
      }
      await refresh();
    });
  }

  function shut() {
    if (busy) return;
    clearConfirmation();
    layer.hidden = true;
    $('menu-toggle').focus();
  }

  function signIn(useAnotherAccount) {
    return run(async () => {
      try { await google.signIn({ useAnotherAccount }); }
      catch (error) {
        if (['auth/credential-already-in-use', 'auth/email-already-in-use'].includes(error?.code)) {
          switchAccount.hidden = false;
        }
        throw error;
      }
      await refresh();
    });
  }

  async function checkCloudRevision(home, revision, message) {
    const latest = await read(home.read());
    current();
    if (latest?.revision !== revision) {
      throw Object.assign(new Error(message), { code: 'house-conflict' });
    }
  }

  function confirmLoad(snapshot, verify) {
    const reviewedDevice = device;
    const changed = '계정 집이 먼저 바뀌었습니다. 불러올 집을 다시 확인해 주세요.';
    ask('이 집을 열까요? 지금 이 브라우저의 집은 구글 계정 보관함에 먼저 저장합니다.', async () => {
      const home = current();
      checkAccountHouse(snapshot);
      if (verify) await checkCloudRevision(home, verify.revision, changed);
      const before = readDevice();
      if (!sameHouse(before.snapshot, reviewedDevice)) throw new Error('이 브라우저의 집이 바뀌었습니다. 저장 창을 다시 열어 주세요.');
      if (sameHouse(before.snapshot, snapshot)) { announce('이 브라우저에 같은 집이 열려 있습니다.'); return; }
      current();
      await home.keepDeviceHouse(before.snapshot);
      current();
      // 원본을 보관하는 동안 다른 브라우저에서 계정 집을 바꿨을 수 있다.
      if (verify) await checkCloudRevision(home, verify.revision, changed);
      replaceDevice(snapshot, before);
    });
  }

  function sameHouse(first, second) {
    // 저장 시각과 캐릭터 위치만 바뀌었다면 같은 배치다.
    return JSON.stringify(checkAccountHouse(first).state) === JSON.stringify(checkAccountHouse(second).state);
  }

  async function showCopies(next = false) {
    const home = current();
    const result = await read(home.list(next ? cursor : null));
    current();
    if (!next) copyList.replaceChildren();
    for (const copy of result.copies) {
      const button = document.createElement('button');
      button.type = 'button';
      let description;
      try { description = describe(copy.snapshot) + ' · 보관 ' + dateLabel(copy.date); }
      catch { description = '이 화면에서 읽을 수 없는 저장본 · ' + dateLabel(copy.date); button.dataset.unavailable = 'true'; }
      button.textContent = (copy.source === 'device' ? '브라우저 집 · ' : '계정 집 · ') + description;
      button.addEventListener('click', () => confirmLoad(copy.snapshot));
      copyList.append(button);
    }
    cursor = result.next;
    more.hidden = !cursor;
    announce(copyList.childElementCount ? '보관된 집을 눌러 이 브라우저에서 열 수 있습니다.' : '보관된 집이 없습니다.');
  }

  opener.addEventListener('click', open);
  close.addEventListener('click', shut);
  login.addEventListener('click', () => signIn(false));
  switchAccount.addEventListener('click', () => signIn(true));
  $('account-home-refresh').addEventListener('click', () => run(refresh));
  copies.addEventListener('click', () => run(() => showCopies()));
  more.addEventListener('click', () => run(() => showCopies(true)));
  $('account-home-cancel').addEventListener('click', clearConfirmation);
  $('account-home-confirm').addEventListener('click', () => {
    const action = pending;
    if (busy || !action) return;
    clearConfirmation();
    void run(action);
  });
  $('account-home-load').addEventListener('click', () => confirmLoad(cloud.snapshot, cloud));
  $('account-home-save').addEventListener('click', () => {
    const reviewedDevice = device;
    const reviewedCloud = cloud;
    const revision = reviewedCloud?.revision ?? 0;
    ask(reviewedCloud ? '이 브라우저의 집을 계정에 저장할까요? 기존 계정 집은 보관함에 남습니다.' : '이 브라우저의 집을 구글 계정에 처음 저장할까요?', async () => {
      const home = current();
      const { snapshot } = readDevice();
      if (!sameHouse(snapshot, reviewedDevice)) throw new Error('이 브라우저의 집이 바뀌었습니다. 저장 창을 다시 열어 주세요.');
      if (reviewedCloud && sameHouse(snapshot, reviewedCloud.snapshot)) {
        await checkCloudRevision(home, revision, '다른 브라우저에서 계정 집이 먼저 바뀌었습니다. 두 저장본을 다시 확인해 주세요.');
        announce('계정에 같은 집이 저장되어 있습니다.');
        return;
      }
      await home.save(snapshot, revision);
      await refresh();
      announce('구글 계정에 집을 저장했습니다.');
    });
  });
  layer.addEventListener('keydown', event => { if (event.key === 'Escape') shut(); });
}
