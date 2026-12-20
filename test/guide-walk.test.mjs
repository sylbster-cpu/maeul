import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacter } from '../src/character.js';
import { createStore } from '../src/state.js';
import { DESTINATIONS } from '../src/village-life-rules.js';

function walker(t) {
  const old = globalThis.window;
  globalThis.window = { location: { search: '?villager=0' }, matchMedia: () => ({matches:true}) };
  t.after(() => { if (old === undefined) delete globalThis.window; else globalThis.window = old; });
  return createCharacter({view:{scene:{add(){}}}, store:createStore(), start:{x:12,z:12.6}});
}

test('마당에서 안내한 아홉 곳 모두 남은 경로가 줄어들어 목적지에서 끝난다', t => {
  const c = walker(t);
  for (const d of DESTINATIONS) {
    c.setPlace('yard',12,12.6,0);
    assert.ok(c.goTo(d.x,d.z),d.id);
    const left = c.trackWalk();
    let last = left();
    for (let i=0; i<2400 && c.walking; i++) {
      c.update(1/60);
      assert.ok(left()>=0 && left()<=last,d.id);
      last=left();
    }
    assert.equal(left(),0,d.id);
    assert.ok(Math.hypot(c.pos.x-d.x,c.pos.z-d.z)<2.1,d.id);
  }
});

test('멈추기, 같은 목적지 재선택, 직접 걷기, 장소 이동은 이전 안내를 끝낸다', t => {
  const c = walker(t);
  const d = DESTINATIONS.find(p=>p.id==='farm');
  for (const change of [()=>c.stop(),()=>c.goTo(d.x,d.z),()=>c.update(1/60,{x:1,z:0}),()=>c.setPlace('yard',12,12.6,0)]) {
    c.goTo(d.x,d.z);
    const left=c.trackWalk();
    assert.ok(left()>0);
    change();
    assert.equal(left(),-1);
  }
});
