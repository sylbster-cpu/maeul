// 알림이 보이는 시간 (2026-12-27, src/toast-time.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { toastMs } from '../src/toast-time.js';

test('알림: 짧은 글은 2.6초, 긴 글은 읽을 만큼 더, 아무리 길어도 6초', () => {
  assert.equal(toastMs('저장했습니다'), 2600);
  assert.ok(toastMs('순무를 거두었습니다. 처음 거둔 순무입니다. 붕어찜까지 1개 더 필요해요.') >= 3900);
  assert.equal(toastMs('가'.repeat(200)), 6000); assert.equal(toastMs(null), 2600);
});
