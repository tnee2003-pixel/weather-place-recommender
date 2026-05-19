// Open-Meteo 연동: 현재 날씨 + 대기질을 병렬 호출해 하나의 스냅샷으로 합친다.
// API 키가 필요 없는 무료 엔드포인트.

import { fetchWithRetry } from "./fetchWithRetry";
import type { Coords, TimeOfDay, WeatherSnapshot } from "./types";

type ForecastResponse = {
  current?: {
    temperature_2m: number;
    apparent_temperature: number;
    precipitation: number;
    is_day: number;
    weather_code: number;
    wind_speed_10m: number;
  };
};

type AirQualityResponse = {
  current?: {
    pm10: number | null;
    pm2_5: number | null;
  };
};

// WMO weather code → 한국어 요약
function describeWeather(code: number): string {
  if (code === 0) return "맑음";
  if (code <= 3) return "구름 조금";
  if (code <= 48) return "안개";
  if (code <= 67) return "비";
  if (code <= 77) return "눈";
  if (code <= 82) return "소나기";
  if (code <= 99) return "뇌우";
  return "흐림";
}

export function resolveTimeOfDay(date = new Date()): TimeOfDay {
  const h = date.getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 21) return "evening";
  return "night";
}

export async function getWeather(coords: Coords): Promise<WeatherSnapshot> {
  const { lat, lon } = coords;

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,precipitation,is_day,weather_code,wind_speed_10m` +
    `&timezone=auto`;

  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=pm10,pm2_5&timezone=auto`;

  // 두 호출은 서로 의존하지 않으므로 병렬 처리.
  // 대기질은 보조 정보라 실패해도 전체를 막지 않는다(allSettled).
  const [forecastRes, airSettled] = await Promise.all([
    fetchWithRetry(forecastUrl),
    Promise.allSettled([fetchWithRetry(airUrl)]),
  ]);

  const forecast = (await forecastRes.json()) as ForecastResponse;
  if (!forecast.current) {
    throw new Error("날씨 데이터를 해석할 수 없습니다");
  }

  let pm10: number | null = null;
  let pm25: number | null = null;
  const airResult = airSettled[0];
  if (airResult.status === "fulfilled") {
    const air = (await airResult.value.json()) as AirQualityResponse;
    pm10 = air.current?.pm10 ?? null;
    pm25 = air.current?.pm2_5 ?? null;
  }

  const c = forecast.current;
  return {
    temperature: c.temperature_2m,
    apparentTemperature: c.apparent_temperature,
    precipitation: c.precipitation,
    isDay: c.is_day === 1,
    weatherCode: c.weather_code,
    windSpeed: c.wind_speed_10m,
    pm10,
    pm25,
    summary: describeWeather(c.weather_code),
  };
}
