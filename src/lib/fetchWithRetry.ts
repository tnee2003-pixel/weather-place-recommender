// 외부 API 공통: 타임아웃 + 1회 재시도. 네트워크 의존이 큰 서비스라 한 곳에서 관리한다.

export class ExternalApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ExternalApiError";
  }
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  { timeoutMs = 5000, retries = 1 }: { timeoutMs?: number; retries?: number } = {},
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);

      // 429/5xx 는 재시도 가치가 있음. 4xx(429 제외)는 즉시 실패.
      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          await delay(300 * (attempt + 1));
          continue;
        }
        throw new ExternalApiError(
          `요청이 거부되었습니다 (HTTP ${res.status})`,
          res.status,
        );
      }
      if (!res.ok) {
        throw new ExternalApiError(
          `외부 API 오류 (HTTP ${res.status})`,
          res.status,
        );
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (err instanceof ExternalApiError) throw err;
      // AbortError(타임아웃) 또는 네트워크 오류 → 재시도
      if (attempt < retries) {
        await delay(300 * (attempt + 1));
        continue;
      }
    }
  }

  if (lastError instanceof Error && lastError.name === "AbortError") {
    throw new ExternalApiError("외부 API 응답 시간이 초과되었습니다");
  }
  throw new ExternalApiError("외부 API 연결에 실패했습니다");
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
