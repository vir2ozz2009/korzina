import type { CSSProperties } from "react";

// User-selected material colors are data, separate from the application theme.
export const defaultMaterialTextColor = "#292929";
export const materialTextStyle = (color: string | null | undefined): CSSProperties => ({ color: color ?? undefined });
export const materialSwatchStyle = (color: string): CSSProperties => ({ background: color });
export const materialHueStyle = (hue: number): CSSProperties => ({ backgroundColor: `hsl(${hue} 100% 50%)` });
export function computedMaterialColor(node: Element) {
  const rgb = getComputedStyle(node).color.match(/\d+/g)?.slice(0, 3);
  return rgb?.length === 3
    ? `#${rgb.map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`.toUpperCase()
    : defaultMaterialTextColor;
}
