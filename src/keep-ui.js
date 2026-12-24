// 마을 보관 창(2026-12-25, 22단계). 무엇을 담고 어떻게 되살리는지는 src/keep.js 에 있다. 보이는 것은 캔버스가 그린다(src/canvas-ui.js)
// 파일로 저장, 보내기(휴대폰의 공유 창), 글로 복사의 세 길을 둔다: 앱 안의 브라우저는 파일 내려받기를 막는 일이 많다
import { packVillage, packText, readPack, restoreVillage, swapBack, beforeDay, beforeParts, villageLine, sameRaw, keepDay, openTrades, KEEP_PARTS } from './keep.js';
import { SAVE_KEY } from './save.js';

const LAST_KEY = 'maeul:kept', TOLD_KEY = 'maeul:keep-told'; // 마지막으로 담은 때(이 브라우저), 새로 연 뒤에 알릴 말(이 탭)
export function createKeepUI({ guest, storage, toast, saveNow, blocked, hold }) {
  const $ = (id) => document.getElementById(id), opener = $('keep-action'), layer = $('keep-layer');
  if (!opener || !layer || guest || !storage) return;
  opener.hidden = false;
  try { const told = window.sessionStorage.getItem(TOLD_KEY); if (told) { window.sessionStorage.removeItem(TOLD_KEY); toast(told); } } catch { /* 알리지 못해도 된다 */ }
  // 브라우저가 자리가 모자랄 때 마을을 먼저 지우지 않게 부탁한다. 파이어폭스는 창을 띄워 묻으므로 부탁하지 않는다
  try { if (storage.getItem(SAVE_KEY) !== null && !/firefox/i.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); } catch { /* 없는 브라우저 */ }

  const views = ['keep-home', 'keep-read', 'keep-ask'], buttons = [...layer.querySelectorAll('button')], status = $('keep-status');
  let ready = null, pack = null, back = 'keep-home', busy = false, run = 0;
  const say = (text = '') => { status.textContent = text; };
  const work = (on) => { busy = on; for (const b of buttons) b.disabled = on; };
  const show = (view) => { for (const id of views) $(id).hidden = id !== view; };
  const rawNow = () => { try { return Object.fromEntries(KEEP_PARTS.map(({ key }) => [key, storage.getItem(key)])); } catch { return null; } };

  // 창을 열 때 미리 담아 둔다: 누른 다음에 담으면 보내기와 복사를 막는 브라우저가 있다
  async function prepare() {
    const mine = ++run; ready = null;
    const r = packVillage(storage); if (!r.ok) return r;
    try { const text = await packText(r.pack), out = { ok: true, text, raw: r.raw, skipped: r.skipped, at: r.pack.at }; if (mine === run) ready = out; return out; }
    catch { return { ok: false, reason: '마을을 담지 못했어요' }; }
  }
  const fresh = () => (ready && sameRaw(ready.raw, rawNow()) ? ready : null);
  function home() {
    show('keep-home'); $('keep-code').hidden = true; pack = null; $('keep-text').value = '';
    const day = beforeDay(storage); $('keep-back').hidden = !day;
    let last = null; try { last = storage.getItem(LAST_KEY); } catch { /* 모르면 적지 않는다 */ }
    $('keep-last').textContent = last && !Number.isNaN(Date.parse(last)) ? `마지막으로 담은 날은 ${keepDay(last)}이에요.` : '아직 담은 적이 없어요.';
  }
  async function open() {
    if (busy) return;
    const why = blocked(); if (why) { toast(why, 'error'); return; }
    saveNow(); home(); layer.hidden = false; say(); $('keep-file').focus();
    const r = await prepare(), n = openTrades(storage);
    if (!r.ok) say(r.reason + '.'); else if (r.skipped.length) say(`읽지 못한 「${r.skipped.join(', ')}」 기록은 빼고 담아요.`);
    else if (n) say('나눔 좌판에 내놓은 것은 담기지 않아요. 거둔 뒤에 담으세요.');
    $('keep-send').hidden = !(r.ok && navigator.canShare?.({ files: [fileOf(r)] }));
  }
  const close = () => { if (busy) return; run++; layer.hidden = true; pack = null; ready = null; $('keep-code').value = ''; $('keep-text').value = ''; $('menu-toggle').focus(); };
  // 한글 이름은 'download' 로 바뀌는 브라우저가 있어 영문으로 적는다
  const fileOf = (r) => new File([r.text], `maeul-${new Date(Date.parse(r.at) + 9 * 3600e3).toISOString().slice(0, 10)}.txt`, { type: 'text/plain' });
  const kept = (text) => { try { storage.setItem(LAST_KEY, new Date().toISOString()); } catch { /* 적지 못해도 담은 것은 그대로다 */ } $('keep-last').textContent = `마지막으로 담은 날은 ${keepDay(Date.now())}이에요.`; say(text); };
  // 담은 것을 건넨다. 그사이 기록이 바뀌었으면 다시 담는다
  const give = (fn) => async () => {
    if (busy) return; say();
    const r = fresh() || await prepare(); if (!r.ok) { say(r.reason + '.'); return; }
    await fn(r);
  };
  $('keep-file').addEventListener('click', give((r) => {
    const url = URL.createObjectURL(fileOf(r)), a = document.createElement('a');
    a.href = url; a.download = fileOf(r).name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    kept('파일로 저장했어요. 파일이 보이지 않으면 「글로 복사」를 쓰세요.');
  }));
  $('keep-send').addEventListener('click', give(async (r) => {
    try { await navigator.share({ files: [fileOf(r)], title: '보관한 마을' }); kept('보냈어요.'); }
    catch (error) { say(error?.name === 'AbortError' ? '' : '보내지 못했어요. 「글로 복사」를 쓰세요.'); }
  }));
  $('keep-copy').addEventListener('click', give(async (r) => {
    let done = false; try { await navigator.clipboard.writeText(r.text); done = true; } catch { /* 아래 방법으로 해 본다 */ }
    if (!done) { const box = $('keep-code'); box.value = r.text; box.hidden = false; box.focus(); box.select(); try { done = document.execCommand('copy'); } catch { /* 고른 채로 둔다 */ } }
    if (done) kept('복사했어요. 메모장에 붙여 넣어 두세요.'); else say('위의 글을 길게 눌러 모두 복사하세요.');
  }));

  // ---- 되살리기 ----
  $('keep-open').addEventListener('click', () => { if (busy) return; show('keep-read'); say(); });
  $('keep-cancel').addEventListener('click', () => { if (busy) return; home(); say(); });
  $('keep-pick').addEventListener('click', () => { if (!busy) $('keep-input').click(); });
  $('keep-input').addEventListener('change', async () => {
    const file = $('keep-input').files[0]; $('keep-input').value = ''; if (!file || busy) return;
    if (file.size > 8_000_000) { say('마을을 보관한 파일이 아니에요.'); return; }
    let text = null; try { text = await file.text(); } catch { say('파일을 읽지 못했어요.'); return; }
    await look(text);
  });
  $('keep-next').addEventListener('click', () => { if (!busy) look($('keep-text').value); });
  async function look(text) {
    const mine = ++run; ready = null; work(true); say('여는 중이에요.');
    const r = await readPack(text).catch(() => ({ ok: false, reason: '보관한 글을 읽지 못했어요' })); work(false);
    if (mine !== run || layer.hidden) return;
    if (!r.ok) { say(r.reason + '.'); return; }
    ask(`${keepDay(r.pack.at)}에 담은 마을이에요.`, villageLine(r.pack.parts), () => restoreVillage(storage, r.pack), '보관한 마을을 열었어요', 'keep-read');
  }
  $('keep-back').addEventListener('click', () => {
    if (busy) return; const parts = beforeParts(storage); if (!parts) { say('바꾸기 전의 마을을 읽지 못했어요.'); return; }
    ask('바꾸기 전의 마을로 돌아갈까요?', villageLine(parts), () => swapBack(storage), '바꾸기 전 마을로 돌아왔어요', 'keep-home');
  });
  function ask(when, what, go, told, from) {
    pack = { go, told }; back = from; show('keep-ask'); say();
    $('keep-when').textContent = when; $('keep-what').textContent = `그 마을: ${what}`; $('keep-now').textContent = `지금 마을: ${villageLine(rawNow())}`;
    $('keep-note').textContent = beforeDay(storage) && from === 'keep-read' ? '지금 마을은 남겨 둬요. 그전에 남겨 둔 마을은 없어져요.' : '지금 마을은 남겨 둬요. 마음이 바뀌면 되돌릴 수 있어요.';
    $('keep-yes').focus();
  }
  $('keep-no').addEventListener('click', () => { if (busy) return; if (back === 'keep-home') home(); else show(back); say(); });
  $('keep-yes').addEventListener('click', async () => {
    if (busy || !pack) return;
    const why = blocked(); if (why) { say(why); return; }
    const { go, told } = pack; saveNow(); hold(true); work(true); say('바꾸는 중이에요.');
    const r = await go().catch(() => ({ ok: false, stuck: true, reason: '마을을 바꾸지 못했어요. 새로 고쳐 주세요' }));
    if (!r.ok) { if (!r.stuck) hold(false); work(false); say(r.reason + '.'); return; }
    try { window.sessionStorage.setItem(TOLD_KEY, told); } catch { /* 알리지 못해도 된다 */ }
    // 공유 주소나 시험용 주소로 열었을 수도 있으니 지금 주소 그대로 새로 연다
    try { window.location.reload(); } catch { say('바꾸었어요. 화면을 새로 고쳐 주세요.'); }
  });
  opener.addEventListener('click', open); $('keep-close').addEventListener('click', close);
  layer.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Escape') close(); });
}
