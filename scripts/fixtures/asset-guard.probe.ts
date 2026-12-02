import { test } from "../../e2e/test";

test("HTML instead of lazy JS interrupts a pending scenario", async ({ page, browser }) => {
  const target = process.env.ASSET_GUARD_MANUAL === "1" ? await (await browser.newContext()).newPage() : page;
  await target.route("https://asset-fixture.example/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body:
        route.request().resourceType() === "document"
          ? '<script type="module" src="/assets/PaymentScreen.js"></script>'
          : "<!doctype html><title>SPA fallback</title>",
    }),
  );
  await target.goto("https://asset-fixture.example/");
  await target.locator("#never-rendered").waitFor({ timeout: 25_000 });
});
