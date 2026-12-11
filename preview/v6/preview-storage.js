// 체험판의 장기 기록과 탭 임시 기록을 운영판과 다른 이름 공간에 둔다.
// 운영 기록의 값은 읽거나 쓰지 않는다. 체험판 기록도 탭 사이의 옛 사본으로 덮지 않는다.
(() => {
  const prefix='maeul-preview:v6:',legacy='maeul-preview:20261210:',localNS=prefix+'local:',sessionNS=legacy+'session:',marker=prefix+'meta:migration';
  const keys=(native,ns)=>{const out=[];for(let i=0;i<native.length;i++){const k=native.key(i);if(k&&k.startsWith(ns))out.push(k.slice(ns.length));}return out;};
  function scoped(native,ns){
    return Object.freeze({get length(){return keys(native,ns).length;},key(i){return keys(native,ns)[i]??null;},getItem(k){return native.getItem(ns+String(k));},setItem(k,v){native.setItem(ns+String(k),String(v));},removeItem(k){native.removeItem(ns+String(k));},clear(){for(const k of keys(native,ns))native.removeItem(ns+k);}});
  }
  function migrate(local,session){
    let raw=local.getItem(marker);
    if(raw==='ready')return;
    if(raw===null){
      // 새 저장본이 이미 있으면 과거 탭의 기록을 섞지 않는다.
      if(keys(local,localNS).length){local.setItem(marker,'ready');return;}
      // 먼저 이전 탭의 원문을 복구 기록에 보관한다. 중간에 쓰기가 실패해도 재개할 수 있다.
      const entries=keys(session,legacy+'local:').map(k=>[k,session.getItem(legacy+'local:'+k)]);
      raw=JSON.stringify({version:1,entries});
      local.setItem(marker,raw);
    }
    const plan=JSON.parse(raw);
    if(plan?.version!==1||!Array.isArray(plan.entries)||!plan.entries.every(e=>Array.isArray(e)&&e.length===2&&typeof e[0]==='string'&&typeof e[1]==='string'))throw Error('체험판 옮김 기록을 읽을 수 없습니다');
    for(const [k,v] of plan.entries){
      if(local.getItem(marker)!==raw)throw Error('다른 탭에서 기록을 옮기고 있습니다');
      const old=local.getItem(localNS+k);
      if(old!==null&&old!==v)throw Error('체험판 기존 기록과 옮길 기록이 다릅니다');
      if(old===null)local.setItem(localNS+k,v);
      if(local.getItem(localNS+k)!==v)throw Error('체험판 기록 옮김을 확인하지 못했습니다');
    }
    if(local.getItem(marker)!==raw)throw Error('다른 탭에서 기록을 옮기고 있습니다');
    local.setItem(marker,'ready'); // 이전 탭의 사본은 재차 가져오지 않는다. 원본은 지우지 않는다.
  }
  window.__maeulPreviewReady=false;
  async function init(){
    const nativeLocal=window.localStorage,nativeSession=window.sessionStorage;
    const setup=()=>{
      migrate(nativeLocal,nativeSession);
      const a=scoped(nativeLocal,localNS),b=scoped(nativeSession,sessionNS);
      for(const box of [a,b]){box.setItem('__probe__','1');if(box.getItem('__probe__')!=='1')throw Error('저장 공간을 확인하지 못했습니다');box.removeItem('__probe__');}
      Object.defineProperty(window,'localStorage',{value:a,writable:false,configurable:false});
      Object.defineProperty(window,'sessionStorage',{value:b,writable:false,configurable:false});
      if(window.localStorage!==a||window.sessionStorage!==b)throw Error('저장 공간을 분리하지 못했습니다');
      // 브라우저의 저장 알림에는 실제 접두사가 붙어 있다. 체험판에 해당하는 키만 전달한다.
      window.__maeulPreviewStorageKey=event=>{
        if(event.storageArea!==nativeLocal)return undefined;
        if(event.key===null)return null;
        return typeof event.key==='string'&&event.key.startsWith(localNS)?event.key.slice(localNS.length):undefined;
      };
      window.__maeulPreviewLockName=key=>prefix+'lock:'+key;
      window.__maeulPreviewReady=true;
    };
    // 여러 탭이 처음 열릴 때 Web Locks로 옮김 작업을 순서대로 진행한다.
    const locks=window.navigator?.locks;
    if(locks?.request)await locks.request(prefix+'lock:initialize',setup);else setup();
  }
  window.__maeulPreviewInit=init().catch(error=>{window.__maeulPreviewReady=false;console.error('체험판 저장 공간을 준비하지 못했습니다.',error);});
})();
