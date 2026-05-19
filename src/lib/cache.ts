// 단순 인메모리 TTL 캐시. 동일 지역/시간대의 외부 API 반복 호출을 막아 비용을 줄인다.
// 좌표는 소수 2자리로 반올림(약 1km) + 10분 버킷으로 키를 만든다.

type Entry<T> = { value: T; expires: number };

const store = new Map<string, Entry<unknown>>();

export function makeGeoKey(prefix: string, lat: number, lon: number): string {
  const rLat = lat.toFixed(2);
  const rLon = lon.toFixed(2);
  const bucket = Math.floor(Date.now() / (10 * 60 * 1000)); // 10분
  return `${prefix}:${rLat}:${rLon}:${bucket}`;
}

export async function withCache<T>(
  key: string,
  ttlMs: number,
  producer: () => Promise<T>,
): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) {
    return hit.value as T;
  }
  const value = await producer();
  store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}
