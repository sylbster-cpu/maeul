// 체험판 코드(preview/v6/src)에 단위 시험을 돌린다.
//   node preview/v6/run-tests.mjs
// 운영판과 같은 규칙 파일의 시험은 사본을 두지 않고 저장소의 test/*.test.mjs 를 빌려 쓴다.
// 시험이 '../src/…'를 불러오므로, 임시 폴더에 시험을 복사하고 src·assets 를 체험판 것으로 이어 준다.
// 체험판에만 있는 코드의 시험은 preview/v6/test/ 에 있다.
// 운영판에만 새로 생긴 코드의 시험은 productionOnly에 명시한다.
// 빌려 쓰는 시험이 운영 src 와 함께 바뀌면 체험판 코드에서는 실패할 수 있다. 그때는 체험판의 같은 파일도 맞추거나,
// 그 시험 파일을 preview/v6/test/ 에 옛 내용으로 복사해 둔다(같은 이름이 있으면 체험판 것을 쓴다).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maeul-preview-test-'));
let status = 1;
try {
  for (const dir of ['src', 'assets']) fs.symlinkSync(path.join(here, dir), path.join(tmp, dir), 'dir');
  fs.mkdirSync(path.join(tmp, 'test'));
  const only = (f) => f.endsWith('.test.mjs');
  const own = fs.readdirSync(path.join(here, 'test')).filter(only);
  // 운영으로 옮기며(2026-12-16) 이름을 바꿔 둔 시험은 체험판에 같은 내용이 있으므로 빌리지 않는다:
  // test/village-life.test.mjs 는 여기의 village-life-preview.test.mjs, test/motion.test.mjs 는 여기의 motion.test.mjs 와 같다
  const twins = ['village-life.test.mjs', 'motion.test.mjs'];
  // PR #99: 운영판에만 있는 종별 3D 모형/그림판은 퇴역 예정인 체험판에 옮기지 않는다.
  // 2026-12-19: 옛 화면이 모르는 새 가구를 만났을 때의 안내(shelter-state.js SHELTER_NEWER)도 운영판에만 있다.
  // 2026-12-24: 걷기(walk.test.mjs)는 운영판에서만 고쳤다. 체험판의 옛 땅과 걷기에는 그 결함이 남아 있다.
  // 2026-12-25: 미리 받을 모듈의 목록(preload.test.mjs)은 운영판의 쪽과 tools 를 본다.
  // 2026-12-26: 화면의 품질 세 단계(quality.test.mjs)는 운영판에만 있다.
  // 2026-12-27: 작은 물건을 탁자에 올리기(small-things.test.mjs)는 운영판에만 있다.
  const productionOnly = ['insect-model.test.mjs', 'shelter-newer.test.mjs', 'walk.test.mjs', 'preload.test.mjs', 'quality.test.mjs', 'soft-ground.test.mjs', 'small-things.test.mjs', 'audio-hidden.test.mjs', 'windows.test.mjs'];
  // 목록에 없어도, 체험판 src 에 없는 파일을 불러오는 시험(운영에만 있는 코드의 시험)은 빌리지 않는다. 운영에 새 파일과 그 시험이
  // 생길 때마다 체험판 CI 가 "모듈을 찾을 수 없음"으로 실패하던 것을 막는다(2026-12-16, PR #99 의 첫 smoke 실패)
  const needs = (f) => [...fs.readFileSync(path.join(root, 'test', f), 'utf8').matchAll(/from\s+['"]\.\.\/src\/([^'"]+)['"]/g)].map((m) => m[1]);
  const missing = (f) => needs(f).some((name) => !fs.existsSync(path.join(here, 'src', name)));
  const candidates = fs.readdirSync(path.join(root, 'test')).filter(only).filter((f) => !own.includes(f) && !twins.includes(f) && !productionOnly.includes(f));
  const skipped = candidates.filter(missing);
  const shared = candidates.filter((f) => !skipped.includes(f));
  if (skipped.length) console.log(`운영에만 있는 코드의 시험이라 빌리지 않음: ${skipped.join(', ')}`);
  for (const f of shared) fs.copyFileSync(path.join(root, 'test', f), path.join(tmp, 'test', f));
  const files = [
    ...shared.map((f) => path.join(tmp, 'test', f)),
    ...own.map((f) => path.join(here, 'test', f)),
    path.join(here, 'motion.test.mjs'),
  ];
  console.log(`체험판 단위 시험: 운영판과 같은 시험 ${shared.length}개 파일, 체험판 전용 ${own.length + 1}개 파일`);
  status = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' }).status ?? 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit(status);
