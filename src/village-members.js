// 마을에서 모르는 회원을 알아보기 위한 쉼터 다시 읽기(src/village-friends.js 가 쓴다). three.js 와 Firebase 를 부르지 않는다.
// 내가 마을을 연 뒤에 쉼터에 들어온 친구는 내가 가진 회원 목록에 없다. 그 사람의 자리 문서가 보이면 쉼터를 다시 읽는다.
//
// 아끼는 것: interval(1분)에 한 번까지만 읽고, 읽는 중에는 또 읽지 않는다.
// 나간 회원이 남긴 문서는 다시 읽어도 회원이 되지 않는다. 같은 '표식:계정'으로는 읽기에 성공한 횟수가 tries 번이면 더 묻지 않는다.
// 한 번으로 끊지 않는 까닭: 읽은 것이 조금 전의 것일 수 있다(방금 들어온 회원이 아직 실리지 않음).
// 읽기에 실패한 것은 세지 않는다. 다음 차례에 다시 묻는다
// (2026-12-08 GPT 재검토 PR #75: 묻기 전에 "물었다"고 적어, 첫 읽기가 실패하면 새 회원을 끝내 알아보지 못했다).
import { MARKS } from './shelter-state.js';

export const MEMBER_REFRESH_MS = 60000;
export const MEMBER_TRIES = 3;

// read: 쉼터를 읽는 함수(Promise). since: 마지막으로 쉼터를 읽은 때(화면을 열 때 읽었으면 그때)
export function createMemberLookup({ read, now = () => performance.now(), since = -Infinity, interval = MEMBER_REFRESH_MS, tries = MEMBER_TRIES }) {
  const answered = new Map(); // '표식:계정' → 읽기에 성공했는데도 회원이 아니었던 횟수
  let last = since, busy = false, reads = 0;
  return {
    get reads() { return reads; },
    get busy() { return busy; },
    // docs: 받은 자리 문서들 [{ mark, data }], members: 지금 아는 회원 { 표식: 계정 }, own: 내 표식.
    // 다시 읽기를 시작했으면 Promise(성공하면 읽은 것, 실패하면 null), 읽지 않았으면 null 을 돌려준다
    note(docs, members, own) {
      if (busy || now() - last < interval || !Array.isArray(docs)) return null;
      const unknown = [...new Set(docs
        .filter((d) => d && MARKS.includes(d.mark) && d.mark !== own && typeof d.data?.uid === 'string' && d.data.uid && members?.[d.mark] !== d.data.uid)
        .map((d) => d.mark + ':' + d.data.uid))].filter((key) => (answered.get(key) ?? 0) < tries);
      if (!unknown.length) return null;
      busy = true; last = now(); reads++;
      return Promise.resolve().then(read).then((result) => {
        for (const key of unknown) answered.set(key, (answered.get(key) ?? 0) + 1);
        busy = false;
        return result ?? null;
      }, () => { busy = false; return null; });
    },
  };
}
