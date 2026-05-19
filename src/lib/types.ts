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
  | "bookstore";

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
};

export type EmotionKeyword =
  | "healing"
  | "lively"
  | "aesthetic"
  | "focus"
  | "cozy";

export const EMOTION_LABEL: Record<EmotionKeyword, string> = {
  healing: "힐링·차분",
  lively: "활기·신남",
  aesthetic: "감성·분위기",
  focus: "집중·생산성",
  cozy: "위로·아늑",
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
  address: string;
  distanceMeters: number;
  rating: number; // 0~5 (Kakao 미제공 시 추정/기본값)
  reviewCount: number;
  url: string;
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
