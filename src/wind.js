// 바람 하나 (2026-12-04 사용자 결정, 정돈 둘째 묶음 "바람과 드문 낙엽"). three.js 를 부르지 않는다.
// 마을 전체가 같은 방향·같은 박자의 바람을 쓴다(GPT 검토 PR #62: 바람 하나의 공통 방향/박자). 마당 나무(view.js),
// 숲길 나무와 숲 풀(wind-shader.js), 떨어지는 잎과 연기(particles.js)가 이것을 따른다.
// 「빈 들판이 살아있는 마을이 되기까지」의 sin(t * 2 + pos.x) 처럼 자리마다 박자가 어긋나서 한꺼번에 흔들리지 않고,
// 느린 돌풍이 바람 방향으로 지나가며 세기가 조금씩 바뀐다
export const WIND = Object.freeze({
  dir: Object.freeze({ x: 0.83, z: 0.557 }), // 바람이 부는 쪽(북서에서 남동으로, 길이 1)
  freq: 1.3, // 흔들림 박자(라디안/초). 한 번 오가는 데 약 4.8초
  kx: 0.32, kz: 0.21, // 자리에 따라 박자가 어긋나는 정도
  gustFreq: 0.17, gustSpread: 0.05, // 돌풍: 약 37초에 한 번, 바람 방향으로 퍼진다
});

// 흔들림과 돌풍의 마루가 바람 쪽(dir)으로 지나가도록 자리를 빼 준다. 더하면 마루가 바람을 거슬러 갔다(GPT 사전 검토 2026-12-04)
export const swayPhase = (t, x, z) => t * WIND.freq - (x * WIND.kx + z * WIND.kz);
export const gustPhase = (t, x, z) => t * WIND.gustFreq - (x * WIND.dir.x + z * WIND.dir.z) * WIND.gustSpread;
// 그 시각·그 자리의 흔들림(-1~1). 세기는 돌풍에 따라 0.4~1.0 배
export function windAt(t, x, z) {
  return Math.sin(swayPhase(t, x, z)) * (0.7 + 0.3 * Math.sin(gustPhase(t, x, z)));
}

// 같은 셈을 그래픽 장치에서 쓰는 글(wind-shader.js). 위 windAt 과 한 글자씩 같은 식이다(단위 시험이 숫자를 견준다)
export const WIND_GLSL = `
float windAt(float t, vec2 p) {
  float gust = 0.7 + 0.3 * sin(t * ${WIND.gustFreq.toFixed(4)} - (p.x * ${WIND.dir.x.toFixed(4)} + p.y * ${WIND.dir.z.toFixed(4)}) * ${WIND.gustSpread.toFixed(4)});
  return sin(t * ${WIND.freq.toFixed(4)} - (p.x * ${WIND.kx.toFixed(4)} + p.y * ${WIND.kz.toFixed(4)})) * gust;
}`;
