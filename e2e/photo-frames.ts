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

export async function expectCategoryFrames(rail: Locator) {
  await expect(rail.locator(".category-card").first()).toBeVisible();
  const boxes = await rail.evaluate((element) => {
    const rail = element.getBoundingClientRect();
    return [...element.querySelectorAll(".category-card")].map((card) => {
      const rect = card.getBoundingClientRect();
      const photo = card.querySelector(".category-photo")?.getBoundingClientRect();
      const name = card.querySelector(".category-name");
      return {
        width: rect.width,
        y: rect.y,
        expected: (rail.width - 32) / 4.4,
        photo: photo && { width: photo.width, height: photo.height },
        nameHeight: name?.getBoundingClientRect().height,
      };
    });
  });
  for (const box of boxes) {
    expect(Math.abs(box.width - box.expected)).toBeLessThan(1);
    expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1);
    expect(box.photo).toBeDefined();
    expect(Math.abs((box.photo?.width ?? 0) - (box.photo?.height ?? 1))).toBeLessThan(1);
    expect(box.nameHeight).toBeLessThanOrEqual(34);
  }
  if (boxes.length > 4) expect(await rail.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
}
