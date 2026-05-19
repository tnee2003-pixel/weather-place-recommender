// 추천 엔진(순수 함수). 외부 호출 없이 입력만으로 점수를 계산해 단위 테스트가 쉽다.
//
// 총점 = W.weather·날씨적합도 + W.distance·거리 + W.rating·평점/리뷰 + W.emotion·감정적합도
// 각 항은 0~1 로 정규화한 뒤 가중합한다.

import type {
  EmotionKeyword,
  PlaceCategory,
  PlaceResult,
  ScoredPlace,
  TimeOfDay,
  WeatherSnapshot,
} from "./types";
import { PLACE_CATEGORY_LABEL } from "./types";

// 튜닝 지점: 가중치를 여기서만 바꾸면 전체 추천 성향이 조정된다.
export const WEIGHTS = {
  weather: 0.4,
  distance: 0.2,
  rating: 0.15,
  emotion: 0.25,
};

const ALL_CATEGORIES: PlaceCategory[] = [
  "cafe",
  "park",
  "museum",
  "library",
  "restaurant",
  "shopping",
  "exhibition",
  "activity",
  "dessert",
  "bookstore",
];

// 날씨가 실내를 강제하는지 판정. 비/눈/뇌우, 폭염/혹한, 미세먼지 나쁨이면 실내 우선.
export function prefersIndoor(weather: WeatherSnapshot): boolean {
  const badAir = (weather.pm10 ?? 0) > 80 || (weather.pm25 ?? 0) > 35;
  const rough = weather.weatherCode >= 51 || weather.precipitation > 0.1;
  const extremeTemp =
    weather.apparentTemperature >= 33 || weather.apparentTemperature <= 0;
  return badAir || rough || extremeTemp;
}

const INDOOR: PlaceCategory[] = [
  "cafe",
  "museum",
  "library",
  "shopping",
  "exhibition",
  "activity",
  "dessert",
  "bookstore",
  "restaurant",
];
const OUTDOOR: PlaceCategory[] = ["park"];

// 날씨×시간대 → 카테고리별 적합도(0~1). 규칙 테이블.
export function weatherFitByCategory(
  weather: WeatherSnapshot,
  timeOfDay: TimeOfDay,
): Record<PlaceCategory, number> {
  const indoor = prefersIndoor(weather);
  const fit = {} as Record<PlaceCategory, number>;

  for (const cat of ALL_CATEGORIES) {
    let score = 0.5;
    if (indoor) {
      score = INDOOR.includes(cat) ? 0.9 : 0.15;
    } else {
      score = OUTDOOR.includes(cat) ? 0.95 : 0.7;
    }

    // 시간대 보정
    if (timeOfDay === "morning" && (cat === "park" || cat === "cafe")) {
      score += 0.1;
    }
    if (timeOfDay === "evening" && (cat === "restaurant" || cat === "dessert")) {
      score += 0.1;
    }
    if (
      timeOfDay === "night" &&
      (cat === "park" || cat === "library" || cat === "museum")
    ) {
      score -= 0.3; // 야간엔 닫혀있을 가능성
    }

    fit[cat] = clamp01(score);
  }
  return fit;
}

// 감정 키워드 → 카테고리 선호도(0~1). 매핑 테이블(키워드 추가 = 데이터 수정).
const EMOTION_CATEGORY_AFFINITY: Record<
  EmotionKeyword,
  Partial<Record<PlaceCategory, number>>
> = {
  healing: { park: 1, bookstore: 0.8, cafe: 0.7, museum: 0.7, library: 0.6 },
  lively: { activity: 1, shopping: 0.8, restaurant: 0.8, exhibition: 0.6 },
  aesthetic: { cafe: 1, exhibition: 0.9, museum: 0.8, dessert: 0.7 },
  focus: { library: 1, cafe: 0.8, bookstore: 0.7 },
  cozy: { dessert: 1, cafe: 0.9, bookstore: 0.7, restaurant: 0.6 },
};

// 선택된 감정들의 카테고리별 선호도를 평균. 미선택 시 중립(0.5).
export function emotionFitByCategory(
  emotions: EmotionKeyword[],
): Record<PlaceCategory, number> {
  const fit = {} as Record<PlaceCategory, number>;
  for (const cat of ALL_CATEGORIES) {
    if (emotions.length === 0) {
      fit[cat] = 0.5;
      continue;
    }
    let sum = 0;
    for (const e of emotions) {
      sum += EMOTION_CATEGORY_AFFINITY[e][cat] ?? 0.2;
    }
    fit[cat] = clamp01(sum / emotions.length);
  }
  return fit;
}

// 가까울수록 1에 가깝게. 2km 이상이면 0.
function distanceScore(meters: number): number {
  return clamp01(1 - meters / 2000);
}

// 평점(0~5) + 리뷰수(로그 스케일)를 결합. Kakao가 평점을 안 줄 때를 대비해 둘 다 고려.
function ratingScore(rating: number, reviewCount: number): number {
  const r = clamp01(rating / 5);
  const reviews = clamp01(Math.log10(reviewCount + 1) / 3); // 1000개 ≈ 1.0
  return clamp01(0.7 * r + 0.3 * reviews);
}

export type ScoreContext = {
  weather: WeatherSnapshot;
  timeOfDay: TimeOfDay;
  emotions: EmotionKeyword[];
};

// 단일 장소 점수화 + 사람이 읽는 추천 이유 생성.
export function scorePlace(
  place: PlaceResult,
  ctx: ScoreContext,
): ScoredPlace {
  const wFit = weatherFitByCategory(ctx.weather, ctx.timeOfDay)[place.category];
  const eFit = emotionFitByCategory(ctx.emotions)[place.category];
  const dScore = distanceScore(place.distanceMeters);
  const rScore = ratingScore(place.rating, place.reviewCount);

  const score =
    WEIGHTS.weather * wFit +
    WEIGHTS.distance * dScore +
    WEIGHTS.rating * rScore +
    WEIGHTS.emotion * eFit;

  return { ...place, score: round(score), reason: buildReason(place, ctx) };
}

export function rankPlaces(
  places: PlaceResult[],
  ctx: ScoreContext,
): ScoredPlace[] {
  return places
    .map((p) => scorePlace(p, ctx))
    .sort((a, b) => b.score - a.score);
}

function buildReason(place: PlaceResult, ctx: ScoreContext): string {
  const parts: string[] = [];
  const indoor = prefersIndoor(ctx.weather);
  if (indoor) {
    if (ctx.weather.precipitation > 0.1) parts.push(`${ctx.weather.summary} 오는 날`);
    else if ((ctx.weather.pm10 ?? 0) > 80) parts.push("미세먼지 나쁜 날");
    else parts.push("실내가 좋은 날씨");
  } else {
    parts.push(`${ctx.weather.summary}, 야외하기 좋은 날`);
  }

  if (ctx.emotions.length > 0) {
    const labels = ctx.emotions
      .map((e) => EMOTION_LABEL_SHORT[e])
      .join("·");
    parts.push(`'${labels}' 분위기`);
  }

  const dist =
    place.distanceMeters < 1000
      ? `도보 ${Math.max(1, Math.round(place.distanceMeters / 80))}분`
      : `${(place.distanceMeters / 1000).toFixed(1)}km`;
  parts.push(`${dist} ${PLACE_CATEGORY_LABEL[place.category]}`);

  return parts.join(" · ");
}

const EMOTION_LABEL_SHORT: Record<EmotionKeyword, string> = {
  healing: "힐링",
  lively: "활기",
  aesthetic: "감성",
  focus: "집중",
  cozy: "아늑",
};

// 날씨+감정으로 어떤 카테고리를 검색할지 상위 N개 선정.
export function pickSearchCategories(
  ctx: ScoreContext,
  topN = 4,
): PlaceCategory[] {
  const wFit = weatherFitByCategory(ctx.weather, ctx.timeOfDay);
  const eFit = emotionFitByCategory(ctx.emotions);
  return ALL_CATEGORIES.map((cat) => ({
    cat,
    s: 0.6 * wFit[cat] + 0.4 * eFit[cat],
  }))
    .sort((a, b) => b.s - a.s)
    .slice(0, topN)
    .map((x) => x.cat);
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}
function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
