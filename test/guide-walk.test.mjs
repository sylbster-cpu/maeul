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
    children: [], style: {}, setAttribute(){},
    append(...items){ this.children.push(...items); },
    replaceChildren(...items){ this.children=items; },
    addEventListener(event,run){ if (event==='click') this.click=run; }
  });
  const root = element();
  globalThis.document = { createElement:element, querySelector:()=>root, getElementById:()=>null };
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

test('이미 그곳에 서 있으면 걷지 않고 할 일을 바로 보이고, 보일 것이 없는 곳과 걷는 중에는 보이지 않는다', t => {
  const character = walker(t);
  const previous = globalThis.document;
  const element = () => ({
    children: [], hidden: false, style: {}, setAttribute(){},
    append(...items){ this.children.push(...items); },
    replaceChildren(...items){ this.children=items; },
    addEventListener(event,run){ if (event==='click') this.click=run; }
  });
  const root = element();
  globalThis.document = { createElement:element, querySelector:()=>root, getElementById:()=>null };
  t.after(() => { if (previous===undefined) delete globalThis.document; else globalThis.document=previous; });
  const casts=[], told=[];
  const guide=createGuideWalk({character,canUse:()=>true,go:d=>character.goTo(d.x,d.z),ui:{toast:m=>told.push(m)},
    fishing:{phase:'idle',start:point=>casts.push(point)},destinations:DESTINATIONS});
  const at=id=>{const d=DESTINATIONS.find(p=>p.id===id);character.setPlace('yard',d.x,d.z,0);return d;};
  // 연못: 걷지 않고 낚시 단추가 나온다. 누르기 전에는 던지지 않는다
  const pond=at('pond');
  assert.equal(guide.here(pond),true);
  assert.equal(character.walking,false);
  assert.equal(guide.visible,true);
  const button=root.children[0].children[0];
  assert.equal(button.textContent,'민물낚시 시작');
  assert.equal(casts.length,0);
  guide.update(true);
  assert.equal(guide.visible,true,'서 있는 동안 남는다');
  // 다른 곳으로 걸어가면 사라지고, 남은 단추는 듣지 않는다
  character.goTo(12,12.6);
  button.click();
  guide.update(true);
  assert.equal(guide.visible,false);
  assert.equal(casts.length,0);
  // 걷는 중에는 보이지 않는다
  assert.equal(character.walking,true);
  assert.equal(guide.here(pond),false);
  assert.equal(guide.visible,false);
  // 따로 고를 것이 없는 곳
  assert.equal(guide.here(at('meadow')),false);
  assert.equal(guide.visible,false);
  // 숲은 단추 없이 알리기만 한다
  assert.equal(guide.here(at('forest')),true);
  assert.equal(guide.visible,false);
  assert.equal(told.length,1);
});

test('남은 길의 길이는 걸을수록 줄고, 길이 바뀌면 -1 이다', t => {
  const c = walker(t);
  const d = DESTINATIONS.find(p=>p.id==='pond');
  c.goTo(d.x,d.z);
  const left = c.trackWalk();
  const total = left.distance();
  assert.ok(total > Math.hypot(d.x-12,d.z-12.6)*0.9, '곧은 거리의 0.9배보다 짧을 수 없다(목적지 칸의 가운데에서 끝난다)');
  let last = total;
  for (let i=0; i<2400 && c.walking; i++) {
    c.update(1/60);
    const now = left.distance();
    assert.ok(now >= 0 && now <= last + 1e-6, '길이 그대로인 동안에는 0 이상이고 늘지 않는다');
    last = now;
  }
  assert.equal(c.walking, false);
  assert.ok(last < 0.2 && Math.hypot(c.pos.x-d.x,c.pos.z-d.z) < 2.1, '목적지에 닿았다');
  c.goTo(12,12.6);
  assert.equal(left.distance(),-1);
});
