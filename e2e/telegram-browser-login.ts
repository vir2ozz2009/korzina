import { expect, type Page } from "@playwright/test";

async function signalReturn(page: Page) {
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
}

export async function checkBrowserLogin(page: Page, baseURL: string | undefined, role: "buyer" | "seller") {
  const context = page.context();
  const seller = role === "seller";
  const routePath = seller ? "/seller?shop=test2" : "/profile?shop=test2";
  const authPath = seller ? "/api/seller/cabinet" : "/api/auth/telegram";
  let exchange = `${seller ? "seller" : "purchase"}_${"a".repeat(48)}`;
  const telegramUrl = () => `https://t.me/KorzinaFixtureBot?start=${exchange}`;
  let starts = 0;
  await page.clock.install();
  let confirmed = false;
  let signedIn = false;
  let completions = 0;
  let returned: Page | undefined;
  const pendingAfterReturn = () =>
    page.waitForResponse(
      (response) => new URL(response.url()).pathname === `${authPath}/finish` && response.status() === 202,
    );
  let staleContactRequested = false;
  let releaseStaleContact: () => void = () => {};
  const staleContact = new Promise<void>((resolve) => {
    releaseStaleContact = resolve;
  });

  // Represent Telegram's HTTPS fallback without contacting the bot or writing to demo data.
  await context.route("https://t.me/KorzinaFixtureBot?*", (route) =>
    route.fulfill({ contentType: "text/html", body: "Telegram" }),
  );
  await context.route(new RegExp(`${authPath}/start(?:\\?|$)`), async (route) => {
    expect(route.request().postDataJSON()).toEqual({ returnPath: routePath, ...(seller && { store: "test2" }) });
    starts++;
    exchange = `${seller ? "seller" : "purchase"}_${String(starts).repeat(48)}`;
    const now = await page.evaluate(() => Date.now());
    return route.fulfill({ json: { exchange, expiresAt: now + 60_000, url: telegramUrl() } });
  });
  await context.route(new RegExp(`${authPath}/finish(?:\\?|$)`), (route) => {
    expect(route.request().postDataJSON()).toEqual({ exchange });
    if (confirmed) completions++;
    signedIn = confirmed;
    return route.fulfill({ status: signedIn ? 200 : 202, json: { pending: !signedIn } });
  });
  if (seller) {
    const shop = {
      id: "login-fixture",
      role: "employee",
      teamRole: "manager",
      permissions: [],
      timeZone: "UTC",
      slug: "test2",
      name: "Магазин BL-3",
      status: "active",
      storefrontUrl: new URL("/?shop=test2", baseURL).href,
    };
    await context.route(/\/api\/seller\/cabinet(?:\?|$)/, (route) =>
      signedIn
        ? route.fulfill({ json: { telegramId: "100", current: shop, shops: [shop] } })
        : route.fulfill({ status: 401, json: { error: { code: "UNAUTHORIZED" } } }),
    );
  } else {
    await context.route(/\/api\/auth\/contact(?:\?|$)/, async (route) => {
      if (returned && route.request().frame().page() === returned && !signedIn) {
        // A request sent with the old guest cookie can still be pending when login replaces it.
        staleContactRequested = true;
        await staleContact;
        await route.fulfill({ status: 401, json: { error: { code: "UNAUTHORIZED" } } }).catch(() => {});
        return;
      }
      await route.fulfill({ json: { phone: null, region: "VN", telegramLinked: signedIn } });
    });
    await context.route(/\/api\/profile(?:\?|$)/, (route) =>
      route.fulfill({ json: { name: "Покупатель BL-3", telegramLinked: true, platformAdmin: false } }),
    );
  }

  await page.goto(routePath);
  const originalUrl = page.url();
  if (!seller) await page.getByRole("button", { name: "Войти", exact: true }).click();
  const open = page.getByRole("link", { name: "Войти через Telegram", exact: true });
  await expect.poll(() => starts).toBe(1);
  await expect(open).toHaveAttribute("href", telegramUrl());
  expect(context.pages()).toHaveLength(1);
  const initialTelegram = telegramUrl();
  await page.clock.fastForward(61_000);
  // A stale cabinet read can remount the prompt and cancel a preparation request.
  // Check the usable replacement link, rather than counting cancelled HTTP requests.
  await expect.poll(() => starts).toBeGreaterThan(1);
  await expect(open).not.toHaveAttribute("href", initialTelegram);
  await expect.poll(async () => (await open.getAttribute("href")) === telegramUrl()).toBe(true);
  const activeTelegram = telegramUrl();
  expect(context.pages()).toHaveLength(1);
  const opened = context.waitForEvent("page");
  await open.click();
  const telegramTab = await opened;
  await expect(telegramTab).toHaveURL(activeTelegram);
  await expect(page).toHaveURL(originalUrl);
  await expect(open).toBeVisible();
  if (seller) {
    await page.reload();
    await expect(page).toHaveURL(originalUrl);
    await expect(open).toBeVisible();
    await pendingAfterReturn();
    returned = page;
  } else returned = await context.newPage();
  await telegramTab.close();

  try {
    if (!seller) {
      await returned.goto(`${routePath}#telegram-return`);
      await expect.poll(() => staleContactRequested).toBe(true);
    }
    const resumedLink = returned.getByRole("link", { name: "Войти через Telegram", exact: true });
    await expect(resumedLink).toBeVisible();
    confirmed = true;
    await signalReturn(returned);

    const name = seller ? "Магазин BL-3" : "Покупатель BL-3";
    const signedInHeading = (tab: Page) =>
      seller
        ? tab.locator("#screen-content").getByRole("heading", { level: 2, name })
        : tab.locator(".profile-identity strong").filter({ hasText: name });
    const toast = (tab: Page) => tab.getByRole("status").filter({ hasText: "Вы вошли через Telegram" });
    await expect(signedInHeading(returned)).toBeVisible({ timeout: 12_000 });
    await expect(toast(returned)).toBeVisible();
    await expect(returned.getByRole("dialog")).toHaveCount(0);
    releaseStaleContact();

    if (!seller) {
      await page.bringToFront();
      await signalReturn(page);
      await expect(page).toHaveURL(originalUrl);
      await expect(toast(page)).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(signedInHeading(page)).toBeVisible();
    }

    expect(completions).toBe(1);
    await returned.reload();
    await expect(signedInHeading(returned)).toBeVisible();
    await expect(resumedLink).toHaveCount(0);
  } finally {
    releaseStaleContact();
  }
}
