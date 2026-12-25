// 그리기 비용 예산(2026-12-23, 22단계 "모바일 최적화"의 준비). 장면마다 주민을 세우고 그리기 명령 수와 삼각형 수를 재어 예산과 견준다.
//   TOUCH=1 node tools/shot.mjs / shots/render-budget 390 844 test/render-budget.mjs
// 화면 속도(FPS)는 기기마다 다르지만 그리기 명령과 삼각형 수는 같은 화면 크기와 품질에서 같게 나오므로(view.js renderBudget) 견줄 수 있다.
// 이것은 속도를 재는 시험이 아니다: 실제 휴대폰의 속도는 사용자만 확인할 수 있다. 장치를 더하다가 모르는 사이에 비용이 크게 느는 것을 막는 울타리다.
//
// MEASURED 는 2026-12-23 main `761942f`에서 이 컨테이너(390×844, 표준 품질)로 잰 값이다(맑은 낮과 비 오는 밤 가운데 큰 쪽, 화면 60장의 최댓값).
// 예산은 그보다 20% 넉넉하다(새·낙엽·입자처럼 가끔 나오는 것 때문에 잴 때마다 그리기 명령이 8개쯤 오르내린다).
// 삼각형 수는 2026-12-23 화면 밖 해변을 그리지 않게 한 뒤(src/coast-clip.js) 다시 쟀다: 같은 날 고치기 전과 견줘 장면마다 15,300~16,800개가 줄어 예산도 그만큼 낮췄다.
// 그리기 명령 수는 거의 그대로여서(해변이 화면 밖이면 여섯 개까지 준다) 처음 잰 값을 둔다.
// 14단계(비, 개구리, 다람쥐, 토끼·달팽이, 물웅덩이)를 넣기 전(`ee4df8c`)과 견주면 그리기 명령은 장면마다 많아야 11개, 삼각형은 많아야 3,400개쯤 늘었다.
// 2026-12-24 마을 주민(15단계)을 넣고 바닷가, 광장, 초원의 밭의 삼각형을 다시 쟀다. 주민 하나가 7,500개쯤이고 화면에 보일 때만 그린다(그림자는 간단한 모양이 대신한다).
// 가장 많은 때는 셋이 모이는 밤의 광장이고, 합이 그전부터 가장 무겁던 집 앞과 비슷하다.
// 2026-12-25 움직이지 않는 조각을 합친 뒤(솔방울, 광장 연주대와 작업대, 쉼터 집, 집의 지붕과 문) 그리기 명령 수를 다시 재어 낮췄다. 같은 때 main 은 집 앞 111, 숲 160, 연못가 122, 숲길 87, 광장 89였다.
// 광장의 삼각형만 37,358에서 40,000으로 올렸다: 그 뒤에 생긴 농원과 장터의 물건이 화면에 들어와 비 오는 밤이 한도의 99%였고, 장터 물건은 날마다 바뀐다.
// 예산을 넘으면: 넘은 장면과 수를 보고 줄일 수 있는지 먼저 살핀다(같은 모양은 InstancedMesh 한 번으로, 그림자를 드리우지 않게).
// 꼭 필요한 증가라면 다시 재어 MEASURED 를 고치고 작업 기록에 까닭을 적는다
const SCENES = [
  // 이름, 서는 자리(x, z), 잰 그리기 명령 수, 잰 삼각형 수
  ['집 앞', 12, 14, 91, 31791],
  ['숲', -6.5, -4.6, 110, 23337],
  ['연못가', 24.6, 18, 104, 29794],
  ['바닷가', 12, 28.5, 32, 22646],
  ['숲길', -26.5, -3.2, 66, 31514],
  ['광장', 12, -26, 73, 40000],
  ['초원의 밭', 46, -32.5, 72, 29900],
];
// 장터의 큰 물건 여섯을 집 앞에 다 놓았을 때(2026-12-25에 잼). 빈 마당보다 그리기 명령은 다섯, 삼각형은 4,300개쯤 는다
const BIG = [['stone_lantern', 9, 16], ['folding_screen', 13, 16], ['flower_cart', 8, 18], ['swing', 15, 18], ['garden_pond', 9, 13], ['vine_pavilion', 16, 13]], BIG_COST = ['큰 물건 여섯을 놓은 집 앞', 12, 14, 97, 37400];
const WHENS = [['맑은 낮', '?hour=12&weather=clear'], ['비 오는 밤', '?hour=21&weather=rain']];
export const callBudget = (calls) => Math.ceil(calls * 1.2) + 4;
// 삼각형은 20%에 2,000개를 더 둔다: 해변을 줄인 뒤로 잰 값이 작아져, 20%만으로는 새·동물 같은 흔들림(1,500개쯤)에 걸릴 수 있다
export const triangleBudget = (triangles) => Math.ceil((triangles * 1.2 + 2000) / 100) * 100;

export default async function renderBudget(page, { logs }) {
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const say = (name, ok, extra = '') => logs.push(`${ok ? '통과' : '실패'}  ${name} ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`);
  const g = (fn, arg) => page.evaluate(fn, arg);
  const frames = (n) => g((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
  const size = page.viewportSize(), first = await g(() => { const b = window.__game.view.renderBudget; return { quality: b.quality, shadowSize: b.shadowSize, pixelRatio: b.pixelRatio }; });
  // 잰 조건이 다르면 수를 견줄 수 없다(품질이 다르면 나무의 삼각형과 그림자가 달라진다)
  const comparable = size.width === 390 && size.height === 844 && first.quality === 'standard';
  say('잰 조건이 같다(390×844, 표준 품질)', comparable, { size, ...first });
  if (!comparable) return;
  // 광장에 계절 잔치의 등불이 걸려 있는 것으로 잰다(19단계. 그 계절 내내 걸려 있으므로 그때도 한도 안이어야 한다)
  await g(async () => { const F = await import('/src/festival.js'), { kstSlot } = await import('/src/gathering.js'), day = kstSlot(new Date()).day; localStorage.setItem(F.FEST_KEY, F.serializeFest(F.apply(F.createFestState(), { type: 'hold', day, songs: [{ title: '시험', notes: [[0, 1]] }], lamps: F.LAMPS }))); dispatchEvent(new StorageEvent('storage', { key: F.FEST_KEY })); });
  const worst = { calls: 0, triangles: 0 };
  // 여섯을 저마다 가까운 빈자리에 놓는다. 하나라도 놓지 못하면 잰 것이 뜻이 없다
  const putBig = () => g((list) => list.every(([part, x, y]) => { for (let k = 0; k < 81; k++) if (window.__game.store.dispatch({ type: 'placeObject', space: 'yard', id: `big_${part}`, part, x: x + (k % 9) - 4, y: y + Math.floor(k / 9) - 4, rot: 0, by: 'p1' }).ok) return true; return false; }), BIG);
  for (const [whenName, when] of WHENS) {
    const last = whenName === WHENS.at(-1)[0]; // 놓은 뒤에는 다른 장면을 재지 않는다
    await g((q) => history.replaceState(null, '', q), when);
    await frames(150); // 날씨와 시간대가 자리 잡게(비, 개구리, 물웅덩이)
    for (const [name, x, z, calls, triangles] of last ? [...SCENES, BIG_COST] : SCENES) {
      if (name === BIG_COST[0]) say('큰 물건 여섯을 놓았다', await putBig());
      await g(([a, b]) => { window.__game.character.setPlace('yard', a, b, 0); window.__game.view.snapFocus(a, b); }, [x, z]);
      await frames(50);
      const m = await g(() => new Promise((done) => {
        let c = 0, t = 0, i = 0;
        const step = () => { const b = window.__game.view.renderBudget; c = Math.max(c, b.calls); t = Math.max(t, b.triangles); if (++i >= 60) return done({ calls: c, triangles: t }); requestAnimationFrame(step); };
        requestAnimationFrame(step);
      }));
      const limit = { calls: callBudget(calls), triangles: triangleBudget(triangles) };
      worst.calls = Math.max(worst.calls, m.calls / limit.calls); worst.triangles = Math.max(worst.triangles, m.triangles / limit.triangles);
      // 그려지기는 해야 한다(0이면 화면이 비었거나 재는 길이 끊긴 것이다)
      say(`${whenName} ${name}: 그리기 명령 ${m.calls}/${limit.calls}, 삼각형 ${m.triangles}/${limit.triangles}`,
        m.calls > 10 && m.triangles > 5000 && m.calls <= limit.calls && m.triangles <= limit.triangles, { 잰값: m, 예산: limit });
    }
  }
  logs.push(`측정  가장 빠듯한 장면이 예산의 그리기 명령 ${Math.round(worst.calls * 100)}%, 삼각형 ${Math.round(worst.triangles * 100)}%를 썼다`);
  await g(() => history.replaceState(null, '', location.pathname));
  // 합친 조각이 도로 나뉘지 않았다. 위의 한도는 20% 넉넉해서 하나씩 나뉘는 것은 알리지 못한다(독립 검토 2026-12-25)
  const parts = await g(() => {
    const count = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n++; }); return n; }, out = { 연주대: 0, 작업대: 0, 씨앗: 0, 문: 0, 지붕: [] };
    window.__game.view.outside.traverse((o) => {
      if (o.name === '광장 연주대') out.연주대 = count(o); else if (o.name === '광장 작업대') out.작업대 = count(o); else if (o.name === 'FarmSeed') out.씨앗 = Math.max(out.씨앗, count(o)); else if (o.name === 'DoorHinge') out.문 = count(o);
      else if (o.isMesh && Array.isArray(o.material) && o.material.length === 6) out.지붕.push(o.geometry.groups.length);
    }); return out;
  });
  say('합친 조각이 그대로다(연주대와 작업대는 표지까지 둘, 씨앗 셋, 문 셋, 지붕 한 쪽 셋)', parts.연주대 === 2 && parts.작업대 === 2 && parts.씨앗 === 3 && parts.문 === 3 && parts.지붕.length === 4 && parts.지붕.every((n) => n === 3), parts);
  say('쪽 오류가 없다', errors.length === 0, errors.slice(0, 3));
}
