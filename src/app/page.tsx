"use client";

import { useState } from "react";
import type { EmotionKeyword, RecommendResponse } from "@/lib/types";

const EMOTIONS: { key: EmotionKeyword; label: string }[] = [
  { key: "healing", label: "힐링·차분" },
  { key: "lively", label: "활기·신남" },
  { key: "aesthetic", label: "감성·분위기" },
  { key: "focus", label: "집중·생산성" },
  { key: "cozy", label: "위로·아늑" },
];

type Status = "idle" | "locating" | "loading" | "done" | "error";

export default function Home() {
  const [emotions, setEmotions] = useState<EmotionKeyword[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [city, setCity] = useState("");

  function toggleEmotion(k: EmotionKeyword) {
    setEmotions((prev) =>
      prev.includes(k) ? prev.filter((e) => e !== k) : [...prev, k],
    );
  }

  async function recommend(lat: number, lon: number) {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lon, emotions }),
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
    <main className="mx-auto w-full max-w-3xl px-5 py-10">
      <h1 className="text-2xl font-bold sm:text-3xl">
        오늘 날씨엔, 여기 어때요?
      </h1>
      <p className="mt-2 text-sm text-gray-500">
        실시간 날씨 · 미세먼지 · 감정 키워드를 함께 고려해 주변 장소를 추천합니다.
      </p>

      <section className="mt-8">
        <p className="mb-3 text-sm font-medium">
          기분/원하는 분위기 (복수 선택 가능)
        </p>
        <div className="flex flex-wrap gap-2">
          {EMOTIONS.map((e) => {
            const active = emotions.includes(e.key);
            return (
              <button
                key={e.key}
                type="button"
                onClick={() => toggleEmotion(e.key)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                }`}
              >
                {e.label}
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

      {status === "done" && result && (
        <section className="mt-8">
          <div className="rounded-xl bg-gray-50 p-4 text-sm">
            <span className="font-medium">현재 날씨</span> ·{" "}
            {result.weather.summary}, {Math.round(result.weather.temperature)}°C
            (체감 {Math.round(result.weather.apparentTemperature)}°C)
            {result.weather.pm10 != null && (
              <> · 미세먼지 {Math.round(result.weather.pm10)}㎍/㎥</>
            )}
            {result.usedMockPlaces && (
              <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                mock 장소 데이터 (Kakao 키 미설정)
              </span>
            )}
          </div>

          <ul className="mt-4 flex flex-col gap-3">
            {result.places.map((p) => (
              <li key={p.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold hover:underline"
                    >
                      {p.name}
                    </a>
                    <p className="mt-1 text-xs text-gray-500">{p.address}</p>
                    <p className="mt-2 text-sm text-blue-700">{p.reason}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
                    {Math.round(p.score * 100)}점
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
