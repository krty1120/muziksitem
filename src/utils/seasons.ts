import { SeasonKey, TrackMood } from "../types";
import heroSpring from "../assets/images/hero_spring_studio_1796471469536.jpg";
import heroSummer from "../assets/images/hero_summer_beach_1796472731124.jpg";
import heroAutumn from "../assets/images/hero_autumn_studio_1796471468103.jpg";
import heroWinter from "../assets/images/hero_winter_studio_1796471467183.jpg";

export interface SeasonTheme {
  key: SeasonKey;
  label: string;
  sceneTag: string;
  title: string;
  subtitle: string;
  heroImage: string;
  recommendedMood: TrackMood;
}

export const SEASON_THEMES: Record<SeasonKey, SeasonTheme> = {
  spring: {
    key: "spring",
    label: "İlkbahar",
    sceneTag: "Çiçekler",
    title: "İlkbaharda açan çiçekler ve taze melodiler.",
    subtitle:
      "Çiçeklerin açtığı serin bahar akşamlarına eşlik eden sakin akustik, indie ve ferah tınılar.",
    heroImage: heroSpring,
    recommendedMood: "Sakin",
  },
  summer: {
    key: "summer",
    label: "Yaz",
    sceneTag: "Sahil",
    title: "Yaz gecesi, sahil esintisi ve yüksek ritim.",
    subtitle:
      "Sahil kıyısında sıcak yaz akşamlarına ve gece yolculuklarına yakışan enerjik akışlar.",
    heroImage: heroSummer,
    recommendedMood: "Enerjik",
  },
  autumn: {
    key: "autumn",
    label: "Sonbahar",
    sceneTag: "Dökülen Yapraklar",
    title: "Dökülen yapraklar, yağmur ve siyah plak.",
    subtitle:
      "Dökülen sonbahar yapraklarının derin melankolisine uygun rock, akustik ve analog dokular.",
    heroImage: heroAutumn,
    recommendedMood: "Melankolik",
  },
  winter: {
    key: "winter",
    label: "Kış",
    sceneTag: "Kar Parçaları",
    title: "Dışarıda kar parçaları, içeride sıcak kahve.",
    subtitle:
      "Kış akşamlarında kar yağışını izlerken odaklanmanı ve dinlenmeni derinleştiren stüdyo sesleri.",
    heroImage: heroWinter,
    recommendedMood: "Odaklanma",
  },
};

export function detectCurrentSeason(date = new Date()): SeasonKey {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  if (month >= 8 && month <= 10) return "autumn";
  return "winter";
}

export function formatTurkishDate(date = new Date()): string {
  return date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function getTurkishDateParts(date = new Date()): {
  day: string;
  monthYear: string;
  weekday: string;
  fullDate: string;
} {
  const day = String(date.getDate()).padStart(2, "0");
  const monthYear = date.toLocaleDateString("tr-TR", {
    month: "long",
    year: "numeric",
  });
  const weekday = date.toLocaleDateString("tr-TR", { weekday: "long" });
  const fullDate = formatTurkishDate(date);
  return { day, monthYear, weekday, fullDate };
}
