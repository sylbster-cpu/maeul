// 체험판 초기화 실패를 무한 대기 화면으로 남기지 않는다.
export async function boot(path){
 let panel=null,finished=false;
 function show(message){
   if(window.__ready===true)return;
   if(!panel){
     panel=document.createElement('div');panel.className='preview-error';panel.setAttribute('role','alert');
     const text=document.createElement('p');panel.append(text);
     const retry=document.createElement('button');retry.type='button';retry.textContent='다시 열기';retry.style.cssText='padding:12px 20px;border:1px solid #80684d;border-radius:12px;background:#fff3d6;color:#49392c;min-height:44px';retry.onclick=()=>location.reload();panel.append(retry);document.body.append(panel);
   }
   panel.firstChild.textContent=message+' 기존 마을 저장 기록은 변경하지 않습니다.';
 }
 await window.__maeulPreviewInit;
 if(window.__maeulPreviewReady!==true){show('체험판 저장 공간을 준비하지 못했습니다. 저장 공간을 확인하고 다시 열어 주세요.');return;}
 const timer=setTimeout(()=>show('게임 준비가 끝나지 않았습니다. 다시 열어 주세요.'),45000);
 const poll=setInterval(()=>{if(window.__ready===true){clearTimeout(timer);clearInterval(poll);panel?.remove();}},200);
 import(path).catch(error=>{console.error('체험판 모듈 초기화 실패',error);clearTimeout(timer);clearInterval(poll);show('게임 파일을 불러오지 못했습니다.');});
}
