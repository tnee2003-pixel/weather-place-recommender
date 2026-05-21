// Kakao Local 키워드 검색 래퍼. KAKAO_REST_API_KEY 가 없으면 mock 데이터로 동작해
// 키 발급 전에도 전체 파이프라인을 개발/테스트할 수 있다. 키가 생기면 이 파일만 영향.

import { fetchWithRetry } from "./fetchWithRetry";
import { extractTags } from "./keywordRules";
import type { Coords, PlaceCategory, PlaceResult } from "./types";
import { PLACE_CATEGORY_GROUP_CODE, PLACE_CATEGORY_QUERY } from "./types";

type KakaoDoc = {
  id: string;
  place_name: string;
  category_name: string; // 예: "음식점 > 한식 > 백반"
  address_name: string;
  road_address_name: string;
  distance: string; // meters (문자열)
  place_url: string;
};
type KakaoResponse = {
  documents: KakaoDoc[];
  meta: { is_end: boolean; total_count: number; pageable_count: number };
};

// Kakao 키워드 검색의 하드 캡: size×page ≤ 45 (size 최대 15, page 최대 3)
const KAKAO_PAGE_SIZE = 15;
const KAKAO_MAX_PAGES = 3;

export function isKakaoConfigured(): boolean {
  return Boolean(process.env.KAKAO_REST_API_KEY);
}

function buildKeywordUrl(
  query: string,
  coords: Coords,
  radiusMeters: number,
  page: number,
  groupCode: string | undefined,
): string {
  return (
    `https://dapi.kakao.com/v2/local/search/keyword.json` +
    `?query=${encodeURIComponent(query)}` +
    `&x=${coords.lon}&y=${coords.lat}&radius=${radiusMeters}` +
    `&sort=distance&size=${KAKAO_PAGE_SIZE}&page=${page}` +
    (groupCode ? `&category_group_code=${groupCode}` : "")
  );
}

async function searchOneCategory(
  category: PlaceCategory,
  coords: Coords,
  radiusMeters: number,
): Promise<PlaceResult[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  const query = PLACE_CATEGORY_QUERY[category];
  const groupCode = PLACE_CATEGORY_GROUP_CODE[category];

  // 페이지 1 먼저 받아 is_end/total로 추가 페이지 필요 여부 판단.
  const docs: KakaoDoc[] = [];
  let page = 1;
  while (page <= KAKAO_MAX_PAGES) {
    const res = await fetchWithRetry(
      buildKeywordUrl(query, coords, radiusMeters, page, groupCode),
      { headers: { Authorization: `KakaoAK ${key}` } },
    );
    const data = (await res.json()) as KakaoResponse;
    docs.push(...data.documents);
    if (data.meta.is_end) break;
    page++;
  }

  return docs.map((d) => ({
    id: d.id,
    name: d.place_name,
    category,
    categoryDetail: d.category_name || undefined,
    address: d.road_address_name || d.address_name,
    distanceMeters: Number(d.distance) || 0,
    // Kakao 키워드 검색은 평점/리뷰를 제공하지 않음 → 고정 추정치.
    rating: 3.8,
    reviewCount: 0,
    url: d.place_url,
  }));
}

// Daum 이미지 검색으로 장소 대표 이미지 1장의 thumbnail URL을 가져온다.
// Kakao Local 키워드 검색은 사진을 제공하지 않으므로 이름+지역으로 별도 검색.
async function searchPlaceImage(
  name: string,
  address: string,
): Promise<string | undefined> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) return undefined;

  // 주소의 앞 두 토큰(시·구)을 결합해 동명이인 매칭을 줄인다.
  const region = address.split(/\s+/).slice(0, 2).join(" ");
  const query = region ? `${name} ${region}` : name;
  const url =
    `https://dapi.kakao.com/v2/search/image?query=${encodeURIComponent(query)}` +
    `&size=1&sort=accuracy`;

  try {
    const res = await fetchWithRetry(url, {
      headers: { Authorization: `KakaoAK ${key}` },
    });
    const data = (await res.json()) as {
      documents?: { image_url?: string; thumbnail_url?: string }[];
    };
    // 원본(image_url)이 더 선명. 죽은 링크 대비 thumbnail_url을 폴백으로.
    const doc = data.documents?.[0];
    return doc?.image_url ?? doc?.thumbnail_url;
  } catch {
    return undefined;
  }
}

// 장소 배열에 imageUrl을 병렬로 채움. 이미지 검색은 보조 기능이라 실패해도 무시.
// ScoredPlace 등 PlaceResult를 확장한 타입을 그대로 보존하기 위해 제네릭.
export async function enrichWithImages<T extends PlaceResult>(
  places: T[],
): Promise<T[]> {
  if (!isKakaoConfigured()) return places;
  const results = await Promise.all(
    places.map((p) => searchPlaceImage(p.name, p.address)),
  );
  return places.map((p, i) => ({ ...p, imageUrl: results[i] }));
}

// Daum 블로그 검색 결과에서 룰 기반 해시태그를 뽑는다.
async function searchBlogTags(
  name: string,
  address: string,
): Promise<string[]> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) return [];

  const region = address.split(/\s+/).slice(0, 2).join(" ");
  const query = region ? `${name} ${region}` : name;
  const url =
    `https://dapi.kakao.com/v2/search/blog?query=${encodeURIComponent(query)}` +
    `&size=10&sort=accuracy`;

  try {
    const res = await fetchWithRetry(url, {
      headers: { Authorization: `KakaoAK ${key}` },
    });
    const data = (await res.json()) as {
      documents?: { title?: string; contents?: string }[];
    };
    if (!data.documents?.length) return [];
    // <b> 등 강조 태그가 들어있어도 룰 매칭에는 큰 영향 없음(텍스트 사이 삽입됨).
    return extractTags(data.documents);
  } catch {
    return [];
  }
}

// 장소 배열에 tags를 병렬로 채움. 실패하면 빈 배열.
export async function enrichWithTags<T extends PlaceResult>(
  places: T[],
): Promise<T[]> {
  if (!isKakaoConfigured()) return places;
  const results = await Promise.all(
    places.map((p) => searchBlogTags(p.name, p.address)),
  );
  return places.map((p, i) => ({ ...p, tags: results[i] }));
}

// 여러 카테고리를 병렬 검색. 일부 실패해도 나머지는 살린다(allSettled).
export async function searchPlaces(
  categories: PlaceCategory[],
  coords: Coords,
  radiusMeters = 5000,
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
    activity: ["클라이밍 스튜디오", "VR 스튜디오"],
    dessert: ["케이크 공방", "수플레 하우스"],
    bookstore: ["동네 서점", "심야 책방"],
    karaoke: ["수퍼스타 코인노래방", "별빛 노래연습장"],
    pc_room: ["피카PC", "라이프 PC카페"],
    board_game: ["밤의 보드게임카페", "주사위 클럽"],
    cinema: ["메가박스 시네마", "동네 상영관"],
    theater: ["소극장 하나", "시민 공연장"],
    comics_cafe: ["만화천국", "고요한 만화방"],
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
