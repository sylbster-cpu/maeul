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
    rects.forEach(({x,y,w,h},i)=>{
      const on=buttons[i].classList.contains('active');
      const cx=x+w/2,base=y+Math.round(h*.5);
      const breadth=Math.min(20,w*.29),len=(h-21)*(.78-.038*i);
      const strip=ctx.createLinearGradient(cx-breadth/2,0,cx+breadth/2,0);
      strip.addColorStop(0,on?'#ae5a1f':'#6a665e');
      strip.addColorStop(.25,on?'#ffce61':'#e0d2af');
      strip.addColorStop(.52,on?'#fff3a2':'#fff8df');
      strip.addColorStop(1,on?'#e39033':'#999582');
      ctx.fillStyle=i<4?'#95613b':'#476752';
      ctx.fillRect(x+7,base-5,w-14,6);
      ctx.fillStyle='#563f2b';
      ctx.fillRect(x+7,base,w-14,2);
      const end=base+4+(on?2:0);
      ctx.fillStyle=strip;
      ctx.fillRect(cx-breadth/2,end-len,breadth,len);
      ctx.beginPath();ctx.ellipse(cx,end,breadth/2,3,0,0,Math.PI);ctx.fill();
      ctx.fillStyle=on?'#a45425':'#735841';
      ctx.beginPath();ctx.arc(cx,end-6,2.1,0,2*Math.PI);ctx.fill();
      if(on){
        ctx.fillStyle='#985720';
        for(const side of [-1,1]){
          const px=cx+side*(breadth/2+6);
          ctx.fillRect(px-1,base-16,2,9);ctx.fillRect(px-4,base-13,8,2);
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
      return {x:r.left-box.left,y:r.top-box.top,w:r.width,h:r.height};
    });
    draw();row.classList.add('painted');
  }
  new ResizeObserver(resize).observe(row);resize();
  return draw;
}
