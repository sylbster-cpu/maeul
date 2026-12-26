// 화면의 단추와 창을 캔버스에 그린다(2026-12-24 사용자 결정 "모두 캔버스"). 규칙도 3D 도 다루지 않는다.
// 보이는 것은 모두 이 파일이 그린다. HTML 요소는 투명하게 남아 두 가지만 맡는다: 손가락이 누르는 자리, 화면을 읽어 주는 기능이 읽는 글.
// 캔버스를 쓸 수 없으면 body 에 canvas-ui 를 달지 않으므로 HTML 화면이 그대로 보인다.
import { skinFor, focusRing, LIP, PALETTE } from './canvas-skins.js';

// 움직임: 0.2초, 처음이 빠르고 끝이 느리다(2026-12-24 화면 기준 다섯째. assets/village-style.css)
export const MOVE = 200;
export const easeOut = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
// 나타날 때 살짝 커지며 떠오르는 것들
const POP = '.ask-box, .menu, .sheet, .help, .share-panel, .online-panel, .life-panel, .talk-choices, .panel, .lobby-panel, #sheet, #talk, .hint, .toast, .guide-walk, .life-actions';

const paths = new Map();
const path = (d) => { let p = paths.get(d); if (!p) { p = new Path2D(d); paths.set(d, p); } return p; };
const px = (v) => parseFloat(v) || 0;

// 글 한 덩이가 화면에서 몇 줄로 나뉘는지. rects(i) 는 i 번째 글자의 자리. 폭이 없는 글자(줄 끝의 빈칸)는 건너뛴다
export function splitLines(text, rectAt) {
  const lines = []; let line = null;
  for (let i = 0; i < text.length;) {
    const n = text.codePointAt(i) > 0xffff ? 2 : 1, r = rectAt(i, i + n);
    if (r && r.width > 0) {
      if (!line || Math.abs(r.top - line.top) > r.height * 0.5) { line = { text: '', left: r.left, top: r.top, height: r.height }; lines.push(line); }
      line.text += text.slice(i, i + n);
    }
    i += n;
  }
  return lines.map((l) => ({ ...l, text: l.text.replace(/\s/g, ' ') }));
}
// 폭에 맞게 줄이고 끝에 … 을 붙인다
export function fitText(text, width, measure) {
  if (measure(text) <= width) return text;
  const chars = [...text];
  while (chars.length && measure(`${chars.join('')}…`) > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

// sign: 지금 보이는 모습을 나타내는 글. 요소를 건드렸어도 이 글이 지난번과 같으면 다시 그리지 않는다(매 화면 자리를 새로 적는 이름표에 쓴다)
// onFail: 그리다가 오류가 나면 한 번 부른다. 부른 쪽이 HTML 화면으로 되돌린다(게임은 멈추지 않는다)
// skip: 그리지 않을 요소의 선택자(3D 화면, 따로 그리는 이름표). 때에 따라 바뀌면 함수로 준다
// fit: 그린 것이 있는 높이만큼만 캔버스를 둔다. 캔버스는 조금만 바뀌어도 통째로 넘겨지므로, 화면만 하면 단추 하나에 화면이 멈칫한다(2026-12-26 사용자 보고 "언제든 끊김")
export function createCanvasUI({ canvas, roots, scale = 3, win = window, sign = null, skip: without = '', fit = false, onFail = () => {} }) {
  const skipOf = typeof without === 'function' ? without : () => without; let skip = skipOf();
  const ctx = canvas?.getContext?.('2d');
  if (!ctx || typeof Path2D === 'undefined' || !ctx.roundRect) return null;
  const doc = win.document, range = doc.createRange();
  let texts = new WeakMap(); // 글마다 줄이 나뉘는 자리
  // fit: 지금 캔버스를 둔 높이와, 이번에 그린 것의 위아래 끝
  let area = null, lo = Infinity, hi = -Infinity, loose = 0;
  const mark = (top, bottom) => { if (top < lo) lo = top; if (bottom > hi) hi = bottom; };
  const off = new AbortController(), { signal } = off; // 그만둘 때 문서와 창에 건 것을 모두 뗀다
  let dirty = true, force = false, busyUntil = 0, colors = PALETTE.light, painted = 0, late = [], last = null;
  const now = () => win.performance.now();
  const calm = win.matchMedia('(prefers-reduced-motion: reduce)');
  // 단추마다 눌린 깊이(0~1). 누르면 1로, 떼면 0으로 0.2초 동안 간다
  const presses = new WeakMap(), fingers = new Map(); // fingers: 손가락마다 누르고 있는 단추(함께 누른 단추가 저마다 올라오게)
  const depth = (el) => { const p = presses.get(el); if (!p) return 0; const t = calm.matches ? 1 : (now() - p.at) / MOVE, v = p.from + (p.to - p.from) * easeOut(t); if (t < 1) dirty = true; else if (!p.to) presses.delete(el); return v; };
  const press = (el, to) => { presses.set(el, { from: depth(el), to, at: now() }); touch(); };
  // 막 나타난 것이 얼마나 떠올랐는가(0~1). 지난번 그림에 없던 것만 센다
  let seen = new Set(), before = null; const born = new WeakMap(), pops = new WeakMap();
  const risen = (el) => {
    let pop = pops.get(el); if (pop === undefined) { pop = el.matches(POP); pops.set(el, pop); } if (!pop || calm.matches) return 1;
    seen.add(el); if (before && !before.has(el)) born.set(el, now()); const at = born.get(el); if (at === undefined) return 1;
    const t = (now() - at) / MOVE; if (t >= 1) { born.delete(el); return 1; } dirty = true; return easeOut(t);
  };
  // 바뀐 뒤 몇 화면을 더 그린다(그림이 늦게 채워지거나 자리가 한 박자 뒤에 잡히는 것 때문에)
  const touch = (ms = 60) => { dirty = true; busyUntil = Math.max(busyUntil, now() + ms); };
  const inside = (node) => { const el = node.nodeType === 1 ? node : node.parentElement; const left = skip && el?.closest(skip); return !(left && !roots().includes(left)) && roots().some((r) => r && (r === node || r.contains(node))); };

  // 그리는 곳을 품은 요소. 그 이름(class)에 따라 안의 것이 숨거나 옮겨 간다(쉼터의 말하기를 열면 알림이 숨는다)
  const holds = (node) => roots().some((r) => r && r !== node && node.contains(r));
  // 지금 그리는 곳이 바뀐 때만 다시 그린다(요리 창처럼 빠진 곳의 변화는 넘긴다). 안내의 진행 막대는 자주 바뀌므로 한 번만 그린다
  const heed = (records) => {
    const mine = records.filter((m) => m.target === doc.body || m.target === doc.documentElement || inside(m.target) || (m.type === 'attributes' && holds(m.target))); if (!mine.length) return;
    if (mine.every((m) => (m.target.closest || m.target.parentElement?.closest) && (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('.guide-walk'))) dirty = true; else touch();
  };
  const observer = new win.MutationObserver(heed);
  const watched = new WeakSet(), around = new WeakSet();
  const watch = () => { for (const r of roots()) if (r && !watched.has(r)) { watched.add(r); observer.observe(r, { subtree: true, childList: true, characterData: true, attributes: true }); for (let up = r.parentElement; up && up !== doc.body; up = up.parentElement) if (!watched.has(up) && !around.has(up)) { around.add(up); observer.observe(up, { attributes: true }); } touch(); } };
  for (const node of [doc.body, doc.documentElement]) observer.observe(node, { attributes: true });
  for (const type of ['scroll', 'load', 'focusin', 'focusout', 'input']) doc.addEventListener(type, (e) => { if (e.target === doc || inside(e.target)) touch(); }, { capture: true, signal });
  for (const type of ['animationstart', 'transitionrun']) doc.addEventListener(type, (e) => { if (inside(e.target)) touch(700); }, { capture: true, signal });
  win.addEventListener('resize', () => touch(200), { signal });
  // 다른 앱에 다녀오면 휴대폰이 캔버스를 비워 두기도 한다. 돌아오면 다시 그린다
  for (const [node, type] of [[doc, 'visibilitychange'], [win, 'pageshow'], [canvas, 'contextrestored']]) node.addEventListener(type, () => { force = true; touch(300); }, { signal });
  win.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { force = true; touch(); }, { signal });
  const fontsIn = () => { texts = new WeakMap(); force = true; touch(); }; doc.fonts?.ready?.then(fontsIn); doc.fonts?.addEventListener?.('loadingdone', fontsIn, { signal });
  doc.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('button,summary,a'); if (b && inside(b) && !b.disabled) { fingers.set(e.pointerId, b); press(b, 1); } }, { capture: true, signal });
  for (const type of ['pointerup', 'pointercancel']) doc.addEventListener(type, (e) => { const b = fingers.get(e.pointerId); if (b && fingers.delete(e.pointerId) && ![...fingers.values()].includes(b)) press(b, 0); }, { capture: true, signal });

  function paintText(node, el, cs, k, ink) {
    const data = node.data; if (!data.trim()) return;
    const box = el.getBoundingClientRect(), font = `${cs.fontStyle} ${cs.fontWeight} ${px(cs.fontSize) * k}px ${cs.fontFamily}`;
    ctx.font = font; ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; ctx.fillStyle = ink || cs.color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const m = ctx.measureText('가'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
    const put = (text, x, y, h) => { mark(y, y + h); ctx.fillText(text, x, y + (h - up - down) / 2 + up); };
    if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
      put(fitText(data.trim(), el.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight), (t) => ctx.measureText(t).width), box.left + px(cs.paddingLeft) + px(cs.borderLeftWidth), box.top, box.height); return;
    }
    // 줄이 나뉘는 자리는 글, 글꼴, 폭이 같으면 그대로다(넘겨 보는 동안 다시 셈하지 않는다)
    const key = `${data}|${font}|${Math.round(box.width * 2)}|${Math.round(box.height * 2)}|${node.previousSibling?.textContent?.length || 0}`;
    let got = texts.get(node);
    if (!got || got.key !== key) {
      const rectAt = (a, b) => { range.setStart(node, a); range.setEnd(node, b); const all = range.getClientRects(); return all[all.length - 1]; };
      got = { key, lines: splitLines(data, rectAt).map((l) => ({ ...l, left: l.left - box.left, top: l.top - box.top })) }; texts.set(node, got);
    }
    for (const l of got.lines) put(l.text, box.left + l.left, box.top + l.top, l.height);
  }
  function paintSvg(svg, cs, ink) {
    const b = svg.getBoundingClientRect(), pad = px(cs.paddingLeft), r = { left: b.left + pad, top: b.top + pad, width: b.width - pad * 2, height: b.height - pad * 2 }, v = svg.viewBox.baseVal; if (!r.width || !v?.width) return;
    const k = Math.min(r.width / v.width, r.height / v.height); mark(b.top, b.bottom);
    ctx.save(); ctx.translate(r.left + (r.width - v.width * k) / 2 - v.x * k, r.top + (r.height - v.height * k) / 2 - v.y * k); ctx.scale(k, k);
    for (const s of svg.querySelectorAll('path,circle,ellipse,rect,line')) {
      const c = win.getComputedStyle(s), n = (a) => px(s.getAttribute(a)); let p;
      if (c.display === 'none') continue;
      if (s.tagName === 'path') p = path(s.getAttribute('d'));
      else { p = new Path2D(); if (s.tagName === 'rect') p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx')); else if (s.tagName === 'line') { p.moveTo(n('x1'), n('y1')); p.lineTo(n('x2'), n('y2')); } else p.ellipse(n('cx'), n('cy'), n('r') || n('rx'), n('r') || n('ry'), 0, 0, Math.PI * 2); }
      const group = s.closest('g[transform]')?.transform.baseVal.consolidate()?.matrix; ctx.save(); if (group) ctx.transform(group.a, group.b, group.c, group.d, group.e, group.f);
      if (c.strokeDasharray !== 'none') ctx.setLineDash(c.strokeDasharray.split(/[,\s]+/).map(px));
      const own = (v2) => (ink && v2 === c.color ? ink : v2);
      if (c.fill !== 'none') { ctx.fillStyle = own(c.fill); ctx.fill(p); }
      if (c.stroke !== 'none') { ctx.strokeStyle = own(c.stroke); ctx.lineWidth = px(c.strokeWidth) || 1; ctx.lineCap = c.strokeLinecap; ctx.lineJoin = c.strokeLinejoin; ctx.stroke(p); }
      ctx.restore();
    }
    ctx.restore();
  }
  function paintPicture(el) {
    const r = el.getBoundingClientRect(), img = el.tagName === 'IMG', w = img ? el.naturalWidth : el.width, h = img ? el.naturalHeight : el.height; if (!r.width || !w || !h || el.complete === false) return;
    const k = Math.min(r.width / w, r.height / h); mark(r.top, r.bottom); ctx.drawImage(el, r.left + (r.width - w * k) / 2, r.top + (r.height - h * k) / 2, w * k, h * k);
  }

  // 글을 적는 칸은 휴대폰 자판이 필요해 진짜 입력칸을 쓴다. 캔버스에 그 자리만 구멍을 내어 아래의 입력칸이 보이게 한다
  function hole(el, r, cs) {
    mark(r.top, r.bottom);
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.left, r.top, r.width, r.height, px(cs.borderTopLeftRadius)); ctx.clip(); ctx.clearRect(r.left, r.top, r.width, r.height); ctx.restore();
    ctx.beginPath(); ctx.roundRect(r.left, r.top, r.width, r.height, px(cs.borderTopLeftRadius)); ctx.lineWidth = 2; ctx.strokeStyle = el === doc.activeElement ? colors.wood : colors.paperEdge; ctx.stroke();
  }

  // clip: 넘기는 창의 보이는 자리. 그 밖의 단추와 줄은 그리지 않는다
  function paint(el, { root = false, ink = null, clip = null } = {}) {
    if ((el.hidden && !root) || (skip && !root && el.matches(skip))) return; // 건너뛰는 것도 묶음의 하나로 주면 그 차례에 그린다
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.clipPath.startsWith('inset(50%')) return;
    const r = el.getBoundingClientRect(), k0 = el.offsetWidth ? r.width / el.offsetWidth : 1, k = Math.abs(k0 - 1) > 0.04 ? k0 : 1;
    if (clip && (el.tagName === 'BUTTON' || el.tagName === 'LI') && (r.bottom < clip.top || r.top > clip.bottom || r.right < clip.left || r.left > clip.right)) return;
    const alpha = root ? 1 : Number(cs.opacity); if (alpha <= 0.01) return;
    ctx.save(); ctx.globalAlpha *= alpha;
    const up = risen(el); if (up < 1) { const x = r.left + r.width / 2, y = r.top + r.height / 2, s = 0.94 + 0.06 * up; ctx.globalAlpha *= up; ctx.translate(x, y + 8 * (1 - up)); ctx.scale(s, s); ctx.translate(-x, -y); }
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') hole(el, r, cs);
    else if (tag === 'IMG' || tag === 'CANVAS') paintPicture(el);
    else if (tag === 'svg') { skinFor(el, cs)(ctx, r, { el, cs, colors }); paintSvg(el, cs, ink); }
    else {
      let own = false, inset = 0; const down = el.paint && el.dataset.still ? 0 : depth(el); /* 눌러도 자리를 지키는 그림(내려오는 음의 줄) */ if (down) ctx.translate(0, (LIP - 1) * down);
      // 스스로 그리는 요소(요리 손질)는 paint 를 갖는다. live 면 움직이는 동안 계속 그린다
      if (el.paint) { mark(r.top, r.bottom); const next = el.paint(ctx, r, { colors, now: now() }); own = !!next?.own; if (next?.live) dirty = true; } // 다음 화면에도 그린다. 시간으로 재면 화면이 한 번 늦었을 때 움직임이 멈춘다
      else {
        const skin = skinFor(el, cs);
        if (skin && r.width > 0 && r.height > 0) { const next = skin(ctx, r, { el, cs, colors, down, k }); if (!next?.bare) mark(r.top, r.bottom); if (ctx.whole) { ctx.whole = false; mark(0, win.innerHeight); } if (next?.ink !== undefined) ink = next.ink; own = !!next?.own; inset = next?.inset || 0; }
      }
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const L = Math.max(inset, px(cs.borderLeftWidth)), T = Math.max(inset, px(cs.borderTopWidth)), R = Math.max(inset, px(cs.borderRightWidth)), B = Math.max(inset, px(cs.borderBottomWidth));
        clip = { left: r.left + L, top: r.top + T, right: r.right - R, bottom: r.bottom - B };
        ctx.beginPath(); ctx.roundRect(clip.left, clip.top, Math.max(0, clip.right - clip.left), Math.max(0, clip.bottom - clip.top), Math.max(0, px(cs.borderTopLeftRadius) - Math.max(2, inset))); ctx.clip();
      }
      const folded = tag === 'DETAILS' && !el.open; // 접힌 이야기는 제목만 그린다(안쪽 요소도 크기를 갖고 있다)
      if (!own) for (const node of el.childNodes) {
        if (folded && node.tagName !== 'SUMMARY') continue;
        if (node.nodeType === 3) paintText(node, el, cs, k, ink);
        else if (node.nodeType === 1 && node.tagName !== 'STYLE') {
          const z = Number(win.getComputedStyle(node).zIndex); // 앞으로 나온 것(메뉴, 낚은 카드)은 뒤에 그린다
          if (z > 0 && node.tagName !== 'BUTTON') late.push({ node, z, ink, clip, at: ctx.getTransform(), alpha: ctx.globalAlpha }); else paint(node, { ink, clip });
        }
      }
      if (cs.outlineStyle === 'solid' && !el.matches(':focus-visible')) { ctx.beginPath(); ctx.roundRect(r.left + 1, r.top + 1, r.width - 2, r.height - 5, Math.max(0, px(cs.borderTopLeftRadius) - 1)); ctx.lineWidth = px(cs.outlineWidth); ctx.strokeStyle = cs.outlineColor; ctx.stroke(); }
      // 아래로 더 있으면 가는 막대로 알린다(브라우저의 막대는 투명하다)
      if (/auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4) {
        const h = clip.bottom - clip.top - 20, bar = Math.max(24, (h * el.clientHeight) / el.scrollHeight), y = clip.top + 10 + ((h - bar) * el.scrollTop) / (el.scrollHeight - el.clientHeight);
        ctx.beginPath(); ctx.roundRect(clip.right - 5, y, 3, bar, 2); ctx.fillStyle = colors.wood; ctx.fill();
      }
      if (el === doc.activeElement && el.matches(':focus-visible')) focusRing(ctx, r, cs, colors);
    }
    ctx.restore();
  }

  let failed = false, shown = '';
  const EDGE = 32, STEP = 32, SLACK = 96, REST = 1500; // 그림자와 움직임의 여유, 높이를 맞추는 칸, 이만큼 남을 때만 줄인다, 줄이기 전에 기다리는 때(밀리초)
  function wanted() {
    const full = win.innerHeight; if (lo > hi) return { top: 0, bottom: STEP };
    return { top: Math.max(0, Math.floor((lo - EDGE) / STEP) * STEP), bottom: Math.min(full, Math.ceil((hi + EDGE) / STEP) * STEP) };
  }
  function place(next) {
    area = next; loose = 0; const full = next.top <= 0 && next.bottom >= win.innerHeight; // 화면을 다 쓰면 CSS 의 자리(위아래 0)를 그대로 따른다
    for (const [k, v] of [['top', `${next.top}px`], ['bottom', 'auto'], ['height', `${Math.max(1, next.bottom - next.top)}px`]]) if (full) canvas.style.removeProperty(k); else canvas.style.setProperty(k, v, 'important');
  }
  return {
    touch,
    stop() { failed = true; observer.disconnect(); off.abort(); },
    get painted() { return painted; },
    // 화면 하나가 끝날 때 부른다(main.js). 바뀐 것이 없으면 아무것도 하지 않는다
    update() {
      if (failed) return false;
      try { return this.draw(); } catch (error) { failed = true; observer.disconnect(); canvas.hidden = true; console.error('캔버스 화면을 그리지 못해 HTML 화면으로 바꿉니다', error); onFail(); return false; }
    },
    draw() {
      skip = skipOf(); watch(); heed(observer.takeRecords());
      // 그리는 곳의 묶음이 달라지면(창 하나가 빠지거나 더해지면) 그 자체로 다시 그린다
      const set = roots().map((r) => (r && !r.hidden ? r.id || r.className || r.tagName : '-')).join('|') + skip; if (set !== shown) { shown = set; touch(); }
      if (!dirty && now() > busyUntil && !(loose && now() - loose > REST)) return false;
      if (sign) { const s = `${sign()}|${canvas.clientWidth}x${canvas.clientHeight}`; if (s === last && !force) { dirty = false; return false; } last = s; force = false; }
      dirty = false; painted++; let done = this.paint(); if (!fit || !done) return done;
      const next = wanted(), short = !area || next.top < area.top || next.bottom > area.bottom, spare = area ? area.bottom - area.top - (next.bottom - next.top) : 0;
      if (short || (loose && now() - loose > REST && spare > SLACK)) { place(next); done = this.paint(); } else if (spare <= SLACK) loose = 0; else loose ||= now();
      return done;
    },
    paint() {
      lo = Infinity; hi = -Infinity;
      // 캔버스가 실제로 놓인 자리와 크기를 쓴다(안전 영역의 여백, 두 손가락 확대, 자판이 뜬 때에도 누르는 자리와 맞게)
      const at = canvas.getBoundingClientRect(), w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(scale, win.devicePixelRatio || 1), cw = Math.round(w * ratio), ch = Math.round(h * ratio);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      const theme = doc.documentElement.dataset.theme; colors = theme === 'dark' || (!theme && win.matchMedia('(prefers-color-scheme: dark)').matches) ? PALETTE.dark : PALETTE.light;
      if (!cw || !ch) return false;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch); ctx.setTransform(ratio, 0, 0, ratio, -at.left * ratio, -at.top * ratio); ctx.globalAlpha = 1;
      seen = new Set();
      for (const root of roots()) {
        if (!root || root.hidden || (root.tagName === 'DIALOG' && !root.open)) continue;
        late = []; paint(root, { root: true });
        for (let list = late; list.length; list = late) { late = []; for (const { node, ink, clip, at, alpha } of list.sort((a, b) => a.z - b.z)) { ctx.save(); ctx.setTransform(at); ctx.globalAlpha = alpha; paint(node, { ink, clip }); ctx.restore(); } } // 창과 함께 떠오르고 옅어진다
      }
      before = seen;
      return true;
    },
  };
}

// 머리 위 이름표와 말풍선. 걷는 동안 화면마다 움직이므로 하나에 작은 캔버스 하나씩 두고, 움직일 때는 다시 그리지 않고 자리만 옮긴다
// (2026-12-26. 전에는 화면만 한 캔버스에 화면마다 다시 그려 이웃이 보이는 곳에서 걷는 내내 멈칫했다)
// host: 캔버스를 담을 곳. box: 이름표들이 든 요소를 돌려주는 함수
export function createTagsUI({ host, box, scale = 2, win = window, onFail = () => {} }) {
  const PAD = 16, made = new Map(), doc = win.document; let sizes = 0, failed = false, spot = '';
  const again = () => { sizes++; }; win.addEventListener('resize', again); doc.fonts?.ready?.then(again); doc.fonts?.addEventListener?.('loadingdone', again);
  function add(tag) {
    const wrap = doc.createElement('div'), canvas = doc.createElement('canvas'); wrap.style.cssText = 'position:absolute;left:0;top:0;will-change:transform'; canvas.style.cssText = `position:absolute;left:${-PAD}px;top:${-PAD}px`; wrap.append(canvas); host.append(wrap);
    const e = { wrap, canvas, key: '', sizes: -1, order: -1 }; e.ui = createCanvasUI({ canvas, roots: () => [tag], scale, win, sign: () => e.key, onFail }); made.set(tag, e); return e;
  }
  return {
    stop() { failed = true; for (const e of made.values()) e.ui?.stop(); },
    get painted() { let n = 0; for (const e of made.values()) n += e.ui?.painted || 0; return n; },
    canvasOf: (tag) => made.get(tag)?.canvas ?? null, // 자동 시험이 읽는다
    update() {
      if (failed) return; const from = box(); let any = false, order = 0;
      for (const [tag, e] of made) if (tag.parentElement !== from) { e.ui?.stop(); e.wrap.remove(); made.delete(tag); }
      if (from) for (const tag of from.children) {
        order++; let e = made.get(tag); if (tag.hidden) { if (e && !e.wrap.hidden) e.wrap.hidden = true; continue; }
        e ||= add(tag); any = true; if (e.wrap.hidden) e.wrap.hidden = false;
        const css = tag.style, move = css.transform, key = `${tag.innerHTML}|${tag.className}|${tag.dataset.mark || ''}|${move ? css.cssText.replace(move, '') : css.cssText}`;
        if (e.key !== key || e.sizes !== sizes) { e.key = key; e.sizes = sizes; const w = tag.offsetWidth, h = tag.offsetHeight; Object.assign(e.wrap.style, { width: `${w}px`, height: `${h}px` }); Object.assign(e.canvas.style, { width: `${w + PAD * 2}px`, height: `${h + PAD * 2}px` }); }
        if (e.move !== move) e.wrap.style.transform = e.move = move;
        const level = order + (tag.classList.contains('say-bubble') ? 1000 : 0); if (e.order !== level) e.wrap.style.zIndex = String(e.order = level); // 뒤에 있는 것이 위에, 말풍선은 이름표보다 위에 그려진다
      }
      if (!any) return;
      const r = from.getBoundingClientRect(), at = `${r.left}|${r.top}|${r.width}|${r.height}`; if (at !== spot) { spot = at; for (const [k, v] of [['left', r.left], ['top', r.top], ['width', r.width], ['height', r.height]]) host.style.setProperty(k, `${v}px`, 'important'); }
      for (const e of made.values()) if (!e.wrap.hidden) e.ui?.update();
    },
  };
}
