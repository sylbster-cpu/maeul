// 예와 아니요를 묻는 창(2026-12-27). 브라우저의 기본 창은 게임의 그림이 아니어서 대신 쓴다. 보이는 것은 캔버스가 그린다(canvas-skins.js 의 .ask-box). three.js 를 부르지 않는다
// 부르는 쪽은 캔버스가 그리는 곳에 askRoot() 를 넣는다. 집을 통째로 바꾸는 물음은 답할 때까지 쪽이 멈춰야 하므로 기본 창을 그대로 쓴다(main.js)
const STYLE = `
.ask-box{box-sizing:border-box;width:min(88vw,360px);max-height:86dvh;margin:auto;padding:var(--pad,16px);border:2px solid #5a3820;border-radius:18px;background:#fff4d9;color:#4a2f1b;font:inherit;overflow:auto}
.ask-box::backdrop{background:#2b1a0c66}
.ask-box p{margin:4px 0 16px;font-size:16px;line-height:1.5;text-align:center;word-break:keep-all;overflow-wrap:anywhere;color:#4a2f1b}
.ask-box div{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ask-box button{min-height:48px;margin:0;padding:6px 10px 10px;border:1px solid #aa8659;border-radius:13px;background:#fffaec;color:#4a2f1b;font:inherit;font-size:15px}
.ask-box button.ask-yes{background:#f4b740}
body.canvas-ui .ask-box{opacity:0}body.canvas-ui .ask-box::backdrop{background:transparent}`;
let box = null, words = null, yes = null, no = null, answer = null;
export function askRoot() {
  if (box) return box;
  const make = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const style = make('style'), row = make('div'); style.textContent = STYLE; document.head.append(style);
  box = make('dialog', 'ask-box'); box.id = 'ask-box'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-labelledby', 'ask-text');
  words = make('p'); words.id = 'ask-text'; no = make('button', 'ask-no'); yes = make('button', 'ask-yes'); no.type = yes.type = 'button';
  no.addEventListener('click', () => settle(false)); yes.addEventListener('click', () => settle(true)); box.addEventListener('cancel', (e) => { e.preventDefault(); settle(false); }); box.addEventListener('close', () => { if (!box.open) settle(false); }); // 닫히자마자 다시 물었으면 그 물음을 건드리지 않는다
  row.append(no, yes); box.append(words, row); document.body.append(box); return box;
}
function settle(value) { const done = answer; answer = null; if (box.open) box.close(); done?.(value); }
// 답을 돌려주는 약속. 이미 묻고 있으면 앞의 물음은 아니요로 끝낸다. 처음 초점은 아니요에 있다
export function ask(text, { ok = '네', cancel = '아니요' } = {}) {
  askRoot(); settle(false); words.textContent = text; yes.textContent = ok; no.textContent = cancel;
  return new Promise((done) => { answer = done; box.showModal(); no.focus({ preventScroll: true }); });
}
