// 수첩의 곤충 칸(곤충 도감)을 실제 터치로 열어 본다(2026-12-16 Claude. 체험판의 preview/v6/insect-book-smoke.mjs 를 운영 시험 틀로 옮김.
// 같은 날 사용자 결정으로 도감이 메뉴의 따로 된 창에서 수첩의 셋째 칸으로 옮겨 가 여는 길과 창을 그에 맞춤).
//   TOUCH=1 node tools/shot.mjs / shots/insect-book 390 844 test/insect-book.mjs
// 수첩을 여러 상태(빔, 일부, 전부, 깨짐)로 심어 목록, 상세, 뒤로, 닫기, 화면 배치, 읽기 실패 안내, 저장을 건드리지 않는지를 본다.
// 실제로 곤충을 잡아 반영되는지도 본다(BOOK_CATCH=0 이면 건너뛴다).
const KEY = 'maeul:insects';
// 2026-12-24: 철 따라 찾아오는 세 종(노랑나비, 제비나비, 고추잠자리)이 더해졌다. 2026-12-26에 겨울의 네발나비까지 열두 종이다
const NAMES = ['흰나비', '호랑나비', '메뚜기', '귀뚜라미', '무당벌레', '비단벌레', '잠자리', '사슴벌레', '노랑나비', '제비나비', '고추잠자리', '네발나비'];
const PART = JSON.stringify({ version: 1, entries: { cabbage: { count: 3, best: 3.8, first: '2026-12-13' }, hopper: { count: 1, best: 3.1, first: '2026-12-12' }, stag: { count: 7, best: 5.6, first: '2026-12-11' } } });
const FULL = JSON.stringify({ version: 1, entries: Object.fromEntries([['cabbage', 3.4], ['swallow', 7.8], ['hopper', 3.2], ['cricket', 2.1], ['ladybird', 0.7], ['beetle', 3.0], ['dragonfly', 5.3], ['stag', 4.8], ['sulphur', 4.4], ['peacock', 9.1], ['darter', 4.0], ['comma', 5.4]].map(([id, s]) => [id, { count: 2, best: s, first: '2026-12-14' }])) });
const BROKEN = '{깨진 기록';

export default async function insectBook(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const raw = () => g((k) => window.localStorage.getItem(k), KEY);
  const put = (value) => g(([k, v]) => (v == null ? window.localStorage.removeItem(k) : window.localStorage.setItem(k, v)), [KEY, value]);
  const seed = async (value) => { await put(value); await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await frames(6); };
  // 수첩을 열고 곤충 칸을 누른다. 한 번 본 뒤로는(같은 접속) 수첩이 곤충 칸으로 열리므로 누르지 않는다
  const open = async () => {
    await page.locator('#fish-log').tap(); await page.waitForFunction(() => !document.getElementById('fish-layer').hidden, null, { timeout: 10000 }); await frames(3);
    if (await g(() => document.getElementById('log-tab-insect').getAttribute('aria-pressed')) !== 'true') { await page.locator('#log-tab-insect').tap(); await frames(3); }
  };
  const close = async () => { await page.locator('#fish-close').tap(); await frames(3); };
  const look = () => g(() => {
  const layer = document.getElementById('fish-layer'), d = layer.querySelector('.share-panel'), r = d.getBoundingClientRect(), c = document.getElementById('fish-close').getBoundingClientRect(), box = document.getElementById('log-insect');
  const blank = (x) => { const a = x.getContext('2d').getImageData(0, 0, x.width, x.height).data, seen = new Set(); for (let i = 0; i < a.length; i += 4 * 37) seen.add(a[i] + ',' + a[i + 1] + ',' + a[i + 2]); return seen.size < 4; };
  return {
    open: !layer.hidden, title: d.querySelector('h2')?.textContent, text: layer.hidden ? '' : d.innerText, heads: [...box.querySelectorAll('h3')].map((h) => h.textContent),
    tabs: [...d.querySelectorAll('.log-tabs button')].map((b) => b.textContent), pressed: d.querySelector('.log-tabs button[aria-pressed=true]')?.textContent, shown: !box.hidden,
    found: [...d.querySelectorAll('button.bug-card')].map((b) => b.textContent), unknown: [...d.querySelectorAll('.bug-unknown')].map((b) => b.textContent),
    pics: d.querySelectorAll('canvas.bug-pic').length, blank: [...d.querySelectorAll('canvas.bug-pic')].filter(blank).length,
    inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
    sideways: d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > window.innerWidth + 1,
    small: [...d.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((b) => b.height < 43.5 || b.width < 43.5).length,
    tiny: [...box.querySelectorAll('.bug-card span:not(.bug-mark), dd, dt, p')].map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 14).length,
    // 닫기가 내리지 않아도 창 안에 다 보이는가
    closeSeen: !!c && c.top >= r.top && c.bottom <= r.bottom + 1 && c.bottom <= window.innerHeight, scrolled: d.scrollTop,
    focus: document.activeElement?.className || document.activeElement?.id || document.activeElement?.tagName, focusBug: document.activeElement?.dataset?.bug || null,
  };
  });
  await ready();

  // 1. 빈 수첩
  await seed(null); await open();
  let v = await look();
  say('수첩의 칸은 채집·낚시·곤충·농사·이웃·발자취이고, 곤충 칸을 누르면 도감이 보인다', v.open && v.title === '수첩' && v.tabs.join() === '채집,낚시,곤충,농사,이웃,발자취' && v.pressed === '곤충' && v.shown, { 칸: v.tabs, 눌린칸: v.pressed });
  say('메뉴에는 곤충 도감 단추가 따로 없다', await g(() => ![...document.querySelectorAll('#menu button')].some((b) => b.textContent.includes('곤충'))));
  say('서식처 넷이 제목으로 보인다', JSON.stringify(v.heads) === JSON.stringify(['꽃밭', '키 큰 풀', '바위 주변', '작은 나무 군락']), v.heads);
  say('빈 수첩: 모두 같은 ? 카드이고 누를 수 없다', v.found.length === 0 && v.unknown.length === 12 && new Set(v.unknown).size === 1 && v.unknown[0].includes('아직 발견하지 못함'), v.unknown[0]);
  say('빈 수첩: 종 이름과 읽기 실패 안내가 없다', NAMES.every((n) => !v.text.includes(n)) && !v.text.includes('읽지 못했습니다'));
  say('창이 화면 안에 있고 가로로 밀리지 않는다', v.inside && !v.sideways);
  await close();
  say('닫으면 수첩 단추로 초점이 돌아간다', !(await look()).open && (await g(() => document.activeElement?.id)) === 'fish-log');

  // 2. 일부만 만난 수첩
  await seed(PART); await open(); v = await look();
  say('만난 종 셋만 그림 카드, 나머지 아홉은 ? 카드', JSON.stringify(v.found) === JSON.stringify(['흰나비', '메뚜기', '사슴벌레']) && v.unknown.length === 9, v.found);
  say('만나지 못한 종의 이름이 화면에 없다', ['호랑나비', '귀뚜라미', '무당벌레', '비단벌레', '잠자리'].every((n) => !v.text.includes(n)));
  say('그림 카드마다 그림이 그려져 있다', v.pics === 3 && v.blank === 0, { 그림: v.pics, 빈것: v.blank });
  say('목록: 화면 안, 가로로 밀리지 않음, 단추 44px, 글자 14px', v.inside && !v.sideways && v.small === 0 && v.tiny === 0, { 작은단추: v.small, 작은글자: v.tiny });
  say('목록: 내리지 않아도 닫기가 보인다', v.scrolled === 0 && v.closeSeen);
  await page.screenshot({ path: `${out}-list.png` });

  // 3. 상세와 뒤로
  await page.locator('button.bug-card', { hasText: '흰나비' }).tap(); await frames(3); v = await look();
  say('카드를 누르면 상세가 열린다', ['흰나비', '꽃밭', '잡아서 놓아준 횟수', '3회', '3.8cm', '처음 잡은 날', '2026.12.13', '살금살금'].every((t) => v.text.includes(t)) && v.pics === 1 && v.blank === 0, v.text.replace(/\n+/g, ' / ').slice(-110));
  say('상세: 목록으로 단추에 초점, 닫기가 보인다', v.focus === 'bug-back' && v.closeSeen, v.focus);
  say('상세: 화면 안, 가로로 밀리지 않음, 단추 44px, 글자 14px', v.inside && !v.sideways && v.small === 0 && v.tiny === 0, { 작은단추: v.small, 작은글자: v.tiny });
  await page.screenshot({ path: `${out}-detail.png` });
  await page.locator('.bug-back').tap(); await frames(3); v = await look();
  say('목록으로 돌아오면 보던 카드에 초점이 있다', v.found.length === 3 && v.focusBug === 'cabbage', v.focusBug);
  // 다른 칸을 보고 와도 곤충 칸이 그대로 그려진다. 다른 칸에 있는 동안 곤충 그림은 보이지 않는다
  await page.locator('#log-tab-fish').tap(); await frames(3); v = await look();
  const away = { shown: v.shown, pressed: v.pressed, text: v.text };
  await page.locator('#log-tab-insect').tap(); await frames(3); v = await look();
  say('낚시 칸을 보고 돌아와도 곤충 칸이 그대로다', !away.shown && away.pressed === '낚시' && !away.text.includes('흰나비') && v.shown && v.found.length === 3 && v.unknown.length === 9, { 낚시칸: away.pressed, 돌아온뒤: v.found });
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
  await g(() => { const o = Storage.prototype.getItem; window.__restoreGet = () => { Storage.prototype.getItem = o; }; Storage.prototype.getItem = function (k) { if (String(k) === 'maeul:insects') throw new Error('읽기 거부'); return o.call(this, k); }; });
  await open(); v = await look();
  say('읽기가 거부되면 전의 기록을 보이고 그렇다고 알린다', v.found.length === 4 && v.text.includes('지금 읽지 못했습니다'), v.found);
  await close(); await g(() => window.__restoreGet());
  await open(); v = await look();
  say('다시 읽히면 안내가 사라진다', v.found.length === 4 && !v.text.includes('읽지 못했습니다'));
  await close();
  await put(null); await open(); v = await look();
  say('저장된 기록이 비워졌으면 빈 도감이다(안내 없음)', v.found.length === 0 && v.unknown.length === 12 && !v.text.includes('읽지 못했습니다'));
  await close();

  // 5. 실제로 잡으면 도감에 반영된다(고르면 돌린다)
  if (process.env.BOOK_CATCH !== '0') {
    await seed(PART);
    const bug = await g(() => window.__game.life.insects.map((q, i) => ({ i, id: q.species.id, label: q.species.label, kind: q.species.kind, x: q.x, z: q.z })).find((q) => q.kind === 'crawl'));
    const before = JSON.parse(await raw()).entries[bug.id]?.count || 0;
    await g(([x, z]) => { window.__game.character.teleport(x, z); window.__game.view.snapFocus(x, z); }, [bug.x + 1.15, bug.z]); await frames(50);
    const visibleModels=await g(()=>{const game=window.__game,root=game.view.outside.getObjectByName('VillageLifePreview');
      return game.life.insects.every((b,i)=>{const slot=root?.children.find(c=>c.userData.special==='life:bug:'+i);return slot?.visible&&!!slot.getObjectByName('insect:'+b.species.id);});});
    say('초원의 실제 네 슬롯에 그 종의 모형이 연결된다',visibleModels);
    await page.screenshot({path:`${out}-world-insect.png`});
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
  say('모두 만난 수첩: 그림 카드 열둘, ? 카드 없음', v.found.length === 12 && v.unknown.length === 0 && v.pics === 12 && v.blank === 0 && NAMES.every((n) => v.found.includes(n)), { 카드: v.found.length, 빈그림: v.blank });
  const plateReady=await page.waitForFunction(()=>{const pics=[...document.querySelectorAll('canvas.bug-pic')];return pics.length===12&&pics.every(p=>p.dataset.portraitArt==='naturalist');},null,{timeout:15000}).then(()=>true,()=>false);
  say('자연 관찰 그림판 둘의 열두 종이 실제 캔버스에 로드된다',plateReady);
  say('열두 장: 화면 안, 가로로 밀리지 않음, 단추 44px, 내리지 않아도 닫기가 보인다', v.inside && !v.sideways && v.small === 0 && v.closeSeen);
  await page.screenshot({ path: `${out}-full.png` });
  await g(() => { const d = document.querySelector('#fish-layer .share-panel'); d.scrollTop = d.scrollHeight; }); await frames(3);
  v = await look();
  say('끝까지 내려도 닫기가 보이고 마지막 카드를 가리지 않는다', v.closeSeen && await g(() => { const d = document.querySelector('#fish-layer .share-panel'), c = document.getElementById('fish-close').getBoundingClientRect(), last = [...d.querySelectorAll('.bug-card')].at(-1).getBoundingClientRect(); return last.bottom <= c.top + 1; }));
  await page.screenshot({ path: `${out}-full-end.png` });
  await close();

  // 실제 Three.js에서 열두 종의 모델을 각각 렌더링하여 그림 예산과 화면을 함께 남긴다.
  const models=await g(async()=>{
    const [{createInsectModelFactory},{INSECTS},THREE]=await Promise.all([import(new URL('src/insect-model.js',location.href)),import(new URL('src/village-life-rules.js',location.href)),import(new URL('src/three.js',location.href))]);
    const proof=document.createElement('div');proof.id='insect-model-proof';
    proof.style.cssText='position:fixed;top:8px;left:8px;right:8px;z-index:99999;display:grid;grid-template-columns:repeat('+ (innerWidth>innerHeight?4:2) +',1fr);gap:6px;padding:8px;background:#f2eddf;pointer-events:none';
    const render=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});render.setSize(240,160);render.setClearColor(0xa4b58b);
    const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-.66,.66,.44,-.44,.01,20);
    camera.position.set(1.2,2,1.7);camera.lookAt(0,0,0);
    scene.add(new THREE.HemisphereLight(0xfff4df,0x768271,2.25));const sun=new THREE.DirectionalLight(0xffecd3,2.3);sun.position.set(-3,5,4);scene.add(sun);
    const make=createInsectModelFactory(),stats=[];
    for(const sp of INSECTS){const m=make(sp.id);m.animate(0,true);scene.add(m.root);render.render(scene,camera);
      const c=document.createElement('canvas');c.width=240;c.height=160;c.style.cssText='width:100%;display:block;border-radius:6px';const ctx=c.getContext('2d');ctx.drawImage(render.domElement,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data;
      const distinct=new Set();for(let i=0;i<data.length;i+=4*17)distinct.add(data[i]+','+data[i+1]+','+data[i+2]);
      stats.push({id:sp.id,calls:render.info.render.calls,triangles:render.info.render.triangles,colors:distinct.size});
      const label=document.createElement('div');label.style.cssText='font:14px sans-serif;text-align:center;color:#423c33';label.append(c,sp.label);proof.append(label);scene.remove(m.root);
    }
    render.dispose();document.body.append(proof);return stats;
  });
  say('3D 열두 종: 실제 렌더 결과가 있으며 개체마다 그리기 3회 이하·삼각형 1500개 이하',models.length===12&&models.every(m=>m.colors>8&&m.calls<=3&&m.triangles<=1500),models);
  await page.locator('#insect-model-proof').screenshot({path:`${out}-models.png`});await g(()=>document.getElementById('insect-model-proof').remove());

  // 7. 처음부터 깨진 기록: 이번 접속의 기록만 보이고, 그사이 저장소에 멀쩡한 기록이 들어와도 그것으로 덮지 않는다
  await seed(BROKEN); await open(); v = await look();
  say('깨진 기록으로 시작: 안내를 보이고 ? 카드만 보인다', v.text.includes('이번 접속의 기록만') && v.found.length === 0 && v.unknown.length === 12);
  await close();
  say('깨진 기록의 원문을 덮지 않는다', (await raw()) === BROKEN);
  await put(FULL); await open(); v = await look();
  say('이번 접속의 기록을 저장소의 것으로 바꿔 보이지 않는다', v.text.includes('이번 접속의 기록만') && v.found.length === 0, v.found.length);
  await close();
  // 8. 친구 집 구경 중(공유 링크)에도 수첩의 세 칸이 열리고 내 곤충 기록을 읽기만 한다
  // (GPT 검토 2026-12-16: 손님일 때는 곤충 칸을 그릴 함수가 없어 예외가 났다)
  await seed(PART);
  const link = await g(async () => {
    const { makeShareLink, PUBLIC_SHARE_URL } = await import('./src/share.js');
    const copy = structuredClone(window.__game.store.state); copy.house.roof = 'terracotta';
    return makeShareLink(copy, PUBLIC_SHARE_URL);
  });
  await Promise.all([page.waitForEvent('load'), g((hash) => { location.hash = hash; }, new URL(link).hash)]);
  await page.waitForFunction(() => window.__ready === true && document.getElementById('my-home').hidden === false, null, { timeout: 60000 }); await frames(6);
  const stored = () => g(() => JSON.stringify(Object.keys(window.localStorage).sort().map((k) => [k, window.localStorage.getItem(k)])));
  const kept = await stored(), errorsBefore = errors.length;
  await open(); v = await look();
  say('친구 집 구경 중에도 곤충 칸이 열리고 내 기록이 보인다', v.open && v.pressed === '곤충' && v.found.length === 3 && v.unknown.length === 9, { 눌린칸: v.pressed, 카드: v.found });
  await page.locator('button.bug-card', { hasText: '사슴벌레' }).tap(); await frames(3);
  const guestDetail = (await look()).text.includes('7회');
  await page.locator('#log-tab-gather').tap(); await frames(3); await page.locator('#log-tab-fish').tap(); await frames(3); await page.locator('#log-tab-insect').tap(); await frames(3); v = await look();
  say('구경 중 상세를 보고 세 칸을 오가도 오류가 없다', guestDetail && v.pressed === '곤충' && v.found.length === 3 && errors.length === errorsBefore, errors.slice(errorsBefore, errorsBefore + 2));
  await close();
  say('구경 중 수첩을 보아도 저장된 것이 바뀌지 않는다', (await stored()) === kept);
  await g(() => window.history.replaceState(null, '', window.location.pathname + window.location.search));
  await seed(null);
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
