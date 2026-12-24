// 주민의 말을 한 번에 읽을 만큼씩 끊는다(src/neighbor-talk.js speechPages. 2026-12-24 사용자 요청)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LINES, STORIES, speechPages } from '../src/neighbor-talk.js';

test('짧은 문장은 둘까지 함께, 긴 문장은 따로 보인다', () => {
  assert.deepEqual(speechPages(LINES.dani.hello), ['처음 뵙는 것 같아요.\n저는 단이예요.', '밭 옆이나 작업대 옆에 자주 있으니 지나가다 들러 주세요.']);
  assert.deepEqual(speechPages('하나. 둘. 셋.'), ['하나.', '둘.\n셋.']); assert.deepEqual(speechPages('하나. 둘. 셋. 넷.'), ['하나.\n둘.', '셋.\n넷.']); assert.deepEqual(speechPages(''), []); assert.deepEqual(speechPages('끝이 없는 말'), ['끝이 없는 말']);
});
test('모든 말이 빠짐없이 나오고 한 화면이 42자를 넘지 않는다', () => {
  const all = []; const walk = (v) => { if (typeof v === 'string') all.push(v); else for (const x of Object.values(v)) walk(x); };
  for (const L of Object.values(LINES)) walk({ ...L, dry: [] }); for (const list of Object.values(STORIES)) for (const [, text] of list) all.push(text);
  assert.ok(all.length > 60);
  for (const text of all) { const pages = speechPages(text); assert.equal(pages.join(' ').replace(/\n/g, ' '), text); for (const p of pages) { assert.ok(p.length <= 42, p); assert.ok(p.split('\n').length <= 2); } }
});
test('옛 Safari(iOS 16.3 까지)에서 문법 오류가 나는 정규식을 쓰지 않는다', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) assert.ok(!/\(\?<[=!]/.test(readFileSync(new URL(f, dir), 'utf8')), f);
});
