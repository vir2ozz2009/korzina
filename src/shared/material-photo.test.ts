import { expect, it } from "vitest";
import { bannerStyle, collectionStyle, luminance, shadeFor, topShade } from "./material-art";
import { analyzeMaterialPixels } from "./material-photo";
import { bannerTextFits } from "./material-text";

it("ДО-03/05б: реальные пиксели определяют однородность, фон и минимальное затемнение", () => {
  const pixels = new Uint8ClampedArray(64 * 64 * 4).fill(255),
    white = analyzeMaterialPixels(64, 64, pixels);
  expect(white.deviation).toBe(0);
  expect(white.edges).toEqual(Array(8).fill("#ffffff"));
  const crop = { x: 0.5, y: 0.5, scale: 1 };
  const contrast = (alpha: number) => 1.05 / (luminance([255, 255, 255].map((c) => c * (1 - alpha))) + 0.05);
  expect(contrast(shadeFor(white, 311, 160, crop, 64))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(topShade(white, 104, 139, crop))).toBeGreaterThanOrEqual(4.5);
  expect(bannerStyle(true, white).color).toBe("#292929");
  expect(collectionStyle(true, true, white).color).toBe("#292929");
  for (let y = 0; y < 64; y++)
    for (let x = 32; x < 64; x++) for (let c = 0; c < 3; c++) pixels[(y * 64 + x) * 4 + c] = 0;
  expect(analyzeMaterialPixels(64, 64, pixels).deviation).toBeGreaterThan(18);
});
it("ДО-02: сервер проверяет узкий кадр, а не доверяет флагу клиента", () => {
  const base = {
    title: "Молоко к завтраку",
    text: "Свежие продукты для вашего утра",
    photoId: "photo",
    bannerView: "side" as const,
  };
  expect(bannerTextFits(base)).toBe(true);
  expect(bannerTextFits({ ...base, title: "Ш".repeat(30), text: "Ш".repeat(60) })).toBe(false);
  expect(bannerTextFits({ ...base, bannerView: "full", title: "Ш".repeat(30), text: "Ш".repeat(60) })).toBe(false);
  expect(bannerTextFits({ ...base, bannerView: "image" })).toBe(true);
});
