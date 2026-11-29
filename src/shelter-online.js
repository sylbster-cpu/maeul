// 개인 집과 같은 Firebase 인증을 사용하고, 현재 계정으로 쉼터 서비스를 만든다.
import { getOnlineConnection } from './online.js';
import { createShelterService } from './shelter-service.js';

const GOOGLE = 'google.com';
const hasGoogle = user => user?.providerData?.some(provider => provider.providerId === GOOGLE) === true;

export async function getShelterConnection() {
  const { auth, authSdk, db, api } = await getOnlineConnection();
  return {
    account() {
      return { uid: auth.currentUser?.uid ?? null, google: hasGoogle(auth.currentUser) };
    },
    async signIn({ useAnotherAccount = false } = {}) {
      const provider = new authSdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const current = auth.currentUser;
      if (current && !hasGoogle(current) && !useAnotherAccount) {
        const { user } = await authSdk.linkWithPopup(current, provider);
        // 같은 UID에 구글 계정이 연결된 것을 서버 규칙도 바로 확인할 수 있게 한다.
        await user.getIdToken(true);
      } else {
        await authSdk.signInWithPopup(auth, provider);
      }
    },
    service() {
      const { currentUser } = auth;
      if (!hasGoogle(currentUser)) throw new Error('구글 계정으로 로그인해 주세요.');
      return createShelterService({ uid: currentUser.uid, db, api });
    },
    watchAccount(callback) {
      return authSdk.onIdTokenChanged(auth, callback);
    },
  };
}
