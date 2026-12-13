import { expect, test } from "./test";

test("Telegram BackButton survives reload and returns through catalog screens", async ({ page }) => {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `(() => {
        const noop = () => {};
        window.Telegram = { WebApp: {
          initData: '', viewportHeight: 844, isExpanded: true, colorScheme: 'light',
          ready: noop, expand: noop, setHeaderColor: noop, setBackgroundColor: noop,
          onEvent: noop, offEvent: noop,
          BackButton: {
            show: () => document.documentElement.dataset.telegramBack = 'shown',
            hide: () => document.documentElement.dataset.telegramBack = 'hidden',
            onClick: fn => window.addEventListener('test-telegram-back', fn),
            offClick: fn => window.removeEventListener('test-telegram-back', fn)
          }
        }};
      })();`,
    }),
  );
  const telegramBack = async () => {
    await expect(page.locator("html")).toHaveAttribute("data-telegram-back", "shown");
    await page.evaluate(() => window.dispatchEvent(new Event("test-telegram-back")));
  };
  await page.goto("/?shop=test2#tgWebAppData=signed");
  await page.locator('a[href="/categories"]').click();
  await expect.poll(() => page.evaluate(() => !!window.Telegram?.WebApp)).toBe(true);
  await telegramBack();
  await expect(page).toHaveURL((url) => url.pathname === "/" && !url.hash);
  await page.reload();
  await page.locator('a[href="/categories"]').click();
  const tabs = page.getByRole("navigation", { name: "Разделы каталога" });
  for (const name of ["Бренды", "Подборки", "Категории", "Бренды", "Категории"]) {
    await tabs.getByRole("link", { name, exact: true }).click();
    await expect(tabs.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
  }
  await telegramBack();
  await expect(page).toHaveURL((url) => url.pathname === "/" && url.searchParams.get("shop") === "test2");
  await page.locator('a[href="/categories"]').click();
  await page.locator('a[href^="/c/home"]').click();
  await telegramBack();
  await expect(page).toHaveURL((url) => url.pathname === "/categories" && url.searchParams.get("shop") === "test2");
});
