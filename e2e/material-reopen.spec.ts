import { sideEditor, sideHome } from "./banner-side-fixture";
import { setup } from "./favorite-product-page";
import { expect, test } from "./test";

test.use({ screenshot: "off" });
test.setTimeout(90_000);

test("BUGS-NEXT D-BN-L3-01: повторное открытие после save без reload сохраняет цвета и версию", async ({ page }) => {
  const state = await sideEditor(page);
  const titleColor = page.getByRole("button", { name: "Цвет заголовка", exact: true });
  const textColor = page.getByRole("button", { name: "Цвет короткого текста", exact: true });
  const live = page.locator('[aria-label="Живой вид"]');
  const versions: number[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith(`/banners/${state.saved().id}`))
      versions.push(request.postDataJSON().expectedVersion);
  });
  await page.goto("/seller/banners?shop=test2&store=test2");
  await page.locator(".row-open").first().click();
  await textColor.click();
  const textPicker = page.getByRole("dialog", { name: "Цвет короткого текста", exact: true });
  await textPicker.getByLabel("Код цвета").fill("#E5A017");
  await textPicker.getByRole("button", { name: "Закрыть", exact: true }).click();
  for (const color of ["#123ABC", null, "#123ABC"]) {
    await titleColor.click();
    const picker = page.getByRole("dialog", { name: "Цвет заголовка", exact: true });
    if (color) await picker.getByLabel("Код цвета").fill(color);
    else await picker.getByRole("button", { name: "Авто", exact: true }).click();
    await picker.getByRole("button", { name: "Закрыть", exact: true }).click();
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/seller\/banners\?/);
    await page.locator(".row-open").first().click();
    await expect(titleColor).toHaveText(color ?? "Авто");
    await expect(textColor).toHaveText("#E5A017");
    await expect(live.locator(".text-title-3")).toHaveCSS("color", color ? "rgb(18, 58, 188)" : "rgb(41, 41, 41)");
    await expect(live.locator(".text-material-banner")).toHaveCSS("color", "rgb(229, 160, 23)");
    await titleColor.click();
    await expect(picker.getByLabel("Код цвета")).toHaveValue(color ?? "#292929");
    await picker.getByRole("button", { name: "Закрыть", exact: true }).click();
    const storefront = await page.context().newPage();
    await setup(storefront);
    await sideHome(storefront, () => [state.saved()]);
    await storefront.goto("/?shop=test2", { waitUntil: "domcontentloaded" });
    const banner = storefront.locator(".banner-card");
    await expect(banner.locator(".text-title-3")).toHaveCSS("color", color ? "rgb(18, 58, 188)" : "rgb(41, 41, 41)");
    await expect(banner.locator(".text-material-banner")).toHaveCSS("color", "rgb(229, 160, 23)");
    await storefront.close();
  }
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(page).toHaveURL(/\/seller\/banners\?/);
  expect(versions).toEqual([0, 1, 2, 3]);
  expect(state.saved()).toMatchObject({ titleColor: "#123ABC", textColor: "#E5A017", version: 4 });
});
