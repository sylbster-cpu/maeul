// 철 따라 오는 곤충 네 종의 도감 그림판(assets/insect-guest-plates.webp, 4열×1행, 한 칸 512×384)을 만든다.
//   node tools/insect-guest-plates.mjs [나올 파일]
// 새 그림을 그리지 않는다. 늘 있는 여덟 종의 그림판(assets/insect-plates.webp)에서 세 칸을 골라 빛깔을 바꾼다(네발나비는 무늬와 가장자리도 바꾼다):
//   흰나비 → 노랑나비(날개를 노랗게), 호랑나비 → 제비나비(노란 면을 짙은 청록으로), 잠자리 → 고추잠자리(몸을 붉게),
//   흰나비 → 네발나비(날개를 주황으로 칠하고 짙은 테와 점, 들쭉날쭉한 가장자리를 더한다. 2026-12-26).
// 무늬와 생김새는 본래 종의 것이다(실제 종의 정확한 그림이 아니다). 그림판이나 빛깔을 바꾸면 다시 돌려 만든다.
// Playwright 의 Chromium 캔버스로 만든다(환경에 따라 WebP 바이트가 조금 다를 수 있다).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || path.join(root, 'assets/insect-guest-plates.webp');
const b64 = fs.readFileSync(path.join(root, 'assets/insect-plates.webp')).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
// 고르는 값(시험 삼아 바꿔 볼 때는 환경 변수 TUNE 에 JSON 으로 준다)
const P = { loose: 11, edge: 0.55, ppaper: 12, sat: 22, body: 11, ...JSON.parse(process.env.TUNE || '{}') };
let result;
try {
result = await page.evaluate(async ([b64, P]) => {
  const img = new Image(); img.src = 'data:image/webp;base64,' + b64; await img.decode();
  if (img.naturalWidth !== 2048 || img.naturalHeight !== 768) throw new Error('늘 있는 종의 그림판 크기가 2048×768 이 아닙니다');
  const W = 512, H = 384;
  const cell = (idx) => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, idx % 4 * W, Math.floor(idx / 4) * H, W, H, 0, 0, W, H); return c; };
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const toHsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, s, l, d * 255]; };
  const toRgb = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const map = (c, fn) => { const g = c.getContext('2d'), d = g.getImageData(0, 0, W, H), p = d.data; for (let i = 0; i < p.length; i += 4) { const n = i / 4, x = n % W, o = fn(p[i], p[i + 1], p[i + 2], x, (n - x) / W); if (o) { p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2]; } } g.putImageData(d, 0, 0); return c; };
  // 종이의 색(네 귀퉁이 평균)
  const paperOf = (c) => { const g = c.getContext('2d'), s = [0, 0, 0]; let n = 0; for (const [x, y] of [[6, 6], [502, 6], [6, 374], [502, 374]]) { const d = g.getImageData(x, y, 4, 4).data; for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; } } return s.map((v) => v / n); };
  // 종이인 곳: 가장자리에서 이어진, 종이 색에 가까운 점들(연필 선과 날개의 짙은 면에서 멈춘다)
  const paperMask = (c, tol) => { const p = c.getContext('2d').getImageData(0, 0, W, H).data, pa = paperOf(c), m = new Uint8Array(W * H), st = [];
    const near = (i) => Math.max(Math.abs(p[i * 4] - pa[0]), Math.abs(p[i * 4 + 1] - pa[1]), Math.abs(p[i * 4 + 2] - pa[2])) <= tol;
    for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1);
    while (st.length) { const i = st.pop(); if (m[i] || !near(i)) continue; m[i] = 1; const x = i % W, y = (i - x) / W; if (x > 0) st.push(i - 1); if (x < W - 1) st.push(i + 1); if (y > 0) st.push(i - W); if (y < H - 1) st.push(i + W); }
    return m; };
  // 가리개를 부드럽게(둘레 r 칸의 평균). 종이에 흩어진 작은 점은 평균이 낮아 빠진다
  const soften = (m, r) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; s += m[Y * W + X]; n++; } o[y * W + x] = s / n; } return o; };

  // 1) 노랑나비: 흰나비의 날개(종이가 아닌 밝은 곳)를 노랗게. 짙은 날개 끝과 점은 그대로 두고, 몸은 올리브빛이 돈다(모형의 몸 빛깔과 맞는다).
  // 좁게 본 종이(tol 7)는 날개의 가장자리를 정하고, 넓게 본 종이(tol LOOSE: 몸 둘레의 옅은 그늘까지 종이로 본다)에는 칠하지 않는다
  // (독립 검토 2026-12-24: 날개 밖 종이와 머리·배·더듬이 둘레에 노란 얼룩이 있었다)
  const sulphur = cell(0);
  { const m = soften(paperMask(sulphur, 7), 2), loose = soften(paperMask(sulphur, P.loose), 1), tint = [1.03, 0.955, 0.50];
    map(sulphur, (r, g, b, x, y) => { const i = y * W + x, k = clamp((P.edge - m[i]) / 0.3) * clamp((0.5 - loose[i]) / 0.5) * clamp((toHsl(r, g, b)[2] - 0.30) / 0.25);
      return k > 0 ? [Math.min(255, r * (1 - k + k * tint[0])), Math.min(255, g * (1 - k + k * tint[1])), b * (1 - k + k * tint[2])] : null; }); }
  // 2) 제비나비: 호랑나비의 노란 면을 짙은 청록으로. 검은 띠와 푸른·붉은 점은 그대로 둔다.
  // 종이(가장자리에서 이어진 종이색)는 건드리지 않으므로, 띠 안의 잿빛 노랑 점까지 낮은 채도에서 잡는다
  const peacock = cell(1);
  { const paper = soften(paperMask(peacock, P.ppaper), 1);
    map(peacock, (r, g, b, x, y) => { const [h, , l, d] = toHsl(r, g, b), i = y * W + x, body = clamp((Math.abs(x - 256) - P.body) / 5);
      // 몸(가운데 좁은 띠)은 청록으로 칠하지 않고 짙게만 한다(제비나비의 몸은 검다). 밝은 털일수록 더 많이 어둡게 해 결은 남긴다
      if (paper[i] > 0.5) return null;
      const solid = clamp((0.5 - paper[i]) / 0.3), dark = (1 - body) * solid * 0.8 * (y > 96 && y < 252 ? 1 : 0);
      const base = dark > 0 ? [r * (1 - dark) + 34 * dark * l, g * (1 - dark) + 36 * dark * l, b * (1 - dark) + 40 * dark * l] : [r, g, b];
      if (!(h > 24 && h < 78 && d > P.sat && l > 0.22) || body <= 0) return dark > 0 ? base : null;
      return mix(base, toRgb(197, 0.46, 0.085 + Math.max(0, l - 0.3) * 0.27), clamp((d - P.sat) / 18) * solid * body); }); }
  // 3) 고추잠자리: 잠자리의 몸(가운데 좁은 띠의 종이보다 짙은 곳)을 붉게. 가슴과 머리는 붉은 갈색, 날개는 그대로 둔다.
  // 가슴에서 배로 넘어가는 자리(y 112~146)는 띠의 너비와 빛깔을 고르게 잇는다(네모난 띠의 흔적이 남지 않게)
  const darter = cell(6);
  map(darter, (r, g, b, x, y) => { const l = toHsl(r, g, b)[2], u = clamp((y - 112) / 34), t = u * u * (3 - 2 * u), half = 28 - 15 * t, dx = Math.abs(x - 256);
    if (dx > half + 4 || y < 48 || l > 0.80) return null;
    const k = clamp((half + 4 - dx) / 4) * clamp((0.80 - l) / 0.12) * 0.93, ll = Math.min(0.58, l * 0.98);
    return mix([r, g, b], mix(toRgb(y < 86 ? 16 : 20, 0.50, ll), toRgb(5, 0.66, ll), t), k); });

  // 4) 네발나비: 흰나비의 날개를 주황으로. 가장자리는 톱니처럼 파고(파낸 자리는 종이), 안쪽에 짙은 테를 두르고, 털이 선 듯한 점을 흩는다
  const comma = cell(0);
  { const hard = paperMask(comma, 7), m = soften(hard, 2), loose = soften(paperMask(comma, P.loose), 1), pa = paperOf(comma);
    // 날개 밖에서 얼마나 떨어졌는지(칸 수). 위에서 아래로, 아래에서 위로 한 번씩 훑는다
    const far = new Float32Array(W * H); for (let i = 0; i < far.length; i++) far[i] = m[i] > 0.5 ? 0 : 1e4;
    const step = (i, j, d) => { if (far[j] + d < far[i]) far[i] = far[j] + d; };
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; step(i, i - 1, 1); step(i, i - W, 1); step(i, i - W - 1, 1.41); step(i, i - W + 1, 1.41); }
    for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; step(i, i + 1, 1); step(i, i + W, 1); step(i, i + W + 1, 1.41); step(i, i + W - 1, 1.41); }
    // 점: [가운데에서의 거리, 높이, 너비, 높이(반지름)]. 좌우가 같다
    const spots = [[92, 96, 13, 10], [58, 118, 9, 8], [96, 148, 9, 7], [70, 163, 8, 6], [128, 150, 8, 7], [62, 214, 7, 6], [92, 236, 7, 6], [120, 222, 7, 6], [84, 262, 6, 5]];
    map(comma, (r, gr, b, x, y) => { const i = y * W + x, dx = Math.abs(x - 256), k = clamp((P.edge - m[i]) / 0.3) * clamp((0.5 - loose[i]) / 0.5); if (k <= 0) return null;
      const side = clamp((dx - 60) / 40), outer = side * clamp(((y < 188 ? dx - 118 : Math.hypot(dx - 60, y - 200) - 62)) / 26); // 바깥쪽 가장자리만 판다
      const ang = y < 188 ? y / 15 : Math.atan2(y - 200, dx - 60) * 7, bite = outer * 8 * Math.max(0, Math.sin(ang * 1.9) * 0.75 + Math.sin(ang * 0.83 + 1) * 0.45);
      const gone = clamp(bite + 1 - far[i]) * (bite > 0.5 ? 1 : 0), l = toHsl(r, gr, b)[2], wing = clamp((l - 0.24) / 0.3) * clamp((dx - 13) / 7);
      let c = mix([r, gr, b], [Math.min(255, r * 0.93), gr * 0.60, b * 0.27], k * wing);
      const rim = clamp(1 - (far[i] - bite - 5) / 13) * clamp((dx - 34) / 30) * k; c = mix(c, [c[0] * 0.46, c[1] * 0.42, c[2] * 0.46], rim * 0.9);
      const fuzz = Math.abs(Math.sin(Math.round(dx) * 12.9898 + y * 78.233) * 43758.5453) % 1; let ink = 0;
      for (const [sx, sy, a, h] of spots) ink = Math.max(ink, clamp((1.22 - 0.2 * fuzz - Math.hypot((dx - sx) / a, (y - sy) / h)) / 0.35));
      c = mix(c, [c[0] * 0.27, c[1] * 0.27, c[2] * 0.36], ink * (0.9 + 0.1 * fuzz) * k);
      if (dx < 20) c = mix(c, [c[0] * 0.80, c[1] * 0.62, c[2] * 0.42], k * (1 - wing)); // 몸의 잿빛 털은 갈색으로
      return gone > 0 ? mix(c, pa, gone) : c; }); }

  const sheet = document.createElement('canvas'); sheet.width = W * 4; sheet.height = H;
  [sulphur, peacock, darter, comma].forEach((c, i) => sheet.getContext('2d').drawImage(c, i * W, 0));
  return { webp: sheet.toDataURL('image/webp', 0.9), png: sheet.toDataURL('image/png') };
}, [b64, P]);
} finally { await browser.close(); }
fs.writeFileSync(out, Buffer.from(result.webp.split(',')[1], 'base64'));
if (process.env.PNG) fs.writeFileSync(process.env.PNG, Buffer.from(result.png.split(',')[1], 'base64'));
console.log(`${path.relative(root, out)} ${fs.statSync(out).size}바이트`);
