import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from '../src/three.js';
import {sites} from '../src/year-sites.js';
import {createInput} from '../src/input.js';
import {createStore} from '../src/state.js';
import {createYear} from '../src/year.js';

// 브라우저 없이도 실제 창 생성·버튼 콜백·상태 전환을 검사한다. CSS 크기와 손가락 입력 검사는 year.mjs에서 한다.
test('구형 브라우저에서도 탐험과 생산 창의 단추, 상태 표시, 중복 입력 방지',t=>{
  class Element {
    children=[];dataset={};attributes={};style={setProperty(){}};
    constructor(tag){this.tag=tag;this.ownText='';}
    set textContent(text){this.ownText=text;}
    get textContent(){return this.ownText+this.children.map(c=>c.textContent).join('');}
    get isConnected(){return this===body||this===head||!!this.parent?.isConnected;}
    append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
    insertBefore(node){this.append(node);}
    replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);}
    setAttribute(k,v){this.attributes[k]=v;}
    addEventListener(){}
    showModal(){this.open=true;}
    close(){this.open=false;}
    click(){if(!this.disabled)this.onclick?.();}
  }
  const body=new Element('body'),head=new Element('head'),menu=new Element('menu');menu.hidden=true;
  body.append(menu);
  const oldD=globalThis.document,oldC=globalThis.cancelAnimationFrame;
  const own=Object.hasOwn,clone=globalThis.structuredClone;
  delete Object.hasOwn;delete globalThis.structuredClone;
  t.after(()=>{Object.hasOwn=own;globalThis.structuredClone=clone;});
  t.after(()=>{if(oldD===undefined)delete globalThis.document;else globalThis.document=oldD;if(oldC===undefined)delete globalThis.cancelAnimationFrame;else globalThis.cancelAnimationFrame=oldC;});
  globalThis.document={body,head,createElement:tag=>new Element(tag),getElementById:id=>id==='menu'?menu:null,querySelector:sel=>sel==='dialog[open]'?body.children.find(n=>n.tag==='dialog'&&n.open)||null:null};
  globalThis.cancelAnimationFrame=()=>{};
  const empty={store:{state:{log:{},crops:{}}}};
  const character={place:'yard',pos:{x:35,z:-36},stop(){}};
  const input={state:{mode:'walk'},setMode(mode){this.state.mode=mode;}};
  const fishing={...empty,phase:'idle',cancel(){}};
  const game=createYear({life:{},audio:{muted:true},view:{outside:new Group(),addLifeTargets(){}},
    character,
    travel:{cancel(){}},input,ui:{},fishing,
    gathering:empty,farm:empty,calm:true,guest:false,canUse:()=>true});
  game.go('cave');
  const panel=body.children.find(n=>n.id==='year-panel');
  const all=(n,match)=>[...(match(n)?[n]:[]),...n.children.flatMap(c=>all(c,match))];
  const classNodes=cls=>all(panel,n=>n.className===cls);
  const action=id=>all(panel,n=>n.dataset.act===id)[0];
  assert.equal(classNodes('route')[0].children.length,3);
  assert.match(classNodes('expedition-summary')[0].textContent,/체력 3\/3/);
  const section=panel.children.find(n=>n.tag==='section');
  assert.ok(section.children.indexOf(action('start').parent)<section.children.indexOf(classNodes('expedition')[0]));
  action('start').click();action('deep').click();
  assert.equal(classNodes('full').length,0);
  assert.equal(action('deep'),undefined);
  const rest=action('rest');
  const current=panel.children.find(n=>n.tag==='section');
  assert.ok(current.children.indexOf(rest.parent)<current.children.indexOf(classNodes('expedition')[0]));
  rest.click();rest.click();
  assert.equal(classNodes('full').length,3);
  assert.equal(classNodes('done').length,2);
  assert.equal(action('rest'),undefined);
  action('easy').click();action('end').click();
  assert.equal(game.state.bag.crystal,5);
  assert.equal(game.state.bag.coin,7);
  assert.equal(action('start'),undefined);
  assert.match(panel.textContent,/이번 계절에는 여기서 할 일을 마쳤어요/);
  const cards=()=>all(panel,n=>n.dataset.care);
  for(const site of ['orchard','hive','ranch']){
    const [,x,z]=sites[site];character.pos={x,z:z+2};game.go(site);
    assert.equal(cards().length,3);
    assert.ok(cards().every(b=>b.attributes['aria-label']&&b.children[0].dataset.kind&&b.children[0].attributes['aria-hidden']==='true'));
    assert.ok(cards().every((b,i)=>b.children[1].textContent.endsWith(String(i+1))));
    const wrong=cards().find(b=>b.dataset.needed==='false'),before=game.state;
    wrong.click();assert.equal(game.state,before);
    assert.ok(classNodes('care-board')[0].children[1].textContent);
    while(cards().some(b=>b.dataset.needed==='true'&&!b.disabled)){
      const target=cards().find(b=>b.dataset.needed==='true'&&!b.disabled);
      target.click();const after=game.state;target.click();assert.equal(game.state,after);
    }
    assert.ok(game.state.cared.includes(site));assert.ok(cards().every(b=>b.disabled));
    if(site==='ranch')assert.ok(cards().every(b=>b.children[0].dataset.kind==='smooth'));
    const pick=action('pick');pick.click();const after=game.state;pick.click();assert.equal(game.state,after);
    assert.equal(game.state.picked[site],1);assert.ok(!game.state.cared.includes(site));
    assert.equal(all(panel,n=>n.dataset.work===site)[0].children.length,2);
    assert.ok(cards().every(b=>!b.disabled));
  }
  const field=body.children.find(n=>n.id==='year-field');
  const fieldAction=id=>all(field,n=>n.dataset.field===id)[0];
  const openField=()=>all(panel,n=>n.dataset.field==='open')[0].click();
  for(const site of ['orchard','hive','ranch']){
    const [,x,z]=sites[site];character.pos={x,z:z+2};game.go(site);
    const wrong=cards().find(b=>b.dataset.needed==='false').dataset.care;
    const right=cards().filter(b=>b.dataset.needed==='true').map(b=>b.dataset.care);
    openField();assert.ok(game.fieldActive);assert.equal(field.hidden,false);assert.equal(panel.open,false);
    assert.equal(game.focus().x,x);
    const before=game.state;
    assert.equal(body.dataset.yearField,site);
    const key='life:year:'+site+':';
    for(const miss of [undefined,'door','shelter','life:plot:0','life:year:market:care-0',key+wrong]){
      assert.equal(game.fieldTap(miss),true);
      assert.equal(game.state,before);assert.ok(game.fieldActive);
    }
    for(const id of right){
      assert.ok(game.fieldTap(key+id));const after=game.state;
      assert.ok(game.fieldTap(key+id));assert.equal(game.state,after);
    }
    assert.ok(game.state.cared.includes(site));
    // 같은 돌봄 상태를 그림 창과 3D 현장에서 함께 사용한다.
    fieldAction('cards').click();
    assert.equal(body.dataset.yearField,undefined);assert.equal(game.fieldTap('door'),false);
    assert.equal(game.fieldActive,false);assert.equal(panel.open,true);assert.ok(cards().every(b=>b.disabled));
    openField();const collect=fieldAction('pick');collect.click();const after=game.state;
    collect.click();assert.equal(game.state,after);assert.equal(game.state.picked[site],2);
    assert.equal(game.fieldActive,false);assert.equal(field.hidden,true);assert.equal(panel.open,true);
    game.go(site+':'+right[0]);assert.equal(game.state,after);
  }
  const visit=id=>{const [,x,z]=sites[id];character.pos={x,z:z+2};game.go(id);};
  visit('shop');
  assert.ok(action('pie').className==='requested');
  assert.ok(action('pie').textContent.includes('사과'));
  const openBench=id=>all(panel,n=>n.dataset.workbench===id)[0].click();
  const onBench=k=>all(field,n=>n.dataset.bench===k)[0];
  const tapPart=k=>game.fieldTap('life:year:shop:bench-'+k);
  const ingredients=game.state;
  openBench('pie');tapPart('honey');tapPart('honey');tapPart('finish');
  game.fieldTap('life:year:market:bench-finish');game.fieldTap(undefined);
  assert.equal(game.state,ingredients);assert.equal(onBench('finish'),undefined);
  const stale=onBench('apple');
  onBench('list').click();assert.equal(game.fieldActive,false);
  openBench('pie');stale.click();assert.ok(onBench('apple'));
  tapPart('apple');onBench('honey').click();
  assert.equal(game.state,ingredients);
  const finish=onBench('finish');tapPart('finish');finish.click();
  assert.equal(game.state.bag.apple,ingredients.bag.apple-1);
  assert.equal(game.state.bag.honey,ingredients.bag.honey-1);
  assert.equal(game.state.bag.pie,1);
  assert.equal(all(panel,n=>n.dataset.work==='pie')[0].children.length,4);
  assert.equal(all(panel,n=>n.dataset.guide==='market').length,1);
  visit('market');
  const help=action('help'),coins=game.state.bag.coin;
  openBench('help');
  game.fieldTap('life:year:market:bench-finish');
  onBench('pie').click();assert.equal(game.state.bag.pie,1);
  onBench('close').click();assert.equal(game.state.bag.coin,coins);
  visit('market');openBench('help');
  game.fieldTap('life:year:market:bench-pie');
  const give=onBench('finish');give.click();give.click();help.click();
  assert.equal(game.state.bag.coin,coins+12);
  assert.equal(game.state.bag.pie,0);assert.equal(action('help'),undefined);
  assert.equal(all(panel,n=>n.dataset.guide==='fair').length,1);
  visit('fair');assert.match(classNodes('letter')[0].textContent,/꽃무늬 파이 접시/);
  const [,x,z]=sites.fair;character.pos={x,z:z+2};game.go('fair');action('next').click();
  const [,ox,oz]=sites.orchard;character.pos={x:ox,z:oz+2};game.go('orchard');
  openField();fieldAction('close').click();
  assert.equal(game.fieldTap(undefined),false);assert.equal(body.dataset.yearField,undefined);
  game.go('orchard');
  for(const leave of [
    ()=>{character.walking=true;},
    ()=>{input.state.mode='build';},
    ()=>{fishing.phase='wait';},
    ()=>{menu.hidden=false;},
    ()=>{character.pos.x+=3;},
    ()=>{character.place='main';},
  ]){
    openField();assert.ok(game.fieldActive);
    const before=game.state;leave();game.update(.016);
    assert.equal(game.fieldActive,false);assert.equal(game.focus(),null);assert.equal(field.hidden,true);
    assert.equal(body.dataset.yearField,undefined);assert.equal(game.fieldTap('life:year:orchard:care-0'),false);
    game.go('orchard:care-0');assert.equal(game.state,before);
    character.walking=false;input.state.mode='walk';fishing.phase='idle';menu.hidden=true;character.place='yard';character.pos={x:ox,z:oz+2};game.go('orchard');
  }
});

test('돌봄 중 빈 땅·물·건물을 눌러도 이동하지 않고 그만을 누른 뒤 새 터치부터 걷는다',t=>{
  const old=globalThis.window;
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old;});
  globalThis.window={matchMedia:()=>({matches:true}),addEventListener(){}};
  const events={},calls=[],tap={pointerId:1,pointerType:'touch',button:0,clientX:120,clientY:140};
  let active=true,hit=null,water=false;
  const fieldTap=key=>{calls.push(key);return true;};
  const ui={setMode(){},setTool(){},setHint(){},setCarrying(){},setPlace(){}};
  createInput({
    canvas:{classList:{contains:()=>false},addEventListener(type,fn){events[type]=fn;}},
    ui,store:createStore(),audio:{unlock(){}},hintMemory:{shows:()=>true,done:k=>calls.push(k)},
    character:{place:'yard',goTo(){calls.push('walk');return true;}},
    view:{groundPoint:()=>({x:3,z:4}),pickFront:()=>hit,showMarker(){}},
    travel:{get fieldTap(){return active?fieldTap:null;},cancel(){},walkToDoor(){calls.push('door');}},
    fishing:{hint:()=>null,setHolding(){},isWater:()=>water,start(){calls.push('fish');},cancel(){}},
  });
  const touch=()=>{events.pointerdown(tap);events.pointerup(tap);};
  touch();water=true;touch();water=false;
  hit={special:'door'};touch();hit={special:'life:year:orchard:care-1'};touch();
  assert.deepEqual(calls,[undefined,undefined,'door','life:year:orchard:care-1']);
  calls.length=0;hit=null;
  events.pointerdown(tap);active=false;events.pointerup(tap);
  assert.deepEqual(calls,[]);
  touch();water=true;touch();hit={special:'door'};touch();
  assert.deepEqual(calls,['walk','walkYard','fish','walkYard','door']);
});
