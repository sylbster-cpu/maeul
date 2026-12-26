// 겨울 광장의 눈(2026-12-26). 온 마을이 눈밭인데 돌바닥에만 눈이 없었다.
// 울타리 나무 밑과 구석에 쌓이고, 사람이 다니는 가운데와 드나드는 길은 쓸어 둔 것처럼 비운다. 규칙과 셈만 있고 three.js 는 넘겨받는다.
import { PLAZA, LINKS, FOUNTAIN, BENCHES, FLOWERBEDS } from './commons.js';

const clamp = (v) => Math.min(1, Math.max(0, v)), ease = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const SWEPT = FOUNTAIN.r + 3.9; // 분수 둘레의 둥근 바닥까지
const pad = 0.3; // 돌바닥이 걷는 범위보다 넓은 만큼
// 그 자리에 쌓인 눈(0~1)
export function snowCover(x, z) {
  const edge = Math.min(x - PLAZA.x0, PLAZA.x1 - x, z - PLAZA.z0, PLAZA.z1 - z) + pad;
  const rough = 0.5 * Math.sin(x * 1.3 + z * 0.7) + 0.35 * Math.sin(z * 1.9 - x * 0.6) + 0.15 * Math.cos(x * 3.1 + z * 2.3);
  // 울타리 밑의 눈더미와, 구석으로 갈수록 넓어지는 눈
  let cover = Math.max(ease((1.7 + 0.8 * rough - edge) / 1.3), 0);
  const corner = Math.min(x - PLAZA.x0, PLAZA.x1 - x) + Math.min(z - PLAZA.z0, PLAZA.z1 - z);
  cover = Math.max(cover, ease((8.5 + 2 * rough - corner) / 3.5) * 0.9);
  for (const [fx, fz, r] of FLOWERBEDS) cover = Math.max(cover, ease((r + 1.5 + 0.4 * rough - Math.hypot(x - fx, z - fz)) / 0.9) * 0.9);
  // 쓸어 둔 곳: 분수 둘레, 벤치 앞, 드나드는 길
  cover *= ease((Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) - SWEPT) / 1.2);
  for (const [bx, bz] of BENCHES) cover *= ease((Math.hypot(x - bx, z - bz) - 0.8) / 1.2);
  for (const l of LINKS) {
    const [lx, lz] = [clamp((x - l.x0) / (l.x1 - l.x0)) * (l.x1 - l.x0) + l.x0, clamp((z - l.z0) / (l.z1 - l.z0)) * (l.z1 - l.z0) + l.z0];
    cover *= ease((Math.hypot(x - lx, z - lz) - 0.6) / 2.2);
  }
  return cover;
}
// 눈이 있는 칸만 잇는다(위를 보게 감는다)
export function plazaSnowGeometry(T, step = 0.8) {
  const w = PLAZA.x1 - PLAZA.x0 + pad * 2, d = PLAZA.z1 - PLAZA.z0 + pad * 2, nx = Math.ceil(w / step), nz = Math.ceil(d / step);
  const pos = [], col = [], nor = [], idx = [], at = new Map();
  const spot = (i, k) => [PLAZA.x0 - pad + (w * i) / nx, PLAZA.z0 - pad + (d * k) / nz];
  const put = (i, k) => {
    const key = k * (nx + 1) + i;
    if (!at.has(key)) { const [x, z] = spot(i, k); at.set(key, pos.length / 3); pos.push(x, 0, z); nor.push(0, 1, 0); col.push(1, 1, 1, snowCover(x, z)); }
    return at.get(key);
  };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    if (![[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].some(([a, b]) => snowCover(...spot(a, b)) > 0.02)) continue;
    const a = put(i, k), b = put(i + 1, k), c = put(i, k + 1), e = put(i + 1, k + 1);
    if ((i + k) % 2) idx.push(a, c, b, b, c, e); else idx.push(a, c, e, a, e, b);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setIndex(idx); return g;
}
