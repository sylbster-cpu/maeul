// 때에 따라 더 많이 놓이는 채집물(src/gathering.js 의 gatherWeights, slotWeather)의 단위 시험 (2026-12-23, 14단계).
// 날씨(src/weather.js)를 함께 불러오므로 따로 둔다: 체험판(preview/v6)에는 그 파일이 없어 이 시험을 빌려 쓰지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { GATHER_ORDER, GATHER_MORE, EARLY_SLOTS, MIDDAY_SLOTS, SLOTS, findsForDay, slotWeather, gatherWeights, gatherShare, gatherKind, gatherWhen } from '../src/gathering.js';
import { weatherAt } from '../src/weather.js';

// ---- 때에 따라 더 많이 놓이는 것 (14단계, 2026-12-23) ----
test('채집의 때: 이른 아침과 비 오는 때에는 버섯이, 맑은 한낮에는 깃털이 더 많이 놓이고 어느 때에도 모두 놓인다', () => {
  for (let slot = 0; slot < SLOTS; slot++) for (const weather of ['clear', 'rain']) {
    const shares = GATHER_ORDER.map((k) => gatherShare(k, slot, weather));
    assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    for (const s of shares) assert.ok(s >= 0.25 && s <= 0.5, `${slot} ${weather} ${s}`);
    // 솔방울은 늘어나지 않는다. 비가 오면 깃털은 늘지 않는다
    assert.equal(gatherWeights(slot, weather).pinecone, 1);
    assert.equal(gatherWeights(slot, weather).mushroom, EARLY_SLOTS.includes(slot) || weather === 'rain' ? GATHER_MORE : 1);
    assert.equal(gatherWeights(slot, weather).feather, MIDDAY_SLOTS.includes(slot) && weather !== 'rain' ? GATHER_MORE : 1);
    // 주사위를 고르게 굴리면 몫대로 나온다
    const n = 6000, count = Object.fromEntries(GATHER_ORDER.map((k) => [k, 0]));
    for (let i = 0; i < n; i++) count[gatherKind((i + 0.5) / n, slot, weather)]++;
    GATHER_ORDER.forEach((k, i) => assert.ok(Math.abs(count[k] / n - shares[i]) < 0.002, `${slot} ${weather} ${k}`));
  }
  assert.ok(gatherShare('mushroom', 1, 'clear') > 0.45 && gatherShare('feather', 3, 'clear') > 0.45 && gatherShare('mushroom', 3, 'rain') > 0.45);
  assert.equal(gatherShare('nothing', 0), 0);
  // 배수가 붙지 않는 때의 고르기는 전과 같다(셋으로 나눈 칸)
  for (let r = 0; r < 1; r += 0.0137) assert.equal(gatherKind(r, 0, 'clear'), GATHER_ORDER[Math.floor(r * GATHER_ORDER.length)]);
  // 경계와 잘못된 주사위에도 종류 하나를 돌려준다
  for (const r of [0, 1, -1, 2, NaN, 0.999999999]) assert.ok(GATHER_ORDER.includes(gatherKind(r, 1, 'rain')), String(r));
  // 시간대의 날씨는 그 시간대 한가운데(시작하고 1시간 반 뒤)의 한국 시각의 날씨다. 날짜와 시간대만으로 정한다(확인용 주소를 따르지 않는다).
  // 세 시간 가운데 적어도 두 시간은 화면에 보이는 날씨와 같다
  let agree = 0, hours = 0;
  for (const day of ['2026-11-24', '2026-12-23', '2027-02-28']) for (let slot = 0; slot < SLOTS; slot++) {
    const at = (h, m = 0) => weatherAt(new Date(`${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+09:00`));
    assert.equal(slotWeather(day, slot), at(slot * 3 + 1, 30), `${day} ${slot}`);
    const same = [0, 1, 2].filter((h) => at(slot * 3 + h, 30) === slotWeather(day, slot)).length;
    assert.ok(same >= 2, `${day} ${slot}: ${same}시간`);
    agree += same; hours += 3;
  }
  assert.ok(agree / hours > 0.8, String(agree / hours));
  // 종류가 늘어도 무게가 비지 않는다(모든 종류에 수가 있다)
  for (const k of GATHER_ORDER) assert.ok(Number.isFinite(gatherWeights(0, 'clear')[k]));
  assert.throws(() => slotWeather('2026-13-01', 0)); assert.throws(() => slotWeather('2026-11-24', 8));
  // 놓인 것의 종류는 그 시간대의 몫에서 나온다: 여러 날을 모으면 이른 아침과 비 오는 때에는 버섯이 가장 많다
  const tally = { early: { pinecone: 0, mushroom: 0, feather: 0 }, night: { pinecone: 0, mushroom: 0, feather: 0 } };
  let wetMush = 0, wetAll = 0;
  for (let d = 0; d < 120; d++) {
    const day = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
    for (const f of findsForDay(day, 1)) if (!f.special) tally.early[f.kind]++;
    if (slotWeather(day, 7) === 'clear') for (const f of findsForDay(day, 7)) if (!f.special) tally.night[f.kind]++;
    for (let slot = 0; slot < SLOTS; slot++) if (slotWeather(day, slot) === 'rain') for (const f of findsForDay(day, slot)) if (!f.special) { wetAll++; if (f.kind === 'mushroom') wetMush++; }
  }
  const total = (t) => t.pinecone + t.mushroom + t.feather;
  assert.ok(tally.early.mushroom / total(tally.early) > 0.42, JSON.stringify(tally.early));
  assert.ok(Math.abs(tally.night.mushroom / total(tally.night) - 1 / 3) < 0.05, JSON.stringify(tally.night));
  assert.ok(wetAll > 500 && wetMush / wetAll > 0.42, `${wetMush}/${wetAll}`);
  // 수첩의 글
  assert.equal(gatherWhen('mushroom'), '이른 아침과 비나 눈이 올 때 더 많이 놓입니다'); assert.equal(gatherWhen('feather'), '맑은 한낮에 더 많이 놓입니다');
  assert.equal(gatherWhen('pinecone'), ''); assert.equal(gatherWhen('toString'), '');
});
