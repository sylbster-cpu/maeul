// 온라인 집과 공동 쉼터가 같은 Firebase 계정을 쓴다.
const GOOGLE = 'google.com';

export function googleAccount(auth, sdk) {
  const account = () => ({
    uid: auth.currentUser?.uid ?? null,
    google: auth.currentUser?.providerData?.some(provider => provider.providerId === GOOGLE) === true,
  });
  return {
    account,
    async signIn({ useAnotherAccount = false } = {}) {
      const provider = new sdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const current = auth.currentUser;
      if (current && !account().google && !useAnotherAccount) {
        const { user } = await sdk.linkWithPopup(current, provider);
        await user.getIdToken(true);
      } else {
        await sdk.signInWithPopup(auth, provider);
      }
    },
    watchAccount(callback) {
      return sdk.onIdTokenChanged(auth, callback);
    },
  };
}
