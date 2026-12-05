import { contrast } from "../src/shared/theme-presets";
import { sideBanner, sideEditor, sideHome, sidePhotos } from "./banner-side-fixture";
import { expect, type Locator, test } from "./test";

const hex = (rgb: string) =>
  `#${(rgb.match(/\d+/g) ?? [])
    .slice(0, 3)
    .map((v) => Number(v).toString(16).padStart(2, "0"))
    .join("")}`;
async function photoLoaded(card: Locator) {
  await expect
    .poll(() =>
      card.locator("img").evaluate((img: HTMLImageElement) => {
        const rect = img.getBoundingClientRect();
        return (
          img.complete &&
          img.naturalWidth > 0 &&
          Math.abs(rect.width / rect.height - img.naturalWidth / img.naturalHeight) < 0.005
        );
      }),
    )
    .toBe(true);
}
async function art(card: Locator) {
  await photoLoaded(card);
  return card.evaluate((element) => {
    const frame = element.querySelector(".banner-art"),
      img = frame?.querySelector("img");
    if (!frame || !img) throw new Error("Нет фото баннера");
    const r = frame.getBoundingClientRect(),
      c = element.getBoundingClientRect(),
      i = img.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      width: r.width,
      height: r.height,
      right: c.right - r.right,
      top: r.top - c.top,
      cardWidth: c.width,
      imageWidth: i.width,
      imageHeight: i.height,
      left: i.left - r.left,
      imageTop: i.top - r.top,
      radius: getComputedStyle(frame).borderRadius,
      mask: getComputedStyle(frame).maskImage,
      imageMask: getComputedStyle(img).maskImage,
      background: style.backgroundColor,
      backgroundImage: style.backgroundImage,
      color: style.color,
      shade: !!element.querySelector(".banner3-shade"),
    };
  });
}
for (const width of [360, 390, 412]) {
  test(`14.2: «Фото сбоку» в рамке, три фото, белый и тёмный фон, ${width} px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 844 });
    let rows = sidePhotos.map(sideBanner);
    await sideHome(page, () => rows);
    for (const background of ["white", "dark"] as const) {
      for (const count of [1, 3]) {
        for (const p of sidePhotos) {
          rows = (count === 1 ? [p] : sidePhotos).map((photo) => ({
            ...sideBanner(photo),
            bannerBackground: background,
          }));
          if (count === 1 || p === sidePhotos[0]) await page.goto("/?shop=test2");
          const card = page.getByRole("article", { name: p.title, exact: true });
          const g = await art(card);
          expect(Math.abs(g.width - g.cardWidth * 0.44)).toBeLessThan(1);
          expect(g.height).toBe(144);
          expect(g.right).toBeCloseTo(8, 1);
          expect(g.top).toBeCloseTo(8, 1);
          expect(g.radius).toBe("24px");
          expect([g.mask, g.imageMask, g.backgroundImage]).toEqual(["none", "none", "none"]);
          expect(g.shade).toBe(false);
          expect(g.imageWidth + 1).toBeGreaterThanOrEqual(g.width);
          expect(g.imageHeight + 1).toBeGreaterThanOrEqual(g.height);
          expect(contrast(hex(g.background), hex(g.color))).toBeGreaterThanOrEqual(4.5);
          if (width === 390) {
            await card.scrollIntoViewIfNeeded();
            await card.screenshot({
              path: `test-results/banner-side/${p.id}-${background}-${count}.png`,
              animations: "disabled",
            });
          }
        }
      }
    }
  });
}

test("14.2: фон и кадр «Фото сбоку» сохраняются; живой вид, предпросмотр и покупатель совпадают", async ({ page }) => {
  test.setTimeout(60_000);
  const state = await sideEditor(page);
  await page.goto(state.url);
  const live = page.getByRole("region", { name: "Живой вид" }).locator(".banner-card");
  await photoLoaded(live);
  const palette = page.getByRole("group", { name: "Цвет фона", exact: true });
  await expect(palette.getByRole("radio")).toHaveCount(8);
  await expect(page.getByRole("radio", { name: "Цвет фона: белый", exact: true })).toBeChecked();
  for (const radio of await palette.getByRole("radio").all()) {
    await radio.locator("..").click();
    await expect(radio).toBeChecked();
    const g = await art(live);
    expect(contrast(hex(g.background), hex(g.color))).toBeGreaterThanOrEqual(4.5);
  }
  const dark = page.getByRole("radio", { name: "Цвет фона: тёмный", exact: true });
  await dark.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Цвет фона: бежевый", exact: true })).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(dark).toBeChecked();
  for (const name of ["На весь баннер", "Только фото"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(palette).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Изменить кадр", exact: true })).toBeVisible();
    const g = await art(live);
    expect([g.height, g.top, g.right]).toEqual([160, 0, 0]);
    expect(Math.abs(g.width - g.cardWidth)).toBeLessThan(1);
  }
  await page.getByRole("button", { name: "Фото сбоку", exact: true }).click();
  await expect(dark).toBeChecked();
  const initial = await art(live);
  await page.getByRole("button", { name: "Изменить кадр", exact: true }).click();
  const crop = page.getByRole("dialog", { name: "Кадр баннера", exact: true });
  const surface = crop.locator(".banner-crop-surface");
  await photoLoaded(surface);
  await surface.hover();
  const frame = await surface.boundingBox();
  expect(Math.abs((frame?.width ?? 0) - initial.width)).toBeLessThan(1);
  expect(frame?.height).toBe(144);
  if (!frame) throw new Error("Нет рамки кадра");
  const imageTop = () =>
    surface.evaluate(
      (element) =>
        (element.querySelector("img")?.getBoundingClientRect().top ?? 0) - element.getBoundingClientRect().top,
    );
  const beforeDrag = await imageTop();
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2 + 12, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => (await imageTop()) - beforeDrag).toBeCloseTo(12, 0);
  await crop.getByRole("button", { name: "Отмена", exact: true }).click();
  expect(await art(live)).toEqual(initial);
  await page.getByRole("button", { name: "Изменить кадр", exact: true }).click();
  await crop.getByRole("button", { name: "Увеличить фото", exact: true }).click();
  await crop.getByRole("button", { name: "Сдвинуть фото вверх", exact: true }).click();
  await crop.getByRole("button", { name: "Готово", exact: true }).click();
  const changed = await art(live);
  expect(changed.imageHeight).toBeGreaterThan(initial.imageHeight);
  expect(changed.imageTop).not.toBe(initial.imageTop);
  await page.getByRole("button", { name: "Предпросмотр", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Предпросмотр", exact: true });
  const shown = await art(preview.locator(".banner-card"));
  expect(shown).toEqual(changed);
  await preview.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Баннеры", exact: true })).toBeVisible();
  expect(state.saved()).toMatchObject({ bannerBackground: "dark", crop: { y: 0.58, scale: 1.1 } });
  await page.goto(state.url);
  await expect(dark).toBeChecked();
  expect(await art(live)).toEqual(changed);
  await page.goto("/?shop=test2");
  expect(await art(page.getByRole("article", { name: state.saved().title, exact: true }))).toEqual(changed);
});
