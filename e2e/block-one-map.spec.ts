import { expect, type Page, test } from "./test";

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRz8AAAAASUVORK5CYII=",
  "base64",
);
async function openMap(page: Page, tileFailure = false, world = false) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (success: PositionCallback, error: PositionErrorCallback) =>
          Object.assign(window, { mapLocationSuccess: success, mapLocationError: error }),
      },
    });
  });
  const tiles = { fail: tileFailure };
  await page.route(/\/api\/cart(?:\?|$)/, (route) =>
    route.fulfill({ json: { revision: 1, currency: "VND", lines: [], count: 0, totalMinor: 0, adjustments: [] } }),
  );
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    tiles.fail ? route.abort() : route.fulfill({ contentType: "image/png", body: pixel }),
  );
  await page.route(/\/api\/profile\/addresses(?:\?|$)/, (route) =>
    route.fulfill({ json: { revision: 1, addresses: [] } }),
  );
  await page.route(/\/api\/auth\/contact(?:\?|$)/, (route) =>
    route.fulfill({ json: { phone: null, telegramLinked: true, region: "VN" } }),
  );
  await page.route(/\/api\/auth\/guest(?:\?|$)/, (route) => route.fulfill({ json: {} }));
  await page.route(/\/api\/receiving(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        revision: 1,
        mapsEnabled: true,
        delivery: { mode: "text", payee: "shop", ...(!world && { mapCenter: { lat: 10.77, lon: 106.7 } }) },
        receiving: null,
        savedAddresses: [],
        requiredDetails: [],
        acceptingOrders: true,
        availability: null,
      },
    }),
  );
  await page.route(/\/api\/receiving\/geocode(?:\?|$)/, (route) => route.fulfill({ json: { results: [] } }));
  await page.route(/\/api\/receiving\/check(?:\?|$)/, (route) =>
    route.fulfill({
      json: { mode: "delivery", available: true, feeMinor: 20000, payee: "shop", tariff: "fixed", inZone: null },
    }),
  );
  await page.goto("/profile/addresses?shop=test2");
  await page.getByRole("button", { name: "Добавить адрес" }).click();
  await page.getByRole("button", { name: /Адрес доставки.*Выбрать/ }).click();
  await page.getByRole("button", { name: "Указать на карте", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Адрес на карте" })).toBeVisible();
  return tiles;
}
test("BUG-036: manual point stays usable during location and ignores a late native answer", async ({ page }) => {
  await openMap(page);
  const map = page.getByRole("region", { name: "Карта доставки" });
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await page.getByRole("button", { name: "Определить мою позицию", exact: true }).click();
  await expect(page.getByRole("button", { name: "Определяем позицию…" })).toBeDisabled();
  await map.click({ position: { x: 130, y: 100 } });
  const marker = map.locator(".leaflet-marker-icon");
  await expect(marker).toBeVisible();
  const position = await marker.getAttribute("style");
  await page.evaluate(async () => {
    (window as unknown as { mapLocationSuccess: PositionCallback }).mapLocationSuccess({
      coords: { latitude: 20, longitude: 100 },
    } as GeolocationPosition);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await expect(marker).toHaveAttribute("style", position ?? "");
  await expect(page.getByRole("button", { name: "Определить мою позицию", exact: true })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: "Адрес для курьера" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ввести адрес вручную", exact: true })).toBeEnabled();
});
test("BUG-036: total tile failure has a working retry; denial does not disable the recovered map", async ({ page }) => {
  const tiles = await openMap(page, true);
  await expect(page.getByText("Не удалось загрузить карту.")).toBeVisible();
  tiles.fail = false;
  await page.getByRole("button", { name: "Повторить", exact: true }).click();
  const map = page.getByRole("region", { name: "Карта доставки" });
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await expect(page.getByText("Не удалось загрузить карту.")).toHaveCount(0);
  await page.getByRole("button", { name: "Определить мою позицию", exact: true }).click();
  await page.evaluate(() =>
    (window as unknown as { mapLocationError: PositionErrorCallback }).mapLocationError({
      code: 1,
    } as GeolocationPositionError),
  );
  await expect(
    page.getByText("Разрешите геопозицию для этого сайта или отметьте точку на карте.", { exact: true }),
  ).toBeVisible();
  await map.click({ position: { x: 140, y: 110 } });
  await expect(map.locator(".leaflet-marker-icon")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ввести адрес вручную", exact: true })).toBeEnabled();
});

test("карта без центра доступна до геопозиции; первый адрес восстанавливается после двух временных отказов", async ({
  page,
}) => {
  await openMap(page, false, true);
  const map = page.getByRole("region", { name: "Карта доставки" });
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  expect(await map.locator(".leaflet-tile").first().getAttribute("src")).toContain("/2/");
  let attempts = 0;
  const started: number[] = [];
  await page.route(/\/api\/receiving\/geocode(?:\?|$)/, (route) => {
    started.push(Date.now());
    attempts++;
    return route.fulfill(
      attempts < 3
        ? {
            status: attempts === 1 ? 429 : 503,
            json: { error: { code: attempts === 1 ? "RATE_LIMITED" : "GEOCODER_UNAVAILABLE" } },
          }
        : { json: { results: [{ address: "Адрес после геопозиции", lat: 10.77, lon: 106.7 }] } },
    );
  });
  await page.getByRole("button", { name: "Определить мою позицию", exact: true }).click();
  await page.evaluate(() =>
    (window as unknown as { mapLocationSuccess: PositionCallback }).mapLocationSuccess({
      coords: { latitude: 10.77, longitude: 106.7 },
    } as GeolocationPosition),
  );
  await expect(page.getByText("Ищем адрес по точке…")).toBeVisible();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByText("Ищем адрес по точке…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Продолжить", exact: true })).toHaveCount(0);
  await expect(page.getByText("Адрес после геопозиции", { exact: true })).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole("button", { name: "Продолжить", exact: true })).toBeEnabled();
  expect(started[1] - started[0]).toBeGreaterThanOrEqual(2100);
  expect(started[2] - started[1]).toBeGreaterThanOrEqual(4300);
});
