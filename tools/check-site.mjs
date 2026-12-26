// 배포된 게임이 저장소와 같은지 본다(2026-12-25, 22단계 "배포를 점검한다"). CI 의 site.yml 이 main 에 올라간 뒤에 부른다.
//   node tools/check-site.mjs https://sylbster-cpu.github.io/maeul/ [기다릴 분]
// ① 게임이 불러오는 파일(쪽, src, assets, vendor)을 하나씩 받아 글자까지 견준다. 배포가 끝나기를 기다린다
// ② 실제 주소를 브라우저로 열어 준비되는지, 오류가 없는지 본다. 공동 쉼터는 서버에 손님을 만들 수 있어 열지 않는다
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const [base, minutes = '25'] = process.argv.slice(2);
if (!base?.endsWith('/')) { console.error('주소는 / 로 끝나야 한다'); process.exit(2); }
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const files = git('ls-files', '-z', '--', '*.html', 'src', 'assets', 'vendor').split('\0').filter((f) => f && (!f.includes('/') || /^(src|assets|vendor)\//.test(f)) && !f.endsWith('.md'));
const want = new Map(files.map((f) => [f, hash(readFileSync(f))])), head = git('rev-parse', 'HEAD'), until = Date.now() + Number(minutes) * 60000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 사람이 받는 주소 그대로 받는다. 중간에 옛 사본이 남아 있으면 그것도 다른 것이다(10분까지 남을 수 있어 그보다 오래 기다린다)
async function differs(f) {
  try { const r = await fetch(base + f, { cache: 'no-store', signal: AbortSignal.timeout(30000) }); return !r.ok ? String(r.status) : hash(Buffer.from(await r.arrayBuffer())) === want.get(f) ? null : '다름'; }
  catch (error) { return error.message; }
}
async function sweep(list) { const bad = []; for (let i = 0; i < list.length; i += 12) { const part = list.slice(i, i + 12), got = await Promise.all(part.map(differs)); got.forEach((why, k) => { if (why) bad.push([part[k], why]); }); } return bad; }
// 그사이 main 이 더 나아갔으면 이 커밋은 더 볼 것이 없다(다음 커밋의 검사가 본다)
const passed = () => { try { const now = git('ls-remote', 'origin', 'refs/heads/main').split(/\s/)[0]; return !!now && now !== head; } catch { return false; } };

let bad = await sweep(files);
while (bad.length && Date.now() < until) { if (passed()) { console.log('main 이 더 나아가 이 커밋은 보지 않는다'); process.exit(0); } console.log(`아직 ${bad.length}개가 다르다. 기다린다`); await wait(15000); bad = await sweep(files); }
if (bad.length) { if (passed()) process.exit(0); console.log(`실패  배포된 파일 ${bad.length}개가 저장소와 다르다`); for (const [f, why] of bad.slice(0, 20)) console.log(`  ${f} ${why}`); process.exit(1); }
console.log(`통과  배포된 파일 ${files.length}개가 ${head.slice(0, 7)} 와 같다`);

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(at) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await context.newPage(), errors = [], began = Date.now();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('requestfailed', (r) => { if (r.url().startsWith(base)) errors.push(`받지 못함 ${r.url()}`); }); page.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  const ok = await page.goto(base + at, { timeout: 60000 }).then(() => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 })).then(() => true, (e) => { errors.push(e.message.split('\n')[0]); return false; });
  await wait(1500);
  if (ok && !(await page.evaluate(() => document.body.classList.contains('canvas-ui')))) errors.push('캔버스 화면이 그려지지 않았다');
  const good = ok && !errors.length;
  console.log(`${good ? '통과' : '다시'}  ${at || '마을'} 이 열린다 ${((Date.now() - began - 1500) / 1000).toFixed(1)}초`, errors.slice(0, 5).join(' | '));
  await context.close(); return good;
}
// 요청 하나가 잠깐 끊길 수 있으므로 세 번까지 연다. 그사이 다음 배포가 들어왔으면 그 커밋의 검사가 본다
let failed = 0;
for (const at of ['', 'island.html', 'wood.html', 'hunt.html', 'music.html']) {
  let good = false; for (let i = 0; i < 3 && !good; i++) { if (i) await wait(10000); good = await open(at); }
  if (!good) { if (passed()) { console.log('main 이 더 나아가 이 커밋은 보지 않는다'); break; } failed++; console.log(`실패  ${at || '마을'} 이 열리지 않는다`); }
}
await browser.close(); process.exit(failed ? 1 : 0);
