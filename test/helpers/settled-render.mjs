// 소프트웨어 WebGL에서 그리기 요청이 쌓여도 화면 시계는 빨리 갈 수 있다.
// 숲길 시험에서만 GPU가 한 장을 끝낸 뒤 다음 장을 제출한다. 입력과 게임 시계는 원래대로 둔다.
export async function paceTrail(page) {
  await page.evaluate(() => {
    const view = window.__game.view, renderer = view.renderer;
    if (window.__trailSync) return;
    const gl = renderer.getContext(), render = renderer.render;
    let fence = null;
    const sync = window.__trailSync = { drawn: 0, deferred: 0, hold: false, error: '' };
    sync.ready = () => {
      if (sync.error) throw new Error(sync.error);
      if (!fence) return true;
      const result = gl.clientWaitSync(fence, 0, 0);
      if (result === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(fence);
      fence = null;
      if (result === gl.WAIT_FAILED || gl.isContextLost()) throw new Error('WebGL 완료 확인 실패');
      return true;
    };
    renderer.render = function (...args) {
      if (sync.hold) return;
      if (!sync.ready()) { sync.deferred++; return; }
      render.apply(this, args);
      sync.drawn++;
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence) sync.error = 'WebGL 완료 지점을 만들 수 없습니다';
      gl.flush();
    };
  });
}

// 현재 위치에서 새 장면을 한 번 그린 뒤, 캡처 또는 터치가 끝날 때까지 추가 제출만 보류한다.
export async function settledRender(page, label, action) {
  const start = Date.now();
  const before = await page.evaluate(() => window.__trailSync.drawn);
  try {
    await page.waitForFunction(n => {
      const sync = window.__trailSync;
      if (sync.drawn <= n) return false;
      sync.hold = true;
      return sync.ready();
    }, before, { timeout: 15000, polling: 16 });
    console.log('[숲길]', label, '그리기 완료(ms)', Date.now()-start);
    return await action();
  } finally {
    const stats = await page.evaluate(() => {
      const sync = window.__trailSync;
      sync.hold = false;
      return { 그린장수: sync.drawn, 보류횟수: sync.deferred };
    });
    console.log('[숲길]', label, stats, '전체(ms)', Date.now()-start);
  }
}
