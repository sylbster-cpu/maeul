// 뒤로 가기가 열린 창을 먼저 닫고, 빨리 두 번 누른 손가락이 막 연 창을 닫지 않는다. 돌아온 사람에게 거둘 것을 알린다(2026-12-27)
//   TOUCH=1 node tools/shot.mjs / shots/back 390 844 test/back.mjs
export default async function backTour(page, { out, logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg), ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const until = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
  await ready(); const url = page.url();
  const open = (id) => g((i) => !document.getElementById(i).hidden, id), here = () => page.url() === url;

  // 1. 수첩을 연 채 뒤로 가면 수첩만 닫힌다. 다시 열어도 그렇다
  for (const n of [1, 2]) {
    await page.locator('#fish-log').tap(); await until(() => !document.getElementById('fish-layer').hidden); await page.goBack({ timeout: 3000 }).catch(() => {});
    say(`수첩을 연 채 뒤로 가면 창만 닫힌다(${n})`, await until(() => document.getElementById('fish-layer').hidden, null, 4000) && here(), page.url());
  }
  // 2. 안내(dialog)와 메뉴도 같다. 창 위에 뜬 묻는 창은 그것만 닫힌다
  await page.locator('#open-guide').tap().catch(() => {}); const guide = await until(() => !!document.querySelector('dialog[open]'), null, 5000); const ripeText = await g(() => [...document.querySelectorAll('.guide-ripe')].map((e) => e.textContent)); await page.goBack({ timeout: 3000 }).catch(() => {});
  say('마을 안내도 뒤로 가기로 닫힌다', guide && await until(() => !document.querySelector('dialog[open]'), null, 4000) && here()); say('거둘 것이 없으면 안내에 적지 않는다(농원의 첫 사과만 있다)', ripeText.every((t) => /^거둘 것 \d+곳$/.test(t)), ripeText);
  await page.locator('#menu-toggle').tap(); await until(() => !document.getElementById('menu').hidden); await page.goBack({ timeout: 3000 }).catch(() => {}); say('메뉴도 뒤로 가기로 닫힌다', await until(() => document.getElementById('menu').hidden, null, 4000) && here());

  // 3. 「수첩」을 빨리 두 번 누르면 열린 채로 있다. 조금 뒤 바깥을 누르면 닫힌다
  const at = await page.locator('#fish-log').boundingBox(), x = at.x + at.width / 2, y = at.y + at.height / 2;
  await g(() => { const real = performance.now.bind(performance), at = real(); performance.now = () => at; window.__go = () => { delete performance.now; }; }); // 느린 기계에서도 두 누름이 곧바로 이어진 것으로 본다
  await page.touchscreen.tap(x, y); await until(() => !document.getElementById('fish-layer').hidden); await page.touchscreen.tap(x, y); await g(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  say('빨리 두 번 눌러도 수첩이 열려 있다', await open('fish-layer')); await g(() => window.__go()); await page.waitForTimeout(500); await page.touchscreen.tap(8, 8); say('조금 뒤 바깥을 누르면 닫힌다', await until(() => document.getElementById('fish-layer').hidden, null, 4000));

  // 4. 집 공유 창 위에서도 알림이 보인다
  await page.locator('#menu-toggle').tap(); await page.locator('#share-house').tap(); await until(() => !document.getElementById('share-layer').hidden); await page.locator('#share-copy').tap(); await until(() => !document.getElementById('toast').hidden); await page.waitForTimeout(400); await page.screenshot({ path: `${out}-toast.png` });
  const toast = await g(() => { const t = document.getElementById('toast').getBoundingClientRect(), p = document.querySelector('#share-layer .share-panel').getBoundingClientRect(); return { text: document.getElementById('toast').textContent, top: t.top, bottom: t.bottom, panel: p.top, z: getComputedStyle(document.getElementById('toast')).zIndex }; });
  say('창이 열려 있으면 알림이 창 앞의 위쪽에 뜬다', toast.top >= 0 && toast.top < 40 && Number(toast.z) >= 7, toast); await page.locator('#share-close').tap();

  // 5. 방에서 되돌리면 마당의 것이 되돌아갔다고 알린다
  const undone = await g(async () => { const G = window.__game, s = G.store.state.spaces.yard.objects, o = Object.values(s).find((v) => v.part); return o ? G.history.run([{ type: 'moveObject', space: 'yard', id: o.id, x: o.x, y: o.y, rot: ((o.rot || 0) + 2) & 3 }]).ok : null; });
  await page.locator('#place-toggle').tap(); await until(() => window.__game.character.place !== 'yard', null, 30000); await g(() => window.__game.input.setMode('build')); await page.waitForTimeout(300); await page.locator('#undo').tap();
  say('방에서 되돌리면 마당의 것이라고 알린다', undone && await until(() => /마당에서 한 것을 되돌렸습니다/.test(document.getElementById('toast').textContent), null, 5000), { undone, 말: await g(() => document.getElementById('toast').textContent) });

  // 6. 거둘 것이 있는 밭에 돌아오면 한 번 알리고 안내에 적는다. 같은 탭에서 다시 열면 되풀이하지 않는다
  await g(async () => { const m = await import('/src/farming.js'); const s = m.createFarmState(); s.plots[0] = { crop: 'turnip', at: Date.now() - 9 * 86400000 }; localStorage.setItem(m.FARM_KEY, m.serializeFarm(s)); sessionStorage.removeItem('maeul:told-ripe'); });
  const watch = () => page.addInitScript(() => { window.__said = []; const look = () => { const t = document.getElementById('toast'); if (t && !t.hidden && window.__said.at(-1) !== t.textContent) window.__said.push(t.textContent); requestAnimationFrame(look); }; requestAnimationFrame(look); });
  await watch(); await page.reload(); await ready(); say('돌아오면 밭에 거둘 것이 있다고 알린다', await until(() => window.__said.some((t) => /거둘 것이 있습니다/.test(t)), null, 40000), await g(() => window.__said));
  await page.locator('#open-guide').tap(); await until(() => !!document.querySelector('dialog[open]')); await page.waitForTimeout(400); await page.screenshot({ path: `${out}-guide.png` });
  say('안내의 밭에 거둘 칸의 수가 적힌다', await g(() => document.querySelector('[data-destination=farm] small').textContent) === '거둘 것 1곳', await g(() => document.querySelector('[data-destination=farm] small').textContent));
  await page.reload(); await ready(); await page.waitForTimeout(6000); say('같은 탭에서 다시 열면 되풀이하지 않는다', !(await g(() => window.__said.some((t) => /거둘 것이 있습니다/.test(t)))), await g(() => window.__said));

  // 7. 멀리 있는 곤충을 눌러도 골라져 있고, 다가간 뒤 멀리 떠나면 놓는다
  await page.locator('dialog[open] .life-close').tap().catch(() => {}); await until(() => !document.querySelector('dialog[open]'));
  if (await g(() => window.__game.view.place !== 'yard')) { await page.locator('#place-toggle').tap(); await until(() => window.__game.view.place === 'yard' && !document.querySelector('#scene').classList.contains('fading'), null, 40000); await page.waitForTimeout(500); }
  const far = await g(() => { const G = window.__game, L = G.life, i = L.insects.findIndex((b) => !b.cooldown), b = L.insects[i]; if (!b) return null; for (let r = 13; r > 9.5; r -= 0.5) for (let a = 0; a < 6.3; a += 0.3) { const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r; if (G.areaAt(x, z) !== 'meadow') continue; G.character.setPlace('yard', x, z, 0); G.view.snapFocus(x, z); L.action('life:bug:' + i); return { i, r }; } return null; });
  await page.waitForTimeout(600); say('멀리 있는 곤충도 누르면 골라진다', far && await g(() => [...document.querySelectorAll('.life-actions button')].some((b) => /다가가기|이쪽을 보는 중|경계하는 중/.test(b.textContent))), { far, 단추: await g(() => [...document.querySelectorAll('.life-actions button')].map((b) => b.textContent)), 말: await g(() => document.getElementById('toast').textContent) });

  // 8. 단추를 누른 자리를 곧바로 또 누르면 걷지 않는다
  await page.locator('#fish-log').tap(); await until(() => !document.getElementById('fish-layer').hidden); const shut = await page.locator('#fish-close').boundingBox(), cx = shut.x + shut.width / 2, cy = shut.y + shut.height / 2;
  const heldStill = await g(([x, y]) => { const c = document.querySelector('canvas#scene') || window.__game.view.canvas; const at = performance.now(); const click = new MouseEvent('click', { bubbles: true, detail: 1, clientX: x, clientY: y }); document.getElementById('fish-close').dispatchEvent(click); const el = document.elementFromPoint(x, y); for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: 'touch', button: 0, clientX: x, clientY: y })); return { on: el.tagName + '#' + el.id, walking: window.__game.character.walking, ms: performance.now() - at }; }, [cx, cy]);
  say('「닫기」를 이어 두 번 눌러도 걷지 않는다', heldStill.on.startsWith('CANVAS') && !heldStill.walking, heldStill);

  // 9. 주민과 이야기하는 동안에도 알림이 보인다
  await g(() => { const G = window.__game, p = G.neighbors.people.find((q) => q.who === 'dani').pos; G.character.setPlace('yard', p.x + 1.4, p.z, 0); G.view.snapFocus(p.x + 1.4, p.z); }); await until(() => document.querySelector('.life-actions [data-act=neighbor]')); await page.locator('.life-actions [data-act=neighbor]').tap(); await until(() => document.querySelector('[data-panel=neighbor][open]'));
  await g(() => window.__game.ui.toast('곤충이 달아났어요. 잠깐 멈춰 경계가 풀리기를 기다려 보세요')); await page.waitForTimeout(500); await page.screenshot({ path: `${out}-talk.png` });
  say('이야기하는 동안의 알림이 위쪽에 보인다', await g(() => { const r = document.getElementById('toast').getBoundingClientRect(); return r.top >= 0 && r.top < 40 && r.height > 0; }));
  say('페이지 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
