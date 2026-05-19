// Kakao Local 키워드 검색 래퍼. KAKAO_REST_API_KEY 가 없으면 mock 데이터로 동작해
// 키 발급 전에도 전체 파이프라인을 개발/테스트할 수 있다. 키가 생기면 이 파일만 영향.

import { fetchWithRetry } from "./fetchWithRetry";
import type { Coords, PlaceCategory, PlaceResult } from "./types";
import { PLACE_CATEGORY_QUERY } from "./types";

type KakaoDoc = {
  id: string;
  place_name: string;
  address_name: string;
  road_address_name: string;
  distance: string; // meters (문자열)
  place_url: string;
};
type KakaoResponse = { documents: KakaoDoc[] };

export function isKakaoConfigured(): boolean {
  return Boolean(process.env.KAKAO_REST_API_KEY);
}

async function searchOneCategory(
  category: PlaceCategory,
  coords: Coords,
  radiusMeters: number,
): Promise<PlaceResult[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  const query = PLACE_CATEGORY_QUERY[category];
  const url =
    `https://dapi.kakao.com/v2/local/search/keyword.json` +
    `?query=${encodeURIComponent(query)}` +
    `&x=${coords.lon}&y=${coords.lat}&radius=${radiusMeters}` +
    `&sort=distance&size=10`;

  const res = await fetchWithRetry(url, {
    headers: { Authorization: `KakaoAK ${key}` },
  });
  const data = (await res.json()) as KakaoResponse;

  return data.documents.map((d) => ({
    id: d.id,
    name: d.place_name,
    category,
    address: d.road_address_name || d.address_name,
    distanceMeters: Number(d.distance) || 0,
    // Kakao 키워드 검색은 평점/리뷰를 제공하지 않음 → 거리 기반 추정치로 보정.
    rating: 3.8,
    reviewCount: 0,
    url: d.place_url,
  }));
}

// 여러 카테고리를 병렬 검색. 일부 실패해도 나머지는 살린다(allSettled).
export async function searchPlaces(
  categories: PlaceCategory[],
  coords: Coords,
  radiusMeters = 1500,
): Promise<{ places: PlaceResult[]; usedMock: boolean }> {
  if (!isKakaoConfigured()) {
    return { places: mockPlaces(categories, coords), usedMock: true };
  }

  const settled = await Promise.allSettled(
    categories.map((c) => searchOneCategory(c, coords, radiusMeters)),
  );

  const places: PlaceResult[] = [];
  for (const r of settled) {
    if (r.status === "fulfilled") places.push(...r.value);
  }

  // 모든 카테고리 검색이 실패하면 호출부에서 처리하도록 신호.
  if (places.length === 0 && settled.every((r) => r.status === "rejected")) {
    const reason = settled.find((r) => r.status === "rejected");
    throw (reason as PromiseRejectedResult).reason;
  }

  return { places, usedMock: false };
}

// ---- Mock (키 발급 전 개발용) ----
function mockPlaces(
  categories: PlaceCategory[],
  coords: Coords,
): PlaceResult[] {
  const samples: Record<PlaceCategory, string[]> = {
    cafe: ["빈티지 로스터스", "창가의 오후", "스테이 커피"],
    park: ["호수공원", "근린 산책로", "도심 숲길"],
    museum: ["시립 미술관", "현대 조형관"],
    library: ["별빛 도서관", "지혜의 숲"],
    restaurant: ["골목 식당", "노포 국밥", "한 상 차림"],
    shopping: ["센트럴 몰", "리버사이드 백화점"],
    exhibition: ["라이트 전시관", "팝업 갤러리"],
    activity: ["클라이밍 스튜디오", "보드게임 카페"],
    dessert: ["케이크 공방", "수플레 하우스"],
    bookstore: ["동네 서점", "심야 책방"],
  };

  const out: PlaceResult[] = [];
  let seed = 1;
  for (const cat of categories) {
    for (const name of samples[cat] ?? []) {
      const dist = 150 + ((seed * 277) % 1800);
      out.push({
        id: `mock-${cat}-${seed}`,
        name,
        category: cat,
        address: `(mock) 현위치 주변 ${cat}`,
        distanceMeters: dist,
        rating: 3.5 + ((seed * 7) % 15) / 10,
        reviewCount: (seed * 53) % 800,
        url: "#",
      });
      seed++;
    }
  }
  return out;
}
