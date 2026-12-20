import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuideWalk } from '../src/guide-walk.js';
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

test('마을 안내는 도착 전에는 낚시를 시작하지 않고, 경로 변경 뒤에는 이전 단추를 무시한다', t => {
  const character = walker(t);
  const previous = globalThis.document;
  const element = () => ({
    children: [], setAttribute(){},
    append(...items){ this.children.push(...items); },
    replaceChildren(...items){ this.children=items; },
    addEventListener(event,run){ if (event==='click') this.click=run; }
  });
  const root = element();
  globalThis.document = { createElement:element, querySelector:()=>root };
  t.after(() => { if (previous===undefined) delete globalThis.document; else globalThis.document=previous; });
  const casts=[];
  const guide=createGuideWalk({character,canUse:()=>true,go:d=>character.goTo(d.x,d.z),
    fishing:{phase:'idle',start:point=>casts.push(point)}});
  const pond=DESTINATIONS.find(d=>d.id==='pond');
  function arrive() {
    guide.begin(pond);
    for(let i=0; i<2400&&character.walking; i++) character.update(1/60);
    guide.update(true);
    const button=root.children[0].children[0];
    assert.equal(button.textContent,'민물낚시 시작');
    return button;
  }
  const stale=arrive();
  assert.equal(casts.length,0);
  character.goTo(12,12.6);
  stale.click();
  guide.update(true);
  assert.equal(guide.visible,false);
  assert.equal(casts.length,0);
  const start=arrive();
  start.click();
  start.click();
  assert.equal(casts.length,1);
  assert.equal(guide.visible,false);
});
