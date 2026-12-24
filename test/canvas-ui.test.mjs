// 캔버스 화면의 셈(src/canvas-ui.js, canvas-skins.js). 화면 없이 되는 것만 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitLines, fitText } from '../src/canvas-ui.js';
import { tint } from '../src/canvas-skins.js';

test('글자의 자리로 줄을 나누고, 폭이 없는 글자는 건너뛴다', () => {
  const text = '집을 누르면\n들어가요', rect = (i) => (i === 6 ? { width: 0 } : i < 6 ? { left: i * 10, top: 0, width: 10, height: 20 } : { left: (i - 7) * 10, top: 24, width: 10, height: 20 });
  const lines = splitLines(text, rect);
  assert.deepEqual(lines.map((l) => [l.text, l.left, l.top]), [['집을 누르면', 0, 0], ['들어가요', 0, 24]]);
});
test('두 칸짜리 글자(그림 글자)를 쪼개지 않는다', () => {
  const seen = []; const lines = splitLines('가😀나', (a, b) => { seen.push([a, b]); return { left: a * 10, top: 0, width: 10, height: 20 }; });
  assert.deepEqual(seen, [[0, 1], [1, 3], [3, 4]]); assert.equal(lines[0].text, '가😀나');
});
test('폭에 넘치는 글은 줄이고 … 을 붙인다', () => {
  const measure = (t) => [...t].length * 10;
  assert.equal(fitText('연못가', 30, measure), '연못가'); assert.equal(fitText('숲길과 공동 쉼터', 50, measure), '숲길과…'); assert.equal(fitText('가나', 5, measure), '…');
});
test('단추의 아랫단 빛깔: 어둡게, 밝게, 모르는 값은 그대로', () => {
  assert.equal(tint('rgb(100, 200, 0)', -0.5), 'rgba(50,100,0,1)'); assert.equal(tint('rgba(100, 200, 0, 0.5)', 0.5), 'rgba(178,228,128,0.5)'); assert.equal(tint('tomato', -0.5), 'tomato');
});
