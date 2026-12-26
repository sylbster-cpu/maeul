// 네 사람의 옷(2026-12-26 사용자가 올린 그림). 몸(villager-art.js)에 얹는 조각만 있다. 결 같은 잔무늬는 휴대폰 크기에서 보이지 않아 만들지 않는다
//   나와 친구(null): 지퍼 달린 후드 점퍼, 가슴 배지, 앞코가 흰 운동화. braids 단이: 둥근 깃, 나무 단추 외투, 걷은 초록 바지
//   short 해솔: 끈 달린 후드 비옷. curls 보름: 나무 단추 외투(깃 자리에 목도리), 굽 낮은 신
// flare: 아랫단이 벌어진 만큼, cuff: 소매 끝의 빛깔(null 이면 옷감), roll: 걷은 바짓단의 빛깔, toe·lace: 앞코와 끈의 빛깔
const JUMPER = { flare: 0, band: true, cuff: 0xf1dfbd, pants: 0x565844, roll: null, shoe: 0x7a4f36, sole: 0xeadfc6, toe: 0xf3e9d4, lace: 0xf3e9d4 };
export const WEAR = {
  braids: { flare: .030, cuff: null, pants: 0x35664d, roll: 0x5f8f70, shoe: 0x94622f, sole: 0x4b3827, lace: 0x5a3b22 },
  short: { flare: .012, cuff: null, pants: 0x5a5b3a, roll: null, shoe: 0x6a4a35, sole: 0x3a3029, lace: 0x3a2a20 },
  curls: { flare: .022, cuff: null, pants: 0x66553a, roll: 0x7d6b4c, shoe: 0x503a30, sole: 0xb99f7c, lace: null },
};
export const wearOf = look => WEAR[look] || JUMPER;

// kit: 몸을 만드는 도우미(villager-art.js). mat 1 은 옷감의 빛깔을 따르는 재질이다
export function dress(T, { add, ell, tube, onTorso, chest }, look) {
  const CLOTH = 1, WOOD = 0x8a5a30, SEAM = 0xd2d2d2;
  const band = (points, wide, ix = []) => { for (let j = 0; j < points.length / 3 / wide - 1; j++) for (let i = 0; i < wide - 1; i++) { const a = j * wide + i, c = a + wide; ix.push(a, c, a + 1, a + 1, c, c + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(points, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  // 옷 위에 덧댄 천. x 는 가운데의 자리(반지름 .26 의 각도로 바꾼다), lean 은 아래로 갈수록 바깥으로 기운 만큼
  function patch(x, top, w, h, out, shade, lean = 0, color = 0xffffff, mat = CLOTH) {
    const p = [], n = 4;
    for (const [v, o] of [[0, -.004], [0, out], [.86, out], [1, out * .6], [1, -.004]]) for (let i = 0; i <= n; i++) { const q = i / n * 2 - 1, edge = v > .8 ? .90 : 1; p.push(...onTorso(top - h * v, Math.asin(Math.max(-1, Math.min(1, (x + q * w * edge + lean * v) / .26))), Math.abs(q) === 1 ? o * .45 : o)); }
    add(band(p, n + 1), chest, color, mat, null, (a, y, z, c) => c.multiplyScalar(shade));
  }
  // 후드: 앞이 트이고 뒤로 갈수록 두툼하게 처진다. lining 은 안쪽의 빛깔
  function hood(open, fat, lining) {
    const p = [], q = [], along = 15, around = 6;
    for (let i = 0; i <= along; i++) {
      const u = i / along, a = open + (Math.PI * 2 - open * 2) * u, back = Math.max(0, -Math.cos(a)), r = i === 0 || i === along ? .004 : .036 + fat * back * back, /* 앞의 두 끝은 오므려 막는다(열어 두면 낮은 각도에서 속이 비어 보인다) */ [x, , z] = onTorso(1.10, a), y = 1.108 - .035 * (1 - back) * (1 - Math.abs(Math.sin(a))) - .030 * back * back, k = 1 + (.012 + fat * .55 * back) / Math.hypot(x, z);
      for (let j = 0; j <= around; j++) { const t = j / around * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), l = Math.hypot(x, z); p.push(x * k + x / l * c * r, y + s * r * (1.15 - .25 * back) - (c > 0 ? back * .035 * c : 0), z * k + z / l * c * r); }
      if (lining) for (const [m, dy] of [[.66, .000], [.98, .028 + .012 * back]]) q.push(x * k * m, y + dy, z * k * m);
    }
    add(band(p, around + 1), chest, 0xffffff, CLOTH, null, (x, y, z, c) => c.multiplyScalar(.80 + 1.7 * Math.max(0, Math.min(.13, y - 1.03))));
    if (lining) { const g = band(q, 2); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); add(g, chest, lining); }
  }
  const front = (y, x = 0, out = 0) => onTorso(y, Math.asin(x / .26), out);
  // 앞의 여밈: 옷 위에 붙은 가는 띠
  const down = (from, to, x, out, color, r, n = 5) => { const p = []; for (let i = 0; i < n; i++) { const y = from + (to - from) * i / (n - 1); for (const [dx, o] of [[-r, out], [0, out + r], [r, out]]) p.push(...front(y, x + dx, o)); } add(band(p, 3), chest, color); };
  // 옷 위에 붙인 납작한 동그라미. 몸통이 납작한 타원이라 겉면의 방향으로 돌린다
  const disc = (y, x, out, rx, ry, color, n = 10) => { const [a, b, c] = front(y, x, out), m = new T.Matrix4().makeRotationY(Math.atan2(a / .243 ** 2, c / .169 ** 2)).setPosition(a, b, c); add(new T.CircleGeometry(1, n).scale(rx, ry, 1), chest, color, 0, m); };
  // 목 아래의 트임으로 보이는 속옷
  const inner = (low, color) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...front(1.128, -.075, .018), ...front(low, 0, .012), ...front(1.128, .075, .018)], 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); add(g, chest, color); };
  const pockets = (top, shade = .93) => { for (const s of [-1, 1]) { patch(s * .135, top, .066, .115, .013, shade); patch(s * .135, top + .012, .072, .038, .022, shade + .05); } };
  // 나무 단추: 끈으로 건 가로 막대
  const toggle = y => { const [, , z] = front(y); ell(chest, WOOD, 0, y, z + .020, .046, .0155, .015, 0, 0, 0, 0, 8, 5); for (const s of [-1, 1]) disc(y, s * .058, .006, .018, .013, 0x5b3a22, 6); };
  if (look === 'braids') {
    collar(); down(1.05, .535, 0, .001, 0xc0603c, .0065);
    for (const y of [.985, .865, .745]) toggle(y); pockets(.735);
  } else if (look === 'short') {
    hood(.44, .050, 0xd9dcd6); inner(1.02, 0xb99a68); down(1.04, .535, 0, .000, 0x24556f, .0065);
    for (const y of [.955, .835, .715]) { const [, , z] = front(y); ell(chest, 0xc89a52, 0, y, z + .008, .021, .021, .011, 0, 0, 0, 0, 8, 5); }
    for (const s of [-1, 1]) { const a = front(1.052, s * .085, .030), b = front(.99, s * .088, .022), c = front(.925, s * .084, .018); tube(chest, 0xf0e6cd, [a, b, c], .0085, 4); ell(chest, WOOD, ...c, .013, .020, .013, 0, 0, 0, 0, 6, 4); }
    pockets(.735);
  } else if (look === 'curls') {
    down(1.05, .535, 0, .001, 0x54386f, .0065); for (const y of [.845, .715]) toggle(y); pockets(.735);
  } else {
    hood(.40, .056, 0x7a5a3c); inner(1.045, 0x6b4a34);
    down(1.05, .56, 0, .002, 0x8d7a5a, .0085, 5); { const [, , z] = front(1.0); ell(chest, 0xb9ad94, 0, .985, z + .016, .011, .030, .008, 0, 0, 0, 0, 6, 4); }
    // 비스듬한 주머니 입구
    for (const s of [-1, 1]) tube(chest, 0x9a6f35, [front(.755, s * .095, .004), front(.70, s * .122, .005), front(.645, s * .150, .004)], .0125, 4);
    // 가슴 배지
    disc(.925, .125, .008, .044, .044, 0x8b6a3e); disc(.925, .125, .010, .033, .033, 0xf0e2c0); disc(.918, .125, .012, .019, .013, 0x6f9a6a, 6);
  }
  // 둥근 큰 깃. 앞은 두 갈래로 벌어지고 뒤로 한 바퀴 이어진다
  function collar() {
    for (const s of [-1, 1]) {
      const p = [], ix = [], across = 16, low = [0, .45, .85, 1, 1], lift = [.014, .024, .026, .012, -.012];
      for (let i = 0; i <= across; i++) {
        const u = i / across, angle = s * (.045 + (Math.PI - .045) * u * u * .55 + (Math.PI - .045) * u * .45), bow = Math.sin(Math.min(1, u * 3.1) * Math.PI * .5), lobe = Math.exp(-(((u - .30) / .20) ** 2));
        for (let j = 0; j < low.length; j++) p.push(...onTorso(1.142 - (.012 + .046 * bow + .052 * lobe) * low[j], angle * (1 + .10 * lobe * low[j] * (1 - u)), lift[j]));
      }
      const w = low.length; for (let i = 0; i < across; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; s > 0 ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, chest, 0xf7ebcf);
    }
  }
}
