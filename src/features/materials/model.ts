import { bootstrap } from "../../app/bootstrap";
import type { Material, MaterialDraft, MaterialKind } from "../../shared/contracts/materials";
import type { MaterialVisual } from "../../ui/material";
export const emptyMaterial = (): MaterialDraft => ({
  title: "",
  text: "",
  products: [],
  photoId: null,
  photoOrigin: "product",
  crop: { x: 0.5, y: 0.5, scale: 1 },
  bannerView: "side",
  action: "none",
  targetId: null,
  endDate: null,
});
export const count = (s: string) => [...new Intl.Segmenter("ru", { granularity: "grapheme" }).segment(s)].length;
export function productCount(n: number) {
  const m = n % 100;
  return `${n} ${m >= 11 && m <= 14 ? "товаров" : n % 10 === 1 ? "товар" : n % 10 >= 2 && n % 10 <= 4 ? "товара" : "товаров"}`;
}
export const materialLabel = (m: Pick<Material, "title" | "bannerView" | "kind">) =>
  m.kind === "banners" && m.bannerView === "image" ? "Баннер без текста" : m.title;
export function visual(m: MaterialDraft & { photo?: Material["photo"] }): MaterialVisual {
  const photo = m.photo;
  const src = photo?.original.src ?? "";
  return {
    ...m,
    photo:
      /^(https?:)?\/\//.test(src) || src.startsWith("/seed/")
        ? src
        : src
          ? `${bootstrap?.mediaOrigin ?? ""}${src}`
          : "",
  };
}
export const titleFor = (kind: MaterialKind) => (kind === "collections" ? "Подборки" : "Баннеры");
