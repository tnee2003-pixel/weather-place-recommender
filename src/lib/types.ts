// 서비스 전반에서 공유하는 도메인 타입

export type Coords = {
  lat: number;
  lon: number;
};

// 추천 대상 장소 카테고리. 날씨 규칙과 감정 매핑이 모두 이 키를 기준으로 동작한다.
export type PlaceCategory =
  | "cafe"
  | "park"
  | "museum"
  | "library"
  | "restaurant"
  | "shopping"
  | "exhibition"
  | "activity"
  | "dessert"
  | "bookstore"
  | "karaoke"
  | "pc_room"
  | "board_game"
  | "cinema"
  | "theater"
  | "comics_cafe";

export const PLACE_CATEGORY_LABEL: Record<PlaceCategory, string> = {
  cafe: "카페",
  park: "공원·산책로",
  museum: "미술관·박물관",
  library: "도서관",
  restaurant: "맛집",
  shopping: "쇼핑몰",
  exhibition: "전시",
  activity: "액티비티",
  dessert: "디저트",
  bookstore: "서점",
  karaoke: "노래방",
  pc_room: "PC방",
  board_game: "보드게임카페",
  cinema: "영화관",
  theater: "공연장·연극",
  comics_cafe: "만화카페",
};

// 사용자에게 노출되는 6개 그룹. 내부 PlaceCategory 여러 개를 묶어 UX를 단순화한다.
export type PlaceGroup =
  | "food"
  | "cafe"
  | "culture"
  | "shopping"
  | "nature"
  | "activity";

export const PLACE_GROUP_LABEL: Record<PlaceGroup, string> = {
  food: "식당",
  cafe: "카페·디저트",
  culture: "문화·전시",
  shopping: "쇼핑",
  nature: "자연·산책",
  activity: "액티비티",
};

export const GROUP_TO_CATEGORIES: Record<PlaceGroup, PlaceCategory[]> = {
  food: ["restaurant"],
  cafe: ["cafe", "dessert"],
  culture: [
    "museum",
    "exhibition",
    "library",
    "cinema",
    "theater",
    "comics_cafe",
  ],
  shopping: ["shopping", "bookstore"],
  nature: ["park"],
  activity: ["activity", "karaoke", "pc_room", "board_game"],
};

// Kakao Local 키워드 검색에 사용할 한글 질의어
export const PLACE_CATEGORY_QUERY: Record<PlaceCategory, string> = {
  cafe: "카페",
  park: "공원",
  museum: "미술관",
  library: "도서관",
  restaurant: "맛집",
  shopping: "쇼핑몰",
  exhibition: "전시회",
  activity: "실내 액티비티",
  dessert: "디저트 카페",
  bookstore: "서점",
  karaoke: "노래방",
  pc_room: "PC방",
  board_game: "보드게임카페",
  cinema: "영화관",
  theater: "공연장",
  comics_cafe: "만화카페",
};

// Kakao Local 카테고리 그룹 코드. 키워드만으로는 음식점/카페가 섞이는 문제를
// 결과 수준에서 강제 필터링한다. 적합한 코드가 없으면 undefined → 키워드만 사용.
// 참고: FD6 음식점, CE7 카페, CT1 문화시설, AT4 관광명소, MT1 대형마트
export const PLACE_CATEGORY_GROUP_CODE: Partial<Record<PlaceCategory, string>> =
  {
    restaurant: "FD6",
    cafe: "CE7",
    dessert: "CE7",
    museum: "CT1",
    exhibition: "CT1",
    library: "CT1",
    cinema: "CT1",
    theater: "CT1",
    comics_cafe: "CE7",
    // karaoke, pc_room, board_game: 명확한 그룹 코드가 없어 키워드만 사용
  };

export type WeatherSnapshot = {
  temperature: number; // °C
  apparentTemperature: number; // 체감 °C
  precipitation: number; // mm
  isDay: boolean;
  weatherCode: number; // WMO code
  windSpeed: number; // km/h
  pm10: number | null; // 미세먼지 µg/m³
  pm25: number | null; // 초미세먼지 µg/m³
  summary: string; // 사람이 읽는 요약
};

export type TimeOfDay = "morning" | "afternoon" | "evening" | "night";

export type PlaceResult = {
  id: string;
  name: string;
  category: PlaceCategory;
  categoryDetail?: string; // Kakao category_name 예: "음식점 > 한식 > 백반"
  address: string;
  distanceMeters: number;
  rating: number; // 0~5 (Kakao 미제공 시 추정/기본값)
  reviewCount: number;
  url: string;
  imageUrl?: string; // Daum 이미지 검색 결과(추정). 실패/미설정 시 undefined.
  tags?: string[]; // Daum 블로그 글 룰 기반 분석으로 추출된 해시태그(예: "#가성비")
};

export type ScoredPlace = PlaceResult & {
  score: number;
  reason: string;
};

export type RecommendResponse = {
  weather: WeatherSnapshot;
  timeOfDay: TimeOfDay;
  usedMockPlaces: boolean;
  places: ScoredPlace[];
};
