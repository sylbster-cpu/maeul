// 같은 프레임을 두 번 그려 해변의 전체 열과 화면에 걸친 열의 색을 비교한다.
// TOUCH=1 node tools/shot.mjs / shots/coast 390 844 test/coast-render.mjs
import assert from 'node:assert/strict';
export default async function coast(page,{logs}) {
  for(const [width,height] of [[390,844],[844,390],[360,800],[800,360]]){
    await page.setViewportSize({width,height});
    const samples=await page.evaluate(async rotate=>{
      const {view:v,character:c}=window.__game;
      const r=v.renderer,gl=r.getContext(),strips=[];
      v.scene.traverse(o=>{if(o.geometry?.userData.coastStrip)strips.push(o);});
      if(strips.length!==6)throw Error('해변 여섯 띠를 찾지 못했습니다.');
      const result=[];
      const read=()=>{
        r.render(v.scene,v.camera);
        const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return {pixels,triangles:r.info.render.triangles,calls:r.info.render.calls};
      };
      const spots=rotate?Array.from({length:8},(_,i)=>[i%2?12.5:35,29]):[[12,12.6],[46,-33.2],[12.5,28.5],[37,29]];
      for(const [i,[x,z]] of spots.entries()){
        if(rotate){
          v.setQuality(i<4?'standard':'light');
          v.rotateCamera(1);
          v.zoomBy(i%2?1.5:1/1.5);
        }
        c.setPlace('yard',x,z,0);v.snapFocus(x,z);
        await new Promise(requestAnimationFrame);
        v.update(.15,c.pos);
        const shown=read();
        // 변경 전처럼 420칸을 행 순서로 전부 그려 같은 시각의 색을 대조한다.
        const saved=strips.map(o=>[o.visible,o.geometry]);
        for(const o of strips){
          o.visible=true;
          o.geometry=o.geometry.clone();
          const indices=[],cols=421,rows=o.geometry.attributes.position.count/cols;
          for(let row=0;row<rows-1;row++)for(let col=0;col<cols-1;col++){
            const a=row*cols+col,b=a+1,d=a+cols,e=d+1;
            indices.push(a,d,b,b,d,e);
          }
          o.geometry.setIndex(indices);o.geometry.setDrawRange(0,Infinity);}
        const full=read();
        strips.forEach((o,i)=>{o.geometry.dispose();o.visible=saved[i][0];o.geometry=saved[i][1];});
        let changed=0;
        for(let i=0;i<shown.pixels.length;i+=4)
          if(shown.pixels[i]!==full.pixels[i]||shown.pixels[i+1]!==full.pixels[i+1]||shown.pixels[i+2]!==full.pixels[i+2])changed++;
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL 읽기 오류');
        result.push({i,x,z,changed,full:full.triangles,shown:shown.triangles,calls:[full.calls,shown.calls]});
      }
      return result;
    },width===360||height===360);
    logs.push(JSON.stringify({width,samples}));
    for(const s of samples){assert.equal(s.changed,0);assert.ok(s.shown<s.full);assert.ok(s.calls[1]<=s.calls[0]);}
  }
}