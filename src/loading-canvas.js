// 여는 화면(불러오는 글)을 캔버스에 그린다. 큰 파일들(main.js 가 부르는 것)을 기다리지 않고 먼저 뜨게 따로 불러온다.
import { mountCanvas } from './page-canvas.js';

const loading = document.getElementById('loading');
if (loading && !loading.hidden) mountCanvas({ roots: () => [loading], mark: 'canvas-loading', done: () => loading.hidden });
