// 시험판만 사용한다. 운영 집/낚시 기록에는 접근하지 않으며 탭 안에서만 보존한다.
(() => {
  const prefix='maeul-preview:20261210:';
  function scoped(native,kind){
    const ns=prefix+kind+':';
    function keys(){const out=[];for(let i=0;i<native.length;i++){const k=native.key(i);if(k&&k.startsWith(ns))out.push(k.slice(ns.length));}return out;}
    return Object.freeze({get length(){return keys().length;},key(i){return keys()[i]??null;},getItem(k){return native.getItem(ns+String(k));},setItem(k,v){native.setItem(ns+String(k),String(v));},removeItem(k){native.removeItem(ns+String(k));},clear(){for(const k of keys())native.removeItem(ns+k);}});
  }
  try {
    // 운영 localStorage를 읽지도 않는다. 시험판의 두 저장 공간은 현재 탭의 sessionStorage에만 둔다.
    const native=window.sessionStorage,a=scoped(native,'local'),b=scoped(native,'session');
    Object.defineProperty(window,'localStorage',{value:a,writable:false,configurable:false});
    Object.defineProperty(window,'sessionStorage',{value:b,writable:false,configurable:false});
    if(window.localStorage!==a||window.sessionStorage!==b)throw Error('storage not isolated');
    for(const box of [a,b]){box.setItem('__probe__','1');if(box.getItem('__probe__')!=='1')throw Error('storage unavailable');box.removeItem('__probe__');}
    window.__maeulPreviewReady=true;
  }catch(error){window.__maeulPreviewReady=false;console.error('체험판 저장 공간을 분리하지 못했습니다.',error);}
})();