// 공동 쉼터의 나눔 좌판(15단계의 셋째 묶음): 조작 체험의 흉내 친구와 바꾸고, 내놓고, 거둔다. 서버와 내 기록은 쓰지 않는다
// TOUCH=1 node tools/shot.mjs "/shelter.html?preview=1" shots/trade 390 844 test/trade.mjs
export default async function trade(page, { out, logs }) {
  const g = (fn, arg) => page.evaluate(fn, arg), say = (text, ok, info = '') => logs.push(`${ok ? '통과 ' : '실패 '} ${text} ${typeof info === 'string' ? info : JSON.stringify(info)}`), wait = (ms) => page.waitForTimeout(ms);
  const tap = async (sel) => { await wait(400); const b = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
  const have = () => g(() => window.__shelterPreview.trades.bag.have()), note = () => g(() => document.querySelector('#trade-note')?.textContent), board = () => g(() => document.querySelector('#trade-board')?.textContent);
  const wide = page.viewportSize().width > page.viewportSize().height, saved = await g(() => JSON.stringify(Object.entries(localStorage).sort()));
  // 창 안의 단추가 창 밖으로 나가지 않고, 넘기지 않아도 고를 것이 보이는가
  const fits = () => g(() => { const p = document.querySelector('#trade-panel'), P = p.getBoundingClientRect(), list = document.querySelector('#trade-list').getBoundingClientRect(), plank = [...document.querySelectorAll('#trade-list .market-plank')].map((b) => list.bottom - b.getBoundingClientRect().bottom);
    return { inside: P.left >= 0 && P.right <= innerWidth && P.top >= 0 && P.bottom <= innerHeight, text: [...p.querySelectorAll('button strong,button small,.market-plank span')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), plank: Math.min(99, ...plank), tall: [...p.querySelectorAll('button')].every((b) => b.getBoundingClientRect().height >= 44) }; });
  const good = (f) => f.inside && !f.text.length && f.tall;
  await page.waitForFunction(() => window.__shelterPreview?.trades?.online);
  say('걷기 화면의 나눔 좌판 단추가 잘리지 않는다', await g(() => { const b = document.querySelector('#trade'); return b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 44; }));
  await tap('#trade'); await wait(500);
  const first = await g(() => ({ open: document.querySelector('#trade-panel').open, rows: [...document.querySelectorAll('[data-trade]')].map((b) => b.getAttribute('aria-label')) })), f1 = await fits();
  say('좌판에 친구가 내놓은 것이 보인다', first.open && first.rows.join('/') === '바람, 딸기 2개, 바라는 것 순무 3개/바람, 솔방울 1개, 그냥 드려요', first); say('좌판의 글이 잘리지 않고 창이 화면 안에 있다', good(f1), f1);
  await page.screenshot({ path: out + '-1-board.png' });
  const size = await g(() => { const r = document.querySelector('#trade-panel').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  // 바꾸기
  await tap('[data-trade]'); await wait(500); const f2 = await fits(); say('바꿀 것 둘을 나란히 보이고 한 번 더 묻는다', (await board()) === '바람의 것과 바꿀까요?' && good(f2) && f2.plank >= 0 && (await g(() => document.querySelectorAll('#trade-list .market-crate').length)) === 2, f2);
  await page.screenshot({ path: out + '-2-ask.png' });
  await tap('[data-act=buy]'); await page.waitForFunction(() => /받았습니다/.test(document.querySelector('#trade-note').textContent));
  const h1 = await have(); say('바꾸면 준 것이 줄고 받은 것이 는다', h1.turnip === 3 && h1.strawberry === 2 && (await note()) === '딸기 2개를 받았습니다.', { h1, note: await note() });
  // 끝난 거래를 낡은 화면으로 다시 받지 못한다
  const again = await g(async () => { const [id, d] = [...window.__previewTrades.docs][0]; const r = await window.__shelterPreview.trades.flow.take('0'.repeat(20), 'tree', { id, ...d }); return r; }); const h2 = await have(); say('끝난 거래를 다시 받아도 그대로다', again.state === 'no' && JSON.stringify(h1) === JSON.stringify(h2), again);
  // 가진 것이 모자란 거래
  await g(() => window.__previewTrades.friendPosts({ give: { id: 'apple', n: 1 }, want: { id: 'turnip', n: 9 } })); await page.waitForFunction(() => document.querySelectorAll('[data-trade]').length === 2); await tap('[data-trade]:nth-child(2)'); await wait(500);
  say('가진 것이 모자라면 바꾸기를 누를 수 없고 몇 개 모자란지 적는다', (await g(() => document.querySelector('[data-act=buy]').disabled)) && (await note()) === '순무 6개 모자랍니다.', await note()); await tap('[data-act=back]');
  // 내놓기: 창의 크기는 늘 같다
  await g(() => window.__previewTrades.keep()); await tap('[data-tab=offer]'); await wait(300); say('가진 것만 내놓을 수 있다', (await g(() => [...document.querySelectorAll('[data-give]')].map((b) => b.dataset.give).join())) === 'turnip,strawberry,sunflower' || (await g(() => document.querySelectorAll('[data-give]').length)) === 3, await g(() => [...document.querySelectorAll('[data-give]')].map((b) => b.dataset.give)));
  await tap('[data-give=turnip]'); await wait(300); await page.screenshot({ path: out + '-3-count.png' }); say('몇 개 내놓을지 고른다', (await board()) === '순무, 몇 개 내놓을까요?', await board());
  await tap('[data-count="3"]'); await wait(300); const f3 = await fits(); say('바라는 것을 고른다(그냥 주기가 맨 앞)', (await board()) === '무엇과 바꿀까요?' && good(f3) && (await g(() => document.querySelector('#trade-list button').dataset.want)) === 'none' && !(await g(() => document.querySelector('[data-want=turnip]'))), f3);
  await page.screenshot({ path: out + '-4-want.png' }); await tap('[data-want=strawberry]'); await wait(300); await tap('[data-count="1"]'); await wait(300); const f4 = await fits(); say('올리기 전에 한 번 더 묻는다', (await board()) === '이렇게 바꿀까요?' && good(f4) && f4.plank >= 0, f4);
  say('창의 크기가 단계마다 같다', JSON.stringify(size) === JSON.stringify(await g(() => { const r = document.querySelector('#trade-panel').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })), size);
  await tap('[data-act=buy]'); await page.waitForFunction(() => /올렸습니다/.test(document.querySelector('#trade-note').textContent)); const h3 = await have(); say('내놓은 것은 가진 것에서 빠진다', !h3.turnip, h3); await wait(300); await page.screenshot({ path: out + '-5-posted.png' });
  // 거두기
  const own = await g(() => [...document.querySelectorAll('[data-trade]')].findIndex((b) => b.getAttribute('aria-label').startsWith('내 것')) + 1); await tap(`[data-trade]:nth-child(${own})`); await tap('[data-act=cancel]'); await page.waitForFunction(() => /돌아왔습니다/.test(document.querySelector('#trade-note').textContent)); const h4 = await have(); say('거두면 돌아온다', h4.turnip === 3, { h4, note: await note() });
  // 창을 닫아 둔 사이 친구가 받는다
  const id = await g(async () => { const t = window.__shelterPreview.trades, r = await t.flow.post('0'.repeat(20), 'tree', { id: 'turnip', n: 1 }, { id: 'honey', n: 2 }); return r.id; }); await tap('#trade-panel .life-close'); await wait(400); say('닫으면 쉼터로 돌아온다', !(await g(() => document.querySelector('#trade-panel').open)));
  await g((x) => window.__previewTrades.friendTakes(x), id); await page.waitForFunction(() => document.getElementById('message').textContent.includes('꿀')); const h5 = await have(); say('친구가 받으면 알려 주고 바꾼 것이 들어온다', h5.honey === 2 && h5.turnip === 2, { h5, text: await g(() => document.getElementById('message').textContent) });
  // 한 번에 셋까지
  await g(async () => { const t = window.__shelterPreview.trades; for (const kind of ['turnip', 'sunflower', 'honey']) await t.flow.post('0'.repeat(20), 'tree', { id: kind, n: 1 }, null); }); await tap('#trade'); await tap('[data-tab=offer]'); await wait(300); say('한 번에 셋까지만 내놓는다', (await board()) === '한 번에 3개까지 내놓습니다.', await board());
  await tap('[data-tab=board]'); await wait(300); say('내가 내놓은 것이 뒤에 보인다', (await g(() => document.querySelectorAll('[data-trade]').length)) === 5, wide ? '가로' : '세로'); await page.screenshot({ path: out + '-6-mine.png' });
  // 친구가 여럿이면 누구에게 줄지 고른다
  await tap('[data-trade]:nth-child(3)'); await tap('[data-act=cancel]'); await page.waitForFunction(() => /돌아왔습니다/.test(document.querySelector('#trade-note').textContent)); await g(() => { window.__shelterPreview.state.members.star = 'carolCc12345678'; });
  await tap('[data-tab=offer]'); await tap('[data-give=strawberry]'); await tap('[data-count="1"]'); await tap('[data-want=none]'); await wait(400); const f5 = await fits(); say('친구가 여럿이면 누구에게 줄지 고른다', (await board()) === '누구에게 줄까요?' && good(f5) && f5.plank >= 0 && (await g(() => document.querySelectorAll('[data-to]').length)) === 3, f5); await page.screenshot({ path: out + '-7-whom.png' });
  await tap('[data-to=star]'); await wait(300); const asked = await board(); await tap('[data-act=buy]'); await page.waitForFunction(() => /올렸습니다/.test(document.querySelector('#trade-note').textContent)); say('고른 친구에게만 내놓는다', asked === '별에게 줄까요?' && (await g(() => [...document.querySelectorAll('[data-trade]')].some((b) => b.getAttribute('aria-label').startsWith('별에게')))) && (await g(() => [...window.__previewTrades.docs.values()].at(-1).to)) === 'carolCc12345678', asked);
  say('이 화면은 저장된 기록을 바꾸지 않는다', saved === (await g(() => JSON.stringify(Object.entries(localStorage).sort()))));
}
