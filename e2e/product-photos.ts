import { expect, type Page } from "./test";

export async function loadedPhotos(page: Page, names: Set<string>) {
  // Inspect all rendered rows together: each photo is checked without one CDP
  // round trip per property. Scroll only images that still need lazy loading.
  const snapshot = await page.locator("[data-product-photo]").evaluateAll(
    (frames, knownNames) => {
      const visible = (el: Element) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== "hidden";
      };
      const known = new Set(knownNames);
      const required = new Set<Element>();
      const issues: string[] = [];
      for (const row of document.querySelectorAll("[data-product-name]")) {
        const name = row.getAttribute("data-product-name") ?? "";
        if (!known.has(name) || (!visible(row) && ![...row.children].some(visible))) continue;
        const frame = row.querySelector("[data-product-photo]");
        if (!frame || !visible(frame)) issues.push(`${name}: нет места для фото`);
        else required.add(frame);
      }
      const photos: { index: number; name: string; loaded: boolean }[] = [];
      frames.forEach((frame, index) => {
        if (!required.has(frame) && !(frame.hasAttribute("data-photo-source") && visible(frame))) return;
        const name = frame.closest("[data-product-name]")?.getAttribute("data-product-name") ?? "Фото товара";
        const image = frame.querySelector("img");
        if (!image || !visible(image)) issues.push(`${name}: исходное фото заменено значком «нет фото»`);
        else photos.push({ index, name, loaded: image.complete && image.naturalWidth > 0 });
      });
      return { issues, photos };
    },
    [...names],
  );
  expect(snapshot.issues, "У каждого товара с фото есть видимое исходное изображение").toEqual([]);
  const pending = snapshot.photos.filter((photo) => !photo.loaded);
  for (const photo of pending) await page.locator("[data-product-photo]").nth(photo.index).scrollIntoViewIfNeeded();
  if (pending.length)
    await expect
      .poll(
        () =>
          page.locator("[data-product-photo]").evaluateAll(
            (frames, photos) =>
              photos
                .filter(({ index }) => {
                  const image = frames[index]?.querySelector("img");
                  return !image?.complete || !image.naturalWidth;
                })
                .map(({ name }) => name),
            pending,
          ),
        { message: "Все фото загрузились" },
      )
      .toEqual([]);
  return snapshot.photos.length;
}
