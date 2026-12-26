// 주민의 말 (2026-12-23, 15단계). 글과 고르는 규칙만 둔다. three.js 와 DOM 을 부르지 않는다.
// 하루의 첫 말은 때(처음 만남, 날씨, 시간대, 계절)를 따르고, 이어서 말을 걸면 그날의 이야기 여럿을 차례로 들려준다. 같은 날에는 같은 차례다.
// 가까워지면(가까운 이웃, 친구, 오랜 친구) 그 주민의 이야기를 하나씩 듣고, 들은 것은 수첩에서 다시 읽는다(STORIES)
import { NEIGHBOR_IDS, knownNeighbor } from './gifts.js';
import { giftInfo, loves } from './neighbors.js';
import { flockCount } from './flock.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const LINES = Object.freeze({
  dani: {
    hello: '처음 뵙는 것 같아요. 저는 단이예요. 밭 옆이나 작업대 옆에 자주 있으니 지나가다 들러 주세요.',
    phase: { dawn: '일찍 나오셨네요. 저는 이슬이 마르기 전에 밭을 한 바퀴 도는 게 좋아요.', day: '마침 작업대가 비어 있어요. 오늘은 뭘 만들어 볼까 고민하던 참이에요.', dusk: '저녁 짓는 냄새가 날 때쯤이면 저도 모르게 분수 앞으로 나오게 돼요.', night: '잠이 안 와서 나왔어요. 밤에는 화단 냄새가 더 진해요.' },
    winter: { dawn: '일찍 나오셨네요. 저는 언 흙을 밟는 소리가 좋아서 새벽에 밭을 한 바퀴 돌아요.', night: '잠이 안 와서 나왔어요. 추운 밤에는 불 켜진 창이 더 따뜻해 보여요.' }, dry: ['dawn'],
    rain: '비가 오네요. 밭에 물을 안 줘도 되는 날이라 저는 조금 게으름을 피우고 있어요.',
    snow: '눈이 와요. 이런 날은 뜨거운 조림 한 냄비면 충분한데요.',
    season: { spring: '봄에는 흙에서 단내가 나요. 맡아 보신 적 있으세요?', summer: '여름 딸기는 새들도 노려요. 저랑 새랑 누가 먼저 따나 겨루는 중이에요.', autumn: '가을에는 숲에 다녀온 사람 옷에서 버섯 냄새가 나요. 저는 그 냄새가 참 좋아요.', winter: '겨울에는 밭이 하얘서 어디가 고랑인지 모르겠어요. 그래도 땅속은 바쁠 거예요.' },
    chat: ['순무는 금방 자라고 해바라기는 한참 걸려요. 저는 둘을 같이 심어 놓고 기다리는 걸 좋아해요.', '냄비를 저을 때는 서두르지 않아도 돼요. 졸아드는 소리를 듣고 있으면 마음이 가라앉거든요.', '거둔 것 하나를 씨앗으로 돌려 두면 다음에 빈손일 일이 없어요.', '보름이가 밤마다 어디를 그렇게 쳐다보나 했더니 하늘이래요. 저는 땅만 보고 살았네요.', '해솔이가 잡아 온 망둥어로 국을 끓인 적이 있어요. 작아도 맛이 꽉 찼더라고요.'],
    seen: { crops: '밭에서 거두신 것들 봤어요. 흙을 다루는 손이 꼼꼼하시네요.', insects: '초원에서 살금살금 걷는 분이 계시길래 누군가 했어요. 곤충을 보고 계셨군요.' },
    love: '어머, {을} 저한테요? 제가 제일 좋아하는 거예요. 오늘 저녁은 이걸로 정했어요.', gift: '{을} 주시는 거예요? 고마워요. 아껴서 쓸게요.',
    again: '오늘 주신 것만으로도 충분해요. 다음에 또 얘기해요.',
    thanks: ['늘 받기만 해서 미안했어요. 밭에서 난 걸 판 돈이에요. 조금이지만 받아 주세요.', '이건 제가 만든 허수아비예요. 옷은 제가 입던 거예요. 우리 밭 식구니까 잘 부탁해요.', '올해는 덕분에 밭일이 즐거웠어요. 이건 제 마음이에요. 거절하면 서운해요.'],
  },
  haesol: {
    hello: '못 보던 얼굴이네요. 해솔이라고 해요. 물가에 오면 대개 제가 있을 거예요.',
    phase: { dawn: '새벽 바다는 조용해서 좋아요. 물고기들도 아직 졸린 것 같고요.', day: '파도 소리 들으러 왔어요? 여기 앉아만 있어도 하루가 금방 가요.', dusk: '해가 기울면 연못으로 와요. 개구리 소리가 들리기 시작하거든요.', night: '밤에는 연주대 앞에 있어요. 누가 한 곡 쳐 주지 않을까 하고요.' },
    winter: { dusk: '해가 기울면 연못에 살얼음이 끼어요. 가만히 있으면 얼음 우는 소리가 들려요.' },
    rain: '비 오는 날 낚시가 더 재미있어요. 물 위가 온통 동그라미라 찌를 놓치기 쉽지만요.',
    snow: '눈 오는 바다를 본 적 있어요? 눈이 물에 닿는 순간 사라지는데, 그게 자꾸 보고 싶어요.',
    season: { spring: '봄 바다는 색이 옅어요. 저는 그 색을 물 탄 하늘색이라고 불러요.', summer: '여름에는 모래가 뜨거워서 뛰어다니게 돼요. 덕분에 걸음이 빨라졌어요.', autumn: '가을 고등어는 살이 올라요. 이 말만 해도 배가 고프네요.', winter: '손이 시려도 낚싯대는 못 놓겠어요. 겨울 물이 제일 맑거든요.' },
    chat: ['찌가 살짝 흔들릴 때는 참아요. 쑥 들어갈 때까지 기다리는 게 요령이에요.', '메기를 본 날은 잠을 설쳤어요. 물속에 그렇게 큰 그림자가 있을 줄은 몰랐죠.', '바닷가 모래에 솔방울이 굴러온 적이 있어요. 숲에서 여기까지 꽤 먼 길을 왔더라고요.', '단이는 제가 잡은 물고기를 꼭 요리해 줘요. 그래서 저는 순무 뽑는 걸 도와요.', '보름이랑 연못에 앉아 있으면 둘 다 한마디도 안 해요. 그런데 이상하게 심심하지 않아요.'],
    seen: { fish: '낚시 좀 하시는 것 같던데요. 물가에 선 모습만 봐도 알아요.', songs: '광장에서 들린 곡, 직접 만드신 거죠? 바닷가까지 흥얼거리면서 왔어요.' },
    love: '{을} 저 주는 거예요? 이야, 제가 이걸 얼마나 좋아하는데요. 오늘 운이 좋네요.', gift: '{을} 받았네요. 고마워요. 집에 잘 가져갈게요.',
    again: '오늘은 이미 받았잖아요. 다음에는 제가 뭐라도 들려드릴게요.',
    thanks: ['받기만 하면 바다가 웃어요. 잎전 조금 넣었으니 받아 둬요.', '이 조개등은 제가 바닷가에서 주운 조개로 만들었어요. 밤에 켜 두면 파도 소리가 나는 것 같아요.', '좋은 물때를 함께 본 값이에요. 바다 사람은 빚을 안 져요.'],
  },
  boreum: {
    // 철마다 찾아오는 새(flock.js)의 이야기. 어디에 있는지는 말하지 않는다
    birds: { spring: '제비가 왔어요. 부리에 진흙을 물고 있더라고요. 집을 지으려나 봐요.', summer: '백로를 봤어요. 꼼짝도 안 해서 저까지 숨을 참았어요.', autumn: '기러기가 내려앉았어요. 먼 데서 온 손님이에요.', winter: '박새가 왔어요. 콩콩 뛰어다니는 게 꼭 눈송이 같아요.' },
    hello: '아, 안녕하세요. 저는 보름이에요. 풀숲을 보고 있어서 오시는 줄 몰랐어요.',
    phase: { dawn: '밤을 새운 건 아니에요. 풀벌레 소리가 그치는 때를 듣고 싶었어요.', day: '가만히 서 있으면 나비가 어깨 옆을 지나가요. 잠깐만 같이 서 있어 볼래요?', dusk: '꽃밭은 이맘때가 가장 조용해요. 낮에 온 손님들이 다 돌아가서요.', night: '벤치에서 올려다보는 하늘이 제일 넓어요. 분수 소리도 같이 들리고요.' },
    winter: { dawn: '밤을 새운 건 아니에요. 해가 뜨기 바로 전이 제일 고요하거든요.', day: '가만히 서 있으면 제 숨이 하얗게 보여요. 잠깐만 같이 서 있어 볼래요?' }, dry: ['dawn', 'day'],
    rain: '비가 오면 달팽이가 숲길에 나와요. 밟지 않게 천천히 걸어요.',
    snow: '눈 위에는 발자국이 남잖아요. 누가 어디로 갔는지 상상하면서 걷고 있었어요.',
    season: { spring: '봄에는 하루에 하나씩 새로운 게 보여요. 어제는 없던 꽃이 오늘은 있어요.', summer: '여름밤은 짧아서 아까워요. 별을 세다 보면 벌써 새벽이에요.', autumn: '낙엽 밟는 소리가 좋아서 일부러 먼 길로 돌아왔어요.', winter: '겨울에는 소리가 적어요. 그래서 작은 소리까지 다 들려요.' },
    chat: ['곤충에게는 옆이나 뒤에서 다가가 보세요. 정면에서 보면 우리도 꽤 무섭거든요.', '깃털을 주우면 어떤 새의 것이었을지 생각해요. 맞는지는 아무도 모르지만요.', '해바라기는 다 자라면 저보다 키가 커요. 그래서 올려다보게 돼요.', '단이네 부엌 창으로 불빛이 새어 나오면 마음이 놓여요. 누가 깨어 있다는 뜻이니까요.', '해솔이는 물을 보고 저는 하늘을 봐요. 연못에서는 둘이 같은 걸 봐요.'],
    seen: { insects: '곤충을 보고 놓아주시는 걸 봤어요. 그게 참 좋았어요.', found: '숲에서 오셨죠? 옷에 솔잎이 하나 붙어 있어요.' },
    love: '{을}요? 정말 저 주시는 거예요? 창가에 두고 매일 볼게요.', gift: '{을} 받는 날이 올 줄은 몰랐어요. 고마워요. 오늘 일은 오래 기억할게요.',
    again: '오늘 받은 걸 아직도 들여다보고 있어요. 또 받으면 어느 쪽을 볼지 모르겠어요.',
    thanks: ['저도 뭔가 드리고 싶었어요. 상자 밑에 모아 둔 잎전이에요. 좋은 데 써 주세요.', '제 망원경이에요. 저는 하나 더 있어요. 같은 별을 보면 멀리 있어도 같이 보는 거잖아요.', '별똥별을 셀 때마다 하나씩 모은 거예요. 소원은 벌써 이뤄져서 이제 필요 없어요.'],
  },
});

// 가까워지며 듣는 이야기. 차례대로 가까운 이웃, 친구, 오랜 친구가 되면 듣는다(neighbors.js BONDS 의 2, 3, 4)
export const STORIES = Object.freeze({
  dani: [
    ['첫 순무', '처음 심은 순무는 엄지손가락만 했어요. 부끄러워서 숨기려는데 해솔이가 귀엽다며 통째로 먹어 버렸죠. 그 뒤로 밭에 나가는 게 겁나지 않아요.'],
    ['짠 조림', '조림에 소금을 두 번 넣은 적이 있어요. 아무도 말을 안 해서 저만 몰랐어요. 지금은 다들 그날 얘기를 하며 웃어요. 저도 같이 웃고요.'],
    ['빈자리', '식탁을 살 때 일부러 큰 걸 골랐어요. 혼자 사는데 왜 그러냐고들 했죠. 누가 올지 모르니까요. 이제는 그 자리가 누구 자리인지 알 것 같아요.'],
  ],
  haesol: [
    ['놓친 물고기', '제일 큰 물고기는 놓친 물고기예요. 팔을 벌려 보여 줄 때마다 조금씩 커져요. 다음에 물어보시면 더 커져 있을지도 몰라요.'],
    ['작은 배', '어릴 때 나무로 배를 만들어 띄웠는데 돌아오지 않았어요. 그래서 바닷가에 자주 나오나 봐요. 이제 와서 돌아올 리는 없지만, 기다리는 게 습관이 됐어요.'],
    ['돌아올 곳', '멀리 나가 살아 볼까 한 적도 있어요. 짐까지 쌌는데 광장에서 누가 손을 흔들더라고요. 인사만 하고 가려다가 아직 여기 있어요.'],
  ],
  boreum: [
    ['이름', '제 이름은 달이 가장 둥근 날 밤에서 왔대요. 정작 그날은 구름이 껴서 아무도 달을 못 봤다고 해요. 그래서 제가 대신 자주 보는 거예요.'],
    ['상자', '제 상자에는 깃털이랑 조약돌이랑 마른 꽃이 들어 있어요. 비싼 건 하나도 없는데 언제 어디서 났는지는 전부 말할 수 있어요.'],
    ['같은 하늘', '저는 하늘을 늘 혼자 봤어요. 요즘은 본 걸 말할 사람이 있어서 더 좋아요. 별똥별을 보면 이제 소원보다 먼저 떠오르는 얼굴이 있어요.'],
  ],
});
// 사이(BONDS 의 차례)에서 지금까지 들은 이야기
export const storiesAt = (who, bond) => (knownNeighbor(who) ? STORIES[who].slice(0, Math.max(0, bond - 1)) : []);

const final = (word) => { const code = String(word).charCodeAt(String(word).length - 1) - 0xac00; return code >= 0 && code <= 11171 ? code % 28 : 0; };
export const josa = (word, withFinal, without) => word + (final(word) ? withFinal : without);
export const andWith = (word) => josa(word, '과', '와');
const fill = (text, label) => text.replace('{을}', josa(label, '을', '를'));

// 말을 한 번에 읽을 만큼씩 끊는다(2026-12-24 사용자 요청). 짧은 문장은 둘까지 한 화면에 두 줄로, 긴 문장은 하나씩
// 뒤를 돌아보는 정규식은 iOS 16.3 까지의 Safari 에서 문법 오류가 나 게임이 뜨지 않으므로 쓰지 않는다
export const SHORT_SENTENCE = 19;
export function speechPages(text) {
  const sentences = (String(text || '').match(/[^.!?…]+[.!?…]*/g) || []).map((t) => t.trim()).filter(Boolean), pages = [];
  for (const s of sentences) {
    const last = pages.at(-1);
    if (last && last.length === 1 && last[0].length <= SHORT_SENTENCE && s.length <= SHORT_SENTENCE) last.push(s); else pages.push([s]);
  }
  // 끝의 짧은 말이 홀로 남으면 앞의 것과 묶는다("고마워요. / 아껴서 쓸게요.")
  const end = pages.at(-1), before = pages.at(-2);
  if (before?.length === 2 && end.length === 1 && end[0].length <= SHORT_SENTENCE) end.unshift(before.pop());
  return pages.map((p) => p.join('\n'));
}

const dayNo = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000) || 0;
// 그날 들려줄 말들. now: { phase, weather, season }, seen: { crops, fish, found, insects, songs } 해 본 생활(참이면 그 이야기가 섞인다)
// news: 가까운 이웃이 되면 들려주는 오늘의 소식(newsLine). 없으면 뺀다
// invite: 아직 가 보지 않은 곳을 권하는 말(inviteLine). 날씨 다음으로 먼저 한다
export function dayLines(who, day, now = {}, seen = {}, news = '', invite = '') {
  if (!knownNeighbor(who)) return [];
  const L = LINES[who], turn = dayNo(day) + NEIGHBOR_IDS.indexOf(who);
  const sky = now.weather === 'rain' ? (now.season === 'winter' ? L.snow : L.rain) : null;
  // 겨울에는 겨울의 말로 바꾸고(winter), 비 오는 날에 맞지 않는 말은 뺀다(dry)
  const at = own(L.phase, now.phase) ? now.phase : 'day', cold = now.season === 'winter' && L.winter?.[at];
  const phase = cold || (sky && L.dry?.includes(at) ? null : L.phase[at]), season = own(L.season, now.season) ? L.season[now.season] : null;
  const life = Object.entries(L.seen).filter(([k]) => seen[k]).map(([, text]) => text);
  // 새 이야기는 지금 새가 와 있을 때만 한다(듣고 찾아 나서면 있어야 한다)
  const birds = L.birds && own(L.birds, now.season) && flockCount(now.season, at, now.weather) > 0 ? L.birds[now.season] : null;
  const chat = L.chat.map((_, i) => L.chat[(i + turn) % L.chat.length]).slice(0, 3);
  // 날마다 첫 말이 시간대와 계절로 번갈아 바뀐다. 비나 눈이 오면 그것이 먼저다
  const open = turn % 2 && season ? [season, phase] : [phase, season];
  return [sky, invite, open[0], news, open[1], birds, ...(life.length ? [life[turn % life.length]] : []), ...chat].filter(Boolean);
}
// nth: 이번에 몇 번째로 말을 거는가(0부터). met: 전에 이야기한 적이 있는가
export function talkLine(who, { day, now = {}, seen = {}, nth = 0, met = true, news = '', invite = '' }) {
  if (!knownNeighbor(who)) return '';
  if (!met && nth === 0) return LINES[who].hello;
  const lines = dayLines(who, day, now, seen, news, invite), at = met ? nth : nth - 1;
  return lines[at % lines.length];
}
// 가까운 이웃이 된 주민이 들려주는 오늘의 소식. 플레이어가 이미 볼 수 있는 것만 말한다(수첩의 오늘 잘 잡히는 물고기, 내 밭의 다 자란 칸, 만나 본 곤충)
export function newsLine(who, { fish = '', ripe = 0, insect = '' } = {}) {
  if (who === 'haesol' && fish) return `오늘 바다에서는 ${josa(fish, '이', '가')} 잘 잡힐 것 같아요. 물빛을 보면 감이 와요.`;
  if (who === 'dani' && ripe > 0) return ripe > 1 ? `밭에 다 자란 칸이 ${ripe}칸 보이던데요. 거둘 때가 된 것 같아요.` : '밭에 다 자란 칸이 하나 보이던데요. 거둘 때가 된 것 같아요.';
  if (who === 'boreum' && insect) return `지금은 ${josa(insect, '을', '를')} 만나기 좋은 때예요. 아까도 하나 지나갔어요.`;
  return '';
}
// 아직 가 보지 않은 곳을 한 곳씩 권하는 말(2026-12-25). 사는 자리에 맞는 곳만 말하고, 가 보면 더 말하지 않는다. unseen: { orchard, market, isle, stage, wood, deepwood } 가 보지 않았으면 참
const INVITES = Object.freeze({
  dani: [['orchard', '농원에 사과가 열렸어요. 따 가셔도 돼요.'], ['market', '남는 게 있으면 광장 장터에 가져가 보세요. 잎전으로 바꿔 줘요.']],
  haesol: [['isle', '나루에서 배를 타 보셨어요? 조개섬까지 금방이에요.'], ['stage', '연주대에서 잔치를 열 수 있대요. 열리면 저도 갈게요.']],
  boreum: [['wood', '숲 어귀 안쪽에서 그늘을 봤어요. 등불을 비추면 조용히 돌아가더라고요.'], ['deepwood', '초원 북쪽 끝에 숲으로 드는 길이 있어요. 발소리를 죽이면 사슴도 볼 수 있어요.']],
});
export function inviteLine(who, day, unseen = {}) {
  const list = (INVITES[who] || []).filter(([place]) => unseen[place]);
  return list.length ? list[dayNo(day) % list.length][1] : '';
}
export const giftLine = (who, id) => (knownNeighbor(who) && giftInfo(id) ? fill(loves(who, id) ? LINES[who].love : LINES[who].gift, giftInfo(id).label) : '');
// 답례를 줄 때의 말. step: 몇 번째 답례인가(1부터. market.js THANKS)
export const thanksLine = (who, step) => (knownNeighbor(who) ? LINES[who].thanks[step - 1] || '' : '');
export const againLine = (who) => (knownNeighbor(who) ? LINES[who].again : '');
