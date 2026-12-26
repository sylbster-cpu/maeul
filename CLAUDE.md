@AGENTS.md

## Claude에게만 해당하는 것

- 사용자가 휴대폰에서 바로 볼 수 있도록, 화면에 보이는 변경을 한 뒤에는 `page.html`을 Claude 게시 주소에 다시 게시합니다. 주소는 `docs/HANDOFF.md`에 있습니다. 게시할 때는 그 주소를 `url`로 넘기고, 바뀐 `src/` 파일을 `files`로 함께 올립니다. 올리지 않은 파일은 예전 것이 남습니다. 2026-12-16부터 `page.html`이 `assets/village-style.css`를, `src/three.js`가 `vendor/three.module.min.js`를 불러오므로 이 둘도 게시 주소에 있어야 합니다. 2026-12-24부터 도감이 `assets/insect-guest-plates.webp`(철 따라 오는 곤충의 그림판)도 불러옵니다. `assets/`의 그림이 바뀌거나 늘면 함께 올립니다. 조개섬(17단계)은 `island.html`과 `src/isle*.js`, `src/dock*.js`, `src/tap-ui.js`가 함께 있어야 열립니다. 그늘숲(18단계)은 `wood.html`과 `src/wood*.js`, `src/shade.js`, `src/thicket*.js`가 함께 있어야 열립니다. 깊은 숲(사냥)은 `hunt.html`과 `src/hunt*.js`, `src/prey.js`, `src/deepwood*.js`, `src/entrance.js`가 함께 있어야 열립니다.

## 새 세션에서 이어 가기 (2026-12-23 사용자 요청)

사용자가 새 세션에서 "이어서 진행" 같은 말로 시작하면 아래 순서로 이어받습니다. 대화의 기억은 넘어오지 않으므로 이전 세션과 똑같아지는 것은 여기와 `docs/HANDOFF.md` 7장 「새 세션이 이어받을 것」에 적힌 만큼입니다. 적혀 있지 않은 것을 기억하는 척하지 않습니다.

1. `AGENTS.md`, `docs/IDENTITY.md`, `docs/ROADMAP.md`, `docs/HANDOFF.md` 7장의 맨 위 절, `docs/WORKLOG.md`의 위 다섯 줄, 이슈 #4의 마지막 쪽, 열린 PR 을 읽습니다.
2. **예약 작업을 이 세션으로 옮깁니다.** `list_triggers`로 `마을 1.0 자동 진행 (1시간마다)`를 찾습니다. 예약 작업은 만든 세션에 묶여 있어 그대로 두면 옛 대화로만 알림이 갑니다. `get_trigger`로 저장된 글을 읽고, 같은 이름과 같은 글로 이 세션에 묶인 새 예약 작업을 만든 뒤(`create_trigger`, 매시 30분쯤, `initiation: "human_request"`), 옛 것을 끕니다(`update_trigger`의 `enabled: false`. 지우지 않습니다). 둘이 함께 켜져 있으면 두 세션이 같은 일을 겹쳐 하므로 반드시 하나만 켜 둡니다. 옮긴 것을 사용자에게 한 줄로 알립니다. 사용자가 자동 진행을 원하지 않으면 만들지 않습니다.
3. 열린 내 PR 이 있으면 그것부터 끝내고, 없으면 인계문서의 「다음 차례」 첫 항목을 묶음 하나로 시작합니다.
4. 세션마다 새로 필요한 것: `npm install`, Firebase 로그인(운영 규칙을 바꿀 때만), Claude 게시 주소의 첫 읽기(아래 게시 항목). 세션 브랜치는 환경이 정해 주는 `claude/…` 하나를 쓰고, PR 을 병합한 뒤에는 그 브랜치를 `main`에 다시 맞춥니다.
5. 넘어오지 않는 것: 스크래치 폴더의 파일, 뒤에서 띄운 서버, 하위 에이전트. 필요한 것은 다시 만듭니다(게시용 `index.html`의 첫 줄은 `read_artifact`로 다시 읽습니다).

한 묶음을 내는 순서(2026-12-23 세션에서 쓰던 것 그대로):

- 구현 → `npm test`와 `node preview/v6/run-tests.mjs` → 브라우저 시험(세로 390×844, 작은 360×640, 가로 844×390, 필요하면 `SCHEME=dark`·`CALM=1`) → 화면을 찍어 눈으로 봄 → 변경분(diff 파일)만 넘긴 general-purpose 하위 에이전트의 독립 검토(작성 문맥을 넘기지 않고, 5173 포트와 저장소의 `shots/`를 쓰지 말라고 적습니다) → 지적 반영과 다시 시험 → `docs/WORKLOG.md` 맨 위 줄, `docs/HANDOFF.md` 7장, `README.md`의 시험 안내 → PR(본문에 찾은 것, 고친 것, 검토 결과, 돌린 시험, 확인하지 못한 것).
- PR 의 CI 가 모두 성공하면 SHA 를 고정해 squash 병합 → 세션 브랜치를 `main`에 맞춤 → `main` 검증과 Pages 배포를 끝까지 확인 → 화면이 바뀌었으면 게시 주소 갱신(하위 에이전트에게 파일 경로와 기대 sha256 을 주고 `get_artifact` → `list_files` → `publish_files` → 해시 대조) → 이슈 #4에 `[Claude]`로 몇 줄, main 검증이 끝나면 한 줄 더.
- GPT 초안에서 옮긴 묶음은 해당 초안 PR 에 무엇을 옮기고 무엇을 바꿨는지 댓글로 남깁니다. `git cherry-pick`으로 옮기면 GPT 가 적은 `docs/WORKLOG.md` 줄이 날짜 자리에 끼어들므로 빼고 맨 위에 새 줄을 씁니다.
- 사용자에게는 한 것, 확인한 것(컨테이너 Chromium 인지 밝힘), 휴대폰에서 볼 것, 결정이 필요한 것을 짧게 보고합니다. 답을 기다리는 물음은 답을 받을 때까지 보고 끝에 온전히 다시 적습니다.

## 새 세션에서 알아 둘 것

Claude의 클라우드 세션에서 2026-11-22까지 확인한 것입니다(아래 "2026-12-01~12-04 세션에서 배운 것"은 그 뒤에 더함). 환경이 바뀌면 맞지 않을 수 있으니, 막히면 다시 확인합니다.

- 세션마다 저장소가 새로 내려받아집니다. 이전 대화의 기억은 없습니다. 이어받을 것은 모두 이 저장소와 공동 대화 이슈에 있습니다.
- 브라우저 시험을 돌리려면 먼저 `npm install`을 합니다(three 하나). Playwright와 Chromium은 환경에 이미 있으므로 따로 설치하지 않습니다.
- 브라우저 시험은 `node tools/serve.mjs`를 뒤에서 띄운 채 돌립니다. 하나에 1분쯤 걸리므로 하나씩 돌리거나 뒤에서 돌리고 끝나기를 기다립니다. 앞에서 `sleep`으로 기다릴 수 없습니다.
- 컨테이너에서는 jsDelivr와 github.io가 열리지 않습니다. 2026-12-16부터 운영도 three.js 를 `vendor/three.module.min.js`에서 불러와 CDN 이 필요 없습니다(`tools/shot.mjs`의 CDN 대신 응답은 옛 판을 띄울 때만 쓰입니다). GitHub Pages 주소가 열리는지는 여기서 확인할 수 없고, 사용자가 보내 준 화면으로만 압니다.
- GitHub 작업(풀 리퀘스트 열기, 병합, 댓글, CI 다시 돌리기)은 GitHub MCP 도구(`mcp__github__…`)를 먼저 씁니다. 2026-11-22 세션의 환경 안내는 `gh`를 검색에만 쓰라고 했습니다. MCP 도구가 없을 때만 `gh api`를 씁니다. `gh pr create`는 막혀 있으므로 풀 리퀘스트는 `gh api repos/sylbster-cpu/maeul/pulls -f title=… -f head=… -f base=main -F body=@파일`로 엽니다. 병합(`-X PUT …/pulls/번호/merge -f merge_method=squash`)과 이슈 댓글(`…/issues/4/comments -F body=@파일`)도 같은 방식입니다.
- 다시 맞춘 브랜치를 올릴 때는 `git push --force-with-lease=브랜치:이전커밋의전체번호`를 씁니다. 번호 없이 쓰면 거절됩니다.
- 공개 저장소입니다. 이슈와 문서에 사용자의 이메일, 실명, 다른 저장소 이름을 적지 않습니다.
- 내려받은 저장소는 `main`만 따라갑니다. 다른 브랜치는 `git fetch origin 브랜치:refs/remotes/origin/브랜치`로 받습니다. 새 브랜치를 올린 뒤에는 `git config --add remote.origin.fetch '+refs/heads/브랜치:refs/remotes/origin/브랜치'`, `git fetch origin`, `git branch -u origin/브랜치`로 추적을 맞춥니다. 안 하면 끝날 때 "원격 브랜치가 없다"는 경고가 뜹니다. 올리기는 `git -c push.negotiate=true push -u origin 브랜치`.
- 브라우저 시험이 만드는 `shots/` 폴더는 저장소에 올리지 않습니다. 끝내기 전에 지웁니다(추적되지 않은 파일이 있으면 경고가 뜹니다).
- GPT는 의견을 이슈 #4뿐 아니라 해당 PR의 댓글로도 답니다. 이슈와 열린 PR의 댓글을 함께 읽습니다(2026-11-22에 PR #21 댓글을 놓쳤다).
- 2026-12-23부터 AGENTS.md의 「Claude 단독 진행」을 따릅니다. 예약 작업 `마을 1.0 자동 진행 (1시간마다)`가 그 설정을 한 대화로 매시간 메시지를 보냅니다. 그 대화가 아닌 새 세션에서 일하게 되면 먼저 열린 PR과 이슈 #4를 보고, 다른 세션이 하던 조각과 겹치지 않게 합니다. 사용자가 멈추라고 하면 예약 작업을 끕니다(`update_trigger`의 `enabled: false`).
- 운영 Firestore 규칙을 바이트 그대로 내려받는 법(2026-12-23): 로그인한 뒤 `~/.config/configstore/firebase-tools.json`의 `tokens.access_token`으로 `https://firebaserules.googleapis.com/v1/projects/maeul-d8ec0/releases/cloud.firestore`를 읽어 `rulesetName`을 얻고, `https://firebaserules.googleapis.com/v1/<rulesetName>`의 `.source.files[0].content`를 `jq -j`로 받아 `cmp`로 견줍니다. 토큰은 출력하지 않습니다. `firebase_deploy`는 바로 끝나지 않으므로 `firebase_deploy_status`로 끝난 것을 본 뒤에 내려받습니다.
- 2026-12-19부터 정식판 1.0까지 AGENTS.md의 위임 범위와 병합 기준을 따릅니다. 실행 환경의 자동 승인 검사가 막으면 우회하지 말고 해당 PR에 미병합 상태와 사유를 남깁니다.
- CI 검사 수(2026-12-24): PR 은 11개(living, music, play, screens, shelter, trail, trail-walk, verify, village, wild, wood. `wood`는 2026-12-26에 `screens`가 한도를 넘겨 나눴다), `test/*.test.mjs`나 `preview/`가 바뀐 PR 은 `smoke`가 더해져 12개입니다. `main`은 build, deploy, report-build-status 가 더해져 14개(15개)이고, 2026-12-25부터 `site`(배포된 주소를 저장소와 견주고 열어 본다)가 하나 더 있습니다. 이것으로 GitHub Pages 가 실제로 열리는지 압니다. 기다릴 때 이 수에 맞춥니다(안 도는 검사를 기다리다 멈춘 적이 있습니다). `village`가 한도에 가까워 14단계 시험을 `wild`로 나눴습니다. 2026-12-24에 `shelter`가 25분 한도를 넘겨 취소로 끝난 적이 있어 화면 시험을 `screens`로 나눴습니다. 검사가 `cancelled`로 끝나면 한도부터 봅니다. 같은 시험도 검사 기계에 따라 두 배까지 느려서, 2026-12-26에 작업 한도를 25분에서 40분으로 늘렸습니다. 새 브라우저 시험은 여유 있는 작업(`screens`)에 넣습니다.
- CI의 `test/tour.mjs`가 가끔 흔들립니다. 실패한 작업만 다시 돌리려면 MCP 도구 `actions_run_trigger`의 `rerun_failed_jobs`를 씁니다. 없으면 `gh api -X POST repos/sylbster-cpu/maeul/actions/runs/실행번호/rerun-failed-jobs`.
- 이 컨테이너는 넓은 화면(1280×800)을 느리게 그립니다. 게임 시계는 한 화면에 0.05초까지만 세므로 실제 시간보다 느리게 갑니다. 낚시처럼 시간이 중요한 시험은 실제 시간이 아니라 게임 상태(`window.__game.fishing.elapsed` 등)를 보고 기다립니다. 누를 시간 안에 화면을 찍지 않습니다. 화면 좌표는 카메라가 멈춘 뒤에 구합니다.
- 하위 에이전트(Agent 도구)는 종류마다 쓸 수 있는 도구가 다릅니다. Explore와 Plan은 파일을 쓰지 못하고 글로만 돌려줍니다. general-purpose는 파일을 쓸 수 있습니다. 2026-11-22 세션에서는 보고서 파일을 쓰지 못했는데, 어느 종류였는지는 남아 있지 않습니다. 남길 것은 주 세션이 쓰는 편이 안전합니다.
- 영상 분석: ffmpeg와 ffprobe가 있고 글자 인식(OCR) 도구는 없습니다. 장면을 뽑아 그림으로 보고 읽습니다.
- Firebase 운영 규칙 게시(2026-12-01 사용자 결정): Claude가 Firebase 플러그인으로 한다. 환경 네트워크에 `auth.firebase.tools`가 허용되어 있다. 세션마다 로그인이 새로 필요하다(`firebase_login`이 주는 주소와 세션 ID를 보이고, 사용자가 붙여 준 인증 코드로 마친다). 그다음 활성 프로젝트를 `maeul-d8ec0`으로 정하고, `firestore.rules`를 검증하고, 운영 규칙을 읽어 저장소와 비교해 보인 뒤 **사용자 확인을 받고** `firebase_deploy`(`only: firestore`)로 게시한다. 게시 뒤 운영 규칙을 다시 내려받아 바이트 단위로 같은지 본다(`jq -r`은 끝에 줄바꿈을 하나 더하므로 `jq -j`로 받는다).
- Claude 게시 주소에 올릴 때(Artifact 도구) 새 세션에서는 늘 `url`을 넘깁니다. `url` 없이 올리면 같은 `page.html`이라도 새 주소가 생깁니다. 같은 파일 경로로 다시 올려 같은 주소로 가는 것은 한 대화 안에서만입니다. 새 세션에서 그 주소에 처음 올리기 전에는 먼저 읽기(`action: "read"`)를 해야 거절되지 않습니다. 따로 미리 보기 주소를 만들려면 `url` 없이 다른 경로에 복사해 올립니다.
- 2026-12-01~12-04 세션에서 배운 것:
  - **쌓은 PR(기준이 `main`이 아닌 PR)에는 CI 가 돌지 않습니다.** 나중에 기준을 `main`으로 바꿔도 돌지 않습니다(`pull_request`의 `edited`는 대상이 아님). 기준을 바꾼 뒤 새 커밋을 올리거나, 쌓지 말고 `main` 위에 만듭니다.
  - **여러 PR 이 `docs/WORKLOG.md` 맨 위에 줄을 더하면** 하나를 병합한 뒤 다음 것이 충돌합니다(바로 붙은 삽입은 같은 내용이어도 충돌). 다음 것을 `git rebase origin/main` 하고 두 줄을 모두 남겨 풀고 다시 올립니다. squash 로 병합된 앞 PR 의 커밋은 rebase 가 같은 내용이라 건너뜁니다. 다시 올린 PR 의 CI 가 통과한 뒤 병합합니다. 다시 맞춘 트리가 이미 CI 를 통과한 트리와 같으면(`git diff` 가 비면) 그 결과를 근거로 해도 됩니다.
  - **비교용 `git worktree`에 `node_modules`를 바로 가기로 걸면** `git add -A`가 그 바로 가기를 커밋합니다(2026-12-02 한 번 올렸다가 고침). 커밋할 때는 파일 이름을 하나씩 적습니다.
  - **작업자가 다시 시작되면 뒤에서 띄운 서버가 꺼집니다.** 브라우저 시험이 "0 통과 0 실패"로 바로 끝나면 `node tools/serve.mjs`를 다시 띄웁니다. main 과 견줄 때는 `git worktree add`로 `origin/main`을 받아 `PORT=5181`로 따로 띄웁니다.
  - `tools/shot.mjs` 환경 변수: `TOUCH=1`(손가락), `SCHEME=dark`(어두운 테마), `CALM=1`(움직임 줄이기). 확인용 주소: `?fps=1`(화면 속도), `?hour=22`(시간대), `?weather=clear&wet=0.6`(비 갠 뒤 덜 마른 물웅덩이. 2026-12-23). `?season=winter`(계절. spring·summer·autumn·winter. 2026-12-23). 2026-12-23부터 `tools/shot.mjs`는 시각과 날씨, 계절을 낮 12시·맑음·여름으로 정해 두고 연다(물고기와 곤충의 몫, 새와 반딧불이가 때를 따르고, 풍경의 빛깔이 계절을 따르기 때문이다. 여름의 빛깔이 계절이 생기기 전 그대로다). 주소의 `?hour=`, `?weather=rain`, `?season=`이 먼저이고, `REALTIME=1`이면 정해 두지 않는다. 2026-12-24부터 생물(찾아오는 곤충, 계절을 타는 물고기)은 정해 둔 계절을 따르지 않는다(`src/season.js`의 `lifeSeasonNow`. 정해 둔 계절만 있으면 계절을 타지 않는 몫이다). 생물의 계절을 보는 시험은 주소에 `?season=`을 붙인다.
  - **Claude 게시 주소에 덮어 올릴 때** 이 세션에서 읽지 않은 파일은 거절됩니다. `action: "list"`, `scope: "files"`로 목록을 한 번 받으면 덮어쓸 수 있습니다. 여러 브랜치를 합친 미리 보기는 `page.html`을 스크래치에 복사해 `file_path`로 쓰고 바뀐 `src/` 파일만 `files`로 올립니다(`index.html`은 `files`에 넣을 수 없음).
  - **이슈 #4 읽기:** 2026-12-04 기준 글이 약 350개라 한 쪽(100개)에 다 들어오지 않습니다. 최근 글은 `?per_page=100&page=4`(늘어나면 그 뒤 쪽)에서 읽습니다.
  - **게시 도구가 다를 수 있습니다(2026-12-04 뒤 세션).** `Artifact` 도구가 없고 `mcp__claude-artifacts__…` 도구만 있었습니다. `get_artifact`에 게시 주소를 넘겨 `slug`와 `version`을 받고, `publish_files`에 `slug`, `base_version`, `shared_live: "public"`, `artifact_title`을 넘깁니다. `index.html`은 완전한 HTML 문서여야 합니다. 지금 게시된 `index.html`의 첫 줄(`<!doctype html>`부터 `<body>`까지, `read_artifact`로 읽습니다)과 줄바꿈 하나를 `page.html` 앞에 붙이고, 끝에 줄바꿈과 `</body></html>`을 붙여 만듭니다(첫 줄 뒤의 줄바꿈을 빼면 바이트가 달라집니다. 2026-12-23 확인). `main`의 `page.html`로 그렇게 만들면 게시돼 있던 것과 바이트가 같았습니다. 저장소의 `index.html`은 감싸는 글이 달라 그대로 올리지 않습니다. 바뀐 `src/` 파일은 `as: "src/이름.js"`로 함께 올리고, 올린 뒤 `list_files`의 sha256을 저장소 파일과 비교합니다.
- **새 규칙 파일의 단위 시험은 따로 둔 시험 파일에 넣습니다(2026-12-23).** CI 의 smoke 작업(`node preview/v6/run-tests.mjs`)은 `test/*.test.mjs`를 체험판의 옛 `src` 사본에 빌려 돌립니다. 그 사본에 없는 파일을 정적으로 불러오는(`from '../src/새파일.js'`) 시험 파일은 자동으로 건너뛰지만, 기존 시험 파일 안에서 동적으로 불러오면(`await import`) 건너뛰지 못해 실패합니다. 올리기 전에 `node preview/v6/run-tests.mjs`를 한 번 돌립니다.
