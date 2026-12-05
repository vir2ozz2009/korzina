import type { CSSProperties } from "react";
import type { MaterialDraft } from "./contracts/materials";
import type { PhotoProfile } from "./material-photo";
export function pictureGeometry(w: number, h: number, p: PhotoProfile, crop: MaterialDraft["crop"]) {
  const scale = Math.max(w / p.width, h / p.height) * (crop.scale || 1);
  const width = p.width * scale,
    height = p.height * scale;
  return {
    width,
    height,
    left: (w - width) * crop.x,
    top: (h - height) * crop.y,
  };
}
const linear = (n: number) => {
  const v = n / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
export const luminance = (rgb: number[]) => 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function sideText(p: PhotoProfile) {
  const colors = p.edges.map(hexRgb);
  const dark = luminance([41, 41, 41]);
  const darkContrast = Math.min(...colors.map((c) => (luminance(c) + 0.05) / (dark + 0.05)));
  const whiteContrast = Math.min(...colors.map((c) => 1.05 / (luminance(c) + 0.05)));
  return darkContrast >= whiteContrast ? "#292929" : "#ffffff";
}
// Real photo cells conservatively bound the brightest RGB in each region.
// Geometry and adaptation limits follow the approved canvas.
export function shadeFor(p: PhotoProfile, w: number, h: number, crop: MaterialDraft["crop"], copyHeight: number) {
  const g = pictureGeometry(w, h, p, crop);
  const top = h - 12 - copyHeight;
  let alpha = 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const left = g.left + (x * g.width) / 16,
        right = left + g.width / 16,
        cellTop = g.top + (y * g.height) / 16,
        bottom = cellTop + g.height / 16;
      if (right < 12 || left > w - 12 || bottom < top || cellTop > h - 12) continue;
      const rgb = p.cells[y * 16 + x] || [255, 255, 255];
      let low = 0,
        high = 0.62;
      for (let n = 0; n < 12; n++) {
        const mid = (low + high) / 2;
        if (1.05 / (luminance(rgb.map((c) => c * (1 - mid))) + 0.05) >= 4.5) high = mid;
        else low = mid;
      }
      alpha = Math.max(alpha, high);
    }
  return Math.min(0.62, Math.ceil(alpha * 100) / 100 + 0.01);
}

export function bannerStyle(side: boolean, p: PhotoProfile): CSSProperties {
  return {
    background: side ? `linear-gradient(to bottom,${p.edges.join(",")})` : undefined,
    color: side ? sideText(p) : undefined,
  };
}
export function bottomShadeStyle(shade: number, plateau: number, fade: number): CSSProperties {
  return {
    background: `linear-gradient(to top,rgba(0,0,0,${shade}) 0px,rgba(0,0,0,${shade}) ${plateau}px,transparent ${fade}px,transparent 100%)`,
  };
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function titleColor(colors: string[]) {
  const ls = colors.map((c) => luminance(rgb(c)));
  const dark = luminance([41, 41, 41]);
  return Math.min(...ls.map((l) => (l + 0.05) / (dark + 0.05))) >= Math.min(...ls.map((l) => 1.05 / (l + 0.05)))
    ? "#292929"
    : "#ffffff";
}
export function topShade(p: PhotoProfile, w: number, h: number, crop: MaterialDraft["crop"]) {
  const g = pictureGeometry(w, h, p, crop);
  let alpha = 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const left = g.left + (x * g.width) / 16,
        right = left + g.width / 16,
        top = g.top + (y * g.height) / 16,
        bottom = top + g.height / 16;
      if (right < 6 || left > w - 6 || bottom < 0 || top > h / 3) continue;
      const sample = p.cells[y * 16 + x] || [255, 255, 255];
      let low = 0,
        high = 0.62;
      for (let i = 0; i < 12; i++) {
        const mid = (low + high) / 2;
        if (1.05 / (luminance(sample.map((c) => c * (1 - mid))) + 0.05) >= 4.5) high = mid;
        else low = mid;
      }
      alpha = Math.max(alpha, high);
    }
  return Math.min(0.62, Math.ceil(alpha * 100) / 100 + 0.01);
}

export function collectionStyle(uniform: boolean, hasPhoto: boolean, info: PhotoProfile): CSSProperties {
  return {
    background: uniform ? `linear-gradient(to right,${info.top.join(",")})` : undefined,
    color: uniform ? titleColor(info.top) : hasPhoto ? "#ffffff" : "#292929",
  };
}
export function topShadeStyle(alpha: number, plateau: number, fade: number): CSSProperties {
  return {
    background: `linear-gradient(to bottom,rgba(0,0,0,${alpha}) 0px,rgba(0,0,0,${alpha}) ${plateau}px,transparent ${fade}px,transparent 100%)`,
  };
}

export function viewShadeStyle(): CSSProperties {
  return { background: "linear-gradient(transparent 20%,rgba(0,0,0,.6))" };
}
