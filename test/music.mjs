// 360×640 및 가로 화면 터치 시험. 실제 휴대폰의 스피커 음질 평가는 별도다.
import assert from 'node:assert/strict';
export default async function music(page,{out,logs}){
  const say=(name,value)=>{logs.push((value?'통과  ':'실패  ')+name);assert.ok(value,name);};
  const g=fn=>page.evaluate(fn);
  const original={'house-lab-web:save':'test-house','house-lab-web:fishing':'test-fishing','maeul:gathering':'test-gathering'};
  await page.evaluate(values=>{for(const [k,v] of Object.entries(values))localStorage.setItem(k,v);},original);
  await page.reload();await page.waitForFunction(()=>window.__ready===true);
  say('터치 전 오디오를 열지 않음',await g(()=>window.__music.audio.state==='idle'));
  const size=await g(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight}));
  say('한 화면 안에 연주판과 조작 버튼',size.w<=size.vw&&size.h<=size.vh);
  await page.waitForFunction(()=>window.__music.hasScene,null,{timeout:15000});
  say('악기 그림 아래 여덟 건반에 직접 닿고 이름을 읽을 수 있음',await g(()=>{
    const canvas=document.querySelector('#keys .key-art'),keys=[...document.querySelectorAll('#keys .key')];
    return canvas?.width>0&&canvas.height>0&&keys.length===8&&keys.every(b=>{
      const r=b.getBoundingClientRect();
      return b.getAttribute('aria-label')&&r.height>=44&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    });
  }));
  // 실제 글자 상자와 그린 픽셀을 비교한다. 회전 뒤에도 그림이 사라지거나 음 이름을 덮지 않아야 한다.
  const checkKeyArt=async()=>{
    const gaps=await page.evaluate(async()=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const board=document.querySelector('#keys .key-art'),box=board.getBoundingClientRect();
      const {width,height}=board,sx=width/box.width,sy=height/box.height;
      const {data}=board.getContext('2d').getImageData(0,0,width,height);
      return [...document.querySelectorAll('#keys .key')].map(b=>{
        const r=b.getBoundingClientRect(),label=b.querySelector('.label').getBoundingClientRect();
        const left=Math.ceil((r.left-box.left)*sx),right=Math.floor((r.right-box.left)*sx);
        for(let y=Math.floor((r.bottom-box.top)*sy)-1;y>=(r.top-box.top)*sy;y--){
          for(let x=left;x<right;x++)if(data[(y*width+x)*4+3]){
            return label.top-box.top-(y+1)/sy;
          }
        }
        return null;
      });
    });
    logs.push(JSON.stringify({keys:page.viewportSize(),gaps}));
    say('여덟 금속판과 음 이름 사이에 여백 유지',gaps.length===8&&gaps.every(gap=>gap>=3));
  };
  const originalSize=page.viewportSize();
  await checkKeyArt();
  await page.setViewportSize({width:originalSize.height,height:originalSize.width});
  await checkKeyArt();
  await page.setViewportSize(originalSize);
  await checkKeyArt();
  await page.tap('#note-0');
  await page.waitForFunction(()=>window.__music.audio.played>=1);
  say('첫 터치에 실제 오디오 음 생성',await g(()=>window.__music.audio.played===1));
  await page.tap('#record');await page.tap('#note-0');await page.waitForTimeout(220);await page.tap('#note-2');await page.waitForTimeout(380);await page.tap('#note-4');await page.tap('#record');
  const draft=await g(()=>window.__music.draft);
  say('실제 음 순서와 박자 녹음',draft.notes.length===3&&draft.notes[0][0]===0&&draft.notes[1][0]>=150&&draft.notes[2][0]-draft.notes[1][0]>=300&&draft.notes.map(n=>n[1]).join(',')==='0,2,4');
  say('제목 입력 최대 32자',await page.locator('#title').getAttribute('maxlength')==='32');
  await page.fill('#title','');
  await page.tap('#play');await page.waitForFunction(()=>window.__music.playing);await page.tap('#play');
  say('제목 없이도 녹음 재생',!(await g(()=>window.__music.playing))&&await page.inputValue('#title')==='');
  await page.tap('#save');
  say('빈 제목은 저장만 거절',await g(()=>Object.keys(window.__music.state.songs).length===0&&!!window.__music.draft));
  await page.tap('#share-draft');
  say('빈 제목 공유는 거절',await page.locator('#share-layer').isHidden());
  // 정상 터치 입력은 최대 길이를 넘지 못한다. 우회 입력에서도 재생과 저장 검증을 분리한다.
  await page.evaluate(()=>{document.getElementById('title').value='가'.repeat(40);});
  await page.tap('#play');await page.waitForFunction(()=>window.__music.playing);await page.tap('#play');
  say('긴 제목도 재생 가능',!(await g(()=>window.__music.playing)));
  await page.tap('#save');
  say('긴 제목 저장 거절 및 녹음 유지',await g(()=>Object.keys(window.__music.state.songs).length===0&&!!window.__music.draft));
  await page.fill('#title','숲의 아침');await page.screenshot({path:out+'-record.png'});
  await page.tap('#play');await page.waitForFunction(()=>window.__music.playing);await page.tap('#play');
  say('재생 및 정지',!(await g(()=>window.__music.playing)));
  await page.tap('#share-draft');const link=await page.inputValue('#share-url');
  say('정식 공유 주소 생성',link.startsWith('https://sylbster-cpu.github.io/maeul/music.html#melody='));
  await page.tap('#close-share');await page.tap('#save');
  say('곡 제목과 녹음 저장',await g(()=>Object.values(window.__music.state.songs)[0]?.title==='숲의 아침'));
  await page.reload();await page.waitForFunction(()=>window.__ready===true);
  say('재접속 뒤 곡 유지',await g(()=>Object.values(window.__music.state.songs)[0]?.notes.length===3));
  await page.tap('#library');say('보관함 제목 입력 최대 32자',await page.locator('.song input').getAttribute('maxlength')==='32');await page.fill('.song input','작은 숲');await page.getByRole('button',{name:'이름 저장'}).tap();
  say('곡 이름 변경',await g(()=>Object.values(window.__music.state.songs)[0].title==='작은 숲'));
  await page.getByRole('button',{name:'듣기',exact:true}).tap();await page.waitForFunction(()=>window.__music.audio.played>=1);
  say('저장한 곡 재생',await g(()=>window.__music.playing));
  await page.tap('#play');
  const local=new URL(page.url());local.searchParams.set('test','friend');local.hash=new URL(link).hash;await page.goto(local.href);await page.waitForFunction(()=>window.__ready===true);
  await page.locator('#listen-layer').waitFor({state:'visible'});
  say('친구의 공유 곡 자동 재생·저장 없음',await g(()=>window.__music.audio.state==='idle'&&Object.keys(window.__music.state.songs).length===1));
  await page.tap('#listen');await page.waitForFunction(()=>window.__music.audio.played>=1);
  say('명시적 재생으로 친구 곡 듣기',await g(()=>window.__music.playing));
  await page.tap('#play');
  await page.tap('#library');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'삭제',exact:true}).tap();
  say('곡 삭제',await g(()=>Object.keys(window.__music.state.songs).length===0));
  await page.tap('#close-library');
  const preserved=await page.evaluate(values=>Object.entries(values).every(([k,v])=>localStorage.getItem(k)===v),original);
  say('집·낚시·채집 저장 값 그대로',preserved);
  await page.screenshot({path:out+'-play.png'});
  local.searchParams.set('test','bad');local.hash='#melody=???';await page.goto(local.href);await page.waitForFunction(()=>window.__ready===true);
  say('잘못된 공유 주소는 재생과 저장을 하지 않음',await g(()=>window.__music.audio.state==='idle'&&Object.keys(window.__music.state.songs).length===0&&document.getElementById('listen-layer').hidden));
  // 다른 탭이 쓰는 상황을 흉내 내어 저장 차단 및 아직 화면에 있는 곡의 공유를 검증한다.
  await page.tap('#record');await page.tap('#note-3');await page.tap('#record');
  const external=JSON.stringify({version:1,songs:{'abcdabcdabcdabcd':{title:'다른 탭의 곡',notes:[[0,1]],createdAt:1}}});
  await page.evaluate(raw=>localStorage.setItem('maeul:music',raw),external);
  await page.tap('#save');
  say('다른 탭 원문 보존 및 녹음 유지',await page.evaluate(raw=>localStorage.getItem('maeul:music')===raw&&!!window.__music.draft,external));
  say('새로고침 전 공유 주소 보관 안내',await page.locator('#draft-warning').isVisible()&&await page.locator('#save').isDisabled());
  await page.tap('#share-draft');
  say('저장 충돌 후에도 곡 공유 주소 생성', (await page.inputValue('#share-url')).includes('#melody='));
  await page.tap('#close-share');
  // 게임 메뉴 진입은 오염되지 않은 실제 집 저장 상태에서 별도로 확인.
  await page.evaluate(()=>localStorage.clear());
  await page.goto(local.origin+'/');await page.waitForFunction(()=>window.__ready===true);
  await page.evaluate(()=>window.__game.saveNow());
  await page.tap('#menu-toggle');
  await Promise.all([page.waitForURL('**/music.html'),page.tap('#music-action')]);
  await page.waitForFunction(()=>window.__ready===true);
  say('마을 메뉴에서 기존 집 저장 후 실제 음악 화면 진입',await g(()=>!!window.__music&&!!localStorage.getItem('house-lab-web:save')));
}
