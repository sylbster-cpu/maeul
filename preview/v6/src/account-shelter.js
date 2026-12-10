// 계정에 마지막으로 들어간 쉼터의 주소 한 곳을 기억한다.
import { validShelterId } from './shelter-state.js';

export function createAccountShelter({ uid, db, api }) {
  const ref = api.doc(db, 'privateShelters', uid);
  return {
    async recent() {
      const result = await api.getDocFromServer(ref);
      const id = result.exists() ? result.data().roomId : null;
      return validShelterId(id) ? id : null;
    },
    async remember(roomId) {
      if (!validShelterId(roomId)) throw new Error('쉼터 주소가 올바르지 않습니다.');
      await api.runTransaction(db, async (tx) => {
        const previous = await tx.get(ref);
        if (previous.exists() && previous.data().roomId === roomId) return;
        tx.set(ref, { roomId, updatedAt: api.serverTimestamp() });
      });
    },
  };
}
