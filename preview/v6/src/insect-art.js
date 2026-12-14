// 곤충 도감의 그림(2026-12-14 Claude). 종마다 다른 모양을 캔버스에 그린다. 확률·기록·크기 판정과 무관한 미술 자료다.
// 마을에 보이는 곤충 모형(village-life-view.js)은 움직임 종류 셋의 공통 모양에 색만 달라서, 종의 모습은 도감에서만 구별된다.
// 그림 파일을 받지 않으므로 요청이 실패해 그림이 비는 일이 없다. 색은 INSECTS 의 color 에서 가져온다.
import { INSECTS } from './village-life-rules.js';

const INK = '#4a382b';
const BACK = { flowers: '#f9e7dc', grass: '#e4eecb', rocks: '#e8e3d7', grove: '#dbebdc' };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// 색을 밝히거나(양수) 어둡게(음수) 한다
function tone(n, k) {
  const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
const E = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
const L = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
const fill = (g, c) => { g.fillStyle = c; g.fill(); };
const stroke = (g, c = INK, w = 2.2) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
// 왼쪽과 오른쪽에 같은 것을 그린다
const both = (g, draw) => { draw(); g.save(); g.scale(-1, 1); draw(); g.restore(); };
// 길을 따라 안쪽에만 띠를 칠한다(길을 잘라 낸 뒤 굵게 긋는다)
const band = (g, path, c, w) => { g.save(); path(); g.clip(); path(); stroke(g, c, w * 2); g.restore(); };

// ---- 나비: 위에서 본 모습, 머리가 위 ----
function forewing(g) { g.beginPath(); g.moveTo(3, -10); g.bezierCurveTo(18, -52, 60, -62, 72, -44); g.bezierCurveTo(78, -24, 42, -2, 3, 2); g.closePath(); }
function hindwing(g, tail) {
  g.beginPath(); g.moveTo(3, -2); g.bezierCurveTo(40, -6, 64, 12, 54, 34);
  if (tail) { g.bezierCurveTo(53, 46, 50, 58, 45, 68); g.bezierCurveTo(40, 58, 38, 50, 31, 45); g.bezierCurveTo(22, 46, 10, 38, 3, 14); }
  else g.bezierCurveTo(42, 52, 12, 42, 3, 14);
  g.closePath();
}
function flyBody(g, c) {
  E(g, 0, 2, 4.6, 23); fill(g, c); E(g, 0, -24, 5.4, 5.4); fill(g, c);
  both(g, () => { g.beginPath(); g.moveTo(2, -28); g.quadraticCurveTo(8, -46, 17, -53); stroke(g, c, 1.8); E(g, 17.5, -53.5, 2.3, 2.3); fill(g, c); });
}
function cabbage(g, c) {
  g.translate(0, 3); g.scale(0.84, 0.84);
  both(g, () => {
    hindwing(g); fill(g, tone(c, 0.3)); stroke(g, '#a39378', 1.8);
    forewing(g); fill(g, tone(c, 0.62));
    g.save(); forewing(g); g.clip(); E(g, 76, -54, 21, 18); fill(g, '#5a5048'); g.restore();
    forewing(g); stroke(g, '#a39378', 1.8);
    E(g, 44, -27, 4.6, 4.6); fill(g, '#5a5048');
  });
  flyBody(g, '#5a5048');
}
function swallow(g, c) {
  g.translate(0, -3);
  const dark = '#2f2622';
  both(g, () => {
    hindwing(g, true); fill(g, hex(c)); band(g, () => hindwing(g, true), dark, 9);
    for (const [x, y] of [[49, 24], [46, 38], [33, 40], [19, 35]]) { E(g, x, y, 3.1, 3.1); fill(g, '#7fb0ea'); }
    E(g, 9, 24, 3.6, 3.6); fill(g, '#d9573f');
    forewing(g); fill(g, hex(c));
    g.save(); forewing(g); g.clip();
    for (const [x, y] of [[30, -54], [52, -58], [72, -44], [68, -24], [46, -8]]) { L(g, [[3, -4], [x, y]]); stroke(g, dark, 2.8); }
    L(g, [[3, -10], [26, -48], [13, -12]]); g.closePath(); fill(g, dark);
    g.restore();
    band(g, () => forewing(g), dark, 6.5);
    for (const [x, y] of [[62, -47], [66, -36], [58, -24], [45, -14]]) { E(g, x, y, 2.2, 2.2); fill(g, tone(c, 0.35)); }
  });
  flyBody(g, dark);
}

// ---- 뛰는 곤충: 옆에서 본 모습, 머리가 오른쪽 ----
function legs(g, c, list) { for (const pts of list) { L(g, pts); stroke(g, c, 3.2); } }
function hopper(g, c) {
  g.translate(4, 6);
  const body = hex(c), deep = tone(c, -0.3), light = tone(c, 0.3);
  E(g, -4, 34, 64, 6); fill(g, 'rgba(74,56,43,.13)');
  legs(g, deep, [[[24, 8], [30, 24], [40, 27]], [[10, 10], [8, 26], [18, 29]]]);
  g.beginPath(); g.moveTo(-74, 2); g.quadraticCurveTo(-30, -17, 12, -14); g.lineTo(12, 12); g.quadraticCurveTo(-30, 15, -74, 2); g.closePath(); fill(g, body); stroke(g, deep, 2);
  for (const x of [-52, -38, -24, -10]) { L(g, [[x, -7 - (x + 60) * 0.06], [x - 2, 9]]); stroke(g, deep, 1.4); }
  g.beginPath(); g.moveTo(10, -15); g.quadraticCurveTo(-34, -30, -84, -7); g.quadraticCurveTo(-34, -9, 10, -5); g.closePath(); fill(g, light); stroke(g, deep, 1.8);
  E(g, 22, -2, 17, 15); fill(g, body); stroke(g, deep, 2);
  E(g, 44, -3, 13, 15.5); fill(g, body); stroke(g, deep, 2);
  E(g, 48, -10, 4.2, 5); fill(g, INK);
  both2(g, [[49, -18], [70, -40]], [[46, -18], [60, -46]], deep);
  // 뒷다리: 굵은 넓적다리와 가는 종아리
  E(g, -15, -18, 28, 8.5, 0.82); fill(g, body); stroke(g, deep, 2);
  L(g, [[-34, -39], [-55, 24], [-68, 27]]); stroke(g, deep, 3.4);
}
function both2(g, a, b, c) { L(g, a); stroke(g, c, 1.8); L(g, b); stroke(g, c, 1.8); }
function cricket(g, c) {
  g.translate(0, 8);
  const body = hex(c), deep = tone(c, -0.38), light = tone(c, 0.22);
  E(g, -2, 30, 60, 6); fill(g, 'rgba(74,56,43,.13)');
  legs(g, deep, [[[22, 8], [28, 22], [38, 25]], [[6, 10], [4, 24], [14, 27]]]);
  // 꼬리의 두 가닥
  both2(g, [[-48, 0], [-80, -10]], [[-48, 4], [-80, 12]], deep);
  E(g, -10, 1, 42, 14.5); fill(g, body); stroke(g, deep, 2);
  g.save(); E(g, -10, 1, 42, 14.5); g.clip(); E(g, -18, -10, 36, 11); fill(g, deep); for (const x of [-40, -28, -16, -4]) { L(g, [[x, -16], [x + 8, 0]]); stroke(g, light, 1.3); } g.restore();
  E(g, 34, 0, 15, 15); fill(g, tone(c, -0.18)); stroke(g, deep, 2);
  E(g, 39, -6, 3.8, 4.4); fill(g, INK);
  // 몸보다 긴 더듬이
  g.beginPath(); g.moveTo(42, -13); g.quadraticCurveTo(64, -40, 88, -34); stroke(g, deep, 1.7);
  g.beginPath(); g.moveTo(38, -14); g.quadraticCurveTo(10, -52, -52, -44); stroke(g, deep, 1.7);
  E(g, -20, -9, 25, 8, 0.66); fill(g, body); stroke(g, deep, 2);
  L(g, [[-39, -25], [-46, 22], [-58, 25]]); stroke(g, deep, 3.2);
}

// ---- 기는 곤충과 잠자리: 위에서 본 모습, 머리가 위 ----
function ladybird(g, c) {
  g.translate(0, -1);
  const dark = '#2f2622';
  E(g, 3, 12, 46, 46); fill(g, 'rgba(74,56,43,.13)');
  both(g, () => legs(g, dark, [[[36, -14], [54, -24]], [[43, 8], [60, 10]], [[35, 32], [51, 44]]]));
  E(g, 0, -45, 12, 8); fill(g, dark);
  both(g, () => { L(g, [[5, -51], [12, -60]]); stroke(g, dark, 1.8); });
  E(g, 0, -33, 27, 14); fill(g, dark);
  both(g, () => { E(g, 15, -36, 5.4, 4.2, -0.3); fill(g, '#f7f1e2'); });
  E(g, 0, 7, 44, 45); fill(g, hex(c)); stroke(g, tone(c, -0.4), 2.2);
  g.save(); E(g, 0, 7, 44, 45); g.clip();
  L(g, [[0, -40], [0, 54]]); stroke(g, tone(c, -0.45), 2);
  E(g, 0, -22, 7.5, 7.5); fill(g, dark);
  both(g, () => { for (const [x, y, r] of [[21, -8, 7.2], [25, 19, 8], [10, 36, 6]]) { E(g, x, y, r, r); fill(g, dark); } });
  E(g, -17, -12, 8, 15, 0.5); fill(g, 'rgba(255,255,255,.28)');
  g.restore();
}
function beetle(g, c) {
  g.translate(0, 1); g.scale(0.88, 0.88);
  const dark = '#2f3a34', warm = '#d8793f';
  const shell = () => { g.beginPath(); g.moveTo(0, -38); g.bezierCurveTo(27, -40, 29, -8, 25, 14); g.bezierCurveTo(21, 44, 8, 62, 0, 68); g.bezierCurveTo(-8, 62, -21, 44, -25, 14); g.bezierCurveTo(-29, -8, -27, -40, 0, -38); g.closePath(); };
  const neck = () => { g.beginPath(); g.moveTo(-17, -56); g.quadraticCurveTo(0, -61, 17, -56); g.quadraticCurveTo(27, -46, 25, -37); g.lineTo(-25, -37); g.quadraticCurveTo(-27, -46, -17, -56); g.closePath(); };
  E(g, 3, 10, 30, 58); fill(g, 'rgba(74,56,43,.13)');
  both(g, () => legs(g, dark, [[[22, -42], [40, -54], [46, -48]], [[26, -4], [46, -6], [52, 6]], [[22, 26], [40, 36], [42, 52]]]));
  E(g, 0, -60, 13, 8); fill(g, tone(c, -0.25)); both(g, () => { E(g, 11, -61, 4.2, 4.6); fill(g, INK); L(g, [[6, -66], [15, -76]]); stroke(g, dark, 1.8); });
  neck(); fill(g, hex(c)); shell(); fill(g, hex(c));
  // 등을 따라 내려가는 붉은 줄 둘
  g.save(); shell(); g.clip(); both(g, () => { g.beginPath(); g.moveTo(11, -38); g.bezierCurveTo(15, -6, 13, 30, 4, 60); stroke(g, warm, 5); }); E(g, -12, -8, 6, 26, 0.12); fill(g, 'rgba(255,255,255,.3)'); g.restore();
  g.save(); neck(); g.clip(); both(g, () => { L(g, [[10, -60], [11, -36]]); stroke(g, warm, 5); }); g.restore();
  L(g, [[0, -37], [0, 66]]); stroke(g, tone(c, -0.45), 1.8);
  neck(); stroke(g, tone(c, -0.45), 2); shell(); stroke(g, tone(c, -0.45), 2);
}
function dragonfly(g, c) {
  g.translate(0, -12);
  const deep = tone(c, -0.42), wing = 'rgba(255,255,255,.62)', vein = '#7b98a1';
  both(g, () => {
    for (const [x, y, rx, ry, rot, tip] of [[44, 0, 42, 11, 0.13, [78, 3]], [47, -20, 45, 9.5, -0.12, [84, -27]]]) {
      E(g, x, y, rx, ry, rot); fill(g, wing); stroke(g, vein, 1.6);
      L(g, [[6, y + (y ? 6 : -2)], [x + rx * 0.8 * Math.cos(rot), y + rx * 0.8 * Math.sin(rot)]]); stroke(g, vein, 1.1);
      E(g, tip[0], tip[1], 5, 2.2, rot); fill(g, deep);
    }
  });
  g.beginPath(); g.moveTo(-4.2, -2); g.lineTo(4.2, -2); g.lineTo(2.6, 76); g.quadraticCurveTo(0, 81, -2.6, 76); g.closePath(); fill(g, hex(c)); stroke(g, deep, 1.8);
  for (let y = 10; y < 72; y += 11) { L(g, [[-3.6, y], [3.6, y]]); stroke(g, deep, 1.3); }
  E(g, 0, -13, 10, 14); fill(g, hex(c)); stroke(g, deep, 1.8);
  both(g, () => { L(g, [[3, -20], [5, -4]]); stroke(g, deep, 2); });
  E(g, 0, -30, 9, 6); fill(g, tone(c, -0.2));
  both(g, () => { E(g, 6.5, -31, 7, 7.4); fill(g, deep); E(g, 8, -33.5, 2, 2.2); fill(g, 'rgba(255,255,255,.55)'); });
}
function stag(g, c) {
  g.translate(0, 5); g.scale(0.9, 0.9);
  const deep = tone(c, -0.5), dark = tone(c, -0.3);
  E(g, 3, 20, 36, 50); fill(g, 'rgba(74,56,43,.13)');
  both(g, () => legs(g, deep, [[[28, -14], [50, -26], [58, -14]], [[30, 16], [54, 14], [62, 28]], [[25, 44], [44, 55], [48, 70]]]));
  // 큰 턱: 안으로 굽고 안쪽에 작은 가지가 있다
  both(g, () => { g.beginPath(); g.moveTo(11, -40); g.quadraticCurveTo(38, -58, 15, -79); stroke(g, deep, 7.5); L(g, [[26, -60], [15, -61]]); stroke(g, deep, 5); });
  both(g, () => { L(g, [[17, -38], [28, -47], [35, -44]]); stroke(g, deep, 1.8); });
  E(g, 0, -33, 22, 11.5); fill(g, dark); stroke(g, deep, 2);
  both(g, () => { E(g, 17, -36, 3, 3.4); fill(g, INK); });
  E(g, 0, -14, 32, 13.5); fill(g, hex(c)); stroke(g, deep, 2);
  E(g, 0, 27, 30, 39); fill(g, hex(c)); stroke(g, deep, 2);
  g.save(); E(g, 0, 27, 30, 39); g.clip(); L(g, [[0, -14], [0, 68]]); stroke(g, deep, 2); E(g, -13, 12, 6, 22, 0.14); fill(g, 'rgba(255,255,255,.22)'); g.restore();
}

const DRAW = { cabbage, swallow, hopper, cricket, ladybird, beetle, dragonfly, stag };
export const INSECT_ART_IDS = Object.freeze(Object.keys(DRAW));

// 캔버스에 그 종의 그림을 그린다. 모르는 종이거나 캔버스를 쓸 수 없으면 아무것도 그리지 않고 false
export function drawInsectPortrait(canvas, id) {
  const sp = INSECTS.find((s) => s.id === id), draw = DRAW[id];
  const g = canvas?.getContext?.('2d');
  if (!sp || !draw || !g) return false;
  const w = canvas.width, h = canvas.height, r = Math.min(w, h) * 0.12;
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.closePath();
  fill(g, BACK[sp.habitat] || '#efe7d6');
  g.translate(w / 2, h / 2);
  const s = Math.min(w / 200, h / 170);
  g.scale(s, s);
  g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g, sp.color);
  g.restore();
  return true;
}
