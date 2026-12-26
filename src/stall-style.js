// 좌판처럼 생긴 창의 자리와 글 빛깔(장터, 작업대, 요리, 빗기, 쉼터의 거래). 그림은 캔버스가 그린다(canvas-skins.js, market-art.js).
// 2026-12-24 쉼터의 거래 창(trade-ui.js)도 같은 틀을 쓰게 되어 village-life.js 에서 옮겼다. 글자만 있는 파일이다
export const STALL_STYLE = `
  /* 장터(market-play.js)의 좌판과 광장 작업대(bench-play.js), 요리 손질(cook-ui.js)은 같은 틀을 쓴다. 창의 크기는 팔기, 사기, 고르기에서 늘 같다(2026-12-24 사용자 요청). 넘치는 것은 궤짝 자리 안에서만 넘긴다. 그림은 캔버스가 그리고(market-art.js) 여기서는 자리와 글 빛깔을 정한다 */
  .life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]){box-sizing:border-box;width:min(calc(100vw - 16px),430px);max-width:none;height:min(580px,calc(100dvh - 20px));max-height:none;padding:44px 22px 20px;border:0;border-radius:12px;background:#6b4527;color:#fff4d8;overflow:visible}
  .life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest])[open]{display:flex;flex-direction:column}
  .life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]) h2{align-self:center;margin:0 0 8px;padding:5px 22px 7px;font-size:18px;line-height:1.35;border-radius:8px;background:#8a5a2e;color:#fff8e4}
  .life-panel:is([data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest])>p:empty{display:none}
  .market-body{display:flex;flex-direction:column;flex:1;min-height:0}
  .life-panel #market-coins{position:absolute;left:22px;top:98px;display:flex;align-items:center;box-sizing:border-box;height:44px;margin:0;padding:0 14px 0 44px;font-size:17px;font-weight:bold;color:#ffe08a}
  .market-tabs{display:flex;justify-content:flex-end;gap:8px}
  .life-panel .market-plank,.life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]) .life-close{min-height:48px;margin:0;padding:2px 18px 6px;border:0;border-radius:9px;background:#85562d;color:#fff4d8;text-align:center;font-size:15px;font-weight:bold}
  .life-panel .market-tabs button{width:86px;padding:2px 4px 6px}.life-panel[data-panel=market] .market-tabs{gap:5px}.life-panel[data-panel=market] .market-tabs button{width:68px;font-size:14px;letter-spacing:-.3px}.life-panel .market-tabs [aria-pressed=true]{background:#f7d684;color:#4a2f1b}
  .life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]) .life-close{margin-top:4px}
  .life-panel .market-board{text-wrap:balance;margin:10px 0 8px;padding:9px 14px;font-size:14px;line-height:1.45;color:#fff4d9;background:#3b2616;border-radius:7px;text-align:center;word-break:keep-all}
  .market-list{flex:1 1 0;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;align-content:start;padding:3px}
  .market-list>p{grid-column:1/-1;margin:20px 6px;text-align:center;word-break:keep-all}
  .market-list .market-plank{grid-column:1/-1}
  .life-panel .market-crate{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:124px;margin:0;padding:8px 3px 7px;border:0;border-radius:8px;background:#a06b3a;color:#fff4d8;text-align:center;opacity:1}
  .life-panel .market-big .market-crate{height:168px}.life-panel .market-ask .market-crate{grid-column:2;height:138px}.market-ask .market-plank[data-act=buy]{background:#f7d684;color:#4a2f1b}
  .market-art{display:block;flex:1;width:84%;min-height:0;margin:4px 0 7px}
  .market-crate strong{font-size:14px;line-height:19px;white-space:nowrap;color:#fff8e4}
  .life-panel .market-crate small{display:block;margin:0;font-size:12px;line-height:15px;color:#ffe6b0;white-space:nowrap}
  .market-tag{position:absolute;right:-3px;top:5px;padding:0 7px 0 23px;font-size:13px;font-weight:bold;line-height:21px;color:#4a2f1b;background:#fff6dc}
  .market-tag[data-hot]{color:#4a2f1b;background:#f4b740}
  .life-panel .market-note{min-height:20px;margin:7px 2px 3px;font-size:14px;line-height:20px;text-align:center;color:#ffe9b0;word-break:keep-all}
  .bench-list .market-crate{height:132px;padding-bottom:4px}.bench-list .market-crate strong{line-height:17px}.bench-list .market-art{margin-bottom:12px} /* 이름이 나무판의 윗선에 걸리지 않게 */
  .bench-needs{display:flex;justify-content:center;gap:4px;height:20px}
  .bench-need{display:flex;white-space:nowrap;align-items:center;gap:2px;font-size:12px;line-height:20px;font-weight:bold;color:#fff4d8}.bench-need[data-short]{color:#f4b740}
  .need-art{display:block;width:20px;height:20px}
  .bench-tag{padding:0 8px 0 14px}
  @media(max-width:370px),(max-width:620px) and (max-height:480px){.life-panel[data-panel=market] .market-tabs button{width:60px;font-size:13px}}
  @media(max-width:350px){.bench-needs{gap:2px}.bench-need{gap:1px;letter-spacing:-.4px}.need-art{width:14px}.life-panel .market-shelf .market-crate{height:110px}.life-panel .market-ask .market-crate{height:120px}.life-panel .market-tabs button{width:68px}.life-panel[data-panel=market] .market-tabs button{width:51px;font-size:12px}.life-panel #market-coins{padding:0 8px 0 38px;font-size:15px}.market-crate strong{font-size:13px}}
  @media(max-height:480px) and (orientation:landscape){.life-panel:is([data-panel=market],[data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]){width:min(96vw,680px)}.market-list{grid-template-columns:repeat(6,minmax(0,1fr))}.life-panel .market-crate{height:112px}.life-panel :is(.market-big,.market-ask) .market-crate{height:104px}.bench-need{letter-spacing:-.4px}.need-art{width:16px}.life-panel[data-panel=market] h2{position:absolute;top:36px;z-index:1}.life-panel:is([data-panel=craft],[data-panel=cook],[data-panel=brush],[data-panel=fest]){padding-top:26px}.bench-list .market-crate{height:116px}.life-panel #market-coins{top:46px}.life-panel .market-big .market-plank{grid-column:span 3;align-self:center}.life-panel .market-ask .market-crate{grid-column:1/3;grid-row:1/3}.life-panel .market-ask .market-plank{grid-column:3/-1;align-self:center}.life-panel .market-board{margin:4px 0;padding:5px 14px}}
  @media(max-height:340px) and (orientation:landscape){.life-panel:is([data-panel=craft],[data-panel=brush],[data-panel=fest]){height:calc(100dvh - 8px);padding:20px 22px 12px}.life-panel .market-board{margin:2px 0;padding:3px 12px}.bench-list .market-crate{height:104px}.market-body .market-note{margin:2px 0}}
`;
