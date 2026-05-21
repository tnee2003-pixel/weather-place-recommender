// 날씨 상태(WMO 코드 + 주야)에 맞춘 표시 테마. 패널 배경 그라데이션과
// 텍스트/서브텍스트 대비 색을 한 곳에서 결정해 다크모드에서도 일관되게 보이게 한다.

import type { WeatherSnapshot } from "./types";

export type WeatherTheme = {
  // Tailwind 클래스 문자열 (그라데이션은 from/via/to 조합)
  background: string;
  text: string; // 메인 텍스트
  subtext: string; // 부가 정보 텍스트
  icon: string; // 이모지 아이콘
};

export function getWeatherTheme(w: WeatherSnapshot): WeatherTheme {
  const code = w.weatherCode;

  // 야간은 코드와 무관하게 어두운 톤으로 통일
  if (!w.isDay) {
    return {
      background: "bg-gradient-to-br from-indigo-900 via-slate-900 to-slate-800",
      text: "text-white",
      subtext: "text-slate-200",
      icon: code >= 51 ? "🌧" : code >= 71 ? "🌨" : "🌙",
    };
  }

  // 뇌우
  if (code >= 95) {
    return {
      background: "bg-gradient-to-br from-slate-700 via-indigo-800 to-slate-900",
      text: "text-white",
      subtext: "text-slate-200",
      icon: "⛈",
    };
  }

  // 눈
  if (code >= 71 && code <= 77) {
    return {
      background: "bg-gradient-to-br from-sky-100 via-blue-200 to-slate-300",
      text: "text-slate-900",
      subtext: "text-slate-700",
      icon: "❄️",
    };
  }

  // 비·소나기
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      background: "bg-gradient-to-br from-slate-500 via-slate-600 to-slate-700",
      text: "text-white",
      subtext: "text-slate-200",
      icon: "🌧",
    };
  }

  // 안개
  if (code >= 45 && code <= 48) {
    return {
      background: "bg-gradient-to-br from-slate-300 via-slate-400 to-slate-500",
      text: "text-slate-900",
      subtext: "text-slate-700",
      icon: "🌫",
    };
  }

  // 구름 조금~흐림
  if (code >= 1 && code <= 3) {
    return {
      background: "bg-gradient-to-br from-sky-200 via-slate-300 to-slate-400",
      text: "text-slate-900",
      subtext: "text-slate-700",
      icon: code === 1 ? "🌤" : code === 2 ? "⛅" : "☁️",
    };
  }

  // 맑음 (기본)
  return {
    background: "bg-gradient-to-br from-amber-200 via-orange-300 to-sky-400",
    text: "text-slate-900",
    subtext: "text-slate-800",
    icon: "☀️",
  };
}
