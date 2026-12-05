import type { CSSProperties } from "react";
import type { BannerBackground } from "./contracts/materials";
import { THEME_PRESETS } from "./theme-presets";

const soft = (id: string) => THEME_PRESETS.find((p) => p.id === id)?.vars["--primary-soft"] ?? "var(--card)";
export const bannerBackgrounds: { id: BannerBackground; label: string; color: string }[] = [
  { id: "white", label: "белый", color: "var(--card)" },
  { id: "rose", label: "розовый", color: soft("raspberry") },
  { id: "peach", label: "персиковый", color: soft("orange") },
  { id: "mint", label: "мятный", color: soft("herb") },
  { id: "lilac", label: "сиреневый", color: soft("berry") },
  { id: "blue", label: "голубой", color: soft("sea") },
  { id: "sand", label: "бежевый", color: soft("chocolate") },
  { id: "dark", label: "тёмный", color: "var(--inverse)" },
];
export function bannerBackgroundOf(id: unknown) {
  return bannerBackgrounds.find((p) => p.id === id) ?? bannerBackgrounds[0];
}
export function bannerBackgroundStyle(id: unknown): CSSProperties {
  const choice = bannerBackgroundOf(id);
  return {
    background: choice.color,
    color: choice.id === "dark" ? "var(--inverse-foreground)" : "var(--foreground)",
  };
}
