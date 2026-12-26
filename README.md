# 집짓기 시제품 (Three.js 웹판)

생활형 협동 RPG의 첫 단계인 집 꾸미기 시제품입니다. 짓는 방식은 동물의 숲을 따릅니다. 정해진 집을 갖고, 키우고, 겉모습을 고르고, 문으로 들어가 방을 꾸밉니다.

## 실행

```bash
npm install
```

```bash
npm run serve
```

브라우저에서 `http://localhost:5173` 을 엽니다. `index.html` 을 더블클릭해서는 열리지 않습니다 (모듈 스크립트는 서버를 거쳐야 합니다). Node.js 가 없고 Python 이 있으면 이 폴더에서 `python -m http.server 5173` 으로도 열 수 있습니다.

GitHub Pages 에는 이 폴더를 그대로 올리면 됩니다. three.js(r170)는 `vendor/three.module.min.js`에 넣어 두고 쓰므로(2026-12-16부터. 전에는 CDN) `node_modules` 는 올리지 않아도 됩니다. `assets/`와 `vendor/`는 함께 올려야 합니다.

## 들어 있는 것

- 마당과 방. 마당에는 집의 겉모습이 서 있고, 집을 누르거나 문으로 걸어가면 방 화면으로 바뀝니다
- 집 키우기 세 단계. 방이 6×6칸에서 10×10칸까지 넓어지고 겉모습도 커집니다
- 겉모습 고르기 (지붕, 외벽, 문의 색), 방 꾸미기 (바닥재, 벽지)
- 가구 15종을 방과 마당에 놓기, 돌리기, 옮기기, 치우기
- 올려놓는 소품 5종. 탁자, 수납장, 서랍장 위에 놓습니다. 가구를 옮기거나 돌리면 위의 소품이 따라가고, 가구를 치우면 함께 치워집니다
- 벽에 거는 것 6종 (액자와 선반). 방의 벽에 겁니다. 창문과 문 자리에는 걸 수 없습니다. 카메라 쪽 벽에 건 것은 카메라를 돌려야 보입니다
- 캐릭터 걷기 (키와 누르기), 가구 충돌, 90도씩 도는 카메라, 확대와 축소
- 되돌리기와 다시 하기 (Ctrl+Z, Ctrl+Shift+Z, 꾸미기 모드의 버튼)
- 자동 저장. 바뀔 때마다 브라우저(localStorage)에 저장하고 다시 열면 이어집니다. 저장은 브라우저와 주소마다 따로입니다
- 집 공유. 위쪽 **집 공유** 버튼으로 지금 꾸민 집의 배치를 링크에 담아 보내면 친구가 읽기 전용으로 구경합니다. 서버를 쓰지 않으며, **구경만 할 때는** 친구의 저장된 집이 바뀌지 않습니다. **내 집으로** 버튼으로 돌아옵니다. 집을 바꾼 뒤에는 새 링크를 만들어야 합니다
- **마을 보관:** 메뉴의 「마을 보관」에서 집과 모든 기록을 파일이나 글 하나로 담고, 다른 휴대폰이나 브라우저에서 엽니다. 열면 지금 마을은 한 벌 남겨 두어 되돌릴 수 있습니다. 계정, 온라인 집, 공동 쉼터의 자리와 하고 있는 거래는 담기지 않습니다. 서버로 보내지 않습니다.
- **다른 브라우저로 집 복사:** 기존 집에서 **집 공유** 링크를 보관한 뒤 새 브라우저에서 열면 **집 가져오기**가 나타납니다. 확인하면 기존 브라우저의 저장 집은 건드리지 않고, **새 브라우저에 원래 있던 집을 따로 보관**한 뒤 링크의 배치를 그 브라우저의 개인 집으로 복사합니다. 새 브라우저의 **집 공유 → 보관된 다른 집과 맞바꾸기**를 누르면 지금 집도 따로 남긴 채 두 집을 번갈아 사용할 수 있습니다. 한 번에 보관하는 다른 집은 하나이며, 그 상태에서 또 다른 링크의 집을 바로 가져올 수는 없습니다. **가져오기 전 새 브라우저에 저장된 집이 없었다면 맞바꾸기 버튼은 나타나지 않습니다.** 다른 탭에서 집이 변경되면 오래된 탭의 자동 저장을 중단하고 다시 열도록 안내합니다. 이 기능은 **Firebase 익명 계정, 온라인 집 소유권, 방명록은 옮기지 않습니다.**

  - Claude 임시 게시 화면에서 눌러도 링크의 주소는 항상 **GitHub Pages 정식 배포 주소**를 사용합니다. 공유 기능 PR을 병합하고 Pages에 반영한 뒤에 링크를 시험해야 합니다.
- 휴대폰 터치 조작. 가구는 누른 채 자리를 고르고 떼면 놓입니다. 끌어서 옮기고, 두 손가락으로 확대합니다. 키가 하던 일은 모두 버튼으로도 됩니다
- 연못 낚시(2단계 시제품). 마당 옆 연못의 물을 누르면 물가로 걸어가 찌를 던집니다. 찌가 흔들릴 때는 기다리고, 완전히 잠길 때 화면을 누르면 낚습니다. 물고기는 4종이고, 종류별로 가장 큰 크기와 처음 잡은 날(한국 날짜)을 **낚시 기록** 버튼에서 봅니다. 기록은 이 브라우저에만, 집과 따로 저장됩니다

## 구조

| 파일 | 맡은 일 |
|---|---|
| `src/parts.js` | 가구, 바닥재, 벽지, 겉모습 색, 집의 단계 (자료만) |
| `src/state.js` | 규칙. 모든 변경은 명령으로 처리하고 가구마다 고유 ID 를 붙입니다. three.js 를 쓰지 않습니다 |
| `src/history.js` | 되돌리기. 명령마다 반대 명령을 기록하고, 되돌릴 때 다시 검증합니다 |
| `src/save.js` | 저장과 불러오기. 저장 형식 버전과 변환 자리가 여기 있습니다 |
| `src/online.js`, `src/online-service.js`, `src/online-data.js`, `src/online-ui.js` | Firebase 온라인 공유(선택), 익명 로그인, 방문 인사, 모바일 대화창 |
| `firestore.rules` | Firestore 집 공개·방명록 보안 규칙 |
| `src/sample.js` | 처음 놓여 있는 가구 |
| `src/view.js` | 화면. 마당의 집과 방을 그리고 카메라를 다룹니다 |
| `src/input.js` | 조작. 포인터와 키 입력을 명령으로 바꿉니다 |
| `src/character.js` | 걷기, 충돌, 길 찾기 |
| `src/fishing.js` | 낚시 규칙. 물고기 표, 입질 계획과 판정, 낚시 기록의 명령과 저장(집과 다른 열쇠). three.js 를 쓰지 않습니다 |
| `src/fishing-play.js`, `src/fishing-view.js`, `src/fishing-ui.js` | 낚시의 흐름(물가로 걷기, 던지기, 잠길 때 누르기), 연못과 찌 그리기, 낚시 기록 창 |
| `src/ui.js`, `src/main.js`, `page.html` | 도구 목록과 버튼, 시작, 마당과 방 오가기 |
| `tools/pack-models.mjs` | glTF 모델을 `assets/models.json` 하나로 묶습니다 |

`page.html` 이 화면 본문이고 `index.html` 은 그것을 감싼 파일입니다. `page.html` 을 고치거나 `src/` 의 `import` 를 바꾼 뒤에는 `npm run index` 를 실행합니다. 쪽마다 미리 받을 모듈의 목록(`tools/preload.mjs`)도 이때 다시 적힙니다.

## 가구 추가

1. 모델 파일(`.gltf`, `.bin`)과 함께 받은 텍스처(`.png`)를 `assets-src/furniture/` 에 넣습니다. 나눠 준 사본에는 원본 모델이 빠져 있지만, 이미 쓰는 모델은 묶어 둔 것을 그대로 쓰므로 새 모델만 넣으면 됩니다. `.glb` 파일은 아직 읽지 못합니다.
2. `src/parts.js` 의 `PARTS` 에 한 줄을 더합니다. 예: `bench: { label: '낮은 탁자', size: [3, 2], model: 'furniture/table_low' }`
3. `npm run pack` 을 실행합니다. 모델의 크기가 표로 나오므로 칸에 맞는지 확인합니다. 한 칸은 1 단위이고 의자 하나 크기입니다.

놓이는 자리는 `layer` 로 정합니다. 적지 않으면 바닥의 가구, `'rug'` 는 가구 아래, `'top'` 은 가구 위의 소품, `'wall'` 은 벽에 거는 것입니다. 소품을 받칠 가구에는 윗면 높이 `surface` 를, 벽에 거는 것에는 차지하는 벽 칸 수 `span` 과 높이 `hang` 을 적습니다.

앉을 수 있는 가구에는 `seat` 를 적습니다. `h` 는 앉는 면의 높이, `z` 는 앉는 자리가 가운데에서 앞으로 나온 거리, `x` 는 자리가 여럿일 때의 좌우 위치입니다.

모델이 칸 가운데에서 어긋나면 `offset`, 크기가 안 맞으면 `scale` 을 그 줄에 적습니다. 바닥재, 벽지, 지붕 색도 같은 파일의 목록에 한 줄을 더하면 보기에 나타납니다.

## 확인

```bash
npm test
```

규칙, 되돌리기, 저장 테스트입니다. 공유 링크 변환·손상 복구 테스트(`test/share.test.mjs`), 집 복사·양방향 교환·비정상 종료 복구·다른 탭 충돌 차단 시험(`test/house-transfer.test.mjs`)도 포함됩니다. 화면 확인은 서버를 띄운 채 `node tools/shot.mjs / 출력이름 1280 800 test/tour.mjs` 로 자동 둘러보기를 돌립니다. 소품과 벽걸이는 `test/decor.mjs` 로 같은 방식으로 확인합니다. 터치 조작은 `TOUCH=1 node tools/shot.mjs / 출력이름 390 844 test/touch.mjs` 로 확인합니다. 의자에 앉기는 `test/sit.mjs` 를 두 방식 모두로 돌립니다(마우스는 `1280 800`, 터치는 `TOUCH=1` 과 `390 844`).
집 공유 브라우저 시험은 서버를 띄운 채 `node tools/shot.mjs / shots/share 390 844 test/share.mjs` 로 실행합니다. 같은 탭 공유 링크 전환, 조작된 링크, 원래 집 저장 보호를 확인합니다.
집을 다른 브라우저로 가져오고 두 집을 맞바꾸는 모바일 시험은 `test/house-transfer.mjs`, 오래된 다른 탭의 자동 저장을 차단하는 시험은 `test/house-transfer-tabs.mjs`로 실행합니다.
마을에서 같은 쉼터의 친구 보이기는 `TOUCH=1 node tools/shot.mjs / shots/village-friends 390 844 test/village-friends.mjs` 로 확인합니다(흉내 낸 서버로 친구가 나타나고 걷고 떠나는 것, 이름표, 방에 들어가거나 화면을 숨기면 자리를 비우는 것, 기억하는 쉼터가 없으면 쉼터 연결을 불러오지 않는 것). 실제 Firebase 에는 접속하지 않습니다.

광장과 초원 걷기는 `TOUCH=1 node tools/shot.mjs / shots/commons 390 844 test/commons.mjs` 로 확인합니다(집 북쪽 길로 광장에, 광장에서 초원에, 초원에서 기존 바깥으로 걸어서 닿는 것, 길 밖의 틈과 분수로는 가지 않는 것, 그림자가 따라오는 것, 서 있던 자리에서 다시 시작하는 것).
마을 안내의 목록(아홉 장소의 그림과 현재 위치, 네 화면 크기, 집 안에서 꺼지는 단추. 2026-12-23)은 `TOUCH=1 node tools/shot.mjs / shots/village-guide 390 844 test/village-guide.mjs` 로, 안내를 따라 걷는 동안의 막대와 도착한 곳의 활동 단추(걸어온 거리와 막대, 여섯 화면 크기, 숲길의 가로 화면, 이미 있는 곳을 눌렀을 때. 2026-12-23)는 `TOUCH=1 node tools/shot.mjs / shots/guide-walk 390 844 test/guide-walk.mjs` 로 확인합니다. 계절(계절마다 바뀌는 풍경의 빛깔, 겨울의 눈, 수첩의 계절 글, 맞은 계절의 기록. 2026-12-23)은 `TOUCH=1 node tools/shot.mjs / shots/season 390 844 test/season.mjs` 로 확인합니다(자동 시험은 여름으로 열리고, 시험이 주소의 `?season=`을 바꿔 가며 네 계절을 봅니다). 광장 벤치 앉기는 `TOUCH=1 node tools/shot.mjs / shots/bench 390 844 test/bench.mjs`, 수첩의 곤충 칸(곤충 도감)은 `TOUCH=1 node tools/shot.mjs / shots/insect-book 390 844 test/insect-book.mjs` 로 확인합니다(가로는 `844 390`. 도감 시험은 기록을 여러 상태로 심어 목록·상세·닫기·화면 배치·읽기 실패 안내를 보고, 실제로 한 마리를 잡아 반영되는지도 봅니다. `BOOK_CATCH=0` 이면 잡기를 건너뜁니다). 두 시험은 2026-12-16에 체험판 V6 를 운영으로 옮기며 넣었습니다. 시간대와 날씨에 따라 달라지는 곤충(2026-12-23)은 `TOUCH=1 node tools/shot.mjs / shots/insect-time 390 844 test/insect-time.mjs`, 비와 물고기의 때는 `TOUCH=1 node tools/shot.mjs / shots/weather 390 844 test/weather.mjs` 로 확인합니다(확인용 주소 `?hour=`, `?weather=rain`으로 때를 바꿔 가며 봅니다. `tools/shot.mjs`는 따로 정하지 않으면 낮 12시·맑음으로 엽니다). 연못가 개구리, 빗소리, 때에 따라 달라지는 채집은 `TOUCH=1 node tools/shot.mjs / shots/frogs 390 844 test/frogs.mjs` 로, 숲의 다람쥐는 `TOUCH=1 node tools/shot.mjs / shots/squirrels 390 844 test/squirrels.mjs` 로, 숲길의 토끼와 달팽이는 `TOUCH=1 node tools/shot.mjs / shots/trail-critters 390 844 test/trail-critters.mjs` 로, 비 올 때 길에 고이는 물웅덩이는 `TOUCH=1 node tools/shot.mjs / shots/puddles 390 844 test/puddles.mjs` 로, 수첩의 발자취 칸은 `TOUCH=1 node tools/shot.mjs / shots/footprints 320 568 test/footprints.mjs` 로 확인합니다. 장면마다의 그리기 명령 수와 삼각형 수가 예산 안인지는 `TOUCH=1 node tools/shot.mjs / shots/render-budget 390 844 test/render-budget.mjs` 로 봅니다(속도를 재는 시험이 아닙니다). 화면에 걸친 열만 그린 해변이 모두 그린 해변과 색이 같은지는 `TOUCH=1 node tools/shot.mjs / shots/coast 390 844 test/coast-render.mjs` 로 봅니다. 연못가의 풀과 들꽃은 `TOUCH=1 node tools/shot.mjs / shots/pond-shore 390 844 test/pond-shore.mjs` 로 확인합니다. 옛 판의 기록(집 2판, 낚시·채집·농사 1판)을 가진 채로 열어도 잃는 것이 없는지는 `TOUCH=1 node tools/shot.mjs / shots/returning 390 844 test/returning.mjs` 로 봅니다. 초원의 밭(씨앗 줍기, 심기, 거두기, 수첩의 농사 칸, 작업대에서 만들기)은 `TOUCH=1 node tools/shot.mjs / shots/farm 390 844 test/farm.mjs` 로, 만든 것을 집에 놓기는 `TOUCH=1 node tools/shot.mjs / shots/farm-place 390 844 test/farm-place.mjs` 로 확인합니다.

계절에 따라 달라지는 생물(계절마다 찾아오는 곤충, 계절을 타는 물고기와 주울 거리, 도감의 새 그림. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs / shots/season-life 390 844 test/season-life.mjs` 로 확인합니다(주소의 `?season=`을 바꿔 가며 봅니다. 주소에 계절이 없으면 자동 시험의 생물은 계절을 타지 않습니다). 찾아오는 네 종의 도감 그림판은 `node tools/insect-guest-plates.mjs` 로 다시 만듭니다(늘 있는 종의 그림판에서 빛깔만 바꿉니다).
처음 누를 때와 처음 보는 곳에서 끊기지 않게 미리 해 두는 일(`src/warm-up.js`. 2026-12-26)은 `TOUCH=1 node tools/shot.mjs / shots/warm-up 390 844 test/warm-up.mjs` 로 확인합니다. 걸린 시간이 아니라, 다 해 둔 뒤 마을을 돌 때 새로 만드는 그림 프로그램이 없는지를 봅니다. 길 찾기가 끝까지 훑은 것과 같은지는 `test/walk-map.test.mjs`가 봅니다.
걷는 동안 화면이 튀지 않는지(「따기」 단추가 나타나고 사라질 때, 확대할 때, 낚시로 당겨 볼 때. 2026-12-26)는 `TOUCH=1 node tools/shot.mjs / shots/steady 390 844 test/steady.mjs` 로 확인합니다.

마을 주민(눌러서 다가가 이야기하기, 가진 것 건네기와 보유량, 두 탭, 저장 실패, 수첩의 이웃 칸. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs / shots/neighbors 390 844 test/neighbors.mjs` 로, 작은 화면은 `320 568`, 가로는 `844 390` 으로 돌립니다.

느티 장터(팔기, 2배, 사기, 놓기, 주민의 답례, 창의 크기, 두 탭, 저장 실패, 큰 물건, 섬과 숲에서 얻은 것. 2026-12-25)는 `TOUCH=1 node tools/shot.mjs / shots/market 390 844 test/market.mjs` 로, 작은 화면은 `360 640` 으로 돌립니다.

농원(사과 따기, 벌통 옮기기와 꿀 뜨기, 손으로 빗기와 털 깎기, 만들기, 팔기, 수첩. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs / shots/care 390 844 test/care.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다.

조개섬과 등불 동굴(나루, 소라, 갈림길, 벽 두드리기, 지도, 등불, 돌단, 작업대, 수첩, 두 탭. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs / shots/isle 390 844 test/isle.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다. 섬 화면은 `island.html`이고 `?day=2026-12-31` 을 붙이면 그 날의 동굴을 봅니다(확인용. `localhost`에서만 됩니다. 기록도 그 날로 적힙니다).

따라 치기(곡 고르기, 내려오는 음 누르기, 쉬움과 보통, 칼림바 건반, 판정과 점수와 등급, 끊긴 연주, 기록, 그만두기. 2026-12-24)는 `TOUCH=1 node tools/shot.mjs /music.html shots/follow 390 844 test/follow.mjs`로 본다.

그늘숲(숲 어귀, 함께 가기, 등불로 흩기, 방울로 달래기, 지나가기, 불씨, 다시 만나기, 도구, 수첩, 작업대. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs / shots/wood 390 844 test/wood.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다. 숲 화면은 `wood.html`이고 `?day=2026-12-31` 을 붙이면 그 날의 그늘을 봅니다(확인용. `localhost`에서만 됩니다. 기록도 그 날로 적힙니다).

깊은 숲(초원 북쪽 끝의 어귀, 걷기, 활, 꾸러미, 지켜보기, 하루 셋, 수첩, 마을 수첩. 2026-12-26)은 `TOUCH=1 node tools/shot.mjs / shots/hunt 390 844 test/hunt.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다. 숲 화면은 `/hunt.html` 이고, 개발하는 컴퓨터에서는 `?day=2026-12-26` 으로 날(짐승과 바람)을, `?season=` 으로 계절을 정합니다. 다가가기와 활의 규칙은 `test/prey.test.mjs`, 기록은 `test/hunt.test.mjs` 가 봅니다.

조작은 둘로 봅니다(2026-12-26). 누른 채 끌어서 걷기(마을, 방, 숲길, 조개섬, 그늘숲, 쉼터)는 `TOUCH=1 node tools/shot.mjs / shots/lead 390 844 test/lead.mjs` 로, 할 일 단추의 자리와 왼손 단추는 `TOUCH=1 node tools/shot.mjs / shots/deeds 390 844 test/deeds.mjs` 로 돌립니다. 둘 다 가로 화면은 `844 390`, 작은 화면은 `360 640` 입니다. 활동 자리의 곁에 서면 어느 쪽에서든 할 일 단추가 나오는지는 `TOUCH=1 node tools/shot.mjs / shots/beside 390 844 test/beside.mjs` 로 봅니다. 철마다 찾아오는 새(2026-12-27)는 `TOUCH=1 node tools/shot.mjs / shots/flock 390 844 test/flock.mjs` 로 봅니다. 처음 하는 사람이 헷갈리던 곳(2026-12-27)은 `TOUCH=1 node tools/shot.mjs / shots/newcomer 390 844 test/newcomer.mjs` 로 봅니다.

새 판이 올라온 직후 옛 파일과 섞여도 저절로 고쳐 여는지는 `TOUCH=1 node tools/shot.mjs / shots/new-version 390 844 test/new-version.mjs` 로 봅니다.

입구의 등불 한 쌍(다가가면 밝아지고, 화면 안에서 갑자기 나타나지 않는다)은 `TOUCH=1 node tools/shot.mjs / shots/gates 390 844 test/gates.mjs` 로 봅니다. 가로(844×390)와 `CALM=1`도 됩니다.

계절 잔치(곡 고르기, 북 치기, 그만두기, 광장의 등불, 다시 열기, 다시 듣기, 친구의 곡 보관. 2026-12-24)는 `TOUCH=1 node tools/shot.mjs / shots/festival 390 844 test/festival.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다.

한 해 돌아보기(돌등, 네 계절의 장면, 그만두기, 주민이 모이고 등불이 떠오르기, 수첩에서 다시 보기. 2026-12-24)는 `TOUCH=1 node tools/shot.mjs / shots/year 390 844 test/year.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다.

처음 온 사람이 길을 찾는 것들(첫 알림, 쟁반의 안내, 다가가기, 수첩의 크기, 작업대의 차례, 주민의 권하는 말, 동굴의 바람. 2026-12-25)은 `TOUCH=1 node tools/shot.mjs / shots/first-steps 390 844 test/first-steps.mjs` 로, 가로 화면은 `844 390` 으로 돌립니다.

만든 음식을 탁자에 올리기와 길게 내린 수첩, 막 깎은 양(2026-12-27)은 `TOUCH=1 node tools/shot.mjs / shots/on-table 390 844 test/on-table.mjs` 로, 가로 화면은 `844 390` 으로 돌립니다.

뒤로 가기로 창 닫기, 이어 두 번 누르기, 거둘 것 알림, 멀리 있는 곤충 고르기, 밤의 방(2026-12-27)은 `TOUCH=1 node tools/shot.mjs / shots/back 390 844 test/back.mjs` 로, 작은 화면과 가로 화면은 `360 640`, `844 390` 으로 돌립니다.

여는 속도에 드는 것 둘(2026-12-25)은 `TOUCH=1 node tools/shot.mjs / shots/thumbs 390 844 test/thumbs.mjs`(목록의 그림을 볼 때 그리는지)와 `TOUCH=1 node tools/shot.mjs / shots/load-fail 390 844 test/load-fail.mjs`(파일 하나를 받지 못하면 알리고 다시 여는지)로 봅니다.

마을 보관(파일과 글로 담기, 다른 브라우저에서 열기, 바꾸기 전으로 되돌리기, 바꾸다 끊긴 것. 2026-12-25)은 `TOUCH=1 node tools/shot.mjs / shots/keep 390 844 test/keep.mjs` 로, 가로 화면은 `844 390`, 작은 화면은 `360 640` 으로 돌립니다. 규칙은 `test/keep.test.mjs`(단위)가 봅니다.

배포된 게임이 저장소와 같은지는 `main`에 올라간 뒤 CI의 「배포 확인」(`tools/check-site.mjs`)이 봅니다. 손으로는 `node tools/check-site.mjs https://sylbster-cpu.github.io/maeul/` 로 돌립니다.

네 사람이 다 찬 쉼터(친구 셋의 이름표와 말풍선, 함께 걷기, 그리는 양, 다섯째 손님. 2026-12-25)는 `TOUCH=1 node tools/shot.mjs "/shelter.html?preview=1" shots/shelter-four 390 844 test/shelter-four.mjs`로 봅니다(작은 화면 360 640, 가로 844 390). 넷이 동시에 꾸미고 끊겼다 이어지는 것은 실제 규칙으로 `firebase emulators:exec --only firestore --project demo-maeul-online "node test/firestore-four.mjs"`로 봅니다(CI 의 `firestore-rules` 작업).

쉼터의 나눔 좌판(친구와 바꾸기, 내놓기, 거두기. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs "/shelter.html?preview=1" shots/trade 390 844 test/trade.mjs`로 봅니다(작은 화면 360 640, 가로 844 390). 접속이 끊기는 경우는 `test/trade.test.mjs`(단위)와 `test/shelter-online.mjs`가, 보안 규칙은 Firestore 에뮬레이터에서 `test/firestore-trades.mjs`가 봅니다.

캔버스에 그린 화면(간판과 단추, 메뉴, 수첩, 이야기 창, 이름표, 목록 넘기기, 화면 돌리기, 그리지 못할 때. 2026-12-24)은 `TOUCH=1 node tools/shot.mjs / shots/canvas-ui 390 844 test/canvas-ui.mjs` 로, 작은 화면은 `320 568`, 어두운 테마는 앞에 `SCHEME=dark` 를 붙여 돌립니다. 공유·온라인·계정·화환·요리 창과 쉼터, 작은 연주의 화면은 `test/canvas-pages.mjs` 로 같은 방식으로 확인합니다.

화면 기준 다섯 가지(글꼴, 안쪽 여백, 색, 눌림, 0.2초 움직임. 2026-12-24)는 `TOUCH=1 node tools/shot.mjs / shots/ui-basics 390 844 test/ui-basics.mjs` 로, 어두운 테마는 앞에 `SCHEME=dark`, 움직임 줄이기는 `CALM=1` 을 붙여 돌립니다.

화면의 품질 단추(기본, 선명, 가볍게. 배율이 3인 기기를 흉내 낸다. 2026-12-26)는 `TOUCH=1 node tools/shot.mjs / shots/quality 390 844 test/quality.mjs` 로 돌립니다.

온라인 창은 같은 방식으로 `test/online.mjs`(가짜 서비스로 게시, 방명록, 방문 인사)와 `test/online-timeout.mjs`(서버가 응답하지 않을 때 창이 닫히는지, 방문 링크가 내 집으로 넘어가는지)로 확인합니다. 둘 다 `TOUCH=1` 과 `390 844` 로 돌리며 실제 Firebase 에는 접속하지 않습니다.
낚시하는 모습(찌의 자리, 두 손, 앞을 가린 나무, 잠자리, 겨울 연못)은 `TOUCH=1 node tools/shot.mjs / shots/fishing-look 390 844 test/fishing-look.mjs` 로 확인합니다.

연못 낚시는 `TOUCH=1 node tools/shot.mjs / shots/fishing 390 844 test/fishing.mjs` 로 확인합니다(물가로 걷기, 낚기, 이른·늦은 누름, 기록 창, 다시 열기, 손상된 기록). 물고기와 입질은 시험이 정해 둡니다. 바닷가는 `TOUCH=1 node tools/shot.mjs / shots/beach 390 844 test/beach.mjs` 로 확인합니다(모래사장까지 걷기, 바다에 들어가지 않기, 바다 낚시, 기록 창, 파도, 다시 열기).

## 에셋

- 가구: KayKit Furniture Bits 1.0. 만든 이 Kay Lousberg, CC0. 라이선스 파일은 `assets-src/furniture/` 에 있습니다.
- 글꼴: 주아(Jua). 만든 이 The Jua Project Authors(우아한형제들), SIL Open Font License 1.1. 한글 2350자와 숫자, 라틴 글자만 남겨 줄였습니다(`assets/village-round.woff2`). 라이선스 글은 `assets/village-round-LICENSE.txt` 에 있습니다.
- 집의 겉모습, 방의 벽과 바닥, 나무, 캐릭터는 코드로 그립니다.

## 다음 단계: 친구의 흔적 저장

**Firebase 온라인 집 게시와 방명록은 실제 GitHub Pages에서 동작하며 사용자가 휴대폰에서 확인했습니다.** 다만 현재는 Firebase 익명 계정이므로 브라우저마다 서로 다른 온라인 집주인 UID를 사용할 수 있습니다. `#home=` 집 복사는 로컬 가구 배치만 옮기는 기능이지 온라인 집 소유권이나 방명록을 합치는 기능이 아닙니다. 이 부분을 해결하려면 별도로 안전한 계정 연동과 소유권 복구 절차가 필요합니다.

온라인 보안 규칙과 시험 절차는 `docs/ONLINE_STORAGE_PLAN.md`를 참고합니다. 비밀번호나 서비스 계정 비밀 키를 공개 저장소에 올리지 않습니다.
