// 요리의 손질(2026-12-23, 13단계 "요리·제작의 직접 조작과 연출")의 규칙. 저장하지 않고 실패가 없다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COOK, cooked, startCook, cookProgress, cookStage, cookLine, stirMove, stirTap, STIR_TAP, grillTick, grillFlip, canFlip } from '../src/cooking.js';
import { MAKES, MAKE_ORDER } from '../src/farming.js';

const on = (angle, r = 0.7) => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
// 냄비 위에서 from 각도부터 turns 바퀴를 잘게 나눠 돈다
function circle(state, turns, { step = 0.3, start = 0, dir = 1 } = {}) {
  let a = start, s = state;
  const total = turns * Math.PI * 2;
  for (let moved = 0; moved < total - 1e-9; moved += step) {
    const d = Math.min(step, total - moved);
    s = stirMove(s, on(a), on(a + dir * d));
    a += dir * d;
  }
  return s;
}

test('손질하는 것은 요리 셋뿐이고 모두 만들 것에 있다. 바구니, 화병, 어항은 바로 만든다', () => {
  assert.deepEqual(Object.keys(COOK), ['mackerel_stew', 'crucian_stew', 'porgy_grill']);
  for (const id of Object.keys(COOK)) {
    assert.ok(MAKE_ORDER.includes(id) && MAKES[id].fish, id);
    assert.equal(COOK[id].lines.length, 4, id);
    assert.ok(COOK[id].title && COOK[id].verb && COOK[id].guide.includes('단추'), id);
    assert.equal(cooked(id), true);
  }
  // Object.hasOwn 이 없는 옛 브라우저에서도 돌아야 한다(독립 검토 2026-12-23: 던지면 작업대 목록이 끊긴다)
  assert.ok(!/Object\.hasOwn\(/.test(fs.readFileSync(new URL('../src/cooking.js', import.meta.url), 'utf8')));
  for (const id of ['turnip_basket', 'berry_basket', 'sunflower_vase', 'medaka_bowl', 'toString', 'constructor', '', null, undefined, 3]) {
    assert.equal(cooked(id), false, id);
    assert.equal(startCook(id), null, id);
  }
});

test('젓기: 세 바퀴를 돌리면 끝난다. 어느 쪽으로 돌려도, 오가며 저어도 센다', () => {
  const s0 = startCook('mackerel_stew');
  assert.deepEqual(s0, { item: 'mackerel_stew', kind: 'stir', turned: 0, need: 3, done: false });
  assert.equal(cookProgress(s0), 0);
  const one = circle(s0, 1);
  assert.ok(Math.abs(one.turned - 1) < 1e-6 && !one.done);
  assert.ok(Math.abs(cookProgress(one) - 1 / 3) < 1e-6);
  const back = circle(one, 1, { dir: -1 });
  assert.ok(Math.abs(back.turned - 2) < 1e-6, '반대로 돌려도 는다');
  const done = circle(back, 1.2);
  assert.equal(done.done, true);
  assert.equal(done.turned, 3, '넘치지 않는다');
  assert.equal(cookProgress(done), 1);
  assert.equal(stirMove(done, on(0), on(0.3)), done, '끝난 뒤에는 변하지 않는다');
  assert.equal(stirTap(done), done);
  // 꼭 한 바퀴, 두 바퀴에서 글이 바뀐다(잘게 나눠 돌린 소수 오차로 앞 글에 머물지 않는다)
  assert.deepEqual([cookStage(one), cookStage(back)], [1, 2]);
  // 입력을 고치지 않는다
  assert.equal(s0.turned, 0);
});

test('젓기: 가운데를 지나거나 건너뛴 움직임, 숫자가 아닌 자리는 세지 않는다', () => {
  const s = startCook('crucian_stew');
  assert.equal(stirMove(s, on(0, 0.1), on(1, 0.1)), s, '가운데에서의 움직임');
  assert.equal(stirMove(s, on(0), on(0.3, 0.05)), s, '가운데로 들어감');
  assert.equal(stirMove(s, on(0), on(Math.PI)), s, '가운데를 가로질러 반대편으로');
  assert.equal(stirMove(s, on(0), on(2)), s, '한 번에 너무 큰 각도');
  assert.equal(stirMove(s, on(1), on(1)), s, '제자리');
  assert.equal(stirMove(s, null, on(1)), s);
  assert.equal(stirMove(s, on(0), { x: NaN, y: 0 }), s);
  // 반지름이 달라져도 각도만 센다. 냄비 밖으로 나가도 센다
  const out = stirMove(s, on(0, 0.5), on(0.5, 1.6));
  assert.ok(Math.abs(out.turned - 0.5 / (Math.PI * 2)) < 1e-9);
  // -π 와 π 를 넘어가는 자리에서도 작은 움직임으로 센다
  const wrap = stirMove(s, on(Math.PI - 0.1), on(-Math.PI + 0.1));
  assert.ok(Math.abs(wrap.turned - 0.2 / (Math.PI * 2)) < 1e-9);
});

test('젓기: 단추만 눌러도 여섯 번이면 끝난다. 글은 삼분의 일마다 바뀐다', () => {
  let s = startCook('crucian_stew');
  const stages = [cookStage(s)];
  for (let i = 0; i < 6; i++) { assert.equal(s.done, false); s = stirTap(s); stages.push(cookStage(s)); }
  assert.equal(STIR_TAP, 0.5);
  assert.equal(s.done, true);
  assert.deepEqual(stages, [0, 0, 1, 1, 2, 2, 3]);
  assert.equal(cookLine(startCook('crucian_stew')), '순무를 깔고 붕어를 올렸습니다');
  assert.equal(cookLine(s), '붕어찜이 다 됐습니다');
  assert.equal(stirTap(startCook('porgy_grill')).kind, 'flip', '구이에는 젓기가 통하지 않는다');
  assert.equal(stirTap(null), null);
});

test('굽기: 한 면이 익어야 뒤집을 수 있고, 덜 익었을 때 뒤집어도 벌이 없다', () => {
  let s = startCook('porgy_grill');
  assert.deepEqual(s, { item: 'porgy_grill', kind: 'flip', side: 0, heat: 0, done: false });
  assert.equal(canFlip(s), false);
  const early = grillFlip(s);
  assert.equal(early.ok, false);
  assert.equal(early.state, s, '상태가 그대로다');
  assert.match(early.reason, /아직 덜 익었습니다/);
  s = grillTick(s, COOK.porgy_grill.sear / 2);
  assert.ok(Math.abs(s.heat - 0.5) < 1e-9 && Math.abs(cookProgress(s) - 0.25) < 1e-9);
  assert.equal(cookStage(s), 0);
  s = grillTick(s, COOK.porgy_grill.sear);
  assert.equal(s.heat, 1);
  assert.equal(canFlip(s), true);
  assert.equal(cookStage(s), 1);
  assert.equal(cookLine(s), '한 면이 노릇해졌습니다. 뒤집어 주세요');
  assert.equal(cookProgress(s), 0.5);
});

test('굽기: 늦게 뒤집어도 타지 않는다. 뒤집은 뒤 반대쪽이 익으면 끝난다', () => {
  let s = grillTick(startCook('porgy_grill'), 5);
  const waited = grillTick(s, 600);
  assert.equal(waited, s, '다 익은 면은 오래 두어도 그대로다');
  assert.equal(waited.done, false, '뒤집지 않으면 끝나지 않는다');
  const flipped = grillFlip(waited);
  assert.equal(flipped.ok, true);
  assert.deepEqual(flipped.state, { item: 'porgy_grill', kind: 'flip', side: 1, heat: 0, done: false });
  s = flipped.state;
  assert.equal(cookStage(s), 2);
  assert.equal(canFlip(s), false);
  const again = grillFlip(s);
  assert.equal(again.ok, false);
  assert.match(again.reason, /이미 뒤집었습니다/);
  s = grillTick(s, 0.8);
  assert.equal(s.done, false);
  s = grillTick(s, 0.8);
  assert.equal(s.done, true);
  assert.equal(cookProgress(s), 1);
  assert.equal(cookLine(s), '감성돔 구이가 다 됐습니다');
  assert.equal(grillTick(s, 1), s);
  assert.equal(grillFlip(s).ok, false);
  // 시간이 흐르지 않거나 거꾸로 가면 변하지 않는다. 조림에는 굽기가 통하지 않는다
  const fresh = startCook('porgy_grill');
  assert.equal(grillTick(fresh, 0), fresh);
  assert.equal(grillTick(fresh, -1), fresh);
  assert.equal(grillTick(fresh, NaN), fresh);
  const stew = startCook('mackerel_stew');
  assert.equal(grillTick(stew, 1), stew);
  assert.equal(grillFlip(stew).ok, false);
});

test('요리 규칙 파일은 three.js 를 부르지 않고 저장소를 건드리지 않는다', () => {
  for (const name of ['cooking.js', 'cook-ui.js']) {
    const text = fs.readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
    assert.ok(!/from '\.\/three\.js'|from 'three'/.test(text), name);
    assert.ok(!/localStorage|setItem|getItem/.test(text), name);
  }
});
