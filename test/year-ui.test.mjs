import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from '../src/three.js';
import {sites} from '../src/year-sites.js';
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
  globalThis.document={body,head,createElement:tag=>new Element(tag),getElementById:id=>id==='menu'?menu:null};
  globalThis.cancelAnimationFrame=()=>{};
  const empty={store:{state:{log:{},crops:{}}}};
  const character={place:'yard',pos:{x:35,z:-36},stop(){}};
  const game=createYear({life:{},audio:{muted:true},view:{outside:new Group(),addLifeTargets(){}},
    character,
    travel:{cancel(){}},input:{setMode(){}},ui:{},fishing:{...empty,cancel(){}},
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
    assert.ok(cards().every(b=>!b.disabled));
  }
});
