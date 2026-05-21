// 블로그 텍스트에서 해시태그를 추출하기 위한 룰셋.
// 각 룰: patterns 중 하나라도 글에 매칭되면 그 글에 대해 카운트 +1.
// 부정 문맥("주차가 안 된다")은 잡지 않는다 — 단순 정규식 한계.

export type KeywordRule = {
  tag: string;
  patterns: RegExp[];
};

export const KEYWORD_RULES: KeywordRule[] = [
  {
    tag: "#가성비",
    patterns: [
      /가성비/,
      /저렴/,
      /합리적/,
      /가격이?\s*(좋|착|괜찮|만족)/,
      /가격대\s*(좋|훌륭|만족)/,
    ],
  },
  {
    tag: "#양많음",
    patterns: [/양이?\s*많/, /푸짐/, /배\s*부르/, /배\s*불러/, /배\s*터질/],
  },
  {
    tag: "#분위기",
    patterns: [
      /분위기\s*(좋|괜찮|예쁘|이쁘|아늑)/,
      /무드\s*(좋|있)/,
      /감성\s*(좋|넘치|있)/,
      /아늑/,
      /인테리어\s*(예쁘|이쁘|좋|괜찮)/,
    ],
  },
  {
    tag: "#친절",
    patterns: [
      /친절/,
      /서비스\s*(좋|훌륭|만족)/,
      /응대\s*(좋|친절)/,
      /사장님\s*(친절|좋|친근)/,
    ],
  },
  {
    tag: "#재방문",
    patterns: [/재방문/, /또\s*가/, /다시\s*가/, /다음에\s*또/, /자주\s*가/],
  },
  {
    tag: "#인스타",
    patterns: [
      /인스타/,
      /감성샷/,
      /포토존/,
      /사진\s*(예쁘|이쁘|찍기)/,
      /인생샷/,
    ],
  },
  {
    tag: "#데이트",
    patterns: [/데이트/, /연인/, /기념일/, /커플/],
  },
  {
    tag: "#혼밥",
    patterns: [
      /혼밥/,
      /혼자\s*가/,
      /혼자\s*먹/,
      /1인\s*(테이블|좌석|가능)/,
    ],
  },
  {
    tag: "#가족",
    patterns: [
      /가족.*함께/,
      /가족\s*(외식|모임|동반)/,
      /부모님/,
      /아이\s*(동반|데리고|함께)/,
      /아기\s*(데리고|동반)/,
    ],
  },
  {
    tag: "#반려동물",
    patterns: [
      /반려동물/,
      /애견/,
      /강아지\s*(가능|동반|환영)/,
      /펫\s*(프렌들리|가능|동반)/,
    ],
  },
  {
    tag: "#주차",
    patterns: [
      /주차\s*(가능|편리|쉬움|넓)/,
      /주차장\s*(넓|많|크)/,
      /주차\s*공간\s*(넓|많)/,
    ],
  },
  {
    tag: "#뷰맛집",
    patterns: [
      /뷰\s*(좋|예쁘|이쁘|맛집)/,
      /전망\s*(좋|훌륭)/,
      /야경/,
      /오션뷰/,
      /한강뷰/,
      /시티뷰/,
    ],
  },
  {
    tag: "#디저트",
    patterns: [/디저트/, /케이크/, /빙수/, /마카롱/, /타르트/, /수플레/],
  },
  {
    tag: "#커피맛",
    patterns: [
      /원두/,
      /드립커피/,
      /핸드드립/,
      /스페셜티/,
      /로스팅/,
      /커피\s*(맛있|좋|훌륭)/,
    ],
  },
  {
    tag: "#웨이팅",
    patterns: [/웨이팅/, /줄\s*서/, /대기\s*(길|많)/, /기다려야/],
  },
  {
    tag: "#조용함",
    patterns: [/조용/, /한적/, /차분/, /고즈넉/],
  },
];

// 룰을 글 배열에 적용해 임계값(threshold) 이상 등장한 태그를 카운트 내림차순으로 반환.
// max 개수로 잘라서 카드 노이즈를 막는다.
export function extractTags(
  docs: { title?: string; contents?: string }[],
  options: { threshold?: number; max?: number } = {},
): string[] {
  const { threshold = 2, max = 4 } = options;
  const counts: Record<string, number> = {};

  for (const doc of docs) {
    const text = `${doc.title ?? ""} ${doc.contents ?? ""}`;
    for (const rule of KEYWORD_RULES) {
      if (rule.patterns.some((p) => p.test(text))) {
        counts[rule.tag] = (counts[rule.tag] ?? 0) + 1;
      }
    }
  }

  return Object.entries(counts)
    .filter(([, count]) => count >= threshold)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([tag]) => tag);
}
