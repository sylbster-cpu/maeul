// 쉼터에 함께 있는 사람들의 자리를 Firestore 로 주고받는다. 가구 문서(shelters/{id})와 따로 둔 하위 문서만 읽고 쓴다.
import { validShelterId, MARKS } from './shelter-state.js';

export function createPresenceService({ uid, db, api }) {
  const check = (id, mark) => {
    if (!validShelterId(id)) throw new Error('쉼터 초대 주소가 잘못되었습니다');
    if (mark !== undefined && !MARKS.includes(mark)) throw new Error('표식이 잘못되었습니다');
  };
  return {
    uid,
    // 한 쉼터에서 내 표식으로 쓸 통로 (shelter-together.js 의 source)
    source(id, mark) {
      check(id, mark);
      const all = api.collection(db, 'shelters', id, 'presence');
      const mine = api.doc(db, 'shelters', id, 'presence', mark);
      return {
        // 네 사람의 자리 문서를 한 번에 듣는다. 서버에 적힌 시각(at)이 없는 것은 아직 확정되지 않은 내 글이다
        watch(onDocs, onError) {
          return api.onSnapshot(all, { includeMetadataChanges: true }, (snap) => {
            onDocs(snap.docs.map((item) => {
              const { updatedAt, ...data } = item.data();
              const at = item.metadata.hasPendingWrites ? null : updatedAt?.toMillis?.() ?? null;
              return { mark: item.id, data, at };
            }));
          }, onError);
        },
        write(presence) { return api.setDoc(mine, { ...presence, updatedAt: api.serverTimestamp() }); },
      };
    },
  };
}
