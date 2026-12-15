// 체험판 V6 곤충 도감을 실제 터치로 열어 본다(2026-12-15 Claude, GPT 검토에서 다시 돌릴 수 있는 시험으로 남기라고 함).
//   node tools/serve.mjs 를 띄운 채  node preview/v6/insect-book-smoke.mjs
// 수첩을 여러 상태(빔, 일부, 전부, 깨짐)로 심어 목록, 상세, 뒤로, 닫기, 화면 배치, 저장을 건드리지 않는지를 본다.
// BOOK_SIZES="390x844,844x390,360x640,640x360" 으로 화면 크기를 고른다(기본은 세로와 가로 하나씩).
// BOOK_CATCH=1 이면 실제로 곤충을 잡아 도감에 반영되는지도 본다(곤충이 달아나면 실패하므로 CI 에서는 돌리지 않는다).
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = process.env.PREVIEW_URL || 'http://localhost:5173/preview/v6/';
const out = 'shots/preview-v6'; fs.mkdirSync(out, { recursive: true });
const sizes = (process.env.BOOK_SIZES || '390x844,844x390').split(',').map((s) => s.split('x').map(Number));
const KEY = 'maeul:insect-preview-v1';
const NAMES = ['흰나비', '호랑나비', '메뚜기', '귀뚜라미', '무당벌레', '비단벌레', '잠자리', '사슴벌레'];
const PART = JSON.stringify({ version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, hopper: { count: 1, best: 3.1, first: '2026-12-12' }, stag: { count: 7, best: 5.6, first: '2026-12-11' } } });
const FULL = JSON.stringify({ version: 1, entries: Object.fromEntries([['cabbage', 3.4], ['swallow', 7.8], ['hopper', 3.2], ['cricket', 2.1], ['ladybird', 0.7], ['beetle', 3.0], ['dragonfly', 5.3], ['stag', 4.8]].map(([id, s]) => [id, { count: 2, best: s, first: '2026-12-14' }])) });
const BROKEN = '{깨진 기록';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failures = 0;
try {
  for (const [width, height] of sizes) {
    const label = `book-${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: process.env.CALM === '1' ? 'reduce' : 'no-preference' });
    await context.route('**/*', (r) => (r.request().url().startsWith(new URL(base).origin + '/') ? r.continue() : r.abort()));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    let pass = 0, fail = 0;
    const say = (name, ok, extra = '') => { console.log(`${ok ? '통과' : '실패'}  ${label} ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`); ok ? pass++ : fail++; };
    const g = (fn, arg) => page.evaluate(fn, arg);
    const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
    const ready = () => page.waitForFunction(() => window.__ready === true && document.getElementById('loading')?.hidden, null, { timeout: 60000 });
    const raw = () => g((k) => window.localStorage.getItem(k), KEY);
    const put = (value) => g(([k, v]) => (v == null ? window.localStorage.removeItem(k) : window.localStorage.setItem(k, v)), [KEY, value]);
    const seed = async (value) => { await put(value); await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await frames(6); };
    const open = async () => { await page.locator('#menu-toggle').tap(); await frames(3); await page.locator('#menu button', { hasText: '곤충 도감' }).tap(); await page.waitForFunction(() => document.getElementById('village-life-panel')?.open, null, { timeout: 10000 }); await frames(3); };
    const close = async () => { await page.locator('#village-life-panel .life-close').tap(); await frames(3); };
    const look = () => g(() => {
      const d = document.getElementById('village-life-panel'), r = d.getBoundingClientRect(), c = d.querySelector('.life-close')?.getBoundingClientRect();
      const blank = (x) => { const a = x.getContext('2d').getImageData(0, 0, x.width, x.height).data, seen = new Set(); for (let i = 0; i < a.length; i += 4 * 37) seen.add(a[i] + ',' + a[i + 1] + ',' + a[i + 2]); return seen.size < 4; };
      return {
        open: d.open, title: d.querySelector('h2')?.textContent, text: d.innerText, heads: [...d.querySelectorAll('h3')].map((h) => h.textContent),
        found: [...d.querySelectorAll('button.bug-card')].map((b) => b.textContent), unknown: [...d.querySelectorAll('.bug-unknown')].map((b) => b.textContent),
        pics: d.querySelectorAll('canvas.bug-pic').length, blank: [...d.querySelectorAll('canvas.bug-pic')].filter(blank).length,
        inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        sideways: d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1,
        small: [...d.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((b) => b.height < 43.5 || b.width < 43.5).length,
        tiny: [...d.querySelectorAll('.bug-card span:not(.bug-mark), dd, dt, p')].map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 14).length,
        // 닫기가 내리지 않아도 창 안에 다 보이는가
        closeSeen: !!c && c.top >= r.top && c.bottom <= r.bottom + 1 && c.bottom <= window.innerHeight, scrolled: d.scrollTop,
        focus: document.activeElement?.className || document.activeElement?.id || document.activeElement?.tagName, focusBug: document.activeElement?.dataset?.bug || null,
      };
    });
    try {
      await page.goto(base + '?villager=1&hour=12', { waitUntil: 'domcontentloaded' }); await ready();

      // 1. 빈 수첩
      await seed(null); await open();
      let v = await look();
      say('메뉴의 곤충 도감을 누르면 열린다', v.open && v.title === '곤충 도감', v.title);
      say('서식처 넷이 제목으로 보인다', JSON.stringify(v.heads) === JSON.stringify(['꽃밭', '키 큰 풀', '바위 주변', '작은 나무 군락']), v.heads);
      say('빈 수첩: 모두 같은 ? 카드이고 누를 수 없다', v.found.length === 0 && v.unknown.length === 8 && new Set(v.unknown).size === 1 && v.unknown[0].includes('아직 발견하지 못함'), v.unknown[0]);
      say('빈 수첩: 종 이름과 읽기 실패 안내가 없다', NAMES.every((n) => !v.text.includes(n)) && !v.text.includes('읽지 못했습니다'));
      say('창이 화면 안에 있고 가로로 밀리지 않는다', v.inside && !v.sideways);
      await close();
      say('닫으면 메뉴 단추로 초점이 돌아간다', !(await look()).open && (await g(() => document.activeElement?.id)) === 'menu-toggle');

      // 2. 일부만 만난 수첩
      await seed(PART); await open(); v = await look();
      say('만난 종 셋만 그림 카드, 나머지 다섯은 ? 카드', JSON.stringify(v.found) === JSON.stringify(['흰나비', '메뚜기', '사슴벌레']) && v.unknown.length === 5, v.found);
      say('만나지 못한 종의 이름이 화면에 없다', ['호랑나비', '귀뚜라미', '무당벌레', '비단벌레', '잠자리'].every((n) => !v.text.includes(n)));
      say('그림 카드마다 그림이 그려져 있다', v.pics === 3 && v.blank === 0, { 그림: v.pics, 빈것: v.blank });
      say('목록: 화면 안, 가로로 밀리지 않음, 단추 44px, 글자 14px', v.inside && !v.sideways && v.small === 0 && v.tiny === 0, { 작은단추: v.small, 작은글자: v.tiny });
      say('목록: 내리지 않아도 닫기가 보인다', v.scrolled === 0 && v.closeSeen);
      await page.screenshot({ path: `${out}/${label}-list.png` });

      // 3. 상세와 뒤로
      await page.locator('button.bug-card', { hasText: '흰나비' }).tap(); await frames(3); v = await look();
      say('카드를 누르면 상세가 열린다', ['흰나비', '꽃밭', '잡아서 놓아준 횟수', '3회', '3.8cm', '처음 잡은 날', '2026.12.13', '살금살금'].every((t) => v.text.includes(t)) && v.pics === 1 && v.blank === 0, v.text.replace(/\n+/g, ' / ').slice(-110));
      say('상세: 목록으로 단추에 초점, 닫기가 보인다', v.focus === 'bug-back' && v.closeSeen, v.focus);
      say('상세: 화면 안, 가로로 밀리지 않음, 단추 44px, 글자 14px', v.inside && !v.sideways && v.small === 0 && v.tiny === 0, { 작은단추: v.small, 작은글자: v.tiny });
      await page.screenshot({ path: `${out}/${label}-detail.png` });
      await page.locator('.bug-back').tap(); await frames(3); v = await look();
      say('목록으로 돌아오면 보던 카드에 초점이 있다', v.found.length === 3 && v.focusBug === 'cabbage', v.focusBug);
      await page.locator('button.bug-card', { hasText: '메뚜기' }).tap(); await frames(3); v = await look();
      say('뛰는 곤충의 상세: 느리게 다가가라는 말이 있다', ['메뚜기', '키 큰 풀', '1회', '3.1cm', '2026.12.12', '살금살금', '정면'].every((t) => v.text.includes(t)), v.text.replace(/\n+/g, ' / ').slice(-120));
      await close();
      say('열고 닫아도 저장된 기록이 그대로다', (await raw()) === PART);

      // 4. 열려 있지 않은 동안 저장된 기록이 바뀐 경우(다른 탭을 흉내 내 저장소를 바로 고친다)
      const more = JSON.stringify({ version: 1, entries: { ...JSON.parse(PART).entries, ladybird: { count: 1, best: 0.7, first: '2026-12-14' } } });
      await put(more); await open(); v = await look();
      say('다른 곳에서 더해진 기록이 다시 열 때 보인다', v.found.length === 4 && v.found.includes('무당벌레') && !v.text.includes('읽지 못했습니다'), v.found);
      await close();
      await put(BROKEN); await open(); v = await look();
      say('그사이 깨진 원문이 들어오면 전의 기록을 보이고 그렇다고 알린다', v.found.length === 4 && v.text.includes('지금 읽지 못했습니다'), v.found);
      await page.locator('button.bug-card', { hasText: '사슴벌레' }).tap(); await frames(3); v = await look();
      say('상세에서도 그 안내가 남아 있다', v.text.includes('지금 읽지 못했습니다') && v.text.includes('7회'));
      await close();
      say('깨진 원문을 덮지 않는다', (await raw()) === BROKEN);
      await put(more);
      await g(() => { const o = Storage.prototype.getItem; window.__restoreGet = () => { Storage.prototype.getItem = o; }; Storage.prototype.getItem = function (k) { if (String(k).includes('insect-preview')) throw new Error('읽기 거부'); return o.call(this, k); }; });
      await open(); v = await look();
      say('읽기가 거부되면 전의 기록을 보이고 그렇다고 알린다', v.found.length === 4 && v.text.includes('지금 읽지 못했습니다'), v.found);
      await close(); await g(() => window.__restoreGet());
      await open(); v = await look();
      say('다시 읽히면 안내가 사라진다', v.found.length === 4 && !v.text.includes('읽지 못했습니다'));
      await close();
      await put(null); await open(); v = await look();
      say('저장된 기록이 비워졌으면 빈 도감이다(안내 없음)', v.found.length === 0 && v.unknown.length === 8 && !v.text.includes('읽지 못했습니다'));
      await close();

      // 5. 실제로 잡으면 도감에 반영된다(고르면 돌린다)
      if (process.env.BOOK_CATCH === '1') {
        await seed(PART);
        const bug = await g(() => window.__game.life.insects.map((q, i) => ({ i, id: q.species.id, label: q.species.label, kind: q.species.kind, x: q.x, z: q.z })).find((q) => q.kind === 'crawl'));
        const before = JSON.parse(await raw()).entries[bug.id]?.count || 0;
        await g(([x, z]) => { window.__game.character.teleport(x, z); window.__game.view.snapFocus(x, z); }, [bug.x + 1.15, bug.z]); await frames(50);
        const tapBtn = async (text) => { const el = page.locator('.life-actions button', { hasText: text }); if (await el.count()) { await el.first().tap(); return true; } return false; };
        await tapBtn('가까운 곤충 찾기'); await frames(12);
        const pressed = await tapBtn('잡기'); await frames(30);
        await open(); v = await look();
        const after = JSON.parse(await raw()).entries[bug.id]?.count || 0;
        say('잡은 종이 도감의 그림 카드로 보인다', pressed && after === before + 1 && v.found.includes(bug.label), { 종: bug.label, 전: before, 후: after });
        await page.locator('button.bug-card', { hasText: bug.label }).tap(); await frames(3);
        say('상세의 횟수가 저장된 기록과 같다', (await look()).text.includes(after + '회'));
        await close();
      }

      // 6. 모두 만난 수첩
      await seed(FULL); await open(); v = await look();
      say('모두 만난 수첩: 그림 카드 여덟, ? 카드 없음', v.found.length === 8 && v.unknown.length === 0 && v.pics === 8 && v.blank === 0 && NAMES.every((n) => v.found.includes(n)), { 카드: v.found.length, 빈그림: v.blank });
      say('여덟 장: 화면 안, 가로로 밀리지 않음, 단추 44px, 내리지 않아도 닫기가 보인다', v.inside && !v.sideways && v.small === 0 && v.closeSeen);
      await page.screenshot({ path: `${out}/${label}-full.png` });
      await g(() => { const d = document.getElementById('village-life-panel'); d.scrollTop = d.scrollHeight; }); await frames(3);
      v = await look();
      say('끝까지 내려도 닫기가 보이고 마지막 카드를 가리지 않는다', v.closeSeen && await g(() => { const d = document.getElementById('village-life-panel'), c = d.querySelector('.life-close').getBoundingClientRect(), last = [...d.querySelectorAll('.bug-card')].at(-1).getBoundingClientRect(); return last.bottom <= c.top + 1; }));
      await page.screenshot({ path: `${out}/${label}-full-end.png` });
      await close();

      // 7. 처음부터 깨진 기록: 이번 접속의 기록만 보이고, 그사이 저장소에 멀쩡한 기록이 들어와도 그것으로 덮지 않는다
      await seed(BROKEN); await open(); v = await look();
      say('깨진 기록으로 시작: 안내를 보이고 ? 카드만 보인다', v.text.includes('이번 접속의 기록만') && v.found.length === 0 && v.unknown.length === 8);
      await close();
      say('깨진 기록의 원문을 덮지 않는다', (await raw()) === BROKEN);
      await put(FULL); await open(); v = await look();
      say('이번 접속의 기록을 저장소의 것으로 바꿔 보이지 않는다', v.text.includes('이번 접속의 기록만') && v.found.length === 0, v.found.length);
      await close();
      await seed(null);
      say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
    } catch (e) { fail++; console.error(`실패  ${label} 도중에 멈춤 ${String(e)} ${JSON.stringify(errors.slice(0, 3))}`); await page.screenshot({ path: `${out}/${label}-failed.png` }).catch(() => {}); }
    console.log(`끝  ${label} 통과 ${pass} 실패 ${fail}`);
    failures += fail;
    await context.close();
  }
} finally { await browser.close(); }
if (failures) process.exitCode = 1;
