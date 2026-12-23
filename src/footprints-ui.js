// 수첩의 발자취 칸을 그린다(2026-12-23). 셈은 footprints.js 가 하고 여기는 화면만 만든다. three.js 를 부르지 않는다
import { footprints, footprintDay, villageNowText, seasonLines } from './footprints.js';

// body: 수첩의 발자취 칸(#log-prints). records: footprints() 가 받는 기록들.
// now: { phase, weather, wet, season: 계절의 자세한 것(season.js seasonInfoNow), seasons: 맞은 계절의 기록, seasonProblem: 그 기록을 읽지 못했는가 }
// problems: 저장된 것을 읽지 못한 생활의 이름들(예: ['음악']). 있으면 그렇다고 알린다(읽지 못한 것을 0으로 보이면 기록이 사라진 것처럼 보인다).
// 그때는 "아직 없다"와 "처음 남긴 날"을 적지 않는다(읽지 못한 기록에 더 이른 발자취가 있을 수 있다).
// 계절 기록을 읽지 못한 것은 알리기만 하고 발자취의 요약은 그대로 둔다(계절 기록에는 발자취가 없다)
export function drawFootprints(body, records, now = {}, problems = []) {
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const prints = footprints(records);
  const nowLine = el('p', villageNowText(now.phase, now.weather, now.wet, now.season?.id)); nowLine.id = 'prints-now';
  // 계절(2026-12-23): 지금의 계절과 다음 계절까지 남은 날, 이 마을에서 맞은 계절
  const season = seasonLines(now.season, now.seasons);
  const seasonLine = el('p', season.now); seasonLine.id = 'prints-season'; seasonLine.hidden = !season.now;
  const metLine = el('p', season.met); metLine.id = 'prints-met'; metLine.hidden = !season.met;
  const list = el('ul'); list.id = 'prints-list'; list.className = 'log-list';
  for (const row of prints.rows) {
    if (!row.kinds) continue;
    const li = el('li'); li.dataset.kind = row.id;
    li.append(el('strong', row.label), el('span', row.text));
    list.append(li);
  }
  const summary = el('p'); summary.id = 'prints-summary';
  if (!problems.length) {
    summary.textContent = prints.any
      ? (prints.first ? `처음 발자취를 남긴 날은 ${footprintDay(prints.first)}입니다.` : '')
      : '아직 남긴 발자취가 없습니다. 숲에서 줍고, 물가에서 낚고, 초원의 곤충을 만나면 여기에 모입니다.';
  }
  summary.hidden = !summary.textContent;
  const kids = [nowLine, seasonLine, list, summary, metLine];
  const unread = now.seasonProblem ? [...problems, '계절'] : problems;
  if (unread.length) {
    const warn = el('p', `저장된 ${unread.join(', ')} 기록을 지금 읽지 못했습니다. 그 기록은 그대로 있고, 여기에는 읽은 것만 적었습니다.`); warn.id = 'prints-problem'; kids.push(warn);
  }
  body.replaceChildren(...kids);
}
