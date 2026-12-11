import { expect, type Locator, type Page } from "./test";

async function loadedPhoto(frame: Locator, name: string) {
  const image = frame.locator("img");
  await expect(image, `${name}: исходное фото не заменено значком «нет фото»`).toBeVisible();
  const loaded = () =>
    image.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0);
  if (await loaded()) return;
  // Only unloaded lazy photos need scrolling; loaded photos are still asserted.
  await frame.scrollIntoViewIfNeeded();
  await expect.poll(loaded, { message: `Фото ${name} загрузилось` }).toBe(true);
}

export async function loadedPhotos(page: Page, names: Set<string>) {
  let checked = 0;
  for (const row of await page.locator("[data-product-name]").all()) {
    const name = await row.getAttribute("data-product-name");
    if (!name || !names.has(name)) continue;
    // Cart rows use display:contents: check their visible children as well.
    if (!(await row.isVisible()) && !(await row.locator(":scope > :visible").count())) continue;
    const frame = row.locator("[data-product-photo]").first();
    await expect(frame, `У ${name} обязательно есть место для фото`).toBeVisible();
    await loadedPhoto(frame, name);
    checked++;
  }
  for (const frame of await page.locator("[data-product-photo][data-photo-source]").all()) {
    if (!(await frame.isVisible())) continue;
    const name = await frame.evaluate((el) => el.closest("[data-product-name]")?.getAttribute("data-product-name"));
    if (name && names.has(name)) continue; // already checked above, including every variant row
    await loadedPhoto(frame, (await frame.getAttribute("data-photo-source")) ?? "");
    checked++;
  }
  return checked;
}
