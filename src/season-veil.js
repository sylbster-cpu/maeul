// 겨울의 눈빛 덮기(2026-12-27). 꽃과 덤불의 재질은 한 장에 여러 색이 섞여 있어, 빛깔 하나를 곱해서는 고르게 희어지지 않는다
// (노랑에는 파랑이 거의 없어 몇 배를 곱해도 노란 채로 남고, 덤불은 연노랑과 청록으로 갈렸다). 그래서 다 칠한 뒤에 눈의 빛깔을 섞는다.
// 겨울이 아니면 섞는 몫이 0이라 그림이 그대로다. 다른 계절은 지금처럼 재질의 빛깔(seasonTint)을 곱한다.
import { seasonTint, seasonVeil } from './season.js';

const LINES = `
  {
    // 원래 밝고 어두운 결은 조금 남긴다. 남기지 않으면 눈덩이처럼 뭉개진다
    float veilLight = clamp( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * 2.2, 0.0, 1.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, uSeasonVeil.rgb * ( 0.82 + 0.18 * veilLight ), uSeasonVeil.a );
  }`;

// material 에 눈빛을 덮을 자리를 만든다. 이미 바람(wind-shader.js)이 들어 있으면 그 뒤에 잇는다. 감싼 재질을 clone() 하면 덮개가 빠지므로 다시 감싼다
export function addVeil(material) {
  const veil = { value: [0, 0, 0, 0] }, before = material.onBeforeCompile;
  // 열쇠를 따로 정하지 않은 재질의 기본 열쇠는 onBeforeCompile 의 글이다. 덮개로 갈아 끼우기 전의 것으로 정해 두지 않으면 안쪽이 다른 재질끼리 프로그램을 나눠 쓴다
  const own = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? material.customProgramCacheKey : () => before.toString();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer); shader.uniforms.uSeasonVeil = veil;
    shader.fragmentShader = 'uniform vec4 uSeasonVeil;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>${LINES}`);
  };
  material.customProgramCacheKey = () => `${own.call(material)}:veil`;
  material.userData.veil = veil;
  return material;
}
// 재질을 그 계절의 빛깔로. kind 와 base 는 seasonTint 와 같다
export function paintSeason(material, kind, base, season) {
  const cover = material.userData.veil ? seasonVeil(kind, season) : null;
  material.color.setRGB(...(cover ? [1, 1, 1] : seasonTint(kind, base, season)));
  if (material.userData.veil) material.userData.veil.value = cover || [0, 0, 0, 0];
}
