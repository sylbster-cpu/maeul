// 미리 받을 모듈의 목록(tools/preload.mjs)이 지금의 코드와 맞는가. 낡았으면 `npm run index`를 돌린다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { modulesOf, PAGES, root, withPreload } from '../tools/preload.mjs';

for (const [name, extra] of Object.entries(PAGES)) test(`${name}의 미리 받을 목록이 지금의 코드와 같다`, () => {
  const html = fs.readFileSync(path.join(root, name), 'utf8'), listed = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(listed, modulesOf(html), '`npm run index`를 돌려 주세요');
  assert.equal(withPreload(html, extra), html, '다시 만들어도 그대로다');
  assert.ok(listed.includes('src/three.js') === listed.includes('vendor/three.module.min.js'), 'three.js 의 본체까지 따라간다');
  for (const file of listed) assert.ok(fs.existsSync(path.join(root, file)), file);
});
test('불러오는 글을 모두 읽는다: 여러 줄, 되내보내기, 이름 없는 것. 나중에 부르는 것은 넣지 않는다', () => {
  const listed = modulesOf('<script type="module" src="./src/main.js"></script>'), dir = path.join(root, 'src');
  // 목록에 든 파일의 어떤 정적 import 도 목록 밖을 가리키지 않는다(다른 방법으로 한 번 더 센다)
  for (const file of listed) {
    if (file.startsWith('vendor/')) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8').replace(/\/\/[^\n]*/g, '');
    for (const m of text.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]|(?:^|;)\s*import\s*['"](\.[^'"]+)['"]/gm)) assert.ok(listed.includes(path.posix.join(path.posix.dirname(file), m[1] || m[2])), `${file} → ${m[1] || m[2]}`);
  }
  assert.ok(listed.length > 100 && listed.length < fs.readdirSync(dir).length + 2);
});
