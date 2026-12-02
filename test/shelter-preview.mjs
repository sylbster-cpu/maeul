// 실제 서버를 사용하지 않는 독립 조작 체험. 기존 집 저장을 건드리지 않는지 확인한다.
// TOUCH=1 node tools/shot.mjs /shelter.html?preview=1 shots/shelter-preview 360 640 test/shelter-preview.mjs
import assert from 'node:assert/strict';
export default async function shelterPreview(page,{out,logs}){
  const g=fn=>page.evaluate(fn);
  const say=(text,condition,info='')=>{logs.push((condition?'통과  ':'실패  ')+text+' '+info);assert.ok(condition,text);};
  const tap=async cell=>{
    const p=await page.evaluate(c=>window.__shelterPreview.view.projectCell(c),cell);
    await page.touchscreen.tap(p.x,p.y);
  };
  const item=async (mark,slot)=>{
    const p=await page.evaluate(([m,s])=>window.__shelterPreview.view.projectItem(m,s),[mark,slot]);
    assert.ok(p);await page.touchscreen.tap(p.x,p.y);
  };
  const read=()=>g(()=>({mode:window.__shelterPreview.mode,state:window.__shelterPreview.state,sheet:window.__shelterPreview.sheet}));
  const before=await g(()=>{
    localStorage.setItem('house-lab-web:save','test-house');
    localStorage.setItem('house-lab-web:fishing','test-fishing');
    localStorage.setItem('maeul:gathering','test-gathering');
    return {saved:Object.entries(localStorage).sort(),width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,stage:document.getElementById('stage').getBoundingClientRect().height};});
  const viewport=page.viewportSize(), portrait=viewport.height>viewport.width;
  say('한 화면에 걷는 장면이 넓게 보인다',before.width<=viewport.width&&before.height<=viewport.height&&
    before.stage/viewport.height>=(portrait?0.75:0.70),JSON.stringify(before));
  const initial=await read();say('친구 가구와 내 빈 슬롯이 보인다',Object.keys(initial.state.items.wind).length===3&&Object.keys(initial.state.items.tree).length===0);
  await page.screenshot({path:out+'-1-walk.png'});
  await page.tap('#build');
  say('꾸미기 목록 열림',(await read()).sheet);
  await page.tap('#sheet-backdrop',{position:{x:12,y:15}});
  say('목록 바깥은 접기만 한다',!(await read()).sheet&&Object.keys((await read()).state.items.tree).length===0);
  await page.tap('#catalog');await page.tap('#kind-stool');
  await tap('0_0');await tap('6_0');await tap('7_1');
  const placed=await read();
  say('가구 3개 이어 놓기',Object.keys(placed.state.items.tree).length===3,JSON.stringify(placed.state.items.tree));
  await page.screenshot({path:out+'-2-build.png'});
  await item('wind','1');
  say('친구 가구는 변경하지 않고 표식을 알린다',JSON.stringify((await read()).state.items.wind)===JSON.stringify(initial.state.items.wind)&&await g(()=>document.getElementById('message').textContent.includes('친구 가구')));
  await item('tree','0');
  say('내 가구 편집 버튼이 보인다',(await read()).mode==='edit');
  await page.tap('#rotate');say('회전 성공',(await read()).state.items.tree['0'].rot===1);
  await page.tap('#move');await tap('0_1');
  say('이동 성공',(await read()).state.items.tree['0'].cell==='0_1');
  await page.tap('#move');await page.tap('#cancel-move');
  say('옮기기 그만두면 원래 자리 유지',(await read()).state.items.tree['0'].cell==='0_1');
  await page.tap('#remove');
  say('내 가구만 치우기',!(await read()).state.items.tree['0']&&Object.keys((await read()).state.items.wind).length===3);
  await page.tap('#done');
  say('완료하면 걷기',(await read()).mode==='walk');
  await tap('4_1');
  await page.waitForTimeout(1600);
  const pos=await g(()=>({...window.__shelterPreview.view.character.pos}));
  say('캐릭터가 빈 칸으로 이동',Math.hypot(pos.x-4.5,pos.z-1.5)<0.3,JSON.stringify(pos));
  const project=cell=>page.evaluate(c=>window.__shelterPreview.view.projectCell(c),cell);
  const walk=cell=>page.waitForFunction(c=>{
    const {x,z}=window.__shelterPreview.view.character.pos;
    const [a,b]=c.split('_').map(Number);
    return Math.hypot(x-a-0.5,z-b-0.5)<0.3;
  },cell);
  // 카메라는 걸음이 끝난 뒤에도 잠시 따라 움직인다. 화면 자리가 멈춘 뒤에 잰다(멈추기 전에 재면 느린 CI 에서 25px 문턱을
  // 0.4px 차이로 넘지 못하거나 한 칸 크기가 바뀌는 중에 재어 흔들렸다. PR #58 CI, 2026-12-02 Claude)
  const settle=async(cell)=>{
    let p=await project(cell);
    for(let i=0;i<60;i++){
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const q=await project(cell);
      if(Math.hypot(q.x-p.x,q.y-p.y)<0.3)return q;
      p=q;
    }
    return p;
  };
  const from=await settle('8_6');
  await tap('8_6');await walk('8_6');
  const followed=await settle('8_6');
  const centerX=viewport.width/2;
  say('걸어서 기존 8칸을 넘어가면 카메라가 따라온다',
    Math.abs(followed.x-centerX)<Math.abs(from.x-centerX)-25,JSON.stringify({from,followed}));
  const distance=async(a,b)=>{
    const [p,q]=await Promise.all([project(a),project(b)]);
    return Math.hypot(p.x-q.x,p.y-q.y);
  };
  await settle('6_6');
  const oldScale=await distance('6_6','7_6');
  await page.tap('#build');await page.tap('#kind-lamp');
  const cdp=await page.context().newCDPSession(page);
  const bounds=await page.locator('#shelter-canvas').boundingBox();
  const y=Math.round(bounds.y+bounds.height/2), width=bounds.width;
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x:Math.round(x),y,id:1}]});
  const drag=async(from,middle,to)=>{
    await touch('touchStart',width*from);
    await touch('touchMove',width*middle);
    await touch('touchMove',width*to);
    await touch('touchEnd');
  };
  await drag(0.18,0.44,0.82);
  say('꾸미기 중 화면을 밀 때 가구가 놓이지 않는다',Object.keys((await read()).state.items.tree).length===2);
  await settle('10_11');
  const newScale=await distance('10_11','11_11');
  say('먼 쪽도 한 칸 크기가 유지된다',oldScale>=(portrait?24:20)&&Math.abs(newScale-oldScale)<0.1,
    JSON.stringify({oldScale,newScale}));
  await tap('11_11');
  say('확장된 모서리 칸에 가구를 놓을 수 있다',(await read()).state.items.tree['0'].cell==='11_11');
  await page.screenshot({path:out+'-4-expanded.png'});
  await page.tap('#done');await tap('10_11');await walk('10_11');
  say('확장된 가장자리까지 걸어간다',!(await g(()=>window.__shelterPreview.view.character.routeBlocked)));
  await page.waitForFunction(()=>!window.__shelterPreview.view.character.walking);
  await drag(0.82,0.44,0.18);
  await g(()=>{
    const view=window.__shelterPreview.view;
    const frames=[];
    let frame;
    function record(){
      frames.push(view.projectCell('5_5'));
      frame=requestAnimationFrame(record);
    }
    record();
    window.__readCameraFrames=()=>{
      cancelAnimationFrame(frame);
      delete window.__readCameraFrames;
      return frames;
    };
  });
  await tap('4_2');await walk('4_2');
  const frames=await g(()=>window.__readCameraFrames());
  const moved=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const excursion=Math.max(...frames.map(point=>moved(point,frames[0])));
  const biggestStep=Math.max(...frames.slice(1).map((point,i)=>moved(point,frames[i])));
  say('화면을 밀고 걷기 시작해도 카메라가 한 프레임에 튀지 않는다',
    excursion>55&&biggestStep<48,JSON.stringify({excursion,biggestStep}));
  const after=await g(()=>Object.entries(localStorage).sort());
  say('기존 집과 채집·낚시 저장의 키와 값 모두 미변경',JSON.stringify(after)===JSON.stringify(before.saved));
  await page.screenshot({path:out+'-3-complete.png'});
}
