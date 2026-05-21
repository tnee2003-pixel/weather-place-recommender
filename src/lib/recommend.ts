// 추천 엔진(순수 함수). 외부 호출 없이 입력만으로 점수를 계산해 단위 테스트가 쉽다.
//
// 총점 = W.weather·날씨적합도 + W.distance·거리
// 각 항은 0~1 로 정규화한 뒤 가중합한다.

import type {
  PlaceCategory,
  PlaceResult,
  ScoredPlace,
  TimeOfDay,
  WeatherSnapshot,
} from "./types";
import { PLACE_CATEGORY_LABEL } from "./types";

// 튜닝 지점: 가중치를 여기서만 바꾸면 전체 추천 성향이 조정된다.
export const WEIGHTS = {
  weather: 0.6,
  distance: 0.4,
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
  "karaoke",
  "pc_room",
  "board_game",
  "cinema",
  "theater",
  "comics_cafe",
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
  "karaoke",
  "pc_room",
  "board_game",
  "cinema",
  "theater",
  "comics_cafe",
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
    // 저녁·야간에 어울리는 엔터테인먼트 카테고리
    if (
      (timeOfDay === "evening" || timeOfDay === "night") &&
      (cat === "karaoke" ||
        cat === "pc_room" ||
        cat === "board_game" ||
        cat === "comics_cafe" ||
        cat === "cinema" ||
        cat === "theater")
    ) {
      score += 0.1;
    }
    if (
      timeOfDay === "night" &&
      (cat === "park" ||
        cat === "library" ||
        cat === "museum" ||
        cat === "exhibition")
    ) {
      score -= 0.3; // 야간엔 닫혀있을 가능성
    }

    fit[cat] = clamp01(score);
  }
  return fit;
}

// 가까울수록 1에 가깝게. 5km 이상이면 0. (검색 반경과 정렬)
function distanceScore(meters: number): number {
  return clamp01(1 - meters / 5000);
}

export type ScoreContext = {
  weather: WeatherSnapshot;
  timeOfDay: TimeOfDay;
};

// 단일 장소 점수화 + 사람이 읽는 추천 이유 생성.
export function scorePlace(
  place: PlaceResult,
  ctx: ScoreContext,
): ScoredPlace {
  const wFit = weatherFitByCategory(ctx.weather, ctx.timeOfDay)[place.category];
  const dScore = distanceScore(place.distanceMeters);

  const score = WEIGHTS.weather * wFit + WEIGHTS.distance * dScore;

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

  const dist =
    place.distanceMeters < 1000
      ? `도보 ${Math.max(1, Math.round(place.distanceMeters / 80))}분`
      : `${(place.distanceMeters / 1000).toFixed(1)}km`;
  parts.push(`${dist} ${PLACE_CATEGORY_LABEL[place.category]}`);

  return parts.join(" · ");
}

// 날씨로 어떤 카테고리를 검색할지 상위 N개 선정.
// allowed: 사용자가 선택한 그룹에서 펼친 카테고리 풀. 비어 있거나 미지정이면 전체.
export function pickSearchCategories(
  ctx: ScoreContext,
  topN = 4,
  allowed?: PlaceCategory[],
): PlaceCategory[] {
  const wFit = weatherFitByCategory(ctx.weather, ctx.timeOfDay);
  const pool =
    allowed && allowed.length > 0
      ? ALL_CATEGORIES.filter((c) => allowed.includes(c))
      : ALL_CATEGORIES;
  return pool
    .map((cat) => ({ cat, s: wFit[cat] }))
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
