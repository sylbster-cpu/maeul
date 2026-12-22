// 소리 입력·포커스·음 이름은 실제 버튼에 둔다. 금속판은 크기 또는 눌림이 바뀔 때만 한 번 그린다.
export function mountKeys(row,buttons){
  const board=document.createElement('canvas'),ctx=board.getContext('2d');
  if(!ctx||typeof ResizeObserver==='undefined')return;
  board.setAttribute('aria-hidden','true');board.className='key-art';
  row.prepend(board);
  let scale=1,rects=[];
  function draw(){
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,board.width/scale,board.height/scale);
    rects.forEach(({x,y,w,space},i)=>{
      const on=buttons[i].classList.contains('active');
      // 음 이름 위는 눌린 동안에도 비운다. 글자를 키워 공간이 부족하면 이름을 우선한다.
      if(space<21)return;
      const cx=x+w/2,top=y+5;
      const length=Math.floor((space-11)*(1-.04*i));
      const breadth=Math.min(13,w*.19,(space-11)*.48);
      const end=top+length+(on?2:0);
      const rail=Math.min(20,w*.34);
      ctx.fillStyle=i<4?'#895332':'#39614c';
      ctx.fillRect(cx-rail,top+2,rail*2,4);
      ctx.fillStyle='#f6ca73';
      for(const side of [-1,1])ctx.fillRect(cx+side*(rail-4)-1,top+3,2,2);
      const strip=ctx.createLinearGradient(cx-breadth/2,0,cx+breadth/2,0);
      strip.addColorStop(0,on?'#ae5a1f':'#6a665e');
      strip.addColorStop(.25,on?'#ffce61':'#e0d2af');
      strip.addColorStop(.52,on?'#fff3a2':'#fff8df');
      strip.addColorStop(1,on?'#e39033':'#999582');
      // 금속판의 자유로운 끝이 아래로 길게 보이도록 받침은 위쪽에 고정한다.
      ctx.fillStyle=strip;
      ctx.fillRect(cx-breadth/2,top,breadth,end-top-2);
      ctx.beginPath();ctx.ellipse(cx,end-2,breadth/2,2,0,0,Math.PI);ctx.fill();
      ctx.fillStyle=on?'#a45425':'#735841';
      ctx.beginPath();ctx.arc(cx,top+4,1.5,0,2*Math.PI);ctx.fill();
      if(on){
        ctx.fillStyle='#985720';
        for(const side of [-1,1]){
          const px=cx+side*(breadth/2+6);
          ctx.fillRect(px-1,end-7,2,7);ctx.fillRect(px-3.5,end-4.5,7,2);
        }
      }
    });
  }
  function resize(){
    const box=row.getBoundingClientRect();
    if(!box.width||!box.height)return;
    scale=Math.min(2,window.devicePixelRatio||1);
    board.width=Math.round(box.width*scale);board.height=Math.round(box.height*scale);
    rects=buttons.map(b=>{
      const r=b.getBoundingClientRect();
      const space=b.querySelector('.label').getBoundingClientRect().top-r.top;
      return {x:r.left-box.left,y:r.top-box.top,w:r.width,space};
    });
    draw();row.classList.add('painted');
  }
  const observer=new ResizeObserver(resize);
  observer.observe(row);
  for(const b of buttons)observer.observe(b.querySelector('.label'));
  resize();
  return draw;
}
