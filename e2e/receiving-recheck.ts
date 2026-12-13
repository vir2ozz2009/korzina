import { expect, type Page, type Route, test } from "@playwright/test";
import type { AvailabilityDay } from "../src/shared/contracts/receiving-time";

const availability = "**/api/receiving/availability?**";

async function overrideAvailability(
  route: Route,
  update: (days: AvailabilityDay[]) => AvailabilityDay[],
  mode = "slots",
) {
  const response = await route.fetch();
  const data = await response.json();
  await route.fulfill({ response, json: { ...data, mode, days: update(data.days) } });
}

export async function checkClosedReceivingDay(page: Page, checkAddressAfterReload: () => Promise<void>) {
  await test.step("§14.5 · выходной у покупателя отмечен отдельно от заполненного дня", async () => {
    await page.route(availability, (route) =>
      overrideAvailability(route, (days) =>
        days.map((day, index) =>
          index === 3
            ? { ...day, available: false, reason: "closed", intervals: [] }
            : index === 4
              ? { ...day, available: false, reason: "full" }
              : day,
        ),
      ),
    );
    // The screen starts loading availability as soon as the saved address is restored.
    await page.reload();
    await checkAddressAfterReload();
    const days = page.locator(".c34-time .c34-days button");
    await expect(days.nth(3)).toBeDisabled();
    await expect(days.nth(4)).toBeDisabled();
    await expect(days.nth(3)).toHaveAttribute("title", "Не работаем");
    await expect(days.nth(4)).toHaveAttribute("title", "Занято");
    await page.unrouteAll({ behavior: "wait" });
  });
}

export async function checkChangedReceivingTime(page: Page) {
  await test.step("§14.3 · в начатой корзине смена режима сбрасывает сохранённый интервал", async () => {
    await page.route(availability, (route) =>
      overrideAvailability(route, (days) => days.map((day) => ({ ...day, intervals: [] })), "day"),
    );
    await page.reload();
    await expect(page.getByText("Это время уже недоступно. Выберите другое", { exact: true })).toBeVisible();
    await expect(page.locator(".c34-time .c34-choices")).toHaveCount(0);
    await expect
      .poll(async () => {
        const cart = await page.request.get("/api/receiving?shop=test2");
        expect(cart.ok()).toBe(true);
        return (await cart.json()).time;
      })
      .toBeNull();
    await page.unrouteAll({ behavior: "wait" });
  });
}
