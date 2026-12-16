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
    features: {
      madeToOrder: true,
      restockAsk: true,
      favoriteProduct: true,
      cashback: false,
      maps: true,
      promotions: false,
    },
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

it("SELLER-SHOWCASE gates host/environment before shop/session access and emits a clean shell", async () => {
  const request = (host: string, path = "/showcase/seller/orders/101?shop=real&store=real&viewer=team&telegram=1") =>
    new Request(`https://${host}${path}`, { headers: { Cookie: "session=real" } });
  const assets = {
    fetch: async (input: Request) => {
      expect(input.headers.has("Cookie")).toBe(false);
      expect(new URL(input.url).search).toBe("");
      return new Response("<html><head></head><body>shared build</body></html>", {
        headers: { "Content-Type": "text/html" },
      });
    },
    connect: () => {
      throw Error("not used");
    },
  };
  const bindings = (environment: string) =>
    new Proxy({ APP_ENV: environment, ASSETS: assets } as unknown as Env, {
      get(target, key) {
        if (key !== "APP_ENV" && key !== "ASSETS") throw Error(`Showcase accessed shop binding ${String(key)}`);
        return Reflect.get(target, key);
      },
    });
  for (const host of [
    "console.korzina.app",
    "shop.korzina.app",
    "preview.workers.dev",
    "demo.korzina.app.evil.example",
    "demo.korzina.app:8443",
  ])
    expect((await serveHtml(request(host), bindings("demo"))).status).toBe(404);
  for (const environment of ["production", "preview"])
    expect((await serveHtml(request("demo.korzina.app"), bindings(environment))).status).toBe(404);
  const response = await serveHtml(request("demo.korzina.app"), bindings("demo"));
  expect(response.status).toBe(200);
  expect(response.headers.has("Set-Cookie")).toBe(false);
  expect(response.headers.get("Content-Security-Policy")).toContain("connect-src 'none'");
  expect(response.headers.get("Content-Security-Policy")).toContain("form-action 'none'");
  const html = await response.text();
  expect(html).toContain('name="seller-showcase" content="demo"');
  expect(html).not.toContain("shop-context");
});

it("SELLER-SHOWCASE local built HTML uses the public CSP; only Vite source modules allow HMR", async () => {
  const bindings = (script: string) => ({
    ...env,
    APP_ENV: "demo" as const,
    ASSETS: {
      fetch: async () =>
        new Response(`<html><head><script type="module" src="${script}"></script></head></html>`, {
          headers: { "Content-Type": "text/html" },
        }),
      connect: () => {
        throw Error("not used");
      },
    },
  });
  const request = new Request("http://127.0.0.1:4173/showcase/seller");
  expect(
    (await serveHtml(request, bindings("/assets/index-hash.js"))).headers.get("Content-Security-Policy"),
  ).toContain("connect-src 'none'");
  expect((await serveHtml(request, bindings("/src/app/main.tsx"))).headers.has("Content-Security-Policy")).toBe(false);
});
