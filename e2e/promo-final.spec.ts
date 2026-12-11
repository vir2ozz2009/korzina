import { promoFinalBuyer as buyer } from "./promo-final-fixture";
import { expect, type Page, test } from "./test";

const codeButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
test("12.1 · неизвестный код нельзя подтвердить, после ошибки доступны отказ и замена", async ({ page }) => {
  const { commands } = await buyer(page, "WELL15");
  await page.goto("/cart?shop=test2");
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "Промокод" });
  const apply = dialog.getByRole("button", { name: "Применить" });
  const openReplacement = async (code: string) => {
    await codeButton(page, "WELL15").click();
    await dialog.getByRole("button", { name: "Заменить", exact: true }).click();
    await input.fill(code);
    await apply.click();
  };
  await openReplacement("UNKNOWN");
  await expect(dialog.getByText("Код не найден")).toBeVisible();
  await expect(apply).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Заменить код" })).toHaveCount(0);
  await input.press("Enter");
  expect(commands).toEqual(["compare:UNKNOWN"]);
  await input.fill("SECOND");
  await input.press("Enter");
  await expect(dialog.getByText(/WELL15 · 85\D000/)).toBeVisible();
  await expect(dialog.getByText(/SECOND · 80\D000/)).toBeVisible();
  await dialog.getByRole("button", { name: "Оставить прежний" }).click();
  await expect(codeButton(page, "WELL15")).toBeVisible();
  await openReplacement("SECOND");
  await dialog.getByRole("button", { name: "Заменить код" }).click();
  await expect(codeButton(page, "SECOND")).toBeVisible();
  expect(commands).toEqual(["compare:UNKNOWN", "compare:SECOND", "compare:SECOND", "apply:SECOND"]);
});
test("12.1 · неизвестный первый код не меняет корзину", async ({ page }) => {
  const { commands } = await buyer(page, "");
  await page.goto("/cart?shop=test2");
  await codeButton(page, "Промокод").click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "Промокод" });
  await input.fill("UNKNOWN");
  await input.press("Enter");
  await expect(dialog.getByText("Код не найден")).toBeVisible();
  await input.press("Enter");
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await expect(codeButton(page, "Промокод")).toBeVisible();
  expect(commands).toEqual(["apply:UNKNOWN"]);
});
for (const source of ["Telegram", "экран"] as const) {
  test(`12.1 · стрелка «${source}» возвращает из «Получения» в ту же корзину`, async ({ page }) => {
    await buyer(page, "WELL15");
    if (source === "Telegram")
      await page.addInitScript(() => {
        const handlers = new Set<() => void>();
        const trace = {
          attached: 0,
          detached: 0,
          calls: 0,
          get active() {
            return handlers.size;
          },
          click() {
            for (const handler of [...handlers]) {
              trace.calls++;
              handler();
            }
          },
        };
        Object.assign(window, { backTrace: trace });
        const nop = () => {};
        window.Telegram = {
          WebApp: {
            initData: "fixture",
            platform: "ios",
            viewportHeight: 740,
            isExpanded: true,
            colorScheme: "light",
            BackButton: {
              show: nop,
              hide: nop,
              onClick(fn) {
                trace.attached++;
                handlers.add(fn);
              },
              offClick(fn) {
                trace.detached++;
                handlers.delete(fn);
              },
            },
            ready: nop,
            expand: nop,
            setHeaderColor: nop,
            setBackgroundColor: nop,
            onEvent: nop,
            offEvent: nop,
          },
        };
      });
    await page.goto("/cart?shop=test2");
    for (let i = 0; i < 2; i++) {
      const before = await page.evaluate(() => history.state.__TSR_index as number);
      await page.getByRole("button", { name: /^К оформлению/ }).click();
      await expect(page.getByRole("heading", { name: "Оформление" })).toBeVisible();
      expect(await page.evaluate(() => history.state.__TSR_index)).toBe(before + 1);
      if (source === "Telegram") {
        const trace = await page.evaluate(() => {
          const trace = (
            window as unknown as {
              backTrace: { active: number; attached: number; detached: number; calls: number; click(): void };
            }
          ).backTrace;
          trace.click();
          return { active: trace.active, attached: trace.attached, detached: trace.detached, calls: trace.calls };
        });
        expect(trace.active).toBe(1);
        expect(trace.attached - trace.detached).toBe(1);
        expect(trace.calls).toBe(i + 1);
      } else await page.getByRole("button", { name: "Назад", exact: true }).click();
      await expect(page).toHaveURL(/\/cart\?shop=test2$/);
      expect(await page.evaluate(() => history.state.__TSR_index)).toBe(before);
      await expect(codeButton(page, "WELL15")).toBeVisible();
      await expect(page.getByRole("button", { name: /^Самовывоз$/ })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Уменьшить количество" }).locator("..")).toContainText("2");
    }
  });
}
for (const width of [360, 390]) {
  test(`§5.2 · публичные условия, сравнение и отказ на ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const { commands } = await buyer(page, "WELL15");
    const title = "Публичное предложение с длинным названием для покупателей";
    let available = true;
    await page.route(/\/api\/cart\/promotions(?:\?|$)/, (route) =>
      route.fulfill({
        json: available
          ? [
              {
                id: "offer-second",
                name: title,
                kind: "code",
                code: "SECOND",
                applicable: true,
                discount: { type: "percent", value: 2000, capMinor: 25000 },
                scopeNames: ["Все товары"],
                minimumMinor: 50_000,
                fromDate: "2026-11-26",
                throughDate: "2026-11-30",
              },
            ]
          : [],
      }),
    );
    await page.goto("/cart?shop=test2");
    const dialog = page.getByRole("dialog");
    const conditions = async () => {
      await page.getByRole("button", { name: "Доступные акции" }).click();
      const offer = dialog.locator(".c34-offer-card").filter({ hasText: title });
      await offer.getByRole("button", { name: "Условия", exact: true }).click();
      await expect(dialog.getByRole("heading", { name: "Условия акции" })).toBeVisible();
    };
    await conditions();
    await page.screenshot({ animations: "disabled", path: test.info().outputPath(`preview-public-${width}.png`) });
    await dialog.getByRole("button", { name: "Применить" }).click();
    await expect(dialog.getByText(/SECOND · 80\D000/)).toBeVisible();
    await dialog.getByRole("button", { name: "Оставить прежний" }).click();
    await expect(codeButton(page, "WELL15")).toBeVisible();
    await conditions();
    await dialog.getByRole("button", { name: "Применить" }).click();
    await dialog.getByRole("button", { name: "Заменить код" }).click();
    await expect(codeButton(page, "SECOND")).toBeVisible();
    expect(commands).toEqual(["compare:SECOND", "compare:SECOND", "apply:SECOND"]);
    available = false;
    await page.reload();
    await expect(codeButton(page, "SECOND")).toBeVisible();
    await page.getByRole("button", { name: "Доступные акции" }).click();
    await expect(dialog.getByText("Пока нет доступных акций", { exact: true })).toBeVisible();
    await expect(dialog.locator(".c34-offer-card")).toHaveCount(0);
  });
}
