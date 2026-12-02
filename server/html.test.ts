import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import type { ShopContext } from "../src/shared/contracts/shop-context";
import { serveHtml, themedHtml } from "./html";

it("production platform exposes login and admin shell without an existing shop", async () => {
  const assets = {
    fetch: async () =>
      new Response("<html><body>admin shell</body></html>", { headers: { "Content-Type": "text/html" } }),
    connect: () => {
      throw new Error("connect is not used by this test");
    },
  };
  const bindings = { ...env, APP_ENV: "production" as const, ASSETS: assets };
  const root = await serveHtml(new Request("https://console.korzina.app/"), bindings);
  expect(root.status).toBe(200);
  expect(await root.text()).toContain("Войти через Telegram");
  const admin = await serveHtml(new Request("https://console.korzina.app/admin"), bindings);
  expect(admin.status).toBe(200);
  expect(await admin.text()).toContain("admin shell");
  const seller = await serveHtml(new Request("https://console.korzina.app/seller?store=test2"), bindings);
  expect(seller.status).toBe(200);
  expect(await seller.text()).toContain("admin shell");
});

it("HTML изолирует тему витрины от кабинета, не кеширует bootstrap и экранирует данные магазина", async () => {
  const context: ShopContext = {
    id: "a",
    slug: "a",
    name: "</script><script>alert(1)</script>",
    status: "active",
    plan: "base",
    createdAt: 0,
    features: { favoriteProduct: true, cashback: false, maps: true, promotions: false },
    theme: { preset: "herb" },
  };
  const shell = () =>
    new Response("<!doctype html><html><head></head><body></body></html>", {
      headers: { "Content-Type": "text/html", ETag: "shell" },
    });
  const storefront = themedHtml(shell(), context, true);
  expect(storefront.headers.get("Cache-Control")).toBe("no-store");
  expect(storefront.headers.has("ETag")).toBe(false);
  const html = await storefront.text();
  expect(html).toContain("--primary:#1f9254");
  expect(html).not.toContain(context.name);
  expect(html.match(/<script/g)).toHaveLength(1);
  expect(await themedHtml(shell(), context, false).text()).toContain("--primary:#ff335f");
});
