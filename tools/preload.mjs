// 쪽마다 필요한 모듈을 미리 알리는 글(<link rel="modulepreload">)을 만든다(2026-12-25).
// 빌드 도구가 없어 브라우저는 모듈을 하나 받아 읽은 뒤에야 다음 모듈을 안다. 깊이만큼 오가느라 three.js 가 한참 뒤에 받아지기 시작했다.
// 목록을 앞에 두면 한꺼번에 받는다. `npm run index`가 이것을 먼저 부른다. 낡은 목록은 test/preload.test.mjs 가 잡는다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 모듈 말고도 여는 데 꼭 필요한 것(src/assets.js 가 읽는다)
const MODELS = '<link rel="preload" href="assets/models.json" as="fetch" crossorigin>\n<link rel="preload" href="assets/tex_furniture.png" as="image" crossorigin>';
export const PAGES = Object.freeze({ 'page.html': MODELS, 'island.html': MODELS, 'wood.html': MODELS, 'hunt.html': MODELS, 'shelter.html': MODELS, 'music.html': '' });
// 모듈 하나라도 받지 못하면 어떤 코드도 돌지 않아 여는 화면에서 말없이 멈춘다. 그때 알리고 다시 열 단추를 준다(모듈 밖에 두어야 한다).
// 받지 못했다는 소식도 없이 오래 걸릴 때도 준다. 그사이 다 열리면 여는 화면과 함께 사라진다.
// 여는 글이 처음 그대로일 때만 나선다: 쪽이 스스로 알린 실패나 쉼터의 방 불러오기를 덮지 않는다. 여는 화면이 없는 쪽(작은 연주)은 __ready 로 가린다
const guard = (first) => `<script>{
  const first = ${JSON.stringify(first)}, page = () => document.getElementById('loading'), stuck = () => { const p = page(); return !document.getElementById('load-again') && (p ? !p.hidden && p.textContent === first : !window.__ready); };
  const mark = 'maeul-renew:' + location.pathname; addEventListener('pagehide', () => { if (window.__ready) try { sessionStorage.removeItem(mark); } catch { /* 적은 것도 없다 */ } }); // 제대로 열렸으면 다음에 또 고칠 수 있다
  const again = (text, mixed) => {
    if (!stuck()) return;
    let p = page(); if (!p) { p = document.createElement('div'); p.style.cssText = 'padding:22px;text-align:center'; document.body.prepend(p); }
    const b = document.createElement('button'); b.id = 'load-again'; b.type = 'button'; b.textContent = '다시 열기';
    b.style.cssText = 'display:block;margin:18px auto;padding:12px 20px;border-radius:12px;pointer-events:auto;';
    const renew = async () => { b.disabled = true; if (mixed) await Promise.race([Promise.allSettled([...document.querySelectorAll('link[rel=modulepreload]')].map((l) => fetch(l.href, { cache: 'no-cache' }))), new Promise((r) => setTimeout(r, 12000))]); location.reload(); };
    b.onclick = renew; p.textContent = text; p.append(b);
    // 섞인 것은 쪽마다 한 번 저절로 새로 받는다(한 쪽을 고치면 함께 쓰는 파일이 새것이 되어 다른 쪽이 섞인다). 그래도 섞이면 되풀이하지 않고 단추를 남긴다
    if (mixed) try { if (Date.now() - (+sessionStorage.getItem(mark) || 0) > 600000) { sessionStorage.setItem(mark, Date.now()); p.textContent = '새 판을 받고 있습니다.'; renew(); } } catch { /* 적어 둘 수 없으면 단추로 연다 */ }
  };
  // 새 판이 올라온 직후 옛 파일과 섞이면 받기는 다 했는데 이름이 맞지 않는다(SyntaxError). 그때는 바뀐 파일만 새로 받고 연다(2026-12-26 사용자 "그늘숲 입장이 안 돼요")
  addEventListener('error', (e) => { if (e.target?.type === 'module' ? !/loading-canvas/.test(e.target.src) : e.error?.name === 'SyntaxError') again('다 받지 못했습니다.', e.target === window); }, true);
  setTimeout(() => again('여는 데 오래 걸립니다.'), 20000);
}</script>`;
const START = '<!-- 미리 받을 것: tools/preload.mjs 가 적는다. 손으로 고치지 않는다 -->', END = '<!-- 미리 받을 것 끝 -->';

// 정적으로 불러오는 것만 따라간다. import() 로 나중에 부르는 것(Firebase 등)은 넣지 않는다
export function modulesOf(html) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (file.startsWith('vendor/')) return;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of text.matchAll(/(?:^|;)\s*(?:import|export)\s*(?:[^'"();]*?\sfrom\s*)?['"](\.[^'"]+)['"]/gm)) visit(path.posix.join(path.posix.dirname(file), m[1]));
  };
  for (const m of html.matchAll(/<script type="module" src="([^"]+)"/g)) visit(path.posix.normalize(m[1]));
  return [...seen];
}
export function withPreload(html, extra = '') {
  const bare = html.replace(new RegExp(`${START}[\\s\\S]*?${END}\\n`), '');
  const block = [START, ...modulesOf(bare).map((f) => `<link rel="modulepreload" href="${f}">`), ...(extra ? [extra] : []), guard(bare.match(/id="loading"[^>]*>([^<]*)</)?.[1] ?? ''), END].join('\n');
  return bare.replace(/(<title>[^\n]*<\/title>\n(?:<link rel="preload"[^\n]*\n)*)/, `$1${block}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [name, extra] of Object.entries(PAGES)) {
    const file = path.join(root, name), before = fs.readFileSync(file, 'utf8'), after = withPreload(before, extra);
    if (after !== before) fs.writeFileSync(file, after);
    console.log(`${name}: 모듈 ${modulesOf(after).length}개`);
  }
}
