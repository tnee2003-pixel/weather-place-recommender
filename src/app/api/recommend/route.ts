// 추천 파이프라인. 키는 서버에서만 쓰이고 클라이언트에 노출되지 않는다.
//
// 비동기 체인:
//   좌표 → 날씨(현재+대기질 병렬, 캐시) → 카테고리 결정 → 장소 다중 검색(병렬, 캐시)
//        → 점수화/정렬
// 단계 간에는 의존이 있어 순차, 단계 내부 호출은 병렬.

import { NextRequest, NextResponse } from "next/server";
import { withCache, makeGeoKey } from "@/lib/cache";
import { ExternalApiError } from "@/lib/fetchWithRetry";
import {
  pickSearchCategories,
  rankPlaces,
  type ScoreContext,
} from "@/lib/recommend";
import { searchPlaces } from "@/lib/places";
import { getWeather, resolveTimeOfDay } from "@/lib/weather";
import type { EmotionKeyword, RecommendResponse } from "@/lib/types";

const VALID_EMOTIONS: EmotionKeyword[] = [
  "healing",
  "lively",
  "aesthetic",
  "focus",
  "cozy",
];

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "잘못된 요청 형식입니다." },
      { status: 400 },
    );
  }

  const { lat, lon, emotions } = (body ?? {}) as {
    lat?: unknown;
    lon?: unknown;
    emotions?: unknown;
  };

  // 입력 검증(시스템 경계)
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json(
      { error: "위치 정보가 올바르지 않습니다." },
      { status: 400 },
    );
  }

  const selectedEmotions: EmotionKeyword[] = Array.isArray(emotions)
    ? emotions.filter((e): e is EmotionKeyword =>
        VALID_EMOTIONS.includes(e as EmotionKeyword),
      )
    : [];

  const coords = { lat, lon };

  try {
    // 1단계: 날씨 (캐시 10분)
    const weather = await withCache(
      makeGeoKey("weather", lat, lon),
      10 * 60 * 1000,
      () => getWeather(coords),
    );

    const timeOfDay = resolveTimeOfDay();
    const ctx: ScoreContext = {
      weather,
      timeOfDay,
      emotions: selectedEmotions,
    };

    // 2단계: 날씨+감정으로 검색 카테고리 결정
    const categories = pickSearchCategories(ctx, 4);

    // 3단계: 장소 검색 (카테고리 병렬, 캐시 10분; 감정은 점수화에만 쓰므로 키에서 제외)
    const { places, usedMock } = await withCache(
      makeGeoKey(`places:${categories.join(",")}`, lat, lon),
      10 * 60 * 1000,
      () => searchPlaces(categories, coords),
    );

    if (places.length === 0) {
      return NextResponse.json(
        {
          error:
            "주변에서 추천할 장소를 찾지 못했습니다. 다른 위치에서 시도해 보세요.",
        },
        { status: 404 },
      );
    }

    // 4단계: 점수화/정렬 (순수 함수)
    const ranked = rankPlaces(places, ctx).slice(0, 12);

    const response: RecommendResponse = {
      weather,
      timeOfDay,
      usedMockPlaces: usedMock,
      places: ranked,
    };
    return NextResponse.json(response);
  } catch (err) {
    if (err instanceof ExternalApiError) {
      if (err.status === 429) {
        return NextResponse.json(
          { error: "요청이 많아 잠시 후 다시 시도해 주세요." },
          { status: 429 },
        );
      }
      if (err.status === 401 || err.status === 403) {
        return NextResponse.json(
          { error: "외부 서비스 인증에 문제가 있습니다. (API 키 확인 필요)" },
          { status: 502 },
        );
      }
      return NextResponse.json(
        { error: `외부 데이터를 가져오지 못했습니다: ${err.message}` },
        { status: 502 },
      );
    }
    console.error("recommend pipeline error:", err);
    return NextResponse.json(
      { error: "추천을 생성하는 중 문제가 발생했습니다." },
      { status: 500 },
    );
  }
}
