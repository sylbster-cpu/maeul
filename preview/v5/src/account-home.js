// 방문용으로 공개한 집과 별도로, 계정 본인만 읽고 쓰는 저장본이다.
import { parse } from './save.js';

const MAX_BYTES = 80_000;
const PAGE = 12;
export function checkAccountHouse(snapshot) {
  if (typeof snapshot !== 'string' || new TextEncoder().encode(snapshot).length > MAX_BYTES) {
    throw new Error('계정에 저장할 수 있는 집의 용량을 넘었습니다.');
  }
  const checked = parse(snapshot);
  if (!checked.ok || checked.dropped) {
    throw new Error('집의 배치를 이 버전에서 모두 읽을 수 없습니다. 기존 저장본은 유지됩니다.');
  }
  return checked;
}

function activeHouse(result) {
  if (!result.exists()) return null;
  const { revision, snapshot, updatedAt } = result.data();
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('계정 저장본의 판을 읽을 수 없습니다.');
  return { revision, snapshot, date: updatedAt?.toDate?.() ?? null };
}

function revisionConflict() {
  return Object.assign(new Error('다른 브라우저에서 계정 집이 먼저 바뀌었습니다. 두 저장본을 다시 확인해 주세요.'), { code: 'house-conflict' });
}

export function createAccountHome({ uid, db, api }) {
  const active = api.doc(db, 'privateHomes', uid);
  const archive = api.collection(db, 'privateHomes', uid, 'archive');
  const read = async () => activeHouse(await api.getDocFromServer(active));

  return {
    read,
    async save(snapshot, expectedRevision) {
      checkAccountHouse(snapshot);
      try {
        await api.runTransaction(db, async (tx) => {
          const previous = activeHouse(await tx.get(active));
          const revision = previous?.revision ?? 0;
          if (revision !== expectedRevision) throw revisionConflict();
          if (previous) {
            checkAccountHouse(previous.snapshot);
            tx.set(api.doc(archive, 'r' + revision), {
              snapshot: previous.snapshot, source: 'account', savedAt: api.serverTimestamp(),
            });
          }
          tx.set(active, { snapshot, revision: revision + 1, updatedAt: api.serverTimestamp() });
        });
      } catch (error) {
        // 두 트랜잭션이 같은 판을 읽으면 Firestore 규칙이 늦은 쓰기를 권한 오류로 거절할 수도 있다.
        // 그사이 서버 판이 실제로 바뀌었을 때만 충돌 안내를 보인다.
        if (error?.code === 'permission-denied') {
          const latest = await read().catch(() => undefined);
          if (latest !== undefined && (latest?.revision ?? 0) !== expectedRevision) throw revisionConflict();
        }
        throw error;
      }
    },
    async keepDeviceHouse(snapshot) {
      // 로컬 원문을 보관한다. 이전 버전이나 일부를 읽을 수 없는 원문도 교체 전에 지켜야 한다.
      if (typeof snapshot !== 'string' || !snapshot || new TextEncoder().encode(snapshot).length > MAX_BYTES) {
        throw new Error('이 브라우저의 원본을 보관할 수 없어 집을 바꾸지 않았습니다.');
      }
      const ref = api.doc(archive);
      // 오프라인에서 나중에 처리되는 쓰기에 기대지 않는다. 서버가 보관을 확인해야 로컬 집을 바꾼다.
      await api.runTransaction(db, async (tx) => {
        tx.set(ref, { snapshot, source: 'device', savedAt: api.serverTimestamp() });
      });
    },
    async list(after = null) {
      const clauses = [api.orderBy('savedAt', 'desc')];
      if (after) clauses.push(api.startAfter(after));
      const result = await api.getDocsFromServer(api.query(archive, ...clauses, api.limit(PAGE + 1)));
      const page = result.docs.slice(0, PAGE);
      return {
        copies: page.map((entry) => {
          const { snapshot, source, savedAt } = entry.data();
          return { snapshot, source, date: savedAt?.toDate?.() ?? null };
        }),
        next: result.docs.length > PAGE ? page.at(-1) : null,
      };
    },
  };
}
