// 새 판이 올라온 직후: 브라우저에 남은 옛 파일(10분)과 새 파일이 섞여도 저절로 고쳐 여는가(2026-12-26 사용자 "그늘숲 입장이 안 돼요")
//   TOUCH=1 node tools/shot.mjs / shots/new-version 390 844 test/new-version.mjs
// GitHub Pages 처럼 max-age 와 ETag 를 주는 서버를 따로 띄워 진짜 캐시로 본다(개발 서버는 캐시를 쓰지 않는다)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp' };
export default async function newVersion(page, { logs }) {
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  let edit = {}, same = 0;
  const server = http.createServer((req, res) => {
    let rel = new URL(req.url, 'http://x').pathname; if (rel.endsWith('/')) rel += 'index.html'; const file = path.join(root, rel); if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(file); if (edit[rel]) body = Buffer.from(edit[rel](body.toString())); const etag = `"${crypto.createHash('md5').update(body).digest('hex')}"`, head = { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag };
    if (req.headers['if-none-match'] === etag) { same++; res.writeHead(304, head); res.end(); return; } res.writeHead(200, head); res.end(body);
  });
  await new Promise((r) => server.listen(0, r)); const at = `http://localhost:${server.address().port}`, old = (a) => (t) => t.split(a).join(`${a}Old`);
  const open = async (p, go) => { p.opens = 0; await go(); await p.waitForFunction(() => window.__ready || document.getElementById('load-again'), null, { timeout: 60000 }).catch(() => {}); return { ...await p.evaluate(() => ({ ready: !!window.__ready, text: document.getElementById('loading')?.hidden ? '' : document.getElementById('loading')?.textContent })), opens: p.opens }; };
  const visit = async () => { const c = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 0.5 }), p = await c.newPage(); p.on('framenavigated', () => { p.opens++; }); return [c, p]; };
  try {
    // 옛 판의 마을에 있는 동안 새 판이 올라오고, 그늘숲에 들어갔다가 곧바로 돌아온다
    const [c, p] = await visit(); edit = { '/src/hand.js': old('useHand'), '/src/main.js': old('useHand') }; const first = await open(p, () => p.goto(`${at}/`)); say('옛 판의 마을이 열려 있다', first.ready && first.opens === 1, first);
    edit = {}; same = 0; const wood = await open(p, () => p.goto(`${at}/wood.html`)); say('새 판의 그늘숲이 저절로 고쳐져 열린다', wood.ready && wood.opens === 2, wood); say('바뀌지 않은 파일은 다시 받지 않는다', same > 20, String(same));
    const home = await open(p, () => Promise.all([p.waitForNavigation({ waitUntil: 'commit' }), p.evaluate(() => document.getElementById('home').click())])); say('곧바로 돌아온 마을도 저절로 고쳐져 열린다', home.ready && home.opens === 2, home); await c.close();
    // 새로 받아도 고쳐지지 않으면 되풀이하지 않는다
    const [d, q] = await visit(); edit = { '/src/wood-play.js': (t) => `${t}\nexport const = 1;` }; const bad = await open(q, () => q.goto(`${at}/wood.html`)); await q.waitForTimeout(2500); const text = await q.evaluate(() => document.getElementById('loading').textContent);
    say('고쳐지지 않으면 한 번만 다시 열고 단추를 남긴다', !bad.ready && q.opens === 2 && text === '다 받지 못했습니다.다시 열기', { opens: q.opens, text }); await d.close();
  } finally { server.close(); server.closeAllConnections?.(); }
}
