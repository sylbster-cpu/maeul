import test from 'node:test';
import assert from 'node:assert/strict';
// 저장 공간을 준비하지 못했을 때의 안내. 체험판과 기존 마을은 같은 사이트의 저장 공간을 나눠 쓰므로,
// 사이트 데이터를 지우라고 읽힐 말을 하면 기존 마을의 집이 함께 지워진다.
function fake(){
 const made=[],el=()=>{const e={children:[],style:{},textContent:'',setAttribute(){},append(...c){e.children.push(...c);},remove(){e.removed=true;},get firstChild(){return e.children[0];}};made.push(e);return e;};
 const body=el();
 return {made,body,document:{createElement:el,body}};
}
test('저장 공간 준비에 실패하면 게임을 불러오지 않고, 사이트 데이터를 지우지 말라고 알린다',async()=>{
 const f=fake();
 globalThis.window={__maeulPreviewInit:Promise.resolve(),__maeulPreviewReady:false};globalThis.document=f.document;
 const {boot}=await import('../preview-boot.js');
 let imported=false;
 await boot('data:text/javascript,globalThis.__previewBootLoaded=true');
 imported=globalThis.__previewBootLoaded===true;
 const panel=f.body.children[0],text=panel.firstChild.textContent;
 assert.equal(imported,false);
 assert.match(text,/체험판 저장 공간을 준비하지 못했습니다/);
 assert.match(text,/사이트 데이터는 지우지 마세요/);
 assert.match(text,/지우면 기존 마을의 집과 기록도 함께 지워집니다\.$/);
 assert.doesNotMatch(text,/저장 공간을 확인/);
 assert.equal(panel.children[1].textContent,'다시 열기');
 delete globalThis.window;delete globalThis.document;
});
