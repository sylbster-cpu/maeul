// 부품과 선택지 목록. 화면 코드와 규칙 코드가 함께 쓰는 자료다. three.js 를 불러오지 않는다.
// 새 가구를 넣으려면: assets-src/ 에 모델을 두고, PARTS 에 한 줄을 더한 뒤 `npm run pack` 을 실행한다.

export const CELL = 1; // 격자 한 칸의 한 변 (모델 단위). 의자 하나가 한 칸이다
export const WALL_HEIGHT = 3.4;

// 마당과 집의 자리
export const YARD = { w: 24, h: 24 };
export const HOUSE_CENTER_X = 12;
export const HOUSE_BACK_Z = 5;
export const MAT_X = 2; // 방 안 현관 깔개가 놓이는 칸 (서쪽 벽에서부터). 두 칸 너비
export const WINDOW_X = 3; // 북쪽 벽의 창문이 차지하는 칸 (서쪽 벽에서부터). 두 칸 너비

// 마당 밖으로 걸어 나갈 수 있는 칸 수. 연못가도 이 둘레 안에 있다
export const YARD_MARGIN = 3;
// 마당 동쪽 밖의 연못 (낚시터). 물은 가운데 (x, z), 반지름 rx, rz 인 타원이고 걸을 수 없다.
// 마당 칸과 겹치지 않으므로 저장된 가구와 부딪치지 않는다. 먼 쪽 물가는 걸을 수 있는 둘레 밖이다
export const POND = { x: 27.5, z: 18, rx: 2.6, rz: 3.1 };
// 마당 남쪽의 바닷가 (2026-11-22 사용자 결정: 따로 된 장면이 아니라 바깥을 넓혀 걸어서 간다).
// 풀밭은 sand 에서 끝나고 모래사장이 이어진다. 물가선(shoreZ) 너머는 바다라 걸을 수 없다.
// 물가선은 조금 굽이친다. 마당 칸과 겹치지 않으므로 저장된 가구와 부딪치지 않는다
export const BEACH = { sand: 26.5, shore: 31.5, wave: 0.6 };
export const shoreZ = (x) => BEACH.shore + BEACH.wave * Math.sin(x * 0.27);
// 마당 둘레의 나무 [x, z]. 걸을 수 있는 범위 안에 있고, 줄기(TREE_RADIUS)는 지나갈 수 없다.
// 마당 칸과 연못, 바닷가에 겹치지 않는다. 화면(view.js)과 걷기(character.js)가 함께 쓴다
export const TREES = [[-7, -6], [-9, 5], [-8, 15], [-6.5, 23.5], [4, -8], [15, -9], [27, -7], [31, 2], [33, 14], [31.5, 23.5], [-11.5, 20], [36, 21], [12, -12.5], [-11, -11], [35, -10], [-12, -8], [-11, -4], [-10, -13], [-5, -10], [-3, -7]];
export const TREE_RADIUS = 0.5;
// 북서쪽 숲은 기존 마당의 일부이며, 발견 위치는 forest.js에서 날짜별로 정한다.
export const FOREST = Object.freeze({ x0: -13.5, x1: -2.5, z0: -14.5, z1: -2.5, clearingX: -8, clearingZ: -4 });
// 숲 공터에서 서쪽으로 길게 이어지는 숲길과 그 끝의 공동 쉼터 집 (2026-12-01 사용자 결정:
// "표지판 없애고 나무가 우거진 숲을 길게 내어서 길 끝에 공동 쉼터 집이 있으면 좋겠어요").
// 길은 걷는 범위(OUTDOOR) 밖까지 이어진다. points 는 중심선의 꺾이는 점 [x, z] 이고 부드럽게 잇는다(forest.js trailLine).
// half 는 흙길의 반 너비, walk 는 걸을 수 있는 반 너비(캐릭터 가운데가 중심선에서 이만큼 안). 걷는 범위 밖에서는 이 띠 안만 걷는다.
// 마당 칸(0 이상)과 겹치지 않는다. 화면(trail-view.js), 걷기(character.js), 카메라(main.js)가 함께 쓴다
export const TRAIL = Object.freeze({
  // 2026-12-01 사용자 요청("친구 만나러 가는 길이니 여유롭고 따뜻한 느낌의 별도 bgm이 있고 그걸 느껴질 길이이고 속도")으로
  // 약 37칸에서 약 70칸으로 늘였고, 같은 날 "길이 짧아 충분히 느끼지는 못하겠네요"로 약 130칸(숲길 걸음으로 약 40초)으로 늘였다가,
  // 2026-12-02 "조금 긴 것 같아요 조금 줄여주세요. Bgm을 느낄 수 있을만큼만"으로 약 100칸(약 30초)으로 줄였다.
  // 같은 날 사용자가 곡을 네 마디(약 13초)로 줄이고 길은 55칸으로 정했다(숲길 걸음으로 약 16초, 곡 한 바퀴 남짓).
  // 같은 날 "숲길은 조금만 더 줄입시다"로 47칸을 골랐다(숲길 걸음으로 약 13초, 곡 한 바퀴와 거의 같다)
  // 숲길에서는 걸음도 느려진다(main.js TRAIL_PACE)
  points: Object.freeze([[-8.2, -3.0], [-10.4, -2.1], [-13, -1.7], [-16, -2.3], [-19.5, -3.6], [-23.5, -3.4], [-27.5, -1.8],
    [-31.5, -1.3], [-35.5, -2.5], [-39.5, -4.4], [-43.5, -6.6], [-47.5, -7.2], [-50.5, -6.5], [-52.9, -6.2]].map(Object.freeze)),
  half: 0.8,
  walk: 1.6,
});
// 숲길 끝의 공동 쉼터 집. (x, z) 는 가운데, w 는 동서 길이, d 는 남북 길이. 문은 동쪽 벽 가운데에 있고 숲길을 본다.
// 누르면 door 자리(문 앞, 길 위)까지 걸어가 쉼터로 간다. door 가 든 칸은 길찾기로 닿는 칸이어야 한다(벽에서 0.9칸쯤 떨어뜨림). 쉼터에서 마을로 돌아오면 out 자리(문에서 4~5걸음 나온 길 위)에 서서
// 마을 쪽을 보며 다시 걷는다(뒤따르는 카메라가 집 앞에 갇히지 않게 몇 걸음 떨어뜨렸다)
export const SHELTER_HOUSE = Object.freeze({
  x: -55.9, z: -6.2, w: 4.4, d: 5.2,
  door: Object.freeze({ x: -52.8, z: -6.2 }),
  out: Object.freeze({ x: -48.5, z: -7.1 }),
});
// 마당 밖까지 걸을 수 있는 범위. 남쪽은 바닷가까지(물에 들어가는 것은 따로 막는다),
// 나머지 세 쪽은 둘레의 나무 곁까지 넓혔다 (2026-11-22 사용자 결정: "나무로는 못 가네요" → 걷는 범위 넓히기)
export const OUTDOOR = { x0: -14, z0: -15, x1: 38.5, z1: BEACH.shore + BEACH.wave };

// 집의 단계. room 은 방의 칸 수 [가로, 세로], house 는 밖에서 보이는 집의 크기
export const LEVELS = {
  1: { label: '작은 집', room: [6, 6], house: { w: 6, d: 4, h: 2.7 } },
  2: { label: '넓은 집', room: [8, 8], house: { w: 8, d: 5, h: 2.9 } },
  3: { label: '큰 집', room: [10, 10], house: { w: 10, d: 6, h: 3.1 } },
};
export const MAX_LEVEL = 3;

// 놓는 물건. 모델의 앞면은 +Z 를 본다. layer 가 놓이는 자리를 정한다.
//   (없음)  바닥에 놓는 가구.  size 는 차지하는 칸 수 [가로, 세로]
//   'rug'   가구 아래에 깔리는 것
//   'top'   탁자나 수납장 위에 올려놓는 소품. 받치는 가구에는 surface (윗면 높이) 가 있어야 한다
//   'wall'  방의 벽에 거는 것.  span 은 벽을 따라 차지하는 칸 수, hang 은 거는 높이
// sits 는 바닥에도, 탁자나 수납장 위에도 놓이는 작은 물건(2026-12-27. 만든 음식을 탁자에 놓으면 탁자 뒤 바닥에 놓였다). 놓은 자리에 윗면이 있는 가구가 있으면 그 위에 올라간다
// offset 은 모델을 옮기는 값 [x, y, z], scale 은 크기 배율
// seat 가 있는 가구에는 앉을 수 있다. h 는 앉는 면의 높이, z 는 앉는 자리가 가운데에서 앞으로 나온 거리,
//   x 는 앉는 자리들의 좌우 위치 (없으면 가운데 한 자리). 모두 모델 단위다
export const PARTS = {
  chair: { label: '의자', size: [1, 1], model: 'furniture/chair_A', seat: { h: 0.5 } },
  stool: { label: '스툴', size: [1, 1], model: 'furniture/chair_stool', seat: { h: 0.5 } },
  table: { label: '탁자', size: [2, 2], model: 'furniture/table_medium', scale: 0.92, surface: 1 },
  side_table: { label: '작은 탁자', size: [1, 1], model: 'furniture/table_small', scale: 0.9, surface: 1 },
  low_table: { label: '낮은 탁자', size: [3, 2], model: 'furniture/table_low', scale: 1.08, surface: 0.5 },
  bed: { label: '침대', size: [2, 3], model: 'furniture/bed_single_A' },
  double_bed: { label: '큰 침대', size: [3, 3], model: 'furniture/bed_double_A', scale: 0.95 },
  couch: { label: '소파', size: [3, 2], model: 'furniture/couch_pillows', scale: 0.97, offset: [0, 0, -0.1], seat: { h: 0.5, z: 0.22, x: [-0.8, 0, 0.8] } },
  armchair: { label: '안락의자', size: [2, 2], model: 'furniture/armchair_pillows', offset: [0, 0, -0.05], seat: { h: 0.5, z: 0.22 } },
  cabinet: { label: '수납장', size: [2, 1], model: 'furniture/cabinet_medium', scale: 0.95, surface: 1 },
  drawer: { label: '서랍장', size: [1, 1], model: 'furniture/cabinet_small', scale: 0.92, surface: 1 },
  lamp: { label: '스탠드', size: [1, 1], model: 'furniture/lamp_standing' },
  plant: { label: '화분', size: [1, 1], model: 'furniture/cactus_medium_A' },
  rug: { label: '러그', size: [3, 2], model: 'furniture/rug_rectangle_A', layer: 'rug' },
  round_rug: { label: '둥근 러그', size: [3, 2], model: 'furniture/rug_oval_A', layer: 'rug' },
  // 올려놓는 소품
  books: { label: '책', size: [1, 1], model: 'furniture/book_set', layer: 'top', offset: [0, 0.25, 0] },
  table_lamp: { label: '탁상 스탠드', size: [1, 1], model: 'furniture/lamp_table', layer: 'top', scale: 0.72 },
  small_plant: { label: '작은 화분', size: [1, 1], model: 'furniture/cactus_small_A', layer: 'top' },
  photo: { label: '사진 액자', size: [1, 1], model: 'furniture/pictureframe_standing_A', layer: 'top' },
  photo_wide: { label: '넓은 사진', size: [1, 1], model: 'furniture/pictureframe_standing_B', layer: 'top' },
  // 벽에 거는 것
  frame: { label: '큰 액자', span: 1, hang: 2.05, model: 'furniture/pictureframe_large_A', layer: 'wall' },
  frame_wide: { label: '넓은 액자', span: 2, hang: 2.05, model: 'furniture/pictureframe_large_B', layer: 'wall' },
  frame_medium: { label: '액자', span: 1, hang: 2.05, model: 'furniture/pictureframe_medium', layer: 'wall' },
  frame_small: { label: '작은 액자', span: 1, hang: 2.1, model: 'furniture/pictureframe_small_A', layer: 'wall' },
  shelf: { label: '선반', span: 2, hang: 1.75, model: 'furniture/shelf_B_large_decorated', layer: 'wall' },
  shelf_small: { label: '작은 선반', span: 1, hang: 1.75, model: 'furniture/shelf_B_small_decorated', layer: 'wall' },
  // 화환 (5단계 작은 만들기, 2026-11-26 사용자 결정). 고리의 칸마다 무엇을 꽂을지 골라 만든다(물건마다 look, 아래 WREATH_*).
  // 모델 파일 대신 코드로 그린다(wreath-model.js)
  wreath: { label: '화환', span: 1, hang: 1.9, layer: 'wall', wreath: true },
  // 숲에서 주운 것 (4단계 채집, 2026-11-25 사용자 결정 "집에 놓기"). 바닥 한 칸에 놓는다. 모델 파일 대신 코드로 그린다(found-model.js).
  // found 는 채집 기록의 종류, bounds 는 모델이 없을 때 쓰는 걷기 충돌 크기(모델 단위).
  // 가진 수만큼만 놓을 수 있다. 그 제한은 집 규칙(state.js)이 아니라 놓는 사람의 조작(history.js guard, gathering.js)에서 본다.
  // 집 규칙에 두면 불러오기·공유 링크·친구 집 구경에서 놓인 것이 지워지기 때문이다
  found_pinecone: { label: '솔방울', size: [1, 1], sits: true, found: 'pinecone', bounds: { min: [-0.24, 0, -0.24], max: [0.24, 0.7, 0.24] } },
  found_mushroom: { label: '작은 버섯', size: [1, 1], sits: true, found: 'mushroom', bounds: { min: [-0.24, 0, -0.24], max: [0.24, 0.55, 0.24] } },
  found_feather: { label: '새 깃털', size: [1, 1], sits: true, found: 'feather', bounds: { min: [-0.45, 0, -0.12], max: [0.45, 0.2, 0.12] } },
  // 밭에서 거둔 것으로 만든 것 (11단계, 2026-12-16 사용자 결정 "집과 공동 쉼터 둘 다에 놓기"). 바닥 한 칸에 놓는다. 코드로 그린다(farm-model.js).
  // made 는 농사 기록의 만든 것(farming.js MAKES 의 이름, 부품 이름과 같다). 만든 수만큼만 놓는다. 주운 것처럼 그 제한은 놓는 사람의 조작에서만 본다(farm-goods.js).
  // 같은 이름이 공동 쉼터의 가구 종류이기도 하다(shelter-state.js SHELTER_KINDS). scale 은 그릴 때의 배율
  turnip_basket: { label: '순무 바구니', size: [1, 1], sits: true, made: 'turnip_basket', scale: 1.5, bounds: { min: [-0.32, 0, -0.32], max: [0.32, 0.6, 0.32] } },
  berry_basket: { label: '딸기 바구니', size: [1, 1], sits: true, made: 'berry_basket', scale: 1.5, bounds: { min: [-0.3, 0, -0.3], max: [0.3, 0.5, 0.3] } },
  sunflower_vase: { label: '해바라기 화병', size: [1, 1], sits: true, made: 'sunflower_vase', scale: 1.6, bounds: { min: [-0.25, 0, -0.25], max: [0.25, 1.4, 0.25] } },
  // 낚은 고등어와 거둔 순무로 만든다(2026-12-17 사용자 결정 "낚시와 농사 잇기"). 12-19 부터 공동 쉼터에도 놓는다(씨앗은 나눠 주지 않는다. farming.js MAKES 의 noShare)
  mackerel_stew: { label: '고등어 조림', size: [1, 1], sits: true, made: 'mackerel_stew', scale: 1.5, bounds: { min: [-0.34, 0, -0.34], max: [0.34, 0.5, 0.34] } },
  // 연못에서 낚은 붕어와 거둔 순무로 만든다(2026-12-22 사용자 결정 "붕어찜 추가"). 공동 쉼터에도 놓는다(씨앗은 나눠 주지 않는다)
  crucian_stew: { label: '붕어찜', size: [1, 1], sits: true, made: 'crucian_stew', scale: 1.5, bounds: { min: [-0.34, 0, -0.34], max: [0.34, 0.5, 0.34] } },
  // 낚은 물고기만으로 만든다(2026-12-22 사용자 결정 "요리 추가"). 공동 쉼터에도 놓는다(씨앗은 나눠 주지 않는다)
  porgy_grill: { label: '감성돔 구이', size: [1, 1], sits: true, made: 'porgy_grill', scale: 1.5, bounds: { min: [-0.34, 0, -0.34], max: [0.34, 0.5, 0.34] } },
  medaka_bowl: { label: '송사리 어항', size: [1, 1], sits: true, made: 'medaka_bowl', scale: 1.5, bounds: { min: [-0.3, 0, -0.3], max: [0.3, 0.62, 0.3] } },
  // 장터에서 산 것과 친구가 된 주민이 준 것(2026-12-24, 15단계). good 은 농사 기록의 goods 이름(market.js GOODS, 부품 이름과 같다). 가진 수만큼만 놓는다(farm-goods.js).
  // 집에만 놓는다. 코드로 그린다(market-model.js)
  pinwheel: { label: '바람개비', size: [1, 1], good: 'pinwheel', scale: 1.4, bounds: { min: [-0.28, 0, -0.2], max: [0.28, 1.21, 0.2] } },
  stone_tower: { label: '돌탑', size: [1, 1], good: 'stone_tower', scale: 1.4, bounds: { min: [-0.32, -0.02, -0.27], max: [0.32, 0.7, 0.27] } },
  sotdae: { label: '솟대', size: [1, 1], good: 'sotdae', scale: 1.5, bounds: { min: [-0.28, -0.02, -0.27], max: [0.32, 1.33, 0.27] } },
  jar_stand: { label: '장독대', size: [1, 1], good: 'jar_stand', scale: 1.12, bounds: { min: [-0.42, 0, -0.31], max: [0.42, 0.62, 0.31] } },
  lantern: { label: '청사초롱', size: [1, 1], good: 'lantern', scale: 1.3, bounds: { min: [-0.19, 0, -0.19], max: [0.37, 1.2, 0.19] } },
  low_bench: { label: '평상', size: [2, 1], good: 'low_bench', bounds: { min: [-0.92, 0, -0.42], max: [0.92, 0.4, 0.42] }, seat: { h: 0.4, z: 0.1, x: [-0.48, 0.42] } },
  scarecrow: { label: '허수아비', size: [1, 1], good: 'scarecrow', scale: 1.15, bounds: { min: [-0.42, 0, -0.25], max: [0.42, 1.2, 0.25] } },
  shell_lamp: { label: '조개등', size: [1, 1], sits: true, good: 'shell_lamp', scale: 1.5, bounds: { min: [-0.26, 0, -0.26], max: [0.26, 0.5, 0.26] } },
  telescope: { label: '망원경', size: [1, 1], good: 'telescope', scale: 1.3, bounds: { min: [-0.28, -0.01, -0.37], max: [0.28, 1.1, 0.3] } },
  // 장터의 큰 물건(2026-12-25, market.js BIG). 코드로 그린다(big-model.js)
  stone_lantern: { label: '석등', size: [1, 1], good: 'stone_lantern', scale: 1.25, bounds: { min: [-0.38, -0.03, -0.38], max: [0.38, 1.37, 0.38] } },
  folding_screen: { label: '병풍', size: [2, 1], good: 'folding_screen', bounds: { min: [-0.93, 0, -0.1], max: [0.93, 1.34, 0.1] } },
  flower_cart: { label: '꽃수레', size: [2, 1], good: 'flower_cart', bounds: { min: [-0.74, 0, -0.42], max: [0.96, 0.96, 0.42] } },
  swing: { label: '그네', size: [2, 1], good: 'swing', bounds: { min: [-0.95, -0.02, -0.44], max: [0.95, 2.46, 0.44] }, seat: { h: 0.51, z: 0.06, x: [-0.3, 0.3] } },
  garden_pond: { label: '뜰 연못', size: [2, 2], good: 'garden_pond', bounds: { min: [-0.95, -0.03, -0.95], max: [0.95, 0.62, 0.95] } },
  vine_pavilion: { label: '덩굴 정자', size: [3, 3], good: 'vine_pavilion', bounds: { min: [-1.44, 0, -1.44], max: [1.44, 2.58, 1.44] }, seat: { h: 0.58, z: 0.78, x: [-0.7, 0, 0.7] } },
  // 농원에서 거둔 것으로 만든 것(2026-12-24, 16단계). care 는 농원 기록의 만든 것(care.js CARE_MAKES, 부품 이름과 같다). 만든 수만큼만 놓는다(farm-goods.js).
  // 집에만 놓는다(공동 쉼터의 가구 종류는 운영 규칙에 있다). 코드로 그린다(care-model.js)
  apple_basket: { label: '사과 바구니', size: [1, 1], sits: true, care: 'apple_basket', scale: 1.5, bounds: { min: [-0.32, 0, -0.32], max: [0.32, 0.6, 0.32] } },
  honey_pot: { label: '꿀단지', size: [1, 1], sits: true, care: 'honey_pot', scale: 1.5, bounds: { min: [-0.26, 0, -0.26], max: [0.26, 0.66, 0.26] } },
  apple_pie: { label: '꿀사과 파이', size: [1, 1], sits: true, care: 'apple_pie', scale: 1.5, bounds: { min: [-0.32, 0, -0.32], max: [0.32, 0.4, 0.32] } },
  wool_cushion: { label: '양털 방석', size: [1, 1], care: 'wool_cushion', scale: 1.4, bounds: { min: [-0.34, 0, -0.34], max: [0.34, 0.24, 0.34] } },
  wool_rug: { label: '양털 깔개', size: [2, 2], care: 'wool_rug', layer: 'rug', bounds: { min: [-0.95, 0, -0.95], max: [0.95, 0.06, 0.95] } },
  // 조개섬에서 찾은 것으로 만든 것(2026-12-24, 17단계). isle 은 섬 기록의 만든 것(isle.js ISLE_MAKES, 부품 이름과 같다). 만든 수만큼만, 집에만 놓는다. 코드로 그린다(isle-model.js)
  shell_chime: { label: '소라 풍경', size: [1, 1], sits: true, isle: 'shell_chime', scale: 1.4, bounds: { min: [-0.25, 0, -0.25], max: [0.25, 1, 0.25] } },
  moss_jar: { label: '이끼 유리병', size: [1, 1], sits: true, isle: 'moss_jar', scale: 1.5, bounds: { min: [-0.22, 0, -0.22], max: [0.22, 0.56, 0.22] } },
  fossil_slab: { label: '화석 돌판', size: [1, 1], sits: true, isle: 'fossil_slab', scale: 1.2, bounds: { min: [-0.38, 0, -0.2], max: [0.36, 0.82, 0.22] } },
  crystal_lamp: { label: '수정 등', size: [1, 1], sits: true, isle: 'crystal_lamp', scale: 1.3, bounds: { min: [-0.34, 0, -0.32], max: [0.34, 0.78, 0.32] } },
  pearl_box: { label: '진주 보석함', size: [1, 1], sits: true, isle: 'pearl_box', scale: 1.5, bounds: { min: [-0.25, 0, -0.3], max: [0.25, 0.48, 0.18] } },
  // 그늘숲에서 얻은 것으로 만든 것(2026-12-24, 18단계). wood 는 그늘숲 기록의 만든 것(wood.js WOOD_MAKES, 부품 이름과 같다). 코드로 그린다(wood-model.js)
  shade_lantern: { label: '그늘 등롱', size: [1, 1], sits: true, wood: 'shade_lantern', scale: 1.4, bounds: { min: [-0.26, 0, -0.26], max: [0.26, 1, 0.26] } },
  moon_mobile: { label: '달빛 모빌', size: [1, 1], sits: true, wood: 'moon_mobile', scale: 1.4, bounds: { min: [-0.34, 0, -0.24], max: [0.3, 1, 0.24] } },
  horn_stand: { label: '별뿔 장식', size: [1, 1], sits: true, wood: 'horn_stand', scale: 1.2, bounds: { min: [-0.4, 0, -0.16], max: [0.4, 0.9, 0.16] } },
};
export const EXTRA_MODELS = [];
// 공동 쉼터에서만 놓는, 주운 것으로 만든 가구(2026-12-06 사용자 결정 "재료를 써서 만듦". 드는 수는 gathering.js CRAFT).
// 집 꾸미기 목록(PARTS)에는 넣지 않는다. 그래서 집 규칙(state.js)은 이것을 집에 놓게 두지 않는다.
// 모델 파일 대신 코드로 그린다(craft-model.js). bounds 는 걷기 충돌 크기(모델 단위)
export const SHELTER_PARTS = Object.freeze({
  campfire: Object.freeze({ label: '모닥불', size: [1, 1], crafted: true, scale: 1.45, bounds: { min: [-0.33, 0, -0.33], max: [0.33, 0.6, 0.33] } }),
  mushroom_lamp: Object.freeze({ label: '버섯 등불', size: [1, 1], crafted: true, scale: 1.4, bounds: { min: [-0.3, 0, -0.3], max: [0.3, 0.9, 0.3] } }),
});
// 집의 부품이든 쉼터에서 만든 가구든 그 정보를 돌려준다(쉼터의 걷기 충돌과 그리기가 쓴다)
export const partOf = (id) => (Object.prototype.hasOwnProperty.call(PARTS, id) ? PARTS[id]
  : Object.prototype.hasOwnProperty.call(SHELTER_PARTS, id) ? SHELTER_PARTS[id] : undefined);
// 밭에서 거둔 것으로 만든 것의 부품 이름들
export const MADE_PARTS = Object.freeze(Object.entries(PARTS).filter(([, p]) => p.made).map(([id]) => id));
// 장터에서 산 것과 주민이 준 것의 부품 이름들
export const GOOD_PARTS = Object.freeze(Object.entries(PARTS).filter(([, p]) => p.good).map(([id]) => id));
// 농원에서 거둔 것으로 만든 것의 부품 이름들
export const CARE_PARTS = Object.freeze(Object.entries(PARTS).filter(([, p]) => p.care).map(([id]) => id));
// 조개섬에서 찾은 것으로 만든 것의 부품 이름들
export const ISLE_PARTS = Object.freeze(Object.entries(PARTS).filter(([, p]) => p.isle).map(([id]) => id));
// 그늘숲에서 얻은 것으로 만든 것의 부품 이름들
export const WOOD_PARTS = Object.freeze(Object.entries(PARTS).filter(([, p]) => p.wood).map(([id]) => id));
// 주운 것의 종류 → 놓는 부품
export const FOUND_PARTS = Object.freeze(Object.fromEntries(Object.entries(PARTS).filter(([, p]) => p.found).map(([id, p]) => [p.found, id])));

// 화환의 모양(물건의 look): { slots: [칸 6개, 칸마다 주운 것의 종류 또는 null], ribbon: 리본 색 또는 null }.
// 재료는 소모하지 않고 처음부터 마음껏 쓴다(5단계 첫 실험, GPT 제안). 검사는 state.js validLook 이 한다
export const WREATH_SLOTS = 6;
export const WREATH_FILLS = Object.freeze(Object.keys(FOUND_PARTS)); // 솔방울, 작은 버섯, 새 깃털
export const WREATH_RIBBONS = Object.freeze({
  red: Object.freeze({ label: '빨강', color: '#c9472f' }),
  yellow: Object.freeze({ label: '노랑', color: '#f0bf3a' }),
  blue: Object.freeze({ label: '파랑', color: '#3f7fc8' }),
  white: Object.freeze({ label: '하양', color: '#f4f1e6' }),
});
// 처음 여는 만들기 창과 목록 그림에 쓰는 모양
export const DEFAULT_WREATH = Object.freeze({ slots: Object.freeze(['pinecone', null, 'feather', null, 'mushroom', null]), ribbon: 'red' });

// 방 바닥재
export const FLOORS = {
  wood: { label: '밝은 나무', pattern: 'planks', colors: ['#d2a06a', '#c99660', '#d8a974', '#c48f58'] },
  walnut: { label: '짙은 나무', pattern: 'planks', colors: ['#8a5f41', '#7d5438', '#93684a', '#74502f'] },
  checker: { label: '체크 타일', pattern: 'checker', colors: ['#f1efe6', '#44525a'] },
  carpet: { label: '파란 카펫', pattern: 'plain', colors: ['#7fa7c4'] },
  moss: { label: '초록 카펫', pattern: 'plain', colors: ['#86b58a'] },
};

// 방 벽지. bottom 은 아래쪽 띠, stripe 는 세로 줄무늬
export const WALLPAPERS = {
  sage: { label: '초록 띠', top: '#efe3c8', bottom: '#2f9a78' },
  cream: { label: '크림', top: '#f4ead2', bottom: '#e0cba0' },
  sky: { label: '하늘 줄무늬', top: '#dcebf3', stripe: '#bcd8e8', bottom: '#8fb7cf' },
  rose: { label: '장미 줄무늬', top: '#f6e1df', stripe: '#eec6c4', bottom: '#cf8f8f' },
  navy: { label: '남색', top: '#3f5878', bottom: '#2a3d57' },
};

// 집 겉모습
export const ROOFS = {
  terracotta: { label: '적갈색', color: '#b85c44' },
  slate: { label: '청회색', color: '#5d6f85' },
  moss: { label: '이끼색', color: '#5f8a5b' },
  plum: { label: '자주색', color: '#8a5278' },
};
export const SIDINGS = {
  cream: { label: '크림', color: '#f1e3c4' },
  white: { label: '흰색', color: '#f7f5ef' },
  sky: { label: '하늘색', color: '#cfe3ee' },
  sage: { label: '연두색', color: '#cfe0c3' },
  peach: { label: '살구색', color: '#f3cfb8' },
};
export const DOORS = {
  green: { label: '초록', color: '#2f8f6f' },
  red: { label: '빨강', color: '#c0503f' },
  navy: { label: '남색', color: '#3b5878' },
  wood: { label: '나무', color: '#9a6a44' },
};
