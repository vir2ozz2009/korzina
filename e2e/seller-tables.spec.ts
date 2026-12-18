import { expect, test } from "./test";

test("SELL-TABLES: демонстрационный кабинет не читает реальные таблицы", async ({ page, baseURL }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/seller/tables")) calls.push(request.url());
  });
  const response = await page.goto("/showcase/seller/tables");
  const origin = new URL(baseURL ?? page.url());
  if (origin.origin !== "https://demo.korzina.app" && !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) {
    // The isolated cabinet is intentionally unavailable on Workers preview hosts.
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Не найдено", { exact: true })).toBeVisible();
  } else await expect(page.getByText("Недоступно в демонстрации", { exact: true })).toBeVisible();
  expect(calls).toEqual([]);
});
