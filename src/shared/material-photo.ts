export type PhotoProfile = {
  width: number;
  height: number;
  edges: string[];
  top: string[];
  deviation: number;
  cells: number[][];
};
export function analyzeMaterialPixels(width: number, height: number, pixels: Uint8ClampedArray): PhotoProfile {
  const hex = (rgb: number[]) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
  const sums = Array.from({ length: 8 }, () => [0, 0, 0]);
  const topSums = Array.from({ length: 8 }, () => [0, 0, 0]);
  const counts = Array(8).fill(0) as number[],
    topCounts = [...counts];
  const cells = Array.from({ length: 256 }, () => [0, 0, 0]);
  const moments = [0, 0, 0],
    squares = [0, 0, 0];
  let total = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const rgb = [0, 1, 2].map(
        (c) => (pixels[offset + c] * pixels[offset + 3]) / 255 + 255 * (1 - pixels[offset + 3] / 255),
      );
      const cell = Math.min(15, Math.floor((y / height) * 16)) * 16 + Math.min(15, Math.floor((x / width) * 16));
      for (let c = 0; c < 3; c++) cells[cell][c] = Math.max(cells[cell][c], Math.ceil(rgb[c]));
      if (x < Math.max(1, width * 0.04)) {
        const band = Math.min(7, Math.floor((y / height) * 8));
        counts[band]++;
        for (let c = 0; c < 3; c++) sums[band][c] += rgb[c];
      }
      if (y < Math.max(1, height * 0.04)) {
        const band = Math.min(7, Math.floor((x / width) * 8));
        topCounts[band]++;
        total++;
        for (let c = 0; c < 3; c++) {
          topSums[band][c] += rgb[c];
          moments[c] += rgb[c];
          squares[c] += rgb[c] ** 2;
        }
      }
    }
  return {
    width,
    height,
    edges: sums.map((sum, i) => hex(sum.map((n) => n / (counts[i] || 1)))),
    top: topSums.map((sum, i) => hex(sum.map((n) => n / (topCounts[i] || 1)))),
    deviation: Math.max(...moments.map((sum, c) => Math.sqrt(Math.max(0, squares[c] / total - (sum / total) ** 2)))),
    cells,
  };
}
export function materialProfile(image: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 256 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Не удалось прочитать фото");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return {
    ...analyzeMaterialPixels(canvas.width, canvas.height, ctx.getImageData(0, 0, canvas.width, canvas.height).data),
    width,
    height,
  };
}

export const defaultMaterialProfile: PhotoProfile = {
  width: 800,
  height: 800,
  edges: Array(8).fill("#ffffff"),
  top: Array(8).fill("#ffffff"),
  deviation: 255,
  cells: Array.from({ length: 256 }, () => [255, 255, 255]),
};
