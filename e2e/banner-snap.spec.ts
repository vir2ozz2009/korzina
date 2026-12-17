import { sideBanner, sideEditor, sideHome, sidePhotos } from "./banner-side-fixture";
import { expect, type Locator, type Page, test } from "./test";

test.use({ screenshot: "off" });
async function swipeNext(page: Page, rail: Locator, index: number) {
  const rect = await rail.boundingBox();
  if (!rect) throw new Error("Нет баннеров");
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.wheel(rect.width * 0.7, 0);
  await expect
    .poll(() =>
      rail.evaluate((node, i) => {
        const card = node.children[i].getBoundingClientRect(),
          bounds = node.getBoundingClientRect();
        return card.left >= bounds.left - 1 && card.right <= bounds.right + 1;
      }, index),
    )
    .toBe(true);
}
async function checkRail(page: Page, rail: Locator) {
  await expect(rail.locator(".banner-card")).toHaveCount(3);
  await expect.poll(() => rail.evaluate((node) => getComputedStyle(node).scrollSnapType)).toBe("x mandatory");
  await expect
    .poll(() =>
      rail
        .locator(".banner-card")
        .first()
        .evaluate((node) => getComputedStyle(node).scrollSnapStop),
    )
    .toBe("always");
  await swipeNext(page, rail, 1);
  await swipeNext(page, rail, 2);
  await expect
    .poll(() =>
      rail.evaluate((node) =>
        Math.abs(
          (node.lastElementChild?.getBoundingClientRect().right ?? 0) -
            (node.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(node).paddingRight)),
        ),
      ),
    )
    .toBeLessThan(1);
}
test("баннеры: один жест открывает следующий целиком, последний прижат к краю; редактор и превью", async ({ page }) => {
  const rows = sidePhotos.map(sideBanner);
  await sideHome(page, () => rows);
  await page.goto("/?shop=test2");
  await checkRail(page, page.locator(".banner-rail"));
  const editor = await sideEditor(page, [rows[0], rows[2]]);
  await page.goto(editor.url);
  const live = page.getByRole("region", { name: "Живой вид" }).locator(".banner-rail");
  await expect(live.locator(".banner-card")).toHaveCount(1);
  expect(await live.evaluate((node) => getComputedStyle(node).scrollSnapType)).toBe("x mandatory");
  expect(await live.locator(".banner-card").evaluate((node) => getComputedStyle(node).scrollSnapStop)).toBe("always");
  await page.getByRole("button", { name: "Предпросмотр", exact: true }).click();
  await checkRail(page, page.getByRole("dialog").locator(".banner-rail"));
});
