// three.js 를 한 곳에서만 불러온다. 버전을 바꿀 때는 이 파일과 vendor/ 의 파일을 함께 바꾼다.
// r170 을 저장소에 넣어 두고 쓴다(2026-12-16 체험판 V6 를 운영으로 옮기며 CDN 에서 바꿈). vendor/three.module.min.js 는
// npm 의 three@0.170.0/build/three.module.min.js 와 바이트가 같다. CDN 이 막힌 곳에서도 뜨고, 단위 시험이 그림 코드를 불러올 수 있다.
export * from '../vendor/three.module.min.js';
