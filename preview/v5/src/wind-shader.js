// 그래픽 장치에서 흔드는 바람(2026-12-04 정돈 둘째 묶음 "바람과 드문 낙엽"). 바람의 셈은 src/wind.js 하나를 쓴다.
// 한 번에 그리는 나무·풀(InstancedMesh)은 하나씩 돌릴 수 없어서, 재질의 꼭짓점 셈에 바람 몇 줄을 넣어 흔든다.
// 땅에서 높을수록 많이 흔들리고, 한 그루(한 포기)는 같은 박자로 흔들린다(그 그루의 자리로 박자를 정한다).
// 그림자를 그리는 재질에는 넣지 않는다: 그림자는 흔들리지 않는다(흔들림이 작아 거의 보이지 않고, 그림자를 다시 그리지 않아도 된다).
// 누르는 자리 계산에는 영향이 없다(나무와 풀은 누르는 대상이 아니다). 움직임 줄이기를 켜면 부르지 않는다
import { WIND, WIND_GLSL } from './wind.js';

export const windUniforms = { uWindTime: { value: 0 } };

// material 에 바람을 넣는다. from 높이부터 흔들리고, 1칸 높아질 때마다 amount 칸씩 더 흔들린다
export function addWind(material, { from = 0, amount = 0.04, key = '' } = {}) {
  const f = from.toFixed(3), a = amount.toFixed(4);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.vertexShader = 'uniform float uWindTime;\n' + WIND_GLSL + '\n' + shader.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      {
        // 바람: 장면 좌표에서 높이만큼 바람 쪽으로 민다(이 재질을 쓰는 묶음은 돌지 않은 곳에 놓여 있다)
        vec4 windWorld = modelMatrix * mvPosition;
        #ifdef USE_INSTANCING
          vec4 windRoot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #else
          vec4 windRoot = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        float windH = max(0.0, windWorld.y - ${f});
        float windW = windAt(uWindTime, windRoot.xz) * ${a} * windH;
        mvPosition.xz += vec2(${WIND.dir.x.toFixed(4)}, ${WIND.dir.z.toFixed(4)}) * windW;
      }
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => `wind:${key}:${f}:${a}`;
  material.userData.wind = { from, amount };
  return material;
}
