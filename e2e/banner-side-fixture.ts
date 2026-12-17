import { fileURLToPath } from "node:url";
import { type Material, materialDraft } from "../src/shared/contracts/materials";
import type { Page } from "./test";

export const sidePhotos = [
  { id: "e3816e44-e36b-4382-b070-ce1111564289", title: "Круассан", width: 800, height: 800 },
  { id: "a9b44c7f-3948-41ca-b294-84e5a9f0e717", title: "Вертикальное фото", width: 800, height: 1200 },
  { id: "fd472251-8d6b-4437-93d5-12658958e696", title: "Молоко", width: 800, height: 800 },
];
export function sideBanner(p = sidePhotos[0]): Material {
  const src = `/seed/banner-side/${p.id}.webp`;
  return {
    ...materialDraft.parse({ title: p.title, text: "Для вашего утра", photoId: p.id }),
    id: p.id,
    titleColor: null,
    textColor: null,
    kind: "banners",
    version: 0,
    published: true,
    expired: false,
    expiresAt: null,
    targetName: "",
    status: "Показывается",
    productCount: 0,
    photo: { width: p.width, height: p.height, src, srcSet: "", original: { src } },
    resolvedPhotoId: p.id,
  };
}
const document = { hasMaterials: true, catalogVersion: 1, count: 0, categories: [], brands: [], items: [], next: null };
const offers = { catalogVersion: 1, currency: "VND", hideOutOfStock: false, items: [] };
const home = (banners: Material[]) => ({ banners, collections: [], next: null, serverNow: Date.now() });
export async function sideHome(page: Page, rows: () => Material[]) {
  await page.route("**/seed/banner-side/*.webp", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop();
    return route.fulfill({
      path: fileURLToPath(new URL(`./fixtures/banner-side/${name}`, import.meta.url)),
      contentType: "image/webp",
    });
  });
  await page.route(/\/api\/catalog\/document(?:\?|$)/, (route) => route.fulfill({ json: document }));
  await page.route(/\/api\/materials\/home(?:\?|$)/, (route) => route.fulfill({ json: home(rows()) }));
}
export async function sideEditor(page: Page, siblings: Material[] = []) {
  let saved = sideBanner(sidePhotos[1]);
  await sideHome(page, () => [saved, ...siblings]);
  const shop = {
    id: "fixture",
    slug: "test2",
    name: "Учебный магазин",
    timeZone: "Asia/Ho_Chi_Minh",
    permissions: ["catalog"],
  };
  await page.route(/\/api\/seller\/cabinet(?:\?|$)/, (route) => {
    const current = { ...shop, storefrontUrl: new URL("/?shop=test2", route.request().url()).href };
    return route.fulfill({ json: { telegramId: "fixture", current, shops: [current] } });
  });
  await page.route(/\/api\/seller\/catalog\/access(?:\?|$)/, (route) =>
    route.fulfill({ json: { currency: "VND", canWrite: true } }),
  );
  await page.route(/\/api\/seller\/materials\//, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith("/home")) return route.fulfill({ json: home([saved, ...siblings]) });
    if (pathname.endsWith("/products")) return route.fulfill({ json: [] });
    if (pathname.includes("/links/")) return route.fulfill({ json: { links: [], linksVersion: "[]" } });
    if (route.request().method() === "POST") {
      const input = route.request().postDataJSON();
      if (pathname.endsWith("/preview")) {
        const material = { ...saved, ...input.draft };
        return route.fulfill({
          json: {
            material,
            home: home([material, ...siblings]),
            catalog: { ...document, offers },
            products: { ...document, offers },
          },
        });
      }
      saved = { ...saved, ...materialDraft.parse(input), version: saved.version + 1 };
      return route.fulfill({ json: saved });
    }
    return route.fulfill({
      json: pathname.endsWith("/banners") ? { items: [saved], next: null, orderVersion: 0 } : saved,
    });
  });
  return { saved: () => saved, url: `/seller/banners/${saved.id}?shop=test2&store=test2` };
}
