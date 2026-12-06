import { expect, type Locator } from "@playwright/test";

export async function expectSquarePhotos(frames: Locator) {
  await expect(frames.first()).toBeVisible();
  const photos = await frames.evaluateAll((frames) =>
    frames.map((frame) => {
      const { width, height } = frame.getBoundingClientRect();
      const image = frame.querySelector("img");
      return {
        width,
        height,
        image: image
          ? { fit: getComputedStyle(image).objectFit, width: image.clientWidth, height: image.clientHeight }
          : null,
      };
    }),
  );
  for (const { width, height, image } of photos) {
    expect(Math.abs(width - height), "Рамка фото товара 1:1").toBeLessThan(1);
    if (image) {
      expect(image.fit, "Фото заполняет рамку с сохранением пропорций").toBe("cover");
      expect(Math.abs(image.width - width), "Фото заполняет рамку по ширине").toBeLessThan(1);
      expect(Math.abs(image.height - height), "Фото заполняет рамку по высоте").toBeLessThan(1);
    }
  }
}

export async function expectCategoryCards(rail: Locator) {
  await expect(rail.locator("[data-category-card]").first()).toBeVisible();
  const cards = await rail.evaluate((element) => {
    const card = (element.getBoundingClientRect().width + 8) / 3.6 - 8;
    return Array.from(element.querySelectorAll("[data-category-card]")).map((tile) => {
      const [frame, title] = Array.from(tile.children).map((child) => child.getBoundingClientRect());
      const photo = tile.querySelector("[data-category-photo]");
      return {
        card,
        width: tile.getBoundingClientRect().width,
        frame: { width: frame.width, height: frame.height, bottom: frame.bottom },
        titleTop: title.top,
        fit: photo && getComputedStyle(photo).objectFit,
      };
    });
  });
  for (const { card, width, frame, titleTop, fit } of cards) {
    expect(Math.abs(width - card), "Одинаковая ширина карточки категории").toBeLessThan(1);
    expect(Math.abs(frame.width - frame.height), "Квадратное фото категории").toBeLessThan(1);
    expect(titleTop, "Название под фото").toBeGreaterThanOrEqual(frame.bottom);
    if (fit) expect(fit).toBe("contain");
  }
}
