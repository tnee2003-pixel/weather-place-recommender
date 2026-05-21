"use client";

import { useState } from "react";
import type { PlaceGroup, RecommendResponse } from "@/lib/types";
import { getWeatherTheme } from "@/lib/weatherTheme";

const GROUPS: { key: PlaceGroup; label: string }[] = [
  { key: "food", label: "🍽 식당" },
  { key: "cafe", label: "☕ 카페·디저트" },
  { key: "culture", label: "🎨 문화·전시" },
  { key: "shopping", label: "🛍 쇼핑" },
  { key: "nature", label: "🌳 자연·산책" },
  { key: "activity", label: "🎢 액티비티" },
];

type Status = "idle" | "locating" | "loading" | "done" | "error";

export default function Home() {
  const [groups, setGroups] = useState<PlaceGroup[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [city, setCity] = useState("");

  function toggleGroup(k: PlaceGroup) {
    setGroups((prev) =>
      prev.includes(k) ? prev.filter((g) => g !== k) : [...prev, k],
    );
  }

  async function recommend(lat: number, lon: number) {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lon, groups }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "추천을 가져오지 못했습니다.");
        setStatus("error");
        return;
      }
      setResult(data as RecommendResponse);
      setStatus("done");
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
      setStatus("error");
    }
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setError("이 브라우저는 위치 기능을 지원하지 않습니다. 도시명을 입력해 주세요.");
      setStatus("error");
      return;
    }
    setStatus("locating");
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => recommend(pos.coords.latitude, pos.coords.longitude),
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? "위치 권한이 거부되었습니다. 아래에 도시명을 입력해 주세요."
            : "위치를 가져오지 못했습니다. 도시명을 입력해 주세요.";
        setError(msg);
        setStatus("error");
      },
      { timeout: 8000 },
    );
  }

  async function useCity() {
    const name = city.trim();
    if (!name) return;
    setStatus("locating");
    setError(null);
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          name,
        )}&count=1&language=ko&format=json`,
      );
      const data = await res.json();
      const hit = data?.results?.[0];
      if (!hit) {
        setError(`'${name}' 위치를 찾지 못했습니다. 다른 이름으로 시도해 주세요.`);
        setStatus("error");
        return;
      }
      await recommend(hit.latitude, hit.longitude);
    } catch {
      setError("위치 검색에 실패했습니다. 다시 시도해 주세요.");
      setStatus("error");
    }
  }

  const busy = status === "locating" || status === "loading";

  return (
    <main className="w-full px-5 py-10 sm:px-8 lg:px-12">
      <h1 className="text-2xl font-bold sm:text-3xl">
        오늘 날씨엔, 여기 어때요?
      </h1>
      <p className="mt-2 text-sm text-gray-500">
        실시간 날씨와 미세먼지를 고려해 주변 장소를 추천합니다.
      </p>

      <section className="mt-8">
        <p className="mb-3 text-sm font-medium">
          어떤 곳을 찾으세요? (복수 선택 가능, 미선택 시 전체)
        </p>
        <div className="flex flex-wrap gap-2">
          {GROUPS.map((g) => {
            const active = groups.includes(g.key);
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => toggleGroup(g.key)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-8 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={useMyLocation}
          disabled={busy}
          className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {status === "locating"
            ? "위치 확인 중…"
            : status === "loading"
              ? "추천 생성 중…"
              : "내 위치로 추천받기"}
        </button>
        <div className="flex flex-1 gap-2">
          <input
            value={city}
            onChange={(ev) => setCity(ev.target.value)}
            onKeyDown={(ev) => ev.key === "Enter" && useCity()}
            placeholder="또는 도시명 입력 (예: 서울, Busan)"
            className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-sm"
          />
          <button
            type="button"
            onClick={useCity}
            disabled={busy || !city.trim()}
            className="rounded-lg border border-gray-300 px-4 py-3 text-sm font-medium disabled:opacity-50"
          >
            검색
          </button>
        </div>
      </section>

      {error && (
        <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {status === "done" && result && (() => {
        const theme = getWeatherTheme(result.weather);
        return (
        <section className="mt-8">
          <div
            className={`rounded-2xl p-6 shadow-sm ${theme.background} ${theme.text}`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={`text-xs uppercase tracking-wider ${theme.subtext}`}>
                  현재 날씨
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-4xl font-semibold leading-none">
                    {Math.round(result.weather.temperature)}°
                  </span>
                  <span className="text-base font-medium">
                    {result.weather.summary}
                  </span>
                </div>
                <p className={`mt-2 text-sm ${theme.subtext}`}>
                  체감 {Math.round(result.weather.apparentTemperature)}°
                  {result.weather.pm10 != null && (
                    <> · 미세먼지 {Math.round(result.weather.pm10)}㎍/㎥</>
                  )}
                </p>
              </div>
              <span className="text-5xl leading-none">{theme.icon}</span>
            </div>
            {result.usedMockPlaces && (
              <span className="mt-4 inline-block rounded bg-white/80 px-2 py-0.5 text-xs font-medium text-amber-800">
                mock 장소 데이터 (Kakao 키 미설정)
              </span>
            )}
          </div>

          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.places.map((p) => (
              <li key={p.id}>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 transition hover:border-blue-400 hover:shadow-md"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-gray-100">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(ev) => {
                          ev.currentTarget.style.display = "none";
                        }}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-4xl text-gray-400">
                        📍
                      </div>
                    )}
                    <span className="absolute right-2 top-2 rounded-lg bg-blue-600/90 px-2 py-1 text-xs font-medium text-white shadow-sm">
                      {Math.round(p.score * 100)}점
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-3">
                    <p className="truncate font-semibold">{p.name}</p>
                    {p.categoryDetail && (
                      <p className="mt-0.5 truncate text-[11px] text-gray-400">
                        {p.categoryDetail
                          .split(">")
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .slice(1)
                          .join(" › ") || p.categoryDetail}
                      </p>
                    )}
                    <p className="mt-1 truncate text-xs text-gray-500">
                      {p.address}
                    </p>
                    <p className="mt-2 text-xs text-amber-600">
                      ★ {p.rating.toFixed(1)}
                    </p>
                    <p className="mt-2 line-clamp-2 text-sm text-blue-700">
                      {p.reason}
                    </p>
                    {p.tags && p.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {p.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </section>
        );
      })()}
    </main>
  );
}
