import { expect, type Page } from "./test";

export async function loadedPhotos(page: Page, names: Set<string>) {
  let checked = 0;
  for (const row of await page.locator("[data-product-name]").all()) {
    const name = await row.getAttribute("data-product-name");
    const frame = row.locator("[data-product-photo]").first();
    if (!name || !names.has(name)) continue;
    // Cart rows use display:contents: check their visible children as well.
    if (!(await row.isVisible()) && !(await row.locator(":scope > :visible").count())) continue;
    await expect(frame, `У ${name} обязательно есть место для фото`).toBeVisible();
    const image = row.locator("[data-product-photo] img").first();
    await frame.scrollIntoViewIfNeeded();
    await expect(image, `У ${name} есть исходное фото: значок «нет фото» недопустим`).toBeVisible();
    await expect
      .poll(
        () => image.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0),
        { message: `Фото ${name} загрузилось` },
      )
      .toBe(true);
    checked++;
  }
  for (const frame of await page.locator("[data-product-photo][data-photo-source]").all()) {
    if (!(await frame.isVisible())) continue;
    await frame.scrollIntoViewIfNeeded();
    const image = frame.locator("img");
    await expect(image, `Фото ${await frame.getAttribute("data-photo-source")} не заменено заглушкой`).toHaveCount(1);
    await expect
      .poll(() =>
        image.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0),
      )
      .toBe(true);
    checked++;
  }
  return checked;
}
