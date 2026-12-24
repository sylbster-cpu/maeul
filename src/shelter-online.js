// 개인 집과 같은 Firebase 인증을 사용하고, 현재 계정으로 쉼터 서비스를 만든다.
import { getOnlineConnection } from './online.js';
import { googleAccount } from './google-account.js';
import { createShelterService } from './shelter-service.js';
import { createAccountShelter } from './account-shelter.js';
import { createTradeService } from './trade-service.js';
import { createPresenceService } from './shelter-presence-service.js';

export async function getShelterConnection() {
  const { auth, authSdk, db, api } = await getOnlineConnection();
  const google = googleAccount(auth, authSdk);
  function current() {
    const { uid, google: linked } = google.account();
    if (!linked) throw new Error('구글 계정으로 로그인해 주세요.');
    return { uid, db, api };
  }
  return {
    ...google,
    service: () => createShelterService(current()),
    accountShelter: () => createAccountShelter(current()),
    presence: () => createPresenceService(current()),
    trades: () => createTradeService({ ...current(), signedUid: () => auth.currentUser?.uid }),
  };
}
